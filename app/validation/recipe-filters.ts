import { z } from "zod";
import { Cuisine } from "@prisma/client";
import type { RecipeFilters } from "../types/recipes";
import { MAX_FILTER_INGREDIENTS, MAX_SEARCH_LENGTH } from "../lib/recipe-search-params";

export class RecipeFilterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecipeFilterError";
  }
}

const schema = z.object({
  q: z.string().trim().max(MAX_SEARCH_LENGTH, "Слишком длинное название.")
    .refine((value) => !value.includes("\0"), "Недопустимый символ в названии.").optional(),
  cuisine: z.enum(Cuisine, { error: "Некорректная категория кухни." }).optional(),
  ingredientIds: z.array(z.string().min(1).max(100).refine(
    (id) => id.trim().length > 0 && !id.includes("\0"),
    "Некорректный идентификатор ингредиента.",
  )).max(MAX_FILTER_INGREDIENTS, `Можно выбрать не более ${MAX_FILTER_INGREDIENTS} ингредиентов.`),
});

function single(params: URLSearchParams, name: string): string | undefined {
  const values = params.getAll(name);
  if (values.length > 1) throw new RecipeFilterError(`Параметр ${name} не должен повторяться.`);
  return values[0];
}

export function parseRecipeFilters(params: URLSearchParams): RecipeFilters {
  const result = schema.safeParse({
    q: single(params, "q"),
    cuisine: single(params, "cuisine"),
    ingredientIds: params.getAll("ingredient"),
  });
  if (!result.success) throw new RecipeFilterError(result.error.issues[0]?.message ?? "Некорректные фильтры.");
  return {
    q: result.data.q || undefined,
    cuisine: result.data.cuisine,
    ingredientIds: [...new Set(result.data.ingredientIds)].sort(),
  };
}
