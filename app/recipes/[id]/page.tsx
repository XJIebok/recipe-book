import Link from "next/link";
import { notFound } from "next/navigation";

import { getCurrentUser } from "../../lib/current-user";
import { getRecipeDetails } from "../../lib/recipes";
import RecipeView from "../../ui/RecipeView/RecipeView";

// Данные загружаются при серверном рендеринге страницы.
export const dynamic = "force-dynamic";

type RecipePageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function RecipePage({
  params,
}: RecipePageProps) {
  const { id } = await params;

  // Название сегмента [id] сохранено, но его значение является slug.
  if (id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    notFound();
  }

  const user = await getCurrentUser();
  const recipe = await getRecipeDetails(id, user?.id ?? null);

  if (!recipe) {
    notFound();
  }

  return (
    <main>
      <RecipeView key={recipe.id} recipe={recipe} />

      {user && recipe.author?.id === user.id && <p><Link className="main-link" href={`/recipes/${encodeURIComponent(recipe.slug)}/edit`}>Редактировать рецепт</Link></p>}
      <Link className="main-link" href="/recipes">
        Вернуться к каталогу
      </Link>
    </main>
  );
}
