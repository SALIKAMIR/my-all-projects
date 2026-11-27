const DB_NAME = 'essenziat-offline';
const STORE = 'dpr-drafts';

export interface OfflineDpr {
  id: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveDraft(payload: Record<string, unknown>): Promise<OfflineDpr> {
  const db = await openDb();
  const record: OfflineDpr = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), payload };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function listDrafts(): Promise<OfflineDpr[]> {
  const db = await openDb();
  const records = await new Promise<OfflineDpr[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as OfflineDpr[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return records.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function deleteDraft(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function draftCount(): Promise<number> {
  return listDrafts().then((drafts) => drafts.length);
}
