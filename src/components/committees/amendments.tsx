"use client";

import { useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber, Side } from "@/lib/chamber";
import IconButton, { ICONS } from "../IconButton";
import s from "../Chambers.module.css";
import Select from "../Select";
import Flag from "../Flag";
import { Why } from "../RoomChair";
import { Placard } from "../Drawings";
import board from "../board.module.css";
import { SWAP, uid, SIDE, type Act, Seg, SideSwitch, CardSide, steps } from "./shared";
import { useDragSort } from "../DragSort";

/** A name for searching: lower case, without accents, so "cote" finds Côte d'Ivoire. */
const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** The name of the speakers' list open now: the general list, a caucus's, or the amendment's. */
export function listHeading(c: Chamber): string {
  return c.tr ? (c.step === "general" ? "General Speakers\u2019 List" : c.step === "caucus" ? "Moderated Caucus Speakers\u2019 List" : (c.step === "floor" || c.step === "proposer" || c.step === "seconder" || c.step === "opposer") ? `${ch.resNoun(c).replace("resolution", "Resolution")} Speakers\u2019 List` : c.step === "amend" ? "Amendment Speakers\u2019 List" : "Speakers\u2019 List") : c.step === "amend" ? "Amendment Speakers\u2019 List" : "General Speakers\u2019 List";
}

/* Adding a state to the list open now: here under the stage, and in the column beside it when the chair keeps it there. */
export function AddToList({ c, act, id, compact }: { c: Chamber; act: Act; id: string; compact?: boolean }) {
  const [who, setWho] = useState("");
  const [side, setSide] = useState<Side>("for");
  const [stance, setStance] = useState<"none" | Side>("none"); // the general list and a moderated caucus: whether the state speaks For or Against
  const options = c.delegates.filter((d) => ch.canAdd(c, d.id, side));
  const spokeN = ch.spokeCount(c);
  const pick = options.some((d) => d.id === who) ? who : "";
  const plain = !ch.sided(c); // the general list and a moderated caucus are one list of states
  return (
    <form className={s.addRow} data-compact={compact || undefined} onSubmit={(e) => { e.preventDefault(); if (pick) { act((x) => ch.addToList(x, pick, stance === "against" ? "against" : plain ? "for" : side, plain && stance !== "none")); setWho(""); } }}>
      <label htmlFor={id} className="sr-only">Add a State to the List</label>
      <Select id={id} className={`control ${s.addWho}`} value={pick} onChange={(e) => setWho(e.target.value)}>
        <option value="">{options.length ? "Add a state…" : "No one else can join this side"}</option>
        {options.map((d) => <option key={d.id} value={d.id}>{d.name}{spokeN[d.id] ? ` · spoken ${spokeN[d.id]} ${spokeN[d.id] === 1 ? "time" : "times"}` : ""}</option>)}
      </Select>
      {!plain && <SideSwitch side={side} setSide={setSide} />}
      {plain && !!c.tr && <Seg label="Stance" value={stance} onPick={setStance} className={s.sideSeg} items={[{ id: "none", label: "No Side" }, { id: "for", label: SIDE.for }, { id: "against", label: SIDE.against }]} />}
      <Why why={!pick && (options.length ? "Choose a state first" : "No one else can join this side")}><button type="submit" className="button secondary" disabled={!pick}>Add</button></Why>
    </form>
  );
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/* The speakers' list: For and Against, each card numbered by when it will be called. The sides take turns (the other
   side from whoever spoke last), so the first state added is not always the first called; the numbers show it. */
export function Lists({ c, act }: { c: Chamber; act: Act }) {
  const next = ch.nextCandidate(c);
  const order = ch.speakingOrder(c); // one list, in the order the states will be called (the sides take turns)
  // A state dragged to a new place moves past its own side until it is called there (or as near as the sides taking turns allow).
  const grip = useDragSort((from, to) => {
    const id = order[from]?.id;
    if (id) act((y) => {
      let z = y;
      for (let k = 0; k < order.length; k++) {
        const at = ch.speakingOrder(z).findIndex((x) => x.id === id);
        if (at === to || at < 0) break;
        const n = ch.shiftList(z, id, at < to ? 1 : -1);
        if (n === z) break;
        z = n;
      }
      return z;
    });
  });
  const plain = !ch.sided(c); // the general list and a moderated caucus have no sides
  const heading = listHeading(c);

  // The way to add a state on the left, the list on the right, like the amendments, in every procedure.
  return (
    <div className={s.pair}>
      <section className={`panel ${s.list}`} aria-labelledby="ch-list-add">
        <div className={s.head}>
          <h2 id="ch-list-add" className={s.h2}>Add to the {heading}</h2>
        </div>
        <div className={s.panelBody}><AddToList c={c} act={act} id="ch-add" /></div>
      </section>
      <section className={`panel ${s.list}`} aria-labelledby="ch-list">
        <div className={s.head}>
          <h2 id="ch-list" className={s.h2}>{heading}</h2>
          <span className={s.wCount}>{order.length}</span>
        </div>
        {order.length ? (
          <ol className={s.queue}>
            {order.map((x, i) => (
              <li key={x.id} data-next={next?.id === x.id} data-sort-item="">
                <button {...grip(i, order.length, ch.nameOf(c, x.id))} />
                <span className={s.qPlace} title={`Called ${ordinal(i + 1)}`}><span className="sr-only">Called </span>{i + 1}</span>
                <span className={s.qname}><Flag name={ch.nameOf(c, x.id)} />{ch.nameOf(c, x.id)}</span>
                {(!plain || x.stance) && <span className={s.chip} data-side={x.side}>{SIDE[x.side]}</span>}
                <span className={s.rowBtns}>
                  {!plain && <IconButton label={`${ch.nameOf(c, x.id)} changes side`} icon={SWAP} onClick={() => act((y) => ch.switchSide(y, x.id))} />}
                  <IconButton label={`Remove ${ch.nameOf(c, x.id)}`} icon={ICONS.close} onClick={() => act((y) => ch.removeFromList(y, x.id))} />
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <div className={`${board.empty} ${s.emptyCard}`}>
            <Placard />
            <p className={board.emptyTitle}>No <em>Speakers</em> Right Now</p>
          </div>
        )}
      </section>
    </div>
  );
}

const STATUS: Record<ch.Amendment["status"], string> = { waiting: "Waiting", entertained: "Being Considered", passed: "Passed", failed: "Failed", withdrawn: "Withdrawn", invalid: "Ruled Invalid" };
export const HOW: Record<ch.AmendHow, string> = { strike: "Strike", amend: "Amend", add: "Add" };

/* Amendments, in two boxes: handing one in (left), and the line of them waiting and what became of the rest (right). */
/** How many states have signed, against the states present: the more sponsors the better. */
function SignMeter({ have, of }: { have: number; of: number }) {
  return (
    <div className={s.sigMeter} data-met={have >= 2} role="img" aria-label={`${have} of ${of} states have signed`}>
      <span className={s.kMeter}>
        <span className={s.kMeterBar}><i style={{ width: `${Math.min(100, (have / Math.max(of, 1)) * 100)}%` }} /></span>
        <span className={s.kMeterText}><b>{have}</b> of <b>{of}</b> signed</span>
      </span>
    </div>
  );
}

/** Who signed an amendment, set out like the signatories of a document. */
function Signers({ c, a }: { c: Chamber; a: ch.Amendment }) {
  const [open, setOpen] = useState(false);
  const ids = [a.by, ...(a.seconder ? [a.seconder] : []), ...a.backers.filter((x) => x !== a.seconder)];
  return (
    <>
      <button type="button" className="button secondary sm block" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Hide Signatories" : "Show Signatories"} - {ids.length}</button>
      {open && (
        <span className={`${s.kSigners} ${s.reveal}`}>
          {ids.map((id) => (
            <span key={id} className={s.kSigner} data-tone={id === a.by ? "lead" : id === a.seconder ? "second" : undefined}>
              {ch.nameOf(c, id)}
              {id === a.by && <small>proposer</small>}
              {id === a.seconder && <small>seconder</small>}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

/* Handing in an amendment. Signatories are found by name: type a few letters and pick the state (Enter takes the first
   match), and each one picked shows as a tag that can be taken off. `idp` keeps the ids apart where the form shows twice. */
export function AmendmentForm({ c, act, idp = "am" }: { c: Chamber; act: Act; idp?: string }) {
  const [by, setBy] = useState("");
  const [clause, setClause] = useState("");
  const [text, setText] = useState("");
  const [backers, setBackers] = useState<string[]>([]);
  const [second, setSecond] = useState("");
  const [consensus, setConsensus] = useState(false);
  const [how, setHow] = useState<ch.AmendHow>("amend");
  const [find, setFind] = useState(""); // the name being searched for, to add as a signatory
  const [listing, setListing] = useState(false); // the box was clicked: show every state that can still sign
  const t = c.tr;
  // Trinity: a proposer, a seconder if there is one, and as many sponsors as possible. A clause already amended needs full consensus.
  const signed = new Set([by, second, ...backers].filter(Boolean)).size;
  const again = !!t && ch.amendedClause(c, clause);
  const ready = !!by && text.trim().length > 0 && (!t || (second !== by && (!again || consensus)));
  const why = ready ? null : !by ? "Choose the state it's from" : !text.trim() ? "Describe the amendment" : "Confirm full consensus for this clause";
  const free = c.delegates.filter((d) => !ch.observing(c, d.id));
  const q = fold(find);
  const found = q || listing ? free.filter((d) => d.id !== by && d.id !== second && !backers.includes(d.id) && fold(d.name).includes(q)) : [];
  const sign = (id: string) => { setBackers((b) => (b.includes(id) ? b : [...b, id])); setFind(""); };
  const noun = t ? "Co-sponsors" : "Signatories";
  return (
    <section className={`panel ${s.list}`} aria-labelledby={`${idp}-h`}>
      <div className={s.head}>
        <h2 id={`${idp}-h`} className={s.h2}>Add an Amendment</h2>
      </div>
      <form className={s.panelBody} onSubmit={(e) => { e.preventDefault(); if (!ready) return; act((x) => ch.submitAmendment(x, uid(), by, clause, text, backers, t ? second || null : null, consensus, how)); setText(""); setClause(""); setBackers([]); setSecond(""); setConsensus(false); setFind(""); }}>
        <div className={s.two}>
          <div className="field">
            <label htmlFor={`${idp}-by`} className="sr-only">Amendment from</label>
            <Select id={`${idp}-by`} className="control" value={by} onChange={(e) => { setBy(e.target.value); setBackers((b) => b.filter((x) => x !== e.target.value)); if (second === e.target.value) setSecond(""); }}>
              <option value="">From which state?</option>
              {free.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </div>
          <div className="field">
            <label htmlFor={`${idp}-cl`} className="sr-only">Clause</label>
            <input id={`${idp}-cl`} className="control" value={clause} onChange={(e) => setClause(e.target.value)} placeholder="E.g., Operative Clause 1" maxLength={40} />
          </div>
        </div>
        {t && (
          <div className="field">
            <label htmlFor={`${idp}-sec`} className="sr-only">Seconder</label>
            <Select id={`${idp}-sec`} className="control" value={second} onChange={(e) => { setSecond(e.target.value); setBackers((b) => b.filter((x) => x !== e.target.value)); }}>
              <option value="">Seconder (optional)</option>
              {free.filter((d) => d.id !== by).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </div>
        )}
        <Seg label="What It Does to the Clause" value={how} onPick={setHow} items={[{ id: "amend", label: "Amend" }, { id: "strike", label: "Strike" }, { id: "add", label: "Add" }]} />
        <div className="field">
          <label htmlFor={`${idp}-tx`} className="sr-only">Description</label>
          <textarea id={`${idp}-tx`} className="control" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder="Description" />
        </div>
        <div className={`field ${s.signField}`}>
          <label htmlFor={`${idp}-sig`}>{noun}{backers.length > 0 && <span className={s.signCount}>{backers.length}</span>}</label>
          <input id={`${idp}-sig`} className="control" type="search" value={find} autoComplete="off" placeholder="Search for a state to add"
            aria-controls={`${idp}-sig-list`} aria-describedby={`${idp}-sig-hint`}
            onChange={(e) => { setFind(e.target.value); setListing(true); }}
            onFocus={() => setListing(true)} onClick={() => setListing(true)} onBlur={() => setListing(false)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found[0]) sign(found[0].id); } else if (e.key === "Escape") { setFind(""); setListing(false); } }} />
          <span id={`${idp}-sig-hint`} className="sr-only">Enter adds the first match</span>
          {(q || listing) && (
            <ul id={`${idp}-sig-list`} className={s.signFound} aria-label="Matching states">
              {found.length
                ? found.map((d) => <li key={d.id}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => sign(d.id)}><Flag name={d.name} />{d.name}<span aria-hidden="true">Add</span></button></li>)
                : <li className={s.signNone}>{q ? "No state by that name" : "Every state has signed"}</li>}
            </ul>
          )}
          {backers.length > 0 && (
            <ul className={s.signed} aria-label={noun}>
              {backers.map((id) => (
                <li key={id}><Flag name={name0(c, id)} /><span>{name0(c, id)}</span><button type="button" aria-label={`Take off ${name0(c, id)}`} onClick={() => setBackers((b) => b.filter((x) => x !== id))}>{"\u00D7"}</button></li>
              ))}
            </ul>
          )}
        </div>
        {t && <SignMeter have={signed} of={ch.present(c) || c.delegates.length} />}
        {again && (
          <label className={s.check}><input type="checkbox" checked={consensus} onChange={(e) => setConsensus(e.target.checked)} />This clause was already amended: full consensus, no votes against and no abstentions</label>
        )}
        <Why why={why}><button type="submit" className="button secondary block" disabled={!ready}>Add Amendment</button></Why>
      </form>
    </section>
  );
}
const name0 = (c: Chamber, id: string) => ch.nameOf(c, id);

/* Standard and Custom: an amendment to the amendment being debated. One at a time, and none to that one. */
export function SubAmend({ c, act, parent }: { c: Chamber; act: Act; parent: ch.Amendment }) {
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState("");
  const [text, setText] = useState(parent.text);
  if (parent.to) return null;
  const free = c.delegates.filter((d) => !ch.observing(c, d.id) && ch.isHere(c, d.id));
  const why = !ch.subOpen(c) ? "Wait until the speech is over" : !by ? "Choose the state it's from" : !text.trim() ? "Write the new wording" : text.trim() === parent.text ? "Change the wording first" : null;
  if (!open) return <button type="button" className="button secondary sm" aria-expanded={false} onClick={() => setOpen(true)}>Move an Amendment to This Amendment</button>;
  return (
    <form className={s.anyBox} onSubmit={(e) => { e.preventDefault(); if (why) return; act((x) => ch.moveSubAmendment(x, uid(), by, text)); setOpen(false); setBy(""); }}>
      <div className="field">
        <label htmlFor="fl-sub-by">From</label>
        <Select id="fl-sub-by" className="control" value={by} onChange={(e) => setBy(e.target.value)}>
          <option value="">Choose a state</option>
          {free.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </div>
      <div className="field">
        <label htmlFor="fl-sub-tx">The Amendment Would Read</label>
        <textarea id="fl-sub-tx" className="control" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} />
      </div>
      <p className={s.hint}>Debated and voted on first. If it passes, the amendment reads this way.</p>
      <div className={s.btnRow}>
        <Why why={why}><button type="submit" className="button secondary sm" disabled={!!why}>Move It</button></Why>
        <button type="button" className="button secondary sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function AmendmentQueue({ c, act }: { c: Chamber; act: Act }) {
  const waiting = ch.waitingAmendments(c);
  const grip = useDragSort((from, to) => { const id = waiting[from]?.id; if (id) act((x) => steps(x, from, to, (y, d) => ch.moveAmendment(y, id, d))); });
  const live = c.amendments.find((a) => a.id === c.amend?.id);
  const subLive = c.amendments.find((a) => a.id === c.amend?.sub?.id);
  const name = (id: string) => ch.nameOf(c, id);
  const canEntertain = c.step === "floor" && !c.speech && !c.amend;
  const entertainWhy = canEntertain ? null : c.amend ? "Finish the amendment being considered" : c.speech ? "Wait until the speech is over" : "Only during debate on the resolution";
  return (
    <section className={`panel ${s.list}`} aria-labelledby="ch-am">
      <div className={s.head}>
        <h2 id="ch-am" className={s.h2}>Amendments</h2>
        <span className={s.wCount}>{waiting.length}</span>
      </div>
      {waiting.length > 1 && (
        <div className={s.sortRow} role="group" aria-label="Sort the waiting amendments">
          <button type="button" className="button secondary sm" onClick={() => act((x) => ch.sortAmendments(x, "signatories"))}>Most Signatories First</button>
          <button type="button" className="button secondary sm" onClick={() => act((x) => ch.sortAmendments(x, "oldest"))}>Oldest First</button>
        </div>
      )}
      {!live && waiting.length === 0 && (
        <div className={`${board.empty} ${s.emptyCard}`}>
          <Placard />
          <p className={board.emptyTitle}>No <em>Amendments</em> Right Now</p>
        </div>
      )}
      {(live || waiting.length > 0) && (
        <ol className={s.queue}>
          {live && (
            <li data-next="true" className={`${s.card} ${s.amend}`}>
              <span className={s.cardTop}>
                <span className={s.cardTitle}><Flag name={name(live.by)} />{name(live.by)}{live.how && ` \u00B7 ${HOW[live.how]}`}{live.clause && ` \u00B7 ${live.clause}`}</span>
                <span className={s.liveTag}>Being Considered</span>
              </span>
              <span className={s.amText}>{live.text}</span>
              {live.was && <span className={s.hint}>Amended from: {live.was}</span>}
              {subLive && <span className={s.hint}>Amendment to it from {name(subLive.by)}: {subLive.text}</span>}
              <Signers c={c} a={live} />
            </li>
          )}
          {waiting.map((a, i) => (
            <li key={a.id} className={`${s.card} ${s.amend}`} data-next={!live && i === 0} data-sort-item="">
              <span className={s.cardTop}>
                <span className={s.cardTitle}><Flag name={name(a.by)} />{name(a.by)}{a.how && ` \u00B7 ${HOW[a.how]}`}{a.clause && ` \u00B7 ${a.clause}`}</span>
                <CardSide next={!live && i === 0} grip={grip(i, waiting.length, `the amendment from ${name(a.by)}`)} />
              </span>
              <span className={s.amText}>{a.text}</span>
              <span className={s.kActions}>
                <Why why={entertainWhy}><button type="button" className="button secondary sm" disabled={!canEntertain} onClick={() => act((x) => ch.entertain(x, a.id))}>Entertain</button></Why>
                <button type="button" className="button secondary sm" onClick={() => act((x) => ch.invalidAmendment(x, a.id))}>Rule Invalid</button>
                <button type="button" className={`button secondary sm ${s.kDanger}`} onClick={() => act((x) => ch.withdrawAmendment(x, a.id))}>Withdraw</button>
              </span>
              <Signers c={c} a={a} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The amendments already settled on this resolution (passed, failed, ruled invalid or withdrawn), in a card of their own
 *  below the floor so the queue above holds only what is still to come. */
export function DecidedAmendments({ c }: { c: Chamber }) {
  const done = c.amendments.filter((a) => a.status !== "waiting" && a.status !== "entertained");
  if (!done.length) return null;
  const name = (id: string) => ch.nameOf(c, id);
  return (
    <section className={`panel ${s.list}`} aria-labelledby="ch-am-done">
      <div className={s.head}>
        <h2 id="ch-am-done" className={s.h2}>{done.every((a) => a.status === "passed") ? "Passed Amendments" : "Passed and Failed Amendments"}</h2>
        <span className={s.wCount}>{done.length}</span>
      </div>
      {/* Each one opens to show all of it: what it changed and how it now reads, who signed it, and the vote that decided it. */}
      <ul className={s.doneList}>
        {done.map((a) => {
          const parent = a.to ? c.amendments.find((x) => x.id === a.to) : undefined;
          const signed = [a.seconder, ...a.backers].filter((x, i, all): x is string => !!x && x !== a.by && all.indexOf(x) === i && ch.has(c, x));
          return (
            <li key={a.id}>
              <details className={s.doneItem}>
                <summary>
                  <span className={s.doneTitle}><Flag name={name(a.by)} />{name(a.by)}{a.clause && ` · ${a.clause}`}</span>
                  <span className={s.chip} data-tone={a.status === "passed" ? "ok" : a.status === "failed" || a.status === "invalid" ? "bad" : undefined}>{STATUS[a.status]}</span>
                  <svg className={s.doneChevron} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
                </summary>
                <div className={s.doneBody}>
                  <p className={s.doneKicker}>{[a.how ? HOW[a.how] : "Amend", a.clause, parent ? `To the amendment from ${name(parent.by)}` : null].filter(Boolean).join(" · ")}</p>
                  {a.text && <p className={s.doneText}>{a.text}</p>}
                  <dl className={s.doneFacts}>
                    {a.was && <div><dt>First Read</dt><dd>{a.was}</dd></div>}
                    {signed.length > 0 && <div><dt>{a.seconder && !a.backers.length ? "Seconded By" : "Signed By"}</dt><dd className={s.doneSigners}>{signed.map((x) => <span key={x}><Flag name={name(x)} />{name(x)}</span>)}</dd></div>}
                    {a.vote && <div><dt>Vote</dt><dd>{a.vote.yes} for, {a.vote.no} against, {a.vote.abstain} abstaining{a.vote.overruled ? " (overruled by the President)" : ""}</dd></div>}
                  </dl>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
