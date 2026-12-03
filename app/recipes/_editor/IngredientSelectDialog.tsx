"use client";

import { useId, useRef, type RefObject } from "react";
import type { IngredientOptionDTO } from "../../types/recipes";
import { SingleIngredientPicker } from "../../ui/IngredientPicker/IngredientPicker";
import { useModalBehavior } from "../../ui/useModalBehavior";
import common from "./RecipeEditor.module.css";
import styles from "./IngredientsSection.module.css";

export default function IngredientSelectDialog({ options, value, onSelect, onCancel, returnFocusRef }: {
  options: IngredientOptionDTO[]; value: string; onSelect: (id: string) => void; onCancel: () => void; returnFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useModalBehavior(dialog, returnFocusRef);
  return <dialog ref={dialog} className={styles.pickerDialog} aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); onCancel(); }}>
    <header className={styles.pickerHeader}>
      <h3 id={title}>{value ? "Изменить ингредиент" : "Добавить ингредиент"}</h3>
      <button type="button" className={common.iconButton} data-modal-initial-focus aria-label="Закрыть выбор ингредиента" onClick={onCancel}>×</button>
    </header>
    <div className={styles.pickerBody}>
      <SingleIngredientPicker options={options} value={value} onSelect={onSelect} />
    </div>
  </dialog>;
}
