import Link from "next/link";
import { getCurrentUser } from "../../lib/current-user";
import { cuisineOptions, getIngredientOptions, getMeasurementUnitOptions } from "../../lib/recipe-dictionaries";
import DraftWorkspace from "../_editor/DraftWorkspace";
import styles from "../_editor/RecipeEditor.module.css";

export const dynamic = "force-dynamic";

export default async function NewRecipePage() {
  const user = await getCurrentUser();
  const dictionaries = user ? await Promise.all([getIngredientOptions(), getMeasurementUnitOptions()]) : null;
  return (
    <main className={styles.page}>
      <p className="eyebrow">Ваши рецепты</p>
      <h1>Создание рецепта</h1>
      {user && dictionaries ? <DraftWorkspace ownerId={user.id} cuisines={cuisineOptions} ingredients={dictionaries[0]} units={dictionaries[1]} /> : (
        <p>Для создания рецепта необходимо <Link className="main-link" href="/auth/login">войти в аккаунт</Link>.</p>
      )}
    </main>
  );
}
