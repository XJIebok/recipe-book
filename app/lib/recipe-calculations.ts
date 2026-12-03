import type { IngredientQuantity } from "../data/recipes";

export type RecipeQuantities = Record<number, IngredientQuantity>;

// Создаём независимую копию исходных количеств для локального состояния.
export function createInitialQuantities(
  recipe: { ingredients: readonly { id: number; quantity: IngredientQuantity | null }[] },
): RecipeQuantities {
  return Object.fromEntries(
    recipe.ingredients.flatMap((ingredient) => ingredient.quantity ? [[ingredient.id, { ...ingredient.quantity }]] : []),
  );
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

// Масштабируем только числовые значения; «по вкусу» и т.п. не меняются.
export function scaleQuantity(
  quantity: IngredientQuantity,
  factor: number,
): IngredientQuantity {
  if (quantity.type === "exact") {
    return { ...quantity, amount: quantity.amount * factor };
  }
  if (quantity.type === "range") {
    return { ...quantity, min: quantity.min * factor, max: quantity.max * factor };
  }
  return { ...quantity };
}

// Доля относится к текущему общему количеству, а не к исходным порциям.
// null означает, что конкретный расход на этапе не указан.
export function getStepQuantity(
  quantity: IngredientQuantity,
  fraction: number | null,
): IngredientQuantity | null {
  if (fraction === null || !isPositiveFinite(fraction) || fraction > 1 || quantity.type === "qualitative") {
    return null;
  }
  return scaleQuantity(quantity, fraction);
}

// Весь рецепт масштабируется относительно ТЕКУЩЕГО количества выбранного
// ингредиента. Возвращаем null при некорректных или непредставимых числах.
export function recalculateRecipe(
  quantities: RecipeQuantities,
  servings: number,
  ingredientId: number,
  newAmount: number,
): { quantities: RecipeQuantities; servings: number } | null {
  const selected = quantities[ingredientId];
  if (!selected || selected.type !== "exact" || !isPositiveFinite(selected.amount) || !isPositiveFinite(newAmount)) {
    return null;
  }
  const factor = newAmount / selected.amount;
  const nextServings = servings * factor;
  if (!isPositiveFinite(factor) || !isPositiveFinite(nextServings)) return null;

  const next: RecipeQuantities = {};
  for (const [id, quantity] of Object.entries(quantities)) {
    const scaled = Number(id) === ingredientId
      ? { ...selected, amount: newAmount }
      : scaleQuantity(quantity, factor);
    if (scaled.type === "exact" && !isPositiveFinite(scaled.amount)) return null;
    if (scaled.type === "range" && (!isPositiveFinite(scaled.min) || !isPositiveFinite(scaled.max) || scaled.max <= scaled.min)) return null;
    next[Number(id)] = scaled;
  }
  return { quantities: next, servings: nextServings };
}
