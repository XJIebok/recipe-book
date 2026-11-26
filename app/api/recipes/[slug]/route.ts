import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/current-user";
import { getRecipeDetails } from "@/app/lib/recipes";

import { deleteOwnedRecipe, isRecipeSlug, RecipeWriteError, saveRecipe } from "@/app/lib/recipe-import/save-recipe";
import { readRecipeJSON, recipeWriteFailure, requireRecipeWriter } from "@/app/lib/recipe-write-http";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { slug } = await params;
    if (!isRecipeSlug(slug)) {
      return NextResponse.json(
        { errors: ["Некорректный идентификатор рецепта."] },
        { status: 400, headers },
      );
    }

    const user = await getCurrentUser();
    const recipe = await getRecipeDetails(slug, user?.id ?? null);
    if (!recipe) {
      return NextResponse.json(
        { errors: ["Рецепт не найден."] },
        { status: 404, headers },
      );
    }

    return NextResponse.json({ recipe }, { headers });
  } catch {
    return NextResponse.json(
      { errors: ["Внутренняя ошибка сервера."] },
      { status: 500, headers },
    );
  }
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const user = await requireRecipeWriter(request);
    const { slug } = await params;
    if (!isRecipeSlug(slug)) throw new RecipeWriteError(400, "Некорректный идентификатор рецепта.");
    const input = await readRecipeJSON(request);
    const recipe = await saveRecipe(input, { mode: "update-owned", slug, authorId: user.id });
    return NextResponse.json({ recipe }, { headers });
  } catch (cause) {
    return recipeWriteFailure(cause);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const user = await requireRecipeWriter(request);
    const { slug } = await params;
    await deleteOwnedRecipe(slug, user.id);
    return NextResponse.json({ deleted: true }, { headers });
  } catch (cause) {
    return recipeWriteFailure(cause);
  }
}
