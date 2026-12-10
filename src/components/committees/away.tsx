"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import s from "../Chambers.module.css";
import { Seg } from "./shared";

/* The console hides itself when the chair has left it alone: after two minutes at most with no key, click or mouse movement
   the whole window is blurred, so a delegate walking past the chairs' table can't read the notes, the marks or what is
   coming next. Any touch brings it back. Nothing stops: the clock, the chimes, saving and the display in the room carry
   on as they were. How long it waits is kept in this browser, not with the committee, so each chair sets their own
   laptop. It is a curtain, not a lock: it keeps eyes off, it doesn't keep anyone out. */
const AWAY_KEY = "collex:console-away"; // minutes without a touch before the console is hidden; "0" is never
// Two minutes is the longest: a laptop that was kept at 5 or 10 minutes, the old choices, comes down to it.
export const AWAY_DEFAULT = 2;
const CHOICES = [0, 0.5, 1, 2] as const;
type Mins = (typeof CHOICES)[number];

const subs = new Set<() => void>();
const read = (): Mins => {
  try { const v = Number(localStorage.getItem(AWAY_KEY) ?? AWAY_DEFAULT); return (CHOICES as readonly number[]).includes(v) ? (v as Mins) : AWAY_DEFAULT; } catch { return AWAY_DEFAULT; }
};
const write = (v: Mins) => { try { localStorage.setItem(AWAY_KEY, String(v)); } catch { /* kept for this visit only */ } kept = v; subs.forEach((f) => f()); };
let kept: Mins | null = null;
const get = () => (kept ??= read());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const useAwayMins = () => useSyncExternalStore(subscribe, get, () => AWAY_DEFAULT as Mins);

/** Settings: how long the console waits before it hides, on this laptop. */
export function AwaySetting() {
  const mins = useAwayMins();
  return (
    <section className={`panel ${s.share}`} aria-labelledby="st-away">
      <h2 id="st-away" className={s.h2}>Hide the Screen When Away</h2>
      <Seg label="Hide the screen after" value={String(mins)} onPick={(v) => write(Number(v) as Mins)} className={s.sideSeg}
        items={CHOICES.map((m) => ({ id: String(m), label: m === 0 ? "Never" : m < 1 ? `${m * 60} sec` : `${m} min` }))} />
    </section>
  );
}

const TOUCHES = ["pointermove", "pointerdown", "wheel", "touchstart"] as const;

/** The curtain itself. Rendered once by the console. */
export function Away() {
  const mins = useAwayMins();
  const [away, setAway] = useState(false);
  const hidden = useRef(false);
  useEffect(() => {
    const show = (v: boolean) => { hidden.current = v; setAway(v); };
    if (!mins) { show(false); return; }
    let last = Date.now();
    let swallow = 0; // until when a click is the one that woke the console, not one meant for what was under the curtain
    const touch = (e: Event) => {
      last = Date.now();
      if (!hidden.current) return;
      if (e.type === "pointerdown" || e.type === "touchstart") swallow = last + 600;
      show(false);
    };
    // The key that wakes the console only wakes it: Space would start the clock and N would call the next speaker.
    // Heard on the window before anything else, and kept from everything else.
    const key = (e: KeyboardEvent) => {
      const was = hidden.current;
      touch(e);
      if (was) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    const click = (e: Event) => { if (Date.now() < swallow) { swallow = 0; e.preventDefault(); e.stopImmediatePropagation(); } };
    window.addEventListener("keydown", key, true);
    window.addEventListener("click", click, true);
    for (const t of TOUCHES) window.addEventListener(t, touch, { capture: true, passive: true });
    // Looked at every two seconds, and on coming back to the tab: a laptop opened again after a break is hidden at once.
    const check = () => { if (!hidden.current && Date.now() - last >= mins * 60_000) show(true); };
    const tick = setInterval(check, 2000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("click", click, true);
      for (const t of TOUCHES) window.removeEventListener(t, touch, { capture: true });
    };
  }, [mins]);
  if (!away) return null;
  return (
    <div className={s.away} role="status">
      <div className={s.awayCard}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3l18 18M10.6 5.2A9.9 9.9 0 0 1 12 5c5 0 8.5 4.2 9.5 7a12.300 12.300 0 0 1-2.700 3.900M6.200 6.300C4.300 7.700 3.100 9.600 2.500 12c1 2.800 4.500 7 9.500 7 1.500 0 2.900-.4 4.100-1M9.900 9.900a3 3 0 0 0 4.200 4.200" />
        </svg>
        <strong>Hidden while you&rsquo;re away</strong>
        <span>Move the mouse or press any key</span>
      </div>
    </div>
  );
}
