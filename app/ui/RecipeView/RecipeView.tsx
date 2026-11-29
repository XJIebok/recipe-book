import type { RecipeViewData } from "../../types/recipe-view";
import { CUISINE_LABELS } from "../../data/cuisines";
import RecipeImage from "./RecipeImage";
import RecipeDetails from "../../recipes/[id]/_components/RecipeDetails";
import styles from "./RecipeView.module.css";

export default function RecipeView({ recipe, preview = false }: { recipe: RecipeViewData; preview?: boolean }) {
  const Heading = preview ? "h2" : "h1";
  return <article className={styles.recipe}>
    <p className="eyebrow">Рецепт</p>
    <Heading className={styles.title}>{recipe.title}</Heading>
    <RecipeImage image={recipe.image} file={recipe.imageFile} alt={recipe.imageAlt || recipe.title} />
    <p className="lead">{recipe.summary}</p>
    <section>
      <h2>О рецепте</h2>
      <dl className={styles.info}>
        <dt>Кухня</dt><dd>{recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Не указана"}</dd>
        <dt>Базовое количество порций</dt><dd>{recipe.baseServings ?? "Не указано"}</dd>
        <dt>Время приготовления</dt><dd>{recipe.cookingTimeMinutes === null ? "Не указано" : `${recipe.cookingTimeMinutes} мин.`}</dd>
      </dl>
    </section>
    <RecipeDetails recipe={recipe} />
    {recipe.videoUrl && <section><h2>Видео</h2><a href={recipe.videoUrl}>Открыть видео рецепта</a></section>}
  </article>;
}
