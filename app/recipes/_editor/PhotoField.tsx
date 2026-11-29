"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { DraftMedia } from "../../types/recipe-draft";
import { isPublicRecipeImage } from "../../lib/recipe-images/paths";
import { photoFileIssue } from "../../lib/recipe-editor/photo-policy";
import PhotoCropDialog from "./PhotoCropDialog";
import common from "./RecipeEditor.module.css";
import styles from "./PhotoField.module.css";

// Object URL живёт только пока компонент смонтирован; в IndexedDB хранятся байты изображения.
export function PhotoPreview({ media, fallbackAlt }: { media: DraftMedia; fallbackAlt: string }) {
  const [local, setLocal] = useState<{ file: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!media.imageFile) return;
    const file = media.imageFile;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocal({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [media.imageFile]);
  const src = media.imageFile ? (local?.file === media.imageFile ? local.url : null) : (media.image && isPublicRecipeImage(media.image) ? media.image : null);
  if (!src) return null;
  return <PhotoImage key={src} src={src} alt={fallbackAlt} />;
}

// Ошибка относится только к этому URL; запоздалое событие старого img
// не сможет скрыть вновь выбранную фотографию.
function PhotoImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={styles.photoPlaceholder}>Не удалось показать фото. Попробуйте открыть черновик заново или заменить фото.</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={styles.photoPreview} src={src} alt={alt} onError={() => setFailed(true)} />;
}

type Props = {
  targetId?: string;
  media: DraftMedia;
  label: string;
  alt: string;
  onChange: (patch: Partial<DraftMedia>) => void;
  validate: (file: Blob) => string | null;
};
export default function PhotoField({ targetId, media, label, alt, onChange, validate }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Blob | null>(null);
  const hasPhoto = Boolean(media.imageFile || media.image);
  function closeCrop() { setPending(null); }
  return <div className={styles.photoField}>
    <span className={styles.photoLabel}>{label} <span>(необязательно)</span></span>
    <div className={styles.photoFrame}>
      <button id={targetId} ref={trigger} type="button" className={styles.photoButton} aria-label={`${hasPhoto ? "Заменить" : "Добавить"}: ${label}`} aria-describedby={hasPhoto ? undefined : `${id}-hint`} onClick={() => input.current?.click()}>
        {hasPhoto ? <><PhotoPreview media={media} fallbackAlt={alt} /><span className={styles.photoOverlay}>Заменить фото</span></> : <>
          <span className={styles.photoPlaceholder}>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21M12 3v6m-3-3h6"/></svg>
            Добавить фото
          </span>
          <span id={`${id}-hint`} className={styles.photoHint}>JPEG, PNG, WebP · до 8 МБ · 3:2<br />До публикации фото хранится в браузере.</span>
        </>}
      </button>
      {hasPhoto && <button type="button" className={styles.photoRemove} aria-label={`Удалить: ${label}`} title="Удалить фото" onClick={() => { setError(""); onChange({ image: null, imageFile: null, imageAlt: "" }); trigger.current?.focus(); }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>}
    </div>
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
      const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
      if (!file) return;
      const issue = photoFileIssue(file);
      if (issue) { setError(issue); return; }
      setError(""); setPending(file);
    }} />
    {error && <p role="alert" className={common.error}>{error}</p>}
    {pending && <PhotoCropDialog returnFocusRef={trigger} file={pending} onCancel={closeCrop} onApply={(file) => {
      const issue = validate(file);
      if (issue) return issue;
      onChange({ imageFile: file, image: null, imageAlt: "" }); closeCrop(); return null;
    }} />}
  </div>;
}
