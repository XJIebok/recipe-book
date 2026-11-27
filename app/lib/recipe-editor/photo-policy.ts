// Общие ограничения для выбора файла и HTTP-загрузки. Без серверных импортов.
export const MAX_PHOTO_BYTES = 8_000_000;
export const MAX_DRAFT_PHOTO_BYTES = 64_000_000;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export function isPhotoType(type: string): boolean {
  return PHOTO_TYPES.some((value) => value === type);
}
export function photoFileIssue(file: Blob): string | null {
  if (!isPhotoType(file.type)) return "Выберите изображение JPEG, PNG или WebP.";
  if (file.size === 0) return "Файл пуст.";
  if (file.size > MAX_PHOTO_BYTES) return "Размер фотографии не должен превышать 8 МБ.";
  return null;
}
