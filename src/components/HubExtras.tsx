"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Conference } from "@/lib/conferences";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { conferencesById, guideFor, nextDate } from "./allocation";
import { APP_KIND, allocationText, type AppRow } from "./ConferenceHub";
import { Placard } from "./Drawings";
import PageBand from "./PageBand";
import QrCode from "./QrCode";
import { ICONS } from "./IconButton";
import { Why } from "./RoomChair";
import Select from "./Select";
import board from "./board.module.css";
import ci from "./CheckIn.module.css";
import au from "@/app/auth.module.css";
import h from "./Hub.module.css";

type Say = (t: string) => void;
const send = () => { supabase?.functions.invoke("mailer").catch(() => {}); };
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "");

type Claim = { id: string; conference: string; slug: string; name: string; email: string; role: string; proof: string; status: string; created_at: string };

/* Admin, Review tab: people asking to take over a listing Collex added. */
export function AdminClaims({ say }: { say: Say }) {
  const [rows, setRows] = useState<Claim[]>([]);
  const [busy, setBusy] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const load = () => { supabase?.rpc("admin_claims").then(({ data }) => {
    const pending = ((data as Claim[] | null) ?? []).filter((x) => x.status === "pending");
    setRows(pending);
    setSel((s) => s.filter((id) => pending.some((x) => x.id === id)));
  }); };
  useEffect(load, []);
  const decide = async (k: Claim, approve: boolean) => {
    if (!supabase) return;
    setBusy(k.id);
    const { error } = await supabase.rpc("decide_claim", { claim: k.id, approve });
    setBusy("");
    if (error) return say(error.message);
    say(approve ? `${k.conference} now belongs to ${k.name || k.email}` : "Claim declined");
    send(); load();
  };
  // Approve every ticked claim, one after another; the first that fails stops the run and says why.
  const approveAll = async () => {
    if (!supabase || !sel.length) return;
    setBusy("all");
    let done = 0;
    for (const id of sel) {
      const { error } = await supabase.rpc("decide_claim", { claim: id, approve: true });
      if (error) { say(`${done} approved. ${error.message}`); break; }
      done++;
    }
    setBusy("");
    if (done === sel.length) say(`${done} ${done === 1 ? "claim" : "claims"} approved`);
    if (done) send();
    setSel([]); load();
  };
  if (rows.length === 0) return null;
  const all = sel.length === rows.length;
  const tick = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <section className={`panel ${h.card}`} aria-labelledby="claims-h" style={{ marginBottom: 16 }}>
      <div className={h.head}>
        <h2 id="claims-h" className={h.h2}>Claims<span className={h.count}>{rows.length}</span></h2>
        {rows.length > 1 && (
          <span className={h.claimBulk}>
            <label className={h.claimAll}><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : rows.map((x) => x.id))} />Select All</label>
            <Why why={busy ? "Working…" : !sel.length && "Tick the claims to approve first"}>
              <button type="button" className="button sm" disabled={!!busy || !sel.length} onClick={() => void approveAll()}>Approve Selected{sel.length ? ` (${sel.length})` : ""}</button>
            </Why>
          </span>
        )}
      </div>
      <ul className={h.rows}>
        {rows.map((k) => (
          <li key={k.id} className={`${h.app} ${h.claim}`}>
            {rows.length > 1 && <input type="checkbox" className={h.claimTick} checked={sel.includes(k.id)} onChange={() => tick(k.id)} aria-label={`Select the claim on ${k.conference}`} />}
            <span className={h.main}>
              <strong><Link className="link" href={`/conferences/${k.slug}`}>{k.conference}</Link></strong>
              <small>{k.name || "No name"} · <a className="link" href={`mailto:${k.email}`}>{k.email}</a> · {k.role}</small>
              <span className={h.quote}>&ldquo;{k.proof}&rdquo;</span>
            </span>
            <span className={h.claimBtns}>
              <button type="button" className="button" disabled={!!busy} onClick={() => void decide(k, true)}>{ICONS.publish}Approve</button>
              <button type="button" className="button secondary" disabled={!!busy} onClick={() => void decide(k, false)}>{ICONS.close}Decline</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The database also has "withdrawn", which the shared status list may not know yet: it reads as Withdrawn, never a crash.
type Status = AppRow["status"] | "withdrawn";
type Mine = Omit<AppRow, "status"> & { status: Status; conferences: { name: string; slug: string } | null; checkin_token: string; checked_in_at: string | null };
const MINE_COLUMNS = "id, conference_id, kind, role_title, status, committee, country, created_at, checkin_token, checked_in_at, conferences(name, slug)";

/* Account: where each accepted application puts you, and what to do next. A withdrawn place says so and nothing more.
   confirmed_at is read on its own, so the list still loads if that column or confirm_place isn't there yet. */
export function MyAllocation({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Mine[] | null>(null);
  const [confs, setConfs] = useState<Map<string, Conference>>(new Map());
  const [confirmed, setConfirmed] = useState<Map<string, string | null> | null>(null); // null: can't confirm right now
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase) return;
    supabase.from("applications").select(MINE_COLUMNS).eq("user_id", userId).in("status", ["accepted", "withdrawn"]).order("created_at", { ascending: false })
      .then(({ data }) => {
        const list = ((data as unknown as Mine[] | null) ?? []).filter((a) => a.status === "accepted" || (a.status === "withdrawn" && a.committee));
        setRows(list);
        void conferencesById([...new Set(list.map((a) => a.conference_id))]).then(setConfs);
      });
    supabase.from("applications").select("id, confirmed_at").eq("user_id", userId)
      .then(({ data, error }) => setConfirmed(error ? null : new Map(((data as { id: string; confirmed_at: string | null }[] | null) ?? []).map((r) => [r.id, r.confirmed_at]))));
  }, [userId]);

  const confirm = async (id: string) => {
    if (!supabase) return;
    setBusy(id); setErr("");
    const { error } = await supabase.rpc("confirm_place", { app: id });
    setBusy("");
    if (error) return setErr("That didn’t go through. Try again, or tell the organisers by email.");
    setConfirmed((m) => new Map(m ?? []).set(id, new Date().toISOString()));
  };

  if (!rows || rows.length === 0) return null;
  return (
    <section id="account-allocation" className={`panel ${au.card}`} aria-labelledby="alloc-h">
      <h2 id="alloc-h" className={au.cardTitle}>My allocation</h2>
      <ul className={h.rows}>
        {rows.map((a) => {
          const c = confs.get(a.conference_id);
          const name = a.conferences?.name ?? c?.name ?? "A conference";
          const slug = a.conferences?.slug ?? c?.slug;
          if (a.status === "withdrawn") {
            return (
              <li key={a.id}>
                <span className={h.main}><strong>{slug ? <Link className="link" href={`/conferences/${slug}`}>{name}</Link> : name}</strong></span>
                <span className={h.btns}><span className={h.chip}>Withdrawn</span></span>
              </li>
            );
          }
          const guide = guideFor(c, a.committee);
          const next = nextDate(c);
          const done = confirmed?.get(a.id);
          const open = code === a.id;
          const facts = [a.kind === "delegate" ? a.country : APP_KIND(a), a.committee && (a.kind === "chair" ? `Chairing ${a.committee}` : a.committee)].filter(Boolean).join(" · ");
          return (
            <li key={a.id} className={h.app}>
              <span className={h.main}>
                <strong>{slug ? <Link className="link" href={`/conferences/${slug}`}>{name}</Link> : name}</strong>
                <small>{facts || "Allocation to come"}</small>
                {next && <small>Next: {next}</small>}
                {a.committee && <small>{guide ? <a className="link" href={guide} target="_blank" rel="noreferrer">Background guide (opens in a new tab)</a> : "Background guide not released yet"}</small>}
              </span>
              <span className={h.btns}>
                {a.checked_in_at && <span className={h.chip} data-tone="ok">Checked in</span>}
                {done && <span className={h.chip} data-tone="ok">Place Confirmed</span>}
              </span>
              <div className={h.btnRow} style={{ flexBasis: "100%" }}>
                {confirmed === null
                  ? <span className="tip" data-tip="Confirming isn’t available right now" data-tip-align="start" style={{ display: "flex" }}><button type="button" className="button block" disabled>Confirm My Place</button></span>
                  : done
                    ? <span className="tip" data-tip="The organisers know you’re coming" data-tip-align="start" style={{ display: "flex" }}><button type="button" className="button block" disabled>Place Confirmed</button></span>
                    : <span className="tip" data-tip="Tells the organisers you’re coming" data-tip-align="start" style={{ display: "flex" }}><button type="button" className="button block" disabled={busy === a.id} onClick={() => void confirm(a.id)}>{busy === a.id ? "Confirming…" : "Confirm My Place"}</button></span>}
                {a.kind === "delegate" && <Link href={`/prepare?app=${a.id}`} className="button secondary">Prepare</Link>}
                <button type="button" className="button secondary" aria-expanded={open} aria-controls={`alloc-code-${a.id}`} onClick={() => setCode(open ? null : a.id)}>Check-in Code</button>
              </div>
              {open && (
                <div id={`alloc-code-${a.id}`} className={ci.code}>
                  <QrCode value={`${location.origin}/checkin?t=${a.checkin_token}`} size={200} label={`Check-in code for ${name}`} />
                  <strong>{name}</strong>
                  <small className="muted">Show this at the door.</small>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {err && <p className={h.err} role="alert">{err}</p>}
    </section>
  );
}

type Rec = {
  name: string; school: string; public: boolean;
  conferences: { name: string; slug: string; start: string | null; kind: string; role: string; committee: string; country: string }[];
};

/* A delegate's record: the conferences that accepted them. Only there when its owner made it public. */
export function DelegateRecord({ id }: { id: string }) {
  const { ready, session } = useAuth();
  const [rec, setRec] = useState<Rec | null | "none">(null);
  useEffect(() => {
    if (!supabase || !ready) return;
    supabase.rpc("delegate_record", { uid: id }).then(({ data }) => setRec((data as Rec | null) ?? "none"));
  }, [id, ready, session]);
  if (rec === null) return <main id="top" className="container" />;
  if (rec === "none") {
    return (
      <main id="top" className="container">
        <PageBand title="No record" accent="here" />
        <div className={board.empty}><Placard /><p className={board.emptyTitle}>This record is <em>private</em> or doesn&rsquo;t exist.</p><Link href="/conferences" className="button secondary">See the Conferences</Link></div>
      </main>
    );
  }
  return (
    <main id="top" className="container" style={{ paddingBottom: 72 }}>
      <PageBand title={rec.name || "A delegate"}
        figures={[{ label: "Conferences", value: String(rec.conferences.length) }]} />
      {!rec.public && <p className={h.note} style={{ margin: "16px 0" }}>Only you can see this. Make it public from your account to share it.</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 20 }}>
        <section className={`panel ${h.card}`} aria-labelledby="rec-c">
          <div className={h.head}><h2 id="rec-c" className={h.h2}>Conferences</h2></div>
          {rec.conferences.length === 0 ? <div className={board.empty}><Placard /><p className={board.emptyTitle}>No <em>conferences</em> yet</p></div> : (
            <ul className={h.rows}>
              {rec.conferences.map((c, i) => (
                <li key={i}>
                  <span className={h.main}>
                    <strong><Link className="link" href={`/conferences/${c.slug}`}>{c.name}</Link></strong>
                    <small>{[day(c.start), c.kind === "chair" ? (c.committee ? `Chair of ${c.committee}` : "Chair") : c.kind === "role" ? c.role : c.country && c.committee ? `${c.country} in ${c.committee}` : c.committee || "Delegate"].filter(Boolean).join(" · ")}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

type Conf = { id: string; name: string; slug: string; committees: string[] };
type Link_ = { conference_id: string | null; committee: string; name: string | null; slug: string | null };

/* Committees, Share: link the committee to the conference it belongs to, so the secretariat sees it live. */
export function ConferenceLink({ cid, name, manage, say }: { cid: string; name: string; manage: boolean; say: Say }) {
  const [confs, setConfs] = useState<Conf[]>([]);
  const [link, setLink] = useState<Link_ | null>(null);
  const [conf, setConf] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => {
    if (!supabase) return;
    supabase.rpc("chamber_link", { cid }).then(({ data }) => { const l = data as Link_ | null; setLink(l); setConf(l?.conference_id ?? ""); });
    supabase.rpc("my_conferences").then(({ data }) => setConfs((data as Conf[] | null) ?? []));
  };
  useEffect(load, [cid]);
  // The committee shows on the conference's Manage page under its own name, as the chairs named it.
  const save = async (to: string | null) => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.rpc("link_chamber", { cid, conf: to, committee_name: name });
    setBusy(false);
    if (error) return say(error.message);
    say(to ? "Linked to the conference" : "Link removed");
    load();
  };
  const linked = Boolean(link?.conference_id);
  const same = conf === (link?.conference_id ?? "") && (!linked || link?.committee === name);
  return (
    <section className={`panel ${h.card}`} aria-labelledby="cl-h">
      <div className={h.head}><h2 id="cl-h" className={h.h2}>Conference</h2></div>
      {linked && <p className={h.note}>Linked to <Link className="link" href={`/conferences/${link!.slug}`}>{link!.name}</Link>. Its secretariat sees this committee live.</p>}
      {manage && (confs.length === 0 && !linked ? <p className={h.note}>You can link to a conference you help run. Ask its organisers to add you to the listing.</p> : (
        <>
          <div className="field">
            <label htmlFor="cl-conf" className="sr-only">Conference</label>
            <Select id="cl-conf" className="control" value={conf} onChange={(e) => setConf(e.target.value)}>
              <option value="">Not linked</option>
              {confs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              {linked && !confs.some((x) => x.id === link!.conference_id) && <option value={link!.conference_id!}>{link!.name}</option>}
            </Select>
          </div>
          {same
            ? <span className="tip" data-tip={linked ? "Already linked to this conference" : "Choose a conference first"} data-tip-align="start" style={{ display: "flex" }}><button type="button" className="button block" disabled>Save the Link</button></span>
            : <button type="button" className="button block" disabled={busy} onClick={() => void save(conf || null)}>{conf ? "Save the Link" : "Remove the Link"}</button>}
        </>
      ))}
    </section>
  );
}
