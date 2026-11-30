// Saved runs, kept in this browser (IndexedDB), plus the ready-made September 2026 results.
// A saved run is the whole run file, so it can be shown on the map again and compared later.
import { decodeRun, encodeRun, type RunFileData, type RunFileHeader } from './sim/runfile.ts';
import { PRESET_GROUPS, type PresetGroup } from './data/presets.ts';

const DB = 'bfs-runs', HEADS = 'headers', FILES = 'files';

export interface SavedRun { key: string; header: RunFileHeader; bytes: number }

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('This browser cannot store runs')); return; }
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(HEADS)) d.createObjectStore(HEADS);
        if (!d.objectStoreNames.contains(FILES)) d.createObjectStore(FILES);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open the saved runs'));
    });
  }
  return dbPromise;
}

function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    const r = fn(t);
    t.oncomplete = () => resolve(r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Storage is full or not allowed'));
  }));
}

/** Runs saved in this browser, newest first. */
export let savedRuns: SavedRun[] = [];
const listeners = new Set<() => void>();
export const onSavedChange = (fn: () => void) => { listeners.add(fn); };
const changed = () => { for (const f of listeners) f(); };

export async function loadSavedList() {
  try {
    const d = await db();
    const out: SavedRun[] = await new Promise((resolve, reject) => {
      const items: SavedRun[] = [];
      const cur = d.transaction(HEADS, 'readonly').objectStore(HEADS).openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) { resolve(items); return; }
        const v = c.value as { header: RunFileHeader; bytes: number };
        items.push({ key: String(c.key), header: v.header, bytes: v.bytes });
        c.continue();
      };
      cur.onerror = () => reject(cur.error);
    });
    savedRuns = out.sort((a, b) => b.header.savedAt.localeCompare(a.header.savedAt));
  } catch { savedRuns = []; }
  changed();
  return savedRuns;
}

export async function saveRun(header: RunFileHeader, data: RunFileData): Promise<SavedRun> {
  const packed = await encodeRun(header, data);
  return storePacked(header, packed);
}

async function storePacked(header: RunFileHeader, packed: Uint8Array): Promise<SavedRun> {
  const key = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await tx([HEADS, FILES], 'readwrite', (t) => {
    t.objectStore(HEADS).put({ header, bytes: packed.length }, key);
    t.objectStore(FILES).put(packed, key);
  });
  const s = { key, header, bytes: packed.length };
  savedRuns = [s, ...savedRuns];
  changed();
  return s;
}

export async function openSaved(key: string): Promise<{ header: RunFileHeader; data: RunFileData }> {
  const packed = await tx<Uint8Array>([FILES], 'readonly', (t) => t.objectStore(FILES).get(key));
  if (!packed) throw new Error('This saved run is gone');
  return decodeRun(packed);
}

export async function packedSaved(key: string): Promise<Uint8Array | undefined> {
  return tx<Uint8Array>([FILES], 'readonly', (t) => t.objectStore(FILES).get(key));
}

export async function renameSaved(key: string, name: string) {
  const s = savedRuns.find((x) => x.key === key);
  if (!s) return;
  s.header = { ...s.header, name: { en: name, th: name } };
  await tx([HEADS], 'readwrite', (t) => { t.objectStore(HEADS).put({ header: s.header, bytes: s.bytes }, key); });
  changed();
}

export async function deleteSaved(key: string) {
  await tx([HEADS, FILES], 'readwrite', (t) => { t.objectStore(HEADS).delete(key); t.objectStore(FILES).delete(key); });
  savedRuns = savedRuns.filter((x) => x.key !== key);
  changed();
}

/** A run file someone shared (downloaded from "Download"): stored like a saved run. */
export async function importFile(file: Blob): Promise<SavedRun> {
  const packed = new Uint8Array(await file.arrayBuffer());
  const { header } = await decodeRun(packed); // checks it is a valid run file
  return storePacked({ ...header, savedAt: new Date().toISOString() }, packed);
}

// ---------------------------------------------------------------- ready-made results
export const PRESETS = PRESET_GROUPS;
const presetCache = new Map<string, Promise<{ header: RunFileHeader; data: RunFileData }>>();
/** Headers of ready-made results opened in this session (for comparing). */
export const openedPresets = new Map<string, RunFileHeader>();

export function loadPreset(p: PresetGroup, base: string, onProgress?: (share: number) => void) {
  let pr = presetCache.get(p.id);
  if (!pr) {
    pr = (async () => {
      const res = await fetch(`${base}presets/${p.id}.bfsrun`);
      if (!res.ok) throw new Error(`Could not download the ready-made result (${res.status})`);
      const total = +(res.headers.get('content-length') || 0);
      let bytes: Uint8Array;
      if (res.body && total && onProgress) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value); got += value.length;
          onProgress(Math.min(1, got / total));
        }
        bytes = new Uint8Array(got);
        let o = 0;
        for (const c of chunks) { bytes.set(c, o); o += c.length; }
      } else bytes = new Uint8Array(await res.arrayBuffer());
      const run = await decodeRun(bytes);
      openedPresets.set(p.id, run.header);
      changed();
      return run;
    })();
    presetCache.set(p.id, pr);
    pr.catch(() => presetCache.delete(p.id));
  }
  return pr;
}
