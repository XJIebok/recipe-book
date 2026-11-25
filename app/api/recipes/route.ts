import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/current-user";
import { getRecipeCards } from "@/app/lib/recipes";

export const runtime = "nodejs";

// Ответ зависит от сессии и актуального состояния БД.
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const scope = new URL(request.url).searchParams.get("scope") ?? "all";
    if (scope !== "all" && scope !== "favorites") {
      return NextResponse.json(
        { errors: ["Некорректный параметр scope."] },
        { status: 400, headers },
      );
    }

    const user = await getCurrentUser();
    if (scope === "favorites" && !user) {
      return NextResponse.json(
        { errors: ["Необходима авторизация."] },
        { status: 401, headers },
      );
    }
    const recipes = await getRecipeCards(user?.id ?? null, scope);
    return NextResponse.json({ recipes }, { headers });
  } catch {
    return NextResponse.json(
      { errors: ["Внутренняя ошибка сервера."] },
      { status: 500, headers },
    );
  }
}
