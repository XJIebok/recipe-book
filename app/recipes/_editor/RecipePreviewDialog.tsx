"use client";
import { createPortal } from "react-dom";
import { useId, useRef, useState, type RefObject } from "react";
import type { RecipeViewData } from "../../types/recipe-view";
import RecipeView from "../../ui/RecipeView/RecipeView";
import { useModalBehavior } from "../../ui/useModalBehavior";
import styles from "./PublicationSection.module.css";
import common from "./RecipeEditor.module.css";
export default function RecipePreviewDialog({recipe,onClose,returnFocusRef}: {recipe:RecipeViewData;onClose:()=>void;returnFocusRef:RefObject<HTMLButtonElement | null>}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [mobile,setMobile] = useState(false);
  useModalBehavior(dialog,returnFocusRef);
  return createPortal(<dialog ref={dialog} className={styles.previewDialog} aria-labelledby={title} onCancel={e=>{e.preventDefault();onClose();}}>
    <div className={styles.previewShell}>
      <header className={styles.previewHeader}>
        <h2 id={title}>Предварительный просмотр</h2>
        <div className={styles.devices} aria-label="Ширина предпросмотра">
          <button type="button" aria-pressed={!mobile} onClick={()=>setMobile(false)}>Компьютер</button>
          <button type="button" aria-pressed={mobile} onClick={()=>setMobile(true)}>Телефон</button>
        </div>
        <button type="button" className={common.iconButton} data-modal-initial-focus aria-label="Закрыть предпросмотр" onClick={onClose}>×</button>
      </header>
      <div className={styles.previewScroll}>
        <div className={`${styles.previewPage} ${mobile?styles.mobilePage:""}`}>
          <RecipeView recipe={recipe} preview />
        </div>
      </div>
    </div>
  </dialog>, document.body);
}
