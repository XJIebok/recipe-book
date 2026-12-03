import type { RecipeDetailsDTO } from "../../types/recipes";
import type { DraftRecord, EditorMode, RecipeDraft } from "../../types/recipe-draft";
import { inputToOutputQuantity } from "./preparations";
import { newDraftRecord } from "./draft";

// ID позиции, а не ID продукта: один продукт может входить в состав несколько раз.
export function recipeDetailsToDraft(recipe: RecipeDetailsDTO): RecipeDraft {
  const keys = new Map(recipe.ingredients.map(item => [item.id, `ingredient-${item.id}`]));
  return {
    title: recipe.title, summary: recipe.summary, cuisine: recipe.cuisine ?? "",
    baseServings: String(recipe.baseServings), cookingTimeMinutes: String(recipe.cookingTimeMinutes),
    image: recipe.image, imageAlt: recipe.imageAlt ?? "", imageFile: null, videoUrl: recipe.videoUrl ?? "",
    ingredients: recipe.ingredients.map(item => {
      const q = item.quantity;
      return { key: `ingredient-${item.id}`, ingredientId: item.ingredientId,
        quantity: q.type === "exact" ? { ...q, amount: String(q.amount) } : q.type === "range" ? { ...q, min: String(q.min), max: String(q.max) } : { ...q } };
    }),
    steps: [...recipe.steps].sort((a,b) => a.position-b.position).map(step => ({
      key: `step-${step.id}`, description: step.description, durationMinutes: step.durationMinutes === null ? "" : String(step.durationMinutes),
      image: step.image, imageAlt: step.imageAlt ?? "", imageFile: null,
      ...(step.outputs?.length?{outputs:step.outputs.map(o=>({key:`output-${o.id}`,name:o.name}))}:{}),
      ...(step.outputUsages?.length?{outputUsages:step.outputUsages.map(u=>({outputKey:`output-${u.outputId}`,quantity:inputToOutputQuantity(u.quantity)}))}:{}),
      ingredients: step.ingredients.map(usage => {
        const key = keys.get(usage.recipeIngredientId);
        if (!key) throw new Error("Рецепт содержит связь с отсутствующим ингредиентом.");
        return { ingredientKey: key, fraction: usage.fraction === null ? "" : String(usage.fraction) };
      }),
    })),
  };
}
export function newEditDraft(ownerId: string, id: string, now: number, mode: EditorMode, recipe: RecipeDetailsDTO): DraftRecord {
  if (recipe.author?.id !== ownerId) throw new Error("Редактировать можно только собственный рецепт.");
  return { ...newDraftRecord(ownerId,id,now,mode), targetSlug: recipe.slug, draft: recipeDetailsToDraft(recipe) };
}
