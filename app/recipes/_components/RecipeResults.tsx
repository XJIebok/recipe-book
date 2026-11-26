import Link from "next/link";
import { CUISINE_LABELS } from "../../data/cuisines";
import { getRecipeCards } from "../../lib/recipes";
import { RecipeFilterError } from "../../validation/recipe-filters";
import type { RecipeCardDTO, RecipeFilters } from "../../types/recipes";
import RetryResults from "./RetryResults";
import styles from "../Recipes.module.css";

export default async function RecipeResults({ filters }: { filters: RecipeFilters }) {
  let recipes: RecipeCardDTO[];
  try {
    recipes = await getRecipeCards(null, "all", filters);
  } catch (cause) {
    if (cause instanceof RecipeFilterError) return <div className={styles.resultNotice}>
      <p role="alert">{cause.message}</p><Link className="main-link" href="/recipes">Сбросить фильтры</Link>
    </div>;
    return <div className={styles.resultNotice}>
      <p role="alert">Не удалось загрузить рецепты.</p><RetryResults />
    </div>;
  }
  const filtered = Boolean(filters.q || filters.cuisine || filters.ingredientIds?.length);
  return (
    <div>
      <p role="status" className={styles.resultCount}>Найдено рецептов: {recipes.length}</p>
      {recipes.length === 0 ? <div className={styles.resultNotice}>
        <p>{filtered ? "По заданным фильтрам ничего не найдено. Попробуйте изменить условия поиска." : "Рецептов пока нет."}</p>
        {filtered ? <Link className="main-link" href="/recipes">Сбросить фильтры</Link> : null}
      </div> : <div className={`card-grid ${styles.resultsGrid}`}>
        {recipes.map((recipe) => (
          <article className="card" key={recipe.id}>
            <h2>{recipe.title}</h2>
            <p>{recipe.summary}</p>
            <p><strong>Кухня:</strong> {recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Не указана"}</p>
            <p><strong>Время приготовления:</strong> {recipe.cookingTimeMinutes} мин.</p>
            <Link href={`/recipes/${recipe.slug}`}>Открыть рецепт</Link>
          </article>
        ))}
      </div>}
    </div>
  );
}
