import type { RecipeDetailsDTO, RecipeIngredientDTO, RecipeStepDTO } from "./recipes";

// Неполный черновик не выдаём за опубликованный DTO.
export type ViewIngredient = Omit<RecipeIngredientDTO, "quantity"> & { quantity: RecipeIngredientDTO["quantity"] | null };
export type ViewStep = RecipeStepDTO & { imageFile?: Blob | null };
export type RecipeViewData = Pick<RecipeDetailsDTO, "title" | "summary" | "cuisine" | "image" | "imageAlt" | "videoUrl"> & {
  baseServings: number | null;
  cookingTimeMinutes: number | null;
  ingredients: ViewIngredient[];
  steps: ViewStep[];
  imageFile?: Blob | null;
};
