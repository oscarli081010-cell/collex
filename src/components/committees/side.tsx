"use client";

import { useEffect, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import s from "../Chambers.module.css";
import Flag from "../Flag";
import { type Act, SIDE } from "./shared";
import { Lists, AddToList, listHeading, AmendmentForm, AmendmentQueue, DecidedAmendments } from "./amendments";
import { Motions, Documents } from "./motions";

export type SidePanel = "list" | "amend" | "motions" | "docs";

/* Under the stage, one after the other as before: the speakers' list, the amendments, the motions and the resolutions,
   whichever this step has open. Each has an id the column beside the stage can jump to. */
export function Sections({ c, act, show }: { c: Chamber; act: Act; show: Record<SidePanel, boolean> }) {
  const opened = c.step !== "welcome" && c.step !== "roll";
  return (
    <>
      {show.list && <div id="sec-list" className={s.section}><Lists c={c} act={act} /></div>}
      {show.amend && (
        <div id="sec-amend" className={s.section}>
          <div className={s.pair}><AmendmentForm c={c} act={act} /><AmendmentQueue c={c} act={act} /></div>
        </div>
      )}
      {show.motions && <div id="sec-motions" className={s.section}><Motions c={c} act={act} /></div>}
      {show.docs && <div id="sec-docs" className={s.section}><Documents c={c} act={act} /></div>}
      {opened && <DecidedAmendments c={c} />}
    </>
  );
}

/* The column beside the stage, which the chair fills with what they reach for most. Adding to the speakers' list and
   jumping down the page are there to begin with; the choice is kept in this browser. */
type Widget = "add" | "jump" | "next" | "attend";
const WIDGETS: { id: Widget; label: string }[] = [
  { id: "add", label: "Add to Speakers’ List" },
  { id: "jump", label: "Jump To" },
  { id: "next", label: "Next Up" },
  { id: "attend", label: "Attendance" },
];
const KEY = "collex:console-side";
const DEFAULT: Widget[] = ["add", "jump"];

function load(): Widget[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(v)) return WIDGETS.map((w) => w.id).filter((id) => v.includes(id));
  } catch { /* nothing kept, or storage is off */ }
  return DEFAULT;
}

const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: smooth() });

export function Side({ c, act, show }: { c: Chamber; act: Act; show: Record<SidePanel, boolean> }) {
  // The console is drawn only once a committee has loaded in the browser, so the saved choice can be read straight away.
  const [on, setOn] = useState<Widget[]>(() => (typeof window === "undefined" ? DEFAULT : load()));
  const [edit, setEdit] = useState(false);
  const toggle = (id: Widget) => setOn((cur) => {
    const next = WIDGETS.map((w) => w.id).filter((w) => (w === id ? !cur.includes(w) : cur.includes(w)));
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* kept for this visit only */ }
    return next;
  });

  // "Add States to Speakers' List" on the stage: the quickest picker in reach, ready to type into.
  useEffect(() => {
    const toList = () => {
      const quick = document.getElementById("ch-add-side");
      const el = quick && quick.offsetParent ? quick : document.getElementById("ch-add");
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: smooth() });
      el.focus({ preventScroll: true });
    };
    const toMotion = () => go("sec-motions");
    window.addEventListener("chambers:list", toList);
    window.addEventListener("chambers:motion", toMotion);
    return () => { window.removeEventListener("chambers:list", toList); window.removeEventListener("chambers:motion", toMotion); };
  }, []);

  const opened = c.step !== "welcome" && c.step !== "roll";
  const jumps: { id: string; label: string; n?: number }[] = [
    { id: "chv-panel-manage", label: "The Floor" },
    ...(show.list ? [{ id: "sec-list", label: listHeading(c), n: c.debate.list.length }] : []),
    ...(show.amend ? [{ id: "sec-amend", label: "Amendments", n: ch.waitingAmendments(c).length }] : []),
    ...(show.motions ? [{ id: "sec-motions", label: "Motions", n: c.tr ? ch.waitingMotions(c).length : 0 }] : []),
    ...(show.docs ? [{ id: "sec-docs", label: "Resolutions", n: c.tr ? c.tr.docs.filter((d) => !d.result).length : 0 }] : []),
    ...(opened ? [{ id: "sec-attend", label: "Attendance" }] : []),
  ];
  const queue = ch.speakingOrder(c).slice(0, 3);
  const n = ch.rollCount(c);

  return (
    <aside className={s.sideRail} aria-label="Quick tools">
      {on.includes("add") && (
        <section className={`panel ${s.widget}`} aria-labelledby="w-add">
          <h2 id="w-add" className={s.wTitle}>{show.list ? `Add to ${listHeading(c)}` : "Add to Speakers’ List"}</h2>
          {show.list
            ? <AddToList c={c} act={act} id="ch-add-side" compact />
            : <p className={s.wNone}>{c.step === "vote" || c.step === "closed" || c.step === "ended" ? "No list during the vote" : "A list opens with the debate"}</p>}
        </section>
      )}
      {on.includes("next") && (
        <section className={`panel ${s.widget}`} aria-labelledby="w-next">
          <h2 id="w-next" className={s.wTitle}>Next Up</h2>
          {queue.length
            ? <ol className={s.wQueue}>{queue.map((x, i) => {
                const d = c.delegates.find((y) => y.id === x.id);
                return <li key={`${x.id}-${i}`}><Flag name={d?.name ?? ""} /><span>{d?.name ?? "Unknown"}</span>{ch.sided(c) && <em data-side={x.side}>{SIDE[x.side]}</em>}</li>;
              })}</ol>
            : <p className={s.wNone}>No one on the list</p>}
        </section>
      )}
      {on.includes("attend") && opened && (
        <section className={`panel ${s.widget}`} aria-labelledby="w-att">
          <h2 id="w-att" className={s.wTitle}>Attendance</h2>
          <dl className={s.wCounts}>
            <div data-tone="ok"><dt>Present &amp; Voting</dt><dd className="num">{n.voting}</dd></div>
            <div data-tone="accent"><dt>Present</dt><dd className="num">{n.present}</dd></div>
            <div data-tone="danger"><dt>Absent</dt><dd className="num">{n.absent}</dd></div>
          </dl>
        </section>
      )}
      {on.includes("jump") && (
        <nav className={`panel ${s.widget}`} aria-labelledby="w-jump">
          <h2 id="w-jump" className={s.wTitle}>Jump To</h2>
          <ul className={s.wJump}>
            {jumps.map((j) => <li key={j.id}><button type="button" onClick={() => go(j.id)}><span>{j.label}</span>{!!j.n && <b className="num">{j.n}</b>}</button></li>)}
          </ul>
        </nav>
      )}
      <div className={s.wEdit}>
        <button type="button" className="button secondary sm" aria-expanded={edit} aria-controls="w-pick" onClick={() => setEdit((v) => !v)}>{edit ? "Done" : "Customise"}</button>
        {edit && (
          <fieldset id="w-pick" className={s.wPick}>
            <legend className="sr-only">Show in this column</legend>
            {WIDGETS.map((w) => (
              <label key={w.id}><input type="checkbox" checked={on.includes(w.id)} onChange={() => toggle(w.id)} /> {w.label}</label>
            ))}
          </fieldset>
        )}
      </div>
    </aside>
  );
}
