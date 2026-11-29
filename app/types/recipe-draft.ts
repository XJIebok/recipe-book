import type { CuisineCode } from "../data/cuisines";
import type { MeasurementUnit, QualitativeQuantity } from "../data/recipes";

// Поля чисел намеренно строковые: незаконченный ввод тоже сохраняется.
export type DraftQuantity =
  | { type: "exact"; amount: string; unit: MeasurementUnit }
  | { type: "range"; min: string; max: string; unit: MeasurementUnit }
  | { type: "qualitative"; value: QualitativeQuantity };
export type DraftIngredient = { key: string; ingredientId: string; quantity: DraftQuantity };
export type DraftMedia = { image: string | null; imageAlt: string; imageFile: Blob | null };
// Старые черновики содержат десятичную долю; новые могут хранить сырой ввод процентов.
export type DraftStepUsage = { ingredientKey: string; fraction: string; fractionFormat?: "percent" };
export type DraftOutput = { key: string; name: string };
export type DraftOutputQuantity = DraftQuantity | { type: "fraction"; percent: string } | { type: "remaining" } | { type: "unspecified" };
export type DraftOutputUsage = { outputKey: string; quantity: DraftOutputQuantity };
export type DraftStep = DraftMedia & {
  key: string;
  description: string;
  durationMinutes: string;
  ingredients: DraftStepUsage[];
  outputs?: DraftOutput[];
  outputUsages?: DraftOutputUsage[];
};
export type RecipeDraft = DraftMedia & {
  title: string;
  summary: string;
  cuisine: CuisineCode | "";
  baseServings: string;
  cookingTimeMinutes: string;
  videoUrl: string;
  ingredients: DraftIngredient[];
  steps: DraftStep[];
};
export const EDITOR_SECTIONS = ["basic", "ingredients", "steps", "preview"] as const;
export type EditorSection = (typeof EDITOR_SECTIONS)[number];
export type EditorMode = "steps" | "all";
export type DraftRecord = {
  version: 1;
  ownerId: string;
  id: string;
  targetSlug: string | null;
  createdAt: number;
  updatedAt: number;
  revision: number;
  mode: EditorMode;
  section: EditorSection;
  draft: RecipeDraft;
};
