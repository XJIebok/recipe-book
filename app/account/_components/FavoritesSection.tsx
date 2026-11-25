"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CUISINE_LABELS } from "../../data/cuisines";
import {
  fetchRecipeCards,
  setRecipeFavorite,
  RecipeApiError,
  recipeErrorMessage,
} from "../../lib/recipe-api";
import { useAuth } from "../../providers/AuthProvider";
import type { RecipeCardDTO } from "../../types/recipes";
import styles from "../Account.module.css";

type FavoritesState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; recipes: RecipeCardDTO[] };

// Монтируется только для вошедшего пользователя, с key={user.id}.
export default function FavoritesSection() {
  const { pending: authPending, refresh } = useAuth();
  const [state, setState] = useState<FavoritesState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [pendingIds, setPendingIds] = useState<Set<number>>(() => new Set());
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState("");
  const active = useRef(false);
  const inFlight = useRef(new Set<number>());
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    void fetchRecipeCards(controller.signal, "favorites")
      .then((recipes) => {
        if (!controller.signal.aborted) setState({ status: "success", recipes });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: recipeErrorMessage(cause) });
        if (cause instanceof RecipeApiError && cause.status === 401) void refresh();
      });
    return () => {
      active.current = false;
      controller.abort();
    };
  }, [attempt, refresh]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  async function removeFavorite(recipe: RecipeCardDTO, trigger: HTMLButtonElement) {
    const id = recipe.id;
    if (authPending || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setPendingIds((current) => new Set(current).add(id));
    setErrors((current) => ({ ...current, [id]: "" }));
    setNotice("");
    try {
      const isFavorite = await setRecipeFavorite(id, false);
      if (!active.current) return;
      if (isFavorite) throw new Error("Сервер не подтвердил удаление из избранного.");
      // Не оставляем фокус на кнопке, которая сейчас исчезнет.
      if (document.activeElement === trigger) headingRef.current?.focus();
      setState((current) => current.status === "success" ? {
        ...current,
        recipes: current.recipes.filter((item) => item.id !== id),
      } : current);
      setNotice(`«${recipe.title}» удалён из избранного.`);
    } catch (cause) {
      if (!active.current) return;
      setErrors((current) => ({ ...current, [id]: recipeErrorMessage(cause) }));
      if (cause instanceof RecipeApiError && cause.status === 401) await refresh();
    } finally {
      inFlight.current.delete(id);
      if (active.current) setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <section className={styles.favorites} aria-labelledby="favorites-heading">
      <h2 id="favorites-heading" ref={headingRef} tabIndex={-1}>Избранные рецепты</h2>
      <p>Ваши сохранённые блюда.</p>
      <p role="status" className={styles.notice}>{notice}</p>
      {state.status === "loading" ? (
        <p role="status">Избранное загружается…</p>
      ) : state.status === "error" ? (
        <div>
          <p role="alert">{state.message}</p>
          <button type="button" className="secondary-button" onClick={retry} disabled={authPending}>
            Повторить попытку
          </button>
        </div>
      ) : state.recipes.length === 0 ? (
        <div>
          <p>В избранном пока нет рецептов.</p>
          <Link href="/gallery" className="main-link">Перейти в галерею</Link>
        </div>
      ) : (
        <div className={styles.grid}>
          {state.recipes.map((recipe) => (
            <article className={`card ${styles.card}`} key={recipe.id}>
              <h3>{recipe.title}</h3>
              <p>{recipe.summary}</p>
              <p className={styles.meta}>
                {recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Кухня не указана"} · {recipe.cookingTimeMinutes} мин.
              </p>
              <div className={styles.actions}>
                <Link href={`/recipes/${recipe.slug}`}>Открыть рецепт</Link>
                <button
                  type="button"
                  className="secondary-button"
                  aria-disabled={authPending || pendingIds.has(recipe.id)}
                  onClick={(event) => { void removeFavorite(recipe, event.currentTarget); }}
                >
                  {pendingIds.has(recipe.id) ? "Удаляем…" : "★ Удалить из избранного"}
                </button>
              </div>
              {errors[recipe.id] ? <p role="alert" className={styles.error}>{errors[recipe.id]}</p> : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
