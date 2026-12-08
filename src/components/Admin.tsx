"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RowsSkeleton } from "./Skeleton";
import Photo from "./Photo";
import SearchBox from "./SearchBox";
import { Placard } from "./Drawings";
import Verified from "./Verified";
import IconButton, { ConfirmIconButton, ICONS } from "./IconButton";
import { Fragment, useCallback, useEffect, useState } from "react";
import { coverPosition, coverUrl, formatDate, photoStyle, webUrl } from "@/lib/conferences";
import { supabase } from "@/lib/supabase";
import { refreshSite } from "@/lib/refresh";
import { useAuth } from "./AuthProvider";
import PageBand from "./PageBand";
import SignInGate from "./SignInGate";
import { useToast } from "./useToast";
import auth from "@/app/auth.module.css";
import s from "@/app/admin.module.css";
import act from "./Activity.module.css";
import h from "./Hub.module.css";
import Select from "./Select";
import { AdminClaims } from "./HubExtras";
import AdminChambers, { type AdminChamber } from "./AdminChambers";
import { AdminVisitors, AdminErrors, ClearErrors, type ClientError } from "./AdminPulse";
import AdminHealth from "./AdminHealth";
import AdminNotices from "./AdminNotices";

type Row = {
  id: string; slug: string; status: string; name: string; host: string; start_date: string | null; end_date: string | null;
  venue: string; level: string | null; contact: string; fee: string; overview: string; submitter_role: string;
  delegation_url: string | null; chair_url: string | null; interest_url?: string | null; committees: { name: string; topic: string }[]; cover_path?: string | null; thumb_path?: string | null; cover_zoom?: number | null; thumb_zoom?: number | null; thumb_x?: number | null; thumb_y?: number | null; cover_x?: number | null; cover_y?: number | null;
  review_note: string; created_at: string; verified: boolean; submitted_by?: string | null;
};
type User = { id: string; email: string; full_name: string; school: string; role: string; is_admin: boolean; created_at: string; avatar_url?: string | null };
type Report = {
  id: number; conference_id: string; reason: string; note: string; reply_to: string; status: string; created_at: string; resolved_at: string | null;
  conferences: { name: string; slug: string } | null;
};
type Log = { id: number; at: string; actor_email: string; action: string; target_type: string; target_label: string; detail: { note?: string } };

const LOG_PER_PAGE = 10;
const USERS_PER_PAGE = 20;
// The dot's colour for what happened, as on a listing's own audit log.
const LOG_TONE: Record<string, string> = { approved: "ok", rejected: "bad", unpublished: "warn", reopened: "warn", submitted: "accent", "removed organiser": "bad", "left organisers": "warn", deleted: "bad", "created an account": "ok", "started a chamber": "accent", "shared a chamber": "accent", "hid an announcement": "warn", "deleted an announcement": "bad" };
// What the log says for each action: a person listing a conference reads as "listed".
const LOG_WORDS: Record<string, string> = { submitted: "listed", "started a chamber": "started a committee", "shared a chamber": "shared a committee" };

const REASON: Record<string, string> = { details: "Wrong or out of date", link: "Broken link", inappropriate: "Shouldn\u2019t be here", changed: "Links changed after approval", other: "Something else" };
type Tab = "Review" | "Conferences" | "Reports" | "Committees" | "Announcements" | "Users" | "Visitors" | "Errors" | "Health" | "Audit Log";
// The sidebar, in three groups: what's listed, who's here, and how the site is doing.
const GROUPS: { name: string; tabs: Tab[] }[] = [
  { name: "Listings", tabs: ["Review", "Conferences", "Reports"] },
  { name: "People", tabs: ["Users", "Committees"] },
  { name: "Site", tabs: ["Announcements", "Visitors", "Errors", "Health", "Audit Log"] },
];
const STATUS: Record<string, string> = { pending: "In review", published: "Live", rejected: "Rejected", unpublished: "Taken down" };

const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dates = (r: Row) => (r.start_date ? (r.end_date && r.end_date !== r.start_date ? `${formatDate(r.start_date)} to ${formatDate(r.end_date)}` : formatDate(r.start_date)) : "Dates not set");

export default function Admin() {
  const { ready, session, profile } = useAuth();
  const [tab, setTab] = useState<Tab>("Review");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [users, setUsers] = useState<User[] | null>(null);
  const [log, setLog] = useState<Log[] | null>(null);
  const [logPage, setLogPage] = useState(0);
  const [userPage, setUserPage] = useState(0);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [chambers, setChambers] = useState<AdminChamber[] | null>(null);
  const [chambersError, setChambersError] = useState(false);
  const [errors, setErrors] = useState<ClientError[] | null>(null);
  const [errorsFailed, setErrorsFailed] = useState(false);
  // One search per tab, so switching tabs keeps what you typed in each.
  const [find, setFind] = useState<Record<Tab, string>>({ Review: "", Conferences: "", Reports: "", Committees: "", Announcements: "", Users: "", Visitors: "", Errors: "", Health: "", "Audit Log": "" });
  // A new search starts on the first page of the audit log.
  const auditFind = find["Audit Log"];
  useEffect(() => { setLogPage(0); }, [auditFind]);
  const [statusFilter, setStatusFilter] = useState("any");
  const [reportFilter, setReportFilter] = useState("open");
  // Bulk actions: what's ticked on the open tab (ids as text), the reject reason being typed, and the two-step delete.
  const [sel, setSel] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [armed, setArmed] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  // A conference delete waiting for a yes: what goes with it is counted first, and taking it down is offered instead.
  const [del, setDel] = useState<{ ids: string[]; name: string; apps: number | null; regs: number | null; counted: boolean; live: number } | null>(null);
  // A listing being given to someone: the email of the Collex account that will own it.
  const [give, setGive] = useState<{ id: string; name: string; email: string; busy: boolean } | null>(null);
  const { say, node } = useToast();
  const router = useRouter();
  // Public pages pick up the change now, and so does this tab's copy of them.
  const published = () => refreshSite().then(() => router.refresh());

  const load = useCallback(async () => {
    if (!supabase) return;
    const [c, u, l, rp, ch, er] = await Promise.all([
      supabase.rpc("admin_conferences").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id, email, full_name, school, role, is_admin, created_at, avatar_url").order("created_at", { ascending: false }),
      supabase.from("audit_log").select("*").order("at", { ascending: false }).limit(200),
      supabase.from("reports").select("id, conference_id, reason, note, reply_to, status, created_at, resolved_at, conferences(name, slug)").order("created_at", { ascending: false }).limit(200),
      supabase.rpc("admin_chambers"),
      supabase.rpc("admin_errors"),
    ]);
    setRows((c.data as Row[]) ?? []);
    setUsers((u.data as User[]) ?? []);
    setLog((l.data as Log[]) ?? []);
    setReports((rp.data as unknown as Report[] | null) ?? []);
    setChambersError(!!ch.error);
    setChambers((ch.data as AdminChamber[] | null) ?? []);
    setErrorsFailed(!!er.error);
    setErrors((er.data as ClientError[] | null) ?? []);
  }, []);

  useEffect(() => { if (profile?.is_admin) load(); }, [profile?.is_admin, load]);
  // The first click on a bulk Delete arms it; it disarms itself after three seconds.
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);

  const bulkOn = sel.length > 0 && (tab === "Review" || tab === "Conferences" || tab === "Reports");
  // Escape clears the selection, unless it's closing something else first (the reject reason box goes back).
  useEffect(() => {
    if (!bulkOn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (rejecting) { setRejecting(false); return; }
      setSel([]); setRejectNote(""); setArmed(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bulkOn, rejecting]);
  if (!ready) return <div style={{ marginTop: "clamp(48px, 6vw, 80px)" }}><RowsSkeleton rows={5} height={72} /></div>;
  if (!session || !profile?.is_admin) {
    return (
      <>
        <PageBand title="Admin" />
        {session
          ? <SignInGate title="Admins" accent="only"><Link href="/" className="button secondary lg">Back to Home</Link></SignInGate>
          : <SignInGate title="Log in to" accent="open Admin" />}
      </>
    );
  }

  const setStatus = async (r: Row, status: string, note = "", verified = r.verified) => {
    const { error } = await supabase!.from("conferences").update({ status, review_note: note, verified }).eq("id", r.id);
    if (error) return say("That didn't save. Try again.");
    say(status === "published" ? `${r.name} is live` : status === "rejected" ? "Rejected" : status === "unpublished" ? "Taken down" : "Updated");
    load();
    published();
  };
  const setVerified = async (r: Row) => {
    const { error } = await supabase!.from("conferences").update({ verified: !r.verified }).eq("id", r.id);
    if (error) return say("That didn't save. Try again.");
    say(r.verified ? "Badge removed" : `${r.name} is verified`);
    load();
    published();
  };
  // Counts what deleting would take with it, then asks. Nothing is deleted until the person confirms.
  const askDelete = async (ids: string[]) => {
    const picked = (rows ?? []).filter((r) => ids.includes(r.id));
    const name = picked.length === 1 ? picked[0].name : `${picked.length} conferences`;
    setDel({ ids, name, apps: null, regs: null, counted: false, live: picked.filter((r) => r.status === "published").length });
    const count = async (table: string) => {
      const { count, error } = await supabase!.from(table).select("id", { count: "exact", head: true }).in("conference_id", ids);
      return error ? null : count ?? 0;
    };
    const [apps, regs] = await Promise.all([count("applications"), count("registrations")]);
    setDel((d) => (d && d.ids === ids ? { ...d, apps, regs, counted: true } : d));
  };
  const confirmDelete = async (takeDown: boolean) => {
    if (!del) return;
    setBulkBusy(true);
    const { error } = takeDown
      ? await supabase!.from("conferences").update({ status: "unpublished" }).in("id", del.ids)
      : await supabase!.from("conferences").delete().in("id", del.ids);
    setBulkBusy(false);
    if (error) return say("That didn't save. Try again.");
    say(takeDown ? "Taken down" : "Deleted");
    setDel(null);
    clearSel();
    load();
    published();
  };
  const giveListing = async () => {
    if (!give) return;
    if (!give.email.trim()) return say("Add their email first.");
    setGive({ ...give, busy: true });
    const { data, error } = await supabase!.rpc("give_listing", { conf: give.id, owner_email: give.email.trim() });
    if (error) { setGive({ ...give, busy: false }); return say(error.message); }
    say(`${give.name} now belongs to ${data}`);
    setGive(null);
    load();
  };
  const removeUser = async (u: User) => {
    const { error } = await supabase!.rpc("delete_user", { target: u.id });
    if (error) return say(error.message);
    say(`${u.full_name || u.email}'s account is deleted`);
    load();
  };
  const toggleAdmin = async (u: User) => {
    const { error } = await supabase!.rpc("set_admin", { target: u.id, make_admin: !u.is_admin });
    if (error) return say(error.message);
    say(u.is_admin ? "Admin access removed" : `${u.full_name || u.email} is now an admin`);
    load();
  };

  const setReport = async (r: Report, status: "open" | "resolved") => {
    const { error } = await supabase!.from("reports").update({ status, resolved_at: status === "resolved" ? new Date().toISOString() : null }).eq("id", r.id);
    if (error) return say("That didn't save. Try again.");
    say(status === "resolved" ? "Marked as resolved" : "Reopened");
    load();
  };
  const removeReport = async (r: Report) => {
    const { error } = await supabase!.from("reports").delete().eq("id", r.id);
    if (error) return say("That didn't delete. Try again.");
    say("Deleted");
    load();
  };

  // Bulk actions: one change to everything ticked, then the lists and the public pages refresh.
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const clearSel = () => { setSel([]); setRejecting(false); setRejectNote(""); setArmed(false); };
  const bulk = async (done: string, run: () => PromiseLike<{ error: { message: string } | null }>, site = true) => {
    setBulkBusy(true);
    const { error } = await run();
    setBulkBusy(false);
    if (error) return say("That didn't save. Try again.");
    say(`${sel.length} ${done}`);
    clearSel();
    load();
    if (site) published();
  };
  const db = () => supabase!;
  const confStatus = (status: string, note = "") => db().from("conferences").update({ status, review_note: note }).in("id", sel);
  const reportIds = sel.map(Number);

  const pending = rows?.filter((r) => r.status === "pending") ?? [];
  const others = rows?.filter((r) => r.status !== "pending") ?? [];
  // Tab counts are always the totals; the search only narrows what the open tab shows.
  const openReports = (reports ?? []).filter((r) => r.status === "open");
  const counts: Record<Tab, number | null> = { Review: pending.length, Conferences: others.length, Reports: openReports.length, Committees: chambers?.length ?? null, Announcements: null, Users: users?.length ?? null, Visitors: null, Errors: errors?.length ?? null, Health: null, "Audit Log": null };
  const q = find[tab].trim().toLowerCase();
  const has = (...parts: (string | null | undefined)[]) => !q || parts.join(" ").toLowerCase().includes(q);
  const shownConfs = others.filter((r) => has(r.name, r.host, r.venue, STATUS[r.status]) && (statusFilter === "any" || r.status === statusFilter));
  const shownReports = (reports ?? []).filter((r) => (reportFilter === "all" || r.status === reportFilter) && has(r.conferences?.name, REASON[r.reason], r.note, r.reply_to));
  const shownUsers = (users ?? []).filter((u) => has(u.full_name, u.email, u.school));
  const shownLog = (log ?? []).filter((e) => has(e.actor_email, e.action, e.target_label));
  const logPages = Math.max(1, Math.ceil(shownLog.length / LOG_PER_PAGE));
  const logAt = Math.min(logPage, logPages - 1);
  const userPages = Math.max(1, Math.ceil(shownUsers.length / USERS_PER_PAGE));
  const userAt = Math.min(userPage, userPages - 1);
  const goUsers = (n: number) => { setUserPage(n); document.getElementById("users-list")?.scrollIntoView({ block: "start", behavior: "smooth" }); };
  const goLog = (n: number) => { setLogPage(n); document.getElementById("audit-list")?.scrollIntoView({ block: "start", behavior: "smooth" }); };
  const searching = Boolean(q) || (tab === "Conferences" && statusFilter !== "any") || (tab === "Reports" && reportFilter !== "open");
  const clearSearch = () => { setFind((f) => ({ ...f, [tab]: "" })); if (tab === "Users") setUserPage(0); if (tab === "Conferences") setStatusFilter("any"); if (tab === "Reports") setReportFilter("open"); };
  const noMatches = <Empty title={<>No <em>matches</em></>}><button className="button secondary" onClick={clearSearch}>Clear Search</button></Empty>;
  const searchFor: Partial<Record<Tab, string>> = { Conferences: "Search by name, host, venue or status", Reports: "Search by listing, reason or message", Committees: "Search by name, owner or where it is", Users: "Search by name, email or school", Errors: "Search by message or page", "Audit Log": "Search by who, action or what" };

  return (
    <div className={s.wrap}>
      <PageBand title="Admin" figures={[
        { label: "To Review", value: rows === null ? "…" : String(pending.length) },
        { label: "Open Reports", value: reports === null ? "…" : String(openReports.length) },
        { label: "Users", value: users === null ? "…" : String(users.length) },
      ]} />
      <div className={s.layout}>
      <nav className={s.side} aria-label="Admin sections">
        {GROUPS.map((g) => (
          <div key={g.name} className={s.group}>
            <p className={s.groupName}>{g.name}</p>
            <ul className={s.groupList}>
              {g.tabs.map((t) => (
                <li key={t}>
                  <button type="button" className={s.sideLink} aria-current={tab === t ? "true" : undefined} onClick={() => { clearSel(); setTab(t); }}>
                    <span>{t}</span>{counts[t] ? <span className={s.count}>{counts[t]}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={s.pane}>
      {rows === null ? <RowsSkeleton rows={4} height={72} /> : (
        <div key={tab} className="t-reveal">
          {searchFor[tab] && (tab !== "Conferences" || others.length > 0) && (tab !== "Reports" || (reports ?? []).length > 0) && (tab !== "Audit Log" || log!.length > 0) && (tab !== "Committees" || (chambers ?? []).length > 0) && (tab !== "Errors" || ((errors ?? []).length > 0 && !errorsFailed)) && (
            <div className={s.searchBar} role="search">
              <SearchBox label={`Search ${tab.toLowerCase()}`} placeholder={searchFor[tab]!} value={find[tab]} onChange={(v) => { setFind((f) => ({ ...f, [tab]: v })); if (tab === "Users") setUserPage(0); }} />
              {tab === "Conferences" && (
                <Select className="control" aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="any">Any status</option>
                  {["published", "rejected", "unpublished"].map((k) => <option key={k} value={k}>{STATUS[k]}</option>)}
                </Select>
              )}
              {tab === "Reports" && (
                <Select className="control" aria-label="Show" value={reportFilter} onChange={(e) => { setReportFilter(e.target.value); clearSel(); }}>
                  <option value="open">Open</option>
                  <option value="resolved">Resolved</option>
                  <option value="all">All</option>
                </Select>
              )}
              {searching && <span key={`${tab}${q}${statusFilter}${reportFilter}`} className={`t-swap muted ${s.searchCount}`} aria-live="polite">
                { `${tab === "Conferences" ? shownConfs.length : tab === "Reports" ? shownReports.length : tab === "Committees" ? (chambers ?? []).filter((x) => `${x.name} ${x.owner_email} ${x.owner_name}`.toLowerCase().includes(q)).length : tab === "Users" ? shownUsers.length : tab === "Errors" ? (errors ?? []).filter((x) => `${x.message} ${x.path}`.toLowerCase().includes(q)).length : shownLog.length} shown`}
              </span>}
              {tab === "Errors" && <ClearErrors say={say} reload={load} />}
            </div>
          )}
          {tab === "Review" && <AdminClaims say={say} />}
          {tab === "Review" && (pending.length === 0 ? (
            <Empty title={<>Nothing to <em>review</em> yet</>} />
          ) : (
            <div className={`t-stagger ${s.stack}`}>
              {pending.map((r, i) => <ReviewCard key={r.id} r={r} i={i} by={users?.find((u) => u.id === r.submitted_by) ?? null} picked={sel.includes(r.id)} onPick={() => toggle(r.id)} onApprove={(verified) => setStatus(r, "published", "", verified)} onReject={(note) => setStatus(r, "rejected", note)} />)}
            </div>
          ))}

          {tab === "Conferences" && (others.length === 0 ? (
            <Empty title={<>No <em>conferences</em> yet</>} />
          ) : shownConfs.length === 0 ? noMatches : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr>
                  <th className={s.pickCell}>
                    <label className={s.pick}><input type="checkbox" aria-label="Select all shown" checked={shownConfs.length > 0 && shownConfs.every((r) => sel.includes(r.id))} onChange={(e) => setSel(e.target.checked ? shownConfs.map((r) => r.id) : [])} /></label>
                  </th>
                  <th>Conference</th><th>Status</th><th>Dates</th><th className={s.right}>Actions</th>
                </tr></thead>
                <tbody>
                  {shownConfs.map((r) => (
                    <Fragment key={r.id}>
                    <tr data-picked={sel.includes(r.id) || undefined}>
                      <td className={s.pickCell}><label className={s.pick}><input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></label></td>
                      <td><strong>{r.name}{r.verified && <> <Verified /></>}</strong><small>{r.host}</small></td>
                      <td><span className={auth.status} data-status={r.status}>{STATUS[r.status]}</span></td>
                      <td>{dates(r)}</td>
                      <td className={s.right}>
                        <div className={s.actions}>
                          {r.status === "published" && <IconButton label={`View ${r.name}`} icon={ICONS.view} href={`/conferences/${r.slug}`} />}
                          {r.status === "published" || r.status === "pending"
                            ? <IconButton label={`Edit ${r.name}`} tip="Edit listing" icon={ICONS.edit} href={`/list?edit=${r.id}`} />
                            : <IconButton label={`Edit ${r.name}`} tip="Only a listing in review or live can be edited" icon={ICONS.edit} disabled />}
                          <IconButton label={r.verified ? `Remove ${r.name}'s Verified badge` : `Verify ${r.name}`} icon={ICONS.verify} pressed={r.verified} onClick={() => setVerified(r)} />
                          {r.status === "published"
                            ? <IconButton label={`Take down ${r.name}`} icon={ICONS.hide} onClick={() => setStatus(r, "unpublished")} />
                            : <IconButton label={`Publish ${r.name}`} icon={ICONS.publish} onClick={() => setStatus(r, "published")} />}
                          <IconButton label={`Give ${r.name} to someone`} tip="Give to someone" icon={ICONS.give} onClick={() => setGive({ id: r.id, name: r.name, email: "", busy: false })} />
                          <ConfirmIconButton label={`Delete ${r.name}`} confirm="Click Again to Confirm" icon={ICONS.trash} onConfirm={() => askDelete([r.id])} />
                        </div>
                      </td>
                    </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {tab === "Reports" && ((reports ?? []).length === 0 ? (
            <Empty title={<>No <em>reports</em> yet</>} />
          ) : shownReports.length === 0 ? (
            <Empty title={q ? <>No <em>matches</em></> : reportFilter === "open" ? <>No <em>open</em> reports</> : <>No <em>reports</em> here</>}>
              {(q || reportFilter !== "open") && <button className="button secondary" onClick={clearSearch}>Show Open Reports</button>}
            </Empty>
          ) : (
            <div className={`t-stagger ${s.stack}`}>
              {shownReports.map((r, i) => (
                <article key={r.id} className={`panel ${s.report}`} data-resolved={r.status === "resolved" || undefined} style={{ "--i": Math.min(i, 8) } as React.CSSProperties}>
                  <label className={s.pick}><input type="checkbox" aria-label={`Select report about ${r.conferences?.name ?? "a listing"}`} checked={sel.includes(String(r.id))} onChange={() => toggle(String(r.id))} /></label>
                  <div className={s.reportBody}>
                    <div className={s.reportTop}>
                      <strong>{r.conferences?.name ?? "A deleted listing"}</strong>
                      <span className={s.reason} data-reason={r.reason}>{REASON[r.reason] ?? r.reason}</span>
                      {r.status === "resolved" && <span className={auth.status} data-status="published">Resolved</span>}
                    </div>
                    {r.note ? <p className={s.reportNote}>{r.note}</p> : <p className="muted">No message.</p>}
                    <p className={`muted ${s.reportMeta}`}>
                      {when(r.created_at)}
                      {r.reply_to && <> · <a className="link" href={`mailto:${r.reply_to}?subject=${encodeURIComponent(`About ${r.conferences?.name ?? "your report"} on Collex`)}`}>{r.reply_to}</a></>}
                    </p>
                  </div>
                  <div className={s.actions}>
                    {r.conferences && <IconButton label={`View ${r.conferences.name}`} tip="View listing" icon={ICONS.view} href={`/conferences/${r.conferences.slug}`} />}
                    {r.status === "open"
                      ? <IconButton label="Mark as resolved" tip="Resolve" icon={ICONS.check} onClick={() => setReport(r, "resolved")} />
                      : <IconButton label="Reopen this report" tip="Reopen" icon={ICONS.up} onClick={() => setReport(r, "open")} />}
                    <ConfirmIconButton label="Delete this report" confirm="Click again to delete this report" icon={ICONS.trash} onConfirm={() => removeReport(r)} />
                  </div>
                </article>
              ))}
            </div>
          ))}

          {tab === "Committees" && <AdminChambers chambers={chambers ?? []} error={chambersError} say={say} reload={load} query={find.Committees} />}

          {tab === "Announcements" && <AdminNotices say={say} />}

          {tab === "Visitors" && <AdminVisitors />}

          {tab === "Health" && <AdminHealth />}

          {tab === "Errors" && <AdminErrors errors={errors ?? []} error={errorsFailed} query={find.Errors} />}

          {tab === "Users" && (shownUsers.length === 0 ? noMatches : (<>
            <div id="users-list" className={s.tableWrap} style={{ scrollMarginTop: 140 }}>
              <table className={s.table}>
                <thead><tr><th>Name</th><th>School</th><th>Joined</th><th className={s.right}>Actions</th></tr></thead>
                <tbody>
                  {shownUsers.slice(userAt * USERS_PER_PAGE, (userAt + 1) * USERS_PER_PAGE).map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.full_name || "No name"}</strong><small>{u.email}</small></td>
                      <td>{u.school || <span className="muted">Not set</span>}</td>
                      <td>{formatDate(u.created_at.slice(0, 10))}</td>
                      <td className={s.right}>
                        <div className={s.actions}>
                          {u.is_admin && <span className="badge accent">Admin</span>}
                          {u.id !== session.user.id && (u.is_admin ? (
                            <ConfirmIconButton label={`Remove admin access from ${u.full_name || u.email}`} confirm="Click again to remove admin access" icon={ICONS.removeAdmin} onConfirm={() => toggleAdmin(u)} />
                          ) : (<>
                            <IconButton label={`Make ${u.full_name || u.email} an admin`} icon={ICONS.makeAdmin} onClick={() => toggleAdmin(u)} />
                            <ConfirmIconButton label={`Delete user ${u.full_name || u.email}`} confirm="Click Again to Confirm" icon={ICONS.trash} onConfirm={() => removeUser(u)} />
                          </>))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {userPages > 1 && (
              <nav className={`${act.pager} ${s.usersPager}`} aria-label="User pages">
                {userAt === 0 ? <span className="tip" data-tip="You’re on the first page"><button type="button" className="button secondary" disabled>Previous</button></span> : <button type="button" className="button secondary" onClick={() => goUsers(userAt - 1)}>Previous</button>}
                <span className="muted" aria-live="polite">Page {userAt + 1} of {userPages}</span>
                {userAt === userPages - 1 ? <span className="tip" data-tip="You’re on the last page"><button type="button" className="button secondary" disabled>Next</button></span> : <button type="button" className="button secondary" onClick={() => goUsers(userAt + 1)}>Next</button>}
              </nav>
            )}
          </>))}

          {tab === "Audit Log" && (log!.length === 0 ? (
            <Empty title={<>No <em>activity</em> yet</>} />
          ) : shownLog.length === 0 ? noMatches : (
            <>
              <div className={`panel ${s.logBox}`}>
              <ol id="audit-list" className={act.history} style={{ scrollMarginTop: 140 }}>
                {shownLog.slice(logAt * LOG_PER_PAGE, (logAt + 1) * LOG_PER_PAGE).map((e) => (
                  <li key={e.id}>
                    <span className={act.dot} data-tone={LOG_TONE[e.action] ?? (e.action === "edited" ? undefined : "accent")} aria-hidden="true" />
                    <div>
                      <p className={act.what}><strong>{e.actor_email}</strong> {LOG_WORDS[e.action] ?? e.action}{e.target_label ? ` ${e.target_label}` : ""}.</p>
                      <time className={act.when} dateTime={e.at}>{when(e.at)}</time>
                      {e.detail?.note ? <span className={act.quote}>&ldquo;{e.detail.note}&rdquo;</span> : null}
                    </div>
                  </li>
                ))}
              </ol>
              {logPages > 1 && (
                <nav className={act.pager} aria-label="Audit log pages">
                  {logAt === 0 ? <span className="tip" data-tip="You’re on the first page"><button type="button" className="button secondary" onClick={() => goLog(logAt - 1)} disabled={logAt === 0}>Previous</button></span> : <button type="button" className="button secondary" onClick={() => goLog(logAt - 1)} disabled={logAt === 0}>Previous</button>}
                  <span className="muted" aria-live="polite">Page {logAt + 1} of {logPages}</span>
                  {logAt === logPages - 1 ? <span className="tip" data-tip="You’re on the last page"><button type="button" className="button secondary" onClick={() => goLog(logAt + 1)} disabled={logAt === logPages - 1}>Next</button></span> : <button type="button" className="button secondary" onClick={() => goLog(logAt + 1)} disabled={logAt === logPages - 1}>Next</button>}
                </nav>
              )}
              </div>
            </>
          ))}
        </div>
      )}
      </div>
      </div>
      {bulkOn && (
        <div className={s.bulk} role="region" aria-label="Bulk actions">
          <div className={s.bulkLead}>
            <IconButton label="Clear the selection" tip="Clear (Esc)" icon={ICONS.close} onClick={clearSel} />
            <span className={s.bulkCount} aria-live="polite"><b>{sel.length}</b> selected</span>
          </div>
          <span className={s.bulkRule} aria-hidden="true" />
          <div className={s.bulkActions}>
            {tab === "Review" && (rejecting ? (
              <form className={s.bulkForm} onSubmit={(e) => { e.preventDefault(); bulk("rejected", () => confStatus("rejected", rejectNote.trim())); }}>
                <input className="control" placeholder="Reason" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} aria-label="Reason for rejecting" autoFocus />
                {bulkBusy ? <span className="tip" data-tip="Working on the last change" data-tip-align="start"><button className={`button ${s.bulkDanger}`} disabled data-armed>Reject</button></span>
                  : <button className={`button ${s.bulkDanger}`} data-armed>Reject</button>}
                <button type="button" className="button secondary" onClick={() => setRejecting(false)}>Back</button>
              </form>
            ) : (<>
              <button className="button" disabled={bulkBusy} onClick={() => bulk("approved and live", () => confStatus("published"))}>Approve</button>
              <button className={`button secondary ${s.bulkDanger}`} disabled={bulkBusy} onClick={() => setRejecting(true)}>Reject</button>
            </>))}
            {tab === "Conferences" && (<>
              <button className="button secondary" disabled={bulkBusy} onClick={() => bulk("published", () => confStatus("published"))}>Publish</button>
              <button className="button secondary" disabled={bulkBusy} onClick={() => bulk("taken down", () => confStatus("unpublished"))}>Take Down</button>
              <button className="button secondary" disabled={bulkBusy} onClick={() => bulk("verified", () => db().from("conferences").update({ verified: true }).in("id", sel))}>Verify</button>
              <button className="button secondary" disabled={bulkBusy} onClick={() => bulk("unverified", () => db().from("conferences").update({ verified: false }).in("id", sel))}>Unverify</button>
              <button className={`button secondary ${s.bulkDanger}`} disabled={bulkBusy} onClick={() => askDelete(sel)}>Delete</button>
            </>)}
            {tab === "Reports" && (<>
              <button className="button secondary" disabled={bulkBusy} onClick={() => bulk("resolved", () => db().from("reports").update({ status: "resolved", resolved_at: new Date().toISOString() }).in("id", reportIds), false)}>Resolve</button>
              <button className="button secondary" disabled={bulkBusy} onClick={() => bulk("reopened", () => db().from("reports").update({ status: "open", resolved_at: null }).in("id", reportIds), false)}>Reopen</button>
              <button className={`button secondary ${s.bulkDanger}`} data-armed={armed || undefined} disabled={bulkBusy} onClick={() => (armed ? bulk("deleted", () => db().from("reports").delete().in("id", reportIds), false) : setArmed(true))}>
                {armed ? "Confirm" : "Delete"}
              </button>
            </>)}
          </div>
        </div>
      )}
      {give && (
        <form className={`panel t-reveal ${s.confirmDel}`} aria-label={`Give ${give.name} to someone`} onSubmit={(e) => { e.preventDefault(); void giveListing(); }}>
          <p><strong>Give {give.name} to someone</strong></p>
          <label className="field">
            <span>Their Collex email</span>
            <input className="control" type="email" autoFocus autoComplete="off" value={give.email} onChange={(e) => setGive({ ...give, email: e.target.value })} />
          </label>
          <div className="actions">
            <button className="button" disabled={give.busy}>{give.busy ? "Giving…" : "Give Listing"}</button>
            <button type="button" className="button secondary" disabled={give.busy} onClick={() => setGive(null)}>Cancel</button>
          </div>
        </form>
      )}
      {del && (
        <div className={`panel t-reveal ${s.confirmDel}`} role="alertdialog" aria-label="Delete conference">
          <p><strong>Delete {del.name} for good?</strong></p>
          <p className="muted">
            {!del.counted ? "Counting what goes with it…"
              : <>This also deletes {del.apps === null ? "its applications" : `${del.apps} ${del.apps === 1 ? "application" : "applications"}`} and {del.regs === null ? "its registrations" : `${del.regs} ${del.regs === 1 ? "registration" : "registrations"}`}, and can’t be undone.</>}
            {del.live > 0 && " It’s live now, so it will disappear from the site."} Taking it down hides it and keeps everything.
          </p>
          <div className="actions">
            <button type="button" className="button" disabled={bulkBusy} onClick={() => confirmDelete(true)}>Unpublish Instead</button>
            <button type="button" className={`button secondary ${s.dangerBtn}`} disabled={bulkBusy || !del.counted} onClick={() => confirmDelete(false)}>Delete for Good</button>
            <button type="button" className="button secondary" disabled={bulkBusy} onClick={() => setDel(null)}>Cancel</button>
          </div>
        </div>
      )}
      {node}
    </div>
  );
}

function Empty({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className={s.empty}>
      <Placard />
      <p>{title}</p>
      {children}
    </div>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

/* A listing waiting for review, laid out like the cards on Your conferences: its picture on the left (with the box that
   picks it for the bulk actions), what was sent and who sent it in the middle, and the decision down the right. The
   Verified badge is a switch of its own, so it never reads as the card's select box. */
function ReviewCard({ r, i, by, picked, onPick, onApprove, onReject }: { r: Row; i: number; by: User | null; picked: boolean; onPick: () => void; onApprove: (verified: boolean) => void; onReject: (note: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [note, setNote] = useState("");
  const facts: [string, string | null][] = [["Dates", dates(r)], ["Venue", r.venue], ["Level", r.level], ["Fee", r.fee], ["Contact", r.contact]];
  const pic = r.thumb_path ?? r.cover_path;
  const at = r.thumb_path ? coverPosition(r.thumb_x, r.thumb_y) : coverPosition(r.cover_x, r.cover_y);
  const zoom = r.thumb_path ? r.thumb_zoom : r.cover_zoom;
  const sender = by?.full_name || by?.email || "";
  return (
    <article className={`panel ${s.review}`} data-picked={picked || undefined} style={{ "--i": i } as React.CSSProperties}>
      <div className={s.reviewPic}>
        <span className={auth.listingThumb} aria-hidden="true">
          {pic ? <Photo src={coverUrl(pic)!} alt="" width={760} height={570} sizes="(max-width: 860px) 100vw, 300px" style={photoStyle(at, zoom)} /> : <span className="serif">{initials(r.name)}</span>}
        </span>
        <label className={s.reviewPick}><input type="checkbox" aria-label={`Select ${r.name}`} checked={picked} onChange={onPick} /></label>
      </div>
      <div className={s.reviewMain}>
        <span className={auth.listingMeta}>
          <span className={auth.status} data-status="pending">In Review</span>
          <span>Received {when(r.created_at)}</span>
        </span>
        <h2 className={s.reviewTitle}>{r.name}</h2>
        {r.host && <p className={s.reviewHost}>{r.host}</p>}
        <dl className={auth.listingFacts}>
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          {webUrl(r.delegation_url) && <div><dt>Registration</dt><dd><a className="link" href={webUrl(r.delegation_url)!} target="_blank" rel="noreferrer">Open link</a></dd></div>}
          {webUrl(r.chair_url) && <div><dt>Chair applications</dt><dd><a className="link" href={webUrl(r.chair_url)!} target="_blank" rel="noreferrer">Open link</a></dd></div>}
          {webUrl(r.interest_url) && <div><dt>Interest form</dt><dd><a className="link" href={webUrl(r.interest_url)!} target="_blank" rel="noreferrer">Open link</a></dd></div>}
        </dl>
        {(by || r.submitter_role) && (
          <div className={s.sender}>
            <span className={s.senderPic} aria-hidden="true">
              {by?.avatar_url ? <img src={by.avatar_url} alt="" width={40} height={40} /> : initials(sender || r.submitter_role)}
            </span>
            <span className={s.senderText}>
              <strong>{sender || "Sent by"}</strong>
              <small>{[r.submitter_role, by?.school, by?.email].filter(Boolean).join(" \u00B7 ")}</small>
            </span>
          </div>
        )}
      </div>
      <div className={s.reviewSide}>
        <button type="button" className="button" onClick={() => onApprove(verified)}>{ICONS.publish}Approve and Publish</button>
        <button type="button" className="button secondary" onClick={() => setRejecting(!rejecting)} aria-expanded={rejecting}>{ICONS.close}Reject</button>
        <div className={s.verify} data-on={verified || undefined}>
          <span className={s.verifyIcon} aria-hidden="true">{ICONS.verify}</span>
          <span id={`verify-${r.id}`} className={s.verifyText}>Verified Badge</span>
          <span className="tip" data-tip="Turn on when the conference's own secretariat sent it" data-tip-align="end">
            <button type="button" role="switch" aria-checked={verified} aria-labelledby={`verify-${r.id}`} className={h.switch} onClick={() => setVerified((v) => !v)} />
          </span>
        </div>
      </div>
      {(r.overview || r.committees?.length > 0 || r.cover_path) && (
        <div className={s.reviewMore}>
          {r.overview && <p className={s.overview}>{r.overview}</p>}
          {r.committees?.length > 0 && <p className="muted">Committees: {r.committees.map((c) => c.name).join(", ")}</p>}
          {r.cover_path && r.thumb_path && <Photo src={coverUrl(r.cover_path)!} alt={`Cover photo sent with ${r.name}`} className={s.reviewCover} width={1600} height={500} sizes="(max-width: 720px) 100vw, 720px" style={{ height: "auto", objectPosition: coverPosition(r.cover_x, r.cover_y) ?? undefined }} />}
        </div>
      )}
      <div className={`${s.rejectWrap} ${s.reviewMore}`} data-open={rejecting}>
        <div>
          <form className={s.reject} onSubmit={(e) => { e.preventDefault(); onReject(note.trim()); }}>
            <input className="control" placeholder="Reason (shown to the person who listed it)" value={note} onChange={(e) => setNote(e.target.value)} tabIndex={rejecting ? 0 : -1} />
            <button className={`button ${s.dangerSolid}`} tabIndex={rejecting ? 0 : -1}>Reject Listing</button>
          </form>
        </div>
      </div>
    </article>
  );
}
