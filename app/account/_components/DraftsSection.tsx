"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { listDrafts,deleteDraft,draftStorageMessage } from "../../lib/recipe-editor/draft-storage";
import type { DraftRecord } from "../../types/recipe-draft";
import { PhotoPreview } from "../../recipes/_editor/PhotoField";
import styles from "../Account.module.css";
export default function DraftsSection({ownerId}:{ownerId:string}) {
  const [records,setRecords]=useState<DraftRecord[]|null>(null);
  const [error,setError]=useState("");const [attempt,setAttempt]=useState(0);const [busy,setBusy]=useState(false);
  const lock=useRef(false);const heading=useRef<HTMLHeadingElement>(null);const active=useRef(false);
  useEffect(()=>{let current=true;active.current=true;void listDrafts(ownerId).then(items=>{if(current)setRecords(items);}).catch(cause=>{if(current)setError(draftStorageMessage(cause));});return()=>{current=false;active.current=false;};},[ownerId,attempt]);
  function reload(){setRecords(null);setError("");setAttempt(n=>n+1);}
  async function remove(record:DraftRecord){
    if(lock.current||!window.confirm(`Удалить локальный черновик «${record.draft.title.trim()||"Без названия"}»? Опубликованный рецепт не изменится.`))return;
    lock.current=true;setBusy(true);setError("");
    try{await deleteDraft(record);if(active.current){heading.current?.focus();reload();}}
    catch(cause){if(active.current)setError(draftStorageMessage(cause));}
    finally{lock.current=false;if(active.current)setBusy(false);}
  }
  return <section className={styles.tabContent} aria-labelledby="drafts-heading">
    <h2 id="drafts-heading" ref={heading} tabIndex={-1}>Черновики</h2>
    <p className={styles.note}>Хранятся только в этом браузере. Изменения не видны другим пользователям до публикации.</p>
    <div className={styles.actions}><Link className="main-link" href="/recipes/new">+ Новый рецепт</Link><button type="button" className="secondary-button" disabled={busy} onClick={reload}>Обновить</button></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {records===null ? (!error&&<p role="status">Загружаем черновики…</p>) : records.length===0 ? <p>Черновиков пока нет.</p> : <div className={styles.grid}>{records.map(record=>{
      const href=`${record.targetSlug?`/recipes/${encodeURIComponent(record.targetSlug)}/edit`:"/recipes/new"}?draft=${encodeURIComponent(record.id)}`;
      return <article className={styles.draftCard} key={record.id}>
        {(record.draft.image||record.draft.imageFile)&&<div className={styles.draftPhoto}><PhotoPreview media={record.draft} fallbackAlt={record.draft.title||"Фото черновика"}/></div>}
        <div className={styles.draftContent}><span className={styles.note}>{record.targetSlug?"Изменения опубликованного рецепта":"Новый рецепт"}</span><h3>{record.draft.title.trim()||"Рецепт без названия"}</h3><p className={styles.note}>{new Date(record.updatedAt).toLocaleString("ru-RU")} · {record.draft.ingredients.length} инг. · {record.draft.steps.length} шагов</p>
        <div className={styles.actions}><Link className="main-link" href={href}>Продолжить</Link><button type="button" className="secondary-button" disabled={busy} onClick={()=>void remove(record)}>Удалить черновик</button></div></div>
      </article>;
    })}</div>}
  </section>;
}
