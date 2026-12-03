"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import type { DraftRecord } from "../../types/recipe-draft";
import { recipeEditorReducer, type EditorAction } from "../../lib/recipe-editor/reducer";
import { draftStorageMessage, rememberMode, saveDraft } from "../../lib/recipe-editor/draft-storage";

type SaveStatus = { status: "saved" | "saving" } | { status: "error"; message: string };

export function useRecipeEditor(initial: DraftRecord) {
  const [record, dispatch] = useReducer(recipeEditorReducer, initial);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ status: "saved" });
  const latest = useRef(initial);
  const committed = useRef(initial.revision);
  const pending = useRef<Promise<boolean> | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    // Запись начинается при каждом изменении; предупреждаем только если она ещё не завершена.
    function beforeUnload(event: BeforeUnloadEvent) {
      if (latest.current.revision !== committed.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => { mounted.current = false; window.removeEventListener("beforeunload", beforeUnload); };
  }, []);

  function flush(): Promise<boolean> {
    if (pending.current) return pending.current;
    if (latest.current.revision === committed.current) return Promise.resolve(true);
    if (mounted.current) setSaveStatus({ status: "saving" });
    // Только одна запись одновременно; пока она идёт, объединяем изменения в последний снимок.
    const work = async () => {
      try {
        while (latest.current.revision !== committed.current) {
          const snapshot = latest.current;
          await saveDraft(snapshot, committed.current);
          committed.current = snapshot.revision;
        }
        if (mounted.current) setSaveStatus({ status: "saved" });
        return true;
      } catch (cause) {
        if (mounted.current) setSaveStatus({ status: "error", message: draftStorageMessage(cause) });
        return false;
      } finally { pending.current = null; }
    };
    pending.current = work();
    return pending.current;
  }
  function change(action: EditorAction) {
    const timed = { ...action, now: Date.now() };
    latest.current = recipeEditorReducer(latest.current, timed);
    dispatch(timed);
    if (action.type === "mode") rememberMode(initial.ownerId, action.mode);
    void flush();
  }
  return { record, change, saveStatus, flush, getLatest: () => latest.current };
}
