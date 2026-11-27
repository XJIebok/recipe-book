"use client";

import Image from "next/image";
import { uploadedImageFilename } from "../../lib/recipe-images/paths";
import { useCallback, useEffect, useRef, useState } from "react";
import { CUISINE_LABELS } from "../../data/cuisines";
import { foodPlaces, recipePlaces } from "../../data/foodPlaces";
import { fetchRecipeCards, setRecipeFavorite, RecipeApiError, recipeErrorMessage } from "../../lib/recipe-api";
import { useAuth } from "../../providers/AuthProvider";
import type { RecipeCardDTO } from "../../types/recipes";
import FoodMap from "./FoodMap";
import RecipeModal from "./RecipeModal";
import styles from "../Gallery.module.css";

type GalleryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; recipes: RecipeCardDTO[] };

export default function RecipesGallery() {
  const { user, status } = useAuth();
  if (status === "loading") {
    return <p role="status" className={styles.feedback}>Проверяем сессию…</p>;
  }
  // При смене аккаунта прежние данные и запросы не используются.
  return <GalleryContent key={user?.id ?? "guest"} />;
}

function GalleryContent() {
  const { user, refresh, pending: authPending } = useAuth();
  const [state, setState] = useState<GalleryState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<number>>(() => new Set());
  const [favoriteErrors, setFavoriteErrors] = useState<Record<number, string>>({});
  const inFlight = useRef(new Set<number>());
  const active = useRef(false);
  const selectedButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    // Начальное loading задано при создании состояния; retry задаёт его в обработчике.
    void fetchRecipeCards(controller.signal).then((recipes) => {
      if (!controller.signal.aborted) setState({ status: "success", recipes });
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setState({ status: "error", message: recipeErrorMessage(cause) });
    });
    return () => {
      active.current = false;
      controller.abort();
    };
  }, [attempt]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  const closeModal = useCallback(() => setSelectedId(null), []);
  const openRecipeFromMap = useCallback((recipe: RecipeCardDTO, trigger: HTMLButtonElement) => {
    selectedButtonRef.current = trigger;
    setSelectedId(recipe.id);
  }, []);

  async function toggleFavorite(recipe: RecipeCardDTO) {
    if (!user || authPending || inFlight.current.has(recipe.id)) return;
    const id = recipe.id;
    inFlight.current.add(id);
    setPendingIds((current) => new Set(current).add(id));
    setFavoriteErrors((current) => ({ ...current, [id]: "" }));
    try {
      const isFavorite = await setRecipeFavorite(id, !recipe.isFavorite);
      if (!active.current) return;
      setState((current) => current.status === "success" ? {
        ...current,
        recipes: current.recipes.map((item) => item.id === id ? { ...item, isFavorite } : item),
      } : current);
    } catch (cause) {
      if (!active.current) return;
      setFavoriteErrors((current) => ({ ...current, [id]: recipeErrorMessage(cause) }));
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

  const recipes = state.status === "success" ? state.recipes : [];
  const selectedRecipe = recipes.find((recipe) => recipe.id === selectedId);

  return (
    <>
      {state.status === "loading" ? (
        <p className={styles.feedback} role="status">Рецепты загружаются…</p>
      ) : state.status === "error" ? (
        <div className={styles.feedback}>
          <p role="alert">{state.message}</p>
          <button type="button" className={styles.retryButton} onClick={retry}>Повторить попытку</button>
        </div>
      ) : recipes.length === 0 ? (
        <p className={styles.feedback} role="status">Рецептов пока нет.</p>
      ) : (
        <div className={styles.grid}>
          {recipes.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              className={styles.card}
              aria-haspopup="dialog"
              onClick={(event) => {
                selectedButtonRef.current = event.currentTarget;
                setSelectedId(recipe.id);
              }}
            >
              <span className={styles.imageWrap}>
                {recipe.image ? (
                  <Image
                    src={recipe.image}
                    unoptimized={Boolean(uploadedImageFilename(recipe.image))}
                    alt={recipe.imageAlt || recipe.title}
                    fill
                    sizes="(max-width: 530px) calc(100vw - 24px), (max-width: 790px) calc(50vw - 24px), 300px"
                    loading={recipe.slug === "pancakes" ? "eager" : "lazy"}
                    className={styles.image}
                  />
                ) : (
                  <span className={styles.placeholder}>Фото пока отсутствует</span>
                )}
              </span>
              <span className={styles.cardContent}>
                <span className={styles.cardTitle}>{recipe.title}</span>
                <span className={styles.description}>{recipe.summary}</span>
                <span className={styles.meta}>
                  {recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Кухня не указана"} · {recipe.cookingTimeMinutes} мин.
                </span>
                {user && recipe.isFavorite ? (
                  <span className={styles.favoriteMark}>★ В избранном</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      )}
      <FoodMap places={foodPlaces} relations={recipePlaces} recipes={recipes} onOpenRecipe={openRecipeFromMap} />
      {selectedRecipe ? (
        <RecipeModal
          recipe={selectedRecipe}
          onClose={closeModal}
          returnFocusRef={selectedButtonRef}
          isFavorite={selectedRecipe.isFavorite}
          favoritePending={authPending || pendingIds.has(selectedRecipe.id)}
          favoriteError={favoriteErrors[selectedRecipe.id] || null}
          onToggleFavorite={() => { void toggleFavorite(selectedRecipe); }}
        />
      ) : null}
    </>
  );
}
