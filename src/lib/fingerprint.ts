// Hash every byte in bounded chunks. Include the size and ordered chunk hashes
// in the final digest so files with the same header cannot share an unlock.
export async function computeFileFingerprint(file: File): Promise<string> {
  const chunk = 8 * 1024 * 1024;
  const manifest = new Uint8Array(8 + Math.ceil(file.size / chunk) * 32);
  new DataView(manifest.buffer).setBigUint64(0, BigInt(file.size));
  for (let pos = 0; pos < file.size; pos += chunk) {
    const bytes = await file.slice(pos, pos + chunk).arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    manifest.set(new Uint8Array(digest), 8 + 32 * (pos / chunk));
  }
  const hash = await crypto.subtle.digest('SHA-256', manifest);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}
