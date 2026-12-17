/// <reference lib="webworker" />

import { diagnose, preview } from './argano/repair.js';

export type WorkerRequest =
  | { id: string; type: 'diagnose'; file: File }
  | { id: string; type: 'repair'; file: File; reference?: File | null; fps?: number };

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'diagnose') {
      const result = await diagnose(msg.file);
      self.postMessage({ id: msg.id, ok: true, type: 'diagnose', result });
      return;
    }

    if (msg.type === 'repair') {
      const result = await preview(msg.file, {
        reference: msg.reference ?? undefined,
        fps: msg.fps,
        onProgress: (stage: string, fraction: number, detail: string) => {
          self.postMessage({
            id: msg.id,
            type: 'progress',
            stage,
            fraction,
            detail,
          });
        },
      });
      self.postMessage({ id: msg.id, ok: true, type: 'repair', result });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Repair failed';
    self.postMessage({ id: msg.id, ok: false, error: message });
  }
};
