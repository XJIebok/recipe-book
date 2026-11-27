import type { DraftMedia, DraftRecord, DraftStep, RecipeDraft } from "../../types/recipe-draft";

// Blob в React остаётся неизменным. В IndexedDB записываем независимые байты,
// а не повторно используем файловый дескриптор Blob, выданный самой IndexedDB.
type StoredPhoto = { encoding: "array-buffer-v1"; bytes: ArrayBuffer; type: string };
type StoredMedia<T extends DraftMedia> = Omit<T, "imageFile"> & { imageFile: StoredPhoto | null };
type StoredDraft = Omit<StoredMedia<RecipeDraft>, "steps"> & { steps: StoredMedia<DraftStep>[] };
export type StoredDraftRecord = Omit<DraftRecord, "draft"> & { draft: StoredDraft };
const encodedPhotos = new WeakMap<Blob, StoredPhoto>();

export class DraftPhotoReadError extends Error {
  constructor(public readonly location: string) {
    super(`Не удалось прочитать ${location}. Замените или удалите эту фотографию и повторите сохранение.`);
    this.name = "DraftPhotoReadError";
  }
}
async function encodeMedia<T extends DraftMedia>(media: T, location: string): Promise<StoredMedia<T>> {
  let photo: StoredPhoto | null = null;
  if (media.imageFile) {
    const file = media.imageFile;
    photo = encodedPhotos.get(file) ?? null;
    if (!photo) {
      try {
        const bytes = await file.arrayBuffer();
        if (!bytes.byteLength || bytes.byteLength !== file.size) throw new Error("Incomplete photo");
        photo = { encoding: "array-buffer-v1", bytes, type: file.type };
        encodedPhotos.set(file, photo);
      } catch { throw new DraftPhotoReadError(location); }
    }
  }
  return { ...media, imageFile: photo };
}
export async function encodeDraftRecord(record: DraftRecord): Promise<StoredDraftRecord> {
  const main = await encodeMedia(record.draft, "фотографию блюда");
  const steps: StoredMedia<DraftStep>[] = [];
  for (const [index, step] of record.draft.steps.entries()) {
    steps.push(await encodeMedia(step, `фотографию шага ${index + 1}`));
  }
  return { ...record, draft: { ...main, steps } };
}
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
async function decodeMedia(value: unknown): Promise<unknown> {
  if (!isObject(value)) return value;
  const photo = value.imageFile;
  if (photo instanceof Blob) {
    // Старый формат: читаем байты до первой перезаписи записи. Если файл уже
    // нечитаем, оставляем его в модели, чтобы пользователь мог заменить фото,
    // не теряя остальное содержимое черновика. Не удаляем его молча.
    try {
      const bytes = await photo.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength !== photo.size) return value;
      const detached = new Blob([bytes], { type: photo.type });
      encodedPhotos.set(detached, { encoding: "array-buffer-v1", bytes, type: photo.type });
      return { ...value, imageFile: detached };
    } catch { return value; }
  }
  if (isObject(photo) && photo.encoding === "array-buffer-v1" && photo.bytes instanceof ArrayBuffer && typeof photo.type === "string" && photo.bytes.byteLength > 0) {
    const file = new Blob([photo.bytes], { type: photo.type });
    encodedPhotos.set(file, { encoding: "array-buffer-v1", bytes: photo.bytes, type: photo.type });
    return { ...value, imageFile: file };
  }
  // null и некорректные значения оставляем существующей Zod-проверке.
  return value;
}
// Возвращает unknown: окончательную проверку структуры выполняет draft-schema.ts.
export async function decodeDraftRecord(value: unknown): Promise<unknown> {
  if (!isObject(value) || !isObject(value.draft)) return value;
  const main = await decodeMedia(value.draft);
  if (!isObject(main) || !Array.isArray(main.steps)) return { ...value, draft: main };
  const steps: unknown[] = [];
  for (const step of main.steps) steps.push(await decodeMedia(step));
  return { ...value, draft: { ...main, steps } };
}
