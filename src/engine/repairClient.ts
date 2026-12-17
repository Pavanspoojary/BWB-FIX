export interface DiagnosisResult {
  name: string;
  size: number;
  mediaStart: number;
  mediaEnd: number;
  mediaSize: number;
  hasIndex: boolean;
  indexReadable: boolean;
  unfinalised: boolean;
  truncated: boolean;
  tracks: string[];
  verdict: string;
  detail: string;
  repairable: boolean;
  needsReference: boolean;
}

export interface RepairResult {
  previewDuration: number;
  blob: Blob;
  name: string;
  videoFrames: number;
  audioFrames: number;
  duration: number;
  timingModel: string;
  width: number;
  height: number;
  profileSource: string;
  damage: Array<{ offset: number; length: number }>;
  droppedAudioFrames: number;
  audioNote: string;
  lostSeconds: number;
  findings: Array<{ level: string; message: string }>;
  reads: number;
}

export interface ProgressUpdate {
  stage: string;
  fraction: number;
  detail: string;
}

export class VideoRepairClient {
  private worker: Worker | null = null;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./repair.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return this.worker;
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  diagnose(file: File): Promise<DiagnosisResult> {
    return this.runTask<DiagnosisResult>({ type: 'diagnose', file });
  }

  repair(
    file: File,
    options: {
      reference?: File | null;
      fps?: number;
      onProgress?: (update: ProgressUpdate) => void;
    } = {}
  ): Promise<RepairResult> {
    return this.runTask<RepairResult>(
      { type: 'repair', file, reference: options.reference, fps: options.fps },
      options.onProgress
    );
  }

  private runTask<T>(
    payload: { type: 'diagnose'; file: File } | { type: 'repair'; file: File; reference?: File | null; fps?: number },
    onProgress?: (update: ProgressUpdate) => void
  ): Promise<T> {
    const worker = this.ensureWorker();
    const id = crypto.randomUUID();

    return new Promise<T>((resolve, reject) => {
      const handleMessage = (event: MessageEvent) => {
        const data = event.data;
        if (!data || data.id !== id) return;

        if (data.type === 'progress') {
          onProgress?.({
            stage: data.stage,
            fraction: data.fraction,
            detail: data.detail,
          });
          return;
        }

        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);

        if (data.ok) {
          resolve(data.result as T);
        } else {
          reject(new Error(data.error || 'Unknown repair error'));
        }
      };

      const handleError = (err: ErrorEvent) => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        reject(new Error(err.message || 'Worker execution failed'));
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage({ id, ...payload });
    });
  }
}

export async function exportVideo(
  file: File, reference: File | null, fingerprint: string,
  credentials: { licenseKey: string } | { token: string | null }
): Promise<Blob> {
  const response = await fetch('/api/export', {
    method: 'POST', cache: 'no-store', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fingerprint, ...credentials }),
  });
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/javascript')) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || 'Could not authorize export. Please retry.');
  }
  const url = URL.createObjectURL(await response.blob());
  let worker: Worker | undefined;
  try {
    worker = new Worker(url);
    const instance = worker;
    return await new Promise<Blob>((resolve, reject) => {
      instance.onmessage = ({ data }) => {
        if (data.blob instanceof Blob && data.blob.size) resolve(data.blob);
        else reject(new Error(data.error || 'Export failed.'));
      };
      instance.onerror = () => reject(new Error('Export worker failed. Please retry.'));
      instance.postMessage({ file, reference });
    });
  } finally {
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
