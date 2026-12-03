"use client";

import { useEffect, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import s from "../Chambers.module.css";
import Flag from "../Flag";
import { type Act, SIDE } from "./shared";
import IconButton, { ICONS } from "../IconButton";
import { Lists, AddToList, listHeading, AmendmentForm, AmendmentQueue, DecidedAmendments, HOW } from "./amendments";
import { Motions, Documents } from "./motions";
import { chairTip } from "@/lib/tips";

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

/* The column beside the stage, which the chair fills with what they reach for most: adding to the speakers' list, the
   list itself in the order it will be called, the amendments waiting and a form to hand one in. The choice is kept in
   this browser. */
type Widget = "tips" | "jump" | "add" | "next" | "amends" | "amendAdd" | "attend";
const WIDGETS: { id: Widget; label: string }[] = [
  { id: "tips", label: "Chair\u2019s Script" },
  { id: "jump", label: "Jump To" },
  { id: "add", label: "Add to Speakers\u2019 List" },
  { id: "next", label: "Speakers\u2019 List" },
  { id: "amends", label: "Next Amendments" },
  { id: "amendAdd", label: "Add an Amendment" },
  { id: "attend", label: "Attendance" },
];
const KEY = "collex:console-side-3"; // a new name, so the column starts again from the new set rather than an old choice
const DEFAULT: Widget[] = ["tips", "jump", "add", "next", "amends", "amendAdd"];

// The order the chair has put the column in, every widget named once; kept apart from which are shown.
const ORDER_KEY = "collex:console-side-order";
function loadOrder(): Widget[] {
  const all = WIDGETS.map((w) => w.id);
  try {
    const v = JSON.parse(localStorage.getItem(ORDER_KEY) ?? "null");
    if (Array.isArray(v)) { const kept = v.filter((id): id is Widget => all.includes(id)); return [...kept, ...all.filter((id) => !kept.includes(id))]; }
  } catch { /* nothing kept, or storage is off */ }
  return all;
}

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
  const [placed, setPlaced] = useState<Widget[]>(() => (typeof window === "undefined" ? WIDGETS.map((w) => w.id) : loadOrder()));
  const move = (id: Widget, by: -1 | 1) => setPlaced((cur) => {
    const i = cur.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= cur.length) return cur;
    const next = [...cur]; [next[i], next[j]] = [next[j], next[i]];
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(next)); } catch { /* kept for this visit only */ }
    return next;
  });
  // Each widget takes its place in the column from the chair's order (the column is a flex box, so no markup moves).
  const at = (id: Widget) => ({ order: placed.indexOf(id) });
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
  const order = ch.speakingOrder(c);
  const sided = ch.sided(c);
  const live = c.amendments.find((a) => a.id === c.amend?.id);
  const waiting = ch.waitingAmendments(c);
  const amends = [...(live ? [live] : []), ...waiting];
  const n = ch.rollCount(c);
  const name = (id: string) => ch.nameOf(c, id);
  const tip = on.includes("tips") ? chairTip(c) : null;
  const jumps: [string, string][] = [
    ["ch-stage", "Stage"],
    ...(show.list ? [["sec-list", "Speakers\u2019 List"] as [string, string]] : []),
    ...(show.amend ? [["sec-amend", "Amendments"] as [string, string]] : []),
    ...(show.motions ? [["sec-motions", "Motions"] as [string, string]] : []),
    ...(show.docs ? [["sec-docs", "Resolutions"] as [string, string]] : []),
  ];

  return (
    <aside className={s.sideRail} aria-label="Quick tools">
      {/* What to read out now, and the one rule worth remembering at this point. */}
      {on.includes("tips") && (
        <section style={at("tips")} className={`panel ${s.widget}`} aria-labelledby="w-tip">
          <h2 id="w-tip" className={s.wTitle}>Chair&rsquo;s Script</h2>
          {tip?.parts
            ? <div className={s.tipParts}>{tip.parts.map((x, i) => ("say" in x ? <p key={i} className={s.tipSay}>{x.say}</p> : <p key={i} className={s.tipDo}>{x.do}</p>))}</div>
            : tip?.say && <p className={s.tipSay}>{tip.say}</p>}
          {!tip?.say && <p className={s.wNone}>Nothing to read out</p>}
        </section>
      )}
      {/* The column stays in view as the page scrolls, so these reach any part of the page from any other. */}
      {on.includes("jump") && jumps.length > 1 && (
        <nav style={at("jump")} className={`panel ${s.widget}`} aria-labelledby="w-jump">
          <h2 id="w-jump" className={s.wTitle}>Jump To</h2>
          <ul className={s.jump}>
            {jumps.map(([id, label]) => <li key={id}><a href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}>{label}</a></li>)}
          </ul>
        </nav>
      )}
      {on.includes("add") && (
        <section style={at("add")} className={`panel ${s.widget}`} aria-labelledby="w-add">
          <h2 id="w-add" className={s.wTitle}>{show.list ? `Add to ${listHeading(c)}` : "Add to Speakers\u2019 List"}</h2>
          {show.list
            ? <AddToList c={c} act={act} id="ch-add-side" compact />
            : <p className={s.wNone}>{c.step === "vote" || c.step === "closed" || c.step === "ended" ? "No list during the vote" : "A list opens with the debate"}</p>}
        </section>
      )}
      {on.includes("next") && show.list && (
        <section style={at("next")} className={`panel ${s.widget}`} aria-labelledby="w-next">
          <h2 id="w-next" className={s.wTitle}>{listHeading(c)}<span className={s.wCount}>{order.length}</span></h2>
          {order.length
            ? <ol className={s.wQueue}>{order.map((x, i) => (
                <li key={x.id} data-next={i === 0 || undefined}>
                  <span className={s.wNum}>{i + 1}</span>
                  <Flag name={name(x.id)} />
                  <span className={s.wName}>{name(x.id)}</span>
                  {(sided || x.stance) && <em data-side={x.side}>{SIDE[x.side]}</em>}
                </li>
              ))}</ol>
            : null}
        </section>
      )}
      {on.includes("amends") && show.amend && (
        <section style={at("amends")} className={`panel ${s.widget} ${s.wWide}`} aria-labelledby="w-amends">
          <h2 id="w-amends" className={s.wTitle}>Next Amendments<span className={s.wCount}>{amends.length}</span></h2>
          {amends.length
            ? <ol className={s.wAmends}>{amends.map((a, i) => (
                <li key={a.id} data-next={i === 0 || undefined}>
                  <span className={s.wAmTop}>
                    <Flag name={name(a.by)} />
                    <span className={s.wName}>{name(a.by)}{a.how && ` \u00B7 ${HOW[a.how]}`}{a.clause && ` \u00B7 ${a.clause}`}</span>
                    {a === live && <span className={s.liveTag}>Now</span>}
                  </span>
                  <span className={s.wAmText}>{a.text}</span>
                </li>
              ))}</ol>
            : <p className={s.wNone}>No amendments waiting</p>}
        </section>
      )}
      {on.includes("amendAdd") && show.amend && (
        <div style={at("amendAdd")} className={`${s.wForm} ${s.wWide}`}><AmendmentForm c={c} act={act} idp="w-am" /></div>
      )}
      {on.includes("attend") && opened && (
        <section style={at("attend")} className={`panel ${s.widget}`} aria-labelledby="w-att">
          <h2 id="w-att" className={s.wTitle}>Attendance</h2>
          <dl className={s.wCounts}>
            <div data-tone="ok"><dt>P &amp; V</dt><dd className="num">{n.voting}</dd></div>
            <div data-tone="accent"><dt>Present</dt><dd className="num">{n.present}</dd></div>
            <div data-tone="danger"><dt>Absent</dt><dd className="num">{n.absent}</dd></div>
          </dl>
        </section>
      )}
      <div className={s.wEdit}>
        {edit && (
          <div id="w-pick" role="group" aria-labelledby="w-pick-h" className={`panel ${s.widget} ${s.wPick}`}>
            <h2 id="w-pick-h" className={s.wTitle}>Show in This Column</h2>
            <div className={s.wPickRows}>
              {placed.map((id, i) => {
                const w = WIDGETS.find((x) => x.id === id)!;
                return (
                  <div key={id} className={s.wPickRow}>
                    <label><input type="checkbox" checked={on.includes(id)} onChange={() => toggle(id)} /><span>{w.label}</span></label>
                    <span className={s.wPickMove}>
                      <IconButton label={`Move ${w.label} up`} tip={i === 0 ? "Already first" : undefined} icon={ICONS.up} disabled={i === 0} onClick={() => move(id, -1)} />
                      <IconButton label={`Move ${w.label} down`} tip={i === placed.length - 1 ? "Already last" : undefined} icon={ICONS.down} disabled={i === placed.length - 1} onClick={() => move(id, 1)} />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <button type="button" className="button secondary block" aria-expanded={edit} aria-controls="w-pick" onClick={() => setEdit((v) => !v)}>{edit ? "Done" : "Customise"}</button>
      </div>
    </aside>
  );
}
