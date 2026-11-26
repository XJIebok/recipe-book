import type { RecipeFilters } from "../types/recipes";

export const MAX_FILTER_INGREDIENTS = 50;
export const MAX_SEARCH_LENGTH = 200;

export function recipeFilterParams(filters: RecipeFilters = {}): URLSearchParams {
  const params = new URLSearchParams();
  const q = filters.q?.trim();
  if (q) params.set("q", q);
  if (filters.cuisine) params.set("cuisine", filters.cuisine);
  for (const id of [...new Set(filters.ingredientIds ?? [])].sort()) params.append("ingredient", id);
  return params;
}

export function catalogHref(filters: RecipeFilters = {}): string {
  const query = recipeFilterParams(filters).toString();
  return query ? `/recipes?${query}` : "/recipes";
}

export function pageParams(values: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "string") params.append(key, value);
    else if (Array.isArray(value)) for (const item of value) params.append(key, item);
  }
  return params;
}

// Prisma contains для PostgreSQL использует LIKE/ILIKE. Ищем текст буквально.
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
