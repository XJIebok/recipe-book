import { NextResponse } from "next/server";
import { requireRecipeWriter, recipeWriteFailure, recipeHeaders } from "../../lib/recipe-write-http";
import { RecipeWriteError } from "../../lib/recipe-import/save-recipe";
import { MAX_PHOTO_BYTES, isPhotoType } from "../../lib/recipe-editor/photo-policy";
import { normalizeRecipePhoto, PhotoInputError } from "../../lib/recipe-images/normalize";
import { storeRecipeImage } from "../../lib/recipe-images/storage";

export const runtime = "nodejs";
async function readPhoto(request: Request): Promise<Buffer> {
  if (Number(request.headers.get("content-length")) > MAX_PHOTO_BYTES) throw new RecipeWriteError(413, "Фото превышает 8 МБ.");
  const reader = request.body?.getReader();
  if (!reader) throw new RecipeWriteError(400, "Файл отсутствует.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PHOTO_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new RecipeWriteError(413, "Фото превышает 8 МБ.");
      }
      chunks.push(value);
    }
  } catch (cause) {
    if (cause instanceof RecipeWriteError) throw cause;
    throw new RecipeWriteError(400, "Не удалось прочитать файл.");
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}
export async function POST(request: Request) {
  try {
    await requireRecipeWriter(request);
    const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (!isPhotoType(type)) throw new RecipeWriteError(415, "Поддерживаются JPEG, PNG и WebP.");
    const normalized = await normalizeRecipePhoto(await readPhoto(request), type);
    const image = await storeRecipeImage(normalized);
    return NextResponse.json({ image }, { status: 201, headers: recipeHeaders });
  } catch (cause) {
    return recipeWriteFailure(cause instanceof PhotoInputError ? new RecipeWriteError(400, cause.message) : cause);
  }
}
