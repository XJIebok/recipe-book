"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DraftIngredient, DraftQuantity, RecipeDraft } from "../../types/recipe-draft";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import type { EditorAction } from "../../lib/recipe-editor/reducer";
import { changeQuantityType, defaultQuantity, editorUnitOptions, ingredientIssues, type EditorUnits } from "../../lib/recipe-editor/ingredients";
import IngredientSelectDialog from "./IngredientSelectDialog";
import layout from "./IngredientsSection.module.css";
import styles from "./RecipeEditor.module.css";

type Props = { draft: RecipeDraft; ingredients: IngredientOptionDTO[]; units: MeasurementUnitOptionDTO[]; change: (action: EditorAction) => void };
const MAX_INGREDIENTS = 500;

function makeKey() {
  return `ingredient-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function QuantityFields({ itemKey, quantity, units, onChange }: { itemKey: string; quantity: DraftQuantity; units: EditorUnits; onChange: (quantity: DraftQuantity) => void }) {
  const id = `ingredient-${itemKey}`;
  return <div className={layout.quantityLayout}>
    <div className={styles.fields}>
      <label htmlFor={`${id}-type`}>Тип количества</label>
      <select id={`${id}-type`} value={quantity.type} onChange={(e) => {
        const type = e.target.value;
        if (type !== "exact" && type !== "range" && type !== "qualitative") return;
        const next = changeQuantityType(quantity, type, units);
        if (next) onChange(next);
      }}>
        <option value="exact" disabled={quantity.type !== "exact" && units.numeric.length === 0}>Точное количество</option>
        <option value="range" disabled={quantity.type !== "range" && units.numeric.length === 0}>Диапазон</option>
        <option value="qualitative" disabled={quantity.type !== "qualitative" && units.qualitative.length === 0}>Качественное количество</option>
      </select>
    </div>
    {quantity.type === "qualitative" ? <div className={styles.fields}>
      <label htmlFor={`${id}-value`}>Как используется</label>
      <select id={`${id}-value`} value={quantity.value} onChange={(e) => {
        const value = units.qualitative.find((item) => item.code === e.target.value)?.code;
        if (value) onChange({ ...quantity, value });
      }}>
        {!units.qualitative.some((item) => item.code === quantity.value) && <option value={quantity.value} disabled>{quantity.value} (нет в справочнике)</option>}
        {units.qualitative.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
      </select>
    </div> : <div className={`${layout.quantityGrid} ${quantity.type === "range" ? layout.rangeGrid : ""}`}>
      {quantity.type === "exact" ? <div className={styles.fields}>
        <label htmlFor={`${id}-amount`}>Количество</label>
        <input id={`${id}-amount`} inputMode="decimal" placeholder="Например, 200" value={quantity.amount} onChange={(e) => onChange({ ...quantity, amount: e.target.value })} />
      </div> : <>
        <div className={styles.fields}>
          <label htmlFor={`${id}-min`}>От</label>
          <input id={`${id}-min`} inputMode="decimal" value={quantity.min} onChange={(e) => onChange({ ...quantity, min: e.target.value })} />
        </div>
        <div className={styles.fields}>
          <label htmlFor={`${id}-max`}>До</label>
          <input id={`${id}-max`} inputMode="decimal" value={quantity.max} onChange={(e) => onChange({ ...quantity, max: e.target.value })} />
        </div>
      </>}
      <div className={styles.fields}>
        <label htmlFor={`${id}-unit`}>Единица</label>
        <select id={`${id}-unit`} value={quantity.unit} onChange={(e) => {
          const unit = units.numeric.find((item) => item.code === e.target.value)?.code;
          if (unit) onChange({ ...quantity, unit });
        }}>
          {!units.numeric.some((item) => item.code === quantity.unit) && <option value={quantity.unit} disabled>{quantity.unit} (нет в справочнике)</option>}
          {units.numeric.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select>
      </div>
    </div>}
  </div>;
}

export default function IngredientsSection({ draft, ingredients, units, change }: Props) {
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "edit"; key: string } | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const pickerTrigger = useRef<HTMLButtonElement | null>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const options = useMemo(() => editorUnitOptions(units), [units]);
  const names = useMemo(() => new Map(ingredients.map((item) => [item.id, item.name])), [ingredients]);
  const issues = useMemo(() => ingredientIssues(draft.ingredients, ingredients, options), [draft.ingredients, ingredients, options]);
  const initialQuantity = defaultQuantity(options);
  const canAdd = draft.ingredients.length < MAX_INGREDIENTS && ingredients.length > 0 && initialQuantity !== null;

  useEffect(() => {
    if (!picker && pendingFocus.current) {
      triggers.current.get(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
  }, [picker, draft.ingredients]);

  function select(ingredientId: string) {
    if (!picker || !names.has(ingredientId)) return;
    if (picker.mode === "add") {
      if (!canAdd || !initialQuantity) return;
      const key = makeKey();
      pendingFocus.current = key;
      change({ type: "ingredient-add", ingredient: { key, ingredientId, quantity: initialQuantity } });
    } else {
      const item = draft.ingredients.find((entry) => entry.key === picker.key);
      if (!item) { setPicker(null); return; }
      if (item.ingredientId !== ingredientId && draft.steps.some((step) => step.ingredients.some((usage) => usage.ingredientKey === item.key)) &&
        !window.confirm("Этот продукт используется в шагах. Заменить его в составе и во всех связанных шагах?")) return;
      change({ type: "ingredient-select", key: item.key, ingredientId });
    }
    setPicker(null);
  }
  function quantity(item: DraftIngredient, next: DraftQuantity) {
    if (next.type === "qualitative" && item.quantity.type !== "qualitative" && draft.steps.some((step) => step.ingredients.some((usage) => usage.ingredientKey === item.key && usage.fraction !== "")) &&
      !window.confirm("У качественного количества не может быть числовой доли. Убрать доли этого ингредиента из шагов?")) return;
    change({ type: "ingredient-quantity", key: item.key, quantity: next });
  }
  function remove(item: DraftIngredient, index: number) {
    const used = draft.steps.some((step) => step.ingredients.some((usage) => usage.ingredientKey === item.key));
    if (!window.confirm(used ? "Удалить ингредиент и его связи со всеми шагами?" : "Удалить этот ингредиент из черновика?")) return;
    const neighbor = draft.ingredients[index + 1] ?? draft.ingredients[index - 1];
    if (neighbor) triggers.current.get(neighbor.key)?.focus(); else addRef.current?.focus();
    change({ type: "ingredient-remove", key: item.key });
  }

  return <div className={styles.ingredientEditor}>
    <p className={styles.meta}>Выбирайте продукты из актуального справочника. Количество указывается на исходное число порций.</p>
    <p role="status" className={styles.meta}>Позиций: {draft.ingredients.length}. {issues.size ? `Требуют проверки: ${issues.size}.` : ""}</p>
    {ingredients.length === 0 && <p role="alert" className={styles.error}>Справочник ингредиентов пуст.</p>}
    {!initialQuantity && <p role="alert" className={styles.error}>В справочнике нет поддерживаемых единиц измерения.</p>}
    {draft.ingredients.length === 0 && <p>Состав пока пуст. Добавьте первый ингредиент.</p>}
    <ol className={styles.ingredientRows}>
      {draft.ingredients.map((item, index) => {
        const name = names.get(item.ingredientId) ?? (item.ingredientId ? `${item.ingredientId} (нет в справочнике)` : "Не выбран");
        return <li key={item.key} className={styles.ingredientRow}>
          <div className={styles.cardHeader}>
            <div className={layout.productHeading}>
              <h3>{name}</h3>
              <button id={`ingredient-${item.key}-product`} type="button" className={layout.editProduct} ref={(node) => { if (node) triggers.current.set(item.key, node); else triggers.current.delete(item.key); }}
                aria-haspopup="dialog" aria-label={`Изменить продукт: ${name}`} onClick={(event) => { pickerTrigger.current = event.currentTarget; setPicker({ mode: "edit", key: item.key }); }}>
                {item.ingredientId ? "Изменить" : "Выбрать продукт"}
              </button>
            </div>
            <div className={styles.cardTools}>
              <div className={styles.moveTools}>
                <button type="button" className={styles.iconButton} title="Вверх" aria-label={`Переместить ${name} вверх`} disabled={index === 0} onClick={() => { triggers.current.get(item.key)?.focus(); change({ type: "ingredient-move", key: item.key, direction: -1 }); }}>↑</button>
                <button type="button" className={styles.iconButton} title="Вниз" aria-label={`Переместить ${name} вниз`} disabled={index === draft.ingredients.length - 1} onClick={() => { triggers.current.get(item.key)?.focus(); change({ type: "ingredient-move", key: item.key, direction: 1 }); }}>↓</button>
              </div>
              <button type="button" className={`${styles.iconButton} ${styles.removeIcon}`} title="Удалить ингредиент" aria-label={`Удалить позицию: ${name}`} onClick={() => remove(item, index)}>×</button>
            </div>
          </div>
          <QuantityFields itemKey={item.key} quantity={item.quantity} units={options} onChange={(value) => quantity(item, value)} />
          {issues.has(item.key) && <ul className={styles.ingredientIssues}>{issues.get(item.key)?.map((message) => <li key={message}>{message}</li>)}</ul>}
        </li>;
      })}
    </ol>
    <button id="editor-add-ingredient" ref={addRef} type="button" className={styles.primary} disabled={!canAdd} aria-haspopup="dialog" onClick={(event) => { pickerTrigger.current = event.currentTarget; setPicker({ mode: "add" }); }}>+ Добавить ингредиент</button>
    {draft.ingredients.length >= MAX_INGREDIENTS && <p className={styles.meta}>Достигнут предел в {MAX_INGREDIENTS} позиций.</p>}
    {picker && <IngredientSelectDialog returnFocusRef={pickerTrigger} options={ingredients} value={picker.mode === "edit" ? draft.ingredients.find((item) => item.key === picker.key)?.ingredientId ?? "" : ""} onSelect={select} onCancel={() => setPicker(null)} />}
    <p className={styles.meta}>Можно оставить поля незаполненными: черновик всё равно сохранится. Одинаковый продукт может быть указан несколько раз с разными количествами.</p>
  </div>;
}
