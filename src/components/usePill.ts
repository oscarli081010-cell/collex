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
    // position with the transition off would cut a slide that has just started. "Nothing has moved" is within a third
    // of a pixel: two measurements of the same place rarely agree to the last decimal.
    let at: { w: number; x: number } | null = null;
    const place = (instant: boolean) => {
      const active = box.querySelector<HTMLElement>(activeSelector);
      if (!active) { el.style.opacity = "0"; at = null; return; }
      const b = box.getBoundingClientRect();
      const r = active.getBoundingClientRect();
      // Measured on screen but placed in the row's own pixels. The two differ wherever the row is drawn at another
      // size: Committees shows at 90%, a sidebar card at 90% or 112% of that, and a panel or card that is still
      // growing into place is a few per cent small for a moment. So the row's size on screen is divided by its own
      // size, to the fraction of a pixel: rounding either one, or taking a few per cent as "no difference", leaves the
      // pill short of the button it is under, by more the further along the row the button is.
      const k = scaleOf(box, b.width);
      const w = r.width / k;
      const x = (r.left - b.left) / k + box.scrollLeft;
      if (instant && at && Math.abs(at.w - w) < 0.34 && Math.abs(at.x - x) < 0.34) return;
      at = { w, x };
      // A pill that was hidden (nothing active in this row) is put in place at once and then fades in, rather than
      // sliding in from the left edge.
      const reveal = el.style.opacity === "0";
      if (instant || reveal) el.style.transition = "none";
      el.style.width = `${w}px`;
      el.style.transform = `translateX(${x}px)`;
      if (instant || reveal) { void el.offsetWidth; el.style.transition = ""; }
      el.style.opacity = "1";
    };

    place(!placed.current);
    placed.current = true;
    const refit = () => place(true);
    window.addEventListener("resize", refit);
    document.fonts?.ready.then(refit);
    // The row and everything in it are watched: a tab can change width after the first paint (a count loads in, a
    // hidden panel is shown), the row itself can (the sidebar is dragged wider), and a tab can be added or taken away
    // beside the open one (Room appears when delegates' devices are turned on), which moves it without resizing it.
    const ro = new ResizeObserver(refit);
    const watch = () => { ro.disconnect(); ro.observe(box); box.querySelectorAll(":scope > *").forEach((child) => child !== el && ro.observe(child)); };
    watch();
    const mo = new MutationObserver(() => { watch(); refit(); });
    mo.observe(box, { childList: true });
    // Something around the row has finished moving or growing into place (a panel opening, a card settling): measure
    // again now that it is still. The pill's own slide ends inside the row, not around it, and is not one of these.
    const settled = (e: Event) => { const t = e.target; if (t instanceof Node && t !== box && t.contains(box)) refit(); };
    document.addEventListener("transitionend", settled, true);
    document.addEventListener("animationend", settled, true);
    return () => {
      window.removeEventListener("resize", refit); ro.disconnect(); mo.disconnect();
      document.removeEventListener("transitionend", settled, true); document.removeEventListener("animationend", settled, true);
    };
  }, [container, activeSelector, dep]);

  return pill;
}

/** How many screen pixels one of the row's own pixels takes, across the row: 1 unless the row is zoomed or scaled. */
function scaleOf(box: HTMLElement, onScreen: number): number {
  const whole = box.offsetWidth; // the row's own width, to the nearest pixel
  if (!whole || !onScreen) return 1;
  const rough = onScreen / whole;
  // The same width with its fraction, from the row's computed style.
  const cs = getComputedStyle(box);
  const px = (v: string) => parseFloat(v) || 0;
  const inner = parseFloat(cs.width);
  const exact = cs.boxSizing === "border-box" ? inner : inner + px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
  // Used only where it agrees with the rounded width (within the pixel the rounding can account for); otherwise the
  // style isn't giving this row's width in its own pixels in this browser, and the rounded one is used.
  return Number.isFinite(exact) && Math.abs(exact - whole) <= 1 ? onScreen / exact : rough;
}
