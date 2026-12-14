const FINGERPRINT_SAMPLE_BYTES = 16 * 1024 * 1024; // 16 MiB

/**
 * Computes a deterministic SHA-256 fingerprint from the first 16 MiB of a file
 * and its byte size. Runs 100% locally without uploading any media.
 */
export async function computeFileFingerprint(file: File): Promise<string> {
  const sample = await file.slice(0, Math.min(file.size, FINGERPRINT_SAMPLE_BYTES)).arrayBuffer();
  const sizeBytes = new TextEncoder().encode(`:${file.size}`);
  const combined = new Uint8Array(sample.byteLength + sizeBytes.byteLength);
  combined.set(new Uint8Array(sample), 0);
  combined.set(sizeBytes, sample.byteLength);

  const hashBuffer = await crypto.subtle.digest('SHA-256', combined);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
