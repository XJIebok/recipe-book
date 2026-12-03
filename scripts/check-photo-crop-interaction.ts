import assert from "node:assert/strict";
import { cropRectangle, DEFAULT_CROP, moveCrop, resizeCrop, zoomCrop, type CropCorner, type CropSettings } from "../app/lib/recipe-editor/photo-crop";
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const corners: CropCorner[] = ["nw", "ne", "sw", "se"];
let count = 0;
for (const [w, h] of [[4000, 3000], [1000, 2000], [3000, 1000], [1500, 1000], [75, 8000], [8000, 75]]) {
  function check(s: CropSettings) {
    const r = cropRectangle(w, h, s);
    near(r.width / r.height, 1.5);
    assert.ok(r.x >= -1e-7 && r.y >= -1e-7 && r.x + r.width <= w + 1e-7 && r.y + r.height <= h + 1e-7);
    assert.ok(s.zoom >= 1 && s.zoom <= 3);
    count++;
    return r;
  }
  for (const zoom of [1, 1.7, 3]) for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) {
    const initial = { zoom, x, y };
    const old = check(initial);
    for (const [dx, dy] of [[0, 0], [-w, -h], [w, h], [w / 4, -h / 4], [-w / 4, h / 4]]) {
      const moved = check(moveCrop(w, h, initial, dx, dy));
      near(moved.width, old.width); near(moved.height, old.height);
      near(moved.x, Math.max(0, Math.min(w - old.width, old.x + dx)));
      near(moved.y, Math.max(0, Math.min(h - old.height, old.y + dy)));
      for (const corner of corners) {
        const r = check(resizeCrop(w, h, initial, corner, dx, dy));
        near(corner.endsWith("e") ? r.x : r.x + r.width, corner.endsWith("e") ? old.x : old.x + old.width);
        near(corner.startsWith("s") ? r.y : r.y + r.height, corner.startsWith("s") ? old.y : old.y + old.height);
      }
    }
    for (const f of [0.1, 1 / 1.15, 1, 1.15, 10]) check(zoomCrop(w, h, initial, f));
  }
  check(DEFAULT_CROP);
}
console.log(`Проверки геометрии интерактивного кадрирования пройдены (${count} случаев).`);
