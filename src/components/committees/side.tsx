"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import s from "../Chambers.module.css";
import Flag from "../Flag";
import { type Act, SIDE, Seg } from "./shared";
import { useDragSort } from "../DragSort";
import { Lists, AddToList, listHeading, AmendmentForm, AmendmentQueue, DecidedAmendments, HOW } from "./amendments";
import { Motions, Documents } from "./motions";
import { chairTip } from "@/lib/tips";
import Select from "../Select";
import { Why } from "../RoomChair";
import { type Widget, WIDGETS, PRESET_ITEMS, useSideLayout } from "./sideStore";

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
   this browser (see sideStore), and Settings can change it too. */
const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: smooth() });

const PIN = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 2.5h4M7 2.5v4L4.5 9h7L9 6.5v-4M8 9v4.5" />
  </svg>
);

/** The cards to show, each one's place, a pin to keep it at the top, and whether empty cards step aside. */
export function SidePicker({ id, heading }: { id: string; heading?: ReactNode }) {
  const l = useSideLayout();
  const grip = useDragSort(l.move);
  return (
    <>
      {heading}
      <Seg label="Sidebar preset" value={l.preset} onPick={l.usePreset} items={PRESET_ITEMS} className={s.sideSeg} />
      <div className={s.wPickRows}>
      {l.order.map((w, i) => {
        const label = WIDGETS.find((x) => x.id === w)!.label;
        const pinned = l.pins.includes(w);
        return (
          <div key={w} className={s.wPickRow} data-sort-item="">
            <button {...grip(i, l.order.length, label)} />
            <label><input type="checkbox" checked={l.on.includes(w)} onChange={() => l.toggle(w)} /><span>{label}</span></label>
            <button type="button" className={s.wPin} aria-pressed={pinned} aria-label={`${pinned ? "Unpin" : "Pin"} ${label} ${pinned ? "from" : "to"} the top`}
              title={pinned ? "Pinned to the top" : "Pin to the top"} disabled={!l.on.includes(w)} onClick={() => l.pin(w)}>{PIN}</button>
          </div>
        );
      })}
      </div>
      <label className={`check ${s.wEmptyCheck}`} id={`${id}-empty`}>
        <input type="checkbox" checked={l.hideEmpty} onChange={(e) => l.setHideEmpty(e.target.checked)} />
        <span>Hide cards when they&rsquo;re empty</span>
      </label>
      <div className={s.wSizes}>
        <div className={s.wSize}>
          <span id={`${id}-size`}>Card Size</span>
          <Seg label="Card size" value={l.size} onPick={l.setSize} items={[{ id: "small", label: "Small" }, { id: "medium", label: "Medium" }, { id: "large", label: "Large" }]} />
        </div>
        <div className={s.wSize}>
          <span id={`${id}-width`}>Column Width</span>
          <Seg label="Column width" value={l.width} onPick={l.setWidth} items={[{ id: "narrow", label: "Narrow" }, { id: "medium", label: "Medium" }, { id: "wide", label: "Wide" }]} />
        </div>
      </div>
    </>
  );
}

// Quick notes are the chair's own scratchpad, kept on this laptop for this committee.
const NOTES = "collex:quick-notes:";
function QuickNotes({ k }: { k: string }) {
  const [text, setText] = useState(() => { try { return localStorage.getItem(NOTES + k) ?? ""; } catch { return ""; } });
  return (
    <textarea id="w-notes-t" className={`control ${s.wNotes}`} aria-labelledby="w-notes" placeholder="Anything to remember" value={text} maxLength={4000}
      onChange={(e) => { setText(e.target.value); try { if (e.target.value) localStorage.setItem(NOTES + k, e.target.value); else localStorage.removeItem(NOTES + k); } catch { /* kept for this visit only */ } }} />
  );
}

const BALANCE_ROWS = 6;
function Balance({ c }: { c: Chamber }) {
  const [all, setAll] = useState(false);
  const spoke = ch.spokeCount(c);
  const rows = c.delegates.filter((d) => ch.isHere(c, d.id)).map((d) => ({ ...d, n: spoke[d.id] ?? 0 })).sort((a, b) => a.n - b.n || a.name.localeCompare(b.name));
  const max = Math.max(1, ...rows.map((r) => r.n));
  const shown = all ? rows : rows.slice(0, BALANCE_ROWS);
  return (
    <>
      <ol className={s.wBalance}>
        {shown.map((r) => (
          <li key={r.id} data-none={r.n === 0 || undefined}>
            <Flag name={r.name} />
            <span className={s.wName}>{r.name}</span>
            <span className={s.wBar} aria-hidden="true"><i style={{ width: `${(r.n / max) * 100}%` }} /></span>
            <span className={s.wBalN}><span className="sr-only">{r.n === 1 ? "1 speech" : `${r.n} speeches`}</span><span aria-hidden="true">{r.n}</span></span>
          </li>
        ))}
      </ol>
      {rows.length > BALANCE_ROWS && <button type="button" className={s.wMore} aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show Fewer" : `Show All ${rows.length}`}</button>}
    </>
  );
}

function Warnings({ c, act }: { c: Chamber; act: Act }) {
  const [who, setWho] = useState("");
  const list = ch.warned(c);
  const pick = c.delegates.some((d) => d.id === who) ? who : "";
  return (
    <>
      <form className={s.wWarnAdd} onSubmit={(e) => { e.preventDefault(); if (pick) { act((x) => ch.warn(x, pick)); setWho(""); } }}>
        <label htmlFor="w-warn-who" className="sr-only">State to warn</label>
        <Select flags id="w-warn-who" className="control" value={pick} onChange={(e) => setWho(e.target.value)}>
          <option value="">Choose a state…</option>
          {c.delegates.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Why why={!pick && "Choose a state first"}><button type="submit" className="button secondary" disabled={!pick}>Warn</button></Why>
      </form>
      {list.length > 0 && (
        <ul className={s.wWarned}>
          {list.map((w) => (
            <li key={w.id}>
              <Flag name={w.name} />
              <span className={s.wName}>{w.name}</span>
              <span className={s.wWarnN} aria-label={w.n === 1 ? "1 warning" : `${w.n} warnings`}>{w.n}</span>
              <button type="button" className={s.wUnwarn} aria-label={`Withdraw ${w.name}\u2019s latest warning`} title="Withdraw the latest" onClick={() => act((x) => ch.unwarn(x, w.id))}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 8h8" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function Side({ c, act, show, notesKey }: { c: Chamber; act: Act; show: Record<SidePanel, boolean>; notesKey: string }) {
  const l = useSideLayout();
  const [edit, setEdit] = useState(false);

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
  const tip = l.on.includes("tips") ? chairTip(c) : null;
  const spoken = c.stats.some((x) => ch.isSpeech(x.kind));
  const jumps: [string, string][] = [
    ["ch-stage", "Stage"],
    ...(show.list ? [["sec-list", "Speakers\u2019 List"] as [string, string]] : []),
    ...(show.amend ? [["sec-amend", "Amendments"] as [string, string]] : []),
    ...(show.motions ? [["sec-motions", "Motions"] as [string, string]] : []),
    ...(show.docs ? [["sec-docs", "Resolutions"] as [string, string]] : []),
  ];

  // Each card, or null where this step has no place for it; `empty` marks one with nothing in it right now.
  const card = (w: Widget, title: ReactNode, body: ReactNode, empty = false, wide = false) => ({ empty, node: (
    <section key={w} className={`panel ${s.widget}${wide ? ` ${s.wWide}` : ""}`} aria-labelledby={`w-${w}`}>
      <h2 id={`w-${w}`} className={s.wTitle}>{title}</h2>
      {body}
    </section>
  ) });
  const cards: Record<Widget, { node: ReactNode; empty: boolean } | null> = {
    // What to read out now, and the one rule worth remembering at this point.
    tips: card("tips", "Chair\u2019s Script", tip?.parts
      ? <div className={s.tipParts}>{tip.parts.map((x, i) => ("say" in x ? <p key={i} className={s.tipSay}>{x.say}</p> : <p key={i} className={s.tipDo}>{x.do}</p>))}</div>
      : tip?.say ? <p className={s.tipSay}>{tip.say}</p> : <p className={s.wNone}>Nothing to read out</p>, !tip?.say),
    // The column stays in view as the page scrolls, so these reach any part of the page from any other.
    jump: jumps.length > 1 ? { empty: false, node: (
      <nav key="jump" className={`panel ${s.widget}`} aria-labelledby="w-jump">
        <h2 id="w-jump" className={s.wTitle}>Jump To</h2>
        <ul className={s.jump}>
          {jumps.map(([id, label]) => <li key={id}><a href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}>{label}</a></li>)}
        </ul>
      </nav>
    ) } : null,
    add: card("add", show.list ? `Add to ${listHeading(c)}` : "Add to Speakers\u2019 List", show.list
      ? <AddToList c={c} act={act} id="ch-add-side" compact />
      : <p className={s.wNone}>{c.step === "vote" || c.step === "closed" || c.step === "ended" ? "No list during the vote" : "A list opens with the debate"}</p>, !show.list),
    next: show.list ? card("next", <>{listHeading(c)}<span className={s.wCount}>{order.length}</span></>, order.length
      ? <ol className={s.wQueue}>{order.map((x, i) => (
          <li key={x.id} data-next={i === 0 || undefined}>
            <span className={s.wNum}>{i + 1}</span>
            <Flag name={name(x.id)} />
            <span className={s.wName}>{name(x.id)}</span>
            {(sided || x.stance) && <em data-side={x.side}>{SIDE[x.side]}</em>}
          </li>
        ))}</ol>
      : <p className={s.wNone}>No one on the list yet</p>, !order.length) : null,
    amends: show.amend ? card("amends", <>Next Amendments<span className={s.wCount}>{amends.length}</span></>, amends.length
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
      : <p className={s.wNone}>No amendments waiting</p>, !amends.length, true) : null,
    amendAdd: show.amend ? { empty: false, node: <div key="amendAdd" className={`${s.wForm} ${s.wWide}`}><AmendmentForm c={c} act={act} idp="w-am" /></div> } : null,
    attend: opened ? card("attend", "Attendance", (
      <dl className={s.wCounts}>
        <div data-tone="ok"><dt>P &amp; V</dt><dd className="num">{n.voting}</dd></div>
        <div data-tone="accent"><dt>Present</dt><dd className="num">{n.present}</dd></div>
        <div data-tone="danger"><dt>Absent</dt><dd className="num">{n.absent}</dd></div>
      </dl>
    )) : null,
    notes: card("notes", "Quick Notes", <QuickNotes key={notesKey} k={notesKey} />),
    balance: card("balance", "Speaking Balance", spoken ? <Balance c={c} /> : <p className={s.wNone}>No speeches yet</p>, !spoken),
    warn: card("warn", <>Warnings{(c.warnings?.length ?? 0) > 0 && <span className={`${s.wCount} ${s.wCountWarn}`}>{c.warnings!.length}</span>}</>, <Warnings c={c} act={act} />),
  };
  const vis = l.order.filter((w) => l.on.includes(w) && cards[w] && !(l.hideEmpty && cards[w]!.empty));
  const pinned = vis.filter((w) => l.pins.includes(w));
  const rest = vis.filter((w) => !l.pins.includes(w));

  // A card that comes into the column opens out from nothing and fades in, so the ones under it slide down rather than jump.
  const rail = useRef<HTMLElement>(null);
  const was = useRef<Widget[] | null>(null);
  const visKey = vis.join();
  useLayoutEffect(() => {
    const before = was.current;
    was.current = vis;
    if (!before || !rail.current) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const w of vis.filter((x) => !before.includes(x))) {
      const el = rail.current.querySelector<HTMLElement>(`:is(section, nav)[aria-labelledby="w-${w}"]`);
      if (!el) continue;
      if (still) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); continue; }
      const { height, paddingTop, paddingBottom } = getComputedStyle(el);
      el.animate([{ height: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0, overflow: "hidden" },
        { height, paddingTop, paddingBottom, opacity: 1, overflow: "hidden" }], { duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visKey]);

  // No Sidebar: nothing to show, though the listeners above still lead "Add States to Speakers' List" to the list.
  if (!l.on.length) return null;
  return (
    <aside ref={rail} className={s.sideRail} data-size={l.size} aria-label="Quick tools">
      {/* Pinned cards stay at the top of the column as it scrolls. */}
      {pinned.length > 0 && <div className={s.wPinned}>{pinned.map((w) => cards[w]!.node)}</div>}
      {rest.map((w) => cards[w]!.node)}
      <div className={s.wEdit}>
        {edit && (
          <div id="w-pick" role="group" aria-labelledby="w-pick-h" className={`panel ${s.widget} ${s.wPick}`}>
            <SidePicker id="w-pick" heading={<h2 id="w-pick-h" className={s.wTitle}>Show in This Column</h2>} />
          </div>
        )}
        <button type="button" className="button secondary block" aria-expanded={edit} aria-controls="w-pick" onClick={() => setEdit((v) => !v)}>{edit ? "Done" : "Customise"}</button>
      </div>
    </aside>
  );
}
