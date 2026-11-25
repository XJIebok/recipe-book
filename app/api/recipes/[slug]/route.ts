import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/current-user";
import { getRecipeDetails } from "@/app/lib/recipes";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { slug } = await params;
    if (slug.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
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
