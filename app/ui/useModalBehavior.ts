"use client";

import { useLayoutEffect, type RefObject } from "react";

// Нативный dialog блокирует взаимодействие с документом. Дополнительно
// фиксируем фон (в том числе на мобильных браузерах) и замыкаем Tab внутри.
export function useModalBehavior(
  dialogRef: RefObject<HTMLDialogElement | null>,
  returnFocusRef?: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = returnFocusRef?.current ?? document.activeElement;
    const body = document.body;
    const root = document.documentElement;
    const x = window.scrollX;
    const y = window.scrollY;
    const previous = {
      position: body.style.position, top: body.style.top, left: body.style.left,
      width: body.style.width, overflow: body.style.overflow,
      paddingRight: body.style.paddingRight, rootOverflow: root.style.overflow,
    };
    const scrollbar = Math.max(0, window.innerWidth - root.clientWidth);
    const padding = parseFloat(getComputedStyle(body).paddingRight) || 0;
    body.style.position = "fixed";
    body.style.top = `${-y}px`;
    body.style.left = `${-x}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    if (scrollbar) body.style.paddingRight = `${padding + scrollbar}px`;
    root.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-modal-initial-focus]")?.focus({ preventScroll: true });

    function trapTab(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialog?.open) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]',
      )).filter((node) => !node.matches(":disabled") && node.tabIndex >= 0 &&
        !node.closest("[inert]") && node.getClientRects().length > 0 &&
        getComputedStyle(node).visibility !== "hidden");
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) { event.preventDefault(); dialog.focus({ preventScroll: true }); return; }
      const focused = document.activeElement;
      if (!items.includes(focused as HTMLElement) || (event.shiftKey ? focused === first : focused === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", trapTab);
    return () => {
      document.removeEventListener("keydown", trapTab);
      if (dialog.open) dialog.close();
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.left = previous.left;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      body.style.paddingRight = previous.paddingRight;
      root.style.overflow = previous.rootOverflow;
      window.scrollTo({ left: x, top: y, behavior: "instant" });
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [dialogRef, returnFocusRef]);
}
