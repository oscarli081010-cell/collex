"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber, Side } from "@/lib/chamber";
import { merge3, moveCaret } from "@/lib/noteText";
import { RichText, type RichHandle } from "./rich";
import { usePill } from "../usePill";
import { Why } from "../RoomChair";
import Flag from "../Flag";
import s from "../Chambers.module.css";

const svg = (d: React.ReactNode) => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
export const MONITOR = svg(<><rect x="1.8" y="2.5" width="12.4" height="8.5" rx="1.6" /><path d="M5.5 13.5h5M8 11v2.5" /></>);
export const SLIDERS = svg(<><path d="M2.5 4.5h6.5M12 4.5h1.5M2.5 11.5h1.5M7 11.5h6.5" /><circle cx="10.5" cy="4.5" r="1.6" /><circle cx="5.5" cy="11.5" r="1.6" /></>);
export const COPY = svg(<><rect x="5.5" y="5.5" width="8" height="8" rx="1.6" /><path d="M10.5 3.5V3a1 1 0 00-1-1H3.5a1 1 0 00-1 1v6a1 1 0 001 1H4" /></>);
const BACK = svg(<path d="M6.5 3L2.5 7l4 4M2.5 7H10a3.5 3.5 0 010 7H7" />);
export const LEFT = svg(<path d="M7 3.5L2.5 8 7 12.5M2.5 8h11" />);
export const BAR = svg(<><rect x="1.8" y="2.5" width="12.4" height="11" rx="1.6" /><path d="M1.8 6h12.4" /></>); // the site's bar across the top of the page
export const STACK = svg(<><rect x="2.5" y="6" width="11" height="7.5" rx="1.6" /><path d="M4 3.8h8M5.5 1.8h5" /></>);
export const SWAP = svg(<path d="M3 5.5h9.5M10 3l2.5 2.5L10 8M13 10.5H3.5M6 8l-2.5 2.5L6 13" />);

// The time left, redrawn a few times a second while a timer is running and not at all otherwise.
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => ch.now());
  useEffect(() => {
    setNow(ch.now());
    if (!active) return;
    const t = setInterval(() => setNow(ch.now()), 200);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export const uid = () => crypto.randomUUID();

// A short two-note chime when a speaker's time is up. It is this device's own setting, on unless the chair turns it off.
export const SOUND_KEY = "collex:chamber-sound";
export const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; } };
let audio: AudioContext | null = null;
export function chime(force = false) {
  if (!force && !soundOn()) return;
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    if (ctx.state === "suspended") void ctx.resume();
    [[880, 0], [660, 0.22]].forEach(([hz, at]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.45);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.5);
    });
  } catch { /* no sound on this device */ }
}
export const SIDE: Record<Side, string> = { for: "In Favour", against: "Against" };
/** The key that does what this button does (Space, N, E, Y), shown beside its words. Screen readers get it from aria-keyshortcuts. */
export const KEYHINTS = "collex:console-keys"; // "off" hides the keys beside the stage's buttons
export const RAIL_SIDE = "collex:console-rail"; // "left" puts the navy column on the console's left (it is on the right otherwise)
export const Kbd = ({ k }: { k: string }) => <kbd className={s.kbd} aria-hidden="true">{k}</kbd>;
export type Act = (fn: (x: Chamber) => Chamber, track?: boolean) => Promise<boolean> | void;
// Who this chair is, and the console's toast, for Back: a chair's Back only takes back their own step.
// Redo: each Back keeps the committee as it stood before it, with where Back left it, until something else happens.
export type Redo = { saved: Chamber; key: string };
export const BackCtx = createContext<{ me: () => string | undefined; say: (t: string) => void; redo: { current: Redo[] } }>({ me: () => undefined, say: () => {}, redo: { current: [] } });
/** Back one step, kept for Redo. */
export const backAct = (act: Act, me: () => string | undefined, redo: { current: Redo[] }) => act((x) => {
  const y = ch.goBack(x, ch.now(), me());
  if (y !== x) { const key = ch.redoKey(y); redo.current = [...redo.current.filter((r) => r.key !== key).slice(-49), { saved: x, key }]; }
  return y;
}, false);
/** The step Redo would put back, if nothing has happened since Back. */
export const redoFor = (c: Chamber, redo: { current: Redo[] }) => { const k = ch.redoKey(c); return redo.current.find((r) => r.key === k) ?? null; };
export const forwardAct = (act: Act, redo: { current: Redo[] }) => act((x) => {
  const r = redoFor(x, redo);
  if (!r) return x;
  redo.current = redo.current.filter((q) => q !== r);
  return ch.goForward(x, r.saved, r.key, ch.now());
}, false);
const FWD = svg(<path d="M9.5 3l4 4-4 4M13.5 7H6a3.5 3.5 0 000 7h3" />);

// A length of time as minutes and seconds. `value` is the total in seconds; `onChange` hears the total (null when both
// boxes are empty) and whether it is allowed. The boxes only follow `value` when it changes from outside.
export function Duration({ id, label, value, onChange, min, max, optional }: {
  id: string; label: string; value: number | null; onChange: (secs: number | null, ok: boolean) => void; min: number; max: number; optional?: boolean;
}) {
  const split = (v: number | null) => (v === null ? ["", ""] : [String(Math.floor(v / 60)), String(v % 60)]);
  const [m, setM] = useState(split(value)[0]);
  const [sec, setSec] = useState(split(value)[1]);
  const total = (a: string, b: string) => (a.trim() === "" && b.trim() === "" ? null : Number(a || 0) * 60 + Number(b || 0));
  const last = useRef(value);
  useEffect(() => {
    if (value === last.current) return;
    last.current = value;
    if (total(m, sec) !== value) { const [a, b] = split(value); setM(a); setSec(b); }
  });
  const report = (a: string, b: string) => {
    const t = total(a, b);
    const ok = t === null ? !!optional : Number.isInteger(t) && t >= min && t <= max;
    if (ok) last.current = t;
    onChange(t, ok);
  };
  const t = total(m, sec);
  const bad = t === null ? !optional : !(Number.isInteger(t) && t >= min && t <= max);
  return (
    <div className="field" role="group" aria-labelledby={`${id}-l`}>
      <span id={`${id}-l`}>{label}</span>
      <div className={s.dur}>
        <input id={`${id}-m`} className="control" inputMode="numeric" value={m} aria-label={`${label}, minutes`} aria-invalid={bad} placeholder="0"
          onChange={(e) => { setM(e.target.value); report(e.target.value, sec); }} />
        <span aria-hidden="true">min</span>
        <input id={`${id}-s`} className="control" inputMode="numeric" value={sec} aria-label={`${label}, seconds`} aria-invalid={bad} placeholder="0"
          onChange={(e) => { setSec(e.target.value); report(m, e.target.value); }} />
        <span aria-hidden="true">sec</span>
      </div>
    </div>
  );
}

/* One step back: the last thing the chair did is undone. It lives in the panel it acts on, as an arrow. */
export function Undo({ c, act }: { c: Chamber; act: Act }) {
  const { me, say, redo } = useContext(BackCtx);
  const can = ch.canGoBack(c);
  const what = ch.backWhat(c);
  const others = can && ch.backIsOthers(c, me());
  const label = !can ? "Nothing to go back to yet" : others ? ch.BACK_OTHERS : what ? `Back: undo ${what}` : "Back one step";
  const fwd = redoFor(c, redo);
  const fwdWhat = fwd ? ch.backWhat(fwd.saved) : null;
  const back = async () => {
    // Another chair's step is never taken back (and if one arrives just before this click, goBack does nothing).
    if (ch.backIsOthers(c, me())) { say(ch.BACK_OTHERS); return; }
    await backAct(act, me, redo);
  };
  return (
    <span className={s.undoPair}>
      <span className={`tip ${s.undo}`} data-tip={`${label} (Ctrl or ⌘ Z)`} data-tip-align="start">
        <button type="button" className="button secondary" aria-keyshortcuts="Control+Z Meta+Z" disabled={!can} onClick={() => void back()}>{BACK}<span>Undo</span></button>
      </span>
      <span className={`tip ${s.undo}`} data-tip={`${fwd ? (fwdWhat ? `Redo ${fwdWhat}` : "Redo the step undone") : "Nothing to redo"} (Ctrl or ⌘ Shift Z)`} data-tip-align="start">
        <button type="button" className="button secondary" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" disabled={!fwd} onClick={() => void forwardAct(act, redo)}><span>Redo</span>{FWD}</button>
      </span>
    </span>
  );
}

/** The console's stage: one card, the same at every step, with its parts always in the same places. On the left, a line
 *  for the chips (kept even when empty), the title, the line under it and the step's own content (the timer, a count, a
 *  choice to make). On the right, the next move at the top, in navy, and the other moves under it. Along the foot, Back
 *  in the corner, then the time bar and the nudges. The card keeps its size from step to step; only what is in it
 *  changes, with a short fade. `view` names what the stage is showing, so the fade runs when that changes, and not when
 *  a clock ticks or a count goes up. */
export function Stage({ c, act, view, label, labelledBy, chips, title, titleText, sub, body, primary, more, foot, up, as = "section", onSubmit }: {
  c: Chamber; act: Act; view: string; label?: string; labelledBy?: string; chips?: React.ReactNode; title: React.ReactNode; titleText?: string; sub?: React.ReactNode;
  body?: React.ReactNode; primary?: React.ReactNode; more?: React.ReactNode; foot?: React.ReactNode; up?: boolean; as?: "section" | "form"; onSubmit?: (e: React.FormEvent) => void;
}) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.querySelectorAll<HTMLElement>(":scope > [data-swap]").forEach((n) => n.animate(
      [{ opacity: 0, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }],
      { duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    ));
  }, [view]);
  // A key for every move on the stage: Enter for the navy one, whatever it is, and 1 to 9 down the rest, unless a
  // button already has its own letter (Space, N, E, Y, R). Set after every render, since the buttons change with the step.
  const acts = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = acts.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>("[data-hk]").forEach((b) => {
      if (b.dataset.hkAria !== undefined) b.removeAttribute("aria-keyshortcuts");
      delete b.dataset.hk; delete b.dataset.hkAria;
    });
    const give = (b: HTMLElement, k: string) => {
      b.dataset.hk = k;
      if (!b.hasAttribute("aria-keyshortcuts")) { b.setAttribute("aria-keyshortcuts", k); b.dataset.hkAria = ""; }
    };
    const top = el.querySelector<HTMLElement>("[data-primary] button");
    if (top) give(top, "Enter");
    let n = 0;
    el.querySelectorAll<HTMLElement>("button").forEach((b) => {
      if (n >= 9 || b.closest("[data-primary], [role=group], [data-nokey]") || b.hasAttribute("aria-keyshortcuts")) return;
      give(b, String(++n));
    });
  });
  // The stage is one fixed height, so what it shows must fit inside it and never run over the Undo bar: when it would, it
  // tightens a step at a time (an amendment's words to fewer lines, then a smaller title, then a smaller clock) until it fits; the title is kept to one line.
  const main = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current as HTMLElement | null, m = main.current;
    if (!el || !m) return;
    const fit = () => {
      const h = head.current;
      if (h) { h.style.fontSize = ""; h.style.whiteSpace = "nowrap"; }
      let lv = 0;
      el.dataset.fit = "0";
      while (m.scrollHeight > m.clientHeight + 1 && lv < 3) el.dataset.fit = String(++lv);
      // The title is one line: a long one (a long state's name, a long motion) is made smaller to fit across.
      // So is every button beside it: a long label ("Vote on Whether to Debate It") in a narrow column steps down a little.
      // Its words are measured themselves (not the key hint), since they can run under the hint without overflowing.
      const words = (x: HTMLElement) => {
        const r = document.createRange(), walk = document.createTreeWalker(x, NodeFilter.SHOW_TEXT);
        let w = 0;
        for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement?.closest("kbd")) { r.selectNodeContents(n); w += r.getBoundingClientRect().width; }
        return w / (x.offsetWidth ? x.getBoundingClientRect().width / x.offsetWidth : 1); // in the page's own pixels, under any zoom
      };
      acts.current?.querySelectorAll<HTMLElement>(".button").forEach((x) => {
        x.style.fontSize = ""; x.style.whiteSpace = "nowrap";
        const cs = getComputedStyle(x), room = x.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), w = words(x);
        if (w <= room + 0.5) return;
        x.style.fontSize = `${Math.max(12.5, parseFloat(cs.fontSize) * (room / w) * 0.97)}px`;
        if (words(x) > room + 0.5) x.style.whiteSpace = "";
      });
      if (h && h.scrollWidth > h.clientWidth + 1) {
        h.style.fontSize = `${Math.max(24, parseFloat(getComputedStyle(h).fontSize) * (h.clientWidth / h.scrollWidth) * 0.97)}px`;
        if (h.scrollWidth > h.clientWidth + 1) h.style.whiteSpace = ""; // too long even small: it wraps rather than being cut off
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(m);
    return () => ro.disconnect();
  });
  // A tag that only repeats the title ("Closing Speeches" over "Closing speeches", "Vote" over "Roll Call Vote") is hidden.
  const chipBox = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const box = chipBox.current, h = head.current;
    if (!box || !h) return;
    const norm = (t: string) => ` ${t.toLowerCase().replace(/[’'.:,]/g, "").replace(/\s+/g, " ").trim()} `;
    const said = norm(h.textContent ?? "");
    for (const el of Array.from(box.children) as HTMLElement[]) {
      const t = norm(el.textContent ?? "").trimEnd();
      if (t.trim() && said.includes(t)) el.dataset.same = ""; else delete el.dataset.same;
    }
  });
  const long = (typeof title === "string" ? title : titleText ?? "").length > 24;
  const Tag = as;
  return (
    <Tag ref={box as React.RefObject<HTMLFormElement & HTMLElement>} id="ch-stage" className={`panel ${s.stage}`} data-stage={view} data-up={up || undefined}
      aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy} onSubmit={onSubmit}>
      <div ref={main} className={s.stageMain} data-swap>
        <div ref={chipBox} className={s.stageChips}>{chips}</div>
        <h2 ref={head} id={labelledBy} className={`serif ${s.stageTitle}`} data-long={long || undefined}>{title}</h2>
        {sub ? <p className={s.stageSub}>{sub}</p> : null}
        {body}
      </div>
      <div ref={acts} className={s.stageActions} data-swap>
        {primary ? <div className={s.stagePrimary} data-primary>{primary}</div> : null}
        {more}
      </div>
      <div className={s.stageFoot}>
        <Undo c={c} act={act} />
        {foot}
      </div>
    </Tag>
  );
}

// Two or three choices in one pill, with a highlight that slides to the one picked like every other tab control on the site.
export function Seg<T extends string>({ items, value, onPick, label, className, disabled }: {
  items: { id: T; label: string; off?: boolean; why?: string }[]; value: T | null | undefined; onPick: (id: T) => void; label: string; className?: string; disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pill = usePill(box, '[aria-pressed="true"]', value ?? "");
  return (
    <div ref={box} className={`${s.seg3} ${className ?? ""}`} role="group" aria-label={label}>
      <span ref={pill} className={`t-pill ${s.segPill}`} aria-hidden="true" />
      {items.map((i) => {
        const b = <button key={i.id} type="button" data-v={i.id} aria-pressed={value === i.id} disabled={disabled || i.off} onClick={() => onPick(i.id)}>{i.label}</button>;
        return i.off && i.why && !disabled ? <Why key={i.id} why={i.why}>{b}</Why> : b;
      })}
    </div>
  );
}

export function SideSwitch({ side, setSide }: { side: Side; setSide: (s: Side) => void }) {
  return <Seg label="Side" value={side} onPick={setSide} className={s.sideSeg} items={[{ id: "for", label: SIDE.for }, { id: "against", label: SIDE.against }]} />;
}

/* Figures, the same everywhere: a big number over its label, and a bar of how they split. */
type Stat = { label: string; value: number; tone?: "ok" | "bad" | "warn" | "accent" | "none" };
export function Stats({ items, bar, label, grid }: { items: Stat[]; bar?: boolean; label: string; grid?: boolean }) {
  const total = items.reduce((n, i) => n + i.value, 0);
  return (
    <div className={s.statsBox} data-grid={grid || undefined}>
      <ul className={s.stats} aria-label={label}>
        {items.map((i) => <li key={i.label} className={s.stat} data-tone={i.tone}><b className="num">{i.value}</b><span>{i.label}</span></li>)}
      </ul>
      {bar && total > 0 && <div className={s.statBar} aria-hidden="true">{items.filter((i) => i.value > 0).map((i) => <i key={i.label} data-tone={i.tone} style={{ flex: i.value }} />)}</div>}
    </div>
  );
}

/** The tag and the grip at the top right of a queued card, the same on an amendment and a motion: the card is dragged by it. */
export function CardSide({ next, tag, grip }: { next?: boolean; tag?: string; grip?: React.ButtonHTMLAttributes<HTMLButtonElement> }) {
  return (
    <span className={s.cardSide}>
      {next && <span className={s.nextTag}>{tag ?? "Next"}</span>}
      {grip && <button {...grip} />}
    </span>
  );
}

/** Applies a one-step move `|to - from|` times, so a drag across several places lands in one change. */
export const steps = <T,>(x: T, from: number, to: number, one: (y: T, by: -1 | 1) => T): T => {
  let y = x;
  for (let k = 0; k < Math.abs(to - from); k++) y = one(y, to > from ? 1 : -1);
  return y;
};

/** Whether a state's name answers what the chair typed to find it: any part of the name, or its usual short form ("USA"). */
export const findsState = (name: string, q: string) => {
  const k = q.trim().toLowerCase();
  return !k || name.toLowerCase().includes(k) || ch.shortName(name).toLowerCase().includes(k);
};

/** A stage button that names a state in one go: press it, type a few letters, and pick (Enter takes the first match).
 *  Choosing calls `onPick` straight away, so there is no separate button to press afterwards. */
export function PickState({ id, label, states, onPick, primary, hint = "Type a state" }: {
  id: string; label: string; states: { id: string; name: string }[]; onPick: (id: string) => void; primary?: boolean; hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const found = states.filter((d) => findsState(d.name, q));
  const at = Math.min(hi, Math.max(0, found.length - 1));
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const shut = () => { setOpen(false); setQ(""); setHi(0); };
  const pick = (who: string) => { shut(); onPick(who); };
  return (
    <div ref={box} className={s.pickState}>
      <Why why={!states.length && "No state can be chosen"}>
        <button type="button" className={primary ? "button" : "button secondary"} disabled={!states.length} aria-expanded={open} aria-controls={`${id}-pop`}
          onClick={() => (open ? shut() : setOpen(true))}>{label}</button>
      </Why>
      {open && (
        <div id={`${id}-pop`} className={s.pickPop} data-nokey>
          <input autoFocus className="control" role="combobox" aria-label={label} aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list"
            aria-activedescendant={found[at] ? `${id}-o-${found[at].id}` : undefined} placeholder={hint} value={q}
            onChange={(e) => { setQ(e.target.value); setHi(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setHi(Math.min(at + 1, found.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setHi(Math.max(at - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (found[at]) pick(found[at].id); }
              else if (e.key === "Escape") { e.preventDefault(); shut(); }
            }} />
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {found.length ? found.map((d, i) => (
              <li key={d.id} id={`${id}-o-${d.id}`} role="option" aria-selected={i === at}>
                <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHi(i)} onClick={() => pick(d.id)}><Flag name={d.name} />{d.name}</button>
              </li>
            )) : <li className={s.signNone}>No state by that name</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/** What the chairs write about one state, in a box that saves itself. There are two kinds, and they never mix:
 *  - `private` (the default): the chairs' Private Notes, written while the state has the floor, from the attendance
 *    list, or in Analytics. They are never released to the delegate and never leave the chairs.
 *  - `feedback`: the Feedback for the Delegate, which the delegate reads once the marks are released. Only in Analytics.
 *  The box saves a moment after the typing stops, and at once when it is left or goes away (the next speaker is called
 *  mid-word), always for the state it was written for: give it `key={who}`. While the chair has words not yet saved the
 *  box takes in what another chair saves as it arrives, each chair's words where they were typed, so two chairs writing
 *  on the same state at the same moment lose nothing and never see a line twice. Typing here never works the console's keys: they
 *  are off in every text box. */
export function NoteBox({ c, act, who, id, kind = "private", label, hint, rows = 3 }: { c: Chamber; act: Act; who: string; id: string; kind?: "private" | "feedback"; label?: string; hint?: string; rows?: number }) {
  const feedback = kind === "feedback";
  const value = feedback ? ch.scoreOf(c, who).note : ch.memoOf(c, who);
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState<"" | "saving" | "saved">("");
  const base = useRef(value); // what the writing was when the words not yet saved were begun
  const unsent = useRef<string | null>(null);
  const actRef = useRef(act);
  useEffect(() => { actRef.current = act; });
  // The writing as it now stands (this chair's own save, another chair's, the other box for it) shows here at once. Words
  // of this chair's not yet saved stay, each where it was typed, and the caret stays with the chair.
  const box = useRef<HTMLTextAreaElement>(null);
  // Private notes are written in a box with bold, bullets and the rest (rich.tsx). It holds the same string, and gives
  // and takes the caret as places in that string, so everything here is the same for both boxes. If that box ever
  // fails it steps aside for the plain one, with every word kept.
  const richBox = useRef<RichHandle>(null);
  const [plainOnly, setPlainOnly] = useState(false);
  const [refused, setRefused] = useState(false); // something typed or pasted was turned away because it would not fit
  const rich = !feedback && !plainOnly;
  const caret = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (value === base.current) return;
    const was = unsent.current ?? base.current;
    const now = unsent.current === null ? value : merge3(base.current, unsent.current, value);
    const el = box.current;
    const at: [number, number] | null = richBox.current ? richBox.current.sel() : el && document.activeElement === el ? [el.selectionStart, el.selectionEnd] : null;
    if (at && now !== was) caret.current = [moveCaret(was, now, at[0]), moveCaret(was, now, at[1])];
    base.current = value;
    unsent.current = now === value ? null : now;
    setText(now);
  }, [value]);
  useLayoutEffect(() => {
    const at = caret.current;
    caret.current = null;
    if (!at) return;
    if (richBox.current) richBox.current.setSel(at[0], at[1]);
    else box.current?.setSelectionRange(at[0], at[1]);
  }, [text]);
  const live = useRef(true);
  const flush = () => {
    const t = unsent.current;
    if (t === null) return;
    unsent.current = null;
    const from = base.current;
    base.current = t;
    const sent = actRef.current((x) => (feedback ? ch.editNote(x, who, from, t) : ch.editMemo(x, who, from, t)), false);
    void Promise.resolve(sent).then(() => { if (live.current && unsent.current === null) setSaved("saved"); });
  };
  useEffect(() => {
    if (unsent.current === null) return;
    const t = setTimeout(flush, 500);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    live.current = true;
    const hidden = () => { if (document.visibilityState === "hidden") flush(); }; // the tab is put away or closed mid-word
    document.addEventListener("visibilitychange", hidden);
    return () => { live.current = false; document.removeEventListener("visibilitychange", hidden); flush(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Feedback is 400 characters, as the released copy is. Private notes have room for the longest this committee allows;
  // ones already longer than that are never cut, they only can't grow.
  const max = feedback ? ch.FEEDBACK_MAX : Math.max(ch.noteLimit(c), value.length);
  const heading = label ?? (feedback ? "Feedback for the Delegate" : `Notes on ${ch.nameOf(c, who)}`);
  const status = <span className={s.noteSaved} role="status">{saved === "saving" ? "Saving…" : saved === "saved" ? "Saved" : ""}</span>;
  const typed = (t: string) => { unsent.current = t; setText(t); setSaved("saving"); setRefused(false); };
  return (
    <div className={`field ${s.noteBox}`}>
      {rich ? (
        <RichText ref={richBox} id={id} value={text} max={max} placeholder="What stood out" label={heading} status={status} onChange={typed} onBlur={flush} onBroken={() => setPlainOnly(true)} onFull={() => setRefused(true)} />
      ) : (<>
        <label htmlFor={id}>{heading}{status}</label>
        <textarea ref={box} id={id} className="control" rows={rows} value={text} maxLength={max} placeholder={feedback ? "What they did well, and what to work on" : "What stood out"}
          onChange={(e) => typed(e.target.value)}
          onBlur={flush} />
      </>)}
      {(text.length >= max || refused) && <p className={s.hint} role="status" data-tone="warn">{feedback ? "This feedback is full." : "These notes are full."}</p>}
      {hint && <p className={s.hint}>{hint}</p>}
    </div>
  );
}
