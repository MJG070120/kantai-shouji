import type { AppState } from '../types';

const DB_NAME = 'kantai-shouji';
const DB_VERSION = 2;
const STATE_KEY = 'app';

let dbPromise: Promise<IDBDatabase> | null = null;
let saveChain: Promise<void> = Promise.resolve();

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB 请求失败'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('IndexedDB 事务失败'));
    transaction.onabort = () => reject(transaction.error || new Error('IndexedDB 事务被中止'));
  });
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持本地数据库 IndexedDB'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('crests')) db.createObjectStore('crests', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('无法打开本地数据库'));
    request.onblocked = () => reject(new Error('本地数据库被其他页面占用，请关闭其他标签页后重试'));
  });
  return dbPromise;
}

export async function loadState(): Promise<AppState | null> {
  const db = await openDb();
  const tx = db.transaction('kv', 'readonly');
  const result = await requestToPromise<AppState | undefined>(tx.objectStore('kv').get(STATE_KEY));
  return result ?? null;
}

/**
 * 串行写入，避免快速连续更新时后一次写入先完成、覆盖前一次的问题。
 * 状态对象按不可变方式更新，因此把快照交给事务即可。
 */
export function saveState(state: AppState): Promise<void> {
  const snapshot = state;
  saveChain = saveChain
    .catch(() => undefined)
    .then(async () => {
      const db = await openDb();
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(snapshot, STATE_KEY);
      await transactionDone(tx);
    });
  return saveChain;
}

export async function putPhotoBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('photos', 'readwrite');
  tx.objectStore('photos').put({ id, blob });
  await transactionDone(tx);
}

export async function putPhotoBlobs(entries: { id: string; blob: Blob }[]): Promise<void> {
  if (entries.length === 0) return;
  const db = await openDb();
  const tx = db.transaction('photos', 'readwrite');
  const store = tx.objectStore('photos');
  for (const entry of entries) store.put({ id: entry.id, blob: entry.blob });
  await transactionDone(tx);
}

export async function getPhotoBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction('photos', 'readonly');
  const record = await requestToPromise<{ id: string; blob: Blob } | undefined>(
    tx.objectStore('photos').get(id),
  );
  return record?.blob ?? null;
}

/** 清理不再被任何照片元数据引用的 blob。 */
export async function prunePhotoBlobs(keepIds: Set<string>): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('photos', 'readwrite');
  const store = tx.objectStore('photos');
  await new Promise<void>((resolve, reject) => {
    const cursorRequest = store.openCursor();
    cursorRequest.onerror = () => reject(cursorRequest.error || new Error('清理照片失败'));
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) {
        resolve();
        return;
      }
      const key = String(cursor.key);
      if (!keepIds.has(key)) cursor.delete();
      cursor.continue();
    };
  });
  await transactionDone(tx);
}

export async function putCrestBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('crests', 'readwrite');
  tx.objectStore('crests').put({ id, blob });
  await transactionDone(tx);
}

export async function putCrestBlobs(entries: { id: string; blob: Blob }[]): Promise<void> {
  if (entries.length === 0) return;
  const db = await openDb();
  const tx = db.transaction('crests', 'readwrite');
  const store = tx.objectStore('crests');
  for (const entry of entries) store.put({ id: entry.id, blob: entry.blob });
  await transactionDone(tx);
}

export async function getCrestBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction('crests', 'readonly');
  const record = await requestToPromise<{ id: string; blob: Blob } | undefined>(
    tx.objectStore('crests').get(id),
  );
  return record?.blob ?? null;
}

/** 清理不再被任何球队或曾用名引用的队徽 blob。 */
export async function pruneCrestBlobs(keepIds: Set<string>): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('crests', 'readwrite');
  const store = tx.objectStore('crests');
  await new Promise<void>((resolve, reject) => {
    const cursorRequest = store.openCursor();
    cursorRequest.onerror = () => reject(cursorRequest.error || new Error('清理队徽失败'));
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) {
        resolve();
        return;
      }
      const key = String(cursor.key);
      if (!keepIds.has(key)) cursor.delete();
      cursor.continue();
    };
  });
  await transactionDone(tx);
}

export async function clearAllData(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['kv', 'photos', 'crests'], 'readwrite');
  tx.objectStore('kv').delete(STATE_KEY);
  tx.objectStore('photos').clear();
  tx.objectStore('crests').clear();
  await transactionDone(tx);
}

export async function getStorageEstimate(): Promise<{ usage?: number; quota?: number }> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return {};
  try {
    return await navigator.storage.estimate();
  } catch {
    return {};
  }
}
