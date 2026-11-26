import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/current-user";
import { getRecipeCards } from "@/app/lib/recipes";
import { parseRecipeFilters, RecipeFilterError } from "@/app/validation/recipe-filters";

import { saveRecipe } from "@/app/lib/recipe-import/save-recipe";
import { readRecipeJSON, recipeWriteFailure, requireRecipeWriter } from "@/app/lib/recipe-write-http";

export const runtime = "nodejs";

// Ответ зависит от сессии и актуального состояния БД.
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const scope = params.get("scope") ?? "all";
    if (params.getAll("scope").length > 1 || (scope !== "all" && scope !== "favorites" && scope !== "mine")) {
      return NextResponse.json(
        { errors: ["Некорректный параметр scope."] },
        { status: 400, headers },
      );
    }

    const user = await getCurrentUser();
    if (scope !== "all" && !user) {
      return NextResponse.json(
        { errors: ["Необходима авторизация."] },
        { status: 401, headers },
      );
    }
    const filters = parseRecipeFilters(params);
    const recipes = await getRecipeCards(user?.id ?? null, scope, filters);
    return NextResponse.json({ recipes }, { headers });
  } catch (cause) {
    if (cause instanceof RecipeFilterError) {
      return NextResponse.json({ errors: [cause.message] }, { status: 400, headers });
    }
    return NextResponse.json(
      { errors: ["Внутренняя ошибка сервера."] },
      { status: 500, headers },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRecipeWriter(request);
    const input = await readRecipeJSON(request);
    const recipe = await saveRecipe(input, { mode: "create", authorId: user.id });
    return NextResponse.json({ recipe }, { status: 201, headers: { ...headers, Location: `/api/recipes/${recipe.slug}` } });
  } catch (cause) {
    return recipeWriteFailure(cause);
  }
}
