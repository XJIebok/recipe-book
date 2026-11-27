"use client";

import { recipePhotoAlt } from "../../lib/recipe-editor/photo-alt";
import PhotoField from "./PhotoField";
import { replacementPhotoIssue } from "../../lib/recipe-editor/photos";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DraftIngredient, DraftStep, DraftStepUsage, RecipeDraft } from "../../types/recipe-draft";
import type { IngredientOptionDTO } from "../../types/recipes";
import type { EditorAction } from "../../lib/recipe-editor/reducer";
import { ingredientQuantityText, type EditorUnits } from "../../lib/recipe-editor/ingredients";
import { amountToPercent, draftUsageFraction, usagePercentText } from "../../lib/recipe-editor/step-fractions";
import { emptyDraftStep, fractionTotals, stepIssues, usageQuantityText, validIngredientQuantity } from "../../lib/recipe-editor/steps";
import { stepFractionSchema } from "../../lib/recipe-import/validation";
import styles from "./RecipeEditor.module.css";

type Props = { draft: RecipeDraft; ingredients: IngredientOptionDTO[]; units: EditorUnits; change: (action: EditorAction) => void };
const MAX_STEPS = 500;

function makeKey() {
  return `step-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, "0")).join("")}`;
}

// Калькулятор — временный помощник. Только применённая доля попадает в черновик.
function AmountCalculator({ item, units, onApply }: { item: DraftIngredient; units: EditorUnits; onApply: (percent: string) => void }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const q = item.quantity;
  if (q.type !== "exact" || !validIngredientQuantity(item).success) return null;
  const percent = amountToPercent(amount, q.amount);
  const unit = units.numeric.find((option) => option.code === q.unit)?.name ?? q.unit;
  return <details className={styles.amountCalculator}>
    <summary>Рассчитать процент по количеству</summary>
    <div className={styles.fields}>
      <label htmlFor={id}>Количество на этом шаге ({unit})</label>
      <input id={id} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Из ${q.amount} ${unit}`} />
      <p className={styles.meta}>{percent === null ? "Введите положительное количество, не превышающее общее." : `Получится ${percent.replace(".", ",")}% (с точностью до 4 знаков процента).`}</p>
      <button type="button" className="secondary-button" disabled={percent === null} onClick={() => {
        if (percent !== null) { onApply(percent); setAmount(""); }
      }}>Применить процент</button>
      <p className={styles.meta}>В черновике сохраняется применённый процент, а не ввод калькулятора.</p>
    </div>
  </details>;
}

function UsageRow({ usage, item, name, stepKey, units, change }: { usage: DraftStepUsage; item: DraftIngredient | undefined; name: string; stepKey: string; units: EditorUnits; change: Props["change"] }) {
  const id = useId();
  const fraction = draftUsageFraction(usage);
  const invalid = fraction !== null && !stepFractionSchema.safeParse(fraction).success;
  const setPercent = (percent: string) => change({ type: "step-usage-percent", key: stepKey, ingredientKey: usage.ingredientKey, percent });
  return <li className={styles.usageRow}>
    <div className={styles.ingredientHeader}>
      <div><strong>{name}</strong>{item && <p className={styles.meta}>Всего: {ingredientQuantityText(item.quantity, units)}</p>}</div>
      <button type="button" className="secondary-button" aria-label={`Убрать ${name} из шага`} onClick={() => {
        // Возвращаем фокус на список добавления в пределах того же шага.
        document.getElementById(`step-add-usage-${stepKey}`)?.focus();
        change({ type: "step-usage-remove", key: stepKey, ingredientKey: usage.ingredientKey });
      }}>Убрать</button>
    </div>
    {!item ? <p className={styles.error}>Позиция состава отсутствует. Уберите эту связь.</p> : item.quantity.type === "qualitative" ?
      <p className={styles.meta}>Качественное количество: {ingredientQuantityText(item.quantity, units)}. Доля не задаётся.</p> : <div className={styles.fields}>
        <label htmlFor={id}>Доля от общего количества, %</label>
        <div className={styles.percentControls}>
          <input id={id} inputMode="decimal" value={usagePercentText(usage)} onChange={(e) => setPercent(e.target.value)} placeholder="Не указана" aria-invalid={invalid} aria-describedby={`${id}-hint`} />
          <button type="button" className="secondary-button" onClick={() => setPercent("100")}>Всё (100%)</button>
          <button type="button" className="secondary-button" onClick={() => setPercent("50")}>Половина</button>
          <button type="button" className="secondary-button" onClick={() => setPercent("")}>Не указана</button>
        </div>
        <p id={`${id}-hint`} className={invalid ? styles.error : styles.meta}>{invalid ? "Введите процент больше 0 и не больше 100, до 4 знаков после запятой." : usageQuantityText(item, usage, units)}</p>
        {item.quantity.type === "range" && <p className={styles.meta}>Процент применяется к обеим границам диапазона.</p>}
        {item.quantity.type === "exact" && <AmountCalculator key={`${item.ingredientId}-${item.quantity.amount}-${item.quantity.unit}`} item={item} units={units} onApply={setPercent} />}
      </div>}
  </li>;
}

function StepCard({ step, index, draft, names, units, change, issues, register, onRemove, onMove }: {
  step: DraftStep; index: number; draft: RecipeDraft; names: Map<string, string>; units: EditorUnits; change: Props["change"];
  issues: string[] | undefined; register: (node: HTMLTextAreaElement | null) => void; onRemove: () => void; onMove: (direction: -1 | 1) => void;
}) {
  const id = useId();
  const labelFor = (key: string) => {
    const i = draft.ingredients.findIndex((item) => item.key === key);
    const item = draft.ingredients[i];
    return item ? `${i + 1}. ${names.get(item.ingredientId) ?? (item.ingredientId || "Не выбран")} · ${ingredientQuantityText(item.quantity, units)}` : `Отсутствующая позиция (${key})`;
  };
  const available = draft.ingredients.filter((item) => names.has(item.ingredientId) && !step.ingredients.some((usage) => usage.ingredientKey === item.key));
  return <li className={styles.ingredientRow}>
    <div className={styles.ingredientHeader}>
      <h3>Шаг {index + 1}</h3>
      <div className={styles.actions}>
        <button type="button" className="secondary-button" aria-label={`Переместить шаг ${index + 1} вверх`} disabled={index === 0} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className="secondary-button" aria-label={`Переместить шаг ${index + 1} вниз`} disabled={index === draft.steps.length - 1} onClick={() => onMove(1)}>↓</button>
        <button type="button" className="secondary-button" aria-label={`Удалить шаг ${index + 1}`} onClick={onRemove}>Удалить</button>
      </div>
    </div>
    <div className={styles.photoTextLayout}>
      <PhotoField media={step} label={`Фотография шага ${index + 1}`} alt={recipePhotoAlt(draft.title, index + 1)} validate={(file) => replacementPhotoIssue(draft, step, file)} onChange={(patch) => change({ type: "step-photo", key: step.key, patch })} />
      <div className={styles.fields}>
        <label htmlFor={`${id}-description`}>Описание действия *</label>
        <textarea id={`${id}-description`} ref={register} rows={4} value={step.description} onChange={(e) => change({ type: "step-patch", key: step.key, patch: { description: e.target.value } })} placeholder="Что нужно сделать?" />
        <label htmlFor={`${id}-duration`}>Время шага, мин. (необязательно)</label>
        <input id={`${id}-duration`} inputMode="numeric" value={step.durationMinutes} onChange={(e) => change({ type: "step-patch", key: step.key, patch: { durationMinutes: e.target.value } })} placeholder="Не указано" />
      </div>
    </div>
    <h4 className={styles.usageHeading}>Ингредиенты на этом шаге</h4>
    {step.ingredients.length === 0 && <p className={styles.meta}>Пока нет привязанных ингредиентов. Шаг может не требовать продуктов.</p>}
    <ul className={styles.usageList}>
      {step.ingredients.map((usage, i) => <UsageRow key={`${usage.ingredientKey}-${i}`} usage={usage} item={draft.ingredients.find((item) => item.key === usage.ingredientKey)} name={labelFor(usage.ingredientKey)} stepKey={step.key} units={units} change={change} />)}
    </ul>
    <div className={styles.fields}>
      <label htmlFor={`step-add-usage-${step.key}`}>Добавить позицию из состава</label>
      <select id={`step-add-usage-${step.key}`} value="" aria-disabled={available.length === 0} onChange={(e) => {
        if (available.some((item) => item.key === e.target.value)) change({ type: "step-usage-add", key: step.key, ingredientKey: e.target.value });
      }}>
        <option value="">{available.length ? "Выберите ингредиент" : "Нет доступных позиций"}</option>
        {available.map((item) => <option key={item.key} value={item.key}>{labelFor(item.key)}</option>)}
      </select>
      {draft.ingredients.length === 0 && <p className={styles.meta}>Сначала добавьте продукты в раздел «Ингредиенты». Описание шага можно заполнить уже сейчас.</p>}
    </div>
    {issues && <ul className={styles.ingredientIssues}>{issues.map((message) => <li key={message}>{message}</li>)}</ul>}
  </li>;
}

export default function StepsSection({ draft, ingredients, units, change }: Props) {
  const names = useMemo(() => new Map(ingredients.map((item) => [item.id, item.name])), [ingredients]);
  const issues = useMemo(() => stepIssues(draft), [draft]);
  const totals = useMemo(() => fractionTotals(draft), [draft]);
  const textareas = useRef(new Map<string, HTMLTextAreaElement>());
  const addRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (pendingFocus.current) { textareas.current.get(pendingFocus.current)?.focus(); pendingFocus.current = null; }
  }, [draft.steps]);
  function add() {
    if (draft.steps.length >= MAX_STEPS) return;
    const key = makeKey();
    pendingFocus.current = key;
    change({ type: "step-add", step: emptyDraftStep(key) });
  }
  return <div className={styles.ingredientEditor}>
    <p className={styles.meta}>Шаги можно менять местами. Проценты относятся ко всему количеству выбранной позиции состава, а не к остатку. Пустой процент означает использование без указания расхода.</p>
    <p role="status" className={styles.meta}>Шагов: {draft.steps.length}. {issues.size ? `Требуют проверки: ${issues.size}.` : ""}</p>
    {draft.steps.length === 0 && <p>Добавьте первый шаг приготовления.</p>}
    <ol className={styles.ingredientRows}>
      {draft.steps.map((step, index) => <StepCard key={step.key} step={step} index={index} draft={draft} names={names} units={units} change={change} issues={issues.get(step.key)}
        register={(node) => { if (node) textareas.current.set(step.key, node); else textareas.current.delete(step.key); }}
        onMove={(direction) => { textareas.current.get(step.key)?.focus(); change({ type: "step-move", key: step.key, direction }); }}
        onRemove={() => {
          if (!window.confirm(`Удалить шаг ${index + 1} и его связи с ингредиентами? Сам состав рецепта сохранится.`)) return;
          const neighbor = draft.steps[index + 1] ?? draft.steps[index - 1];
          if (neighbor) textareas.current.get(neighbor.key)?.focus(); else addRef.current?.focus();
          change({ type: "step-remove", key: step.key });
        }} />)}
    </ol>
    <button ref={addRef} type="button" className={styles.primary} disabled={draft.steps.length >= MAX_STEPS} onClick={add}>+ Добавить шаг</button>
    {draft.steps.length >= MAX_STEPS && <p className={styles.meta}>Достигнут предел в {MAX_STEPS} шагов.</p>}
    {draft.ingredients.some((item) => (totals.get(item.key) ?? 0) > 1e6) && <div className={styles.stepWarning}>
      <strong>Проверьте распределение количества</strong>
      <ul>{draft.ingredients.filter((item) => (totals.get(item.key) ?? 0) > 1e6).map((item) => <li key={item.key}>{names.get(item.ingredientId) ?? item.ingredientId}: {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 4 }).format((totals.get(item.key) ?? 0) / 1e4)}%</li>)}</ul>
      <p className={styles.meta}>Сумма указанных долей превышает 100%. Это может быть намеренным повторным использованием продукта, поэтому предупреждение не блокирует сохранение.</p>
    </div>}
  </div>;
}
