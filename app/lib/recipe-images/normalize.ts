import sharp from "sharp";
import { MAX_PHOTO_BYTES, isPhotoType } from "../recipe-editor/photo-policy";

import { PHOTO_WIDTH, PHOTO_HEIGHT, MAX_PHOTO_PIXELS } from "../recipe-editor/photo-crop";

export class PhotoInputError extends Error {}
const formats: Record<string, string> = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" };
export async function normalizeRecipePhoto(bytes: Buffer, type: string): Promise<Buffer> {
  if (!isPhotoType(type) || !bytes.length || bytes.length > MAX_PHOTO_BYTES) throw new PhotoInputError("Некорректный тип или размер изображения.");
  try {
    const source = sharp(bytes, { limitInputPixels: MAX_PHOTO_PIXELS, failOn: "warning" });
    const info = await source.metadata();
    if (info.format !== formats[type] || !info.width || !info.height || info.width * info.height > MAX_PHOTO_PIXELS || (info.pages ?? 1) !== 1) {
      throw new PhotoInputError("Нужна статичная фотография JPEG, PNG или WebP (до 24 мегапикселей), соответствующая типу файла.");
    }
    // Единый кадр 3:2; для прямой API-загрузки без редактора — центр.
    const output = await source.rotate().resize(PHOTO_WIDTH, PHOTO_HEIGHT, { fit: "cover", position: "centre" }).flatten({ background: "#ffffff" }).webp({ quality: 82 }).toBuffer();
    if (output.length > MAX_PHOTO_BYTES) throw new PhotoInputError("Обработанная фотография слишком большая.");
    return output;
  } catch (error) {
    if (error instanceof PhotoInputError) throw error;
    throw new PhotoInputError("Не удалось декодировать фотографию. Проверьте формат, размер и целостность файла.");
  }
}
