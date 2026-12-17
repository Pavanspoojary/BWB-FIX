import type { RepairResult } from '@/engine/repairClient';

const DB_NAME = 'bwb-repair-store';
const STORE_NAME = 'pending_recovery';
const RECORD_KEY = 'latest';

export interface SavedRecovery {
  fingerprint: string;
  file: File;
  reference: File | null;
  result: RepairResult;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Never restore legacy records containing a full unpaid export.
      if (db.objectStoreNames.contains(STORE_NAME)) db.deleteObjectStore(STORE_NAME);
      db.createObjectStore(STORE_NAME);
    };
    req.onblocked = () => reject(new Error('Close other repair tabs and retry.'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePendingRecovery(data: SavedRecovery): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  let db: IDBDatabase | undefined;
  try {
    const connection = await openDb();
    db = connection;
    await new Promise<void>((resolve, reject) => {
      const tx = connection.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export async function loadPendingRecovery(): Promise<SavedRecovery | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    const record = await new Promise<SavedRecovery | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      req.onsuccess = () => resolve((req.result as SavedRecovery) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && Date.now() - record.savedAt > 86400000) {
      await clearPendingRecovery();
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

export async function clearPendingRecovery(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
