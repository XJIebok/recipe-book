import { Suspense } from "react";
import Link from "next/link";
import { cuisineOptions, getIngredientOptions } from "../lib/recipe-dictionaries";
import { catalogHref, pageParams } from "../lib/recipe-search-params";
import { parseRecipeFilters, RecipeFilterError } from "../validation/recipe-filters";
import type { IngredientOptionDTO, RecipeFilters as Filters } from "../types/recipes";
import RecipeFilters from "./_components/RecipeFilters";
import RecipeResults from "./_components/RecipeResults";
import styles from "./Recipes.module.css";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function CatalogContent({ searchParams }: Props) {
  let applied: Filters = {};
  let invalidMessage = "";
  try {
    applied = parseRecipeFilters(pageParams(await searchParams));
  } catch (cause) {
    if (!(cause instanceof RecipeFilterError)) throw cause;
    invalidMessage = cause.message;
  }
  let ingredients: IngredientOptionDTO[] = [];
  let dictionaryError = false;
  try {
    ingredients = await getIngredientOptions();
  } catch {
    dictionaryError = true;
  }
  return (
    <RecipeFilters applied={applied} ingredients={ingredients} cuisines={cuisineOptions}
      dictionaryError={dictionaryError} invalidQuery={Boolean(invalidMessage)}>
      {invalidMessage ? <div className={styles.resultNotice}>
        <p role="alert">{invalidMessage}</p><Link className="main-link" href="/recipes">Сбросить фильтры</Link>
      </div> : <Suspense key={catalogHref(applied)} fallback={<p role="status">Загрузка рецептов…</p>}>
        <RecipeResults filters={applied} />
      </Suspense>}
    </RecipeFilters>
  );
}

export default function RecipesPage({ searchParams }: Props) {
  return (
    <main className={styles.catalogPage}>
      <h1>Каталог рецептов</h1>
      <p>Выберите рецепт, чтобы посмотреть подробную информацию о нём, или воспользуйтесь фильтрами.</p>
      <Suspense fallback={<p role="status">Загрузка каталога…</p>}>
        <CatalogContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
