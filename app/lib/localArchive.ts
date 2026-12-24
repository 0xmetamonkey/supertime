'use client';

export interface LocalArchiveItem {
  id: string;
  title: string;
  mode: 'video' | 'audio';
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  createdAt: number;
  blob: Blob;
  filterLabel?: string;
  /** True once uploaded & attached to the creator's Believer subscription pack */
  sharedWithBelievers: boolean;
  sharedUrl?: string;
  sharedPostId?: string;
  sharedAt?: number;
}

const DB_NAME = 'supertime_local_archive';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';

function openArchiveDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('Local archive storage (IndexedDB) is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open local archive.'));
  });
}

export async function saveLocalRecording(item: LocalArchiveItem): Promise<void> {
  const db = await openArchiveDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save recording locally.'));
    });
  } finally {
    db.close();
  }
}

export async function listLocalRecordings(): Promise<LocalArchiveItem[]> {
  const db = await openArchiveDB();
  try {
    const items = await new Promise<LocalArchiveItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as LocalArchiveItem[]) || []);
      req.onerror = () => reject(req.error || new Error('Failed to read local archive.'));
    });
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    db.close();
  }
}

export async function deleteLocalRecording(id: string): Promise<void> {
  const db = await openArchiveDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete recording.'));
    });
  } finally {
    db.close();
  }
}

export async function markRecordingShared(
  id: string,
  meta: { sharedUrl: string; sharedPostId: string }
): Promise<LocalArchiveItem | null> {
  const db = await openArchiveDB();
  try {
    return await new Promise<LocalArchiveItem | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);

      getReq.onsuccess = () => {
        const existing = getReq.result as LocalArchiveItem | undefined;
        if (!existing) {
          resolve(null);
          return;
        }
        const updated: LocalArchiveItem = {
          ...existing,
          sharedWithBelievers: true,
          sharedUrl: meta.sharedUrl,
          sharedPostId: meta.sharedPostId,
          sharedAt: Date.now(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      getReq.onerror = () => reject(getReq.error || new Error('Failed to update recording.'));
      tx.onerror = () => reject(tx.error || new Error('Failed to mark recording as shared.'));
    });
  } finally {
    db.close();
  }
}

export function resolveRecordingExtension(mimeType: string, mode: 'video' | 'audio'): string {
  const clean = (mimeType || '').toLowerCase();
  if (clean.includes('mp4')) return mode === 'audio' ? 'm4a' : 'mp4';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  return 'webm';
}

export function downloadLocalBlob(blob: Blob, title: string, mimeType: string, mode: 'video' | 'audio'): void {
  const ext = resolveRecordingExtension(mimeType, mode);
  const safeBase =
    (title || `supertime-${mode}`)
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || `supertime-${mode}`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeBase}.${ext}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDurationSec(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
