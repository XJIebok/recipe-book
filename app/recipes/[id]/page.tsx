import Image from "next/image";
import { isPublicRecipeImage, uploadedImageFilename } from "../../lib/recipe-images/paths";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CUISINE_LABELS } from "../../data/cuisines";
import { getRecipeDetails } from "../../lib/recipes";
import RecipeDetails from "./_components/RecipeDetails";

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

  const recipe = await getRecipeDetails(id);

  if (!recipe) {
    notFound();
  }

  return (
    <main>
      <p className="eyebrow">Рецепт</p>

      <h1>{recipe.title}</h1>

      {recipe.image && isPublicRecipeImage(recipe.image) && <Image src={recipe.image} alt={recipe.imageAlt || recipe.title} width={960} height={640} sizes="(max-width: 900px) 100vw, 900px" unoptimized={Boolean(uploadedImageFilename(recipe.image))} style={{ width: "100%", height: "auto", maxWidth: 720, aspectRatio: "3 / 2", objectFit: "cover", borderRadius: 12 }} />}
      <p className="lead">{recipe.summary}</p>

      <section>
        <h2>О рецепте</h2>

        <dl className="recipe-info">
          <dt>Кухня</dt>
          <dd>{recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Не указана"}</dd>

          <dt>Базовое количество порций</dt>
          <dd>{recipe.baseServings}</dd>

          <dt>Время приготовления</dt>
          <dd>{recipe.cookingTimeMinutes} мин.</dd>
        </dl>
      </section>

      <RecipeDetails key={recipe.id} recipe={recipe} />

      {recipe.videoUrl ? (
        <section>
          <h2>Видео</h2>
          <a href={recipe.videoUrl}>
            Открыть видео рецепта
          </a>
        </section>
      ) : null}

      <Link className="main-link" href="/recipes">
        Вернуться к каталогу
      </Link>
    </main>
  );
}
