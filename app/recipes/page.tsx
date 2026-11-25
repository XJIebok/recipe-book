import Link from "next/link";
import { CUISINE_LABELS } from "../data/cuisines";
import { getRecipeCards } from "../lib/recipes";

// Читаем актуальный каталог при серверном рендеринге, а не при build.
export const dynamic = "force-dynamic";

export default async function RecipesPage() {
  const recipes = await getRecipeCards();
  return (
    <main>
      <h1>Каталог рецептов</h1>

      <p>
        Выберите рецепт, чтобы посмотреть подробную информацию о нём.
      </p>

      {recipes.length === 0 ? <p>Рецептов пока нет.</p> : null}

      <div className="card-grid">
        {recipes.map((recipe) => (
          <article className="card" key={recipe.id}>
            <h2>{recipe.title}</h2>

            <p>{recipe.summary}</p>

            <p>
              <strong>Кухня:</strong> {recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Не указана"}
            </p>

            <p>
              <strong>Время приготовления:</strong>{" "}
              {recipe.cookingTimeMinutes} мин.
            </p>

            <Link href={`/recipes/${recipe.slug}`}>Открыть рецепт</Link>
          </article>
        ))}
      </div>
    </main>
  );
}
