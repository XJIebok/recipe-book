"use client";

import { useRef, useState } from "react";
import type { AiPromptResult } from "../../../lib/ai-assistant/types";
import styles from "../Assistant.module.css";

const providers = [
  {name:"ChatGPT",href:"https://chatgpt.com/"},
  {name:"Gemini",href:"https://gemini.google.com/"},
  {name:"Claude",href:"https://claude.ai/"},
];

export default function AiPromptPreview({result}:{result:AiPromptResult}) {
  const [notice,setNotice]=useState("");
  const preview=useRef<HTMLTextAreaElement>(null);
  async function copy(){
    try {await navigator.clipboard.writeText(result.text);setNotice("Промпт скопирован.");}
    catch {preview.current?.focus();preview.current?.select();setNotice("Автоматическое копирование недоступно. Скопируйте выделенный текст вручную или скачайте TXT.");}
  }
  function download(){
    const url=URL.createObjectURL(new Blob([result.text],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="recipe-ai-prompt.txt";
    document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className={styles.panel} aria-labelledby="prompt-heading">
    <h2 id="prompt-heading">2. Готовый промпт</h2>
    <p className={styles.note}>{result.text.length.toLocaleString("ru-RU")} символов · {result.ingredientCount} ингредиентов · {result.unitCount} единиц. Число токенов зависит от выбранной нейросети.</p>
    <label className={styles.field}><span>Текст промпта</span><textarea ref={preview} className={styles.prompt} readOnly value={result.text} rows={10} spellCheck={false}/></label>
    <div className={styles.actions}><button className={styles.primary} type="button" onClick={()=>void copy()}>Скопировать промпт</button><button className="secondary-button" type="button" onClick={download}>Скачать TXT</button></div>
    <p role="status" className={styles.notice}>{notice}</p>
    <h3>Открыть нейросеть</h3>
    <div className={styles.actions}>{providers.map(p=><a key={p.name} className={styles.provider} href={p.href} target="_blank" rel="noopener noreferrer">{p.name} ↗</a>)}</div>
    <p>Вставьте промпт в новый диалог.{result.source==="image"&&" Обязательно приложите фотографии или скриншоты рецепта; используйте модель с поддержкой изображений."} Проверьте ответ и импортируйте JSON.</p>
    <a href="#import" className="main-link">Перейти к импорту ответа</a>
    <p className={styles.note}>Нейросеть может ошибаться. Проверьте продукты, количества и инструкции перед использованием рецепта. Перед отправкой удалите из источника личные данные, которые не нужны для рецепта.</p>
  </section>;
}
