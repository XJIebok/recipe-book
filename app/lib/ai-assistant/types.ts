import type { CuisineCode } from "../../data/cuisines";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";

export type AiSource = "description" | "text" | "image";
export type AiTransfer = "preserve" | "adapt";
export type AiPromptRequest = {
  source: AiSource;
  sourceText: string;
  transfer: AiTransfer;
  servings: string;
  cuisine: CuisineCode | "";
  notes: string;
};
export type AiDictionaries = {
  ingredients: readonly IngredientOptionDTO[];
  units: readonly MeasurementUnitOptionDTO[];
  cuisines: readonly CuisineCode[];
};
export const MAX_SOURCE_LENGTH = 30_000;
export const MAX_NOTES_LENGTH = 4_000;
export type AiPromptResult = { text: string; ingredientCount: number; unitCount: number; source: AiSource };
