import assert from "node:assert/strict";
import { newDraftRecord } from "../app/lib/recipe-editor/draft";
import { recipeEditorReducer } from "../app/lib/recipe-editor/reducer";
import { decodeDraftRecord, encodeDraftRecord, DraftPhotoReadError } from "../app/lib/recipe-editor/draft-media-storage";
import type { DraftRecord } from "../app/types/recipe-draft";

async function main() {
  const photo = new Blob([new Uint8Array([255, 216, 1, 2, 3, 255, 217])], { type: "image/jpeg" });
  const stepPhoto = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" });
  const initial = newDraftRecord("test-user", "test-draft", 100);
  initial.draft.imageFile = photo;
  initial.draft.ingredients.push({ key: "milk", ingredientId: "milk", quantity: { type: "exact", amount: "500", unit: "ml" } });
  initial.draft.steps.push({ key: "step-a", description: "Смешать", durationMinutes: "", image: null, imageAlt: "", imageFile: stepPhoto, ingredients: [] });
  // Legacy record is readable, then the editor uses detached Blobs.
  let restored = await decodeDraftRecord(structuredClone(initial)) as DraftRecord;
  assert.notEqual(restored.draft.imageFile, photo);
  assert.deepEqual(await restored.draft.imageFile!.arrayBuffer(), await photo.arrayBuffer());
  assert.deepEqual(await restored.draft.steps[0].imageFile!.arrayBuffer(), await stepPhoto.arrayBuffer());
  for (let i = 0; i < 20; i++) {
    const next = recipeEditorReducer(restored, { type: "ingredient-quantity", key: "milk", quantity: { type: "exact", amount: String(501 + i), unit: "ml" }, now: 101 + i });
    const stored = await encodeDraftRecord(next);
    assert.equal(stored.draft.imageFile?.encoding, "array-buffer-v1");
    assert.ok(stored.draft.imageFile?.bytes instanceof ArrayBuffer);
    assert.ok(stored.draft.steps[0].imageFile?.bytes instanceof ArrayBuffer);
    assert.ok(next.draft.imageFile instanceof Blob);
    restored = await decodeDraftRecord(structuredClone(stored)) as DraftRecord;
    assert.equal(restored.revision, i + 1);
    assert.deepEqual(await restored.draft.imageFile!.arrayBuffer(), await photo.arrayBuffer());
    assert.deepEqual(await restored.draft.steps[0].imageFile!.arrayBuffer(), await stepPhoto.arrayBuffer());
    assert.equal(restored.draft.imageFile?.type, "image/jpeg");
    assert.equal(restored.draft.steps[0].imageFile?.type, "image/png");
  }
  // An unreadable old photo must not silently disappear; replacement is possible.
  class BrokenBlob extends Blob { override async arrayBuffer(): Promise<ArrayBuffer> { throw new Error("Read failed"); } }
  const broken = new BrokenBlob(["photo"], { type: "image/jpeg" });
  const damaged = { ...restored, draft: { ...restored.draft, imageFile: broken } };
  const recovered = await decodeDraftRecord(damaged) as DraftRecord;
  assert.equal(recovered.draft.imageFile, broken);
  await assert.rejects(encodeDraftRecord(recovered), DraftPhotoReadError);
  const replaced = recipeEditorReducer(recovered, { type: "recipe-photo", patch: { imageFile: photo }, now: 150 });
  assert.ok((await encodeDraftRecord(replaced)).draft.imageFile?.bytes instanceof ArrayBuffer);
  const removed = recipeEditorReducer(replaced, { type: "recipe-photo", patch: { imageFile: null, image: null }, now: 151 });
  assert.equal((await encodeDraftRecord(removed)).draft.imageFile, null);
  console.log("Проверки хранения фотографий черновика пройдены (20 циклов, старый формат, ошибка чтения, замена и удаление).");
}
void main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
