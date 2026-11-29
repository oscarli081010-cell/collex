"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import PageBand, { type BandProps } from "./PageBand";
import SignInGate from "./SignInGate";
import { FormSkeleton } from "./Skeleton";
import { Fragment, useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { coverUrl, formatDate, formatRange, monogram, NA, shown, todayInSydney, webUrl, type Committee, type Conference, type ConferenceSummary, type Role, type ScheduleItem } from "@/lib/conferences";
import { useConferences } from "./ConferencesContext";
import { supabase } from "@/lib/supabase";
import { refreshSite } from "@/lib/refresh";
import { forgetListing, warmActivity, type EditingData } from "@/lib/listingData";
import { shrinkPhoto, uploadPhoto } from "@/lib/photo";
import { isoToSydney, sydneyToIso, whenOpens } from "@/lib/schedule";
import { useOpen } from "./useOpen";
import Photo from "./Photo";
import { Thumb } from "./ConferenceRow";
import { META_ICONS } from "./MetaIcons";
import { useAuth } from "./AuthProvider";
import { badGuide, CommitteesEditor, committeeRows, firstRepeat, KeyDatesEditor, keyDateRows, roleRows, ScheduleEditor, scheduleRows, SecretariatEditor, secretariatRows, strayGuides, toCommittees, toGuides, toKeyDates, toRoles, toSchedule, toSecretariat, type CommitteeRow, type KeyDateRow, type RoleRow, type ScheduleRow, type SecretariatRow, type UploadGuide } from "./RowEditors";
import Section from "./listing/Section";
import { loadForm } from "./listing/loadForm";
import { impactOf, moveAllocations, norm, type Impact } from "./listing/committeeImpact";
import type { ListingCtx } from "./listing/types";
import auth from "@/app/auth.module.css";
import { Placard } from "./Drawings";
import board from "./board.module.css";
import s from "@/app/inner.module.css";
import Select from "./Select";
import CoverFrame from "./CoverFrame";
import { useToast } from "./useToast";
import lf from "./ListForm.module.css";
import ListSteps from "./ListSteps";
import { Globe } from "./Notice";
import n from "./Notice.module.css";
import ConferenceCard from "./conferences/ConferenceCard";

type F = { name: string; label: string; type: "text" | "date" | "email" | "url" | "select" | "textarea" | "datetime-local"; wide?: boolean; required?: boolean; hint?: string; options?: string[] };

const FIELDS: F[] = [
  { name: "name", label: "Conference name", type: "text", wide: true, required: true },
  { name: "host", label: "Host school", type: "text", wide: true, required: true },
  { name: "start_date", label: "First day", type: "date" },
  { name: "end_date", label: "Last day", type: "date" },
  { name: "venue", label: "Venue", type: "text" },
  { name: "level", label: "Level", type: "select", options: ["High school", "University", "Open"] },
  { name: "contact", label: "Contact email", type: "email", required: true },
  { name: "fee", label: "Delegate fee", type: "text" },
  { name: "delegation_url", label: "Delegate registration link", type: "url" },
  { name: "delegation_opens", label: "Registration opens", type: "datetime-local", hint: "Sydney time. Leave empty to open it straight away." },
  { name: "chair_url", label: "Chair application link", type: "url" },
  { name: "chair_opens", label: "Chair applications open", type: "datetime-local", hint: "Sydney time. Leave empty to open it straight away." },
  { name: "interest_url", label: "Interest form link", type: "url", wide: true, hint: "Leave blank to collect interest on Collex" },
  { name: "overview", label: "Overview", type: "textarea", wide: true },
];

// The fee always starts with a dollar sign: it's shown inside the box, and added here whatever was typed or pasted.
const feeText = (raw: string) => { const x = raw.replace(/\$/g, "").trim(); return x ? `$${x}` : ""; };
const isUrl = (v: string) => /^https?:\/\/\S+\.\S+/.test(v);

// Cover photos: the kinds and size the storage bucket accepts.
const COVER_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const COVER_MAX = 5 * 1024 * 1024;
// A picked photo may be bigger than that: it is shrunk in the browser first, and only what is uploaded has to fit.
const COVER_PICK_MAX = 20 * 1024 * 1024;
const COVER_SIDE = 2000;
const GUIDE_MAX = 10 * 1024 * 1024;

// A photo field: a newly picked file (uploaded on send), what the picker shows (the new one, the saved one, or
// nothing), and where it is framed (percentages across and down; 50, 50 is the middle).
// One photo in the form: the picker, then the framing editor, then buttons to change or remove it.
function PhotoField({ id, label, frame, ratio, ph, error, hint }: {
  id: string; label: string; frame: string; ratio: number; ph: ReturnType<typeof usePhoto>; error?: string; hint?: string;
}) {
  return (
    <div className={`field ${error ? s.invalid : ""}`}>
      <label htmlFor={`f-${id}`}>{label} <span className="muted">(optional)</span></label>
      {ph.shown ? (
        <CoverFrame src={ph.shown} x={ph.at[0]} y={ph.at[1]} ratio={ratio} label={frame} onChange={(x, y) => ph.reframe([x, y])} />
      ) : (
        <label htmlFor={`f-${id}`} className={s.coverPick}>
          <span className={s.coverEmpty}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 8.5" /></svg>
            Add a photo
          </span>
        </label>
      )}
      <input id={`f-${id}`} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-invalid={Boolean(error)} aria-describedby={`f-${id}-hint`} onChange={ph.pick} />
      {error
        ? <small key="err" id={`f-${id}-hint`} className={`t-reveal ${s.error}`}>{error}</small>
        : !ph.shown && <small id={`f-${id}-hint`}>{hint ? `${hint} ` : ""}JPG, PNG or WebP, up to 20MB.</small>}
      {ph.shown && (
        <div className="btnStack">
          <label htmlFor={`f-${id}`} className="button secondary">Change Photo</label>
          <button type="button" className="button secondary" onClick={ph.remove}>Remove Photo</button>
        </div>
      )}
    </div>
  );
}

// `touched` is called when the person changes the photo (picks, removes or reframes it), not when a saved one is loaded.
function usePhoto(saved: string | null | undefined, fail: (msg: string | null) => void, touched: () => void) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [at, setAt] = useState<[number, number]>([50, 50]);
  const [shrinking, setShrinking] = useState(false);
  // Shrinking takes a moment, so only the latest pick (or a remove after it) counts: an older one that finishes late is dropped.
  const latest = useRef(0);
  // Read when a slow pick finishes, so the preview shown by then is the one revoked, not the one shown when it started.
  const previewRef = useRef<string | null>(null);
  const show = (url: string | null) => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); previewRef.current = url; setPreview(url); };
  const savedUrl = saved && !removed ? coverUrl(saved) : null;
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const turn = ++latest.current;
    if (!COVER_TYPES[f.type]) { setShrinking(false); return fail("Use a JPG, PNG or WebP photo."); }
    if (f.size > COVER_PICK_MAX) { setShrinking(false); return fail("That photo is over 20 MB. Try a smaller one."); }
    setShrinking(true);
    const small = await shrinkPhoto(f, COVER_SIDE);
    if (turn !== latest.current) return;
    setShrinking(false);
    if (small.size > COVER_MAX) return fail("That photo is over 5 MB. Try a smaller one.");
    fail(null);
    setFile(small); show(URL.createObjectURL(small)); setRemoved(false); setAt([50, 50]); // a new photo starts in the middle
    touched();
  };
  const remove = () => { latest.current++; setShrinking(false); fail(null); show(null); setFile(null); setRemoved(Boolean(saved)); touched(); };
  const reframe = (to: [number, number]) => { setAt(to); touched(); };
  return { file, removed, at, setAt, reframe, shrinking, savedUrl, shown: preview ?? savedUrl, pick, remove };
}

// The fields an organiser can change on their listing, read back to fill the form.
type Editing = Record<string, string | null> & { id: string; status: string; guides: Conference["guides"]; committees: Conference["committees"] };
const asText = (e: Editing, k: string) => (e[k] as string | null) ?? "";
// The two scheduled buttons are typed as Sydney time but stored as instants.
const OPENS: Record<string, string> = { delegation_opens: "delegation_opens_at", chair_opens: "chair_opens_at" };

/** The form's cards, in order: what the list beside it jumps to. */
export const FORM_SECTIONS = [
  { id: "sec-details", label: "Details" }, { id: "sec-overview", label: "Overview" }, { id: "sec-keydates", label: "Key dates" },
  { id: "sec-schedule", label: "Schedule" }, { id: "sec-committees", label: "Committees" },
  { id: "sec-secretariat", label: "Secretariat" }, { id: "sec-photos", label: "Photos" },
];
// A new listing is filled in a few steps, each a part of what it will look like, starting with its card in the lists.
// `what` is the line the start card gives each one.
const WIZ: { id: string; label: string; what: string }[] = [
  { id: "step-card", label: "The card", what: "Name, dates, venue and photo" },
  { id: "step-details", label: "The details", what: "Contact, fee and registration links" },
  { id: "step-page", label: "The page", what: "Overview, key dates and schedule" },
  { id: "step-people", label: "Committees and secretariat", what: "Topics, chairs, guides and the team" },
  { id: "step-send", label: "Send for review", what: "Checked by Collex before it goes live" },
];
const LAST_STEP = WIZ.length - 1;
// Which step each field, and each of check()'s problems, is on.
const STEP_OF: Record<string, number> = {
  name: 0, host: 0, start_date: 0, end_date: 0, venue: 0, cover: 0, thumb: 0,
  contact: 1, fee: 1, level: 1, delegation_url: 1, delegation_opens: 1, chair_url: 1, chair_opens: 1, interest_url: 1,
  overview: 2, committees: 3, guides: 3, publish: 4, form: 4,
};
const stepOf = (k: string) => STEP_OF[k] ?? LAST_STEP;
// The fields of the first two steps, in the order they're asked; in the steps these also span the row.
const CARD_FIELDS = ["name", "host", "start_date", "end_date", "venue"];
const CONTACT_FIELDS = ["contact", "fee", "level"];
const LINK_FIELDS = ["delegation_url", "delegation_opens", "chair_url", "chair_opens", "interest_url"];
const WIZ_WIDE = new Set(["venue", "contact"]);
const fieldNamed = (n: string) => FIELDS.find((f) => f.name === n)!;

// What the previews beside the steps are drawn from, read out of the form as the person types.
const PV_KEYS = ["name", "host", "start_date", "end_date", "venue", "level", "fee", "contact", "delegation_url", "delegation_opens", "chair_url", "chair_opens", "interest_url", "overview"] as const;
type Pv = Record<(typeof PV_KEYS)[number], string>;
const EMPTY_PV = Object.fromEntries(PV_KEYS.map((k) => [k, ""])) as Pv;
const readPv = (form: HTMLFormElement): Pv => {
  const d = new FormData(form);
  return Object.fromEntries(PV_KEYS.map((k) => [k, String(d.get(k) ?? "").trim()])) as Pv;
};
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

// The form a conference is listed with. On its own it is the page for a new listing; given a listing, it is that
// listing's Edit tab, filled in with what it says now, and the workspace around it supplies the band and the tabs.
export default function ListForm({ listing }: { listing?: ListingCtx }) {
  const { ready, session } = useAuth();
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [firstDay, setFirstDay] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [editing, setEditing] = useState<Editing | null | "missing" | "viewonly">(null);
  // When the listing was last saved, as loaded: an edit only goes through while it still reads that, so two organisers
  // editing at once can't overwrite each other. Every save moves it on.
  const stamp = useRef<string | null>(null);
  // Bumped when the form is loaded over again (after "Reload"), so its fields start from what was loaded.
  const [rev, setRev] = useState(0);
  // The edit was turned away because someone else saved first: the form offers to load their version.
  const [conflict, setConflict] = useState(false);
  // A rename or removal that touches allocations or choices, waiting for the person's say before it is saved.
  const [warn, setWarn] = useState<Impact | null>(null);
  const confirmed = useRef<"" | "plain" | "alloc">("");
  const saving = useRef(false);
  const formEl = useRef<HTMLFormElement>(null);
  const editId = listing?.id ?? null;
  // A new listing is a set of steps, one card at a time; an existing one is edited as one long form.
  const wizard = !listing;
  const [step, setStep] = useState(0);
  // The furthest step reached, so the bar at the top can open any step up to it.
  const [furthest, setFurthest] = useState(0);
  // Which way the last move went, for the slide. None until the first move, so the first step doesn't slide in.
  const [dir, setDir] = useState<"next" | "prev" | undefined>(undefined);
  const stepsEl = useRef<HTMLDivElement>(null);
  // The new-listing page opens on a start card; the steps begin when the person presses List Your Conference.
  const [started, setStarted] = useState(false);
  const [pv, setPv] = useState<Pv>(EMPTY_PV);
  const card = useDeferredValue(pv);
  // The square photo for the lists is tucked away under the cover photo until it is asked for.
  const [thumbOpen, setThumbOpen] = useState(false);
  const editRow = editing && typeof editing === "object" ? editing : null;
  // Changes not yet saved. Only what the person does sets it: loading the listing into the form uses the plain setters.
  // `edits` counts every change, so a save only clears the flag if nothing was changed while it was being sent.
  const [dirty, setDirty] = useState(false);
  const edits = useRef(0);
  const touch = useCallback(() => { edits.current++; setDirty(true); }, []);
  const coverPhoto = usePhoto(editRow?.cover_path, (m) => setErrors(({ cover: _, ...rest }) => (m ? { ...rest, cover: m } : rest)), touch);
  const thumbPhoto = usePhoto(editRow?.thumb_path, (m) => setErrors(({ thumb: _, ...rest }) => (m ? { ...rest, thumb: m } : rest)), touch);
  const [committees, setCommittees] = useState<CommitteeRow[]>([]);
  const [secretariat, setSecretariat] = useState<SecretariatRow[]>(() => secretariatRows());
  // Roles already on a listing ride along untouched: the form no longer edits them.
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [keyDates, setKeyDates] = useState<KeyDateRow[]>(() => keyDateRows());
  const [schedule, setSchedule] = useState<ScheduleRow[]>([]);
  // Guides whose committee has since been removed or renamed: kept as they were.
  const [stray, setStray] = useState<Conference["guides"]>([]);
  // Keyed on who is signed in, not on the session object, so a silent token refresh never reloads the form over unsaved edits.
  const userId = session?.user.id;
  const { setAt: setCoverAt } = coverPhoto;
  const { setAt: setThumbAt } = thumbPhoto;
  // Fills the form from a listing's row and team.
  const apply = useCallback(({ row: data, members }: EditingData) => {
    // A view-only co-organiser can open the listing's activity, not its form (the database would refuse the save anyway).
    const me = members.find((m) => m.user_id === userId);
    const viewOnly = Boolean(me && !me.is_owner && me.role === "viewer");
    const row = !viewOnly ? (data as Editing | null) : null; // a row at all means it is theirs to edit (or they are an admin)
    stamp.current = (row?.updated_at as string | undefined) ?? null;
    setEditing(viewOnly ? "viewonly" : row ?? "missing");
    setFirstDay((row?.start_date as string | undefined) ?? "");
    setLastDay((row?.end_date as string | undefined) ?? "");
    setCommittees(committeeRows(row?.committees ?? [], row?.guides ?? []));
    setSecretariat(secretariatRows((row?.secretariat as unknown as { role: string; name: string; photo?: string }[] | undefined) ?? []));
    setRoles(roleRows(row?.roles as unknown as Partial<Role>[] | undefined));
    setKeyDates(keyDateRows(row ? (row.key_dates as unknown as { label: string; date: string | null }[] | null) ?? [] : undefined));
    setSchedule(scheduleRows(row?.schedule));
    setStray(strayGuides(row?.committees ?? [], row?.guides ?? []));
    const at = (k: string) => { const n = Number((row as Record<string, unknown> | null)?.[k]); return row?.[k] != null && Number.isFinite(n) ? n : 50; };
    setCoverAt([at("cover_x"), at("cover_y")]);
    setThumbAt([at("thumb_x"), at("thumb_y")]);
  }, [userId, setCoverAt, setThumbAt]);
  // The listing is read fresh when the form opens (never from a copy kept earlier), so the time it was last saved is true.
  // Nothing reloads it over what someone has started typing: only the person's own "Reload" does.
  useEffect(() => {
    if (!editId || !userId || !supabase) return;
    let on = true;
    loadForm(editId).then((r) => { if (on && r) apply(r); });
    return () => { on = false; };
  }, [editId, userId, apply]);
  // Loads the listing again, discarding what was typed, and starts the form over from it.
  const reloadForm = async () => {
    if (!editId) return;
    const r = await loadForm(editId);
    if (!r) return say.current("Couldn’t reload it. Check your connection and try again.");
    apply(r); setRev((n) => n + 1); setDirty(false); setConflict(false); setWarn(null); setErrors({});
  };
  // The Activity page is the likely next stop, so its numbers load quietly.
  useEffect(() => { if (editId && userId) warmActivity(editId, userId); }, [editId, userId]);
  const edit = editing && editing !== "missing" && editing !== "viewonly" ? editing : null;
  // Other live listings on any of the same days. A heads-up only: two conferences can share a weekend.
  const listed = useConferences();
  const clashes = firstDay ? clashing(listed, firstDay, lastDay && lastDay >= firstDay ? lastDay : firstDay, edit?.id) : [];
  const firstBadGuide = committees.findIndex(badGuide);
  // A committee renamed to the name of one removed in the same save: the people in the removed one would silently end up
  // in the renamed one. It has to be done in two saves.
  const removedNames = new Set((edit?.committees ?? []).map((k) => norm(k.name)).filter((n) => n && !committees.some((r) => r.was && norm(r.was) === n)));
  const firstTaken = committees.findIndex((r) => r.was && r.name.trim() && norm(r.name) !== norm(r.was) && removedNames.has(norm(r.name)));
  const firstRepeated = firstRepeat(committees) >= 0 ? firstRepeat(committees) : firstTaken;
  // A listing that was sent back or taken down is saved and sent for review again in one step.
  const again = Boolean(edit && (edit.status === "rejected" || edit.status === "unpublished"));

  // On the new-listing page the form has its own toast; in a listing's workspace, the workspace's.
  const toast = useToast();
  const say = useRef(toast.say);
  useEffect(() => { say.current = listing ? listing.say : toast.say; });
  // While there are unsaved changes: closing or reloading the tab asks first, and leaving by a link takes a second click
  // (the site's "click again to confirm"). The first click is stopped before Next's links or the tabs see it.
  useEffect(() => {
    if (!dirty) return;
    let warnedAt = 0;
    // A page the person chose to leave by a second click doesn't ask again as it unloads.
    let leftAt = 0;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (Date.now() - leftAt < 1000) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!(e.target instanceof Element)) return;
      const a = e.target.closest("a[href]");
      if (!a) return;
      // Links that open somewhere else, or download, leave this page as it is.
      const target = a.getAttribute("target");
      if ((target && !["_self", "_top", "_parent"].includes(target)) || a.hasAttribute("download")) return;
      let to: URL;
      try { to = new URL(a.getAttribute("href")!, window.location.href); } catch { return; }
      if (to.protocol !== "http:" && to.protocol !== "https:") return; // mailto: and the like
      const here = window.location;
      if (to.origin === here.origin && to.pathname === here.pathname && to.search === here.search) return; // only the hash differs
      if (Date.now() - warnedAt < 4000) { warnedAt = 0; leftAt = Date.now(); return; }
      e.preventDefault();
      e.stopPropagation();
      warnedAt = Date.now();
      say.current("You have unsaved changes. Click again to leave without saving.");
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const check = (v: (k: string) => string) => {
    const out: Record<string, string> = {};
    if (!v("name")) out.name = "Add the conference's name.";
    if (!v("host")) out.host = "Add the school hosting it.";
    if (!v("contact")) out.contact = "Add an email so delegates can reach you.";
    else if (!/^\S+@\S+\.\S+$/.test(v("contact"))) out.contact = "That email doesn't look right.";
    if (v("start_date") && v("end_date") && v("end_date") < v("start_date")) out.end_date = "The last day can’t be before the first day.";
    for (const k of ["delegation_url", "chair_url", "interest_url"]) if (v(k) && !isUrl(v(k))) out[k] = "Use a full link starting with https://";
    for (const [k, link] of [["delegation_opens", "delegation_url"], ["chair_opens", "chair_url"]]) {
      if (v(k) && !sydneyToIso(v(k))) out[k] = "That date and time doesn't look right.";
      else if (v(k) && !v(link)) out[k] = "Add the link this button opens first.";
    }
    if (!edit && !v("publish")) out.publish = "Tick the box to confirm before sending.";
    // A photo still being shrunk isn't in the form yet: saving now would leave it out.
    if (coverPhoto.shrinking) out.cover = "Wait for the photo to finish loading.";
    if (thumbPhoto.shrinking) out.thumb = "Wait for the photo to finish loading.";
    if (firstRepeat(committees) >= 0) out.committees = "Two committees have the same name. Rename or remove one.";
    else if (firstTaken >= 0) out.committees = "This name belongs to a committee you removed. Save the removal first, then rename.";
    if (committees.some((r) => r.uploading)) out.guides = "Wait for the PDF to finish uploading.";
    else if (firstBadGuide >= 0) out.guides = "Fix the guide link marked below.";
    if (committees.some((r) => r.guide.trim() && !r.name.trim())) out.guides = "Name the committee a guide belongs to.";
    return out;
  };

  // Why an edit changed nothing, found by reading the listing again.
  const whyNotSaved = async (id: string): Promise<{ text: string; conflict: boolean }> => {
    const r = await loadForm(id);
    if (!r) return { text: "Couldn’t send it. Check your connection and try again.", conflict: false };
    const me = r.members.find((m) => m.user_id === userId);
    if (!r.row || (me && !me.is_owner && me.role === "viewer")) return { text: "You no longer have access to this listing.", conflict: false };
    if (String(r.row.updated_at ?? "") !== stamp.current) return { text: "Someone else changed this listing while you were editing. Reload to see their changes.", conflict: true };
    if (again && (r.row.status === "rejected" || r.row.status === "unpublished")) return { text: "This listing can’t be sent for review again yet. Try again in a few minutes.", conflict: false };
    if (r.row.status === "pending") return { text: "This listing is being reviewed and can’t be edited right now.", conflict: false };
    return { text: "You can’t edit this listing any more. Ask the person who listed it.", conflict: false };
  };

  // Puts the person on a problem check() found: its field is focused and scrolled to.
  const focusError = (first: string, form: HTMLFormElement) => {
    const el = (first === "committees" ? document.getElementById(`committee-${firstRepeated}-first`)
      : first === "guides" ? document.getElementById(firstBadGuide >= 0 ? `committee-${firstBadGuide}-guide` : "committee-0-first")
      : first === "cover" || first === "thumb" ? document.getElementById(`f-${first}`) : form.elements.namedItem(first)) as HTMLElement | null;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  // Shows another step at once (so its fields can be focused straight after).
  const showStep = (to: number) => flushSync(() => { setDir(to > step ? "next" : "prev"); setStep(to); setFurthest((f) => Math.max(f, to)); });
  // Moves to another step. Going forward checks the steps being left first, and stops on the first problem; going back
  // never does. The new step's card comes into view from its top and its title takes the focus.
  const goTo = (to: number) => {
    const form = formEl.current;
    if (!form || to === step || to < 0 || to > LAST_STEP) return;
    if (to > step) {
      const data = new FormData(form);
      const found = check((k) => String(data.get(k) ?? "").trim());
      const left = (k: string) => stepOf(k) >= step && stepOf(k) < to;
      const bad = Object.keys(found).filter(left).sort((a, b) => stepOf(a) - stepOf(b));
      // Only the steps being left are checked again: what's said about the others stays as it was.
      setErrors((cur) => ({ ...Object.fromEntries(Object.entries(cur).filter(([k]) => !left(k))), ...Object.fromEntries(bad.map((k) => [k, found[k]])) }));
      if (bad.length) {
        if (stepOf(bad[0]) !== step) showStep(stepOf(bad[0]));
        focusError(bad[0], form);
        return;
      }
    }
    showStep(to);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const top = stepsEl.current;
    if (top && top.getBoundingClientRect().top < 96) top.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    const title = document.getElementById(`${WIZ[to].id}-h`);
    title?.setAttribute("tabindex", "-1");
    title?.focus({ preventScroll: true });
  };
  // Enter in a field before the last step goes on to the next step rather than sending.
  const enterGoesOn = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (step >= LAST_STEP || e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing) return;
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || ["checkbox", "radio", "file", "button", "submit", "reset"].includes(t.type)) return;
    e.preventDefault();
    goTo(step + 1);
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Before the last step, sending only goes on to the next one.
    if (wizard && step < LAST_STEP) return goTo(step + 1);
    if (!supabase || !session) return;
    // One save at a time: a second press while the first is still checking or sending would be turned away as a clash.
    if (saving.current) return;
    saving.current = true;
    try { await save(e.currentTarget); } finally { saving.current = false; }
  }

  async function save(form: HTMLFormElement) {
    if (!supabase || !session) return;
    const data = new FormData(form);
    const v = (k: string) => String(data.get(k) ?? "").trim();
    const found = check(v);
    setErrors(found);
    // In the steps, the earliest step's problem comes first, and that step is opened so it can be seen.
    const first = wizard ? Object.keys(found).sort((a, b) => stepOf(a) - stepOf(b))[0] : Object.keys(found)[0];
    if (first) {
      confirmed.current = "";
      if (wizard && stepOf(first) !== step) showStep(stepOf(first));
      focusError(first, form);
      return;
    }
    // Renaming or removing a committee people are already placed in or chose: say so first, and let the person decide.
    if (edit && !confirmed.current) {
      const hit = await impactOf(edit.id, committees, (edit.committees ?? []).map((k) => k.name));
      if (hit) { setWarn(hit); return; }
    }
    const also = confirmed.current === "alloc" ? warn : null;
    confirmed.current = "";
    setWarn(null);
    setConflict(false);
    setBusy(true);
    const seen = edits.current;
    // Upload the photos first, into this account's own folder, so the listing only ever points at files that exist.
    const upload = async (f: File) => {
      const path = `${session.user.id}/${crypto.randomUUID()}.${COVER_TYPES[f.type]}`;
      const { error: upError } = await supabase!.storage.from("covers").upload(path, f, { contentType: f.type, cacheControl: "31536000" });
      return upError ? null : path;
    };
    const photo = async (ph: typeof coverPhoto, key: "cover" | "thumb") => {
      const pos = ph.file || ph.savedUrl ? { [`${key}_x`]: ph.at[0], [`${key}_y`]: ph.at[1] } : ph.removed ? { [`${key}_x`]: null, [`${key}_y`]: null } : {};
      if (!ph.file) return { ...(ph.removed ? { [`${key}_path`]: null } : {}), ...pos };
      const path = await upload(ph.file);
      return path ? { [`${key}_path`]: path, ...pos } : null;
    };
    const cover = await photo(coverPhoto, "cover");
    const thumb = cover && await photo(thumbPhoto, "thumb");
    if (!cover || !thumb) { setBusy(false); return setErrors({ [cover ? "thumb" : "cover"]: "The photo didn't upload. Try again, or try a smaller one." }); }
    const sentRows = committees;
    const guideList = toGuides(committees, stray);
    const people = toSecretariat(secretariat);
    const roleList = toRoles(roles);
    const dateList = toKeyDates(keyDates);
    const scheduleList = toSchedule(schedule);
    const fields = {
      name: v("name"),
      host: v("host"),
      start_date: v("start_date") || null,
      end_date: v("end_date") || null,
      venue: v("venue"),
      level: v("level") || null,
      contact: v("contact"),
      fee: feeText(v("fee")),
      delegation_url: v("delegation_url") || null,
      chair_url: v("chair_url") || null,
      delegation_opens_at: v("delegation_opens") ? sydneyToIso(v("delegation_opens")) : null,
      chair_opens_at: v("chair_opens") ? sydneyToIso(v("chair_opens")) : null,
      interest_url: v("interest_url") || null,
      overview: v("overview"),
      committees: toCommittees(committees),
      // Each photo with where it is framed; a removed photo clears both.
      ...cover, ...thumb,
    };
    // Only where the listing still reads as it did when it was loaded, and .select() hands the saved row back: an edit that
    // changed nothing (someone else saved first, or access ended) is caught and explained, not shown as saved.
    const changes = { ...fields, guides: guideList, secretariat: people, roles: roleList, key_dates: dateList, schedule: scheduleList, ...(again ? { status: "pending" } : {}) };
    const sent = edit ? supabase.from("conferences").update(changes).eq("id", edit.id) : null;
    const { data: saved, error } = sent
      ? await (stamp.current ? sent.eq("updated_at", stamp.current) : sent).select("id, updated_at")
      : await supabase.from("conferences").insert({
          ...fields, ...(guideList.length ? { guides: guideList } : {}), ...(people.length ? { secretariat: people } : {}), ...(roleList.length ? { roles: roleList } : {}), ...(dateList.length ? { key_dates: dateList } : {}), ...(scheduleList.length ? { schedule: scheduleList } : {}),
          submitted_by: session.user.id,
        }).select("id, updated_at");
    if (!error && !saved?.length && edit) {
      // Nothing was updated. Read the listing again to say which of the reasons it is; what was typed stays in the form.
      const why = await whyNotSaved(edit.id);
      setBusy(false);
      setConflict(why.conflict);
      return setErrors({ form: why.text });
    }
    setBusy(false);
    if (!error && !saved?.length) return setErrors({ form: "You can’t edit this listing any more. Ask the person who listed it." });
    if (error) return setErrors({ form: error.message.startsWith("Too many listings") ? "You’ve sent 5 listings today. Try again tomorrow." : again && error.code === "42501" ? "This listing can’t be sent for review again yet." : "Couldn’t send it. Check your connection and try again." });
    if (edit) {
      stamp.current = (saved?.[0] as { updated_at?: string } | undefined)?.updated_at ?? stamp.current;
      // What was just saved is the new starting point, so the next save doesn't see the same rename or removal again.
      const sentNames = new Map(sentRows.map((r) => [r.key, r.name.trim()]));
      setCommittees((cur) => cur.map((r) => (sentNames.has(r.key) ? { ...r, was: sentNames.get(r.key) || undefined } : r)));
      setEditing((cur) => (cur && typeof cur === "object" ? ({ ...cur, committees: changes.committees } as Editing) : cur));
    }
    // Allocations follow a renamed committee when the person asked for that.
    if (edit && also && !(await moveAllocations(edit.id, also.moves))) say.current("Saved, but the allocations weren’t moved. Fix them in Applications.");
    if (edits.current === seen) setDirty(false);
    if (edit) {
      forgetListing(edit.id);
      // New links or guides on a live listing queue emails to its followers; this sends them.
      supabase.functions.invoke("notify").catch(() => {});
      // In its workspace the form stays as it is: the listing is read again and a live one's page shows the edit straight away.
      if (listing) {
        listing.say(again ? "Sent for review again." : edit.status === "published" ? "Saved. It shows on the live page now." : "Saved. It goes with the review.");
        // A listing sent again is now in review: the form reads it over so it says so.
        if (again) void reloadForm();
        listing.changed();
        return;
      }
      if (edit.status === "published") refreshSite().then(() => router.refresh());
    }
    // The form is gone once it is sent, so whatever was typed meanwhile went with it.
    setDirty(false);
    setSent(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // A committee's background guide as a PDF: into this account's own folder, and its public address comes back.
  const uploadGuide: UploadGuide = async (file) => {
    if (file.type !== "application/pdf") return { error: "Use a PDF file." };
    if (file.size > GUIDE_MAX) return { error: "That PDF is over 10MB. Try a smaller one, or paste a link." };
    const path = `${session!.user.id}/${crypto.randomUUID()}.pdf`;
    const { error } = await supabase!.storage.from("guides").upload(path, file, { contentType: "application/pdf", cacheControl: "31536000" });
    if (error) return { error: "The PDF didn't upload. Try again, or paste a link." };
    return { url: supabase!.storage.from("guides").getPublicUrl(path).data.publicUrl };
  };

  const field = (f: F) => {
          const id = `f-${f.name}`;
          const err = errors[f.name];
          const hintId = err ? `${id}-err` : f.hint ? `${id}-hint` : undefined;
          const clear = () => err && setErrors(({ [f.name]: _, ...rest }) => rest);
          return (
            <Fragment key={f.name}>
            <div className={`field ${f.wide || (wizard && WIZ_WIDE.has(f.name)) ? s.wide : ""} ${err ? s.invalid : ""}`}>
              <label htmlFor={id} className={f.name === "overview" ? "sr-only" : undefined}>{f.label}{f.required ? <span className={s.req} aria-hidden="true"> *</span> : <span className="muted"> (optional)</span>}</label>
              {f.type === "select" ? (
                <Select id={id} name={f.name} className="control" defaultValue={edit?.level ?? ""} onChange={(e) => { clear(); touch(); if (wizard) setPv((p) => ({ ...p, level: e.target.value })); }}>
                  <option value="">Not sure yet</option>
                  {f.options!.map((o) => <option key={o}>{o}</option>)}
                </Select>
              ) : f.type === "textarea" ? (
                <textarea id={id} name={f.name} className="control" maxLength={4000} defaultValue={edit ? asText(edit, f.name) : undefined} aria-invalid={Boolean(err)} aria-describedby={hintId} onChange={clear} />
              ) : f.name === "fee" ? (
                <span className={s.money}>
                  <span className={s.moneySign} aria-hidden="true">$</span>
                  <input
                    id={id}
                    name={f.name}
                    type="text"
                    className="control"
                    maxLength={119}
                    defaultValue={edit ? asText(edit, f.name).replace(/^\$\s*/, "") : undefined}
                    aria-invalid={Boolean(err)}
                    aria-describedby={hintId}
                    onChange={(e) => { clear(); e.target.value = e.target.value.replace(/\$/g, ""); }}
                  />
                </span>
              ) : (
                <input
                  id={id}
                  name={f.name}
                  type={f.type}
                  className="control"
                  maxLength={f.type === "datetime-local" ? undefined : f.type === "url" ? 500 : f.type === "email" ? 254 : f.name === "fee" ? 120 : 200}
                  defaultValue={edit ? (OPENS[f.name] ? isoToSydney(asText(edit, OPENS[f.name])) : asText(edit, f.name)) : f.name === "contact" ? session?.user.email : undefined}
                  aria-invalid={Boolean(err)}
                  aria-describedby={hintId}
                  min={f.name === "end_date" ? firstDay || undefined : undefined}
                  onChange={(e) => { clear(); if (f.name === "start_date") setFirstDay(e.target.value); if (f.name === "end_date") setLastDay(e.target.value); }}
                />
              )}
              {err
                ? <small key="err" id={hintId} className={`t-reveal ${s.error}`}>{err}</small>
                : f.hint && <small id={hintId}>{f.hint}</small>}
            </div>
            {/* Right under the dates, across the form, while it matters. */}
            {f.name === "end_date" && <ClashNote clashes={clashes} />}
            {f.name === "end_date" && firstDay && firstDay < todayInSydney() && <small className="muted">The first day has already passed. That’s fine if you’re adding a conference that’s been run.</small>}
            </Fragment>
          );
  };

  // Any field typed in or changed. A photo picker is left to the photo, which counts only a photo it accepts.
  const changed = (e: React.FormEvent<HTMLFormElement>) => {
    // The level comes from its own drop-down (above), which updates the form only after this has run.
    if (wizard && formEl.current) {
      const next = readPv(formEl.current);
      setPv((cur) => (PV_KEYS.some((k) => k !== "level" && cur[k] !== next[k]) ? { ...next, level: cur.level } : cur));
    }
    if (e.target instanceof HTMLInputElement && e.target.type === "file") return;
    touch();
  };

  // In the steps, each card is shown on its own: the others stay in the page, hidden, so nothing typed in them is lost.
  // Showing one again replays its slide (an animation restarts when its element is shown).
  const at = (i: number, card: React.ReactNode) => wizard
    ? <div hidden={i !== step} className={`t-slide ${lf.step}`} data-dir={dir}>{card}</div>
    : card;
  // Back and Next at the foot of each step's card; on the last step, Next is the button that sends it.
  const stepNav = (i: number) => wizard && (
    <div className={lf.stepNav}>
      {i === 0
        ? <span className="tip" data-tip="This is the first step."><button type="button" className="button secondary lg" disabled>Back</button></span>
        : <button type="button" className="button secondary lg" onClick={() => goTo(i - 1)}>Back</button>}
      {i < LAST_STEP
        ? <button type="button" className="button lg" onClick={() => goTo(i + 1)}>Next</button>
        : (
          <button type="submit" className="button lg" disabled={busy}>
            <span key={String(busy)} className="t-swap">{busy ? "Sending…" : "Send for Review"}</span>
          </button>
        )}
    </div>
  );

  // The pieces of the form, laid out below either as steps (a new listing) or as one long form (editing one).
  const keyDatesBody = (
    <fieldset className="field">
      <legend className="sr-only">Key dates</legend>
      <KeyDatesEditor rows={keyDates} setRows={(a) => { touch(); setKeyDates(a); }} />
    </fieldset>
  );
  const scheduleBody = (
    <fieldset className="field">
      <legend className="sr-only">Schedule</legend>
      <small className="muted">Times are Sydney time.</small>
      <ScheduleEditor rows={schedule} setRows={(a) => { touch(); setSchedule(a); }} first={firstDay} last={lastDay} />
    </fieldset>
  );
  const committeesBody = (
    <fieldset className="field">
      <legend className="sr-only">Committees</legend>
      {errors.committees && <small key="err" className={`t-reveal ${s.error}`}>{errors.committees}</small>}
      {errors.guides && <small key="gerr" className={`t-reveal ${s.error}`}>{errors.guides}</small>}
      <CommitteesEditor rows={committees} setRows={(a) => { touch(); setCommittees(a); setWarn(null); if (errors.guides || errors.committees) setErrors(({ guides: _, committees: __, ...rest }) => rest); }} upload={uploadGuide} />
    </fieldset>
  );
  const secretariatBody = (
    <fieldset className="field">
      <legend className="sr-only">Secretariat</legend>
      <SecretariatEditor rows={secretariat} setRows={(a) => { touch(); setSecretariat(a); }} upload={(file) => uploadPhoto(file, session!.user.id)} />
    </fieldset>
  );
  const coverField = <PhotoField id="cover" label="Cover photo" frame="On its page" ratio={3} ph={coverPhoto} error={errors.cover} />;
  const thumbField = (
    <PhotoField id="thumb" label="Photo in the lists" frame="In the lists" ratio={1} ph={thumbPhoto} error={errors.thumb}
      hint={coverPhoto.shown ? "Leave empty to use the cover photo." : undefined} />
  );

  // The card as it will show in the lists, from what has been typed so far; empty fields show what goes there.
  const summary = {
    id: "", slug: "preview", name: card.name || "Conference name", shortName: "", host: card.host || "Host school",
    startDate: isDate(card.start_date) ? card.start_date : null,
    endDate: isDate(card.end_date) && isDate(card.start_date) && card.end_date >= card.start_date ? card.end_date : null,
    venue: card.venue, level: card.level || null, keyDates: [],
    delegationUrl: isUrl(card.delegation_url) ? webUrl(card.delegation_url) : null,
    chairUrl: isUrl(card.chair_url) ? webUrl(card.chair_url) : null,
    delegationOpensAt: card.delegation_opens ? sydneyToIso(card.delegation_opens) : null,
    chairOpensAt: card.chair_opens ? sydneyToIso(card.chair_opens) : null,
    collexRegistration: false, collexApplications: false, isTemplate: false, verified: false,
    cover: coverPhoto.shown, coverPos: coverPhoto.shown ? `${coverPhoto.at[0]}% ${coverPhoto.at[1]}%` : null,
    thumb: thumbPhoto.shown, thumbPos: thumbPhoto.shown ? `${thumbPhoto.at[0]}% ${thumbPhoto.at[1]}%` : null,
  } as ConferenceSummary;

  // A new listing: the bar of steps, then each step, only the open one showing. A step is one card: its fields, and
  // beside them (under them on a phone) the part of the listing they make, drawn live from what has been typed.
  const fieldsIn = (names: string[]) => <div className={s.formGrid}>{names.map((n) => field(fieldNamed(n)))}</div>;
  const part = (title: string, body: React.ReactNode) => <div className={lf.part}><h3 className={lf.partTitle}>{title}</h3>{body}</div>;
  const stepCard = (i: number, body: React.ReactNode, show: React.ReactNode, stick = false) => (
    <Fragment key={WIZ[i].id}>
      {at(i, (
        <section id={WIZ[i].id} className={lf.panel} aria-labelledby={`${WIZ[i].id}-h`}>
          <div className={lf.main}>
            <h2 id={`${WIZ[i].id}-h`} className={lf.title}>{WIZ[i].label}</h2>
            {body}
          </div>
          {/* A picture of the listing, not part of the form: nothing in it can be pressed, tabbed to or read out twice. */}
          <div className={lf.show} data-stick={stick || undefined} inert>
            <div className={lf.showInner}>{show}</div>
          </div>
          {stepNav(i)}
        </section>
      ))}
    </Fragment>
  );
  const wizardSteps = (
    <>
      <div ref={stepsEl} className={lf.stepsTop}><ListSteps steps={WIZ} current={step} furthest={furthest} onGo={goTo} /></div>
      {stepCard(0, (
        <>
          {fieldsIn(CARD_FIELDS)}
          {coverField}
          <details className={lf.more} open={thumbOpen || Boolean(errors.thumb) || Boolean(thumbPhoto.shown)} onToggle={(e) => setThumbOpen(e.currentTarget.open)}>
            <summary>
              A different photo for the calendar
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
            </summary>
            {thumbField}
          </details>
        </>
      ), <CardShow c={summary} />, true)}
      {stepCard(1, (
        <>
          {fieldsIn(CONTACT_FIELDS)}
          {part("Registration links", fieldsIn(LINK_FIELDS))}
        </>
      ), <DetailsShow c={summary} pv={card} />, true)}
      {stepCard(2, (
        <>
          {part("Overview", FIELDS.filter((f) => f.name === "overview").map(field))}
          {part("Key dates", keyDatesBody)}
          {part("Schedule", scheduleBody)}
        </>
      ), <PageShow overview={card.overview} keyDates={toKeyDates(keyDates)} schedule={toSchedule(schedule)} />)}
      {stepCard(3, (
        <>
          {part("Committees", committeesBody)}
          {part("Secretariat", secretariatBody)}
        </>
      ), <PeopleShow committees={toCommittees(committees)} guides={toGuides(committees)} people={toSecretariat(secretariat)} />)}
      {/* Agreed to when it is first sent, so not asked again on every edit. */}
      {stepCard(LAST_STEP, (
        <div className={`field ${lf.send}`}>
          <label className={`check ${errors.publish ? "invalid" : ""}`}>
            <input type="checkbox" name="publish" aria-invalid={Boolean(errors.publish)} aria-describedby={errors.publish ? "publish-err" : undefined} onChange={() => errors.publish && setErrors(({ publish: _, ...rest }) => rest)} />
            <span>I help run this conference or have its organisers&rsquo; permission, and I agree these details, including the contact email, will be public once approved. See the <Link href="/terms" target="_blank">Terms of use</Link>.</span>
          </label>
          {errors.publish && <p key="publish" id="publish-err" className={`t-reveal ${s.error}`}>{errors.publish}</p>}
          {errors.form && <p key={errors.form} className={`t-reveal ${s.error}`}>{errors.form}</p>}
        </div>
      ), <TopShow c={summary} host={card.host} />, true)}
    </>
  );

  // An existing listing: every card at once, as before.
  const editSections = (
    <>
      <Section id="sec-details" title="Details">
        <div className={s.formGrid}>{FIELDS.filter((f) => f.name !== "overview").map(field)}</div>
      </Section>
      <Section id="sec-overview" title="Overview">
        {FIELDS.filter((f) => f.name === "overview").map(field)}
      </Section>
      <Section id="sec-keydates" title="Key dates">{keyDatesBody}</Section>
      <Section id="sec-schedule" title="Schedule">{scheduleBody}</Section>
      <Section id="sec-committees" title="Committees">{committeesBody}</Section>
      <Section id="sec-secretariat" title="Secretariat">{secretariatBody}</Section>
      <Section id="sec-photos" title="Photos">
        {coverField}
        {thumbField}
      </Section>
    </>
  );

  const form = (
    <form key={`${edit?.id ?? "form"}-${rev}`} ref={formEl} className={s.listForm} onSubmit={submit} onInput={changed} onChange={changed} onKeyDown={wizard ? enterGoesOn : undefined} noValidate>
      {wizard ? wizardSteps : editSections}
      {/* In a listing's Edit tab this card stays at the foot of the screen while the form scrolls, so saving is always in reach. */}
      {edit && (
        <div className={lf.bar}>
          <div className={`field ${lf.barInner}`}>
            {warn && (
              <div className={`${s.error} t-reveal`} role="alert" style={{ marginBottom: 8 }}>
                <p>
                  {warn.renames.length > 0 && <>Renaming {warn.renames.map((r) => `${r.from} to ${r.to}`).join(", ")}. </>}
                  {warn.removed.length > 0 && <>Removing {warn.removed.join(", ")}. </>}
                  {warn.moves.length + warn.orphaned > 0 && <>{warn.moves.length + warn.orphaned} {warn.moves.length + warn.orphaned === 1 ? "person is" : "people are"} already placed in {warn.moves.length ? "a renamed or removed committee" : "a removed committee"}. </>}
                  {warn.choices > 0 && <>{warn.choices} {warn.choices === 1 ? "applicant chose" : "applicants chose"} a committee that changes, and their choice stays as they wrote it. </>}
                  {warn.moves.length > 0 && <>Also Update Allocations moves the people in a renamed committee to its new name. Anyone already sent their allocation gets it once more, with the new name, the next time you send allocations.</>}
                </p>
                <div className="actions">
                  {warn.moves.length > 0 && <button type="button" className="button" onClick={() => { confirmed.current = "alloc"; formEl.current?.requestSubmit(); }}>Also Update Allocations</button>}
                  <button type="button" className="button" onClick={() => { confirmed.current = "plain"; formEl.current?.requestSubmit(); }}>Save Anyway</button>
                  <button type="button" className="button" onClick={() => setWarn(null)}>Cancel</button>
                </div>
              </div>
            )}
            {errors.form && <p key={errors.form} className={`t-reveal ${s.error} ${lf.barError}`}>{errors.form}</p>}
            {conflict && <button type="button" className="button block" onClick={() => void reloadForm()}>Reload Listing</button>}
            <span className={lf.status} role="status">{dirty ? "Unsaved changes" : ""}</span>
            <button type="submit" className={`button lg ${lf.save}`} disabled={busy}>
              <span key={String(busy)} className="t-swap">{busy ? "Saving…" : again ? "Send for Review Again" : "Update"}</span>
            </button>
          </div>
        </div>
      )}
    </form>
  );

  // In a listing's workspace: only the form, which the workspace frames.
  if (listing) {
    if (editing === null) return <div className="skelWrap"><FormSkeleton fields={6} width={600} grid /></div>;
    if (!edit) return <div className={board.empty}><Placard /><p className={board.emptyTitle}>This listing can&rsquo;t be edited</p><p className="muted">Only the people who run it can change it.</p></div>;
    return form;
  }

  // On its own, for a new listing: the headline band above every state of the page.
  const band: BandProps = { title: "List a", accent: "conference" };
  const page = (top: BandProps, body: React.ReactNode) => (
    <>
      <PageBand {...top} />
      <div className={auth.body}>{body}</div>
    </>
  );
  // The whole loading state waits a beat before showing, so a session that arrives quickly replaces it unseen.
  if (!ready) return <div className="skelWrap">{page(band, <FormSkeleton fields={6} width={600} grid />)}</div>;
  if (!session) {
    return page(band, <SignInGate title="Log in to" accent="list a conference" text="Listings are sent from a free Collex account, so you can edit yours and see where it stands." />);
  }
  if (sent) {
    return (
      <div className={`${auth.body} ${lf.sentWrap}`}>
        <NoticePanel as="h1" title="Sent for review" role="status" actions={<>
          <Link href="/listings" className="button lg">See Its Status</Link>
          <button className="button secondary lg" onClick={() => { setSent(false); setStarted(false); setPv(EMPTY_PV); setThumbOpen(false); setStep(0); setFurthest(0); setDir(undefined); setCommittees([]); setStray([]); setSecretariat(secretariatRows()); setRoles([]); setKeyDates(keyDateRows()); setSchedule([]); }}>List another</button>
        </>}>
          <ol className={`t-stagger ${s.next} ${lf.noticeList}`}>
            {["The Collex team reviews it.", "Once approved, it gets its own page and joins the calendar.", "Its status shows on Your conferences the whole time."].map((line, i) => (
              <li key={line} style={{ "--i": i } as React.CSSProperties}>{line}</li>
            ))}
          </ol>
        </NoticePanel>
      </div>
    );
  }
  const start = () => {
    setStarted(true);
    // The first step's title takes the focus once it is on the page.
    requestAnimationFrame(() => {
      const title = document.getElementById(`${WIZ[0].id}-h`);
      title?.setAttribute("tabindex", "-1");
      title?.focus({ preventScroll: true });
    });
  };
  return (
    <>
      <PageBand {...band} />
      {started ? <div className={lf.wiz}>{form}</div> : (
        // The start card, alone in the middle of the page: what the steps cover, then the one button that begins them.
        <div className={lf.startWrap}>
          <NoticePanel title="List your conference" actions={<button type="button" className="button lg block" onClick={start}>List Your Conference</button>}>
            <ol className={lf.parts}>
              {WIZ.map((w, i) => (
                <li key={w.id}>
                  <span className={lf.partNum} aria-hidden="true">{i + 1}</span>
                  <span><strong>{w.label}</strong> <span className={lf.partWhat}>{w.what}</span></span>
                </li>
              ))}
            </ol>
          </NoticePanel>
        </div>
      )}
      {toast.node}
    </>
  );
}

// The shared Notice panel (globe, title, actions), with room between the title and the buttons for a short list. Takes the
// look from Notice.module.css, so it follows whatever the sign-in gates and empty states do.
function NoticePanel({ title, as: H = "h2", role, actions, children }: { title: string; as?: "h1" | "h2"; role?: string; actions: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`t-reveal ${n.gate}`} aria-label={title} role={role}>
      <Globe />
      <H className={n.title}>{title}</H>
      {children}
      <div className={`btnStack ${n.actions}`}>{actions}</div>
    </section>
  );
}

/** Live listings running on any day from first to last, except the one being edited. */
function clashing(list: ConferenceSummary[], first: string, last: string, except?: string) {
  return list.filter((c) => c.id !== except && c.startDate && c.startDate <= last && (c.endDate ?? c.startDate) >= first);
}

// Polite, not blocking: it names the clash so the organiser can decide. Always in the page, so screen readers hear it appear.
function ClashNote({ clashes }: { clashes: ConferenceSummary[] }) {
  return (
    <>
      {/* Out of the layout, so an empty one adds no gap; it makes screen readers announce the note when it appears. */}
      <div className="sr-only" role="status">{clashes.length > 0 ? `Heads up: ${clashes.length === 1 ? "another conference runs" : `${clashes.length} conferences run`} on these dates.` : ""}</div>
      {clashes.length > 0 && (
        <div key={clashes.map((c) => c.id).join()} className={`t-reveal ${s.wide} ${s.clash}`}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2.2l6.2 11H1.8z" /><path d="M8 6.5v3M8 11.6v.1" /></svg>
          <p>
            {clashes.length === 1 ? <>Heads up: <Link href={`/conferences/${clashes[0].slug}`} className="link" target="_blank">{clashes[0].name}</Link> runs on {formatRange(clashes[0])}.</>
              : <>Heads up: {clashes.length} conferences run on these dates: {clashes.map((c, i) => <span key={c.id}>{i > 0 && (i === clashes.length - 1 ? " and " : ", ")}<Link href={`/conferences/${c.slug}`} className="link" target="_blank">{c.name}</Link></span>)}.</>}
            {" "}You can still list on these dates.
          </p>
        </div>
      )}
    </>
  );
}

// The previews beside the steps. Each draws the part of the listing its step fills in, with the classes the lists and the
// conference page use, so it looks the way it will once it's live. Empty fields show what the page shows for them.

// "13:05" → "1:05 pm", as the conference page writes it.
function clock(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

// The schedule as the page orders it: by day, then time, split by day only when it runs over more than one.
function scheduleGroups(items: ScheduleItem[]) {
  const sorted = [...items].sort((a, b) => (a.day ?? "").localeCompare(b.day ?? "") || a.time.localeCompare(b.time));
  const days = new Set(sorted.flatMap((x) => (x.day ? [x.day] : [])));
  if (days.size < 2) return [{ day: null as string | null, items: sorted }];
  const groups: { day: string | null; items: ScheduleItem[] }[] = [];
  for (const x of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.day === x.day) last.items.push(x);
    else groups.push({ day: x.day, items: [x] });
  }
  return groups;
}

const initials = (name: string) => (name === NA ? "" : name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase());

// Where the picture beside a step will be seen, over it.
const Where = ({ children }: { children: React.ReactNode }) => <p className={lf.where}>{children}</p>;
// A section of the page with nothing in it yet, as a quiet line rather than the page's full empty panel.
const NoneYet = ({ what }: { what: string }) => <p className={lf.none}>No {what} yet</p>;

// The card: in the lists, and the smaller row the calendar shows (with the square photo, when there is one).
function CardShow({ c }: { c: ConferenceSummary }) {
  return (
    <>
      <Where>In the lists</Where>
      <div className={lf.card}><ConferenceCard c={c} today={todayInSydney()} /></div>
      <Where>In the calendar</Where>
      <div className={`panel ${lf.row}`}>
        <Thumb c={{ ...c, slug: "preview-row" }} size="sm" />
        <span className={lf.rowText}>
          <strong>{c.name}</strong>
          <span>{formatRange(c)}</span>
        </span>
      </div>
    </>
  );
}

// One of the page's Register and Apply cards: shut, and saying when it opens, until its link is in and its time has come.
function ApplyShow({ title, url, at, cta, what }: { title: string; url: string | null; at: string | null; cta: string; what: string }) {
  const state = useOpen(at);
  const open = Boolean(url) && state === "open";
  const waiting = Boolean(url && at) && state === "closed";
  return (
    <div className={s.applyOption}>
      <div>
        <p className={s.applyTitle}>{title}</p>
        <span className={s.applyStatus} data-open={open} />
      </div>
      <p className={lf.applyNote}>{open ? `${what} open` : waiting ? `Opens ${whenOpens(at!)}` : url ? "" : "No link yet"}</p>
      <span className={`button ${s.applyBtn}`} data-closed={!open || undefined}>{cta} &rarr;</span>
    </div>
  );
}

// The details: the page's three buttons, then its At a glance facts.
function DetailsShow({ c, pv }: { c: ConferenceSummary; pv: Pv }) {
  const facts: [string, string][] = [
    ["Dates", formatRange(c)], ["Host school", shown(pv.host)], ["Venue", shown(pv.venue)], ["Level", shown(pv.level)],
    ["Delegate fee", shown(feeText(pv.fee))], ["Contact", shown(pv.contact)],
  ];
  return (
    <>
      <Where>On your page</Where>
      <div className={lf.apply}>
        <ApplyShow title="Register a delegation" url={c.delegationUrl ?? null} at={c.delegationOpensAt ?? null} cta="Register" what="Registration" />
        <div className={s.applyOption} data-kind="interest">
          <div><p className={s.applyTitle}>Express interest</p><span className={s.applyStatus} data-open="true" /></div>
          <p className={lf.applyNote}>{isUrl(pv.interest_url) ? "Opens your form" : "Collected on Collex"}</p>
          <span className={`button ${s.applyBtn}`}>{isUrl(pv.interest_url) ? "Express Interest" : "Send Interest"} &rarr;</span>
        </div>
        <ApplyShow title="Apply to chair" url={c.chairUrl ?? null} at={c.chairOpensAt ?? null} cta="Apply" what="Applications" />
      </div>
      <dl className={`panel ${lf.facts}`}>
        {facts.map(([k, v]) => <div key={k} className={s.fact}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </>
  );
}

// The page's Overview, Key dates and Schedule sections.
function PageShow({ overview, keyDates, schedule }: { overview: string; keyDates: { label: string; date: string }[]; schedule: ScheduleItem[] }) {
  return (
    <>
      <Where>On your page</Where>
      <div className={lf.sheet}>
        <section>
          <h3 className={s.h2}>Overview</h3>
          <p className={lf.overview}>{shown(overview)}</p>
        </section>
        <section>
          <h3 className={s.h2}>Key dates</h3>
          {keyDates.length === 0 ? <NoneYet what="key dates" /> : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th scope="col">What</th><th scope="col" className={s.right}>When</th></tr></thead>
                <tbody>{keyDates.map((k, i) => <tr key={i}><td>{k.label}</td><td className={s.right}>{formatDate(k.date)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
        <section>
          <h3 className={s.h2}>Schedule</h3>
          {schedule.length === 0 ? <NoneYet what="schedule" /> : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Where</th></tr></thead>
                {scheduleGroups(schedule).map((g, i) => (
                  <tbody key={g.day ?? `none-${i}`}>
                    {g.day && <tr><th scope="rowgroup" colSpan={3} className={s.scheduleDay}>{formatDate(g.day)}</th></tr>}
                    {g.items.map((x, j) => <tr key={j}><td className={s.scheduleTime}>{x.time ? clock(x.time) : ""}</td><td>{x.title}</td><td>{x.place}</td></tr>)}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

// The page's Committees table and Secretariat.
function PeopleShow({ committees, guides, people }: { committees: Committee[]; guides: Conference["guides"]; people: { role: string; name: string; photo?: string }[] }) {
  const guideOf = (name: string) => guides.some((g) => g.committee === name && g.url);
  return (
    <>
      <Where>On your page</Where>
      <div className={lf.sheet}>
        <section>
          <h3 className={s.h2}>Committees</h3>
          {committees.length === 0 ? <NoneYet what="committees" /> : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th scope="col">Committee</th><th scope="col">Topic</th><th scope="col" className={s.right}>Guide</th></tr></thead>
                <tbody>
                  {committees.map((x, i) => (
                    <tr key={i}>
                      <td>{x.name}</td>
                      <td>
                        {shown(x.topic)}
                        {/* The page's Level and Chairs columns, folded under the topic to fit beside the fields. */}
                        {[x.level, x.chairs].some((v) => v && v !== NA) && <small className={lf.cell}>{[x.level, x.chairs].filter((v) => v && v !== NA).join(" · ")}</small>}
                      </td>
                      <td className={s.right}>{guideOf(x.name) ? <span className="link">Download</span> : <span className="muted">Not released</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section>
          <h3 className={s.h2}>Secretariat</h3>
          {people.length === 0 ? <NoneYet what="secretariat" /> : (
            <div className={`${s.people} ${lf.people}`}>
              {people.map((p, i) => (
                <div key={i} className={`panel ${s.person}`}>
                  <span className={s.avatar} aria-hidden="true">
                    {p.photo ? <Photo src={p.photo} alt="" width={36} height={36} sizes="36px" /> : initials(p.name)}
                  </span>
                  <span>{shown(p.name)}<small>{p.role}</small></span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

// The top of the page it's sending: the cover, the name, and when, who and where.
function TopShow({ c, host }: { c: ConferenceSummary; host: string }) {
  return (
    <>
      <Where>The top of your page</Where>
      <div className={lf.top}>
        <div className={`${s.cover} ${lf.cover}`}>
          {c.cover
            ? <Photo src={c.cover} alt="" className={s.coverImg} fill sizes="440px" style={c.coverPos ? { objectPosition: c.coverPos } : undefined} />
            : <span className={`serif ${s.coverMark} ${lf.coverMark}`} aria-hidden="true">{monogram(c)}</span>}
        </div>
        <p className={lf.topTitle}>{c.name}</p>
        <ul className={`${s.confMeta} ${lf.topMeta}`}>
          <li>{META_ICONS.date}{formatRange(c)}</li>
          <li>{META_ICONS.host}{host ? `Hosted by ${host}` : "Host to be announced"}</li>
          <li>{META_ICONS.venue}{shown(c.venue)}</li>
        </ul>
      </div>
    </>
  );
}
