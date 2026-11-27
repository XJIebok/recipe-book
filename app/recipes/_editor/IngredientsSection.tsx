"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DraftIngredient, DraftQuantity, RecipeDraft } from "../../types/recipe-draft";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import type { EditorAction } from "../../lib/recipe-editor/reducer";
import { changeQuantityType, defaultQuantity, editorUnitOptions, ingredientIssues, type EditorUnits } from "../../lib/recipe-editor/ingredients";
import { SingleIngredientPicker } from "../../ui/IngredientPicker/IngredientPicker";
import styles from "./RecipeEditor.module.css";

type Props = { draft: RecipeDraft; ingredients: IngredientOptionDTO[]; units: MeasurementUnitOptionDTO[]; change: (action: EditorAction) => void };
const MAX_INGREDIENTS = 500;

function makeKey() {
  return `ingredient-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function QuantityFields({ quantity, units, onChange }: { quantity: DraftQuantity; units: EditorUnits; onChange: (quantity: DraftQuantity) => void }) {
  const id = useId();
  return <div className={styles.fields}>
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
    {quantity.type === "qualitative" ? <>
      <label htmlFor={`${id}-value`}>Как используется</label>
      <select id={`${id}-value`} value={quantity.value} onChange={(e) => {
        const value = units.qualitative.find((item) => item.code === e.target.value)?.code;
        if (value) onChange({ ...quantity, value });
      }}>
        {!units.qualitative.some((item) => item.code === quantity.value) && <option value={quantity.value} disabled>{quantity.value} (нет в справочнике)</option>}
        {units.qualitative.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
      </select>
    </> : <div className={styles.quantityGrid}>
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
  const [openKey, setOpenKey] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const options = useMemo(() => editorUnitOptions(units), [units]);
  const names = useMemo(() => new Map(ingredients.map((item) => [item.id, item.name])), [ingredients]);
  const issues = useMemo(() => ingredientIssues(draft.ingredients, ingredients, options), [draft.ingredients, ingredients, options]);
  const initialQuantity = defaultQuantity(options);
  const canAdd = draft.ingredients.length < MAX_INGREDIENTS && ingredients.length > 0 && initialQuantity !== null;

  useEffect(() => { if (openKey !== null) pickerRef.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus(); }, [openKey]);

  function closePicker(key: string) {
    setOpenKey(null);
    triggers.current.get(key)?.focus();
  }
  function add() {
    if (!canAdd || !initialQuantity) return;
    const key = makeKey();
    change({ type: "ingredient-add", ingredient: { key, ingredientId: "", quantity: initialQuantity } });
    setOpenKey(key);
  }
  function select(item: DraftIngredient, ingredientId: string) {
    if (item.ingredientId !== ingredientId && draft.steps.some((step) => step.ingredients.some((usage) => usage.ingredientKey === item.key)) &&
      !window.confirm("Этот продукт используется в шагах. Заменить его в составе и во всех связанных шагах?")) return;
    change({ type: "ingredient-select", key: item.key, ingredientId });
    closePicker(item.key);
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
    if (openKey === item.key) setOpenKey(null);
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
        const expanded = openKey === item.key;
        return <li key={item.key} className={styles.ingredientRow}>
          <div className={styles.ingredientHeader}>
            <h3>{index + 1}. {name}</h3>
            <div className={styles.actions}>
              <button type="button" className="secondary-button" aria-label={`Переместить позицию ${index + 1} вверх`} disabled={index === 0} onClick={() => { triggers.current.get(item.key)?.focus(); change({ type: "ingredient-move", key: item.key, direction: -1 }); }}>↑</button>
              <button type="button" className="secondary-button" aria-label={`Переместить позицию ${index + 1} вниз`} disabled={index === draft.ingredients.length - 1} onClick={() => { triggers.current.get(item.key)?.focus(); change({ type: "ingredient-move", key: item.key, direction: 1 }); }}>↓</button>
              <button type="button" className="secondary-button" aria-label={`Удалить позицию ${index + 1}: ${name}`} onClick={() => remove(item, index)}>Удалить</button>
            </div>
          </div>
          <button type="button" className={`secondary-button ${styles.chooseIngredient}`} ref={(node) => { if (node) triggers.current.set(item.key, node); else triggers.current.delete(item.key); }}
            aria-expanded={expanded} aria-controls={expanded ? `picker-${item.key}` : undefined} onClick={() => expanded ? closePicker(item.key) : setOpenKey(item.key)}>
            {expanded ? "Закрыть список" : item.ingredientId ? "Изменить продукт" : "Выбрать продукт"}
          </button>
          {expanded && <div ref={pickerRef} id={`picker-${item.key}`} className={styles.pickerPanel} onKeyDown={(e) => {
            if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.preventDefault(); e.stopPropagation(); closePicker(item.key); }
          }}><SingleIngredientPicker options={ingredients} value={item.ingredientId} onSelect={(value) => select(item, value)} /></div>}
          <QuantityFields quantity={item.quantity} units={options} onChange={(value) => quantity(item, value)} />
          {issues.has(item.key) && <ul className={styles.ingredientIssues}>{issues.get(item.key)?.map((message) => <li key={message}>{message}</li>)}</ul>}
        </li>;
      })}
    </ol>
    <button ref={addRef} type="button" className={styles.primary} disabled={!canAdd} onClick={add}>+ Добавить ингредиент</button>
    {draft.ingredients.length >= MAX_INGREDIENTS && <p className={styles.meta}>Достигнут предел в {MAX_INGREDIENTS} позиций.</p>}
    <p className={styles.meta}>Можно оставить поля незаполненными: черновик всё равно сохранится. Одинаковый продукт может быть указан несколько раз с разными количествами.</p>
  </div>;
}
