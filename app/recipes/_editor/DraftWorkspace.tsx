"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CuisineCode } from "../../data/cuisines";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO, RecipeDetailsDTO } from "../../types/recipes";
import type { DraftRecord } from "../../types/recipe-draft";
import { useAuth } from "../../providers/AuthProvider";
import { newDraftRecord } from "../../lib/recipe-editor/draft";
import { newEditDraft } from "../../lib/recipe-editor/edit-draft";
import { createDraft, readDraft, resumeOrCreateEditDraft, preferredMode, draftStorageMessage } from "../../lib/recipe-editor/draft-storage";
import RecipeEditor from "./RecipeEditor";
import styles from "./RecipeEditor.module.css";

type Props = { ownerId: string; cuisines: readonly CuisineCode[]; ingredients: IngredientOptionDTO[]; units: MeasurementUnitOptionDTO[]; draftId?: string; recipe?: RecipeDetailsDTO };
export default function DraftWorkspace(props: Props) {
  const { user, status, error, refresh } = useAuth();
  if (status === "loading") return <p role="status">Проверяем сессию…</p>;
  if (user?.id !== props.ownerId) return <div className={styles.panel}>
    <p role="alert">{error ?? "Сессия изменилась. Войдите в нужный аккаунт и откройте редактор снова."}</p>
    {error && <button type="button" className="secondary-button" onClick={() => void refresh()}>Проверить сессию</button>}
    <Link href="/account" className="main-link">Личный кабинет</Link>
  </div>;
  return <Workspace key={`${props.ownerId}:${props.recipe?.slug ?? "new"}:${props.draftId ?? "start"}`} {...props} />;
}
function makeId() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2,"0")).join(""); }
async function openRecord({ownerId,draftId,recipe}: Pick<Props,"ownerId"|"draftId"|"recipe">): Promise<DraftRecord> {
  if (draftId) {
    const record = await readDraft(ownerId,draftId);
    if (!record || record.targetSlug !== (recipe?.slug ?? null)) throw new Error("Черновик не найден или относится к другому рецепту.");
    return record;
  }
  const id = makeId();
  const mode = preferredMode(ownerId);
  if (recipe) return resumeOrCreateEditDraft(newEditDraft(ownerId,id,Date.now(),mode,recipe));
  const record = newDraftRecord(ownerId,id,Date.now(),mode);
  await createDraft(record);
  return record;
}
function Workspace(props: Props) {
  const router = useRouter();
  const [state,setState] = useState<{record: DraftRecord} | {error: string} | null>(null);
  const [attempt,setAttempt] = useState(0);
  // Один запуск на mount, в том числе при повторном эффекте React StrictMode.
  const request = useRef<Promise<DraftRecord> | null>(null);
  const {ownerId,draftId,recipe} = props;
  useEffect(() => {
    let active = true;
    request.current ??= openRecord({ownerId,draftId,recipe});
    void request.current.then(record => {
      if (!active) return;
      if (!draftId) {
        const path = recipe ? `/recipes/${encodeURIComponent(recipe.slug)}/edit` : "/recipes/new";
        router.replace(`${path}?draft=${encodeURIComponent(record.id)}`);
      } else setState({record});
    }).catch((cause: unknown) => { if (active) setState({error: cause instanceof Error && cause.name === "Error" ? cause.message : draftStorageMessage(cause)}); });
    return () => {active = false;};
  },[ownerId,draftId,recipe,router,attempt]);
  if (!state) return <div className={styles.panel}><p role="status">Открываем черновик…</p></div>;
  if ("error" in state) return <div className={styles.panel}><p role="alert" className={styles.error}>{state.error}</p><div className={styles.actions}>
    <button type="button" className="secondary-button" onClick={()=>{request.current=null;setState(null);setAttempt(n=>n+1);}}>Повторить</button>
    <Link href="/account?tab=drafts" className="main-link">К черновикам</Link>
  </div></div>;
  return <RecipeEditor key={state.record.id} initial={state.record} cuisines={props.cuisines} ingredients={props.ingredients} units={props.units} onClose={()=>router.push("/account?tab=drafts")} />;
}
