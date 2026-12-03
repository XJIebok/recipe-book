// Общая HTTP-граница операций записи. Не импортировать в Client Components.
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { getCurrentUser } from "./current-user";
import { RecipeWriteError } from "./recipe-import/save-recipe";

export const recipeHeaders = { "Cache-Control": "private, no-store" };
const MAX_JSON_BYTES = 256 * 1024;

export async function requireRecipeWriter(request: Request) {
  // Запрещаем запросы записи из других сайтов/поддоменов в браузере.
  // Same-origin Fetch Metadata также работает за туннелем VS Code.
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if ((site && site !== "same-origin" && site !== "none") ||
      (!site && origin && origin !== new URL(request.url).origin)) {
    throw new RecipeWriteError(403, "Запрос с другого сайта запрещён.");
  }
  const user = await getCurrentUser();
  if (!user) throw new RecipeWriteError(401, "Необходима авторизация.");
  return user;
}

export async function readRecipeJSON(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new RecipeWriteError(415, "Ожидается Content-Type: application/json.");
  }
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_JSON_BYTES) throw new RecipeWriteError(413, "JSON превышает 256 КБ.");
  const reader = request.body?.getReader();
  if (!reader) throw new RecipeWriteError(400, "Некорректный JSON.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_JSON_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new RecipeWriteError(413, "JSON превышает 256 КБ.");
      }
      chunks.push(value);
    }
    const data = Buffer.concat(chunks);
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data)) as unknown;
  } catch (cause) {
    if (cause instanceof RecipeWriteError) throw cause;
    throw new RecipeWriteError(400, "Некорректный JSON.");
  } finally {
    reader.releaseLock();
  }
}

export function recipeWriteFailure(cause: unknown) {
  if (cause instanceof RecipeWriteError) {
    return NextResponse.json({ errors: [cause.message] }, { status: cause.status, headers: recipeHeaders });
  }
  if (cause instanceof ZodError) {
    const errors = cause.issues.slice(0, 20).map((issue) =>
      `${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`);
    return NextResponse.json({ errors }, { status: 400, headers: recipeHeaders });
  }
  if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2034") {
    return NextResponse.json({ errors: ["Конфликт параллельных операций. Повторите попытку."] },
      { status: 409, headers: recipeHeaders });
  }
  return NextResponse.json({ errors: ["Внутренняя ошибка сервера."] }, { status: 500, headers: recipeHeaders });
}
