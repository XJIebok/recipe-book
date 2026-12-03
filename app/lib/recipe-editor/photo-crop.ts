// Одна геометрия для предпросмотра и экспортируемого изображения.
export const PHOTO_WIDTH = 1500;
export const PHOTO_HEIGHT = 1000;
export const MAX_PHOTO_PIXELS = 24_000_000;
export type CropSettings = { zoom: number; x: number; y: number };
export const DEFAULT_CROP: CropSettings = { zoom: 1, x: 50, y: 50 };
export function cropRectangle(width: number, height: number, settings: CropSettings) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || ![settings.zoom, settings.x, settings.y].every(Number.isFinite)) throw new Error("Некорректный размер или положение кадра.");
  const ratio = PHOTO_WIDTH / PHOTO_HEIGHT;
  const zoom = Math.max(1, Math.min(3, settings.zoom));
  const w = Math.min(width, height * ratio) / zoom;
  const h = w / ratio;
  return { x: Math.max(0, width - w) * Math.max(0, Math.min(100, settings.x)) / 100, y: Math.max(0, height - h) * Math.max(0, Math.min(100, settings.y)) / 100, width: w, height: h };
}
export function drawPhotoCrop(canvas: HTMLCanvasElement, bitmap: ImageBitmap, settings: CropSettings) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не поддерживает обработку фотографий.");
  const r = cropRectangle(bitmap.width, bitmap.height, settings);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, r.x, r.y, r.width, r.height, 0, 0, canvas.width, canvas.height);
}
export async function exportPhotoCrop(bitmap: ImageBitmap, settings: CropSettings): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH; canvas.height = PHOTO_HEIGHT;
  drawPhotoCrop(canvas, bitmap, settings);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob?.size && blob.type === "image/jpeg") resolve(blob);
    else reject(new Error("Не удалось сформировать фотографию."));
  }, "image/jpeg", 0.94));
}

export type CropRectangle = ReturnType<typeof cropRectangle>;
export type CropCorner = "nw" | "ne" | "sw" | "se";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// Координаты всех операций выражены в пикселях исходника, не экрана.
function settingsForRectangle(width: number, height: number, rect: CropRectangle): CropSettings {
  const base = cropRectangle(width, height, DEFAULT_CROP);
  const zoom = clamp(base.width / rect.width, 1, 3);
  const size = cropRectangle(width, height, { zoom, x: 0, y: 0 });
  const freeX = Math.max(0, width - size.width);
  const freeY = Math.max(0, height - size.height);
  return {
    zoom,
    x: freeX > 1e-9 ? clamp(rect.x / freeX * 100, 0, 100) : 50,
    y: freeY > 1e-9 ? clamp(rect.y / freeY * 100, 0, 100) : 50,
  };
}

export function moveCrop(width: number, height: number, initial: CropSettings, dx: number, dy: number): CropSettings {
  const rect = cropRectangle(width, height, initial);
  return settingsForRectangle(width, height, { ...rect, x: rect.x + dx, y: rect.y + dy });
}

// Противоположный угол остаётся на месте, а движение проецируется на
// диагональ прямоугольника 3:2. Рамка не выходит за пределы исходника.
export function resizeCrop(width: number, height: number, initial: CropSettings, corner: CropCorner, dx: number, dy: number): CropSettings {
  const rect = cropRectangle(width, height, initial);
  const ratio = PHOTO_WIDTH / PHOTO_HEIGHT;
  const sx = corner.endsWith("e") ? 1 : -1;
  const sy = corner.startsWith("s") ? 1 : -1;
  const anchorX = sx === 1 ? rect.x : rect.x + rect.width;
  const anchorY = sy === 1 ? rect.y : rect.y + rect.height;
  const baseWidth = cropRectangle(width, height, DEFAULT_CROP).width;
  const maxWidth = Math.min(baseWidth, sx === 1 ? width - anchorX : anchorX, (sy === 1 ? height - anchorY : anchorY) * ratio);
  const delta = (sx * dx + sy * dy / ratio) / (1 + 1 / (ratio * ratio));
  const w = clamp(rect.width + delta, baseWidth / 3, Math.max(baseWidth / 3, maxWidth));
  const h = w / ratio;
  return settingsForRectangle(width, height, { x: sx === 1 ? anchorX : anchorX - w, y: sy === 1 ? anchorY : anchorY - h, width: w, height: h });
}

// Альтернатива угловым маркерам для клавиатуры и маленьких экранов.
export function zoomCrop(width: number, height: number, initial: CropSettings, factor: number): CropSettings {
  const old = cropRectangle(width, height, initial);
  const zoom = clamp(initial.zoom * factor, 1, 3);
  const next = cropRectangle(width, height, { zoom, x: 0, y: 0 });
  return settingsForRectangle(width, height, { ...next, x: old.x + (old.width - next.width) / 2, y: old.y + (old.height - next.height) / 2 });
}
