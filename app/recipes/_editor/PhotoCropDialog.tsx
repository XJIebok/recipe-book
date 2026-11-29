"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type KeyboardEvent, type RefObject } from "react";
import { DEFAULT_CROP, cropRectangle, exportPhotoCrop, MAX_PHOTO_PIXELS, moveCrop, resizeCrop, zoomCrop, type CropSettings, type CropCorner } from "../../lib/recipe-editor/photo-crop";
import common from "./RecipeEditor.module.css";
import styles from "./PhotoCropDialog.module.css";
import { useModalBehavior } from "../../ui/useModalBehavior";

type Props = { returnFocusRef: RefObject<HTMLButtonElement | null>; file: Blob; onCancel: () => void; onApply: (file: Blob) => string | null };
type Drag = { pointerId: number; x: number; y: number; scaleX: number; scaleY: number; initial: CropSettings; corner: CropCorner | null };
const CORNERS: CropCorner[] = ["nw", "ne", "sw", "se"];

export default function PhotoCropDialog({ file, onCancel, onApply, returnFocusRef }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const active = useRef(false);
  const busyRef = useRef(false);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [settings, setSettings] = useState<CropSettings>(DEFAULT_CROP);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useModalBehavior(dialog, returnFocusRef);
  useEffect(() => {
    active.current = true;
    let disposed = false;
    let decoded: ImageBitmap | undefined;
    void createImageBitmap(file, { imageOrientation: "from-image" }).then((image) => {
      if (disposed) { image.close(); return; }
      decoded = image;
      if (image.width * image.height > MAX_PHOTO_PIXELS) {
        setError("Разрешение фотографии не должно превышать 24 мегапикселя.");
        image.close(); decoded = undefined; return;
      }
      setBitmap(image);
    }).catch(() => { if (!disposed) setError("Не удалось прочитать изображение. Выберите другой файл."); });
    return () => { disposed = true; active.current = false; decoded?.close(); };
  }, [file]);
  useEffect(() => {
    if (!bitmap || !canvas.current) return;
    const el = canvas.current;
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    el.width = Math.max(1, Math.round(bitmap.width * scale));
    el.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, el.width, el.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, el.width, el.height);
  }, [bitmap]);
  function start(event: PointerEvent<HTMLElement>, corner: CropCorner | null) {
    if (!bitmap || busyRef.current || drag.current || !event.isPrimary || event.button !== 0 || !stage.current) return;
    const bounds = stage.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    event.preventDefault(); event.stopPropagation();
    frame.current?.focus({ preventScroll: true });
    stage.current.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, scaleX: bitmap.width / bounds.width, scaleY: bitmap.height / bounds.height, initial: settings, corner };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!bitmap || !current || current.pointerId !== event.pointerId) return;
    const dx = (event.clientX - current.x) * current.scaleX;
    const dy = (event.clientY - current.y) * current.scaleY;
    setSettings(current.corner ? resizeCrop(bitmap.width, bitmap.height, current.initial, current.corner, dx, dy) : moveCrop(bitmap.width, bitmap.height, current.initial, dx, dy));
  }
  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function zoom(factor: number) {
    if (bitmap && !busyRef.current && !drag.current) setSettings((old) => zoomCrop(bitmap.width, bitmap.height, old, factor));
  }
  function keyMove(event: KeyboardEvent<HTMLDivElement>) {
    if (!bitmap || busyRef.current || drag.current) return;
    const distance = Math.min(bitmap.width, bitmap.height) * (event.shiftKey ? 0.05 : 0.01);
    const deltas: Record<string, number[]> = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0], ArrowUp: [0, -distance], ArrowDown: [0, distance] };
    const delta = deltas[event.key];
    if (delta) {
      event.preventDefault(); setSettings((old) => moveCrop(bitmap.width, bitmap.height, old, delta[0], delta[1]));
    } else if (["+", "=", "-"].includes(event.key)) {
      event.preventDefault(); zoom(event.key === "-" ? 1 / 1.15 : 1.15);
    }
  }
  async function apply() {
    if (!bitmap || busyRef.current || drag.current) return;
    busyRef.current = true; setBusy(true); setError("");
    try {
      const cropped = await exportPhotoCrop(bitmap, settings);
      if (!active.current) return;
      const issue = onApply(cropped);
      if (issue) setError(issue);
      // При успехе родитель размонтирует окно и восстановит фокус.
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : "Не удалось обрезать фотографию.");
    } finally {
      busyRef.current = false;
      if (active.current) setBusy(false);
    }
  }
  const rect = bitmap ? cropRectangle(bitmap.width, bitmap.height, settings) : null;
  return <dialog ref={dialog} className={styles.cropDialog} aria-labelledby={`${id}-title`} onCancel={(event) => { event.preventDefault(); if (!busyRef.current) onCancel(); }}>
    <header className={styles.cropHeader}>
      <h3 id={`${id}-title`}>Кадрирование</h3>
      <button type="button" className={common.iconButton} data-modal-initial-focus disabled={busy} aria-label="Отменить кадрирование" onClick={onCancel}>×</button>
    </header>
    <p id={`${id}-help`} className={styles.cropHelp}>Переместите рамку или потяните за угол.<span className={styles.keyboardHelp}> Клавиатура: стрелки, + и −.</span></p>
    <div className={styles.cropViewport}>
      {bitmap && rect && <div ref={stage} className={styles.cropStage} style={{ aspectRatio: `${bitmap.width} / ${bitmap.height}`, width: `min(100cqw, ${100 * bitmap.width / bitmap.height}cqh)` }} onPointerMove={move} onPointerUp={(event) => { move(event); end(event); }} onPointerCancel={end} onLostPointerCapture={end}>
        <canvas ref={canvas} className={styles.cropSource} aria-hidden="true" />
        <div ref={frame} tabIndex={busy ? -1 : 0} role="group" aria-label="Рамка кадрирования" aria-describedby={`${id}-help`} className={styles.cropSelection} style={{ left: `${rect.x / bitmap.width * 100}%`, top: `${rect.y / bitmap.height * 100}%`, width: `${rect.width / bitmap.width * 100}%`, height: `${rect.height / bitmap.height * 100}%` }} onPointerDown={(event) => start(event, null)} onKeyDown={keyMove}>
          <span className={styles.cropGrid} aria-hidden="true" />
          {CORNERS.map((corner) => <span key={corner} aria-hidden="true" className={styles.cropHandle} data-corner={corner} onPointerDown={(event) => start(event, corner)} />)}
        </div>
      </div>}
      {!bitmap && !error && <p role="status">Загружаем фотографию…</p>}
    </div>
    {error && <p role="alert" className={common.error}>{error}</p>}
    <div className={styles.cropToolbar}>
      <div className={styles.cropTools}>
        <button type="button" className={common.iconButton} aria-label="Увеличить область кадра" title="Увеличить область кадра" disabled={busy || !bitmap || settings.zoom <= 1.000001} onClick={() => zoom(1 / 1.15)}>−</button>
        <button type="button" className={common.iconButton} aria-label="Приблизить фотографию" title="Приблизить фотографию" disabled={busy || !bitmap || settings.zoom >= 2.999999} onClick={() => zoom(1.15)}>+</button>
        <span className={styles.ratio}>3:2</span>
        <button type="button" className={styles.resetButton} disabled={busy || !bitmap} onClick={() => { if (!drag.current) setSettings(DEFAULT_CROP); }}>Сбросить</button>
      </div>
      <div className={styles.cropActions}>
        <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>Отмена</button>
        <button type="button" className={common.primary} disabled={!bitmap || busy} onClick={() => void apply()}>{busy ? "Обрабатываем…" : "Применить"}</button>
      </div>
    </div>
  </dialog>;
}
