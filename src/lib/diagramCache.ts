export interface CachedDiagramEntry {
  key: string;
  svg: string;
  caption: string;
  legendItems: string[];
  updatedAt: number;
}

const DB_NAME = 'socratica_diagram_cache';
const STORE_NAME = 'diagrams';
const DB_VERSION = 1;

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function buildDiagramCacheKey(sessionId: string, diagramId: string): string {
  return `${sessionId}:${diagramId}`;
}

export async function saveCachedDiagram(entry: CachedDiagramEntry): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal: diagram remains in active React state even if IndexedDB is blocked
  }
}

export async function getCachedDiagram(key: string): Promise<CachedDiagramEntry | null> {
  try {
    const db = await openCacheDb();
    const result = await new Promise<CachedDiagramEntry | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as CachedDiagramEntry) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}
