import assert from "node:assert/strict";
import { newDraftRecord } from "../app/lib/recipe-editor/draft";
import { recipeEditorReducer, type EditorAction } from "../app/lib/recipe-editor/reducer";
import { changeQuantityType, defaultQuantity, editorUnitOptions, ingredientIssues } from "../app/lib/recipe-editor/ingredients";
import { draftToRecipeInput } from "../app/lib/recipe-editor/converters";
import { parseDraftRecord } from "../app/lib/recipe-editor/draft-schema";
import type { DraftIngredient, DraftRecord } from "../app/types/recipe-draft";

const ingredients = [
  { id: "milk", name: "Молоко", parentId: null },
  { id: "flour", name: "Пшеничная мука", parentId: null },
  { id: "salt", name: "Соль", parentId: null },
  { id: "new-in-db", name: "Новый продукт", parentId: null },
];
const units = editorUnitOptions([
  { code: "ml", name: "мл", kind: "NUMERIC" },
  { code: "g", name: "г", kind: "NUMERIC" },
  { code: "to-taste", name: "по вкусу", kind: "QUALITATIVE" },
  { code: "unsupported", name: "несовместимая единица", kind: "NUMERIC" },
  { code: "kg", name: "неправильный тип", kind: "QUALITATIVE" },
]);
assert.deepEqual(units.numeric.map((item) => item.code), ["g", "ml"]);
assert.deepEqual(defaultQuantity(units), { type: "exact", amount: "", unit: "g" });
assert.equal(defaultQuantity(editorUnitOptions([])), null);
const a: DraftIngredient = { key: "a", ingredientId: "milk", quantity: { type: "exact", amount: "500", unit: "ml" } };
const b: DraftIngredient = { key: "b", ingredientId: "flour", quantity: { type: "range", min: "200", max: "250", unit: "g" } };
const c: DraftIngredient = { key: "c", ingredientId: "salt", quantity: { type: "qualitative", value: "to-taste" } };
const initial = newDraftRecord("test-user", "draft-one", 100);
const apply = (r: DraftRecord, action: EditorAction) => recipeEditorReducer(r, { ...action, now: r.updatedAt + 1 });
let record = apply(initial, { type: "ingredient-add", ingredient: a });
record = apply(record, { type: "ingredient-add", ingredient: b });
record = apply(record, { type: "ingredient-add", ingredient: c });
assert.equal(initial.draft.ingredients.length, 0);
assert.equal(apply(record, { type: "ingredient-add", ingredient: a }), record);
assert.equal(ingredientIssues(record.draft.ingredients, ingredients, units).size, 0);
record = apply(record, { type: "ingredient-move", key: "b", direction: -1 });
assert.deepEqual(record.draft.ingredients.map((item) => item.key), ["b", "a", "c"]);
assert.equal(apply(record, { type: "ingredient-move", key: "b", direction: -1 }), record);
const partial = apply(record, { type: "ingredient-quantity", key: "a", quantity: { type: "exact", amount: "0,", unit: "ml" } });
assert.ok(ingredientIssues(partial.draft.ingredients, ingredients, units).has("a"));
const restored = parseDraftRecord(apply(apply(partial, { type: "mode", mode: "all" }), { type: "section", section: "steps" }));
assert.deepEqual(restored.draft.ingredients[1].quantity, { type: "exact", amount: "0,", unit: "ml" });
assert.deepEqual(changeQuantityType(a.quantity, "range", units), { type: "range", min: "500", max: "", unit: "ml" });
assert.deepEqual(changeQuantityType(b.quantity, "exact", units), { type: "exact", amount: "", unit: "g" });
assert.ok(ingredientIssues([a, { ...a, key: "dup" }], ingredients, units).has("dup"));
assert.equal(ingredientIssues([a, { ...a, key: "other", quantity: { type: "exact", amount: "250", unit: "ml" } }], ingredients, units).size, 0);
assert.ok(ingredientIssues([{ ...a, ingredientId: "missing" }], ingredients, units).has("a"));
assert.equal(ingredientIssues([{ ...a, ingredientId: "new-in-db" }], ingredients, units).size, 0);
assert.ok(ingredientIssues([{ ...a, quantity: { type: "exact", amount: "1,0001", unit: "ml" } }], ingredients, units).has("a"));
assert.ok(ingredientIssues([{ ...b, quantity: { type: "range", min: "250", max: "200", unit: "g" } }], ingredients, units).has("b"));
assert.ok(ingredientIssues([{ ...a, quantity: { type: "exact", amount: "1", unit: "kg" } }], ingredients, units).has("a"));
record = apply(record, { type: "replace-draft", draft: { ...record.draft,
  title: "Тестовое блюдо", summary: "Описание", baseServings: "2", cookingTimeMinutes: "15",
  steps: [{ key: "step-a", description: "Смешать", durationMinutes: "", image: null, imageAlt: "", imageFile: null,
    ingredients: [{ ingredientKey: "a", fraction: "0.5" }, { ingredientKey: "b", fraction: "1" }] }],
} });
const input = draftToRecipeInput(record.draft);
assert.equal(input.steps[0].ingredients?.[0].fraction, 0.5);
const changed = apply(record, { type: "ingredient-select", key: "a", ingredientId: "new-in-db" });
assert.deepEqual(changed.draft.steps, record.draft.steps);
const qualitative = apply(changed, { type: "ingredient-quantity", key: "a", quantity: { type: "qualitative", value: "to-taste" } });
assert.equal(qualitative.draft.steps[0].ingredients[0].fraction, "");
assert.equal(record.draft.steps[0].ingredients[0].fraction, "0.5");
const removed = apply(qualitative, { type: "ingredient-remove", key: "a" });
assert.deepEqual(removed.draft.steps[0].ingredients, [{ ingredientKey: "b", fraction: "1" }]);
assert.equal(removed.draft.ingredients.length, 2);
assert.doesNotThrow(() => draftToRecipeInput(removed.draft));
console.log("Проверки редактора ингредиентов пройдены.");
