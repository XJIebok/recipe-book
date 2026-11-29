import type { DraftRecord, RecipeDraft } from "../../types/recipe-draft";
import { resolveDraftPhotos } from "./photos";

export type PublicationProgress = { phase: "checking" | "saving" | "photos" | "writing"; done?: number; total?: number };
export type PublishedRecipe = { id: number; slug: string };
// Отдельно от React и сетевого транспорта: порядок операций проверяется без сервера.
export async function runPublicationFlow<T>(record: DraftRecord, deps: {
  validate: (draft: RecipeDraft) => void;
  flush: () => Promise<boolean>;
  checkPhotos: (draft: RecipeDraft) => Promise<void>;
  upload: (file: Blob) => Promise<string>;
  serialize: (draft: RecipeDraft) => T;
  write: (input: T, slug: string | null) => Promise<PublishedRecipe>;
  progress: (progress: PublicationProgress) => void;
}): Promise<PublishedRecipe> {
  deps.progress({phase:"checking"});
  deps.validate(record.draft);
  await deps.checkPhotos(record.draft);
  deps.progress({phase:"saving"});
  if (!(await deps.flush())) throw new Error("Не удалось сохранить локальный черновик. Повторите сохранение перед публикацией.");
  const total = new Set([record.draft.imageFile,...record.draft.steps.map(s=>s.imageFile)].filter(Boolean)).size;
  let done = 0;
  deps.progress({phase:"photos",done,total});
  const resolved = await resolveDraftPhotos(record.draft, async file => {
    const image = await deps.upload(file);
    deps.progress({phase:"photos",done:++done,total});
    return image;
  });
  const input = deps.serialize(resolved);
  deps.progress({phase:"writing"});
  return deps.write(input, record.targetSlug);
}
