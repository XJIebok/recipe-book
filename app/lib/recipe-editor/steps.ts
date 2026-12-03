import type { DraftIngredient, DraftStep, DraftStepUsage, RecipeDraft } from "../../types/recipe-draft";
import { recipeIngredientSchema, recipeStepSchema, stepFractionSchema } from "../recipe-import/validation";
import { getStepQuantity } from "../recipe-calculations";
import { draftQuantityToInput } from "./converters";
import { ingredientQuantityText, type EditorUnits } from "./ingredients";
import { draftNumber, draftUsageFraction } from "./step-fractions";

export function emptyDraftStep(key: string): DraftStep {
  return { key, description: "", durationMinutes: "", image: null, imageAlt: "", imageFile: null, ingredients: [] };
}

export function stepIssues(draft: RecipeDraft): Map<string, string[]> {
  const byKey = new Map(draft.ingredients.map((item) => [item.key, item]));
  const result = new Map<string, string[]>();
  for (const step of draft.steps) {
    const messages = new Set<string>();
    const check = recipeStepSchema.safeParse({
      description: step.description,
      durationMinutes: step.durationMinutes.trim() ? draftNumber(step.durationMinutes) : null,
      ingredients: step.ingredients.map((usage) => ({ ingredientKey: usage.ingredientKey, fraction: draftUsageFraction(usage) })),
    });
    if (!check.success) for (const issue of check.error.issues) {
      if (issue.path[0] === "description") messages.add("Введите описание шага (до 10 000 символов).");
      else if (issue.path[0] === "durationMinutes") messages.add("Время шага должно быть целым неотрицательным числом в допустимом диапазоне.");
      else messages.add("Проверьте связи и проценты ингредиентов: больше 0, не больше 100, до 4 знаков после запятой.");
    }
    if (step.description.includes("\u0000")) messages.add("Описание содержит недопустимый нулевой символ.");
    const used = new Set<string>();
    for (const usage of step.ingredients) {
      const ingredient = byKey.get(usage.ingredientKey);
      if (!ingredient?.ingredientId) messages.add("В шаге есть ссылка на незаполненную или отсутствующую позицию состава.");
      if (used.has(usage.ingredientKey)) messages.add("Одна позиция состава не может быть добавлена дважды в один шаг.");
      used.add(usage.ingredientKey);
      if (ingredient?.quantity.type === "qualitative" && draftUsageFraction(usage) !== null) messages.add("Для качественного количества долю не задаём.");
    }
    if (messages.size) result.set(step.key, [...messages]);
  }
  return result;
}

// Не блокируем повторное использование: один продукт может фигурировать на разных этапах.
export function fractionTotals(draft: RecipeDraft): Map<string, number> {
  const totals = new Map<string, number>();
  for (const step of draft.steps) for (const usage of step.ingredients) {
    const fraction = draftUsageFraction(usage);
    if (fraction !== null && stepFractionSchema.safeParse(fraction).success) {
      totals.set(usage.ingredientKey, (totals.get(usage.ingredientKey) ?? 0) + Math.round(fraction * 1e6));
    }
  }
  return totals;
}

export function validIngredientQuantity(item: DraftIngredient) {
  return recipeIngredientSchema.safeParse({ key: item.key, ingredientId: item.ingredientId, quantity: draftQuantityToInput(item.quantity) });
}

// Используем тот же пересчёт доли, что и на подробной странице рецепта.
export function usageQuantityText(item: DraftIngredient, usage: DraftStepUsage, units: EditorUnits): string {
  const fraction = draftUsageFraction(usage);
  if (item.quantity.type === "qualitative") return fraction === null ? ingredientQuantityText(item.quantity, units) : "Доля не применяется";
  if (fraction === null) return "Количество не указано";
  if (!stepFractionSchema.safeParse(fraction).success) return "Некорректная доля";
  const parsed = validIngredientQuantity(item);
  if (!parsed.success) return "Уточните общее количество";
  const scaled = getStepQuantity(parsed.data.quantity, fraction);
  if (!scaled || scaled.type === "qualitative") return "Количество не указано";
  const label = units.numeric.find((unit) => unit.code === scaled.unit)?.name ?? scaled.unit;
  // Форматирование до тысячных с точным десятичным округлением. В БД
  // количество имеет 3 знака, доля — 6. Делим множимое на части,
  // чтобы промежуточное произведение не вышло за Number.MAX_SAFE_INTEGER.
  const millionths = Math.round(fraction * 1_000_000);
  const formatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 });
  function format(original: number) {
    const input = Math.round(original * 1000);
    const low = (input % 1_000_000) * millionths;
    const whole = Math.floor(input / 1_000_000) * millionths + Math.floor(low / 1_000_000);
    const remainder = low % 1_000_000;
    if (whole === 0) return { text: "< 0,001", approximate: false };
    const rounded = (whole + (remainder >= 500_000 ? 1 : 0)) / 1000;
    return { text: formatter.format(rounded), approximate: remainder !== 0 };
  }
  const original = parsed.data.quantity;
  if (scaled.type === "exact" && original.type === "exact") {
    const amount = format(original.amount);
    return `${amount.approximate ? "≈ " : ""}${amount.text} ${label}`;
  }
  if (scaled.type === "range" && original.type === "range") {
    const min = format(original.min);
    const max = format(original.max);
    const prefix = min.approximate || max.approximate ? "≈ " : "";
    return `${prefix}${min.text}–${max.text} ${label}`;
  }
  return "Количество не указано";
}
