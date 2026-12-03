import Link from "next/link";
import { getCurrentUser } from "../../lib/current-user";
import { cuisineOptions, getIngredientOptions, getMeasurementUnitOptions } from "../../lib/recipe-dictionaries";
import { availableAiDictionaries } from "../../lib/ai-assistant/prompt-builder";
import AiAssistant from "./_components/AiAssistant";
import styles from "./Assistant.module.css";

export const dynamic = "force-dynamic";

export default async function AssistantPage({searchParams}:{searchParams:Promise<{mode?:string|string[]}>}) {
  const importOnly=(await searchParams).mode==="import";
  const user = await getCurrentUser();
  if (!user) return <main className={styles.page}><h1>Помощник ИИ</h1><p>Для работы с помощником необходимо войти в аккаунт.</p><Link className="main-link" href="/auth/login">Войти</Link></main>;
  const [ingredients, units] = await Promise.all([getIngredientOptions(), getMeasurementUnitOptions()]);
  const dictionaries = availableAiDictionaries({ingredients,units,cuisines:cuisineOptions});
  return <main className={styles.page}>
    <p className="eyebrow">Создание рецепта</p>
    <h1>{importOnly?"Импорт JSON":"Помощник ИИ"}</h1>
    <p>{importOnly?"Перенесите готовый рецепт в локальный черновик.":"Подготовьте запрос для внешней нейросети. Приложение не отправляет ваши данные автоматически."}</p>
    <AiAssistant ownerId={user.id} dictionaries={dictionaries} importOnly={importOnly}/>
  </main>;
}
