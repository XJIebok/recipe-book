import { describe, expect, test } from "vitest";
import { buildChildrenIndex, collectDescendantIds, flattenIngredientTree } from "@/app/lib/ingredient-hierarchy";

const nodes = [
  { id: "red-onion", name: "Красный лук", parentId: "onion" },
  { id: "onion-group", name: "Лук", parentId: null },
  { id: "onion", name: "Репчатый лук", parentId: "onion-group" },
  { id: "leek", name: "Лук-порей", parentId: "onion-group" },
  { id: "potato", name: "Картофель", parentId: null },
];

describe("Иерархия ингредиентов", () => {
  test("включает все уровни потомков", () => {
    expect(new Set(collectDescendantIds("onion-group", buildChildrenIndex(nodes))))
      .toEqual(new Set(["onion-group", "onion", "red-onion", "leek"]));
  });
  test("не включает родителей и соседей", () => {
    expect(new Set(collectDescendantIds("onion", buildChildrenIndex(nodes))))
      .toEqual(new Set(["onion", "red-onion"]));
  });
  test("сохраняет глубину и порядок родитель-потомок", () => {
    const rows = flattenIngredientTree(nodes);
    const index = rows.findIndex(row => row.ingredient.id === "onion");
    expect(index).toBeGreaterThan(rows.findIndex(row => row.ingredient.id === "onion-group"));
    expect(rows.findIndex(row => row.ingredient.id === "red-onion")).toBeGreaterThan(index);
    expect(rows.find(row => row.ingredient.id === "red-onion")?.depth).toBe(2);
    expect(rows).toHaveLength(nodes.length);
  });
  test("защищает обход от циклов", () => {
    const cyclic = [{ id: "a", name: "A", parentId: "b" }, { id: "b", name: "B", parentId: "a" }];
    expect(new Set(collectDescendantIds("a", buildChildrenIndex(cyclic)))).toEqual(new Set(["a", "b"]));
    expect(flattenIngredientTree(cyclic)).toHaveLength(2);
  });
});
