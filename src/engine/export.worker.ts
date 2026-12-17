import { repair } from './argano/repair.js';
import { computeFileFingerprint } from '../lib/fingerprint';

declare const authorizedFingerprint: string;

self.onmessage = async ({ data }: MessageEvent<{file: File; reference?: File}>) => {
  try {
    if (await computeFileFingerprint(data.file) !== authorizedFingerprint) {
      throw new Error('This purchase belongs to another video. Select the original file.');
    }
    const result = await repair(data.file, { reference: data.reference });
    const failure = result.findings.find((item: {level: string}) => item.level === 'error');
    if (failure || !result.videoFrames) throw new Error(failure?.message || 'No video frames recovered.');
    self.postMessage({ blob: result.blob });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : 'Export failed.' });
  }
};
