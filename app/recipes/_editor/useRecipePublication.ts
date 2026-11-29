"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DraftRecord } from "../../types/recipe-draft";
import { createRecipe, updateRecipe, uploadRecipePhoto, RecipeApiError, recipeErrorMessage } from "../../lib/recipe-api";
import { assertDraftRevision, deleteDraft } from "../../lib/recipe-editor/draft-storage";
import { checkPublicationPhotos, publishRecipeRecord, PublicationPhotoError, type PublicationProgress } from "../../lib/recipe-editor/publication";
import type { PublicationIssue } from "../../lib/recipe-editor/publication-validation";

// Маркер не содержит рецепт или фотографии. Сохраняется до отправки POST/PUT,
// чтобы после потери ответа или перезагрузки не повторить запрос незаметно.
function markerKey(record: DraftRecord) { return `recipe-book-publication:${record.ownerId}:${record.id}`; }
function marker(record: DraftRecord): string | null { try { return localStorage.getItem(markerKey(record)); } catch { return null; } }
function clearMarker(record: DraftRecord) { try { localStorage.removeItem(markerKey(record)); } catch { /* предупреждение при следующем открытии */ } }
function knownRejection(error: unknown) { return error instanceof RecipeApiError && [400,401,403,404,409,413,415,422].includes(error.status); }
export function useRecipePublication(initial: DraftRecord) {
  const router = useRouter();
  const [progress,setProgress] = useState<PublicationProgress | null>(null);
  const [message,setMessage] = useState("");
  const [photoIssue,setPhotoIssue] = useState<PublicationIssue | null>(null);
  const [blocked,setBlocked] = useState<string | null>(null);
  const locked = useRef(false);
  const active = useRef(true);
  const completed = useRef(false);
  useEffect(() => {
    active.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBlocked(marker(initial));
    function unload(e: BeforeUnloadEvent) { if (locked.current) { e.preventDefault(); e.returnValue = true; } }
    window.addEventListener("beforeunload",unload);
    return () => { active.current = false; window.removeEventListener("beforeunload",unload); };
  },[initial]);
  async function publish(record: DraftRecord, flush: () => Promise<boolean>, issues: PublicationIssue[]) {
    if (locked.current || completed.current || issues.some(i=>i.level==="error")) return;
    const existing = marker(record);
    if (existing) { setBlocked(existing); return; }
    locked.current=true; setMessage(""); setPhotoIssue(null);
    let sent = false;
    let savedSlug: string | null = null;
    try {
      const run = async () => {
        const result = await publishRecipeRecord(record, {
          flush, checkPhotos: checkPublicationPhotos, upload: uploadRecipePhoto,
          progress: p => { if (active.current) setProgress(p); },
          write: async (input,slug) => {
            await assertDraftRevision(record);
            if (!active.current) throw new Error("Редактор закрыт. Публикация остановлена.");
            if (marker(record)) throw new Error("Для черновика уже есть незавершённая попытка публикации.");
            // Если нельзя сохранить маркер, не отправляем потенциально повторяемый POST.
            try { localStorage.setItem(markerKey(record), "pending"); } catch { throw new Error("Не удалось сохранить отметку публикации. Проверьте доступ к локальному хранилищу."); }
            sent = true;
            return slug ? updateRecipe(slug,input) : createRecipe(input);
          },
        });
        savedSlug = result.slug;
        completed.current = true;
        if (active.current) setBlocked(`saved:${result.slug}`);
        try { localStorage.setItem(markerKey(record), `saved:${result.slug}`); } catch { /* pending уже записан */ }
        await deleteDraft(record);
        clearMarker(record);
        if (active.current) router.replace(`/recipes/${encodeURIComponent(result.slug)}`);
      };
      // В поддерживаемых браузерах не публикуем один черновик одновременно из двух вкладок.
      if (navigator.locks?.request) await navigator.locks.request(markerKey(record), {ifAvailable:true}, async lock => {
        if (!lock) throw new Error("Этот черновик уже публикуется в другой вкладке.");
        await run();
      }); else await run();
    } catch (cause) {
      if (savedSlug) {
        if (active.current) { setBlocked(`saved:${savedSlug}`); setMessage("Рецепт сохранён, но не удалось удалить локальный черновик. Не публикуйте его повторно."); }
      } else if (sent && !knownRejection(cause)) {
        if (active.current) { setBlocked("pending"); setMessage("Сервер мог сохранить рецепт, но подтверждение не получено. Проверьте опубликованные рецепты перед повторной попыткой."); }
      } else {
        if (sent) clearMarker(record);
        if (active.current) {
          setMessage(recipeErrorMessage(cause));
          if (cause instanceof PublicationPhotoError) setPhotoIssue({level:"error",section:cause.step?"steps":"basic",target:cause.target,title:"Фотография",message:cause.message});
          const current = marker(record); if (current) setBlocked(current);
        }
      }
    } finally { locked.current=false; if (active.current) setProgress(null); }
  }
  function acknowledge(record: DraftRecord) {
    if (locked.current || !window.confirm("Вы проверили опубликованные рецепты и убедились, что запрос не был сохранён? Повторная публикация может создать дубликат.")) return;
    clearMarker(record); setBlocked(marker(record)); setMessage("");
  }
  return {progress,message,photoIssue,blocked,locked,publish,acknowledge,clearPhotoIssue:()=>setPhotoIssue(null)};
}
