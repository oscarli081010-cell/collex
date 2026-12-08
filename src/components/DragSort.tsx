"use client";

import { flushSync } from "react-dom";
import s from "./DragSort.module.css";

const GRIP = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="5.5" cy="3.5" r="1.2" /><circle cx="10.5" cy="3.5" r="1.2" />
    <circle cx="5.5" cy="8" r="1.2" /><circle cx="10.5" cy="8" r="1.2" />
    <circle cx="5.5" cy="12.5" r="1.2" /><circle cx="10.5" cy="12.5" r="1.2" />
  </svg>
);

/**
 * Reordering by dragging. Each row carries `data-sort-item` and a grip made by `handle(i, label)`: press the grip and drag
 * the row up or down (the others slide aside to show where it will land), or focus the grip and use the arrow keys.
 * `onMove(from, to)` is called once, when the row is let go, with the places in the list as it was drawn.
 */
export function useDragSort(onMove: (from: number, to: number) => void) {
  const focusAt = (from: HTMLElement, to: number) => requestAnimationFrame(() => {
    const list = from.closest("[data-sort-list]") ?? from.closest("[data-sort-item]")?.parentElement;
    const items = list ? [...list.querySelectorAll<HTMLElement>(":scope > [data-sort-item]")] : [];
    items[to]?.querySelector<HTMLElement>("[data-drag]")?.focus();
  });

  const start = (e: React.PointerEvent<HTMLButtonElement>, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const grip = e.currentTarget;
    const item = grip.closest<HTMLElement>("[data-sort-item]");
    const parent = item?.parentElement;
    if (!item || !parent) return;
    const items = [...parent.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute("data-sort-item"));
    if (items.length < 2) return;
    const y0 = window.scrollY;
    // Pointer and rects are on-screen pixels; the offsets set below are in the page's own, which differ where it is zoomed.
    const raw = item.offsetHeight ? item.getBoundingClientRect().height / item.offsetHeight : 1;
    const k = Math.abs(raw - 1) < 0.03 ? 1 : raw; // a fraction of a pixel is rounding, not a zoom
    const rects = items.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top + y0, bottom: r.bottom + y0, mid: r.top + y0 + r.height / 2 }; });
    const gap = rects[1].top - rects[0].bottom;
    const step = rects[i].bottom - rects[i].top + gap;
    const startY = e.clientY + y0;
    let to = i;
    grip.setPointerCapture(e.pointerId);
    item.setAttribute("data-dragging", "");
    items.forEach((el, j) => { if (j !== i) el.style.transition = "transform 200ms var(--ease-smooth-out)"; });
    document.body.style.userSelect = "none";

    const move = (ev: PointerEvent) => {
      // Near the top or bottom of the window, the page scrolls so a long list can be crossed in one drag.
      if (ev.clientY < 64) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 64) window.scrollBy(0, 14);
      const y = ev.clientY + window.scrollY;
      const dy = Math.min(rects[rects.length - 1].bottom - rects[i].bottom, Math.max(rects[0].top - rects[i].top, y - startY));
      item.style.transform = `translateY(${dy / k}px)`;
      // The edge leading the way decides: a row is passed once that edge crosses its middle, whatever the rows' heights.
      const lead = dy > 0 ? rects[i].bottom + dy : rects[i].top + dy;
      to = i;
      for (let j = i + 1; j < rects.length; j++) if (dy > 0 && lead > rects[j].mid) to = j;
      for (let j = i - 1; j >= 0; j--) if (dy < 0 && lead < rects[j].mid) to = j;
      items.forEach((el, j) => {
        if (j === i) return;
        el.style.transform = j > i && j <= to ? `translateY(${-step / k}px)` : j < i && j >= to ? `translateY(${step / k}px)` : "";
      });
    };
    const end = (commit: boolean) => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", up);
      grip.removeEventListener("pointercancel", cancel);
      document.body.style.userSelect = "";
      // The new order is drawn first, then the rows lose their offsets, so nothing jumps back for a frame.
      if (commit && to !== i) flushSync(() => onMove(i, to));
      items.forEach((el) => { el.style.transition = ""; el.style.transform = ""; });
      item.removeAttribute("data-dragging");
    };
    const up = () => end(true);
    const cancel = () => end(false);
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", cancel);
  };

  return (i: number, count: number, label: string) => ({
    type: "button" as const,
    className: s.grip,
    hidden: count < 2, // nothing to reorder with one row
    "data-drag": "",
    "aria-label": `Move ${label}: drag, or press the up and down arrow keys`,
    title: "Drag to move",
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => start(e, i),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!by) return;
      e.preventDefault();
      const to = i + by;
      if (to < 0 || to >= count) return;
      const el = e.currentTarget;
      flushSync(() => onMove(i, to));
      focusAt(el, to);
    },
    children: GRIP,
  });
}
