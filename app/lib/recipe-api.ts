import { uploadedImageFilename } from "./recipe-images/paths";
import { photoFileIssue } from "./recipe-editor/photo-policy";
// Клиентские запросы к API рецептов и избранного.
import { recipeFilterParams } from "./recipe-search-params";
import type { RecipeCardDTO, RecipeFilters, RecipeScope, RecipeDetailsDTO } from "../types/recipes";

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
  scope: RecipeScope = "all",
  filters: RecipeFilters = {},
): Promise<RecipeCardDTO[]> {
  const params = recipeFilterParams(filters);
  if (scope !== "all") params.set("scope", scope);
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

// Общие методы для будущего редактора. JSON проверяется сервером.
export async function fetchRecipeDetails(slug: string, signal?: AbortSignal): Promise<RecipeDetailsDTO> {
  const data = await request(`/api/recipes/${encodeURIComponent(slug)}`, { signal });
  if (!data || typeof data !== "object" || !("recipe" in data) ||
      !data.recipe || typeof data.recipe !== "object" || !("slug" in data.recipe) || data.recipe.slug !== slug) {
    throw new Error("Сервер вернул некорректный рецепт.");
  }
  return data.recipe as RecipeDetailsDTO;
}

type SavedRecipe = { id: number; slug: string };
async function writeRecipe(method: "POST" | "PUT", path: string, input: unknown): Promise<SavedRecipe> {
  const data = await request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!data || typeof data !== "object" || !("recipe" in data) || !data.recipe ||
      typeof data.recipe !== "object" || !("id" in data.recipe) || typeof data.recipe.id !== "number" ||
      !("slug" in data.recipe) || typeof data.recipe.slug !== "string") {
    throw new Error("Сервер не подтвердил сохранение рецепта.");
  }
  return { id: data.recipe.id, slug: data.recipe.slug };
}

export function createRecipe(input: unknown): Promise<SavedRecipe> {
  return writeRecipe("POST", "/api/recipes", input);
}

export function updateRecipe(slug: string, input: unknown): Promise<SavedRecipe> {
  return writeRecipe("PUT", `/api/recipes/${encodeURIComponent(slug)}`, input);
}

export async function deleteRecipe(slug: string): Promise<void> {
  const data = await request(`/api/recipes/${encodeURIComponent(slug)}`, { method: "DELETE" });
  if (!data || typeof data !== "object" || !("deleted" in data) || data.deleted !== true) {
    throw new Error("Сервер не подтвердил удаление рецепта.");
  }
}

// Вызывается перед публикацией, не при каждом выборе фото в черновике.
export async function uploadRecipePhoto(file: Blob): Promise<string> {
  const issue = photoFileIssue(file);
  if (issue) throw new Error(issue);
  const data = await request("/api/recipe-images", {
    method: "POST", headers: { "Content-Type": file.type }, body: file,
  });
  if (!data || typeof data !== "object" || !("image" in data) || typeof data.image !== "string" || !uploadedImageFilename(data.image)) {
    throw new Error("Сервер не подтвердил загрузку фотографии.");
  }
  return data.image;
}
