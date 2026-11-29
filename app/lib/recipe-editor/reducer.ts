import { outputIndex, removeOutputLinks } from "./preparations";
import type { DraftOutput, DraftOutputQuantity, DraftMedia, DraftIngredient, DraftQuantity, DraftRecord, DraftStep, EditorMode, EditorSection, RecipeDraft } from "../../types/recipe-draft";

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
  | { type: "output-add"; key: string; output: DraftOutput }
  | { type: "output-name"; key: string; outputKey: string; name: string }
  | { type: "output-remove"; key: string; outputKey: string }
  | { type: "output-usage-add"; key: string; outputKey: string }
  | { type: "output-usage-remove"; key: string; outputKey: string }
  | { type: "output-usage-quantity"; key: string; outputKey: string; quantity: DraftOutputQuantity }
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
      const keys = new Set(record.draft.steps.find(step=>step.key===action.key)?.outputs?.map(o=>o.key) ?? []);
      return { ...next, draft: removeOutputLinks({...record.draft,steps:record.draft.steps.filter(step=>step.key!==action.key)},keys) };
    }
    case "step-move": {
      const steps = [...record.draft.steps];
      const index = steps.findIndex((step) => step.key === action.key);
      const target = index + action.direction;
      if (index < 0 || target < 0 || target >= steps.length) return record;
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...next, draft: { ...record.draft, steps } };
    }
    case "output-add":
    case "output-name":
    case "output-remove":
    case "output-usage-add":
    case "output-usage-remove":
    case "output-usage-quantity": {
      const draft=record.draft, index=draft.steps.findIndex(s=>s.key===action.key);
      if(index<0)return record;
      const step=draft.steps[index], outputs=step.outputs??[], usages=step.outputUsages??[];
      let updated:DraftStep;
      if(action.type==="output-add") {
        if(outputs.length>=500||outputIndex(draft).has(action.output.key))return record;
        updated={...step,outputs:[...outputs,action.output]};
      } else if(action.type==="output-name"||action.type==="output-remove") {
        if(!outputs.some(o=>o.key===action.outputKey))return record;
        updated={...step,outputs:action.type==="output-name"?outputs.map(o=>o.key===action.outputKey?{...o,name:action.name}:o):outputs.filter(o=>o.key!==action.outputKey)};
      } else if(action.type==="output-usage-add") {
        const source=outputIndex(draft).get(action.outputKey);
        if(!source||source.index>=index||usages.length>=500||usages.some(u=>u.outputKey===action.outputKey))return record;
        updated={...step,outputUsages:[...usages,{outputKey:action.outputKey,quantity:{type:"unspecified"}}]};
      } else {
        if(!usages.some(u=>u.outputKey===action.outputKey))return record;
        updated={...step,outputUsages:action.type==="output-usage-remove"?usages.filter(u=>u.outputKey!==action.outputKey):usages.map(u=>u.outputKey===action.outputKey?{...u,quantity:action.quantity}:u)};
      }
      const changed={...draft,steps:draft.steps.map((s,i)=>i===index?updated:s)};
      return {...next,draft:action.type==="output-remove"?removeOutputLinks(changed,new Set([action.outputKey])):changed};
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
