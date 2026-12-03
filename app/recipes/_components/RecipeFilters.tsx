"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CUISINE_LABELS } from "../../data/cuisines";
import type { CuisineCode } from "../../data/cuisines";
import { catalogHref, MAX_FILTER_INGREDIENTS, MAX_SEARCH_LENGTH } from "../../lib/recipe-search-params";
import type { IngredientOptionDTO, RecipeFilters as Filters } from "../../types/recipes";
import IngredientPicker from "../../ui/IngredientPicker/IngredientPicker";
import styles from "../Recipes.module.css";

type Props = {
  applied: Filters;
  ingredients: IngredientOptionDTO[];
  cuisines: CuisineCode[];
  dictionaryError: boolean;
  invalidQuery: boolean;
  children: ReactNode;
};

const DESKTOP_QUERY = "(min-width: 900px)";

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getDesktopSnapshot() { return window.matchMedia(DESKTOP_QUERY).matches; }
function getServerSnapshot() { return false; }

export default function RecipeFilters({ applied, ingredients, cuisines, dictionaryError, invalidQuery, children }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const desktop = useSyncExternalStore(subscribeDesktop, getDesktopSnapshot, getServerSnapshot);
  const appliedHref = catalogHref(applied);
  const [draftState, setDraftState] = useState({ source: appliedHref, filters: applied });
  const draft = draftState.source === appliedHref ? draftState.filters : applied;
  // Не восстанавливаем старый черновик при возврате к прежнему URL.
  if (draftState.source !== appliedHref) setDraftState({ source: appliedHref, filters: applied });

  function setDraft(next: Filters | ((old: Filters) => Filters)) {
    setDraftState((old) => ({
      source: appliedHref,
      filters: typeof next === "function" ? next(old.source === appliedHref ? old.filters : applied) : next,
    }));
  }
  const [pickerVersion, setPickerVersion] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const backdropDown = useRef(false);
  const dialogId = useId();
  const titleId = useId();
  const nameId = useId();
  const cuisineId = useId();
  const names = new Map(ingredients.map(({ id, name }) => [id, name]));
  const count = Number(Boolean(applied.q)) + Number(Boolean(applied.cuisine)) + (applied.ingredientIds?.length ?? 0);

  // Один диалог: обычная колонка на ПК, модальный top layer на узком экране.
  // При смене ширины cleanup закрывает прежний режим и восстанавливает прокрутку.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    if (desktop) {
      dialog.show();
    } else {
      dialog.showModal();
      document.body.style.overflow = "hidden";
    }
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (!desktop) document.body.style.overflow = previousOverflow;
    };
  }, [open, desktop]);

  function togglePanel() {
    if (open) { closePanel(); return; }
    if (pending) return;
    setDraft(applied);
    backdropDown.current = false;
    setPickerVersion((value) => value + 1);
    setOpen(true);
  }

  function closePanel() {
    dialogRef.current?.close();
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function navigate(filters: Filters) {
    const href = catalogHref(filters);
    startTransition(() => {
      if (!invalidQuery && href === catalogHref(applied)) router.refresh();
      else router.push(href, { scroll: false });
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!desktop) closePanel();
    navigate(draft);
  }

  function clearDraft() {
    setDraft({});
    setPickerVersion((value) => value + 1);
  }

  return (
    <div className={`${styles.catalogLayout} ${open ? styles.withFilters : ""}`}>
      <div className={styles.filterArea}>
        <div className={styles.toolbar}>
          <button ref={triggerRef} type="button" className={styles.primaryButton} aria-haspopup="dialog"
            aria-controls={dialogId} aria-expanded={open} aria-disabled={pending && !open} onClick={togglePanel}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 5h18M6 12h12M10 19h4" strokeLinecap="round" /></svg>
            Фильтры{count ? ` (${count})` : ""}
          </button>
          {(count > 0 || invalidQuery) ? <button type="button" className="secondary-button" aria-disabled={pending}
            onClick={(event) => {
              if (pending) return;
              if (document.activeElement === event.currentTarget) triggerRef.current?.focus();
              setDraft({});
              setPickerVersion((value) => value + 1);
              navigate({});
            }}>Сбросить фильтры</button> : null}
          {pending ? <span role="status">Выполняется поиск…</span> : null}
        </div>
        {count > 0 ? <div className={styles.applied} aria-label="Применённые фильтры">
          {applied.q ? <span>Название: {applied.q}</span> : null}
          {applied.cuisine ? <span>{CUISINE_LABELS[applied.cuisine]}</span> : null}
          {applied.ingredientIds?.map((id) => <span key={id}>{names.get(id) ?? id}</span>)}
        </div> : null}
      </div>
      <dialog ref={dialogRef} id={dialogId} aria-labelledby={titleId} className={styles.dialog}
        onCancel={(event) => { event.preventDefault(); closePanel(); }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            closePanel();
          }
        }}
        onPointerDown={(event) => { backdropDown.current = event.target === event.currentTarget; }}
        onClick={(event) => { if (!desktop && backdropDown.current && event.target === event.currentTarget) closePanel(); backdropDown.current = false; }}>
        <form className={styles.form} onSubmit={submit}>
          <div className={styles.dialogHeader}>
            <h2 id={titleId}>Поиск и фильтры</h2>
            <button ref={closeRef} type="button" className={styles.closeButton} aria-label="Закрыть фильтры" onClick={closePanel}>×</button>
          </div>
          <div className={styles.dialogBody}>
            <div className={styles.field}>
              <label htmlFor={nameId}>Название блюда</label>
              <input id={nameId} type="search" maxLength={MAX_SEARCH_LENGTH} value={draft.q ?? ""} placeholder="Например, суп"
                onChange={(event) => setDraft((old) => ({ ...old, q: event.target.value }))} />
            </div>
            <div className={styles.field}>
              <label htmlFor={cuisineId}>Кухня</label>
              <select id={cuisineId} value={draft.cuisine ?? ""}
                onChange={(event) => setDraft((old) => ({ ...old, cuisine: cuisines.find((code) => code === event.target.value) }))}>
                <option value="">Все кухни</option>
                {cuisines.map((code) => <option key={code} value={code}>{CUISINE_LABELS[code]}</option>)}
              </select>
            </div>
            {dictionaryError ? <div>
              <p role="alert">Не удалось загрузить справочник ингредиентов. Поиск по названию и кухне доступен.</p>
              <button type="button" className="secondary-button" onClick={() => startTransition(() => router.refresh())} disabled={pending}>Повторить загрузку</button>
              {!!draft.ingredientIds?.length && <button type="button" className="secondary-button" onClick={() => setDraft((old) => ({ ...old, ingredientIds: [] }))}>Убрать выбранные ингредиенты</button>}
            </div> : <IngredientPicker key={`${appliedHref}:${pickerVersion}`} options={ingredients} value={draft.ingredientIds ?? []}
              onChange={(ingredientIds) => setDraft((old) => ({ ...old, ingredientIds }))} maxSelected={MAX_FILTER_INGREDIENTS} />}
          </div>
          <div className={styles.dialogFooter}>
            <button type="submit" className={styles.primaryButton} aria-disabled={pending}>Найти рецепты</button>
            <button type="button" className="secondary-button" onClick={clearDraft}>Очистить поля</button>
          </div>
        </form>
      </dialog>
      <div className={styles.resultsArea}>{children}</div>
    </div>
  );
}
