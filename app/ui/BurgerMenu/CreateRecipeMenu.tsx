"use client";

import Link from "next/link";
import { useEffect,useId,useRef,useState } from "react";
import styles from "./BurgerMenu.module.css";

export default function CreateRecipeMenu({guest,disabled}:{guest:boolean;disabled:boolean}) {
  const [open,setOpen]=useState(false);
  const wrapper=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const id=useId();
  useEffect(()=>{
    if(!open)return;
    function outside(event:PointerEvent|FocusEvent){if(event.target instanceof Node&&!wrapper.current?.contains(event.target))setOpen(false);}
    function escape(event:KeyboardEvent){if(event.key==="Escape"){event.preventDefault();setOpen(false);trigger.current?.focus();}}
    document.addEventListener("pointerdown",outside);document.addEventListener("focusin",outside);document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("focusin",outside);document.removeEventListener("keydown",escape);};
  },[open]);
  const icon=<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20H4V4h12M14 6l4 4M10 14l-1 5 5-1 8-8-4-4Z"/></svg>;
  if(guest)return <Link className={styles.createLink} href="/auth/login" aria-label="Создать рецепт" title="Создать рецепт">{icon}<span>Создать</span></Link>;
  return <div className={styles.createWrap} ref={wrapper}>
    <button ref={trigger} type="button" className={styles.createLink} aria-label="Создать рецепт" title="Создать рецепт" aria-expanded={open&&!disabled} aria-controls={open&&!disabled?id:undefined} disabled={disabled} onClick={()=>setOpen(v=>!v)}>{icon}<span>Создать</span><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg></button>
    {open&&!disabled&&<nav id={id} className={styles.createPanel} aria-label="Способ создания рецепта">
      <Link href="/recipes/new" onClick={()=>setOpen(false)}><strong>Создать вручную</strong><small>Заполнить рецепт самостоятельно</small></Link>
      <Link href="/recipes/assistant" onClick={()=>setOpen(false)}><strong>Помощник ИИ</strong><small>Подготовить промпт для нейросети</small></Link>
      <Link href="/recipes/assistant?mode=import" onClick={()=>setOpen(false)}><strong>Импорт JSON</strong><small>Открыть готовый ответ или файл</small></Link>
    </nav>}
  </div>;
}
