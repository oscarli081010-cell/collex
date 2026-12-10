"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import { hasActivity, repliesOf, reportCss, reportData, reportHtml } from "@/lib/chamberReport";
import { printHtml } from "@/lib/printables";
import { supabase } from "@/lib/supabase";
import IconButton, { ICONS } from "../IconButton";
import PanelTabs from "../PanelTabs";
import s from "../Chambers.module.css";
import Select from "../Select";
import Flag from "../Flag";
import { ArmedButton, Why } from "../RoomChair";
import { Bars } from "../Drawings";
import board from "../board.module.css";
import { type Act, Stats, NoteBox } from "./shared";

const PER_PAGE = 10;
// The activity can be narrowed to what is worth looking at when marking; the three opening speeches and the closing ones are already in the table.
const FILTERS: ch.StatKind[] = ["speaker", "amender", "poi", "reply", "right", "amendment"];

/* Analytics: what each state did and for how long, to help with marking. */
export function Analytics({ c, say, act, cloudId }: { c: Chamber; say: (t: string) => void; act: Act; cloudId?: string | null }) {
  const [tab, setTab] = useState<"states" | "activity" | "scores" | "warnings">("states");
  const [kind, setKind] = useState<"" | ch.StatKind>("");
  const [sat, setSat] = useState(0);
  const [aat, setAat] = useState(0);
  const t = c.tr;
  const name = (id: string) => ch.nameOf(c, id) || "A removed state";
  const roleOf = (id: string) => (["proposer", "seconder", "opposer"] as const).filter((k) => c.roles[k] === id);
  const rows = ch.summary(c).sort((a, b) => b.secs - a.secs || b.speeches - a.speeches || a.name.localeCompare(b.name));
  // Rights of reply are counted as the report counts them: a committee run before every procedure recorded them kept them in a list of its own.
  const replied = repliesOf(c).reduce((m, r) => m.set(r.by, (m.get(r.by) ?? 0) + 1), new Map<string, number>());
  const rights = ch.hasReply(c);
  const feed = [...c.stats].reverse().filter((x) => (!kind || x.kind === kind));
  const sPages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const aPages = Math.max(1, Math.ceil(feed.length / PER_PAGE));
  const sp = Math.min(sat, sPages - 1);
  const ap = Math.min(aat, aPages - 1);
  const when = (t: number) => new Date(t).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

  return (
    <section id="chv-panel-analytics" role="tabpanel" aria-labelledby="chv-tab-analytics" className={`panel ${s.log}`}>
      <div className={s.head}>
        <h2 className={s.h2}>Analytics</h2>
        <ExportPdf c={c} say={say} cloudId={cloudId} />
      </div>
      <PanelTabs idPrefix="cha" label="Analytics Views" tab={tab} setTab={setTab}
        tabs={[{ id: "states", label: "By State", icon: ICONS.chart }, { id: "activity", label: "Activity", icon: ICONS.clock }, { id: "scores", label: "Scores", icon: ICONS.verify }, { id: "warnings", label: "Warnings", icon: ICONS.warn, badge: c.warnings?.length || undefined }]} />
      {tab === "warnings" ? <WarningsLog c={c} act={act} /> : tab === "scores" ? <Scores c={c} act={act} cloudId={cloudId} say={say} /> : tab === "states" ? (
        <div id="cha-panel-states" role="tabpanel" aria-labelledby="cha-tab-states" className={s.panelBody}>
          <div className={s.tableWrap}>
            <table className={s.aTable}>
              <thead>
                <tr><th scope="col">State</th><th scope="col">Speeches</th><th scope="col">Speaking time</th><th scope="col">POI asked</th><th scope="col">POI answered</th>{rights && <th scope="col">Rights of reply</th>}<th scope="col">Amendments</th><th scope="col">Signed</th><th scope="col">Warnings</th></tr>
              </thead>
              <tbody>
                {rows.slice(sp * PER_PAGE, (sp + 1) * PER_PAGE).map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <span className={s.aName}><Flag name={r.name} />{r.name}</span>
                      {roleOf(r.id).map((k) => <span key={k} className={s.pbadge} data-role={k}>{ch.roleName(c, k)}</span>)}
                    </th>
                    <td>{r.speeches}</td>
                    <td className="num">{ch.clock(r.secs * 1000)}</td>
                    <td>{r.asked}</td>
                    <td>{r.answered}</td>
                    {rights && <td>{replied.get(r.id) ?? 0}</td>}
                    <td>{r.amendments}</td>
                    <td>{r.signed}</td>
                    <td>{ch.warningsOf(c, r.id).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sPages > 1 && <Pager at={sp} pages={sPages} go={setSat} label="By State Pages" />}
          {t && (
            <Stats label="Chair's Totals" items={[
              { label: "Motions Passed", value: t.motions.filter((m) => m.status === "passed").length, tone: "ok" },
              { label: "Motions Failed", value: t.motions.filter((m) => m.status === "failed").length, tone: "bad" },
            ]} />
          )}
        </div>
      ) : (
        <div id="cha-panel-activity" role="tabpanel" aria-labelledby="cha-tab-activity" className={s.panelBody}>
          <div className="field">
            <label htmlFor="an-kind" className="sr-only">Show</label>
            <Select id="an-kind" className="control" value={kind} onChange={(e) => { setKind(e.target.value as "" | ch.StatKind); setAat(0); }}>
              <option value="">Everything</option>
              {FILTERS.filter((k) => rights || k !== "right").map((k) => <option key={k} value={k}>{ch.statLabel(c, k)}</option>)}
            </Select>
          </div>
          {feed.length === 0 ? (
            <div className={`${board.empty} ${s.emptyCard}`}>
              <Bars />
              <p className={board.emptyTitle}>{kind ? <>None of <em>these</em> yet</> : <>No <em>activity</em> yet</>}</p>
            </div>
          ) : (
            <ol className={s.entries}>
              {feed.slice(ap * PER_PAGE, (ap + 1) * PER_PAGE).map((x, i) => (
                <li key={`${x.at}-${i}`} className={s.statRow}>
                  <span className={s.statMain}>
                    <strong><Flag name={name(x.who)} size={18} />{name(x.who)}</strong>
                    <small>{ch.statLabel(c, x.kind)}{x.with ? (x.kind === "signatory" ? ` on ${name(x.with)}'s` : ` to ${name(x.with)}`) : ""} · {when(x.at)}</small>
                  </span>
                  <span className={`${s.statTime} num`}>{x.kind === "amendment" || x.kind === "signatory" ? "" : ch.clock(x.secs * 1000)}</span>
                </li>
              ))}
            </ol>
          )}
          {aPages > 1 && <Pager at={ap} pages={aPages} go={setAat} label="Activity Pages" />}
        </div>
      )}
    </section>
  );
}

/* Warnings: give one with a reason, and every warning given, newest first, each with the count it brought that state to.
   Withdrawing one is a step like any other, so Back brings it back. */
function WarningsLog({ c, act }: { c: Chamber; act: Act }) {
  const [who, setWho] = useState("");
  const [why, setWhy] = useState("");
  const pick = c.delegates.some((d) => d.id === who) ? who : "";
  const name = (id: string) => ch.nameOf(c, id) || "A removed state";
  const when = (t: number) => new Date(t).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
  const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
  const all = c.warnings ?? [];
  const count = new Map<string, number>();
  const rows = all.map((w) => { const n = (count.get(w.who) ?? 0) + 1; count.set(w.who, n); return { ...w, n }; }).reverse();
  return (
    <div id="cha-panel-warnings" role="tabpanel" aria-labelledby="cha-tab-warnings" className={s.panelBody}>
      <form className={s.warnForm} onSubmit={(e) => { e.preventDefault(); if (pick) { act((x) => ch.warn(x, pick, why)); setWho(""); setWhy(""); } }}>
        <label htmlFor="an-warn-who" className="sr-only">State to warn</label>
        <Select flags id="an-warn-who" className="control" value={pick} onChange={(e) => setWho(e.target.value)}>
          <option value="">Choose a state…</option>
          {c.delegates.map((d) => <option key={d.id} value={d.id}>{d.name}{count.get(d.id) ? ` · ${count.get(d.id)} so far` : ""}</option>)}
        </Select>
        <label htmlFor="an-warn-why" className="sr-only">Reason</label>
        <input id="an-warn-why" className="control" value={why} maxLength={ch.WHY_MAX} placeholder="Reason, e.g., Speaking out of turn" onChange={(e) => setWhy(e.target.value)} />
        <Why why={!pick && "Choose a state first"}><button type="submit" className="button" disabled={!pick}>Give a Warning</button></Why>
      </form>
      {rows.length === 0 ? (
        <div className={`${board.empty} ${s.emptyCard}`}>
          <Bars />
          <p className={board.emptyTitle}>No <em>warnings</em> yet</p>
        </div>
      ) : (
        <ol className={s.entries}>
          {rows.map((w) => (
            <li key={w.id} className={s.statRow}>
              <span className={s.statMain}>
                <strong><Flag name={name(w.who)} size={18} />{name(w.who)}</strong>
                <small>{nth(w.n)} warning{w.why ? ` · ${w.why}` : ""} · {when(w.at)}</small>
              </span>
              <IconButton label={`Withdraw ${name(w.who)}\u2019s ${nth(w.n)} warning`} tip="Withdraw" icon={ICONS.close} onClick={() => act((x) => ch.unwarn(x, w.id))} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* Everything in Analytics, the marks, the private notes and the feedback included, as a report to print or save as a PDF (the browser's print
   window does both). Built in a frame of its own, so only the report is on the paper, the same in light or dark. */
function ExportPdf({ c, say, cloudId }: { c: Chamber; say: (t: string) => void; cloudId?: string | null }) {
  const [busy, setBusy] = useState(false);
  // The latest committee when the report is built: a note typed just before the click is saved as its box loses focus.
  const cur = useRef(c);
  useEffect(() => { cur.current = c; }, [c]);
  const why = busy ? "Preparing the report…" : !hasActivity(c) ? "Nothing has happened in this committee yet" : "";
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 0));
      // A committee linked to a conference names it; a committee only in this browser, or one not linked, doesn't.
      let conference: string | null = null;
      if (cloudId && supabase) {
        const link = await Promise.race([supabase.rpc("chamber_link", { cid: cloudId }).then(({ data }) => data as { name: string | null } | null, () => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
        conference = link?.name ?? null;
      }
      const r = reportData(cur.current, { conference });
      await printHtml(`${r.title} Analytics`, reportCss(r), reportHtml(r));
    } catch { say("The report couldn’t be made. Try again."); }
    setBusy(false);
  };
  const b = <button type="button" className="button secondary sm" disabled={!!why} onClick={() => void run()}>Export PDF</button>;
  return why ? <span className="tip" data-tip={why} tabIndex={0}>{b}</span> : b;
}

/* The chairs' own marks for each state, out of 10 for each of four things, their private notes on it, and the feedback
   they write for its delegate. Only chairs see these, until they release the marks: the delegate is then sent their own
   mark and feedback, never the private notes. */
function Scores({ c, act, cloudId, say }: { c: Chamber; act: Act; cloudId?: string | null; say: (t: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  // While a state is being marked the table keeps the order it had, so its row (and the marks under it) don't jump as the marks change.
  const [held, setHeld] = useState<string[] | null>(null);
  const stats = new Map(ch.summary(c).map((r) => [r.id, r]));
  const ranked = c.delegates.map((d) => ({ d, sc: ch.scoreOf(c, d.id), st: stats.get(d.id) }))
    .sort((a, b) => ch.scoreTotal(b.sc) - ch.scoreTotal(a.sc) || (b.st?.secs ?? 0) - (a.st?.secs ?? 0) || a.d.name.localeCompare(b.d.name));
  const place = (id: string) => { const i = held?.indexOf(id) ?? -1; return i < 0 ? Infinity : i; };
  const rows = held ? [...ranked].sort((a, b) => place(a.d.id) - place(b.d.id)) : ranked;
  const toggle = (id: string) => {
    const next = open === id ? null : id;
    setOpen(next);
    setHeld(next ? rows.map((x) => x.d.id) : null);
  };
  const cols = ch.SCORE_KEYS.length + 4;
  return (
    <div id="cha-panel-scores" role="tabpanel" aria-labelledby="cha-tab-scores" className={s.panelBody}>
      <div className={s.tableWrap}>
        <table className={s.aTable}>
          <thead>
            <tr><th scope="col">State</th>{ch.SCORE_KEYS.map((k) => <th key={k} scope="col">{ch.SCORE_LABEL[k]}</th>)}<th scope="col">Total</th><th scope="col">Speeches</th><th scope="col"><span className="sr-only">Mark</span></th></tr>
          </thead>
          <tbody>
            {rows.map(({ d, sc, st }) => (
              <Fragment key={d.id}>
              <tr data-open={open === d.id || undefined}>
                <th scope="row"><span className={s.aName}><Flag name={d.name} />{d.name}</span></th>
                {ch.SCORE_KEYS.map((k) => <td key={k}>{sc[k]}</td>)}
                <td><strong>{ch.scoreTotal(sc)}</strong> / 40</td>
                <td>{st?.speeches ?? 0}</td>
                <td><button type="button" className="button secondary sm" aria-expanded={open === d.id} onClick={() => toggle(d.id)}>{open === d.id ? "Done" : "Mark"}</button></td>
              </tr>
              {/* The marks open right under the state's own row, where the chair pressed Mark. */}
              {open === d.id && ch.has(c, open) && <tr className={s.scoreRow}><td colSpan={cols}><MarkBox c={c} act={act} open={open} /></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {cloudId && <ReleaseMarks cid={cloudId} act={act} say={say} />}
    </div>
  );
}

function MarkBox({ c, act, open }: { c: Chamber; act: Act; open: string }) {
        const sc = ch.scoreOf(c, open);
        return (
          <section className={`t-reveal ${s.procedure} ${s.scoreBox}`} aria-labelledby="sc-h">
            <h3 id="sc-h" className={s.h2}>Marks for {ch.nameOf(c, open)}</h3>
            <div className={s.scoreGrid}>
              {ch.SCORE_KEYS.map((k) => (
                <div className="field" key={k}>
                  <label htmlFor={`sc-${k}`}>{ch.SCORE_LABEL[k]} <span className="num">{sc[k]} / 10</span></label>
                  <input id={`sc-${k}`} type="range" min={0} max={10} step={1} value={sc[k]} onChange={(e) => act((x) => ch.setScore(x, open, { [k]: Number(e.target.value) }), false)} />
                </div>
              ))}
            </div>
            {/* Two boxes, and only the second ever reaches the delegate: Release Marks copies the four marks and the feedback. */}
            <NoteBox key={`m-${open}`} c={c} act={act} who={open} id="sc-memo" label="Private Notes" />
            <NoteBox key={`f-${open}`} c={c} act={act} who={open} id="sc-note" kind="feedback" rows={2} label="Feedback for the Delegate" />
          </section>
        );
}

/* For a committee linked to a conference: the chairs can release their marks, so each delegate sees their own mark
   (out of 10) and the feedback written for them, privately, on their account page. The chairs' private notes are never part of it. A copy is taken at that moment; it can be taken back. */
function ReleaseMarks({ cid, act, say }: { cid: string; act: Act; say: (t: string) => void }) {
  const [linked, setLinked] = useState(false);
  const [out, setOut] = useState<{ released_at: string | null; states: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("marks_released", { cid });
    if (!error && data) setOut(data as { released_at: string | null; states: number });
  };
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    supabase.rpc("chamber_link", { cid }).then(({ data }) => {
      if (!live) return;
      const ok = !!(data as { conference_id: string | null } | null)?.conference_id;
      setLinked(ok);
      if (ok) void load();
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid]);
  if (!linked) return null;
  const released = !!out?.released_at;
  const fail = (code?: string) => say(code === "PGRST202" ? "Releasing marks isn't available yet." : "Couldn't do that. Try again.");
  const release = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    await act((x) => x, false); // the latest marks reach the database first
    const { data, error } = await supabase.rpc("release_marks", { cid });
    setBusy(false);
    if (error) return fail(error.code);
    say(`Marks released to ${data as number} ${data === 1 ? "state" : "states"}.`);
    void load();
  };
  const withdraw = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("withdraw_marks", { cid });
    setBusy(false);
    if (error) return fail(error.code);
    say("Marks taken back.");
    void load();
  };
  return (
    <section className={`${s.procedure} ${s.scoreBox}`} aria-labelledby="rm-h">
      <h3 id="rm-h" className={s.h2}>Release Marks to Delegates</h3>
      <p className={s.hint}>Each delegate sees only their own mark out of 10 and your feedback for them, privately on their account page. Your private notes are never sent. They&rsquo;re matched by their accepted application or their seat. No one sees anyone else&rsquo;s.</p>
      {released && <p className={s.hint} role="status">Released {new Date(out!.released_at!).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })} to {out!.states} {out!.states === 1 ? "state" : "states"}. Changes since then stay with the chairs until you release again.</p>}
      <ArmedButton className="button block" disabled={busy} label={released ? "Release the Latest Marks" : "Release Marks to Delegates"} again="Press Again to Release" onConfirm={() => void release()} />
      {released && <ArmedButton className="button secondary block" disabled={busy} label="Take Marks Back" again="Press Again to Take Them Back" onConfirm={() => void withdraw()} />}
    </section>
  );
}

function Pager({ at, pages, go, label }: { at: number; pages: number; go: (n: number) => void; label: string }) {
  return (
    <nav className={s.pager} aria-label={label}>
      <Why why={at === 0 && "You're on the first page"}><button type="button" className="button secondary" onClick={() => go(at - 1)} disabled={at === 0}>Previous</button></Why>
      <span className="muted" aria-live="polite">Page {at + 1} of {pages}</span>
      <Why why={at === pages - 1 && "You're on the last page"}><button type="button" className="button secondary" onClick={() => go(at + 1)} disabled={at === pages - 1}>Next</button></Why>
    </nav>
  );
}
