import type { DraftMedia, RecipeDraft } from "../../types/recipe-draft";
import { MAX_DRAFT_PHOTO_BYTES, photoFileIssue } from "./photo-policy";

export function draftPhotoBytes(draft: RecipeDraft): number {
  return (draft.imageFile?.size ?? 0) + draft.steps.reduce((sum, step) => sum + (step.imageFile?.size ?? 0), 0);
}
export function replacementPhotoIssue(draft: RecipeDraft, previous: DraftMedia, file: Blob): string | null {
  return photoFileIssue(file) ?? (draftPhotoBytes(draft) - (previous.imageFile?.size ?? 0) + file.size > MAX_DRAFT_PHOTO_BYTES
    ? "Общий размер локальных фотографий черновика не должен превышать 64 МБ." : null);
}

// Используется при публикации на подэтапе 11.7. Не меняет исходный черновик.
// Последовательная загрузка ограничивает одновременное использование памяти.
export async function resolveDraftPhotos(draft: RecipeDraft, upload: (file: Blob) => Promise<string>): Promise<RecipeDraft> {
  const cache = new Map<Blob, string>();
  async function resolve<T extends DraftMedia>(media: T): Promise<T> {
    if (!media.imageFile) return media;
    let image = cache.get(media.imageFile);
    if (!image) { image = await upload(media.imageFile); cache.set(media.imageFile, image); }
    return { ...media, image, imageFile: null };
  }
  const main = await resolve(draft);
  const steps = [];
  for (const step of draft.steps) steps.push(await resolve(step));
  return { ...main, steps };
}
