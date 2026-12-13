import type { DungeonVisualOverride } from "../../three/dungeon/editor/dungeonEditorData";

/**
 * Phase 9B · Dungeon Editor persistence — IndexedDB only (never localStorage / Base64), fully separate from the
 * student save (its own database name; nothing here reads or writes the game's save keys).
 *   projects: dungeonId → { data, files: [{ path, origin, size }], savedAt }
 *   files:    "<dungeonId>::<path>" → Blob (imported models / textures / .bin)
 * Object URLs are created per session from the stored Blobs; they are never saved.
 */
export const EDITOR_DB_NAME = "adventure-academy-dungeon-editor";
const DB_VERSION = 1;

export type StoredFileMeta = { path: string; origin: "imported" | "server"; size: number };
export type StoredProject = { dungeonId: string; data: DungeonVisualOverride; files: StoredFileMeta[]; savedAt: string };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("이 브라우저는 IndexedDB를 지원하지 않습니다.")); return; }
    const request = indexedDB.open(EDITOR_DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects");
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB를 열 수 없습니다."));
  });
}
const done = (transaction: IDBTransaction) => new Promise<void>((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error ?? new Error("저장이 취소되었습니다."));
});
const fileKey = (dungeonId: string, path: string) => `${dungeonId}::${path}`;

/** Saves the project: data + every imported file not stored yet; files no longer used are removed. */
export async function saveEditorProject(dungeonId: string, data: DungeonVisualOverride, files: Map<string, { blob: Blob | null; origin: "imported" | "server" }>): Promise<StoredProject> {
  const db = await openDb();
  try {
    const previous = await readProjectRecord(db, dungeonId);
    const keep = new Set([...files.keys()]);
    const tx = db.transaction(["projects", "files"], "readwrite");
    const fileStore = tx.objectStore("files");
    for (const meta of previous?.files ?? []) if (!keep.has(meta.path)) fileStore.delete(fileKey(dungeonId, meta.path));
    const metas: StoredFileMeta[] = [];
    for (const [path, file] of files) {
      if (file.origin === "imported" && file.blob) fileStore.put(file.blob, fileKey(dungeonId, path));
      metas.push({ path, origin: file.origin, size: file.blob?.size ?? 0 });
    }
    const record: StoredProject = { dungeonId, data: structuredClone(data), files: metas, savedAt: new Date().toISOString() };
    tx.objectStore("projects").put(record, dungeonId);
    await done(tx);
    return record;
  } finally { db.close(); }
}

function readProjectRecord(db: IDBDatabase, dungeonId: string): Promise<StoredProject | null> {
  return new Promise((resolve, reject) => {
    const request = db.transaction("projects", "readonly").objectStore("projects").get(dungeonId);
    request.onsuccess = () => resolve((request.result as StoredProject | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

/** Loads the saved project with its stored files (null when none was saved). */
export async function loadEditorProject(dungeonId: string): Promise<{ record: StoredProject; files: Map<string, Blob> } | null> {
  const db = await openDb();
  try {
    const record = await readProjectRecord(db, dungeonId);
    if (!record) return null;
    const files = new Map<string, Blob>();
    const store = db.transaction("files", "readonly").objectStore("files");
    await Promise.all(record.files.filter((meta) => meta.origin === "imported").map((meta) => new Promise<void>((resolve) => {
      const request = store.get(fileKey(dungeonId, meta.path));
      request.onsuccess = () => { if (request.result instanceof Blob) files.set(meta.path, request.result); resolve(); };
      request.onerror = () => resolve();
    })));
    return { record, files };
  } finally { db.close(); }
}

export async function hasEditorProject(dungeonId: string): Promise<boolean> {
  try { const db = await openDb(); try { return Boolean(await readProjectRecord(db, dungeonId)); } finally { db.close(); } } catch { return false; }
}
