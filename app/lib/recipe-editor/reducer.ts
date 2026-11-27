import type { DraftMedia, DraftIngredient, DraftQuantity, DraftRecord, DraftStep, EditorMode, EditorSection, RecipeDraft } from "../../types/recipe-draft";

export type EditorAction =
  | { type: "basic"; patch: Partial<Pick<RecipeDraft, "title" | "summary" | "cuisine" | "baseServings" | "cookingTimeMinutes" | "videoUrl" | "imageAlt">> }
  | { type: "recipe-photo"; patch: Partial<DraftMedia> }
  | { type: "step-photo"; key: string; patch: Partial<DraftMedia> }
  | { type: "replace-draft"; draft: RecipeDraft }
  | { type: "ingredient-add"; ingredient: DraftIngredient }
  | { type: "ingredient-select"; key: string; ingredientId: string }
  | { type: "ingredient-quantity"; key: string; quantity: DraftQuantity }
  | { type: "ingredient-remove"; key: string }
  | { type: "ingredient-move"; key: string; direction: -1 | 1 }
  | { type: "step-add"; step: DraftStep }
  | { type: "step-patch"; key: string; patch: Partial<Pick<DraftStep, "description" | "durationMinutes">> }
  | { type: "step-remove"; key: string }
  | { type: "step-move"; key: string; direction: -1 | 1 }
  | { type: "step-usage-add"; key: string; ingredientKey: string }
  | { type: "step-usage-remove"; key: string; ingredientKey: string }
  | { type: "step-usage-percent"; key: string; ingredientKey: string; percent: string }
  | { type: "mode"; mode: EditorMode }
  | { type: "section"; section: EditorSection };

// Время и идентификаторы передаются извне: reducer остаётся чистым.
export type TimedEditorAction = EditorAction & { now: number };
export function recipeEditorReducer(record: DraftRecord, action: TimedEditorAction): DraftRecord {
  const next = { ...record, revision: record.revision + 1, updatedAt: action.now };
  switch (action.type) {
    case "basic": return { ...next, draft: { ...record.draft, ...action.patch } };
    case "recipe-photo": return { ...next, draft: { ...record.draft, ...action.patch } };
    case "step-photo": {
      if (!record.draft.steps.some((step) => step.key === action.key)) return record;
      return { ...next, draft: { ...record.draft, steps: record.draft.steps.map((step) => step.key === action.key ? { ...step, ...action.patch } : step) } };
    }
    case "replace-draft": return { ...next, draft: action.draft };
    case "ingredient-add": {
      if (record.draft.ingredients.length >= 500 || record.draft.ingredients.some((item) => item.key === action.ingredient.key)) return record;
      return { ...next, draft: { ...record.draft, ingredients: [...record.draft.ingredients, action.ingredient] } };
    }
    case "ingredient-select": {
      if (!record.draft.ingredients.some((item) => item.key === action.key)) return record;
      return { ...next, draft: { ...record.draft, ingredients: record.draft.ingredients.map((item) => item.key === action.key ? { ...item, ingredientId: action.ingredientId } : item) } };
    }
    case "ingredient-quantity": {
      if (!record.draft.ingredients.some((item) => item.key === action.key)) return record;
      // Качественное количество не может иметь числовой доли на шаге.
      const steps = action.quantity.type === "qualitative" ? record.draft.steps.map((step) => ({
        ...step, ingredients: step.ingredients.map((usage) => usage.ingredientKey === action.key ? { ingredientKey: usage.ingredientKey, fraction: "" } : usage),
      })) : record.draft.steps;
      return { ...next, draft: { ...record.draft, steps, ingredients: record.draft.ingredients.map((item) => item.key === action.key ? { ...item, quantity: action.quantity } : item) } };
    }
    case "ingredient-remove": {
      if (!record.draft.ingredients.some((item) => item.key === action.key)) return record;
      return { ...next, draft: { ...record.draft,
        ingredients: record.draft.ingredients.filter((item) => item.key !== action.key),
        steps: record.draft.steps.map((step) => ({ ...step, ingredients: step.ingredients.filter((usage) => usage.ingredientKey !== action.key) })),
      } };
    }
    case "ingredient-move": {
      const ingredients = [...record.draft.ingredients];
      const index = ingredients.findIndex((item) => item.key === action.key);
      const target = index + action.direction;
      if (index < 0 || target < 0 || target >= ingredients.length) return record;
      [ingredients[index], ingredients[target]] = [ingredients[target], ingredients[index]];
      return { ...next, draft: { ...record.draft, ingredients } };
    }
    case "step-add": {
      if (record.draft.steps.length >= 500 || record.draft.steps.some((step) => step.key === action.step.key)) return record;
      return { ...next, draft: { ...record.draft, steps: [...record.draft.steps, action.step] } };
    }
    case "step-remove": {
      if (!record.draft.steps.some((step) => step.key === action.key)) return record;
      return { ...next, draft: { ...record.draft, steps: record.draft.steps.filter((step) => step.key !== action.key) } };
    }
    case "step-move": {
      const steps = [...record.draft.steps];
      const index = steps.findIndex((step) => step.key === action.key);
      const target = index + action.direction;
      if (index < 0 || target < 0 || target >= steps.length) return record;
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...next, draft: { ...record.draft, steps } };
    }
    case "step-patch":
    case "step-usage-add":
    case "step-usage-remove":
    case "step-usage-percent": {
      const step = record.draft.steps.find((item) => item.key === action.key);
      if (!step) return record;
      let updated: DraftStep;
      if (action.type === "step-patch") updated = { ...step, ...action.patch };
      else {
        const used = step.ingredients.some((usage) => usage.ingredientKey === action.ingredientKey);
        const ingredient = record.draft.ingredients.find((item) => item.key === action.ingredientKey);
        if (action.type === "step-usage-add") {
          if (used || !ingredient?.ingredientId || step.ingredients.length >= 500) return record;
          updated = { ...step, ingredients: [...step.ingredients, { ingredientKey: action.ingredientKey, fraction: "" }] };
        } else if (action.type === "step-usage-remove") {
          if (!used) return record;
          updated = { ...step, ingredients: step.ingredients.filter((usage) => usage.ingredientKey !== action.ingredientKey) };
        } else {
          if (!used || !ingredient || ingredient.quantity.type === "qualitative") return record;
          updated = { ...step, ingredients: step.ingredients.map((usage) => usage.ingredientKey === action.ingredientKey
            ? { ...usage, fraction: action.percent, fractionFormat: "percent" as const } : usage) };
        }
      }
      return { ...next, draft: { ...record.draft, steps: record.draft.steps.map((item) => item.key === step.key ? updated : item) } };
    }
    case "mode": return { ...next, mode: action.mode };
    case "section": return { ...next, section: action.section };
  }
}
