import { describe, expect, test } from "vitest";
import { createInitialQuantities, getStepQuantity, recalculateRecipe, scaleQuantity, type RecipeQuantities } from "@/app/lib/recipe-calculations";

const exact = { type: "exact", amount: 200, unit: "g" } as const;
const range = { type: "range", min: 100, max: 150, unit: "ml" } as const;
const qualitative = { type: "qualitative", value: "to-taste" } as const;

describe("Пересчёт ингредиентов", () => {
  test("масштабирует точное количество", () => {
    expect(scaleQuantity(exact, 2)).toEqual({ ...exact, amount: 400 });
  });
  test("масштабирует обе границы диапазона", () => {
    expect(scaleQuantity(range, 0.5)).toEqual({ ...range, min: 50, max: 75 });
  });
  test("не изменяет качественное количество", () => {
    expect(scaleQuantity(qualitative, 3)).toEqual(qualitative);
  });
  test("учитывает долю ингредиента на шаге", () => {
    expect(getStepQuantity(exact, 0.25)).toEqual({ ...exact, amount: 50 });
  });
  test("не вычисляет неизвестную или некорректную долю", () => {
    for (const fraction of [null, 0, -1, 1.1, NaN]) {
      expect(getStepQuantity(exact, fraction)).toBeNull();
    }
    expect(getStepQuantity(qualitative, 1)).toBeNull();
  });
  test("пропорционально меняет порции и состав без мутации исходных данных", () => {
    const initial: RecipeQuantities = { 1: { ...exact }, 2: { ...range }, 3: { ...qualitative } };
    expect(recalculateRecipe(initial, 4, 1, 300)).toEqual({
      servings: 6,
      quantities: {
        1: { ...exact, amount: 300 },
        2: { ...range, min: 150, max: 225 },
        3: qualitative,
      },
    });
    expect(initial).toEqual({ 1: exact, 2: range, 3: qualitative });
  });
  test("отклоняет невозможный пересчёт", () => {
    const initial: RecipeQuantities = { 1: { ...exact }, 2: { ...range } };
    expect(recalculateRecipe(initial, 4, 1, 0)).toBeNull();
    expect(recalculateRecipe(initial, 4, 1, Infinity)).toBeNull();
    expect(recalculateRecipe(initial, 4, 2, 200)).toBeNull();
    expect(recalculateRecipe(initial, 4, 99, 200)).toBeNull();
  });
  test("копирует начальные количества и пропускает null", () => {
    const quantities = createInitialQuantities({ ingredients: [{ id: 1, quantity: exact }, { id: 2, quantity: null }] });
    expect(quantities).toEqual({ 1: exact });
    expect(quantities[1]).not.toBe(exact);
  });
});
