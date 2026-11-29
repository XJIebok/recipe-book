"use client";

import { useState } from "react";
import { CUISINE_LABELS, type CuisineCode } from "../../../data/cuisines";
import { MAX_NOTES_LENGTH, MAX_SOURCE_LENGTH, type AiDictionaries, type AiPromptRequest, type AiSource, type AiTransfer } from "../../../lib/ai-assistant/types";
import styles from "../Assistant.module.css";

const sources = [
  {id:"description",label:"Описание",icon:"✎"},
  {id:"text",label:"Текст рецепта",icon:"≡"},
  {id:"image",label:"Фото / скриншот",icon:"▧"},
] as const;
const sourceLabels = {description:"Какой рецепт вы хотите получить?",text:"Исходный текст рецепта",image:"Комментарий к изображениям (необязательно)"};
const placeholders = {description:"Например, клубничный торт с заварным кремом…",text:"Вставьте состав и описание приготовления…",image:"Например, рецепт на двух фотографиях, сначала состав…"};

export default function AiPromptForm({dictionaries,onGenerate,onChange}:{dictionaries:AiDictionaries;onGenerate:(request:AiPromptRequest)=>void;onChange:()=>void}) {
  const [source,setSource]=useState<AiSource>("description");
  const [texts,setTexts]=useState<Record<AiSource,string>>({description:"",text:"",image:""});
  const [transfer,setTransfer]=useState<AiTransfer>("preserve");
  const [servings,setServings]=useState("");
  const [cuisine,setCuisine]=useState<CuisineCode|"">("");
  const [notes,setNotes]=useState("");
  return <form className={styles.panel} onSubmit={event=>{event.preventDefault();onGenerate({source,sourceText:texts[source],transfer,servings,cuisine,notes});}} onChange={onChange}>
    <h2>1. Подготовка запроса</h2>
    <fieldset className={styles.fieldset}>
      <legend>Источник рецепта</legend>
      <div className={styles.sources}>{sources.map(item=><label key={item.id} className={styles.sourceOption}>
        <input type="radio" name="source" value={item.id} checked={source===item.id} onChange={()=>setSource(item.id)}/>
        <span className={styles.sourceBody}><span aria-hidden="true" className={styles.sourceIcon}>{item.icon}</span>{item.label}</span>
      </label>)}</div>
    </fieldset>
    {source==="image"&&<div className={styles.hint}>
      <strong>Фото или скриншоты рецепта</strong>
      <p>После копирования промпта прикрепите одно или несколько изображений непосредственно в нейросети с поддержкой изображений. Загружать их сюда не нужно.</p>
      <p>Это источник текста рецепта, а не фотография готового блюда.</p>
    </div>}
    <label className={styles.field}>
      <span>{sourceLabels[source]}</span>
      <textarea value={texts[source]} onChange={e=>setTexts(old=>({...old,[source]:e.target.value}))} required={source!=="image"} maxLength={MAX_SOURCE_LENGTH} rows={source==="text"?7:source==="description"?4:3} placeholder={placeholders[source]}/>
      <small>{texts[source].length.toLocaleString("ru-RU")} / {MAX_SOURCE_LENGTH.toLocaleString("ru-RU")} символов</small>
    </label>
    {source!=="description"&&<fieldset className={styles.fieldset}>
      <legend>Способ переноса</legend>
      <label className={styles.radioLine}><input type="radio" name="transfer" checked={transfer==="preserve"} onChange={()=>setTransfer("preserve")}/>Максимально сохранить исходный рецепт</label>
      <label className={styles.radioLine}><input type="radio" name="transfer" checked={transfer==="adapt"} onChange={()=>setTransfer("adapt")}/>Адаптировать и дополнить рецепт</label>
    </fieldset>}
    <h3>Дополнительные пожелания</h3>
    <div className={styles.fields}>
      <label className={styles.field}><span>Порции</span><input type="number" inputMode="numeric" min="1" max="2147483647" step="1" value={servings} onChange={e=>setServings(e.target.value)} placeholder="Не задано"/></label>
      <label className={styles.field}><span>Кухня</span><select value={cuisine} onChange={e=>setCuisine(e.target.value as CuisineCode|"")}><option value="">Не задана</option>{dictionaries.cuisines.map(code=><option value={code} key={code}>{CUISINE_LABELS[code]}</option>)}</select></label>
    </div>
    <label className={styles.field}><span>Пожелания (необязательно)</span><textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={3} maxLength={MAX_NOTES_LENGTH} placeholder="Без орехов, меньше сахара, не более двух часов…"/></label>
    <p className={styles.note}>Справочник: {dictionaries.ingredients.length} продуктов, {dictionaries.units.length} единиц. Данные будут включены в промпт.</p>
    <button type="submit" className={styles.primary}>Сформировать промпт</button>
  </form>;
}
