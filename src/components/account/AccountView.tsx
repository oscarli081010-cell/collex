"use client";

// The account page (Profile, Conferences, Settings), as redesigned. It is styled by the redesign's shared components,
// which apply only inside the page's data-ui="account" element (src/app/scoped-ui.css), and by its own modules here.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cloneElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { uploadPhoto } from "@/lib/photo";
import { supabase } from "@/lib/supabase";
import { applyTheme, THEMES, type Theme } from "@/lib/theme";
import { useAuth } from "../AuthProvider";
import PageBand from "./PageBand";
import SchoolPicker from "./SchoolPicker";
import { FormSkeleton } from "./Skeleton";
import ConferencesTab from "./AccountSections";
import { ICONS } from "../IconButton";
import PanelTabs from "./PanelTabs";
import { usePill } from "../usePill";
import { useToast } from "./useToast";
import { AccountNav, AccountSettings, WeeklyEmail } from "./AccountSections";
import s from "./auth.module.css";

const friendly = (msg: string) =>
  /invalid login/i.test(msg) ? "Wrong email or password."
  : /not confirmed/i.test(msg) ? "Confirm your email first. We can send the link again."
  : /rate limit|too many/i.test(msg) ? "Too many tries. Wait a minute, then try again."
  : /password.*(6|8|characters)/i.test(msg) ? "Use at least 8 characters for your password."
  : msg;


// A Gate page's heading: the serif title and one muted line, at the top of the centred column.
function Gate({ title, lead, children }: { title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={s.form}>
      <header className={s.head}>
        <h1 className={s.title}>{title}</h1>
        {lead && <p className={s.lead}>{lead}</p>}
      </header>
      {children}
    </div>
  );
}

// After a failed submit, focus goes to the first field that is marked invalid, so a keyboard or screen reader user lands on the problem.
// (Waits a frame so the error has been drawn first.)
const focusFirstInvalid = (form: HTMLFormElement | null) =>
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

// A setting row on the account page: the name at the left, the field at the right (over it on a phone), the error
// under it. The field gets its label by id, and its error is tied to it the same way as in Field.
function SetField({ label, children, error }: { label: string; children: React.ReactElement; error?: string }) {
  const id = useId();
  return (
    <div className={`${s.set} ${error ? s.invalid : ""}`}>
      <label htmlFor={id} className={s.setName}>{label}</label>
      <div className={s.setValue}>
        {cloneElement(children as React.ReactElement<Record<string, unknown>>, { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-err` : undefined })}
      </div>
      {error && <small key="e" id={`${id}-err`} className={`t-reveal fieldError ${s.setError}`}>{error}</small>}
    </div>
  );
}

// aria-label keeps the Show button's text out of the field's name, since the surrounding <label> also wraps the button.
function Password({ name, autoComplete, onChange, label = "Password", ...aria }: { name: string; autoComplete: string; onChange?: () => void; label?: string; id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className={s.pw}>
      <input {...aria} name={name} type={show ? "text" : "password"} className="control" aria-label={label} autoComplete={autoComplete} minLength={8} onChange={onChange} />
      <button type="button" className={s.pwToggle} onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>
        <span key={String(show)} className="t-swap">{show ? "Hide" : "Show"}</span>
      </button>
    </span>
  );
}

const THEME_ICONS: Record<Theme, React.ReactNode> = {
  light: <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>,
  dark: <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 9.8A5.8 5.8 0 016.2 2.5a5.8 5.8 0 107.3 7.3z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>,
  system: <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M5.5 14h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>,
};

// Light / Dark / System on a sliding control. Applies instantly and saves to the account.
function ThemePicker({ userId, initial, onSaved }: { userId: string; initial: Theme; onSaved: (ok: boolean) => void }) {
  const [value, setValue] = useState<Theme>(initial);
  const box = useRef<HTMLDivElement>(null);
  const pill = usePill(box, '[aria-checked="true"]', value);
  useEffect(() => setValue(initial), [initial]);

  const pick = async (t: Theme) => {
    if (t === value) return;
    setValue(t);
    applyTheme(t);
    const { error } = await supabase!.from("profiles").update({ theme: t }).eq("id", userId);
    onSaved(!error);
  };

  return (
    <div ref={box} className="seg" role="radiogroup" aria-label="Theme">
      <span ref={pill} className="t-pill segThumb" aria-hidden="true" />
      {THEMES.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={value === t} onClick={() => pick(t)} className="segBtn">
          {THEME_ICONS[t]}{t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </div>
  );
}

const tabIcon = (d: React.ReactNode) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;

type AccountTab = "profile" | "conferences" | "settings";
const ACCOUNT_TABS: { id: AccountTab; label: string; icon: React.ReactNode }[] = [
  { id: "profile", label: "Profile", icon: tabIcon(<><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>) },
  { id: "conferences", label: "Conferences", icon: tabIcon(<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M3 10h18M8 2v4M16 2v4" /></>) },
  { id: "settings", label: "Settings", icon: tabIcon(<><path d="M10 5H3M12 19H3M14 3v4M16 17v4M21 12h-9M21 19h-5M21 5h-7M8 10v4M8 12H3" /></>) },
];
// The open tab lives in the address (#conferences, #settings); Profile has none.
const tabOf = (hash: string): AccountTab => (hash === "#conferences" ? "conferences" : hash === "#settings" ? "settings" : "profile");

// Profile / Conferences / Settings on the sliding control. A badge on Conferences means an invite is waiting.
export function AccountTabs({ tab, setTab, invites = 0 }: { tab: AccountTab; setTab: (t: AccountTab) => void; invites?: number }) {
  const tabs = ACCOUNT_TABS.map((a) => (a.id === "conferences" ? { ...a, badge: invites, badgeNote: `${invites} ${invites === 1 ? "invite" : "invites"} waiting` } : a));
  return <PanelTabs tabs={tabs} tab={tab} setTab={setTab} label="Account" idPrefix="account" />;
}

// The account picture, with the name and email beside it. Hover (or focus) the picture to change it; on a touch screen
// the camera is always showing. With a photo set, "Remove photo" sits beside it: the first press asks again, the second
// goes back to the initials.
export function AvatarEditor({ userId, url, initials, name, email, onChange, onError }: { userId: string; url: string | null; initials: string; name?: string; email?: string; onChange: (url: string | null) => Promise<void>; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const remove = async () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    setBusy(true);
    await onChange(null);
    setBusy(false);
  };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    const res = await uploadPhoto(file, userId);
    if ("error" in res) onError(res.error); else await onChange(res.url);
    setBusy(false);
  };
  return (
    <div className={s.avatarBox}>
    <label className={s.avatarEdit} data-busy={busy || undefined}>
      <span className={s.avatar} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- the account photo */}
        {url ? <img src={url} alt="" /> : initials}
      </span>
      <span className={s.avatarCover} aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5h2.2L6 4.5h6l1.3 2h2.2v7h-13z" /><circle cx="9" cy="9.8" r="2.4" /></svg>
        <span>{busy ? "Saving" : "Change"}</span>
      </span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} aria-label="Change your profile picture"
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
    <div className={s.avatarText}>
      {name && <span>{name}</span>}
      {email && <small>{email}</small>}
      {url && (
        <button type="button" className={`${s.textBtn} ${s.avatarRemove}`} data-armed={armed || undefined} disabled={busy} onClick={() => void remove()} onBlur={() => setArmed(false)}>
          {armed ? "Press again to remove" : "Remove photo"}
        </button>
      )}
    </div>
    </div>
  );
}

export function AccountView() {
  const { ready, session, profile, recovering, refresh } = useAuth();
  const router = useRouter();
  const { say, node } = useToast();
  const [busy, setBusy] = useState("");
  const [fieldErr, setFieldErr] = useState<{ name?: string; password?: string }>({});
  const pwRef = useRef<HTMLFormElement>(null);
  const [counts, setCounts] = useState<{ listings: number | null; following: number | null }>({ listings: null, following: null });
  const [invites, setInvites] = useState(0);
  // The open tab lives in the address (#conferences), so a refresh or a link from elsewhere lands on the right one.
  const [tab, setTab] = useState<AccountTab>("profile");
  useEffect(() => {
    const read = () => setTab(tabOf(location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => { window.removeEventListener("hashchange", read); };
  }, []);
  const choose = useCallback((t: AccountTab) => {
    setTab(t);
    history.replaceState(history.state, "", location.pathname + (t === "profile" ? "" : `#${t}`));
  }, []);

  // Arriving from a password-reset email: the password form is under Settings, so go there.
  useEffect(() => {
    if (!recovering) return;
    setTab("settings");
    requestAnimationFrame(() => pwRef.current?.querySelector("input")?.focus());
  }, [recovering]);
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid || !supabase) return;
    supabase.from("follows").select("conference_id", { count: "exact", head: true })
      .then(({ count }) => setCounts((c) => ({ ...c, following: count ?? 0 })));
  }, [uid]);
  const onListings = useCallback((n: number) => setCounts((c) => ({ ...c, listings: n })), []);

  if (!ready) return <FormSkeleton fields={3} width={640} />;
  if (!session || !supabase) {
    return (
      <div className={s.gateIn}>
        <Gate title="Your account" lead="Log in to see your account.">
          <div className="btnStack one">
            <Link href="/login" className="button block lg">Log In</Link>
            <Link href="/signup" className="button secondary block lg">Create an Account</Link>
          </div>
        </Gate>
      </div>
    );
  }

  const name = profile?.full_name || session.user.email!;
  const initials = name.split(/[\s@]/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (!String(f.get("name") ?? "").trim()) { setFieldErr({ name: "Add your name." }); return focusFirstInvalid(form); }
    setFieldErr({});
    setBusy("profile");
    const { error } = await supabase!.from("profiles")
      .update({ full_name: String(f.get("name")).trim(), school: String(f.get("school")).trim() })
      .eq("id", session!.user.id);
    setBusy("");
    if (error) return say("Couldn't save. Try again.");
    await refresh();
    say("Saved");
  }

  async function savePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const pw = String(new FormData(form).get("password") ?? "");
    if (pw.length < 8) { setFieldErr({ password: "Use at least 8 characters." }); return focusFirstInvalid(form); }
    setFieldErr({});
    setBusy("password");
    const { error } = await supabase!.auth.updateUser({ password: pw });
    setBusy("");
    if (error) return say(friendly(error.message));
    form.reset();
    say("Password updated");
  }

  async function signOut() {
    await supabase!.auth.signOut();
    delete document.documentElement.dataset.auth;
    // Committees kept in this browser for working without a connection go when the person logs out.
    try { for (const k of Object.keys(localStorage)) if (k.startsWith("collex:chamber:") || k === "collex:chambers:kept") localStorage.removeItem(k); } catch { /* storage blocked */ }
    router.push("/");
  }

  return (
    <>
    <PageBand
      title="Your account"
      lead={<><strong className={s.strong}>{name}</strong>{profile?.school ? ` · ${profile.school}` : ""}</>}
      figures={[
        { label: "Running", value: counts.listings === null ? "–" : String(counts.listings) },
        { label: "Following", value: counts.following === null ? "–" : String(counts.following) },
      ]}
      aside={<button className="button secondary" onClick={signOut}>{ICONS.leave}Log Out</button>}
    />
    <div className={s.account}>
      {recovering && (
        <p className={s.notice}>Set a new password below to finish resetting it.</p>
      )}
      <div className={s.tabsWrap}><AccountTabs tab={tab} setTab={choose} invites={invites} /></div>
    </div>
    <div className={s.work}>
    <AccountNav tab={tab} />
    <div className={s.account}>

      {/* All three stay mounted, so the counts above are right and a half-typed form survives a trip to another tab.
          Each panel's entrance replays whenever it is shown again. */}
      <div id="account-panel-profile" role="tabpanel" aria-labelledby="account-tab-profile" hidden={tab !== "profile"} className={`t-stagger ${s.panelStack}`}>
        <form id="account-profile" noValidate className="panel" onSubmit={saveProfile} style={{ "--i": 0 } as React.CSSProperties} aria-label="Profile">
          <div className={s.profileHead}>
            <AvatarEditor userId={session.user.id} url={profile?.avatar_url ?? null} initials={initials} name={profile?.full_name || undefined} email={session.user.email}
              onChange={async (url) => {
                const old = profile?.avatar_url ?? null;
                const { error } = await supabase!.from("profiles").update({ avatar_url: url }).eq("id", session.user.id);
                if (error) return say(url ? "Couldn't save the photo. Try again." : "Couldn't remove the photo. Try again.");
                // The old picture's file goes too, when it is one this account uploaded (photos/<your id>/...).
                const mine = old?.split("/storage/v1/object/public/photos/")[1];
                if (mine?.startsWith(`${session.user.id}/`) && old !== url) void supabase!.storage.from("photos").remove([decodeURIComponent(mine)]);
                await refresh();
                say(url ? "Photo updated" : "Photo removed");
              }} onError={say} />
          </div>
          <SetField label="Full name" error={fieldErr.name}><input name="name" className="control" maxLength={120} autoComplete="name" placeholder="Your name" defaultValue={profile?.full_name ?? ""} key={profile?.full_name} onChange={() => fieldErr.name && setFieldErr({})} /></SetField>
          <SetField label="School or university"><SchoolPicker defaultValue={profile?.school ?? ""} /></SetField>
          <div className={s.foot}>
            <button className="button" disabled={busy === "profile"}>
              <span key={String(busy === "profile")} className="t-swap">{busy === "profile" ? "Saving…" : "Save Profile"}</span>
            </button>
          </div>
        </form>
      </div>

      <div id="account-panel-conferences" role="tabpanel" aria-labelledby="account-tab-conferences" hidden={tab !== "conferences"} className={`t-stagger ${s.panelStack}`}>
        <ConferencesTab userId={session.user.id} onListings={onListings} onInvites={setInvites} />
      </div>

      <div id="account-panel-settings" role="tabpanel" aria-labelledby="account-tab-settings" hidden={tab !== "settings"} className={`t-stagger ${s.panelStack}`}>
        <form id="account-password" ref={pwRef} noValidate className={`panel ${recovering ? s.highlight : ""}`} onSubmit={savePassword} style={{ "--i": 0 } as React.CSSProperties}>
          <div className="panelHead"><h2>Password</h2></div>
          <SetField label="New password" error={fieldErr.password}><Password name="password" label="New password" autoComplete="new-password" onChange={() => fieldErr.password && setFieldErr({})} /></SetField>
          <div className={s.foot}>
            <p className={s.footnote}>At least 8 characters.</p>
            <button className="button" disabled={busy === "password"}>
              <span key={String(busy === "password")} className="t-swap">{busy === "password" ? "Updating…" : "Update Password"}</span>
            </button>
          </div>
        </form>

        <section id="account-preferences" className="panel" style={{ "--i": 1 } as React.CSSProperties} aria-labelledby="preferences-h">
          <div className="panelHead"><h2 id="preferences-h">Preferences</h2></div>
          <div id="account-appearance" className={s.set}>
            <span className={s.setName} id="theme-name">Theme<small className={s.setNote}>System follows your device.</small></span>
            <div className={`${s.setEnd} ${s.setWide}`}>
              <ThemePicker userId={session.user.id} initial={profile?.theme ?? "light"} onSaved={(ok) => { if (!ok) say("Couldn't save that. It still applies on this device."); }} />
            </div>
          </div>
          <WeeklyEmail userId={session.user.id} />
        </section>
        <AccountSettings userId={session.user.id} />
      </div>
      {node}
    </div>
    </div>
    </>
  );
}
