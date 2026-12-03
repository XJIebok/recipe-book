import type { DraftIngredient, DraftQuantity } from "../../types/recipe-draft";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import { NUMERIC_UNITS, QUALITATIVE_UNITS } from "../recipe-import/units";
import { ingredientMeasurementSignature, recipeIngredientSchema } from "../recipe-import/validation";
import { draftQuantityToInput } from "./converters";

export function editorUnitOptions(units: readonly MeasurementUnitOptionDTO[]) {
  return {
    numeric: NUMERIC_UNITS.flatMap((code) => {
      const item = units.find((unit) => unit.code === code && unit.kind === "NUMERIC");
      return item ? [{ code, name: item.name }] : [];
    }),
    qualitative: QUALITATIVE_UNITS.flatMap((code) => {
      const item = units.find((unit) => unit.code === code && unit.kind === "QUALITATIVE");
      return item ? [{ code, name: item.name }] : [];
    }),
  };
}
export type EditorUnits = ReturnType<typeof editorUnitOptions>;

export function defaultQuantity(units: EditorUnits): DraftQuantity | null {
  const numeric = units.numeric[0];
  if (numeric) return { type: "exact", amount: "", unit: numeric.code };
  const qualitative = units.qualitative[0];
  return qualitative ? { type: "qualitative", value: qualitative.code } : null;
}

export function changeQuantityType(quantity: DraftQuantity, type: DraftQuantity["type"], units: EditorUnits): DraftQuantity | null {
  if (quantity.type === type) return quantity;
  if (type === "qualitative") {
    const option = units.qualitative[0];
    return option ? { type, value: option.code } : null;
  }
  const unit = quantity.type !== "qualitative" ? quantity.unit : units.numeric[0]?.code;
  if (!unit) return null;
  // При переходе из диапазона не предполагаем, какая граница должна стать точным числом.
  if (type === "exact") return { type, amount: "", unit };
  return { type, min: quantity.type === "exact" ? quantity.amount : "", max: "", unit };
}

export function ingredientQuantityText(quantity: DraftQuantity, units: EditorUnits): string {
  if (quantity.type === "qualitative") return units.qualitative.find((item) => item.code === quantity.value)?.name ?? quantity.value;
  const label = units.numeric.find((item) => item.code === quantity.unit)?.name ?? quantity.unit;
  return `${quantity.type === "exact" ? quantity.amount || "—" : `${quantity.min || "—"}–${quantity.max || "—"}`} ${label}`;
}

// Не запрещаем незавершённый ввод. Подсказки проверяют именно текущие значения.
export function ingredientIssues(items: readonly DraftIngredient[], ingredients: readonly IngredientOptionDTO[], units: EditorUnits): Map<string, string[]> {
  const names = new Set(ingredients.map((item) => item.id));
  const seen = new Map<string, string>();
  const issues = new Map<string, string[]>();
  function add(key: string, message: string) { issues.set(key, [...(issues.get(key) ?? []), message]); }
  for (const item of items) {
    if (!names.has(item.ingredientId)) add(item.key, "Выберите существующий ингредиент из справочника.");
    const q = item.quantity;
    if (q.type === "qualitative" ? !units.qualitative.some((unit) => unit.code === q.value) : !units.numeric.some((unit) => unit.code === q.unit)) {
      add(item.key, "Эта единица отсутствует в актуальном справочнике. Выберите другую.");
    }
    const parsed = recipeIngredientSchema.safeParse({ key: item.key, ingredientId: item.ingredientId, quantity: draftQuantityToInput(q) });
    if (!parsed.success) {
      if (parsed.error.issues.some((issue) => issue.path[0] === "quantity")) {
        add(item.key, q.type === "range" ? "Укажите положительные числа до 999 999 999,999 (до 3 знаков после запятой). Максимум должен быть больше минимума." : "Укажите положительное количество от 0,001 до 999 999 999,999 (до 3 знаков после запятой).");
      }
      if (parsed.error.issues.some((issue) => issue.path[0] === "key")) add(item.key, "Некорректный ключ строки.");
      if (parsed.error.issues.some((issue) => issue.path[0] === "ingredientId") && names.has(item.ingredientId)) add(item.key, "Некорректный идентификатор ингредиента.");
      continue;
    }
    const signature = ingredientMeasurementSignature(parsed.data);
    const earlier = seen.get(signature);
    if (earlier !== undefined) {
      const message = "Такое же количество этого ингредиента уже есть в списке.";
      if (!(issues.get(earlier) ?? []).includes(message)) add(earlier, message);
      add(item.key, message);
    } else seen.set(signature, item.key);
  }
  return issues;
}
