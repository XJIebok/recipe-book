"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CUISINE_LABELS, type CuisineCode } from "../../data/cuisines";
import { EDITOR_SECTIONS, type DraftRecord, type EditorSection } from "../../types/recipe-draft";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import { editorUnitOptions, ingredientQuantityText } from "../../lib/recipe-editor/ingredients";
import { usageQuantityText } from "../../lib/recipe-editor/steps";
import { recipePhotoAlt } from "../../lib/recipe-editor/photo-alt";
import { PhotoPreview } from "./PhotoField";
import { draftPhotoBytes } from "../../lib/recipe-editor/photos";
import StepsSection from "./StepsSection";
import IngredientsSection from "./IngredientsSection";
import BasicInfoSection from "./BasicInfoSection";
import { useRecipeEditor } from "./useRecipeEditor";
import styles from "./RecipeEditor.module.css";

const labels: Record<EditorSection, string> = { basic: "Основное", ingredients: "Ингредиенты", steps: "Приготовление", preview: "Просмотр" };
export default function RecipeEditor({ initial, cuisines, ingredients, units, onClose }: { initial: DraftRecord; cuisines: readonly CuisineCode[]; ingredients: IngredientOptionDTO[]; units: MeasurementUnitOptionDTO[]; onClose: () => void }) {
  const { record, change, saveStatus, flush } = useRecipeEditor(initial);
  const [leaving, setLeaving] = useState(false);
  const sectionRefs = useRef<Partial<Record<EditorSection, HTMLElement | null>>>({});
  const index = EDITOR_SECTIONS.indexOf(record.section);
  const draft = record.draft;
  const ingredientNames = useMemo(() => new Map(ingredients.map((item) => [item.id, item.name])), [ingredients]);
  const unitOptions = useMemo(() => editorUnitOptions(units), [units]);
  const backButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { backButton.current?.focus(); }, []);
  function navigate(section: EditorSection) {
    change({ type: "section", section });
    if (record.mode === "all") sectionRefs.current[section]?.scrollIntoView({ block: "start" });
  }
  async function close() {
    setLeaving(true);
    if (await flush()) onClose();
    else setLeaving(false);
  }
  return (
    <div className={styles.editor}>
      <div className={styles.panel}>
        <div className={styles.actions}>
          <button ref={backButton} type="button" className="secondary-button" disabled={leaving} onClick={() => void close()}>← К черновикам</button>
          <button type="button" className="secondary-button" disabled={leaving || saveStatus.status === "saving"} onClick={() => void flush()}>Сохранить сейчас</button>
        </div>
        <p role="status" className={styles.meta}>
          {saveStatus.status === "saved" ? `Сохранено на устройстве: ${new Date(record.updatedAt).toLocaleTimeString("ru-RU")}` : saveStatus.status === "saving" ? "Сохраняем черновик…" : "Есть несохранённые изменения"}
        </p>
        <p className={styles.meta}>Локальные фотографии: {(draftPhotoBytes(draft) / 1_000_000).toFixed(2)} из 64 МБ.</p>
        {saveStatus.status === "error" && <div>
          <p role="alert" className={styles.error}>{saveStatus.message}</p>
          <button type="button" className="secondary-button" onClick={() => {
            if (window.confirm("Вернуться к списку? Несохранённые изменения будут потеряны.")) onClose();
          }}>Вернуться без несохранённых изменений</button>
        </div>}
        <fieldset className={styles.mode} disabled={leaving}>
          <legend>Режим заполнения</legend>
          <label><input type="radio" name="editor-mode" checked={record.mode === "steps"} onChange={() => change({ type: "mode", mode: "steps" })} /> Поэтапно</label>
          <label><input type="radio" name="editor-mode" checked={record.mode === "all"} onChange={() => change({ type: "mode", mode: "all" })} /> Вся форма</label>
        </fieldset>
        <nav aria-label="Разделы редактора" className={styles.navigation}>
          {EDITOR_SECTIONS.map((section, i) => <button key={section} type="button" disabled={leaving} className={styles.navButton} aria-current={record.section === section ? "step" : undefined} onClick={() => navigate(section)}>{i + 1}. {labels[section]}</button>)}
        </nav>
      </div>
      <fieldset disabled={leaving} className={styles.content}>
        <legend className={styles.visuallyHidden}>Поля рецепта</legend>
        {EDITOR_SECTIONS.filter((section) => record.mode === "all" || section === record.section).map((section) => (
          <section key={section} className={styles.panel} ref={(element) => { sectionRefs.current[section] = element; }} aria-labelledby={`editor-section-${section}`}>
            <h2 id={`editor-section-${section}`}>{labels[section]}</h2>
            {section === "basic" ? <BasicInfoSection draft={draft} cuisines={cuisines} change={change} /> : section === "ingredients" ? (
              <IngredientsSection draft={draft} ingredients={ingredients} units={units} change={change} />
            ) : section === "steps" ? (
              <StepsSection draft={draft} ingredients={ingredients} units={unitOptions} change={change} />
            ) : (
              <div className={styles.preview}>
                <h3>{draft.title.trim() || "Рецепт без названия"}</h3>
                <PhotoPreview media={draft} fallbackAlt={recipePhotoAlt(draft.title)} />
                <p>{draft.summary || "Описание пока отсутствует."}</p>
                <dl className={styles.previewInfo}>
                  <dt>Кухня</dt><dd>{draft.cuisine ? CUISINE_LABELS[draft.cuisine] : "Не указана"}</dd>
                  <dt>Порции</dt><dd>{draft.baseServings || "—"}</dd>
                  <dt>Время, мин.</dt><dd>{draft.cookingTimeMinutes || "—"}</dd>
                </dl>
                <h3>Ингредиенты</h3>
                {draft.ingredients.length === 0 ? <p>Состав пока пуст.</p> : <ul className={styles.previewIngredients}>
                  {draft.ingredients.map((item) => <li key={item.key}>
                    <span>{ingredientNames.get(item.ingredientId) ?? (item.ingredientId || "Ингредиент не выбран")}</span>
                    <strong>{ingredientQuantityText(item.quantity, unitOptions)}</strong>
                  </li>)}
                </ul>}
                <h3>Приготовление</h3>
                {draft.steps.length === 0 ? <p>Шагов пока нет.</p> : <ol className={styles.previewSteps}>
                  {draft.steps.map((step, index) => <li key={step.key}>
                    <p>{step.description.trim() || "Описание пока отсутствует."}</p>
                    <PhotoPreview media={step} fallbackAlt={recipePhotoAlt(draft.title, index + 1)} />
                    {step.durationMinutes.trim() && <p className={styles.meta}>Время: {step.durationMinutes} мин.</p>}
                    {step.ingredients.length > 0 && <ul className={styles.previewIngredients}>
                      {step.ingredients.map((usage, i) => {
                        const item = draft.ingredients.find((entry) => entry.key === usage.ingredientKey);
                        return <li key={`${usage.ingredientKey}-${i}`}>
                          <span>{item ? ingredientNames.get(item.ingredientId) ?? (item.ingredientId || "Не выбран") : "Отсутствующая позиция"}</span>
                          <strong>{item ? usageQuantityText(item, usage, unitOptions) : "Проверьте связь"}</strong>
                        </li>;
                      })}
                    </ul>}
                  </li>)}
                </ol>}
                <p className={styles.meta}>Предварительный просмотр основных сведений, состава и приготовления. Публикация появится после реализации всех разделов.</p>
              </div>
            )}
          </section>
        ))}
      </fieldset>
      {record.mode === "steps" && <div className={styles.actions}>
        <button type="button" className="secondary-button" disabled={leaving || index === 0} onClick={() => navigate(EDITOR_SECTIONS[index - 1])}>Назад</button>
        <span className={styles.meta}>{index + 1} из {EDITOR_SECTIONS.length}</span>
        <button type="button" className={styles.primary} disabled={leaving || index === EDITOR_SECTIONS.length - 1} onClick={() => navigate(EDITOR_SECTIONS[index + 1])}>Далее</button>
      </div>}
    </div>
  );
}
