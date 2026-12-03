// DTO для передачи рецептов между сервером и интерфейсом.
// Используем существующую модель количества (только тип, без статических данных).
import type { IngredientQuantity } from "../data/recipes";
import type { CuisineCode } from "../data/cuisines";

export type RecipeAuthorDTO = {
  id: string;
  name: string;
};

export type RecipeCardDTO = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  cuisine: CuisineCode | null;
  baseServings: number;
  cookingTimeMinutes: number;
  image: string | null;
  imageAlt: string | null;
  author: RecipeAuthorDTO | null;
  isFavorite: boolean;
};

export type RecipeIngredientDTO = {
  id: number;
  ingredientId: string;
  name: string;
  quantity: IngredientQuantity;
};

export type StepIngredientUsageDTO = {
  recipeIngredientId: number;
  fraction: number | null;
};

// Заготовка не имеет собственного измеренного выхода.
export type PreparationUsageAmount = IngredientQuantity | { type: "fraction"; fraction: number } | { type: "remaining" } | { type: "unspecified" };
export type StepOutputDTO = { id: number; name: string };
export type StepOutputUsageDTO = { outputId: number; quantity: PreparationUsageAmount };

export type RecipeStepDTO = {
  id: number;
  position: number;
  description: string;
  image: string | null;
  imageAlt: string | null;
  durationMinutes: number | null;
  ingredients: StepIngredientUsageDTO[];
  outputs?: StepOutputDTO[];
  outputUsages?: StepOutputUsageDTO[];
};

export type RecipeDetailsDTO = RecipeCardDTO & {
  videoUrl: string | null;
  ingredients: RecipeIngredientDTO[];
  steps: RecipeStepDTO[];
};

export type IngredientOptionDTO = {
  id: string;
  name: string;
  parentId: string | null;
};

export type RecipeFilters = {
  q?: string;
  cuisine?: CuisineCode;
  ingredientIds?: string[];
};

export type RecipeScope = "all" | "favorites" | "mine";

export type MeasurementUnitOptionDTO = {
  code: string;
  name: string;
  kind: "NUMERIC" | "QUALITATIVE";
};
