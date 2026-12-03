import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "../../../lib/current-user";
import { getRecipeDetails } from "../../../lib/recipes";
import { cuisineOptions, getIngredientOptions, getMeasurementUnitOptions } from "../../../lib/recipe-dictionaries";
import DraftWorkspace from "../../_editor/DraftWorkspace";
import styles from "../../_editor/RecipeEditor.module.css";
export const dynamic = "force-dynamic";
export default async function EditRecipePage({params,searchParams}: {params:Promise<{id:string}>; searchParams:Promise<{draft?:string|string[]}>}) {
  const {id} = await params;
  if (id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) notFound();
  const user = await getCurrentUser();
  if (!user) return <main><h1>Редактирование рецепта</h1><p>Для редактирования необходимо <Link className="main-link" href="/auth/login">войти в аккаунт</Link>.</p></main>;
  const recipe = await getRecipeDetails(id,user.id);
  if (!recipe || recipe.author?.id !== user.id) notFound();
  const [ingredients,units] = await Promise.all([getIngredientOptions(),getMeasurementUnitOptions()]);
  const {draft} = await searchParams;
  return <main className={styles.page}><p className="eyebrow">Ваши рецепты</p><h1>Редактирование рецепта</h1><p>Опубликованная версия не изменится до сохранения изменений.</p>
    <DraftWorkspace ownerId={user.id} recipe={recipe} draftId={typeof draft === "string" && draft ? draft : undefined} cuisines={cuisineOptions} ingredients={ingredients} units={units}/>
  </main>;
}
