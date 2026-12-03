"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import styles from "../Account.module.css";
export default function RecipeActions({slug,title,disabled,onDelete}: {slug:string;title:string;disabled:boolean;onDelete:()=>void}) {
  const [open,setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(()=>{
    if (!open) return;
    function outside(event: PointerEvent) { if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false); }
    function focusOutside(event: FocusEvent) { if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false); }
    document.addEventListener("pointerdown",outside);document.addEventListener("focusin",focusOutside);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("focusin",focusOutside);};
  },[open]);
  return <div ref={wrapper} className={styles.menuWrap} onKeyDown={e=>{if(e.key==="Escape" && open){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
    <button ref={trigger} type="button" className={styles.more} aria-label={`Действия: ${title}`} aria-expanded={open} aria-controls={open?id:undefined} disabled={disabled} onClick={()=>setOpen(v=>!v)}><span aria-hidden="true">⋮</span></button>
    {open && <div id={id} className={styles.recipeMenu}>
      <Link href={`/recipes/${encodeURIComponent(slug)}/edit`}>Редактировать</Link>
      <button type="button" className={styles.deleteAction} onClick={()=>{setOpen(false);trigger.current?.focus();onDelete();}}>Удалить рецепт</button>
    </div>}
  </div>;
}
