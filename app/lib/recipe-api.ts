// Клиентские запросы к API рецептов и избранного.
import { recipeFilterParams } from "./recipe-search-params";
import type { RecipeCardDTO, RecipeFilters } from "../types/recipes";

export class RecipeApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "RecipeApiError";
  }
}

async function request(path: string, options: RequestInit = {}): Promise<unknown> {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errors = data && typeof data === "object" && "errors" in data
      ? data.errors : null;
    const message = response.status < 500 && Array.isArray(errors) &&
      errors.length > 0 && errors.every((item) => typeof item === "string")
      ? errors.join(" ") : "Не удалось выполнить запрос. Повторите попытку.";
    throw new RecipeApiError(response.status, message);
  }
  return data;
}

export async function fetchRecipeCards(
  signal?: AbortSignal,
  scope: "all" | "favorites" = "all",
  filters: RecipeFilters = {},
): Promise<RecipeCardDTO[]> {
  const params = recipeFilterParams(filters);
  if (scope === "favorites") params.set("scope", scope);
  const query = params.toString();
  const path = query ? `/api/recipes?${query}` : "/api/recipes";
  const data = await request(path, { signal });
  if (!data || typeof data !== "object" || !("recipes" in data) || !Array.isArray(data.recipes)) {
    throw new Error("Сервер вернул некорректный список рецептов.");
  }
  // Данные создаются типизированным серверным DTO; проверяем форму ответа.
  return data.recipes as RecipeCardDTO[];
}

export async function setRecipeFavorite(recipeId: number, favorite: boolean): Promise<boolean> {
  const data = await request(`/api/favorites/${recipeId}`, {
    method: favorite ? "POST" : "DELETE",
  });
  if (!data || typeof data !== "object" || !("recipeId" in data) || data.recipeId !== recipeId ||
      !("isFavorite" in data) || typeof data.isFavorite !== "boolean") {
    throw new Error("Сервер вернул некорректное состояние избранного.");
  }
  return data.isFavorite;
}

export function recipeErrorMessage(cause: unknown): string {
  // Ошибки сети (TypeError) не содержат полезных пользователю подробностей.
  return cause instanceof Error && !(cause instanceof TypeError)
    ? cause.message : "Не удалось связаться с сервером. Повторите попытку.";
}
