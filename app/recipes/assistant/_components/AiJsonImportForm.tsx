"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useRef,useState} from "react";
import {inspectAiImport,importedDraftRecord,type AiImportResult} from "../../../lib/ai-assistant/import";
import {MAX_AI_RESPONSE_BYTES,readAiResponseFile,responseSizeIssue} from "../../../lib/ai-assistant/response-reader";
import {createDraft,draftStorageMessage,preferredMode} from "../../../lib/recipe-editor/draft-storage";
import {parseDraftRecord} from "../../../lib/recipe-editor/draft-schema";
import type {AiDictionaries} from "../../../lib/ai-assistant/types";
import styles from "../Assistant.module.css";

export default function AiJsonImportForm({ownerId,dictionaries,standalone=false}:{ownerId:string;dictionaries:AiDictionaries;standalone?:boolean}){
  const router=useRouter();
  const [text,setText]=useState("");
  const [result,setResult]=useState<AiImportResult|null>(null);
  const [busy,setBusy]=useState<"file"|"save"|null>(null);
  const [error,setError]=useState("");
  const [savedHref,setSavedHref]=useState("");
  const lock=useRef(false);
  const active=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  function change(value:string){setText(value);setResult(null);setError("");setSavedHref("");}
  async function load(file:File){
    if(lock.current)return;
    lock.current=true;setBusy("file");setError("");setResult(null);setSavedHref("");
    try{const value=await readAiResponseFile(file);if(active.current)change(value);}
    catch(cause){if(active.current)setError(cause instanceof Error?cause.message:"Не удалось прочитать файл.");}
    finally{lock.current=false;if(active.current)setBusy(null);}
  }
  function check(){
    if(lock.current)return;
    setError("");setSavedHref("");
    try{setResult(inspectAiImport(text,dictionaries));}
    catch{setResult(null);setError("Не удалось проверить ответ. Проверьте JSON или попробуйте сформировать его заново.");}
  }
  async function save(){
    if(lock.current||result?.kind!=="ready"||savedHref)return;
    lock.current=true;setBusy("save");setError("");
    let href:string;
    try{
      const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
      const record=importedDraftRecord(result.draft,ownerId,id,Date.now(),preferredMode(ownerId));
      // Проверяем и локальную схему, прежде чем записывать, чтобы редактор мог прочитать запись.
      await createDraft(parseDraftRecord(record));
      href=`/recipes/new?draft=${encodeURIComponent(id)}`;
    }catch(cause){if(active.current)setError(draftStorageMessage(cause));return;}
    finally{lock.current=false;if(active.current)setBusy(null);}
    if(active.current){setSavedHref(href);router.push(href);}
  }
  const sizeIssue=responseSizeIssue(text);
  return <section id="import" className={`${styles.panel} ${styles.importPanel}`} aria-labelledby="import-heading">
    <h2 id="import-heading">{standalone?"Импорт ответа нейросети":"3. Импорт ответа нейросети"}</h2>
    <p>Вставьте JSON или выберите файл. Можно импортировать готовый ответ без генерации промпта. Рецепт будет сохранён только как локальный черновик.</p>
    <label className={styles.field}><span>Файл JSON или TXT (UTF-8, до 256 КиБ)</span><input type="file" accept=".json,.txt,application/json,text/plain" disabled={busy!==null} onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void load(file);}}/></label>
    <label className={styles.field}><span>Ответ нейросети</span><textarea className={styles.prompt} value={text} disabled={busy!==null} onChange={event=>change(event.target.value)} rows={10} spellCheck={false} placeholder={'{"formatVersion": 2, ...}'}/><small>{text.length.toLocaleString("ru-RU")} символов · до {MAX_AI_RESPONSE_BYTES/1024} КиБ</small></label>
    {sizeIssue&&<p role="alert" className={styles.error}>{sizeIssue}</p>}
    <div className={styles.actions}>
      <button type="button" className={styles.primary} disabled={busy!==null||!text.trim()||!!sizeIssue||!!savedHref} onClick={check}>Проверить JSON</button>
      <button type="button" className="secondary-button" disabled={busy!==null||!text} onClick={()=>change("")}>Очистить</button>
    </div>
    {busy==="file"&&<p role="status">Читаем файл…</p>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {result?.kind==="invalid"&&<div className={styles.resultBox} role="alert"><h3 className={styles.error}>Не удалось импортировать рецепт</h3><p>Исправьте ответ и повторите проверку. Индексы массивов в путях начинаются с 0.</p><ul className={styles.issueList}>{result.issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul></div>}
    {result?.kind==="clarification"&&<div className={styles.resultBox} role="status"><h3>Нейросети нужны уточнения</h3><p>Это служебный ответ, а не рецепт. Продолжите диалог во внешней нейросети и принесите новый JSON.</p>
      {!!result.data.missingIngredients.length&&<><h4>Недостающие ингредиенты</h4><ul className={styles.issueList}>{result.data.missingIngredients.map((item,index)=><li key={index}><strong>{item.name}</strong>: {item.reason}</li>)}</ul></>}
      {!!result.data.questions.length&&<><h4>Вопросы</h4><ul className={styles.issueList}>{result.data.questions.map((question,index)=><li key={index}>{question}</li>)}</ul></>}
    </div>}
    {result?.kind==="ready"&&<div className={styles.resultBox}>
      <h3 className={styles.success} role="status">{savedHref?"Черновик сохранён":"JSON прошёл проверку"}</h3>
      <strong>{result.draft.title}</strong><p>{result.draft.summary}</p>
      <p className={styles.note}>{result.draft.baseServings} порц. · {result.draft.cookingTimeMinutes} мин. · {result.draft.ingredients.length} позиций состава · {result.draft.steps.length} шагов · {result.draft.steps.reduce((n,s)=>n+(s.outputs?.length??0),0)} заготовок</p>
      {!!result.warnings.length&&<><h4>Обратите внимание (не блокирует импорт)</h4><ul className={styles.issueList}>{result.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></>}
      <p>Проверьте исходные количества, технологию и время приготовления в редакторе перед публикацией.</p>
      {savedHref?<Link href={savedHref} className="main-link">Открыть сохранённый черновик</Link>:<button type="button" className={styles.primary} disabled={busy!==null} onClick={()=>void save()}>{busy==="save"?"Сохраняем черновик…":"Создать черновик и открыть редактор"}</button>}
    </div>}
  </section>;
}
