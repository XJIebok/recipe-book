import { parseRecipeImport, type RecipeImportInput } from "../recipe-import/validation";
import { outputQuantityToInput, inputToOutputQuantity, hasPreparations } from "./preparations";
import type { DraftMedia, DraftQuantity, RecipeDraft } from "../../types/recipe-draft";

import { recipePhotoAlt } from "./photo-alt";
import { draftNumber, draftUsageFraction } from "./step-fractions";
export { draftNumber } from "./step-fractions";
export function draftQuantityToInput(q: DraftQuantity) {
  if (q.type === "exact") return { ...q, amount: draftNumber(q.amount) };
  if (q.type === "range") return { ...q, min: draftNumber(q.min), max: draftNumber(q.max) };
  return { ...q };
}
function optionalText(s: string) { return s.trim() || null; }
function mediaInput(media: DraftMedia, alt: string) {
  if (media.imageFile) throw new Error("Сначала загрузите локальную фотографию на сервер.");
  return { image: media.image, imageAlt: media.image ? alt : null };
}

// JSON v1 для обычного рецепта, v2 при наличии заготовок.
export function draftInputCandidate(draft: RecipeDraft) {
  const withPreparations = hasPreparations(draft);
  return {
    formatVersion: withPreparations ? 2 : 1,
    title: draft.title, summary: draft.summary, cuisine: draft.cuisine || null,
    baseServings: draftNumber(draft.baseServings), cookingTimeMinutes: draftNumber(draft.cookingTimeMinutes),
    ...mediaInput(draft, recipePhotoAlt(draft.title)), videoUrl: optionalText(draft.videoUrl),
    ingredients: draft.ingredients.map((item) => ({
      key: item.key, ingredientId: item.ingredientId, quantity: draftQuantityToInput(item.quantity),
    })),
    steps: draft.steps.map((step, index) => ({
      description: step.description, ...mediaInput(step, recipePhotoAlt(draft.title, index + 1)),
      durationMinutes: step.durationMinutes.trim() ? draftNumber(step.durationMinutes) : null,
      ...(withPreparations ? {outputs: step.outputs ?? [], outputUsages: (step.outputUsages ?? []).map(usage => ({outputKey:usage.outputKey,quantity:outputQuantityToInput(usage.quantity)}))} : {}),
      ingredients: step.ingredients.map((usage) => ({
        ingredientKey: usage.ingredientKey,
        fraction: draftUsageFraction(usage),
      })),
    })),
  };
}

export function draftToRecipeInput(draft: RecipeDraft): RecipeImportInput {
  return parseRecipeImport(draftInputCandidate(draft));
}

// Импорт сначала проходит ту же схему. Локальные ключи ингредиентов сохраняются.
export function recipeInputToDraft(raw: unknown, makeKey: () => string): RecipeDraft {
  const input = parseRecipeImport(raw);
  return {
    title: input.title, summary: input.summary, cuisine: input.cuisine ?? "",
    baseServings: String(input.baseServings), cookingTimeMinutes: String(input.cookingTimeMinutes),
    image: input.image ?? null, imageAlt: input.imageAlt ?? "", imageFile: null,
    videoUrl: input.videoUrl ?? "",
    ingredients: input.ingredients.map((item) => {
      const q = item.quantity;
      const quantity: DraftQuantity = q.type === "exact" ? { ...q, amount: String(q.amount) }
        : q.type === "range" ? { ...q, min: String(q.min), max: String(q.max) } : { ...q };
      return { key: item.key, ingredientId: item.ingredientId, quantity };
    }),
    steps: input.steps.map((step) => ({
      key: makeKey(), description: step.description, image: step.image ?? null,
      imageAlt: step.imageAlt ?? "", imageFile: null,
      durationMinutes: step.durationMinutes == null ? "" : String(step.durationMinutes),
      ...(step.outputs !== undefined ? {outputs:step.outputs} : {}),
      ...(step.outputUsages !== undefined ? {outputUsages:step.outputUsages.map(u=>({outputKey:u.outputKey,quantity:inputToOutputQuantity(u.quantity)}))} : {}),
      ingredients: (step.ingredients ?? []).map((usage) => ({
        ingredientKey: usage.ingredientKey, fraction: usage.fraction == null ? "" : String(usage.fraction),
      })),
    })),
  };
}
