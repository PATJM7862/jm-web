import { HistoryRecord } from './types';

const DB_NAME = 'jm_web_cache_v1';
const DB_VERSION = 1;
const STORE_IMAGES = 'images';
const STORE_HISTORY = 'history';
const MAX_HISTORY_ITEMS = 20;

interface CachedImageEntry {
  key: string;
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png';
  cachedAt: number;
}

export class IndexedDBCache {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private isSupported(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private openDB(): Promise<IDBDatabase> {
    if (!this.isSupported()) {
      return Promise.reject(new Error('IndexedDB not supported'));
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_IMAGES)) {
          db.createObjectStore(STORE_IMAGES, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_HISTORY)) {
          db.createObjectStore(STORE_HISTORY, { keyPath: 'albumId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return this.dbPromise;
  }

  async getImage(
    key: string
  ): Promise<{ bytes: Uint8Array; mimeType: 'image/jpeg' | 'image/png' } | null> {
    if (!this.isSupported()) return null;
    try {
      const db = await this.openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const store = tx.objectStore(STORE_IMAGES);
        const req = store.get(key);
        req.onsuccess = () => {
          const entry = req.result as CachedImageEntry | undefined;
          if (!entry) {
            resolve(null);
            return;
          }
          resolve({ bytes: entry.bytes, mimeType: entry.mimeType });
        };
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async putImage(
    key: string,
    bytes: Uint8Array,
    mimeType: 'image/jpeg' | 'image/png'
  ): Promise<void> {
    if (!this.isSupported()) return;
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_IMAGES, 'readwrite');
        const store = tx.objectStore(STORE_IMAGES);
        const entry: CachedImageEntry = {
          key,
          bytes,
          mimeType,
          cachedAt: Date.now()
        };
        store.put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore quota or storage errors gracefully
    }
  }

  async addHistory(record: HistoryRecord): Promise<void> {
    if (!this.isSupported()) return;
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_HISTORY, 'readwrite');
        const store = tx.objectStore(STORE_HISTORY);
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      await this.trimHistory();
    } catch {
      // Ignore storage errors
    }
  }

  async listHistory(): Promise<HistoryRecord[]> {
    if (!this.isSupported()) return [];
    try {
      const db = await this.openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_HISTORY, 'readonly');
        const store = tx.objectStore(STORE_HISTORY);
        const req = store.getAll();
        req.onsuccess = () => {
          const items = (req.result as HistoryRecord[]) || [];
          items.sort((a, b) => b.downloadedAt - a.downloadedAt);
          resolve(items.slice(0, MAX_HISTORY_ITEMS));
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  private async trimHistory(): Promise<void> {
    const items = await this.listHistory();
    if (items.length <= MAX_HISTORY_ITEMS) return;
    const db = await this.openDB();
    const toDelete = items.slice(MAX_HISTORY_ITEMS);
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_HISTORY, 'readwrite');
      const store = tx.objectStore(STORE_HISTORY);
      for (const item of toDelete) {
        store.delete(item.albumId);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async clearAll(): Promise<void> {
    if (!this.isSupported()) return;
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve) => {
        const tx = db.transaction([STORE_IMAGES, STORE_HISTORY], 'readwrite');
        tx.objectStore(STORE_IMAGES).clear();
        tx.objectStore(STORE_HISTORY).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore
    }
  }
}
