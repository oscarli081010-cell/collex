"use client";

import { useEffect, useRef } from "react";

// The glint on "every conference," plays by itself, once, as the words finish lighting up (at `at`, a share of the time
// the statement holds the screen), rather than following the scroll. Scrolling back above that point resets it, so it
// plays again the next time the words light up; arriving from below, where the words are already lit, it stays put.
export default function StatementGlint({ at }: { at: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const section = ref.current?.closest("section");
    if (!section) return;
    let frame = 0;
    let past: boolean | null = null;
    const check = () => {
      frame = 0;
      const r = section.getBoundingClientRect();
      const hold = r.height - window.innerHeight; // the "contain" stretch the words light over
      if (hold <= 0) return;
      const now = -r.top / hold >= at / 100;
      if (now === past) return;
      // Crossing forwards plays it; anything else (a first look already past it, or going back) shows the plain words.
      section.dataset.glint = past === false && now ? "play" : now ? "done" : "";
      past = now;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [at]);
  return <span ref={ref} hidden />;
}
