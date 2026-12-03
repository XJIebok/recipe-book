import { describe, expect, test } from "vitest";
import { parseRecipeFilters, RecipeFilterError } from "@/app/validation/recipe-filters";
import { recipeFilterParams } from "@/app/lib/recipe-search-params";

describe("Фильтры каталога", () => {
  test("нормализует запрос и удаляет повторяющиеся ингредиенты", () => {
    const params = new URLSearchParams([
      ["q", "  блины  "], ["cuisine", "RUSSIAN"],
      ["ingredient", "milk"], ["ingredient", "flour"], ["ingredient", "milk"],
    ]);
    expect(parseRecipeFilters(params)).toEqual({ q: "блины", cuisine: "RUSSIAN", ingredientIds: ["flour", "milk"] });
  });
  test("принимает пустой запрос", () => {
    expect(parseRecipeFilters(new URLSearchParams())).toEqual({ q: undefined, cuisine: undefined, ingredientIds: [] });
  });
  test("отклоняет неизвестную кухню", () => {
    expect(() => parseRecipeFilters(new URLSearchParams("cuisine=UNKNOWN"))).toThrow(RecipeFilterError);
  });
  test("отклоняет повторение одиночного параметра", () => {
    expect(() => parseRecipeFilters(new URLSearchParams("q=a&q=b"))).toThrow(RecipeFilterError);
  });
  test("отклоняет пустой ID ингредиента", () => {
    expect(() => parseRecipeFilters(new URLSearchParams("ingredient="))).toThrow(RecipeFilterError);
  });
  test("согласует клиентскую сериализацию и серверную валидацию", () => {
    const filters = { q: "суп", cuisine: "HOME_STYLE" as const, ingredientIds: ["water", "potato"] };
    expect(parseRecipeFilters(recipeFilterParams(filters))).toEqual({ ...filters, ingredientIds: ["potato", "water"] });
  });
});
