export const UPLOADED_IMAGE_PREFIX = "/api/recipe-images/";
export const uploadedFilenamePattern = /^[a-f0-9]{64}\.webp$/;
export function uploadedImageFilename(path: string): string | null {
  if (!path.startsWith(UPLOADED_IMAGE_PREFIX)) return null;
  const name = path.slice(UPLOADED_IMAGE_PREFIX.length);
  return uploadedFilenamePattern.test(name) ? name : null;
}
export function isPublicRecipeImage(path: string): boolean {
  return uploadedImageFilename(path) !== null || /^\/images\/recipes\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|avif)$/i.test(path);
}
