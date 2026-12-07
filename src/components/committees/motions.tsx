"use client";

import { useEffect, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import s from "../Chambers.module.css";
import Select from "../Select";
import { Gavel } from "../Drawings";
import board from "../board.module.css";
import { Why } from "../RoomChair";
import { uid, type Act, Duration, CardSide, steps } from "./shared";
import { useDragSort } from "../DragSort";

/* Trinity Grammar MUN: motions. Raised in any order, put in the order the chair chooses, then voted on by placard. */
export function Motions({ c, act }: { c: Chamber; act: Act }) {
  const [chosen, setKind] = useState<ch.MotionKind>("mod");
  const kinds = ch.motionKinds(c);
  const kind = kinds.includes(chosen) ? chosen : kinds[0];
  const [by, setBy] = useState("");
  const [topic, setTopic] = useState("");
  const [total, setTotal] = useState<number | null>(600);
  const [per, setPer] = useState<number | null>(60);
  const [ref, setRef] = useState("");
  const waiting = ch.waitingMotions(c);
  const grip = useDragSort((from, to) => { const id = waiting[from]?.id; if (id) act((x) => steps(x, from, to, (y, d) => ch.moveMotion(y, id, d))); });
  const past = c.tr!.motions.filter((m) => m.status === "passed" || m.status === "failed").slice(-6).reverse();
  const input: ch.MotionInput = { kind, by: by || null, topic, total: total ?? 0, per: per ?? 0, ref: ref || null };
  const err = ch.motionError(c, input);
  const pickKind = (k: ch.MotionKind) => { setKind(k); setRef(""); setTotal(k === "mod" ? 600 : k === "unmod" ? 300 : 120); setPer(60); };
  const amendments = ch.waitingAmendments(c);
  const busy = !!c.poll || !!c.speech || !!c.reply;
  // "Start a moderated caucus" on the floor lands here, on that motion, with the topic ready to be typed.
  useEffect(() => {
    const open = () => { setKind("mod"); setTimeout(() => { const el = document.getElementById("mo-topic"); el?.scrollIntoView({ block: "center", behavior: "smooth" }); el?.focus({ preventScroll: true }); }, 50); };
    window.addEventListener("chambers:motion", open);
    return () => window.removeEventListener("chambers:motion", open);
  }, []);
  return (
    <div className={s.pair}>
    <section className={`panel ${s.list}`} aria-labelledby="ch-mo-add">
      <div className={s.head}>
        <h2 id="ch-mo-add" className={s.h2}>Add a Motion</h2>
      </div>
      <form className={s.panelBody} onSubmit={(e) => { e.preventDefault(); if (err) return; act((x) => ch.addMotion(x, uid(), input)); setTopic(""); }}>
        <div className={s.two}>
          <div className="field">
            <label htmlFor="mo-kind" className="sr-only">Motion</label>
            <Select id="mo-kind" className="control" value={kind} onChange={(e) => pickKind(e.target.value as ch.MotionKind)}>
              {kinds.map((k) => <option key={k} value={k}>{ch.MOTION_LABEL[k]}</option>)}
            </Select>
          </div>
          <div className="field">
            <label htmlFor="mo-by" className="sr-only">From Which State</label>
            <Select flags id="mo-by" className="control" value={by} onChange={(e) => setBy(e.target.value)}>
              <option value="">From which state?</option>
              {c.delegates.filter((d) => !ch.observing(c, d.id)).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </div>
        </div>
        {kind === "mod" && (
          <div className="field">
            <label htmlFor="mo-topic" className="sr-only">Topic</label>
            <input id="mo-topic" className="control" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} placeholder="Topic of the caucus" />
          </div>
        )}
        {(kind === "mod" || kind === "unmod" || kind === "extend") && (
          <div className={s.two} key={kind}>
            <Duration id="mo-total" label={kind === "extend" ? "Extend by" : "Duration"} value={total} min={kind === "unmod" ? 30 : 10} max={ch.TR.maxCaucus} onChange={(v) => setTotal(v)} />
            {kind === "mod" && <Duration id="mo-per" label="Time per Speaker" value={per} min={5} max={ch.TR.maxCaucus} onChange={(v) => setPer(v)} />}
          </div>
        )}
        {kind === "amend" && (
          <div className="field">
            <label htmlFor="mo-ref" className="sr-only">Amendment</label>
            <Select flags id="mo-ref" className="control" value={ref} onChange={(e) => setRef(e.target.value)}>
              <option value="">{amendments.length ? "Which amendment?" : "No amendment is waiting"}</option>
              {amendments.map((a) => <option key={a.id} value={a.id}>{ch.nameOf(c, a.by)}{a.clause && ` · ${a.clause}`}</option>)}
            </Select>
          </div>
        )}
        {err && !(kind === "mod" && !topic.trim()) && <p className={s.hint} role="status">{err}</p>}
        <Why why={err}><button type="submit" className="button secondary block" disabled={!!err}>Add the Motion</button></Why>
      </form>
    </section>
    <section className={`panel ${s.list}`} aria-labelledby="ch-mo">
      <div className={s.head}>
        <h2 id="ch-mo" className={s.h2}>Motions</h2>
        <span className={s.wCount}>{waiting.length}</span>
      </div>
      {waiting.length > 1 && (
        <div className={s.sortRow} role="group" aria-label="Order the motions">
          {c.style && <button type="button" className="button secondary sm" onClick={() => act(ch.precedenceMotions)}>By Precedence</button>}
          <button type="button" className="button secondary sm" onClick={() => act(ch.sortMotions)}>Oldest First</button>
        </div>
      )}
      {waiting.length === 0 && (
        <div className={`${board.empty} ${s.emptyCard}`}>
          <Gavel />
          <p className={board.emptyTitle}>No <em>Motions</em> Right Now</p>
        </div>
      )}
      {waiting.length > 0 && (
        <ol className={s.queue}>
          {waiting.map((m, i) => (
            <li key={m.id} className={`${s.card} ${s.motion}`} data-next={i === 0} data-sort-item="">
              <span className={s.cardTop}>
                <span className={s.cardTitle}>{ch.MOTION_LABEL[m.kind]}</span>
                <CardSide next={i === 0} grip={grip(i, waiting.length, ch.MOTION_LABEL[m.kind])} />
              </span>
              <span className={s.cardMeta}>
                <span className={s.cardLine}>{m.by && <><strong>{ch.nameOf(c, m.by)}</strong> proposes{ch.motionDetail(c, m) ? " " : ""}</>}{ch.motionDetail(c, m)}</span>
                {ch.motionNeedsText(c, m.kind) && <span className={s.cardLine}>{ch.motionNeedsText(c, m.kind)}</span>}
              </span>
              <span className={s.kActions}>
                <Why why={c.poll ? "Finish the vote that's open first" : c.speech ? "Wait until the speech is over" : c.reply ? "Wait until the right of reply is over" : ch.motionError(c, m)}><button type="button" className="button secondary sm" disabled={busy || !!ch.motionError(c, m)} onClick={() => act((x) => ch.voteMotion(x, m.id))}>Put to the Vote</button></Why>
                <Why why={c.poll?.motion === m.id && "Being voted on now"}><button type="button" className={`button secondary sm ${s.kDanger}`} disabled={c.poll?.motion === m.id} onClick={() => act((x) => ch.withdrawMotion(x, m.id))}>Withdraw</button></Why>
              </span>
            </li>
          ))}
        </ol>
      )}
      {past.length > 0 && (
        <ul className={s.states}>
          {past.map((m) => <li key={m.id}><span>{ch.MOTION_LABEL[m.kind]}{m.by && ` · ${ch.nameOf(c, m.by)}`}</span><span className={s.chip} data-tone={m.status === "passed" ? "ok" : "bad"}>{m.status === "passed" ? "Passed" : "Failed"}</span></li>)}
        </ul>
      )}
    </section>
    </div>
  );
}

/* Trinity Grammar MUN: the committee's resolutions. */
const DOC_RESULT = { passed: "Passed", failed: "Failed" } as const;
export function Documents({ c, act }: { c: Chamber; act: Act }) {
  const t = c.tr!;
  const [title, setTitle] = useState("");
  return (
    <section className={`panel ${s.list}`} aria-labelledby="ch-docs">
      <div className={s.head}>
        <h2 id="ch-docs" className={s.h2}>Resolutions</h2>
        <span className={s.wCount}>{t.docs.length}</span>
      </div>
      {t.docs.length > 0 ? (
        <ul className={s.queue}>
          {t.docs.map((d) => (
            <li key={d.id} className={`${s.card} ${s.doc}`} data-next={t.current === d.id}>
              <span className={s.cardTop}>
                <span className={s.cardTitle}>{d.title}{!c.style && <span className={s.docSeen}> {"\u00B7"} {d.seen ? "Seen" : "Unseen"}</span>}</span>
                {d.result
                  ? <span className={`${s.chip} ${s.docState}`} data-tone={d.result === "passed" ? "ok" : "bad"}>{DOC_RESULT[d.result]}</span>
                  : t.current === d.id && <span className={`${s.chip} ${s.docState}`} data-tone="accent">Being Debated</span>}
              </span>
              {d.link && <a className={s.docLink} href={d.link} target="_blank" rel="noopener noreferrer">Open the document</a>}
              {c.style && !d.result && t.current !== d.id && (
                <span className={s.kActions}>
                  <button type="button" className="button secondary sm" onClick={() => act((x) => ch.removeDraft(x, d.id))}>Remove</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : <p className={s.empty}>{c.style ? "No resolutions yet. Add each draft here as it is handed in." : "No resolutions yet. Add them in Settings."}</p>}
      {c.style && (
        <form className={s.addRow2} onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; act((x) => ch.addDraft(x, uid(), title)); setTitle(""); }}>
          <label htmlFor="ch-doc-new" className="sr-only">Title of the Draft Resolution</label>
          <input id="ch-doc-new" className="control" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Title of the draft resolution" />
          <Why why={!title.trim() && "Type a title first"}><button type="submit" className="button secondary" disabled={!title.trim()}>Add</button></Why>
        </form>
      )}
    </section>
  );
}
