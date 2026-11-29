"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CuisineCode } from "../../data/cuisines";
import { EDITOR_SECTIONS, type DraftRecord, type EditorSection } from "../../types/recipe-draft";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import { editorUnitOptions } from "../../lib/recipe-editor/ingredients";
import { publicationReport, type PublicationIssue } from "../../lib/recipe-editor/publication-validation";
import PublicationSection from "./PublicationSection";
import { useRecipePublication } from "./useRecipePublication";
import { draftPhotoBytes } from "../../lib/recipe-editor/photos";
import StepsSection from "./StepsSection";
import IngredientsSection from "./IngredientsSection";
import BasicInfoSection from "./BasicInfoSection";
import { useRecipeEditor } from "./useRecipeEditor";
import styles from "./RecipeEditor.module.css";

const labels: Record<EditorSection, string> = { basic: "Основное", ingredients: "Ингредиенты", steps: "Приготовление", preview: "Публикация" };
export default function RecipeEditor({ initial, cuisines, ingredients, units, onClose }: { initial: DraftRecord; cuisines: readonly CuisineCode[]; ingredients: IngredientOptionDTO[]; units: MeasurementUnitOptionDTO[]; onClose: () => void }) {
  const { record, change: changeDraft, saveStatus, flush, getLatest } = useRecipeEditor(initial);
  const publication = useRecipePublication(initial);
  const busy = publication.progress !== null;
  const [leaving, setLeaving] = useState(false);
  const sectionRefs = useRef<Partial<Record<EditorSection, HTMLElement | null>>>({});
  const index = EDITOR_SECTIONS.indexOf(record.section);
  const draft = record.draft;
  const issues = useMemo(() => publicationReport(draft, ingredients, units), [draft,ingredients,units]);
  const [focusIssue,setFocusIssue] = useState<PublicationIssue | null>(null);
  function change(action: Parameters<typeof changeDraft>[0]) {
    if (publication.locked.current) return;
    if (action.type === "recipe-photo" || action.type === "step-photo" || action.type === "step-remove" || action.type === "replace-draft") publication.clearPhotoIssue();
    changeDraft(action);
  }
  function goToIssue(issue: PublicationIssue) {
    setFocusIssue(issue); change({type:"section",section:issue.section});
  }
  useEffect(() => {
    if (!focusIssue || record.section !== focusIssue.section) return;
    const element = document.getElementById(focusIssue.target) ?? document.getElementById(`${focusIssue.target}-card`) ?? sectionRefs.current[focusIssue.section];
    if (element) {
      // Ошибка может находиться внутри свёрнутой карточки расхода.
      for(let parent:Element|null=element;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)parent.open=true;
      const cardDetails=element.querySelector<HTMLDetailsElement>("details[data-usage-editor]");
      if(cardDetails)cardDetails.open=true;
      element.scrollIntoView({block:"center"}); element.focus({preventScroll:true}); element.classList.add(styles.issueFocus);
    }
    // Оставляем подсветку на несколько секунд, снимаем при следующем переходе/размонтировании.
    const timeout = window.setTimeout(()=>element?.classList.remove(styles.issueFocus),3000);
    return ()=>{window.clearTimeout(timeout);element?.classList.remove(styles.issueFocus);};
  },[focusIssue,record.section]);
  const unitOptions = useMemo(() => editorUnitOptions(units), [units]);
  const backButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { backButton.current?.focus(); }, []);
  function navigate(section: EditorSection) {
    setFocusIssue(null);
    change({ type: "section", section });
    if (record.mode === "all") sectionRefs.current[section]?.scrollIntoView({ block: "start" });
  }
  async function close() {
    if (publication.locked.current) return;
    setLeaving(true);
    if (await flush()) onClose();
    else setLeaving(false);
  }
  return (
    <div className={styles.editor}>
      <div className={styles.panel}>
        <div className={styles.actions}>
          <button ref={backButton} type="button" className="secondary-button" disabled={leaving || busy} onClick={() => void close()}>← К черновикам</button>
          <button type="button" className="secondary-button" disabled={leaving || busy || saveStatus.status === "saving"} onClick={() => void flush()}>Сохранить сейчас</button>
        </div>
        <p role="status" className={styles.meta}>
          {saveStatus.status === "saved" ? `Сохранено на устройстве: ${new Date(record.updatedAt).toLocaleTimeString("ru-RU")}` : saveStatus.status === "saving" ? "Сохраняем черновик…" : "Есть несохранённые изменения"}
        </p>
        <p className={styles.meta}>Локальные фотографии: {(draftPhotoBytes(draft) / 1_000_000).toFixed(2)} из 64 МБ.</p>
        {saveStatus.status === "error" && <div>
          <p role="alert" className={styles.error}>{saveStatus.message}</p>
          <button type="button" className="secondary-button" disabled={busy || leaving} onClick={() => {
            if (!publication.locked.current && window.confirm("Вернуться к списку? Несохранённые изменения будут потеряны.")) onClose();
          }}>Вернуться без несохранённых изменений</button>
        </div>}
        <fieldset className={styles.mode} disabled={leaving || busy}>
          <legend>Режим заполнения</legend>
          <label><input type="radio" name="editor-mode" checked={record.mode === "steps"} onChange={() => change({ type: "mode", mode: "steps" })} /> Поэтапно</label>
          <label><input type="radio" name="editor-mode" checked={record.mode === "all"} onChange={() => change({ type: "mode", mode: "all" })} /> Вся форма</label>
        </fieldset>
        <nav aria-label="Разделы редактора" className={styles.navigation}>
          {EDITOR_SECTIONS.map((section, i) => <button key={section} type="button" disabled={leaving || busy} className={styles.navButton} aria-current={record.section === section ? "step" : undefined} onClick={() => navigate(section)}>{i + 1}. {labels[section]}</button>)}
        </nav>
      </div>
      <fieldset disabled={leaving || busy} className={styles.content}>
        <legend className={styles.visuallyHidden}>Поля рецепта</legend>
        {EDITOR_SECTIONS.filter((section) => record.mode === "all" || section === record.section).map((section) => (
          <section tabIndex={-1} key={section} className={styles.panel} ref={(element) => { sectionRefs.current[section] = element; }} aria-labelledby={`editor-section-${section}`}>
            <h2 id={`editor-section-${section}`}>{labels[section]}</h2>
            {section === "basic" ? <BasicInfoSection draft={draft} cuisines={cuisines} change={change} /> : section === "ingredients" ? (
              <IngredientsSection draft={draft} ingredients={ingredients} units={units} change={change} />
            ) : section === "steps" ? (
              <StepsSection draft={draft} ingredients={ingredients} units={unitOptions} change={change} />
            ) : (
              <PublicationSection record={record} ingredients={ingredients} issues={issues} onIssue={goToIssue}
                onPublish={()=>{const current=getLatest();void publication.publish(current,flush,publicationReport(current.draft,ingredients,units));}}
                progress={publication.progress} message={publication.message} blocked={publication.blocked} photoIssue={publication.photoIssue}
                onAcknowledge={()=>publication.acknowledge(record)} />
            )}
          </section>
        ))}
      </fieldset>
      {record.mode === "steps" && <div className={styles.actions}>
        <button type="button" className="secondary-button" disabled={leaving || busy || index === 0} onClick={() => navigate(EDITOR_SECTIONS[index - 1])}>Назад</button>
        <span className={styles.meta}>{index + 1} из {EDITOR_SECTIONS.length}</span>
        <button type="button" className={styles.primary} disabled={leaving || busy || index === EDITOR_SECTIONS.length - 1} onClick={() => navigate(EDITOR_SECTIONS[index + 1])}>Далее</button>
      </div>}
    </div>
  );
}
