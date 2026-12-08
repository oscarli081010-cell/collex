"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Slides an absolutely positioned indicator under the active child of `container`.
 * The first placement (and placements after a resize) skip the transition, so the pill
 * never animates in from the left edge.
 */
export function usePill(container: RefObject<HTMLElement | null>, activeSelector: string, dep: unknown) {
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    const box = container.current;
    const el = pill.current;
    if (!box || !el) return;

    // Where the pill was last put. A re-fit that finds nothing has moved must leave it alone: writing the same
    // position with the transition off would cut a slide that has just started.
    let at = "";
    const place = (instant: boolean) => {
      const active = box.querySelector<HTMLElement>(activeSelector);
      if (!active) { el.style.opacity = "0"; at = ""; return; }
      const b = box.getBoundingClientRect();
      const r = active.getBoundingClientRect();
      // Measured on screen but placed in the page's own pixels, which differ where the page is zoomed (Committees
      // shows at 90%): divide by the row's screen size over its own.
      const raw = box.offsetWidth ? b.width / box.offsetWidth : 1;
      const k = Math.abs(raw - 1) < 0.03 ? 1 : raw; // a fraction of a pixel is rounding, not a zoom
      const a = { width: r.width / k, left: (r.left - b.left) / k + b.left };
      const now = `${a.width}|${a.left - b.left + box.scrollLeft}`;
      if (instant && now === at) return;
      at = now;
      // A pill that was hidden (nothing active in this row) is put in place at once and then fades in, rather than
      // sliding in from the left edge.
      const reveal = el.style.opacity === "0";
      if (instant || reveal) el.style.transition = "none";
      el.style.width = `${a.width}px`;
      el.style.transform = `translateX(${a.left - b.left + box.scrollLeft}px)`;
      if (instant || reveal) { void el.offsetWidth; el.style.transition = ""; }
      el.style.opacity = "1";
    };

    place(!placed.current);
    placed.current = true;
    const onResize = () => place(true);
    window.addEventListener("resize", onResize);
    document.fonts?.ready.then(() => place(true));
    // Tabs can change width after the first paint, e.g. when a count badge loads in, or when a hidden panel is shown.
    const ro = new ResizeObserver(() => place(true));
    box.querySelectorAll(":scope > *").forEach((child) => child !== el && ro.observe(child));
    return () => { window.removeEventListener("resize", onResize); ro.disconnect(); };
  }, [container, activeSelector, dep]);

  return pill;
}
