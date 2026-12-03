import type { DraftRecord, RecipeDraft } from "../../types/recipe-draft";
import { draftToRecipeInput } from "./converters";
import { validatePublicMedia, type RecipeImportInput } from "../recipe-import/validation";
import { MAX_PUBLICATION_JSON_BYTES, publicationValidationDraft } from "./publication-validation";
import { runPublicationFlow, type PublicationProgress, type PublishedRecipe } from "./publication-flow";
export type { PublicationProgress, PublishedRecipe } from "./publication-flow";

export class PublicationPhotoError extends Error {
  constructor(public readonly target: string, public readonly step: boolean) { super("Не удалось прочитать фотографию. Замените её или удалите."); }
}
export async function checkPublicationPhotos(draft: RecipeDraft) {
  const media = [{ file: draft.imageFile, target: "editor-main-photo", step: false }, ...draft.steps.map(s => ({file:s.imageFile,target:`step-${s.key}-photo`,step:true}))];
  for (const m of media) if (m.file) {
    try {
      const bytes = await m.file.arrayBuffer();
      if (bytes.byteLength !== m.file.size || !bytes.byteLength) throw new Error("Incomplete photo");
      // Проверяем декодирование в браузере до любых HTTP-загрузок.
      const bitmap = await createImageBitmap(m.file);
      try { if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 24_000_000) throw new Error("Invalid size"); } finally { bitmap.close(); }
    } catch { throw new PublicationPhotoError(m.target,m.step); }
  }
}
function checkedInput(draft: RecipeDraft): RecipeImportInput {
  const input = draftToRecipeInput(draft);
  validatePublicMedia(input);
  if (new TextEncoder().encode(JSON.stringify(input)).length > MAX_PUBLICATION_JSON_BYTES) throw new Error("JSON превышает 256 КиБ.");
  return input;
}
export async function publishRecipeRecord(record: DraftRecord, deps: {
  flush: () => Promise<boolean>;
  checkPhotos: (draft: RecipeDraft) => Promise<void>;
  upload: (file: Blob) => Promise<string>;
  write: (input: RecipeImportInput, slug: string | null) => Promise<PublishedRecipe>;
  progress: (progress: PublicationProgress) => void;
}): Promise<PublishedRecipe> {
  return runPublicationFlow(record, {
    ...deps,
    validate: draft => { checkedInput(publicationValidationDraft(draft)); },
    serialize: checkedInput,
  });
}
