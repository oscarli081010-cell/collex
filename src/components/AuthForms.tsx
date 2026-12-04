"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { cloneElement, isValidElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { googleEnabled } from "@/lib/authProviders";
import { uploadPhoto } from "@/lib/photo";
import { supabase } from "@/lib/supabase";
import { applyTheme, THEMES, type Theme } from "@/lib/theme";
import { useAuth } from "./AuthProvider";
import CodeInput from "./CodeInput";
import PageBand, { type BandProps } from "./PageBand";
import SignInGate from "./SignInGate";
import SchoolPicker from "./SchoolPicker";
import { FormSkeleton } from "./Skeleton";
import ConferencesTab from "./AccountSections";
import { ICONS } from "./IconButton";
import PanelTabs from "./PanelTabs";
import { usePill } from "./usePill";
import { useToast } from "./useToast";
import { AccountNav, AccountSettings } from "./AccountSections";
import h from "./Hub.module.css";
import s from "@/app/auth.module.css";

const friendly = (msg: string) =>
  /invalid login/i.test(msg) ? "Wrong email or password."
  : /not confirmed/i.test(msg) ? "Confirm your email first. We can send the link again."
  : /rate limit|too many/i.test(msg) ? "Too many tries. Wait a minute, then try again."
  : /password.*(6|8|characters)/i.test(msg) ? "Use at least 8 characters for your password."
  : msg;

const origin = () => window.location.origin;
/** Where to go after logging in or signing up: a page on this site named in ?next= (a join link, say), or the account page. */
const nextPage = () => {
  if (typeof window === "undefined") return "/account";
  const n = new URLSearchParams(window.location.search).get("next");
  if (!n || !n.startsWith("/")) return "/account";
  // Resolved the way the browser will resolve it, so nothing that parses as another site gets through.
  try { const u = new URL(n, window.location.origin); return u.origin === window.location.origin ? u.pathname + u.search + u.hash : "/account"; } catch { return "/account"; }
};
/** A link to the other auth page that carries ?next= along (read after the page loads, so the server and browser agree). */
function NextLink({ path, className, children }: { path: string; className: string; children: React.ReactNode }) {
  const [href, setHref] = useState(path);
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    if (n) setHref(`${path}?next=${encodeURIComponent(n)}`);
  }, [path]);
  return <Link href={href} className={className}>{children}</Link>;
}

// The page's headline band, with the page's content centred underneath.
function Banded({ band, children }: { band: BandProps; children: React.ReactNode }) {
  return (
    <>
      <PageBand {...band} />
      <div className={s.body}>{children}</div>
    </>
  );
}

function NotReady() {
  return supabase ? null : <p className={s.notice}>Accounts are being switched on. Sign-up opens shortly.</p>;
}

// After a failed submit, focus goes to the first field that is marked invalid, so a keyboard or screen reader user lands on the problem.
// (Waits a frame so the error has been drawn first.)
const focusFirstInvalid = (form: HTMLFormElement | null) =>
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

const SENDER = "hello@collex.au"; // where the sign-up and password emails come from (supabase/functions/mailer)

// A labelled field. A plain input (or the Password box) gets its label by id, and its error and hint are tied to it with
// aria-describedby and aria-invalid; the error sits outside the label so the field's name stays just its label.
function Field({ label, children, error, hint }: { label: string; children: React.ReactNode; error?: string; hint?: string }) {
  const id = useId();
  const note = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  const tie = isValidElement<Record<string, unknown>>(children) && (children.type === "input" || children.type === Password);
  if (!tie) {
    // Something with its own inner control (the school picker): the label wraps it, as before.
    return (
      <label className={`field ${error ? s.invalid : ""}`}>
        <span>{label}</span>
        {children}
        {error ? <small key="e" role="alert" className={`t-reveal ${s.error}`}>{error}</small> : hint && <small>{hint}</small>}
      </label>
    );
  }
  return (
    <div className={`field ${error ? s.invalid : ""}`}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children as React.ReactElement<Record<string, unknown>>, { id, "aria-invalid": error ? true : undefined, "aria-describedby": note })}
      {error ? <small key="e" id={`${id}-err`} className={`t-reveal ${s.error}`}>{error}</small> : hint && <small id={`${id}-hint`}>{hint}</small>}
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
    <div ref={box} className={s.seg} role="radiogroup" aria-label="Appearance">
      <span ref={pill} className={`t-pill ${s.segPill}`} aria-hidden="true" />
      {THEMES.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={value === t} onClick={() => pick(t)} className={s.segIcon}>
          {THEME_ICONS[t]}{t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </div>
  );
}

/** When a form gives way to its next step (the code to type, the reset form), the page goes back to the top so the new
 *  step is in view, not left above where the button was pressed. */
function useBackToTop(key: unknown) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current && key === undefined) { first.current = false; return; }
    first.current = false;
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [key]);
}

function Sent({ email, kind, onBack }: { email: string; kind: "signup" | "reset"; onBack: () => void }) {
  useBackToTop("sent");
  const { say, node } = useToast();
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState(0);
  // The same email carries a link and a 6-digit code; the code confirms the account without leaving this tab.
  const verify = async (token: string) => {
    if (!supabase) return;
    setChecking(true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    setChecking(false);
    if (!error && navigator.vibrate && matchMedia("(pointer: coarse)").matches) navigator.vibrate(12); // a light tap on phones
    if (error) {
      setWrong((n) => n + 1);
      return say(/expired/i.test(error.message) ? "That code has expired. Send a new one." : "That code isn't right. Try again.");
    }
    router.push(nextPage());
  };
  const resend = async () => {
    if (!supabase) return;
    const { error } = kind === "signup"
      ? await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${origin()}/account` } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/account` });
    say(error ? friendly(error.message) : "Sent again");
  };
  return (
    <Banded band={{
      title: "Check your", accent: "email",
    }}>
    <div className={`t-reveal ${s.sent}`} role="status">
      <p className={s.sentTo}>We sent a link to <strong className={s.strong}>{email}</strong>. <span className={s.oneLine}>{kind === "signup" ? "Open it, or type the 6-digit code from the email here." : "Open it to set a new password."}</span></p>
      {kind === "signup" && (
        <div className={s.code}>
          <CodeInput onComplete={verify} errors={wrong} disabled={checking} />
          <small key={String(checking)} className="t-swap muted">{checking ? "Checking…" : "The code works for an hour."}</small>
        </div>
      )}
      <p className={s.spam}>Not there? Check your spam folder. It comes from {SENDER}.{kind === "signup" && <> If you already have an account, <NextLink path="/login" className="link">log in</NextLink> instead.</>}</p>
      <div className="btnStack one">
        <button className="button secondary lg" onClick={resend}>Send It Again</button>
        <button className="button secondary lg" onClick={onBack}>Use a Different Email</button>
      </div>
      {node}
    </div>
    </Banded>
  );
}

// "Continue with Google", shown only once Supabase confirms Google sign-in is on. Until then (and whenever it is off)
// it renders nothing at all, so the form does not move. Google sends people back to the same page they would reach
// after a password login. It sits under the form's own button, after an "or" rule; the forms pass their agreement line
// as the note under it.
let googleKnown: boolean | null = null; // once the answer is in, the next page knows it from the start
function GoogleSignIn({ onError, children }: { onError: (message: string) => void; children?: React.ReactNode }) {
  const [on, setOn] = useState<boolean | null>(googleKnown);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    googleEnabled().then((v) => { googleKnown = v; if (alive) setOn(v); });
    // Coming back with the browser's Back button restores this page as it was, button disabled; undo that.
    const restored = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", restored);
    return () => { alive = false; window.removeEventListener("pageshow", restored); };
  }, []);
  if (on === false || !supabase) return null;

  const go = async () => {
    setBusy(true);
    const { error } = await supabase!.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin()}${nextPage()}` } });
    if (error) { setBusy(false); onError(friendly(error.message)); }
  };
  // Until Supabase has answered, the block is there but unseen (same markup, so the same height), and the form below
  // doesn't move when the button appears. If Google turns out to be off it goes away.
  const pending = on === null;
  return (
    <div className={s.oauth} style={pending ? { visibility: "hidden" } : undefined} aria-hidden={pending || undefined} inert={pending}>
      <div className={s.or} role="separator"><span>or</span></div>
      <button type="button" className="button secondary lg" onClick={go} disabled={busy}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 01-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.87 2.7-6.62z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.96v2.34A9 9 0 009 18z" />
          <path fill="#FBBC05" d="M3.95 10.7A5.41 5.41 0 013.67 9c0-.59.1-1.17.28-1.7V4.96H.96A9 9 0 000 9c0 1.45.35 2.82.96 4.04l2.99-2.34z" />
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58A9 9 0 009 0 9 9 0 00.96 4.96L3.95 7.3C4.66 5.17 6.65 3.58 9 3.58z" />
        </svg>
        <span key={String(busy)} className="t-swap">{busy ? "Opening Google…" : "Continue with Google"}</span>
      </button>
      {children}
    </div>
  );
}

export function SignupForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const clear = (k: string) => () => errors[k] && setErrors(({ [k]: _, ...r }) => r);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const found: Record<string, string> = {};
    if (!v("name")) found.name = "Add your name.";
    if (!/^\S+@\S+\.\S+$/.test(v("email"))) found.email = "Add a valid email.";
    if (String(f.get("password") ?? "").length < 8) found.password = "Use at least 8 characters.";
    if (!f.get("agree")) found.agree = "Tick the box to agree before creating an account.";
    setErrors(found);
    if (Object.keys(found).length) return focusFirstInvalid(form);

    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: v("email"),
      password: String(f.get("password")),
      options: { data: { full_name: v("name"), school: v("school") }, emailRedirectTo: `${origin()}/account` },
    });
    setBusy(false);
    if (error) return setErrors({ form: friendly(error.message) });
    // Supabase hides whether an email is taken (an existing account comes back with no identities), and so does this
    // page: both get the same "check your email" screen, so nobody can test which emails have an account.
    setSent(v("email"));
  }

  if (sent) return <Sent email={sent} kind="signup" onBack={() => setSent(null)} />;

  return (
    <Banded band={{ title: "Create your", accent: "account" }}>
    <form key="form" className={`t-reveal ${s.form}`} onSubmit={submit} noValidate>
      <NotReady />
      <Field label="Full name" error={errors.name}><input name="name" className="control" maxLength={120} autoComplete="name" onChange={clear("name")} /></Field>
      <Field label="School or University" hint="Optional"><SchoolPicker /></Field>
      <Field label="Email" error={errors.email}><input name="email" type="email" className="control" autoComplete="email" onChange={clear("email")} /></Field>
      <Field label="Password" error={errors.password} hint="At least 8 characters"><Password name="password" autoComplete="new-password" onChange={clear("password")} /></Field>
      <div>
        <label className={`check ${errors.agree ? "invalid" : ""}`}>
          <input type="checkbox" name="agree" aria-invalid={Boolean(errors.agree)} aria-describedby={errors.agree ? "agree-err" : undefined} onChange={clear("agree")} />
          <span>I agree to the <Link href="/terms" target="_blank" rel="noopener" aria-label="Terms of use (opens in a new tab)">Terms of use</Link> and <Link href="/privacy" target="_blank" rel="noopener" aria-label="Privacy policy (opens in a new tab)">Privacy policy</Link>. If I&rsquo;m under 18, a parent or guardian has said yes.</span>
        </label>
        {errors.agree && <small key="e" id="agree-err" className={`t-reveal ${s.error}`} style={{ display: "block", marginTop: 6, fontSize: 12.5 }}>{errors.agree}</small>}
      </div>
      {errors.form && <p key={errors.form} role="alert" className={`t-reveal ${s.formError}`}>{errors.form}</p>}
      <button className={`button lg ${s.submit}`} disabled={busy || !supabase}>
        <span key={String(busy)} className="t-swap">{busy ? "Creating Account…" : "Create Account"}</span>
      </button>
      <GoogleSignIn onError={(form) => setErrors({ form })}>
        <p className={s.oauthNote}>By continuing you agree to the <Link href="/terms" target="_blank" rel="noopener" aria-label="Terms of use (opens in a new tab)">Terms of use</Link> and <Link href="/privacy" target="_blank" rel="noopener" aria-label="Privacy policy (opens in a new tab)">Privacy policy</Link>. If you&rsquo;re under 18, a parent or guardian has said yes.</p>
      </GoogleSignIn>
      <p className={s.switch}>Already have an account? <NextLink path="/login" className="link">Log in</NextLink></p>
    </form>
    </Banded>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "reset">("login");
  useBackToTop(mode === "login" ? undefined : mode);
  const [error, setError] = useState("");
  const [emailErr, setEmailErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const email = String(f.get("email") ?? "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setEmailErr("Add a valid email."); return focusFirstInvalid(form); }
    setBusy(true);
    setError("");
    setEmailErr("");
    if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/account` });
      setBusy(false);
      return error ? setError(friendly(error.message)) : setSent(email);
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password: String(f.get("password") ?? "") });
    setBusy(false);
    if (error) {
      setError(friendly(error.message));
      setUnconfirmed(/not confirmed/i.test(error.message) ? email : "");
      return;
    }
    router.push(nextPage());
  }

  if (sent) return <Sent email={sent} kind="reset" onBack={() => { setSent(null); setMode("login"); }} />;

  return (
    <Banded band={mode === "login"
      ? { title: "Log", accent: "in" }
      : { title: "Reset your", accent: "password" }}>
    <form key={mode} className={`t-reveal ${s.form}`} onSubmit={submit} noValidate>
      <NotReady />
      <Field label="Email" error={emailErr}><input name="email" type="email" className="control" autoComplete="email" onChange={() => { setError(""); setEmailErr(""); }} /></Field>
      {mode === "login" && (
        <Field label="Password"><Password name="password" autoComplete="current-password" onChange={() => setError("")} /></Field>
      )}
      {error && (
        <p key={error} role="alert" className={`t-reveal ${s.formError}`}>
          {error}{" "}
          {unconfirmed && <button type="button" className={s.textBtn} onClick={() => setSent(unconfirmed)}>Resend Link</button>}
        </p>
      )}
      <button className={`button lg ${s.submit}`} disabled={busy || !supabase}>
        <span key={`${mode}${busy}`} className="t-swap">
          {busy ? "One moment…" : mode === "login" ? "Log In" : "Email Me a Link"}
        </span>
      </button>
      {mode === "login" && (
        <GoogleSignIn onError={setError}>
          {/* A new person can arrive this way too, so the same agreement is shown here. */}
          <p className={s.oauthNote}>By continuing you agree to the <Link href="/terms" target="_blank" rel="noopener" aria-label="Terms of use (opens in a new tab)">Terms of use</Link> and <Link href="/privacy" target="_blank" rel="noopener" aria-label="Privacy policy (opens in a new tab)">Privacy policy</Link>. If you&rsquo;re under 18, a parent or guardian has said yes.</p>
        </GoogleSignIn>
      )}
      <p className={s.switch}>
        {mode === "login" ? (
          <>
            <button type="button" className={s.textBtn} onClick={() => { setMode("reset"); setError(""); setEmailErr(""); }}>Forgot password?</button>
            <span className={s.dot} aria-hidden="true">·</span>
            <NextLink path="/signup" className="link">Create an account</NextLink>
          </>
        ) : (
          <button type="button" className={s.textBtn} onClick={() => { setMode("login"); setError(""); setEmailErr(""); }}>← Back to log in</button>
        )}
      </p>
    </form>
    </Banded>
  );
}

type AccountTab = "profile" | "conferences" | "settings";
const ACCOUNT_TABS: { id: AccountTab; label: string; icon: React.ReactNode }[] = [
  { id: "profile", label: "Profile", icon: <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5" /><path d="M2.8 13.5c.6-2.3 2.6-3.6 5.2-3.6s4.6 1.3 5.2 3.6" /></svg> },
  { id: "conferences", label: "Conferences", icon: <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" /></svg> },
  { id: "settings", label: "Settings", icon: <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6" /><circle cx="10" cy="4.5" r="1.5" /><circle cx="6" cy="11.5" r="1.5" /></svg> },
];
// The open tab lives in the address (#conferences, #settings); Profile has none.
const tabOf = (hash: string): AccountTab => (hash === "#conferences" ? "conferences" : hash === "#settings" ? "settings" : "profile");

// Profile / Conferences / Settings on the same sliding control as Appearance. A badge on Conferences means an invite is waiting.
export function AccountTabs({ tab, setTab, invites = 0 }: { tab: AccountTab; setTab: (t: AccountTab) => void; invites?: number }) {
  const tabs = ACCOUNT_TABS.map((a) => (a.id === "conferences" ? { ...a, badge: invites, badgeNote: `${invites} ${invites === 1 ? "invite" : "invites"} waiting` } : a));
  return <PanelTabs tabs={tabs} tab={tab} setTab={setTab} label="Account" idPrefix="account" />;
}

// The account picture. Hover (or focus) it to change it; on a touch screen the camera is always showing. With a photo
// set, "Remove photo" sits underneath: the first press asks again, the second goes back to the initials.
export function AvatarEditor({ userId, url, initials, onChange, onError }: { userId: string; url: string | null; initials: string; onChange: (url: string | null) => Promise<void>; onError: (m: string) => void }) {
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
        <svg width="22" height="22" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5h2.2L6 4.5h6l1.3 2h2.2v7h-13z" /><circle cx="9" cy="9.8" r="2.4" /></svg>
        <span>{busy ? "Saving" : "Change"}</span>
      </span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} aria-label="Change your profile picture"
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
    {url && (
      <button type="button" className={`${s.textBtn} ${s.avatarRemove}`} data-armed={armed || undefined} disabled={busy} onClick={() => void remove()} onBlur={() => setArmed(false)}>
        {armed ? "Press again to remove" : "Remove photo"}
      </button>
    )}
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
      <Banded band={{ title: "Your", accent: "account" }}>
        <SignInGate title="Log in to" accent="your account" />
      </Banded>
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
    <Banded band={{
      title: name,
      media: <AvatarEditor userId={session.user.id} url={profile?.avatar_url ?? null} initials={initials} onChange={async (url) => {
        const old = profile?.avatar_url ?? null;
        const { error } = await supabase!.from("profiles").update({ avatar_url: url }).eq("id", session.user.id);
        if (error) return say(url ? "Couldn't save the photo. Try again." : "Couldn't remove the photo. Try again.");
        // The old picture's file goes too, when it is one this account uploaded (photos/<your id>/...).
        const mine = old?.split("/storage/v1/object/public/photos/")[1];
        if (mine?.startsWith(`${session.user.id}/`) && old !== url) void supabase!.storage.from("photos").remove([decodeURIComponent(mine)]);
        await refresh();
        say(url ? "Photo updated" : "Photo removed");
      }} onError={say} />,
      figures: [
        { label: "Running", value: counts.listings === null ? "–" : String(counts.listings) },
        { label: "Following", value: counts.following === null ? "–" : String(counts.following) },
      ],
      aside: <button className={`button secondary ${s.logout}`} onClick={signOut}>{ICONS.leave}Log Out</button>,
    }}>
    <div className={h.accountWork}>
    <AccountNav tab={tab} />
    <div className={s.account}>

      {recovering && (
        <p className={s.notice}>Set a new password below to finish resetting it.</p>
      )}

      <AccountTabs tab={tab} setTab={choose} invites={invites} />

      {/* All three stay mounted, so the counts above are right and a half-typed form survives a trip to another tab.
          Each panel's entrance replays whenever it is shown again. */}
      <div id="account-panel-profile" role="tabpanel" aria-labelledby="account-tab-profile" hidden={tab !== "profile"} className={`t-stagger ${s.panelStack}`}>
        <form id="account-profile" noValidate className={`panel ${s.card}`} onSubmit={saveProfile} style={{ "--i": 0 } as React.CSSProperties}>
          <h2 className={s.cardTitle}>Profile</h2>
          <Field label="Full name" error={fieldErr.name}><input name="name" className="control" maxLength={120} autoComplete="name" defaultValue={profile?.full_name ?? ""} key={profile?.full_name} onChange={() => fieldErr.name && setFieldErr({})} /></Field>
          <div className="field"><span>School or University</span><SchoolPicker defaultValue={profile?.school ?? ""} /></div>
          <button className="button block" disabled={busy === "profile"}>
            <span key={String(busy === "profile")} className="t-swap">{busy === "profile" ? "Saving…" : "Save Profile"}</span>
          </button>
        </form>
      </div>

      <div id="account-panel-conferences" role="tabpanel" aria-labelledby="account-tab-conferences" hidden={tab !== "conferences"} className={`t-stagger ${s.panelStack}`}>
        <ConferencesTab userId={session.user.id} onListings={onListings} onInvites={setInvites} />
      </div>

      <div id="account-panel-settings" role="tabpanel" aria-labelledby="account-tab-settings" hidden={tab !== "settings"} className={`t-stagger ${s.panelStack}`}>
        <section id="account-appearance" className={`panel ${s.card}`} style={{ "--i": 0 } as React.CSSProperties}>
          <h2 className={s.cardTitle}>Appearance</h2>
          <ThemePicker userId={session.user.id} initial={profile?.theme ?? "light"} onSaved={(ok) => { if (!ok) say("Couldn't save that. It still applies on this device."); }} />
        </section>

        <form id="account-password" ref={pwRef} noValidate className={`panel ${s.card} ${recovering ? s.highlight : ""}`} onSubmit={savePassword} style={{ "--i": 1 } as React.CSSProperties}>
          <h2 className={s.cardTitle}>Password</h2>
          <Field label="New password" error={fieldErr.password} hint="At least 8 characters"><Password name="password" label="New password" autoComplete="new-password" onChange={() => fieldErr.password && setFieldErr({})} /></Field>
          <button className="button block" disabled={busy === "password"}>
            <span key={String(busy === "password")} className="t-swap">{busy === "password" ? "Updating…" : "Update Password"}</span>
          </button>
        </form>
        <AccountSettings userId={session.user.id} />
      </div>
      {node}
    </div>
    </div>
    </Banded>
  );
}
