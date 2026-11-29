"use client";
import { useMemo,useRef,useState } from "react";
import Link from "next/link";
import type { DraftRecord } from "../../types/recipe-draft";
import type { IngredientOptionDTO } from "../../types/recipes";
import type { PublicationIssue } from "../../lib/recipe-editor/publication-validation";
import type { PublicationProgress } from "../../lib/recipe-editor/publication";
import { draftToRecipeView } from "../../lib/recipe-view/converters";
import { CUISINE_LABELS } from "../../data/cuisines";
import { PhotoPreview } from "./PhotoField";
import { recipePhotoAlt } from "../../lib/recipe-editor/photo-alt";
import RecipePreviewDialog from "./RecipePreviewDialog";
import common from "./RecipeEditor.module.css";
import styles from "./PublicationSection.module.css";

type Props = {record:DraftRecord; ingredients:IngredientOptionDTO[]; issues:PublicationIssue[]; onIssue:(issue:PublicationIssue)=>void; onPublish:()=>void; progress:PublicationProgress|null; message:string; blocked:string|null; onAcknowledge:()=>void; photoIssue:PublicationIssue|null};
export default function PublicationSection({record,ingredients,issues,onIssue,onPublish,progress,message,blocked,onAcknowledge,photoIssue}:Props) {
  const draft = record.draft;
  const [preview,setPreview] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const recipe = useMemo(()=>preview?draftToRecipeView(draft,ingredients):null,[preview,draft,ingredients]);
  const errors = issues.filter(i=>i.level==="error");
  const editing = Boolean(record.targetSlug);
  const text = progress?.phase === "checking" ? "Проверяем фотографии…" : progress?.phase === "saving" ? "Сохраняем черновик…" : progress?.phase === "photos" ? `Загрузка фотографий: ${progress.done ?? 0} из ${progress.total ?? 0}` : "Сохраняем рецепт на сервере…";
  return <div className={styles.publication} id="editor-publication" tabIndex={-1}>
    <p>Проверьте заполнение рецепта. {editing?"После сохранения опубликованный рецепт обновится.":"После публикации рецепт будет доступен другим пользователям."}</p>
    <div className={styles.summary}>
      {(draft.image || draft.imageFile) && <div className={styles.summaryPhoto}><PhotoPreview media={draft} fallbackAlt={recipePhotoAlt(draft.title)}/></div>}
      <div><h3>{draft.title.trim()||"Рецепт без названия"}</h3><p className={common.meta}>{draft.cuisine?CUISINE_LABELS[draft.cuisine]:"Кухня не указана"} · {draft.baseServings||"—"} порц. · {draft.cookingTimeMinutes||"—"} мин.</p><p className={common.meta}>Ингредиентов: {draft.ingredients.length} · Шагов: {draft.steps.length}</p></div>
    </div>
    <div className={styles.report}>
      <h3>Проверка заполнения</h3>
      <p role="status" className={errors.length||photoIssue?styles.error:styles.ready}>{errors.length||photoIssue?`Исправьте ошибки (${errors.length + (photoIssue?1:0)}).`:blocked?blocked.startsWith("saved:")?"Рецепт сохранён на сервере.":"Проверьте предыдущую попытку публикации.":"Рецепт готов к публикации"}</p>
      {(["error","warning","info"] as const).map(level=> {
        const group = issues.filter(i=>i.level===level);
        return group.length>0 && <div key={level}><h4>{level==="error"?"Ошибки":level==="warning"?"Предупреждения":"Рекомендации"} ({group.length})</h4><ul className={styles.issues}>{group.map((issue,i)=><li key={`${issue.target}-${i}`}><button type="button" className={styles.issue} data-level={level} onClick={()=>onIssue(issue)}><span><strong>{issue.title}</strong><span>{issue.message}</span></span><span aria-hidden="true">›</span></button></li>)}</ul></div>;
      })}
      {!errors.length && !photoIssue && <p className={common.meta}>Перед отправкой дополнительно проверим доступность локальных фотографий. Предупреждения и рекомендации не блокируют публикацию.</p>}
      {photoIssue && <button type="button" className={styles.issue} data-level="error" onClick={()=>onIssue(photoIssue)}>{photoIssue.message} ›</button>}
    </div>
    <div className={styles.previewActions}><h3>Предварительный просмотр</h3><p className={common.meta}>Необязательно. Изменения количества в просмотре не меняют черновик.</p><button ref={trigger} type="button" className="secondary-button" aria-haspopup="dialog" onClick={()=>setPreview(true)}>Открыть предпросмотр</button></div>
    {recipe && <RecipePreviewDialog recipe={recipe} onClose={()=>setPreview(false)} returnFocusRef={trigger}/>}
    <div className={styles.submit}>
      <h3>{editing?"Сохранение изменений":"Публичный рецепт"}</h3><p className={common.meta}>Рецепт можно будет изменить или удалить. Фотографии будут загружены на сервер.</p>
      {message && <p role="alert" className={styles.error}>{message}</p>}
      {blocked && <div className={styles.blocked}>{blocked.startsWith("saved:")?<Link className="main-link" href={`/recipes/${encodeURIComponent(blocked.slice(6))}`}>Открыть сохранённый рецепт</Link>:<><p>Результат предыдущей отправки неизвестен. Не повторяйте её, пока не проверите опубликованные рецепты.</p><Link className="main-link" href={record.targetSlug ? `/recipes/${encodeURIComponent(record.targetSlug)}` : "/account?tab=mine"} target="_blank" rel="noopener noreferrer">Проверить опубликованные рецепты (новая вкладка)</Link><button type="button" className="secondary-button" onClick={onAcknowledge}>Я проверил, разрешить повторную попытку</button></>}</div>}
      {progress && <div role="status" aria-live="polite"><p>{text}</p>{progress.phase==="photos" && Boolean(progress.total) && <progress max={progress.total} value={progress.done}/>}<p className={common.meta}>Не закрывайте страницу до завершения.</p></div>}
      <button className={common.primary} type="button" disabled={Boolean(errors.length||photoIssue||progress||blocked)} onClick={onPublish}>{editing?"Сохранить изменения":"Опубликовать рецепт"}</button>
    </div>
  </div>;
}
