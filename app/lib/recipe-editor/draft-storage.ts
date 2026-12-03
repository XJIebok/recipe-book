import type { DraftRecord, EditorMode } from "../../types/recipe-draft";
import { parseDraftRecord } from "./draft-schema";
import { decodeDraftRecord, encodeDraftRecord, DraftPhotoReadError } from "./draft-media-storage";

const DB_NAME = "recipe-book-editor";
const STORE = "drafts";
export class DraftConflictError extends Error {
  constructor() { super("Черновик изменён или удалён в другой вкладке. Откройте сохранённую версию заново."); }
}
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: ["ownerId", "id"] });
      store.createIndex("ownerId", "ownerId");
    };
    request.onerror = () => reject(request.error);
    let blocked = false;
    request.onblocked = () => { blocked = true; reject(new Error("Закройте другие вкладки редактора и повторите попытку.")); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// Результат возвращается только после commit транзакции, не после успеха отдельного запроса.
async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void, fail: (error: unknown) => void) => void): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result: T;
      let failure: unknown;
      const fail = (error: unknown) => { failure = error; tx.abort(); };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("Транзакция черновика прервана."));
      try { run(tx.objectStore(STORE), (value) => { result = value; }, fail); }
      catch (error) { fail(error); }
    });
  } finally { db.close(); }
}

export async function listDrafts(ownerId: string): Promise<DraftRecord[]> {
  const values = await transaction<unknown[]>("readonly", (store, done) => {
    const request = store.index("ownerId").getAll(ownerId);
    request.onsuccess = () => done(request.result);
  });
  const records = await Promise.all(values.map(async (value) => parseDraftRecord(await decodeDraftRecord(value))));
  return records.filter((record) => record.ownerId === ownerId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
// Читаем только нужный черновик, не декодируя фотографии остальных.
export async function readDraft(ownerId: string, id: string): Promise<DraftRecord | null> {
  const raw = await transaction<unknown>("readonly", (store, done) => {
    const request = store.get([ownerId, id]);
    request.onsuccess = () => done(request.result);
  });
  return raw === undefined ? null : parseDraftRecord(await decodeDraftRecord(raw));
}

// Поиск и создание черновика правки атомарны даже в разных вкладках.
export async function resumeOrCreateEditDraft(candidate: DraftRecord): Promise<DraftRecord> {
  if (!candidate.targetSlug) throw new Error("Не указан редактируемый рецепт.");
  const stored = await encodeDraftRecord(candidate);
  const raw = await transaction<unknown>("readwrite", (store, done) => {
    const request = store.index("ownerId").openCursor(candidate.ownerId);
    let latest: { targetSlug: string; updatedAt: number } | undefined;
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const value = cursor.value;
        if (value.targetSlug === candidate.targetSlug && (!latest || value.updatedAt > latest.updatedAt)) latest = value;
        cursor.continue();
      } else if (latest) done(latest);
      else {
        const write = store.add(stored);
        write.onsuccess = () => done(stored);
      }
    };
  });
  return parseDraftRecord(await decodeDraftRecord(raw));
}
export async function createDraft(record: DraftRecord): Promise<void> {
  const stored = await encodeDraftRecord(record);
  return transaction<void>("readwrite", (store, done) => {
    const request = store.add(stored);
    request.onsuccess = () => done(undefined);
  });
}

// Проверка версии и запись находятся в одной readwrite-транзакции.
export async function saveDraft(record: DraftRecord, expectedRevision: number): Promise<void> {
  // Чтение Blob асинхронно: готовим байты ДО начала транзакции IndexedDB.
  const stored = await encodeDraftRecord(record);
  return transaction<void>("readwrite", (store, done, fail) => {
    const read = store.get([record.ownerId, record.id]);
    read.onsuccess = () => {
      try {
        if (!read.result || read.result.revision !== expectedRevision || record.revision <= expectedRevision) {
          fail(new DraftConflictError()); return;
        }
        const write = store.put(stored);
        write.onsuccess = () => done(undefined);
      } catch (error) { fail(error); }
    };
  });
}
// Перед отправкой на сервер проверяем, что запись не удалена и не заменена другой вкладкой.
export function assertDraftRevision(record: DraftRecord): Promise<void> {
  return transaction<void>("readonly", (store, done, fail) => {
    const read = store.get([record.ownerId, record.id]);
    read.onsuccess = () => {
      if (!read.result || read.result.revision !== record.revision) { fail(new DraftConflictError()); return; }
      done(undefined);
    };
  });
}
export function deleteDraft(record: DraftRecord): Promise<void> {
  return transaction<void>("readwrite", (store, done, fail) => {
    const read = store.get([record.ownerId, record.id]);
    read.onsuccess = () => {
      try {
        if (!read.result || read.result.revision !== record.revision) {
          fail(new DraftConflictError()); return;
        }
        const write = store.delete([record.ownerId, record.id]);
        write.onsuccess = () => done(undefined);
      } catch (error) { fail(error); }
    };
  });
}
export function preferredMode(ownerId: string): EditorMode {
  try { return localStorage.getItem(`recipe-book-editor-mode:${ownerId}`) === "all" ? "all" : "steps"; }
  catch { return "steps"; }
}
export function rememberMode(ownerId: string, mode: EditorMode) {
  try { localStorage.setItem(`recipe-book-editor-mode:${ownerId}`, mode); } catch { /* необязательная настройка */ }
}
export function draftStorageMessage(cause: unknown) {
  if (cause instanceof DraftConflictError || cause instanceof DraftPhotoReadError) return cause.message;
  const name = cause instanceof Error ? cause.name : "UnknownError";
  // Не выводим содержимое черновика, только диагностическое имя ошибки.
  console.warn("[recipe-editor] IndexedDB:", name);
  if (name === "QuotaExceededError") return "Не хватает места в локальном хранилище. Освободите место и повторите сохранение.";
  if (name === "NotReadableError" || name === "NotFoundError") return `Не удалось прочитать локальные данные (${name}). Не удаляйте черновик; попробуйте заменить проблемное фото.`;
  return `Не удалось работать с локальным хранилищем (${name}). Повторите сохранение или проверьте настройки браузера.`;
}
