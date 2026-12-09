"use client";

import { Fragment, useContext, useEffect, useRef, useState } from "react";
import { END_WHY, RankCtx } from "@/lib/chamberRoles";
import * as ch from "@/lib/chamber";
import type { Chamber, Side } from "@/lib/chamber";
import s from "../Chambers.module.css";
import Select from "../Select";
import Flag from "../Flag";
import { ArmedButton, Why } from "../RoomChair";
import { SIDE, type Act, Duration, SideSwitch, Stats, Seg, NoteBox, Stage, findsState, Kbd, PickState } from "./shared";

/** The chair's words for the room during an unmoderated caucus. Sent a moment after the typing stops (and at once when
 *  the box is left or closed), so the display follows without every key being a change of its own. While the chair is
 *  typing, the box keeps their own text: a copy of the committee arriving from elsewhere never overwrites it mid-word. */
function CaucusNote({ value, act }: { value: string; act: Act }) {
  const [text, setText] = useState(value);
  const typing = useRef(false);
  const unsent = useRef<string | null>(null);
  const actRef = useRef(act);
  useEffect(() => { actRef.current = act; });
  // Someone else's change (another chair, Back) shows here, but only while this chair isn't typing.
  useEffect(() => { if (!typing.current && unsent.current === null) setText(value); }, [value]);
  const flush = () => {
    const t = unsent.current;
    if (t === null) return;
    unsent.current = null;
    void actRef.current((x) => ch.setCaucusNote(x, t), false);
  };
  useEffect(() => {
    if (unsent.current === null) return;
    const id = setTimeout(flush, 400);
    return () => clearTimeout(id);
  }, [text]);
  useEffect(() => () => flush(), []); // closing the caucus mid-word still sends what was written
  return (
    <div className={`field ${s.caucNote}`}>
      <label htmlFor="fl-note">Message for the Display</label>
      <textarea id="fl-note" className="control" rows={3} value={text} maxLength={ch.CAUCUS_NOTE_MAX} placeholder="What to work on, or when to be back"
        onFocus={() => { typing.current = true; }}
        onChange={(e) => { unsent.current = e.target.value; setText(e.target.value); }}
        onBlur={() => { typing.current = false; flush(); }} />
    </div>
  );
}
import { HOW, SubAmend, listHeading } from "./amendments";
import { PollCount, PollRecord, PollOverrule, PollBallots, VoteStats, EveryoneVote, EveryonePoll } from "./voting";

/* A right of reply, given in two clicks: open this, then click the state. Its clock waits for Start Timer. It answers whoever
   is speaking or has just spoken unless the chair says otherwise, for the committee's time for a reply or 20, 30 or 60 seconds. */
function ReplyPicker({ c, act, close }: { c: Chamber; act: Act; close: () => void }) {
  const std = ch.timeOf(c, "reply");
  const times = [...new Set([std, 20, 30, 60])].sort((a, b) => a - b);
  const [secs, setSecs] = useState(std);
  const [to, setTo] = useState(ch.lastSpeaker(c) ?? "");
  const [q, setQ] = useState("");
  const toId = ch.has(c, to) ? to : "";
  const found = c.delegates.filter((d) => d.id !== toId && findsState(d.name, q));
  const grant = (by: string) => { act((x) => ch.startReply(x, by, toId || null, ch.now(), secs)); close(); }; // the clock waits for Start Timer
  return (
    <div className={s.replyBox} role="group" aria-labelledby="rp-h">
      <div className={s.head}>
        <h3 id="rp-h" className={s.h2}>Right of Reply</h3>
        <button type="button" className="button secondary sm" onClick={close}>Cancel</button>
      </div>
      <div className={s.two}>
        <div className="field">
          <label htmlFor="rp-to">Replying To</label>
          <Select flags id="rp-to" className="control" value={toId} onChange={(e) => setTo(e.target.value)}>
            <option value="">No one in particular</option>
            {c.delegates.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </div>
        <div className="field" role="group" aria-labelledby="rp-t">
          <span id="rp-t">Time</span>
          <Seg label="Time for the reply" value={String(secs)} onPick={(v) => setSecs(Number(v))} className={s.sideSeg} items={times.map((t) => ({ id: String(t), label: `${t}s` }))} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="rp-find">Who Replies?</label>
        <input id="rp-find" className="control" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name, then click the state" autoComplete="off" autoFocus />
      </div>
      {found.length ? (
        <div className={s.replyStates}>
          {found.map((d) => <button key={d.id} type="button" className="button secondary" onClick={() => grant(d.id)}><Flag name={d.name} />{d.name}</button>)}
        </div>
      ) : <p className={s.empty}>No state by that name.</p>}
    </div>
  );
}

/* Take a POI: the search box is open from the start. Type, click the state (or Enter), and it sits in the box as the one
   asking; then Take a POI. The button names them, so the chair sees who they are about to call before they do. */
function AskPicker({ states, name, onTake }: { states: { id: string; name: string }[]; name: (id: string) => string; onTake: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const [hi, setHi] = useState(0);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  // The list shows as soon as the box is clicked or focused, every state that can ask, narrowed as the chair types.
  const found = open || q.trim() ? states.filter((d) => findsState(d.name, q)) : [];
  const at = Math.min(hi, Math.max(0, found.length - 1));
  const chosen = states.find((d) => d.id === who);
  const pick = (id: string) => { setWho(id); setQ(""); setHi(0); setOpen(false); requestAnimationFrame(() => btn.current?.focus()); };
  const clear = () => { setWho(""); requestAnimationFrame(() => field.current?.focus()); };
  return (
    <div className={s.askPick}>
      <Why why={!chosen && (states.length ? "Find who is asking first" : "No state can ask")}>
        <button ref={btn} type="button" className="button" disabled={!chosen} onClick={() => { if (chosen) { onTake(chosen.id); setWho(""); } }}>
          {chosen ? `Take a POI from ${name(chosen.id)}` : "Take a POI"}
        </button>
      </Why>
      <div className={s.askFind} data-nokey>
        {chosen ? (
          <div className={s.askChosen}>
            <span className={s.askAsks}>Asking</span>
            <Flag name={chosen.name} /><b>{chosen.name}</b>
            <button type="button" aria-label="Choose another state" onClick={clear}>×</button>
          </div>
        ) : (
          <input ref={field} className="control" type="search" role="combobox" aria-label="Who is asking the POI" aria-expanded={found.length > 0} aria-controls="fl-ask-list" aria-autocomplete="list"
            aria-activedescendant={found[at] ? `fl-ask-o-${found[at].id}` : undefined} placeholder="Find who is asking" value={q} autoComplete="off"
            onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }}
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi(Math.min(at + 1, found.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setHi(Math.max(at - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (found[at]) pick(found[at].id); }
              else if (e.key === "Escape") { e.preventDefault(); setQ(""); setOpen(false); }
            }} />
        )}
        {!chosen && (open || q.trim()) && (
          <ul id="fl-ask-list" role="listbox" aria-label="States that can ask" className={s.pickPop}>
            {found.length ? found.map((d, i) => (
              <li key={d.id} id={`fl-ask-o-${d.id}`} role="option" aria-selected={i === at}>
                <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHi(i)} onClick={() => pick(d.id)}><Flag name={d.name} />{d.name}</button>
              </li>
            )) : <li className={s.signNone}>No state by that name</li>}
          </ul>
        )}
      </div>
    </div>
  );
}

/* An amendment on the stage: who handed it in and how it changes the resolution, its words, and its signatories. */
function AmendCard({ c, a, by = true, short = false }: { c: Chamber; a: ch.Amendment; by?: boolean; short?: boolean }) {
  const name = (id: string) => ch.nameOf(c, id);
  const what = [a.how && HOW[a.how], a.clause].filter(Boolean);
  const signs = a.backers.filter((id) => id !== a.by);
  return (
    <div className={s.amCard} data-short={short || undefined}>
      {(by || what.length > 0) && (
        <div className={s.amCardHead}>
          {by && <span className={s.amCardBy}><Flag name={name(a.by)} />{name(a.by)}</span>}
          {what.length > 0 && <span className={s.amCardClause}>{what.join(" \u00B7 ")}</span>}
        </div>
      )}
      <p className={s.amCardText}>{a.text}</p>
      {!short && signs.length > 0 && (
        <div className={s.amCardSigns} aria-label="Signatories">
          <span>{signs.length} {signs.length === 1 ? "signatory" : "signatories"}</span>
          {signs.slice(0, 8).map((id) => <span key={id} className="tip" data-tip={name(id)}><Flag name={name(id)} /></span>)}
          {signs.length > 8 && <span>+{signs.length - 8}</span>}
        </div>
      )}
    </div>
  );
}

/* The floor: who has it, the time, and the one thing the chair does next. */

/** The chairs' four marks out of 10 for the state the notes are on, under the notes, so a speech can be marked while it
 *  is fresh. They are the same marks Analytics' Scores tab keeps; typing in a box never works the console's keys. */
function StageMarks({ c, act, who }: { c: Chamber; act: Act; who: string }) {
  const sc = ch.scoreOf(c, who);
  return (
    <div className={s.stageMarks} role="group" aria-label={`Marks for ${ch.nameOf(c, who)}`}>
      {ch.SCORE_KEYS.map((k) => (
        <label key={k} htmlFor={`fl-mk-${k}`}>
          <span>{ch.SCORE_LABEL[k]}</span>
          <input id={`fl-mk-${k}`} className="control num" type="number" inputMode="numeric" min={0} max={10} step={1} value={sc[k]}
            onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()}
            onChange={(e) => { const n = Math.max(0, Math.min(10, Math.round(Number(e.target.value) || 0))); if (n !== sc[k]) void act((x) => ch.setScore(x, who, { [k]: n }), false); }} />
        </label>
      ))}
      <p className={s.stageMarksTotal}><strong>{ch.scoreTotal(sc)}</strong> / 40</p>
    </div>
  );
}

export function Floor({ c, act, left, now, state, toggle }: { c: Chamber; act: Act; left: number; now: number; state: string; toggle: () => void }) {
  const rank = useContext(RankCtx);
  const sp = c.speech;
  const name = (id: string | null) => ch.nameOf(c, id);
  // On a button, a long name goes by its short form ("DR Congo"), so the button stays one line.
  const short = (id: string | null) => { const n = name(id); return n.length > 20 ? ch.shortName(n) : n; };
  // A right of reply being heard takes the floor: its name, its clock and its buttons, until the chair ends it. The
  // speech or caucus underneath waits as it was.
  const rp = c.reply ?? null;
  const tm = rp ? rp.timer : c.timer; // the clock on show
  const [replyOpen, setReplyOpen] = useState(false);
  const replyWhy = ch.replyBlock(c);
  const [callSecs, setCallSecs] = useState<number | null>(null);
  const [callBad, setCallBad] = useState(false);
  const [nextRes, setNextRes] = useState("");
  const [anyWho, setAnyWho] = useState("");
  const [anySide, setAnySide] = useState<Side>("for");
  const [anyOpen, setAnyOpen] = useState(false);
  // The time the chair allots is for one speech: the next one starts from the default again.
  const next = ch.nextCandidate(c);
  // A state yielded to is called with the time left from that speech added to its own, and the clock shows it all.
  const pend = ch.pendingYield(c);
  const extra = (who: string | undefined) => (pend && who === pend.id ? pend.secs : 0);
  const base = c.speakSecs + extra(next?.id);
  useEffect(() => { setCallSecs(null); setCallBad(false); }, [base, c.debate.run.length, !!c.speech]);
  const secs = callBad ? base : callSecs ?? base;
  const aid = c.amend?.id ?? "";
  const amendment = c.amend ? c.amendments.find((a) => a.id === c.amend!.id) : undefined;
  const debateOpen = c.step === "amend" && c.amend?.stage === "debate";
  const waiting = ch.waitingAmendments(c);
  const pct = tm ? Math.min(100, (left / tm.total) * 100) : 0;
  const askers = sp ? c.delegates.filter((d) => d.id !== sp.who && c.roll[d.id] !== "absent" && !ch.observing(c, d.id)) : []; // a state that is away, or only observing, has no point to ask
  const spokeFromList = c.debate.run.length > 1;
  // Before a speaker is called, the time they will have shows as the clock they will speak to, and can be typed over.
  const timeField = <SpeechTime key={`${base}|${c.debate.run.length}`} secs={secs} onChange={(v) => { setCallBad(v === null); if (v !== null) setCallSecs(v); }} />;
  const nudgeCall = (d: number) => { setCallBad(false); setCallSecs(Math.max(5, Math.min(3600, secs + d))); };
  // Trinity Grammar MUN
  const t = c.tr;
  const k = t?.cauc ?? null;
  const kLeft = k?.clock ? ch.remaining(k.clock, now) : 0;
  const kRun = ch.running(k?.clock ?? null);
  const kUp = !!k?.clock && kLeft === 0;
  const modLike = !!k && (k.kind === "mod" || k.kind === "amend");
  const [extSecs, setExtSecs] = useState<number | null>(null);
  const stNext = ch.nextStatement(c);
  const perField = k && modLike ? <Duration id="fl-per" label="Time per Speaker" value={k.per} min={5} max={Math.max(5, k.total - 1)} onChange={(v, ok) => { if (ok && v !== null) act((x) => ch.setPer(x, v)); }} /> : null;
  const poll = c.poll;
  // Extending a caucus once its time has run out: at most twice, by no more than the caucus first was.
  const extend = k && k.ext < 2 && k.kind !== "final" && (k.clock ? kUp : state === "up") && !sp ? (
    <div className={s.anyBox}>
      <Duration id="fl-ext" label={`Extend the caucus (${k.ext} of 2 used)`} value={Math.min(k.total, 120)} min={10} max={k.total} onChange={(v, ok) => setExtSecs(ok ? v : null)} />
      <Why why={extSecs === null && "Enter a valid time"}><button type="button" className="button secondary sm" disabled={extSecs === null} onClick={() => act((x) => ch.extendCaucus(x, extSecs ?? 0, ch.now()))}>Extend</button></Why>
    </div>
  ) : null;

  const timerBtn = (cls = "button") => state === "up"
    ? <button type="button" className={cls} onClick={() => act(ch.resetTimer, false)}>Reset Time</button>
    : <Why why={state === "none" && "Nothing to time yet"}><button type="button" className={cls} onClick={toggle} disabled={state === "none"} aria-keyshortcuts={state === "none" ? undefined : "Space"}>{state === "running" ? "Pause" : "Start"} Timer{state !== "none" && <Kbd k="Space" />}</button></Why>;
  // N calls whoever the button for the next speaker calls (the console presses that very button, so a time typed here
  // applies), and only that button shows the key. E ends a speech and Y yields it, neither during a right of reply.
  const nTo = (() => { if (c.reply) return null; const x = ch.callNextSpeaker(c); return x === c ? null : x.speech?.who ?? null; })();
  const nKey = (who: string | null | undefined) => (who && who === nTo ? { "aria-keyshortcuts": "N", "data-key": "n" } : {});
  const nHint = (who: string | null | undefined) => (who && who === nTo ? <Kbd k="N" /> : null);
  const sm = "button secondary sm";
  // After a speech the chair asks how the speaker yields. Once they yield to Points of Information (POIs), those are taken one at a time.
  const points = !!sp && ch.takingPoints(sp);
  const between = !rp && sp?.phase === "after";
  // Who has asked the speaker a POI since their speech, in turn.
  const askedBy = sp && sp.pois ? c.stats.filter((x) => x.kind === "poi" && x.with === sp.who).slice(-sp.pois).map((x) => x.who) : []; // no clock is shown: the speech's own has stopped, and a point's has not started

  // An amendment has just been voted on: its result holds the stage until the chair goes back to the speakers' list.
  const amendDone = c.step === "floor" && c.result?.kind === "amendment" && !sp && !rp && !poll && !c.explain;
  // What the floor is showing: a name or title, and a line under it.
  let title: React.ReactNode = "";
  let sub: React.ReactNode = "";
  const ex = c.explain?.who ?? null;
  const subA = c.amend?.sub ? c.amendments.find((a) => a.id === c.amend!.sub!.id) : undefined;
  if (rp) { title = name(rp.by); sub = rp.to ? `Right of reply to ${name(rp.to)}` : "Right of reply"; }
  else if (sp) {
    if (sp.phase === "ask") { title = name(sp.asker); sub = <span className={s.subWho}>Asking<span className={s.whoChip}><Flag name={name(sp.who)} />{name(sp.who)}</span></span>; }
    else { title = name(sp.who); sub = sp.phase === "answer" ? <span className={s.subWho}>Replying to<span className={s.whoChip}><Flag name={name(sp.asker)} />{name(sp.asker)}</span></span> : ""; }
  }
  else if (ex) { title = name(ex.id); sub = `Explains their vote (${ex.side === "for" ? "Yes" : "No"} with Rights)`; }
  else if (poll?.kind === "motion") { title = "Motion"; sub = poll.title; }
  else if (t && c.step === "statements") { title = stNext ? name(stNext) : "Opening Statements"; sub = stNext ? "" : "Every state has given its statement"; }
  else if (t && c.step === "general" && !c.style) { title = "The Chair Is Choosing a Resolution"; sub = ch.drafts(c).length > 0 ? "" : "No resolutions yet. Add them in Settings."; }
  else if (t && c.step === "general") { title = next ? name(next.id) : "General Speakers\u2019 List"; }
  else if (c.step === "proposer") { title = name(c.roles.proposer); }
  else if (c.step === "seconder") { title = name(c.roles.seconder); }
  else if (c.step === "opposer") { title = name(c.roles.opposer); }
  else if (c.step === "caucus") { title = k?.kind === "mod" ? "Moderated Caucus" : k?.kind === "final" ? "Final Unmoderated Caucus" : t ? "Unmoderated Caucus" : "Caucus"; sub = k?.kind === "mod" ? k.topic : ""; }
  else if (amendDone) { title = c.result!.passed ? "This Amendment Passes" : "This Amendment Fails"; }
  else if (c.step === "floor" && t) { title = `${ch.resNoun(c).replace("resolution", "Resolution")} Debate`; sub = ch.currentDoc(c)?.title ?? ""; }
  else if (c.step === "floor") { // Evatt: the speakers' list on the resolution comes first; amendments only when no one is listed
    if (next) { title = name(next.id); }
    else if (waiting.length) { title = "Next Amendment"; }
    else { title = "Speakers\u2019 List Is Empty"; }
  }
  else if (c.step === "closing") { title = t ? "Closing" : "Closing speeches"; }
  else if (c.step === "vote") { title = "Roll Call Vote"; sub = ch.partText(c) ?? ""; }
  else if (c.step === "ended") { title = "Committee Ended"; }
  else if (c.step === "closed") { title = `${t ? ch.resNoun(c).replace("resolution", "Resolution") : "Resolution"} ${c.outcome?.passed ? "Passes" : "Does Not Pass"}`; }
  else if (c.step === "amend" && c.amend?.stage === "read") { title = name(amendment?.by ?? null); }
  else if (c.step === "amend" && c.amend?.stage === "ask") { title = "Debate This Amendment?"; }
  else if (c.step === "amend" && c.amend?.stage === "vote") { title = "Adopt This Amendment?"; }
  else if (subA && c.amend?.sub?.stage === "vote") { title = "Adopt This Amendment to the Amendment?"; }
  else if (subA && !c.debate.run.length) { title = name(subA.by); }
  else if (debateOpen) {
    if (!c.debate.run.length) { title = name(amendment?.by ?? null); }
    else if (next) { title = name(next.id); }
    else { title = "Amendment Speakers\u2019 List Is Empty"; }
  }

  const sideless = !!t && sp && !sp.stance && !ch.sided(c) && (sp.role === "speaker" || sp.role === "statement"); // a general speaker or a statement takes no side
  // The proposer, seconder and opposer need no side tag: their part says it.
  const mainRole = (r: string) => r === "proposer" || r === "seconder" || r === "opposer";
  const chipSide: Side | null = rp ? null : sp ? (sideless || mainRole(sp.role) ? null : sp.side) : debateOpen && !sp && c.debate.run.length && next ? next.side
    : !c.poll && !c.explain && next && typeof title === "string" && title === name(next.id) && (ch.sided(c) || next.stance) ? next.side
    : null;

  // Down to the speakers' list, with its picker ready, for a chair who isn't sure where states are added.
  const toList = () => { window.dispatchEvent(new Event("chambers:list")); };


  // Whoever has the floor (a speech or statement, a state asking a point, the answer to it, a reply, an explanation of vote)
  // has the chairs' private notes on them open under it, and it stays open after they sit down until someone else has the
  // floor, so a thought can be finished. While a point is being asked the notes are on the state asking it.
  const holder = rp?.by ?? (sp?.phase === "ask" && sp.asker ? sp.asker : sp?.who) ?? ex?.id ?? null;
  // Who last held it comes from the committee's own record, so Undo and Redo (and another chair's console) move the notes too.
  const lastHolder = c.stats.at(-1)?.who ?? null;
  // A state named on the stage before it is called (Call Bahrain to Propose, the next on the list) has its notes open already.
  const titled = typeof title === "string" ? c.delegates.find((d) => d.name === title)?.id ?? null : null;
  const noteWho = holder ?? titled ?? (lastHolder && ch.has(c, lastHolder) && c.step !== "vote" && !poll ? lastHolder : null);

  // What the chair can do now, in three slots: the one next move (navy, always first), the other moves under it, and
  // anything to fill in first (a time, who is asking), which sits on the stage under the title rather than above the button.
  type Slots = { p?: React.ReactNode; m?: React.ReactNode; b?: React.ReactNode; under?: React.ReactNode };
  const poll3 = (): Slots => ({ b: <PollCount c={c} act={act} />, p: <PollRecord c={c} act={act} />, m: <><EveryonePoll c={c} act={act} /><PollOverrule key={`${poll?.kind}|${poll?.motion ?? aid}`} c={c} act={act} /></>, under: <PollBallots c={c} act={act} /> });
  const addStates = (primary = false) => <button type="button" className={primary ? "button" : "button secondary"} onClick={toList}>Add States to Speakers&apos; List</button>;
  const slots = ((): Slots => {
    // When a clock runs out, the navy button moves to what comes next (End Speech, the reply, …) and the clock's own button steps down.
    const up = state === "up";
    if (amendDone) return { p: <button type="button" className="button" onClick={() => act(ch.clearResult)}>Back to the Speakers&apos; List</button> };
    if (rp) return {
      p: up ? <button type="button" className="button" onClick={() => act((x) => ch.finishReply(x, null, ch.now()))}>End Reply</button> : timerBtn("button"),
      m: <>
        {up ? timerBtn("button secondary") : <button type="button" className="button secondary" onClick={() => act((x) => ch.finishReply(x, null, ch.now()))}>End Reply</button>}
        <button type="button" className={sm} onClick={() => act(ch.cancelReply)}>Cancel Reply</button>
      </>,
    };
    if (sp) {
      const endSpeech = (cls: string) => <button type="button" className={cls} aria-keyshortcuts="E" onClick={() => act((x) => ch.endSpeech(x, ch.now(), sp.who))}>End Speech<Kbd k="E" /></button>;
      if (sp.phase === "speech") return up
        ? { p: endSpeech("button"), m: timerBtn("button secondary") }
        : { p: timerBtn("button"), m: endSpeech("button secondary") };
      // A speaker from the list may yield what is left of their time to another country, before or after taking POIs.
      const yieldTo = (sp.role === "speaker" || sp.role === "amender") && (
        <PickState id="fl-yto" label={`Yield to Another Country${sp.left ? ` (+${ch.clock(sp.left * 1000)})` : ""}`}
          states={c.delegates.filter((d) => d.id !== sp.who && c.roll[d.id] !== "absent" && !ch.observing(c, d.id))}
          onPick={(to) => act((x) => ch.yieldToCountry(x, sp.who, sp.pois, to))} />
      );
      if (sp.phase === "after" && !points) return {
        p: <button type="button" className="button" onClick={() => act((x) => ch.yieldToPoints(x, sp.who))}>Yield to POIs</button>,
        m: <>
          <button type="button" className="button secondary" aria-keyshortcuts="Y" onClick={() => act((x) => ch.yieldToChair(x, sp.who, sp.pois))}>Yield to the Chair<Kbd k="Y" /></button>
          {yieldTo}
          {c.timer && <button type="button" className={sm} onClick={() => act((x) => ch.backPhase(x, sp.who, sp.pois))}>Back to the Speech</button>}
        </>,
      };
      if (sp.phase === "after") return {
        p: <AskPicker states={askers} name={name} onTake={(who) => act((x) => ch.askPoi(x, who, sp.who, sp.pois))} />,
        m: <>
          <button type="button" className="button secondary" aria-keyshortcuts="Y" onClick={() => act((x) => ch.yieldToChair(x, sp.who, sp.pois))}>Yield to the Chair<Kbd k="Y" /></button>
          {yieldTo}
          {sp.pois === 0 && <button type="button" className={sm} onClick={() => act((x) => ch.backPhase(x, sp.who, sp.pois))}>Back</button>}
        </>,
      };
      const replies = (cls: string) => <button type="button" className={cls} onClick={() => act((x) => ch.answerPoi(x, sp.who, sp.asker ?? "", sp.pois, ch.now()))}>{name(sp.who)} Replies</button>;
      const finished = (cls: string) => <button type="button" className={cls} onClick={() => act((x) => ch.donePoi(x, sp.who, sp.asker ?? "", sp.pois, ch.now()))}>Reply Finished</button>;
      if (sp.phase === "ask") return {
        p: up ? replies("button") : timerBtn("button"),
        m: <>
          {up ? timerBtn("button secondary") : replies("button secondary")}
          <button type="button" className={sm} onClick={() => act((x) => ch.backPhase(x, sp.who, sp.pois))}>Cancel</button>
        </>,
      };
      return {
        p: up ? finished("button") : timerBtn("button"),
        m: <>
          {up ? timerBtn("button secondary") : finished("button secondary")}
          <button type="button" className={sm} onClick={() => act((x) => ch.backPhase(x, sp.who, sp.pois))}>Back to the Question</button>
        </>,
      };
    }
    if (c.explain) {
      const e = c.explain;
      const done = (cls: string) => <button type="button" className={cls} onClick={() => act((x) => ch.endExplain(x, e.who!.id))}>Done</button>;
      if (e.who) return up ? { p: done("button"), m: timerBtn("button secondary") } : { p: timerBtn("button"), m: done("button secondary") };
      const [first, ...rest] = e.queue;
      return {
        p: first && <button type="button" className="button" onClick={() => act((x) => ch.callExplain(x, first.id))}>Call {short(first.id)} ({first.side === "for" ? "Yes" : "No"} with Rights)</button>,
        m: <>
          {first && <button type="button" className={sm} onClick={() => act((x) => ch.skipExplain(x, first.id))}>Skip {name(first.id)}</button>}
          {rest.map((q) => (
            <div key={q.id} className={s.btnRow}>
              <button type="button" className="button secondary sm" onClick={() => act((x) => ch.callExplain(x, q.id))}>Call {short(q.id)} ({q.side === "for" ? "Yes" : "No"} with Rights)</button>
              <button type="button" className={sm} onClick={() => act((x) => ch.skipExplain(x, q.id))}>Skip</button>
            </div>
          ))}
        </>,
      };
    }
    if (poll?.kind === "motion") return poll3();
    if (c.amend?.sub?.stage === "vote") return poll3();
    switch (c.step) {
      case "statements": return {
        p: stNext
          ? <button type="button" className="button" {...nKey(stNext)} onClick={() => act((x) => ch.callStatement(x, stNext))}>Call {short(stNext)}{nHint(stNext)}</button>
          : <button type="button" className="button" onClick={() => act(ch.endStatements)}>Finish the Statements</button>,
        m: stNext && <>
          <PickState id="fl-st" label="Call Another State First"
            states={c.delegates.filter((d) => !t!.opened.includes(d.id) && c.roll[d.id] !== "absent" && !ch.observing(c, d.id))}
            onPick={(who) => act((x) => ch.callStatement(x, who))} />
          <button type="button" className="button secondary" onClick={() => act(ch.endStatements)}>Finish the Statements</button>
        </>,
      };
      case "general": {
        const readyAll = t ? ch.drafts(c).filter((d) => d.status === "approved" && !d.result) : [];
        const intro = (d: (typeof readyAll)[number], cls: string) => <button key={d.id} type="button" className={cls} onClick={() => act((x) => ch.introduceDraft(x, d.id))}>Introduce {c.style ? d.title : `${d.seen ? "Seen" : "Unseen"} Resolution${readyAll.filter((x) => x.seen === d.seen).length > 1 ? ` (${d.title})` : ""}`}</button>;
        const callNext = c.style && next ? <button type="button" className="button" {...nKey(next.id)} onClick={() => act((x) => ch.callSpeaker(x, next.id, next.side))}>Call {short(next.id)}{nHint(next.id)}</button> : null;
        const statements = (cls: string) => stNext ? <button type="button" className={cls} onClick={() => act(ch.startStatements)}>Opening Statements</button> : null;
        if (callNext) return { p: callNext, m: <>{readyAll.map((d) => intro(d, "button secondary"))}{statements("button secondary sm")}</> };
        if (readyAll.length) return { p: intro(readyAll[0], "button"), m: <>{readyAll.slice(1).map((d) => intro(d, "button secondary"))}{statements("button secondary sm")}</> };
        return { p: statements("button") };
      }
      case "proposer": return { p: <button type="button" className="button" {...nKey(c.roles.proposer)} onClick={() => act(ch.callProposer)}>Call {short(c.roles.proposer)} to Propose{nHint(c.roles.proposer)}</button> };
      case "seconder": return { p: <button type="button" className="button" {...nKey(c.roles.seconder)} onClick={() => act(ch.callSeconder)}>Call {short(c.roles.seconder)} {t ? `as ${ch.roleName(c, "seconder")}` : "to Second"}{nHint(c.roles.seconder)}</button> };
      case "opposer": return { p: <button type="button" className="button" {...nKey(c.roles.opposer)} onClick={() => act(ch.callOpposer)}>Call {short(c.roles.opposer)} to Oppose{nHint(c.roles.opposer)}</button> };
      case "caucus":
        if (t && k?.kind === "mod") {
          const firstUp = ch.nextCandidate(c);
          return {
            b: perField,
            p: firstUp ? <button type="button" className="button" {...nKey(firstUp.id)} onClick={() => act((x) => ch.callSpeaker(x, firstUp.id, firstUp.side))}>Call {short(firstUp.id)}{nHint(firstUp.id)}</button> : addStates(true),
            m: <>
              {firstUp && addStates()}
              {extend}
              <button type="button" className="button secondary sm" onClick={() => act(ch.endCaucus)}>End Caucus</button>
            </>,
          };
        }
        return {
          b: <>
            {t && k?.kind !== "unmod" ? null : c.timer && !ch.running(c.timer) && c.timer.left === c.timer.total && <Duration id="fl-cau" label="Caucus Length" value={c.timer ? Math.round(c.timer.total / 1000) : ch.CAUCUS_SECS} min={5} max={ch.TR.maxCaucus}
              onChange={(v, ok) => { if (ok && v !== null) act((x) => ch.setCaucusSecs(x, v)); }} />}
            {ch.takesCaucusNote(c) && <CaucusNote value={ch.caucusNote(c)} act={act} />}
          </>,
          p: timerBtn("button"),
          m: <>
            {extend}
            <button type="button" className="button secondary" onClick={() => act(ch.endCaucus)}>End Caucus</button>
          </>,
        };
      case "floor": {
        const entertain = (cls: string) => waiting[0] ? <button type="button" className={cls} onClick={() => act((x) => ch.entertain(x, waiting[0].id))}>Entertain Next Amendment</button> : null;
        const call = (cls: string) => next ? <button type="button" className={cls} {...nKey(next.id)} onClick={() => act((x) => ch.callSpeaker(x, next.id, next.side, secs))}>Call {short(next.id)}{nHint(next.id)}</button> : null;
        const close = (cls: string) => <button type="button" className={cls} onClick={() => act(ch.closeDebate)}>Close the Debate</button>;
        const caucus = <button type="button" className="button secondary" onClick={() => act((x) => ch.callCaucus(x, t ? 300 : 120))}>Call a Caucus</button>;
        // Trinity takes the next amendment before the next speaker; Evatt hears the speakers' list first.
        const order = t ? ["entertain", "call"] : ["call", "entertain"];
        const first = order.find((o) => (o === "call" ? !!next : !!waiting[0]));
        const btn = (o: string, cls: string) => (o === "call" ? call(cls) : entertain(cls));
        // With more than one amendment in, the chair may take any of them, not only the first handed in.
        const anyAmend = waiting.length > 1
          ? <PickState id="fl-am" label="Entertain Another Amendment" hint="Type a state or clause"
              states={waiting.slice(1).map((a) => ({ id: a.id, name: `${name(a.by)} · ${a.clause}` }))}
              onPick={(id) => act((x) => ch.entertain(x, id))} />
          : null;
        return {
          b: next ? timeField : null,
          p: first ? btn(first, "button") : close("button"),
          m: <>
            {order.filter((o) => o !== first).map((o) => <Fragment key={o}>{btn(o, "button secondary")}{o === "entertain" && anyAmend}</Fragment>)}
            {first === "entertain" && anyAmend}
            {caucus}
            {first && close("button secondary")}
          </>,
        };
      }
      case "closing": {
        const roles = ch.closingRoles(c);
        const nextRole = roles.find((r) => !c.closers.includes(r.id));
        // Standard and Custom: a majority of the member states must be here to vote on a resolution. The chair can still go on.
        const vq = c.style ? ch.quorum(c, "vote") : null;
        const short = !!vq && !vq.met && !ch.voteBlock(c);
        const toVote = (cls: string) => short
          ? <ArmedButton className={cls} label="Continue Without Quorum" again="Press Again to Go to the Vote" onConfirm={() => act(ch.startVote)} />
          : <Why why={ch.voteBlock(c)}><button type="button" className={cls} disabled={!!ch.voteBlock(c)} onClick={() => act(ch.startVote)}>Go to the Vote</button></Why>;
        const roleBtn = (r: (typeof roles)[number], cls: string) => {
          const done = c.closers.includes(r.id);
          return (
            <Why key={r.role} why={done && "Already spoken"}><button type="button" className={cls} disabled={done} onClick={() => act((x) => ch.callCloser(x, r.id))}>
              {done ? `${ch.roleName(c, r.role)} ${name(r.id)} Has Spoken` : `Call the ${ch.roleName(c, r.role)}: ${name(r.id)}`}
            </button></Why>
          );
        };
        return {
          b: short ? <p className={s.hint} role="status" data-tone="warn">{ch.quorumText(vq!, "vote")}.</p> : null,
          p: nextRole ? roleBtn(nextRole, "button") : toVote("button"),
          m: <>
            {roles.filter((r) => r !== nextRole).map((r) => roleBtn(r, "button secondary"))}
            {t && !t.finalDone && !c.closers.length && <button type="button" className="button secondary" onClick={() => act((x) => ch.callCaucus(x, ch.TR.final))}>Final Unmoderated Caucus - 4 min</button>}
            {nextRole && toVote("button secondary sm")}
          </>,
        };
      }
      case "vote": return {
        b: <VoteStats c={c} grid />,
        m: <EveryoneVote c={c} act={act} />,
        p: <Why why={ch.voteBlock(c) || (ch.count(c).left > 0 && `${ch.count(c).left} ${ch.count(c).left === 1 ? "state" : "states"} still to vote`)}><button type="button" className="button" disabled={!!ch.voteBlock(c) || ch.count(c).left > 0} onClick={() => act(ch.finishVote)}>Record the Result</button></Why>,
      };
      case "closed": return t ? {
        b: <VoteStats c={c} grid />,
        p: <button type="button" className="button" onClick={() => act(ch.backToGeneral)}>Back to the Resolutions</button>,
        m: <>
          <button type="button" className="button secondary" onClick={() => act(ch.reopenVote)}>Reopen the Vote</button>
          <Why why={rank === "cochair" && END_WHY}><ArmedButton label="End the Committee" again="Click Again to End the Committee" disabled={rank === "cochair"} onConfirm={() => act(ch.endCommittee)} /></Why>
        </>,
      } : {
        b: <>
          <form id="fl-next-form" className={s.nextRes} onSubmit={(e) => { e.preventDefault(); act((x) => ch.newResolution(x, nextRes)); setNextRes(""); }}>
            <div className="field">
              <label htmlFor="fl-next">Next Resolution</label>
              <input id="fl-next" className="control" value={nextRes} onChange={(e) => setNextRes(e.target.value)} maxLength={160} placeholder="The next resolution to debate" />
            </div>
          </form>
          <VoteStats c={c} grid />
        </>,
        p: <Why why={!nextRes.trim() && "Type the next resolution first"}><button type="submit" form="fl-next-form" className="button" disabled={!nextRes.trim()}>Start the Next Resolution</button></Why>,
        m: <>
          <button type="button" className="button secondary" onClick={() => act(ch.reopenVote)}>Reopen the Vote</button>
          <Why why={rank === "cochair" && END_WHY}><ArmedButton label="End the Committee" again="Click Again to End the Committee" disabled={rank === "cochair"} onConfirm={() => act(ch.endCommittee)} /></Why>
        </>,
      };
      case "ended": return {
        // The committee is over: the one next move is its report, in Analytics (By State, Activity, Scores, Export PDF).
        p: <button type="button" className="button" onClick={() => window.dispatchEvent(new Event("chambers:report"))}>See the Report</button>,
        b: <VoteStats c={c} grid />,
        m: <button type="button" className="button secondary" onClick={() => act(ch.reopenCommittee)}>Reopen the Committee</button>,
      };
      case "amend":
        if (c.amend?.stage === "read") return {
          p: <button type="button" className="button" onClick={() => act((x) => ch.amendAsk(x, aid))}>Vote on Whether to Debate It</button>,
          m: <>
            <div className={s.btnRow}>
              <button type="button" className={sm} onClick={() => act((x) => ch.amendDebate(x, aid))}>Debate Immediately</button>
              <button type="button" className={sm} onClick={() => act((x) => ch.amendVote(x, aid))}>Vote Immediately</button>
            </div>
            <div className={s.btnRow}>
              <button type="button" className={sm} onClick={() => act((x) => ch.callCaucus(x, 120))}>Call a Caucus</button>
              <button type="button" className={sm} onClick={() => act((x) => ch.backOutAmendment(x, aid))}>Set Aside</button>
            </div>
          </>,
        };
        if (c.amend?.stage === "ask" || c.amend?.stage === "vote") return poll3();
        break;
    }
    if (debateOpen && t) {
      const first = !c.debate.run.length;
      const follow = !first && next;
      const amBy = (subA ?? amendment)?.by ?? null;
      const amAway = !!amBy && !ch.isHere(c, amBy);
      const call = first
        ? <Why why={amAway && `${name(amBy)} is marked absent`}><button type="button" className="button" disabled={amAway} {...nKey(amBy)} onClick={() => act((x) => ch.callAmender(x))}>Call {short(amBy)} to Speak{nHint(amBy)}</button></Why>
        : follow
          ? <button type="button" className="button" {...nKey(follow.id)} onClick={() => act((x) => ch.callSpeaker(x, follow.id, follow.side))}>Call {short(follow.id)}{nHint(follow.id)}</button>
          : null;
      const vote = (cls: string) => subA
        ? <button type="button" className={cls} onClick={() => act(ch.subVote)}>Vote on the Amendment to the Amendment</button>
        : <button type="button" className={cls} onClick={() => act((x) => ch.amendVote(x, aid))}>Vote on the Amendment</button>;
      return {
        b: perField,
        p: call ?? vote("button"),
        m: <>
          {addStates()}
          {extend}
          {call && vote("button secondary")}
          {subA && <button type="button" className={sm} onClick={() => act(ch.withdrawSub)}>Withdraw the Amendment to the Amendment</button>}
        </>,
        under: c.style && !subA && amendment ? <SubAmend key={`${amendment.id}|${amendment.text}`} c={c} act={act} parent={amendment} /> : null,
      };
    }
    if (debateOpen) {
      const first = !c.debate.run.length;
      const amBy = amendment?.by ?? null;
      const amAway = !!amBy && !ch.isHere(c, amBy);
      const primary = first
        ? <Why why={amAway && `${name(amBy)} is marked absent`}><button type="button" className="button" disabled={amAway} {...nKey(amBy)} onClick={() => act((x) => ch.callAmender(x, secs))}>Call {short(amBy)} to Speak{nHint(amBy)}</button></Why>
        : next
          ? <button type="button" className="button" {...nKey(next.id)} onClick={() => act((x) => ch.callSpeaker(x, next.id, next.side, secs))}>Call {short(next.id)}{nHint(next.id)}</button>
          : spokeFromList
            ? <button type="button" className="button" onClick={() => act((x) => ch.amendVote(x, aid))}>Vote on the Amendment</button>
            : null;
      const votePrimary = !first && !next && spokeFromList;
      const listPrimary = !primary;
      return {
        b: (first || next) ? timeField : null,
        p: primary ?? addStates(true),
        m: <>
          <div className={s.btnRow}>
            {!votePrimary && <button type="button" className={sm} onClick={() => act((x) => ch.amendVote(x, aid))}>Vote on the Amendment</button>}
            <button type="button" className={sm} onClick={() => act((x) => ch.callCaucus(x, 120))}>Call a Caucus</button>
          </div>
          {!first && (
            <>
              <button type="button" className={sm} aria-expanded={anyOpen} onClick={() => setAnyOpen((v) => !v)}>Call a State</button>
              {anyOpen && (
                <div className={s.anyBox}>
                  <div className={s.pickRow}>
                    <label htmlFor="fl-any" className="sr-only">State</label>
                    <Select flags id="fl-any" className="control" value={anyWho} onChange={(e) => setAnyWho(e.target.value)}>
                      <option value="">Choose a state</option>
                      {c.delegates.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </Select>
                    <Why why={!anyWho && "Choose a state first"}><button type="button" className="button secondary sm" disabled={!anyWho} onClick={() => { act((x) => ch.callSpeaker(x, anyWho, anySide, callBad || callSecs === null ? c.speakSecs + extra(anyWho) : callSecs)); setAnyOpen(false); setAnyWho(""); }}>Call</button></Why>
                  </div>
                  <SideSwitch side={anySide} setSide={setAnySide} />
                </div>
              )}
            </>
          )}
          {!first && !next && !listPrimary && addStates()}
        </>,
      };
    }
    return {};
  })();

  // What is happening on the floor right now, named in the first tag, so a row of yield or point buttons is never the only clue.
  const doing = amendDone ? "Result" : rp ? "Right of Reply"
    : sp ? (sp.phase === "speech" ? (sp.from ? `Yielded by ${short(sp.from)}` : ch.roleName(c, sp.role)) : sp.phase === "ask" ? "POI" : sp.phase === "answer" ? "Reply to a POI" : points ? "POIs" : "Yield")
    : ex ? "Explanation of Vote"
    : c.explain ? "Explanations of Vote"
    : next && typeof title === "string" && title === name(next.id) ? (pend?.id === next.id && pend.from ? `Yielded by ${short(pend.from)}` : listHeading(c))
    : c.step === "amend" && c.amend?.stage === "read" ? "Amendment"
    : c.step === "floor" && !next && waiting.length ? "Amendments"
    // Before the button is pressed: the step the floor is on, so the tags are there from the moment a step opens.
    : c.step === "proposer" || c.step === "seconder" || c.step === "opposer" ? ch.roleName(c, c.step)
    : poll ? "Vote"
    : t && c.step === "statements" ? (stNext ? "Opening Statement" : "Opening Statements")
    : t && c.step === "general" ? "General Debate"
    : c.step === "caucus" ? (k?.kind === "mod" ? "Moderated Caucus" : "Caucus")
    : c.step === "closing" ? "Closing Speeches"
    : c.step === "vote" ? "Vote"
    : c.step === "closed" ? "Result"
    : c.step === "ended" ? "Ended"
    : subA || debateOpen ? "Amendment Debate"
    : c.step === "amend" ? (c.amend?.stage === "vote" ? "Vote" : "Amendment")
    : c.step === "floor" ? "Debate"
    : null;
  const waitChip = c.step === "floor" && !sp && !rp && !next && waiting.length ? `${waiting.length} Waiting` : null;

  const showClock = !!tm && !between && (!!rp || !!c.explain?.who || (c.step !== "closed" && c.step !== "ended"));
  const flagged = typeof title === "string" && c.delegates.some((d) => d.name === title);
  // The stage fades when what it shows changes: a new step, a new speaker, a new part of a speech, a vote.
  const view = [c.step, rp ? `reply:${rp.by}` : "", sp ? `${sp.who}:${sp.phase}:${sp.asker ?? ""}` : "", c.amend?.stage ?? "", c.amend?.sub?.stage ?? "", poll?.kind ?? "", ex?.id ?? (c.explain ? "explain" : ""), k?.kind ?? "", typeof title === "string" ? title : ""].join("|");

  return (
    <div className={s.floorFill} data-notes={noteWho ? "" : undefined}>
      <Stage c={c} act={act} view={view} label="The floor" up={state === "up"} titleText={typeof title === "string" ? title : ""}
        chips={<>
          {doing && <span className={s.chip} data-tone="accent">{doing}</span>}
          {chipSide && <span className={s.chip} data-side={chipSide}>{SIDE[chipSide]}</span>}
          {waitChip && <span className={s.chip} data-tone="next">{waitChip}</span>}
        </>}
        title={flagged ? <><Flag name={title as string} em />{title}</> : title}
        sub={sub || null}
        body={<>
          {t && c.step === "general" && !sp && !poll && (() => {
            const all = ch.drafts(c);
            const done = all.filter((d) => d.result).length;
            return <Stats label="Resolutions" items={[{ label: "Debated", value: done, tone: "ok" }, { label: "Still to Debate", value: all.length - done }]} />;
          })()}
          {amendment && c.step === "amend" && <AmendCard c={c} a={amendment} by={c.amend?.stage !== "read"} short={c.amend?.stage !== "read"} />}
          {c.step === "floor" && !sp && !rp && !next && waiting[0] && (
            <>
              <AmendCard c={c} a={waiting[0]} />
              {waiting.length > 1 && (
                <p className={s.amThen}>Then {waiting.slice(1, 4).map((w) => <span key={w.id}><Flag name={name(w.by)} />{name(w.by)}</span>)}{waiting.length > 4 && <span>+{waiting.length - 4} more</span>}</p>
              )}
            </>
          )}
          {/* Who is on the list, in the order they will be called, under the state the stage names as next. */}
          {!sp && !rp && !poll && !c.explain && next && typeof title === "string" && title === name(next.id) && (() => {
            const order = ch.speakingOrder(c);
            return (
              <div className={s.poiTrail}>
                <span className={s.poiTrailHead}>{listHeading(c)}<b>{order.length}</b></span>
                <ol>{order.map((x, i) => <li key={x.id} data-first={i === 0 || undefined}><span className="num">{i + 1}</span><Flag name={name(x.id)} /><span>{name(x.id)}</span></li>)}</ol>
              </div>
            );
          })()}
          {/* With no one on the list, the states that have spoken least, to call on or add in one press. */}
          {!sp && !rp && !poll && !c.explain && !next && ch.listOpen(c) && typeof title === "string" && (/List Is Empty$/.test(title) || (t && c.step === "general" && !!c.style)) && <Quietest c={c} act={act} />}
          {sp && points && sp.phase === "after" && (
            <div className={s.poiTrail}>
              <span className={s.poiTrailHead}>POIs Taken<b>{sp.pois}</b></span>
              <ol>
                {askedBy.map((id, i) => <li key={`${id}-${i}`}><span className="num">{i + 1}</span><Flag name={name(id)} /><span>{name(id)}</span></li>)}
                <li data-next><span className="num">{askedBy.length + 1}</span><span>Next POI</span></li>
              </ol>
            </div>
          )}
          {amendDone && c.result && <Stats label="The vote" items={[{ label: "For", value: c.result.yes, tone: "ok" }, { label: "Against", value: c.result.no, tone: "bad" }, { label: "Abstaining", value: c.result.abstain, tone: "none" }]} />}
          {c.result && !c.poll && !amendDone && <p className={s.result} data-pass={c.result.passed}><strong>{c.result.passed ? "Passed" : "Failed"}:</strong> {c.result.yes} For, {c.result.no} Against, {c.result.abstain} Abstaining</p>}
          {showClock && <div className={s.time} data-state={state} data-over={ch.overtime(tm!, now) > 0 || undefined} role="timer">{ch.timerText(tm!, now)}</div>}
          {k?.clock && (
            <div className={s.caucClock} data-state={kUp ? "up" : kRun ? "running" : "paused"}>
              <span>Whole caucus</span>
              <b className="num" role="timer">{ch.clock(kLeft)}</b>
            </div>
          )}
          {slots.b}
        </>}
        primary={slots.p}
        more={<>
          {slots.m}
          {/* A right of reply can be given at any point, so it sits with the chair's other moves; its form opens under the stage. */}
          {!rp && ch.hasReply(c) && <Why why={replyWhy}><button type="button" className={sm} disabled={!!replyWhy} aria-expanded={replyOpen && !replyWhy} aria-keyshortcuts="R" data-key="r" onClick={() => setReplyOpen((v) => !v)}>Right of Reply<Kbd k="R" /></button></Why>}
        </>}
        foot={<>
          <div className={s.track} aria-hidden="true" data-off={!showClock || undefined}><i style={{ width: `${showClock ? pct : 0}%` }} /></div>
          {!tm && slots.b === timeField && (
            <div className={s.nudges}>
              <button type="button" className="button secondary" disabled={secs <= 5} onClick={() => nudgeCall(-15)} aria-label="Take 15 seconds off this speech">−15s</button>
              <button type="button" className="button secondary" disabled={secs >= 3600} onClick={() => nudgeCall(15)} aria-label="Add 15 seconds to this speech">+15s</button>
              <button type="button" className="button secondary" disabled={secs === base} onClick={() => { setCallBad(false); setCallSecs(null); }}>Reset</button>
            </div>
          )}
          {tm && !between && (
            <div className={s.nudges}>
              {!rp && !sp && c.step !== "caucus" && timerBtn("button secondary")}
              <button type="button" className="button secondary" onClick={() => act((x) => ch.nudgeTimer(x, -15, ch.now()), false)} aria-label="Take 15 seconds off">−15s</button>
              <button type="button" className="button secondary" onClick={() => act((x) => ch.nudgeTimer(x, 15, ch.now()), false)} aria-label="Add 15 seconds">+15s</button>
              <button type="button" className="button secondary" onClick={() => act(ch.resetTimer, false)}>Reset</button>
            </div>
          )}
        </>} />
      {slots.under}
      {replyOpen && !replyWhy && ch.hasReply(c) && <section className={`panel ${s.floorMore}`} aria-label="Right of reply"><ReplyPicker c={c} act={act} close={() => setReplyOpen(false)} /></section>}
      {noteWho && <section className={`panel ${s.floorMore} ${s.floorNotes}`} aria-label="Speaker notes"><NoteBox key={noteWho} c={c} act={act} who={noteWho} id="fl-chair-note" /><StageMarks c={c} act={act} who={noteWho} /></section>}
    </div>
  );
}

/** The time for the next speech, as the big clock it will run on: "2:30", or "2" for 2:00, can be typed over it. */
function SpeechTime({ secs, onChange }: { secs: number; onChange: (v: number | null) => void }) {
  const [text, setText] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Moved by the buttons beside it (±15s, Reset) while not being typed in: what was typed gives way to the new time.
  useEffect(() => { if (document.activeElement !== input.current) setText(null); }, [secs]);
  const shown = ch.clock(secs * 1000);
  const parse = (t: string): number | null => {
    const m = t.trim().match(/^(\d{1,2})(?::(\d{1,2}))?$/);
    if (!m) return null;
    const v = Number(m[1]) * 60 + Number(m[2] ?? 0); // a bare number is minutes, as "2" is 2:00
    return m[2] !== undefined && Number(m[2]) > 59 ? null : v >= 5 && v <= 3600 ? v : null;
  };
  const bad = text !== null && parse(text) === null;
  return (
    <label className={s.speechTime}>
      <span className={s.poiTrailHead}>{bad ? "Type a time such as 2:00" : "Time for This Speech"}</span>
      <input ref={input} className={`num ${s.time}`} data-state="paused" inputMode="numeric" value={text ?? shown} aria-invalid={bad || undefined}
        style={{ width: `calc(${Math.max(3, (text ?? shown).length) * 0.62}em + 12px)` }} onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => { setText(e.target.value); onChange(parse(e.target.value)); }}
        onBlur={() => { if (!bad) setText(null); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); if (e.key === "Escape") { setText(null); onChange(secs); } e.currentTarget.blur(); } }} />
      
    </label>
  );
}

/** The three states present that have spoken least (fewest speeches, then least time), each with a button to add them to
    the speakers' list: on either side when the debate has sides. */
function Quietest({ c, act }: { c: Chamber; act: Act }) {
  const sided = ch.sided(c);
  const can = (id: string) => (sided ? ch.canAdd(c, id, "for") || ch.canAdd(c, id, "against") : ch.canAdd(c, id, "for"));
  const rows = ch.summary(c).filter((r) => can(r.id))
    .sort((a, b) => a.speeches - b.speeches || a.secs - b.secs || a.name.localeCompare(b.name)).slice(0, 3);
  if (!rows.length) return null;
  const add = (id: string, side: Side) => act((x) => ch.addToList(x, id, side));
  return (
    <div className={s.quiet}>
      <span className={s.poiTrailHead}>Spoken Least</span>
      <ol>
        {rows.map((r) => (
          <li key={r.id}>
            <span className={s.quietName}><Flag name={r.name} />{r.name}</span>
            <span className={s.quietN}>{r.speeches === 1 ? "1 speech" : `${r.speeches} speeches`}</span>
            {sided ? (
              <span className={s.quietAdd}>
                <button type="button" className="button sm" data-side="for" disabled={!ch.canAdd(c, r.id, "for")} onClick={() => add(r.id, "for")} aria-label={`Add ${r.name} in favour`}>In Favour</button>
                <button type="button" className="button sm" data-side="against" disabled={!ch.canAdd(c, r.id, "against")} onClick={() => add(r.id, "against")} aria-label={`Add ${r.name} against`}>Against</button>
              </span>
            ) : (
              <span className={s.quietAdd}><button type="button" className="button sm" onClick={() => add(r.id, "for")} aria-label={`Add ${r.name} to the list`}>Add</button></span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
