import assert from "node:assert/strict";
import { newDraftRecord } from "../app/lib/recipe-editor/draft";
import { recipeEditorReducer } from "../app/lib/recipe-editor/reducer";
import { draftNumber, draftToRecipeInput, recipeInputToDraft } from "../app/lib/recipe-editor/converters";
import { parseDraftRecord } from "../app/lib/recipe-editor/draft-schema";

const initial = newDraftRecord("test-user", "draft-one", 100);
const edited = recipeEditorReducer(initial, { type: "basic", patch: { title: "Проверка", baseServings: "0," }, now: 101 });
const moved = recipeEditorReducer(edited, { type: "section", section: "steps", now: 102 });
const all = recipeEditorReducer(moved, { type: "mode", mode: "all", now: 103 });
assert.equal(all.draft.title, "Проверка");
assert.equal(all.draft.baseServings, "0,");
assert.equal(all.revision, 3);
assert.equal(initial.draft.title, "");
assert.deepEqual(parseDraftRecord(all), all);
assert.throws(() => parseDraftRecord({ ...all, version: 2 }));
assert.ok(Number.isNaN(draftNumber("")));
assert.ok(Number.isNaN(draftNumber("0,")));
assert.ok(Number.isNaN(draftNumber("1e2")));
assert.equal(draftNumber("1,25"), 1.25);
assert.throws(() => draftToRecipeInput(all.draft));
const input = {
  formatVersion: 1, title: "Тестовый рецепт", summary: "Описание", cuisine: "HOME_STYLE",
  baseServings: 2, cookingTimeMinutes: 10, image: null, imageAlt: null, videoUrl: null,
  ingredients: [
    { key: "a", ingredientId: "water", quantity: { type: "exact", amount: 600, unit: "ml" } },
    { key: "b", ingredientId: "potato", quantity: { type: "range", min: 200, max: 300, unit: "g" } },
    { key: "c", ingredientId: "salt", quantity: { type: "qualitative", value: "to-taste" } },
  ],
  steps: [{ description: "Варить", image: null, imageAlt: null, durationMinutes: null, ingredients: [
    { ingredientKey: "a", fraction: 0.5 }, { ingredientKey: "b", fraction: null }, { ingredientKey: "c", fraction: null },
  ] }],
};
const imported = recipeInputToDraft(input, () => "step-a");
assert.deepEqual(draftToRecipeInput(imported), input);
const withPhoto = { ...imported, imageFile: new Blob(["photo"], { type: "image/jpeg" }) };
assert.throws(() => draftToRecipeInput(withPhoto));
const stored = parseDraftRecord({ ...initial, draft: withPhoto });
assert.equal(stored.draft.imageFile?.size, 5);
console.log("Проверки модели черновика и преобразования JSON пройдены.");
