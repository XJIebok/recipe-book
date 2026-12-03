import type { RecipeDraft } from "../../types/recipe-draft";
import type { IngredientOptionDTO } from "../../types/recipes";
import type { RecipeViewData } from "../../types/recipe-view";
import { validIngredientQuantity } from "../recipe-editor/steps";
import { draftNumber, draftUsageFraction } from "../recipe-editor/step-fractions";
import { recipePhotoAlt } from "../recipe-editor/photo-alt";
import { outputQuantityToInput } from "../recipe-editor/preparations";
import { outputQuantitySchema, stepFractionSchema } from "../recipe-import/validation";

function integer(raw: string, minimum: number) {
  const n = draftNumber(raw);
  return Number.isInteger(n) && n >= minimum && n <= 2_147_483_647 ? n : null;
}
export function draftToRecipeView(draft: RecipeDraft, options: readonly IngredientOptionDTO[]): RecipeViewData {
  const names = new Map(options.map(item => [item.id, item.name]));
  const ids = new Map(draft.ingredients.map((item, index) => [item.key, index + 1]));
  const outputIds = new Map(draft.steps.flatMap(s=>s.outputs??[]).map((o,i)=>[o.key,i+1]));
  let videoUrl: string | null = null;
  try { const url = new URL(draft.videoUrl.trim()); if (url.protocol === "https:" && !url.username && !url.password) videoUrl = url.href; } catch { /* незавершённая ссылка */ }
  return {
    title: draft.title.trim() || "Рецепт без названия", summary: draft.summary.trim() || "Описание пока отсутствует.",
    cuisine: draft.cuisine || null, baseServings: integer(draft.baseServings, 1), cookingTimeMinutes: integer(draft.cookingTimeMinutes, 0),
    image: draft.image, imageFile: draft.imageFile, imageAlt: recipePhotoAlt(draft.title), videoUrl,
    ingredients: draft.ingredients.map((item, index) => {
      const parsed = validIngredientQuantity(item);
      return { id: index + 1, ingredientId: item.ingredientId, name: names.get(item.ingredientId) ?? (item.ingredientId || "Ингредиент не выбран"), quantity: parsed.success ? parsed.data.quantity : null };
    }),
    steps: draft.steps.map((step, index) => ({
      id: index + 1, position: index + 1, description: step.description.trim() || "Описание пока отсутствует.",
      image: step.image, imageFile: step.imageFile, imageAlt: recipePhotoAlt(draft.title, index + 1), durationMinutes: integer(step.durationMinutes, 0),
      outputs:(step.outputs??[]).map(o=>({id:outputIds.get(o.key)!,name:o.name.trim()||"Заготовка без названия"})),
      outputUsages:(step.outputUsages??[]).flatMap(u=>{
        const outputId=outputIds.get(u.outputKey), parsed=outputQuantitySchema.safeParse(outputQuantityToInput(u.quantity));
        return outputId===undefined?[]:[{outputId,quantity:parsed.success?parsed.data:{type:"unspecified" as const}}];
      }),
      ingredients: step.ingredients.flatMap(usage => {
        const id = ids.get(usage.ingredientKey);
        if (id === undefined) return [];
        const fraction = draftUsageFraction(usage);
        return [{ recipeIngredientId: id, fraction: stepFractionSchema.safeParse(fraction).success ? fraction : null }];
      }),
    })),
  };
}
