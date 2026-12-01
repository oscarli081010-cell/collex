"use client";

import { useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import { ICONS } from "../IconButton";
import s from "../Chambers.module.css";
import Select from "../Select";
import Flag from "../Flag";
import { ArmedButton, Why } from "../RoomChair";
import IconButton from "../IconButton";
import { type Act, Seg, Stats, NoteBox, Stage, findsState } from "./shared";

/* The three parts of the debate, and the step inside the one we're in: one slim line beside the tabs. */
export function Rail({ c }: { c: Chamber }) {
  const idx = ch.stageIndex(c);
  return (
    <ol className={s.steps} aria-label="Where the council is">
      {ch.stagesOf(c).map((label, i) => (
        <li key={label} data-state={i < idx ? "done" : i === idx ? "now" : "next"} aria-current={i === idx ? "step" : undefined}>
          <span className={s.stepDot}>{i < idx ? ICONS.check : i + 1}</span>
          <span className={s.stepLabel}>{label}</span>
          {i === idx && <span className={s.stepSub} title={ch.substep(c)}>{ch.substep(c)}</span>}
        </li>
      ))}
    </ol>
  );
}

/* Opening, 1: the welcome, with the resolution. */
export function Welcome({ c, act }: { c: Chamber; act: Act }) {
  const [text, setText] = useState("");
  return (
    <Stage c={c} act={act} view="welcome" label="Welcome" title={`Welcome to ${c.name}`}
      body={c.topic ? (
        <div className={s.resBox}>
          <span className={s.tag}>{c.tr ? "Topic" : "Resolution"}</span>
          <p className={`serif ${s.resText}`}>{c.topic}</p>
        </div>
      ) : (
        <form className={s.resBox} onSubmit={(e) => { e.preventDefault(); act((x) => ch.setResolution(x, text)); }}>
          <div className="field">
            <label htmlFor="wl-res">Resolution</label>
            <input id="wl-res" className="control" value={text} onChange={(e) => setText(e.target.value)} maxLength={160} placeholder="The resolution being debated" />
          </div>
          <Why why={!text.trim() && "Type the resolution first"}><button type="submit" className="button secondary block" disabled={!text.trim()}>Save the Resolution</button></Why>
        </form>
      )}
      primary={<Why why={!c.topic && "Save the resolution first"}><button type="button" className="button" disabled={!c.topic} onClick={() => act(ch.startRoll)}>Start Roll Call</button></Why>} />
  );
}

/* Opening, 2: the roll call. The stage keeps the count and the way on; the states themselves are in the card under it. */
export const ATTEND: ch.Attend[] = ["absent", "present", "voting"];
export function RollCallOpen({ c, act }: { c: Chamber; act: Act }) {
  const n = ch.rollCount(c);
  // Standard and Custom: a third of the member states must be here to open debate. The chair can still go on.
  const q = c.style ? ch.quorum(c, "debate") : null;
  return (
    <Stage c={c} act={act} view="roll" labelledBy="rc-h" title="Roll Call"
      body={<>
        <Stats label="Roll Call So Far" bar items={[
          { label: "Present & Voting", value: n.voting, tone: "ok" },
          { label: "Present", value: n.present, tone: "accent" },
          { label: "Absent", value: n.absent, tone: "warn" },
          { label: "Not Marked Yet", value: n.unmarked },
        ]} />
        {q && <p className={s.hint} role="status" data-tone={q.met ? undefined : "warn"}>{ch.quorumText(q, "debate")}{q.met ? "" : ". Mark more states present, or continue without quorum."}</p>}
      </>}
      primary={!q || q.met
        ? <button type="button" className="button" onClick={() => act(ch.beginDebate)}>Begin Debate</button>
        : <ArmedButton className="button" label="Continue Without Quorum" again="Press Again to Begin Debate" onConfirm={() => act(ch.beginDebate)} />}
      more={<>
        <button type="button" className="button secondary" onClick={() => act((x) => ch.markAllRoll(x, "present"))}>Everyone Present</button>
        <button type="button" className="button secondary" onClick={() => act((x) => ch.markAllRoll(x, "voting"))}>Everyone Present & Voting</button>
      </>} />
  );
}

/* The states to mark at the roll call, under the stage, in columns read down like a printed roll. */
export function RollGrid({ c, act }: { c: Chamber; act: Act }) {
  return (
    <section className={`panel ${s.list}`} aria-labelledby="rc-list">
      <div className={s.head}>
        <h2 id="rc-list" className={s.h2}>States</h2>
        <span className="badge">{c.delegates.length}</span>
      </div>
      <ul className={s.ballots}>
        {c.delegates.map((d) => (
          <li key={d.id} className={s.ballot}>
            <span className={s.cname2}><Flag name={d.name} />{d.name}</span>
            <Seg label={`Roll call: ${d.name}`} value={c.roll[d.id]} className={`${s.ballotSeg} ${s.rollSeg}`}
              items={ATTEND.map((a) => ({ id: a, label: ch.ATTEND_LABEL[a] }))}
              onPick={(a) => act((x) => ch.markRoll(x, d.id, c.roll[d.id] === a ? null : a))} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* After the roll call, at every step: who is here, and the way to change it (a late arrival, a state that has left)
   without leaving the step the committee is on. The chairs' private notes on each state can be opened from here too. During a vote the roll is
   closed, so the choices are shown but can't be changed. */
const ROLL_SHUT = "The roll can\u2019t be changed during a vote";
export function Attendance({ c, act }: { c: Chamber; act: Act }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const n = ch.rollCount(c);
  const shut = !ch.rollOpen(c);
  const here = ch.present(c);
  const members = c.delegates.length;
  const found = c.delegates.filter((d) => findsState(d.name, q));
  const noteWho = noteFor && ch.has(c, noteFor) ? noteFor : null;
  // What the attendance changes, which is different in each procedure.
  const vq = c.style ? ch.quorum(c, "vote") : null;
  const effect = c.style
    ? `A motion needs ${ch.motionNeeds(c, "mod")} For, and closing the debate ${ch.motionNeeds(c, "close")}, of the ${here} present.`
    : c.tr
      ? `${here} of ${members} present. A vote passes with more For than Against.`
      : `${here} of ${members} present. A resolution needs ${ch.needed(members)} For, three-fifths of all ${members} members.`;
  return (
    <section className={`panel ${s.list}`} aria-labelledby="at-h">
      <div className={s.head}>
        <h2 id="at-h" className={s.h2}>Attendance</h2>
        <button type="button" className="button secondary sm" aria-expanded={open} aria-controls="at-list" onClick={() => setOpen((v) => !v)}>{open ? "Done" : "Change Attendance"}</button>
      </div>
      <Stats label="Attendance" bar items={[
        { label: "Present & Voting", value: n.voting, tone: "ok" },
        { label: "Present", value: n.present, tone: "accent" },
        { label: "Absent", value: n.absent, tone: "warn" },
        ...(n.unmarked ? [{ label: "Not Marked", value: n.unmarked }] : []),
      ]} />
      {vq && <p className={s.hint} role="status" data-tone={vq.met ? undefined : "warn"}>{ch.quorumText(vq, "vote")}.</p>}
      <p className={s.hint} role="status">{effect}</p>
      {open && (
        <div id="at-list" className={s.panelBody}>
          <div className="field">
            <label htmlFor="at-find">Find a State</label>
            <input id="at-find" className="control" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name" autoComplete="off" autoFocus />
          </div>
          {noteWho && <NoteBox key={noteWho} c={c} act={act} who={noteWho} id="at-note" />}
          {found.length ? (
            <ul className={s.ballots}>
              {found.map((d) => (
                <li key={d.id} className={`${s.ballot} ${s.attRow}`}>
                  <span className={s.cname2}><Flag name={d.name} />{d.name}</span>
                  <Seg label={`Attendance: ${d.name}`} value={c.roll[d.id]} className={`${s.ballotSeg} ${s.rollSeg}`}
                    items={ATTEND.map((a) => ({ id: a, label: ch.ATTEND_LABEL[a], off: shut, why: ROLL_SHUT }))}
                    onPick={(a) => { if (c.roll[d.id] !== a) act((x) => ch.markRoll(x, d.id, a)); }} />
                  <IconButton label={`Private Notes on ${d.name}`} icon={ICONS.edit} pressed={noteWho === d.id} onClick={() => setNoteFor(noteWho === d.id ? null : d.id)} />
                </li>
              ))}
            </ul>
          ) : <p className={s.empty}>No state by that name.</p>}
        </div>
      )}
    </section>
  );
}

/* Opening, 3: the chair chooses the Proposer, Seconder and Opposer. Each choice is saved as it is made, so the display shows it at once. */
const PICK = [["proposer", "Proposer"], ["seconder", "Seconder"], ["opposer", "Opposer (optional)"]] as const;
export function Pick({ c, act }: { c: Chamber; act: Act }) {
  const pool = c.delegates.filter((d) => ch.isHere(c, d.id)); // a state not marked counts as present
  const ok = !!(c.roles.proposer && c.roles.seconder); // nobody has to oppose
  const why = ok ? null : !c.roles.proposer && !c.roles.seconder ? "Choose a proposer and seconder" : !c.roles.proposer ? "Choose a proposer" : "Choose a seconder";
  return (
    <Stage c={c} act={act} view="pick" as="form" onSubmit={(e) => { e.preventDefault(); if (ok) act(ch.startSpeeches); }} label="Choose the Speakers" title="Choose the Speakers"
      body={
        <div className={s.three}>
          {PICK.map(([role, label]) => {
            const taken = PICK.filter(([k]) => k !== role).map(([k]) => c.roles[k]);
            return (
              <div key={role} className="field">
                <label htmlFor={`pk-${role}`}>{label}</label>
                <Select id={`pk-${role}`} className="control" value={c.roles[role] ?? ""} onChange={(e) => act((x) => ch.pickRole(x, role, e.target.value || null))}>
                  <option value="">{role === "opposer" ? "No opposer" : "Choose a state"}</option>
                  {pool.filter((d) => !taken.includes(d.id)).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </div>
            );
          })}
        </div>
      }
      primary={<Why why={why}><button type="submit" className="button" disabled={!ok}>Start the Speeches</button></Why>} />
  );
}

/* Trinity Grammar MUN: introducing a resolution. Its proposer and co-proposer come from the draft (a given resolution has none yet); the chair chooses an opposer, if anyone will. */
export function TrinityPick({ c, act }: { c: Chamber; act: Act }) {
  const d = ch.currentDoc(c);
  const name = (id: string | null) => ch.nameOf(c, id);
  const here = c.delegates.filter((x) => ch.isHere(c, x.id) && !ch.observing(c, x.id)); // a state not marked counts as present
  const pool = here.filter((x) => x.id !== c.roles.proposer && x.id !== c.roles.seconder);
  const title = `Introduce the ${ch.resNoun(c).replace("resolution", "Resolution")}`;
  return (
    <Stage c={c} act={act} view="pick" as="form" onSubmit={(e) => { e.preventDefault(); act(ch.startSpeeches); }} label={title} title={title}
      body={<>
        {d && (
          <div className={s.resBox}>
            <span className={s.tag}>{c.tr && !c.style ? `${d.seen ? "Seen" : "Unseen"} Resolution` : ch.resNoun(c)}</span>
            <p className={`serif ${s.resText}`}>{d.title}</p>
          </div>
        )}
        <div className={s.three}>
          {d && !d.proposer ? (
            <>
              <div className="field">
                <label htmlFor="pk-proposer">Proposer</label>
                <Select id="pk-proposer" className="control" value={c.roles.proposer ?? ""} onChange={(e) => act((x) => ch.pickRole(x, "proposer", e.target.value || null))}>
                  <option value="">Which state?</option>
                  {c.delegates.filter((x) => here.some((h) => h.id === x.id) && x.id !== c.roles.seconder && x.id !== c.roles.opposer).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              </div>
              <div className="field">
                <label htmlFor="pk-second">{ch.roleName(c, "seconder")}</label>
                <Select id="pk-second" className="control" value={c.roles.seconder ?? ""} onChange={(e) => act((x) => ch.pickRole(x, "seconder", e.target.value || null))}>
                  <option value="">Which state?</option>
                  {c.delegates.filter((x) => here.some((h) => h.id === x.id) && x.id !== c.roles.proposer && x.id !== c.roles.opposer).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              </div>
            </>
          ) : (
            <>
              <div className="field"><span>Proposer</span><p className={s.fixedVal}><Flag name={name(c.roles.proposer)} />{name(c.roles.proposer)}</p></div>
              <div className="field"><span>{ch.roleName(c, "seconder")}</span><p className={s.fixedVal}><Flag name={name(c.roles.seconder)} />{name(c.roles.seconder)}</p></div>
            </>
          )}
          <div className="field">
            <label htmlFor="pk-opposer">Opposer (optional)</label>
            <Select id="pk-opposer" className="control" value={c.roles.opposer ?? ""} onChange={(e) => act((x) => ch.pickRole(x, "opposer", e.target.value || null))}>
              <option value="">No opposer</option>
              {pool.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </div>
        </div>
      </>}
      primary={<Why why={!ch.has(c, c.roles.proposer) && !ch.has(c, c.roles.seconder) ? `Choose a proposer and ${ch.roleName(c, "seconder").toLowerCase()}` : !ch.has(c, c.roles.proposer) ? "Choose a proposer" : !ch.has(c, c.roles.seconder) && `Choose a ${ch.roleName(c, "seconder").toLowerCase()}`}><button type="submit" className="button" disabled={!ch.has(c, c.roles.proposer) || !ch.has(c, c.roles.seconder)}>Start the Speeches</button></Why>}
      more={<button type="button" className="button secondary" onClick={() => act(ch.cancelIntroduction)}>Back to the Resolutions</button>} />
  );
}
