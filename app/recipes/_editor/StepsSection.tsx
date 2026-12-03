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
import { outputIndex } from "../../lib/recipe-editor/preparations";
import { preparationIssues } from "../../lib/recipe-editor/preparation-validation";
import OutputUsageRow from "./OutputUsageRow";
import UsageCard from "./UsageCard";
import styles from "./RecipeEditor.module.css";
import layout from "./StepsSection.module.css";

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
  return <details className={layout.amountCalculator}>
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
  const id = `usage-${stepKey}-${usage.ingredientKey}`;
  const fraction = draftUsageFraction(usage);
  const invalid = fraction !== null && !stepFractionSchema.safeParse(fraction).success;
  const setPercent = (percent: string) => change({ type: "step-usage-percent", key: stepKey, ingredientKey: usage.ingredientKey, percent });
  const summary = item ? usageQuantityText(item,usage,units) : "Позиция отсутствует";
  return <UsageCard id={`${id}-card`} name={name} summary={summary} invalid={invalid||!item} onRemove={()=>{
    document.getElementById(`step-add-usage-${stepKey}`)?.focus();
    change({type:"step-usage-remove",key:stepKey,ingredientKey:usage.ingredientKey});
  }}>
    {item && item.quantity.type!=="qualitative" && <p className={styles.meta}>Всего: {ingredientQuantityText(item.quantity,units)}</p>}
    {!item ? <p className={styles.error}>Позиция состава отсутствует. Уберите эту связь.</p> : item.quantity.type === "qualitative" ?
      <p className={styles.meta}>{ingredientQuantityText(item.quantity, units)}</p> : <div className={styles.fields}>
        <label htmlFor={id}>Доля, %</label>
        <div className={layout.percentInput}>
          <input id={id} inputMode="decimal" value={usagePercentText(usage)} onChange={(e) => setPercent(e.target.value)} placeholder="Не задана" aria-invalid={invalid} aria-describedby={`${id}-hint`} />
          <button type="button" className={styles.iconButton} title="Очистить долю" aria-label={`Очистить долю: ${name}`} disabled={!usage.fraction} onClick={() => { setPercent(""); document.getElementById(id)?.focus(); }}>×</button>
        </div>
        <div className={layout.percentControls}>
          <button type="button" className={layout.percentPreset} aria-pressed={fraction === 1} onClick={() => setPercent("100")}>100%</button>
          <button type="button" className={layout.percentPreset} aria-pressed={fraction === 0.5} onClick={() => setPercent("50")}>50%</button>
        </div>
        <p id={`${id}-hint`} className={invalid ? styles.error : fraction === null || !validIngredientQuantity(item).success ? styles.meta : layout.usageResult}>{invalid ? "Введите процент больше 0 и не больше 100, до 4 знаков после запятой." : usageQuantityText(item, usage, units)}</p>
        {item.quantity.type === "range" && <p className={styles.meta}>Процент применяется к обеим границам диапазона.</p>}
        {item.quantity.type === "exact" && <AmountCalculator key={`${item.ingredientId}-${item.quantity.amount}-${item.quantity.unit}`} item={item} units={units} onApply={setPercent} />}
      </div>}
  </UsageCard>;
}

function StepCard({ step, index, draft, names, units, change, issues, register, onRemove, onMove }: {
  step: DraftStep; index: number; draft: RecipeDraft; names: Map<string, string>; units: EditorUnits; change: Props["change"];
  issues: string[] | undefined; register: (node: HTMLTextAreaElement | null) => void; onRemove: () => void; onMove: (direction: -1 | 1) => void;
}) {
  const id = `step-${step.key}`;
  const labelFor = (key: string) => {
    const item = draft.ingredients.find((entry) => entry.key === key);
    return item ? names.get(item.ingredientId) ?? (item.ingredientId || "Не выбран") : "Отсутствующая позиция";
  };
  const sources=outputIndex(draft);
  const availableOutputs=[...sources.values()].filter(s=>s.index<index&&s.output.name.trim()&&!(step.outputUsages??[]).some(u=>u.outputKey===s.output.key));
  const available = draft.ingredients.filter((item) => names.has(item.ingredientId) && !step.ingredients.some((usage) => usage.ingredientKey === item.key));
  return <li className={styles.ingredientRow}>
    <div className={styles.cardHeader}>
      <h3>Шаг {index + 1}</h3>
      <div className={`${styles.cardTools} ${layout.stepTools}`}>
        <div className={styles.moveTools}>
          <button type="button" className={styles.iconButton} aria-label={`Переместить шаг ${index + 1} вверх`} disabled={index === 0} onClick={() => onMove(-1)}>↑</button>
          <button type="button" className={styles.iconButton} aria-label={`Переместить шаг ${index + 1} вниз`} disabled={index === draft.steps.length - 1} onClick={() => onMove(1)}>↓</button>
        </div>
        <button type="button" className={`${styles.iconButton} ${styles.removeIcon}`} title="Удалить шаг" aria-label={`Удалить шаг ${index + 1}`} onClick={onRemove}>×</button>
      </div>
    </div>
    <div className={styles.photoTextLayout}>
      <PhotoField targetId={`${id}-photo`} media={step} label={`Фотография шага ${index + 1}`} alt={recipePhotoAlt(draft.title, index + 1)} validate={(file) => replacementPhotoIssue(draft, step, file)} onChange={(patch) => change({ type: "step-photo", key: step.key, patch })} />
      <div className={styles.fields}>
        <label htmlFor={`${id}-description`}>Описание действия *</label>
        <textarea id={`${id}-description`} ref={register} rows={4} value={step.description} onChange={(e) => change({ type: "step-patch", key: step.key, patch: { description: e.target.value } })} placeholder="Что нужно сделать?" />
        <label htmlFor={`${id}-duration`}>Время шага, мин. (необязательно)</label>
        <input id={`${id}-duration`} inputMode="numeric" value={step.durationMinutes} onChange={(e) => change({ type: "step-patch", key: step.key, patch: { durationMinutes: e.target.value } })} placeholder="Не указано" />
      </div>
    </div>
    <h4 className={layout.usageHeading}>Ингредиенты и заготовки на этом шаге</h4>
    {step.ingredients.length === 0 && !step.outputUsages?.length && <p className={styles.meta}>Пока нет привязанных продуктов. Шаг может не требовать продуктов.</p>}
    <ul className={layout.usageList}>
      {step.ingredients.map(usage => <UsageRow key={`ingredient:${usage.ingredientKey}`} usage={usage} item={draft.ingredients.find((item) => item.key === usage.ingredientKey)} name={labelFor(usage.ingredientKey)} stepKey={step.key} units={units} change={change} />)}
      {(step.outputUsages??[]).map(usage=><OutputUsageRow key={`output:${usage.outputKey}`} usage={usage} stepKey={step.key} source={sources.get(usage.outputKey)} index={index} units={units} change={change}/>)}
    </ul>
    <div className={styles.fields}>
      <label htmlFor={`step-add-usage-${step.key}`}>Добавить позицию из состава</label>
      <select id={`step-add-usage-${step.key}`} value="" aria-disabled={!available.length&&!availableOutputs.length} onChange={(e) => {
        const value=e.target.value;
        const ingredient=available.find(item=>`ingredient:${item.key}`===value);
        const output=availableOutputs.find(s=>`output:${s.output.key}`===value);
        if(ingredient)change({type:"step-usage-add",key:step.key,ingredientKey:ingredient.key});
        if(output)change({type:"output-usage-add",key:step.key,outputKey:output.output.key});
      }}>
        <option value="">{available.length||availableOutputs.length?"Выберите продукт":"Нет доступных позиций"}</option>
        {!!available.length&&<optgroup label="Исходные ингредиенты">{available.map(item=><option key={item.key} value={`ingredient:${item.key}`}>{labelFor(item.key)} · {ingredientQuantityText(item.quantity,units)}</option>)}</optgroup>}
        {!!availableOutputs.length&&<optgroup label="Заготовки предыдущих шагов">{availableOutputs.map(s=><option key={s.output.key} value={`output:${s.output.key}`}>{s.output.name} · Шаг {s.index+1}</option>)}</optgroup>}
      </select>
      {draft.ingredients.length === 0 && <p className={styles.meta}>Сначала добавьте продукты в раздел «Ингредиенты». Описание шага можно заполнить уже сейчас.</p>}
    </div>
    <div className={layout.outputSection}>
      {!!step.outputs?.length&&<h4 className={layout.usageHeading}>Полученные заготовки</h4>}
      {(step.outputs??[]).map(output=><div className={layout.outputNameRow} key={output.key}>
        <div className={styles.fields}><label htmlFor={`output-${step.key}-${output.key}-name`}>Название заготовки</label><input id={`output-${step.key}-${output.key}-name`} value={output.name} maxLength={150} placeholder="Например, клубничное пюре" onChange={e=>change({type:"output-name",key:step.key,outputKey:output.key,name:e.target.value})}/></div>
        <button type="button" className={`${styles.iconButton} ${styles.removeIcon}`} aria-label={`Удалить заготовку ${output.name||"без названия"}`} onClick={()=>{
          const count=draft.steps.reduce((n,s)=>n+(s.outputUsages??[]).filter(u=>u.outputKey===output.key).length,0);
          if(count&&!window.confirm(`Удалить заготовку «${output.name}» и связанные позиции (${count})?`))return;
          document.getElementById(`add-output-${step.key}`)?.focus();change({type:"output-remove",key:step.key,outputKey:output.key});
        }}>×</button>
      </div>)}
      <button id={`add-output-${step.key}`} type="button" className="secondary-button" disabled={(step.outputs?.length??0)>=500} onClick={()=>change({type:"output-add",key:step.key,output:{key:`output-${makeKey()}`,name:""}})}>+ Добавить заготовку</button>
      {!!step.outputs?.length&&<p className={styles.meta}>Укажите только название. Количество расхода задаётся на последующих шагах.</p>}
    </div>
    {issues && <ul className={styles.ingredientIssues}>{issues.map((message) => <li key={message}>{message}</li>)}</ul>}
  </li>;
}

export default function StepsSection({ draft, ingredients, units, change }: Props) {
  const names = useMemo(() => new Map(ingredients.map((item) => [item.id, item.name])), [ingredients]);
  const issues = useMemo(() => {
    const result=stepIssues(draft);
    for(const issue of preparationIssues(draft,units))if(issue.level==="error")result.set(issue.stepKey,[...(result.get(issue.stepKey)??[]),issue.message]);
    for(const [key,messages] of result)result.set(key,[...new Set(messages)]);
    return result;
  },[draft,units]);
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
    <p className={styles.meta}>Шаги можно менять местами. Заготовки доступны только после создающего шага. Проценты относятся к первоначальному количеству, а не к остатку. Карточки расхода можно свернуть.</p>
    <p role="status" className={styles.meta}>Шагов: {draft.steps.length}. {issues.size ? `Требуют проверки: ${issues.size}.` : ""}</p>
    {draft.steps.length === 0 && <p>Добавьте первый шаг приготовления.</p>}
    <ol className={styles.ingredientRows}>
      {draft.steps.map((step, index) => <StepCard key={step.key} step={step} index={index} draft={draft} names={names} units={units} change={change} issues={issues.get(step.key)}
        register={(node) => { if (node) textareas.current.set(step.key, node); else textareas.current.delete(step.key); }}
        onMove={(direction) => { textareas.current.get(step.key)?.focus(); change({ type: "step-move", key: step.key, direction }); }}
        onRemove={() => {
          const keys=new Set((step.outputs??[]).map(o=>o.key));
          const count=draft.steps.reduce((n,s)=>n+(s.outputUsages??[]).filter(u=>keys.has(u.outputKey)).length,0);
          if (!window.confirm(`Удалить шаг ${index + 1} и его связи с продуктами? Сам исходный состав сохранится.${keys.size?` Заготовок будет удалено: ${keys.size}, зависимых связей: ${count}.`:""}`)) return;
          const neighbor = draft.steps[index + 1] ?? draft.steps[index - 1];
          if (neighbor) textareas.current.get(neighbor.key)?.focus(); else addRef.current?.focus();
          change({ type: "step-remove", key: step.key });
        }} />)}
    </ol>
    <button id="editor-add-step" ref={addRef} type="button" className={styles.primary} disabled={draft.steps.length >= MAX_STEPS} onClick={add}>+ Добавить шаг</button>
    {draft.steps.length >= MAX_STEPS && <p className={styles.meta}>Достигнут предел в {MAX_STEPS} шагов.</p>}
    {draft.ingredients.some((item) => (totals.get(item.key) ?? 0) > 1e6) && <div className={layout.stepWarning}>
      <strong>Проверьте распределение количества</strong>
      <ul>{draft.ingredients.filter((item) => (totals.get(item.key) ?? 0) > 1e6).map((item) => <li key={item.key}>{names.get(item.ingredientId) ?? item.ingredientId}: {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 4 }).format((totals.get(item.key) ?? 0) / 1e4)}%</li>)}</ul>
      <p className={styles.meta}>Сумма указанных долей превышает 100%. Это может быть намеренным повторным использованием продукта, поэтому предупреждение не блокирует сохранение.</p>
    </div>}
  </div>;
}
