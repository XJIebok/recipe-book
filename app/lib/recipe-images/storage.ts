import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, link, rm, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { uploadedFilenamePattern, UPLOADED_IMAGE_PREFIX, uploadedImageFilename } from "./paths";

// Не public и не .next: каталог остаётся доступен при dev/start и пересборке.
// Для развёртывания на другом сервере нужно постоянное writable-хранилище.
export function imageDirectory() {
  return path.resolve(process.env.RECIPE_IMAGE_DIR || path.join(process.cwd(), "storage", "recipe-images"));
}
function imagePath(name: string) {
  if (!uploadedFilenamePattern.test(name)) throw new Error("Некорректное имя файла.");
  return path.join(imageDirectory(), name);
}
function hasCode(error: unknown, code: string) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
export async function storeRecipeImage(data: Buffer): Promise<string> {
  const name = `${createHash("sha256").update(data).digest("hex")}.webp`;
  const destination = imagePath(name);
  await mkdir(imageDirectory(), { recursive: true });
  // Публикуем только полностью записанный файл. Повторная загрузка тех же байтов безопасна.
  const temporary = path.join(imageDirectory(), `${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, data, { flag: "wx" });
    try { await link(temporary, destination); }
    catch (error) { if (!hasCode(error, "EEXIST")) throw error; }
  } finally { await rm(temporary, { force: true }); }
  return `${UPLOADED_IMAGE_PREFIX}${name}`;
}
export async function readRecipeImage(name: string): Promise<Buffer | null> {
  try { return await readFile(imagePath(name)); }
  catch (error) { if (hasCode(error, "ENOENT")) return null; throw error; }
}
export async function uploadedImageExists(url: string): Promise<boolean> {
  const name = uploadedImageFilename(url);
  if (!name) return false;
  try { return (await stat(imagePath(name))).isFile(); }
  catch (error) { if (hasCode(error, "ENOENT")) return false; throw error; }
}
