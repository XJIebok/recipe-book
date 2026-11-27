
"use client";

import Image from "next/image";
import { uploadedImageFilename } from "../../lib/recipe-images/paths";
import Link from "next/link";
import { useAuth } from "../../providers/AuthProvider";
import {
  useEffect,
  useId,
  useRef,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import type { RecipeCardDTO } from "../../types/recipes";
import { CUISINE_LABELS } from "../../data/cuisines";
import styles from "./RecipeModal.module.css";

type RecipeModalProps = {
  recipe: RecipeCardDTO;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;

  isFavorite: boolean;
  favoritePending: boolean;
  favoriteError: string | null;
  onToggleFavorite: () => void;
};

export default function RecipeModal({
  recipe,
  onClose,
  returnFocusRef,
  isFavorite,
  favoritePending,
  favoriteError,
  onToggleFavorite,
}: RecipeModalProps) {
  const { user, status } = useAuth();

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    // Запоминаем элемент, открывший модальное окно.
    const returnFocusButton = returnFocusRef.current;

    // Запоминаем исходное состояние прокрутки страницы.
    const previousOverflow = document.body.style.overflow;

    // Пока окно открыто, запрещаем прокрутку фона.
    document.body.style.overflow = "hidden";

    // Перемещаем фокус внутрь модального окна.
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) {
        return;
      }

      // Находим элементы, доступные для перехода Tab.
      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), ' +
          'input:not([disabled]), select:not([disabled]), ' +
          'textarea:not([disabled]), ' +
          '[tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];

      if (!first || !last) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const activeElement = document.activeElement;
      const focusOutside = !dialogRef.current.contains(activeElement);

      // Shift + Tab с первого элемента переводит на последний.
      if (event.shiftKey && (activeElement === first || focusOutside)) {
        event.preventDefault();
        last.focus();
      }

      // Tab с последнего элемента переводит на первый.
      if (!event.shiftKey && (activeElement === last || focusOutside)) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    // При закрытии возвращаем исходное состояние.
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      returnFocusButton?.focus();
    };
  }, [onClose, returnFocusRef]);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className={styles.overlay}
      onClick={(event) => {
        // Закрываем только при нажатии на фон.
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <div className={styles.header}>
          <h2 id={titleId}>{recipe.title}</h2>

          <button
            ref={closeButtonRef}
            className={styles.closeButton}
            type="button"
            aria-label="Закрыть окно"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className={styles.imageWrap}>
          {recipe.image ? (
            <Image
              src={recipe.image}
                    unoptimized={Boolean(uploadedImageFilename(recipe.image))}
              alt={recipe.imageAlt || recipe.title}
              fill
              sizes="(max-width: 480px) calc(100vw - 48px), (max-width: 720px) calc(100vw - 80px), 632px"
              className={styles.image}
            />
          ) : (
            <div className={styles.placeholder}>
              Фото рецепта пока отсутствует
            </div>
          )}
        </div>

        <div className={styles.content}>
            <p id={descriptionId}>{recipe.summary}</p>

            <dl className={styles.info}>
                <dt>Кухня</dt>
                <dd>{recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Кухня не указана"}</dd>

                <dt>Время приготовления</dt>
                <dd>{recipe.cookingTimeMinutes} мин.</dd>

                <dt>Количество порций</dt>
                <dd>{recipe.baseServings}</dd>
            </dl>
   
            <div className={styles.actions}>
                {status === "loading" ? (
                    <span role="status">Проверяем сессию…</span>
                ) : user ? (
                    <button
                    className={styles.favoriteButton}
                    type="button"
                    aria-pressed={isFavorite}
                    disabled={favoritePending}
                    aria-busy={favoritePending}
                    onClick={onToggleFavorite}
                    >
                    {isFavorite
                        ? "★ Удалить из избранного"
                        : "☆ Добавить в избранное"}
                    </button>
                ) : (
                    <Link
                    className={styles.loginLink}
                    href="/auth/login"
                    >
                        Войти, чтобы добавить в избранное
                    </Link>
                )}

                <Link
                    className={styles.recipeLink}
                    href={`/recipes/${recipe.slug}`}
                >
                    Открыть полный рецепт
                </Link>
            </div>

            {favoriteError ? (
              <p className={styles.favoriteError} role="alert">{favoriteError}</p>
            ) : null}
            {favoritePending ? (
              <p className={styles.favoriteNote} role="status">Сохраняем изменения…</p>
            ) : null}

        </div>
      </div>
    </div>,
    document.body,
  );
}
