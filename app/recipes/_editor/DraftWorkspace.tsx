"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CuisineCode } from "../../data/cuisines";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import type { DraftRecord } from "../../types/recipe-draft";
import { useAuth } from "../../providers/AuthProvider";
import { newDraftRecord } from "../../lib/recipe-editor/draft";
import { createDraft, deleteDraft, draftStorageMessage, listDrafts, preferredMode } from "../../lib/recipe-editor/draft-storage";
import RecipeEditor from "./RecipeEditor";
import styles from "./RecipeEditor.module.css";

type Props = { ownerId: string; cuisines: readonly CuisineCode[]; ingredients: IngredientOptionDTO[]; units: MeasurementUnitOptionDTO[] };
export default function DraftWorkspace(props: Props) {
  const { user, status, error, refresh } = useAuth();
  if (status === "loading") return <p role="status">Проверяем сессию…</p>;
  if (user?.id !== props.ownerId) return (
    <div className={styles.panel}>
      <p role="alert">{error ?? "Сессия изменилась. Войдите в нужный аккаунт и откройте редактор снова."}</p>
      {error && <button type="button" className="secondary-button" onClick={() => void refresh()}>Проверить сессию</button>}
      <p><Link href="/account" className="main-link">Личный кабинет</Link></p>
    </div>
  );
  return <Workspace key={props.ownerId} {...props} />;
}

function Workspace({ ownerId, cuisines, ingredients, units }: Props) {
  const [records, setRecords] = useState<DraftRecord[] | null>(null);
  const [selected, setSelected] = useState<DraftRecord | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    void listDrafts(ownerId).then((items) => {
      if (active) setRecords(items);
    }).catch((cause: unknown) => { if (active) setError(draftStorageMessage(cause)); });
    return () => { active = false; };
  }, [ownerId, attempt]);

  useEffect(() => { if (selected === null) heading.current?.focus(); }, [selected]);

  function reload() { setRecords(null); setError(""); setAttempt((n) => n + 1); }
  async function perform(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await action(); }
    catch (cause) { setError(draftStorageMessage(cause)); }
    finally { lock.current = false; setBusy(false); }
  }
  function create() {
    void perform(async () => {
      // randomUUID требует secure context (localhost/HTTPS); getRandomValues работает и в обычном контексте.
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, "0")).join("");
      const record = newDraftRecord(ownerId, id, Date.now(), preferredMode(ownerId));
      await createDraft(record);
      setSelected(record);
    });
  }
  function open(record: DraftRecord) {
    void perform(async () => {
      const items = await listDrafts(ownerId);
      setRecords(items);
      const current = items.find((item) => item.id === record.id);
      if (!current) throw new Error("Черновик отсутствует.");
      setSelected(current);
    });
  }
  function remove(record: DraftRecord) {
    if (!window.confirm(`Удалить черновик «${record.draft.title.trim() || "Без названия"}» с этого устройства?`)) return;
    void perform(async () => { await deleteDraft(record); reload(); });
  }
  if (selected) return <RecipeEditor key={selected.id} initial={selected} cuisines={cuisines} ingredients={ingredients} units={units} onClose={() => { setSelected(null); reload(); }} />;
  return (
    <div className={styles.panel}>
      <h2 ref={heading} tabIndex={-1}>Черновики</h2>
      <p>Черновики сохраняются в этом браузере и не публикуются автоматически.</p>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={busy || records === null} onClick={create}>+ Новый рецепт</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={reload}>Обновить список</button>
      </div>
      {records === null ? (error ? null : <p role="status">Загружаем черновики…</p>) : records.length === 0 ? <p>Сохранённых черновиков пока нет.</p> : (
        <ul className={styles.drafts}>
          {records.map((record) => (
            <li key={record.id}>
              <h3>{record.draft.title.trim() || "Рецепт без названия"}</h3>
              <p className={styles.meta}>{new Date(record.updatedAt).toLocaleString("ru-RU")} · Ингредиентов: {record.draft.ingredients.length} · Шагов: {record.draft.steps.length}</p>
              <div className={styles.actions}>
                <button type="button" className={styles.primary} disabled={busy} onClick={() => open(record)}>Продолжить</button>
                <button type="button" className="secondary-button" disabled={busy} onClick={() => remove(record)}>Удалить черновик</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link href="/account" className="main-link">В личный кабинет</Link>
    </div>
  );
}
