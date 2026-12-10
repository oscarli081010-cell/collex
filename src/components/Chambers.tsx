"use client";

import Link from "next/link";
import PageBand from "./PageBand";
import SignInGate from "./SignInGate";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import * as ch from "@/lib/chamber";
import { supabase } from "@/lib/supabase";
import { forgetChamber, isId, useChamber } from "@/lib/useChamber";
import { rankOf, RankCtx, ROLE_NAME, type Rank } from "@/lib/chamberRoles";
import { useAuth } from "./AuthProvider";
import IconButton, { ConfirmIconButton, ICONS } from "./IconButton";
import { PageSkeleton } from "./Skeleton";
import { Gavel } from "./Drawings";
import board from "./board.module.css";

/** Back to the top of the page in about a quarter of a second, easing out; straight there when motion is reduced.
    With the smooth scroller running, it does the scrolling: a page scrolled behind its back is pulled back to where the
    scroller was still heading (a wheel scroll a moment before the click), which looked like a jump back down. */
function scrollToTop() {
  const lenis = (window as unknown as { __lenis?: { scrollTo: (to: number, o?: { duration?: number; easing?: (t: number) => number; immediate?: boolean; force?: boolean }) => void } }).__lenis;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (lenis) { lenis.scrollTo(0, reduce ? { immediate: true, force: true } : { duration: 0.3, easing: (k) => 1 - Math.pow(1 - k, 3), force: true }); return; }
  const from = window.scrollY;
  if (from < 8) return;
  if (reduce) { window.scrollTo(0, 0); return; }
  const t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / 260);
    window.scrollTo(0, from * (1 - (1 - Math.pow(1 - k, 3))));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
import { useToast } from "./useToast";
import s from "./Chambers.module.css";
import { useChairRoom } from "@/lib/useRoom";
import { ArmedButton, DevicesCard, Inbox, RoomSettings } from "./RoomChair";
import { useOfflineReady } from "./Offline";
import { FilesPanel, NotesPanel } from "./RoomParts";
import { ConferenceLink } from "./HubExtras";
import { Away, AwaySetting } from "./committees/away";
import { MONITOR, LEFT, BAR, useNow, chime, BackCtx, KEYHINTS, RAIL_SIDE, backAct, forwardAct, type Redo } from "./committees/shared";
import { Setup } from "./committees/setup";
import { Welcome, RollCallOpen, RollGrid, Pick, TrinityPick, Attendance } from "./committees/opening";
import { Floor } from "./committees/floor";
import { RollCall } from "./committees/voting";
import { Side, Sections } from "./committees/side";
import { useSideLayout } from "./committees/sideStore";
import { usePill } from "./usePill";
import { Resolutions, RollPanel, Shortcuts, RailSide, OfflineNote, Sounds, Times, Background, Share, Look } from "./committees/settings";
import { Analytics } from "./committees/analytics";

export { useNow, Seg } from "./committees/shared";

/** Whether the chair wants the site's own bar over the console. It is away by default, for room; a script in the page's
    head reads the same key so the console opens without the bar appearing and then going. */
const BAR_KEY = "collex:console-bar";

export default function Chambers() {
  const params = useSearchParams();
  const q = params.get("c");
  const cloudId = isId(q) ? q : null;
  // The Committees home, asked for by name (Back to Committees), even while a committee is kept in this browser.
  const home = !cloudId && params.get("tab") !== null;
  const { ready: authReady, session } = useAuth();
  const router = useRouter();
  const { c, status, link, owner, role, manage, act: run, setLocal, notice, clearNotice, me } = useChamber(cloudId, { signedIn: !!session, authReady });
  // The connection coming back is said for a few seconds, so the chair sees the red bar end for a reason.
  const [backOn, setBackOn] = useState(false);
  const linkWas = useRef(link);
  useEffect(() => {
    const was = linkWas.current;
    linkWas.current = link;
    if (link !== "ok") { setBackOn(false); return; }
    if (was === "ok") return;
    setBackOn(true);
    const t = setTimeout(() => setBackOn(false), 4000);
    return () => clearTimeout(t);
  }, [link]);
  // A committee kept in this browser is its chair's own. On a shared one a Notepasser changes nothing: the database
  // refuses their saves, and here nothing even tries (the clocks' own updates included).
  const rank: Rank = cloudId ? rankOf(role) : "head";
  const act = useMemo(() => (rank === "notes" ? ((() => Promise.resolve(false)) as typeof run) : run), [rank, run]);
  const [live, setLive] = useState("");
  const [view, setView] = useState<"manage" | "room" | "analytics" | "settings" | "share">("manage");
  // Which side the next view comes in from: from the right when its tab is further along the bar.
  const [from, setFrom] = useState<"left" | "right">();
  const goView = (v: typeof view) => {
    const order = ["manage", "room", "analytics", "share", "settings"];
    if (v !== view) setFrom(order.indexOf(v) > order.indexOf(view) ? "right" : "left");
    setView(v);
  };
  // The ended stage's See the Report opens Analytics.
  useEffect(() => {
    const open = () => { setFrom("right"); setView("analytics"); };
    window.addEventListener("chambers:report", open);
    return () => window.removeEventListener("chambers:report", open);
  }, []);
  // Delegates' devices, for a shared committee. Asked for often while they are on; otherwise only now and then.
  const [devOn, setDevOn] = useState(false);
  const rm = useChairRoom(cloudId && session && status !== "denied" && status !== "signin" ? cloudId : null, devOn);
  useEffect(() => { setDevOn(!!rm.data?.on); }, [rm.data?.on]);
  const { say, node } = useToast();
  const redo = useRef<Redo[]>([]);
  // The scripts this console needs are kept as soon as it opens, so it opens again without wifi.
  const offline = useOfflineReady();

  const clockRun = ch.running(c?.tr?.cauc?.clock ?? null);
  // The clock on show: a right of reply's own while one is heard, otherwise the committee's.
  const tm = c?.reply?.timer ?? c?.timer ?? null;
  const now = useNow(ch.running(tm) || clockRun);
  const left = tm ? ch.remaining(tm, now) : 0;
  const state = !tm ? "none" : left === 0 ? "up" : tm.endsAt !== null ? "running" : "paused";

  // A timer that reaches zero keeps running and shows the overtime ("+0:12"). The chime sounds once for each timer.
  const chimed = useRef("");
  const timerKey = tm && tm.endsAt !== null ? `${tm.label}|${tm.total}|${tm.endsAt}` : "";
  useEffect(() => {
    if (state !== "up" || !timerKey || chimed.current === timerKey) return;
    chimed.current = timerKey;
    // In a moderated caucus or an amendment's debate, the caucus's own clock stops at the speaker's 0:00 (as it did when
    // the speaker's clock stopped there), so the overtime isn't taken from the caucus.
    act((x) => ch.overrun(x, ch.now()), false);
    setLive("Time's up");
    chime();
  }, [state, timerKey, act]);
  // The same for the clock of a whole moderated caucus.
  const cauc = c?.tr?.cauc?.clock ?? null;
  const caucUp = !!cauc && cauc.endsAt !== null && ch.remaining(cauc, now) === 0;
  useEffect(() => {
    if (!caucUp) return;
    act((x) => ch.pauseCauc(x, ch.now()), false);
    setLive("The caucus is over");
  }, [caucUp, act]);

  // What a screen reader hears as the debate moves on.
  const sp = c?.speech;
  useEffect(() => {
    if (!c) return;
    setLive(c.reply ? `Right of reply: ${ch.nameOf(c, c.reply.by)}` : sp ? `${ch.ROLE_LABEL[sp.role]} ${ch.nameOf(c, sp.who)}${sp.from ? `, yielded to by ${ch.nameOf(c, sp.from)}` : ""}: ${sp.phase === "speech" ? "speech" : sp.phase === "after" ? (ch.takingPoints(sp) ? "Points of Information" : "choosing how to yield") : sp.phase === "ask" ? `Point of Information from ${ch.nameOf(c, sp.asker)}` : "reply"}` : ch.substep(c));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp?.who, sp?.phase, sp?.asker, c?.step, c?.amend?.stage, c?.reply?.by]);

  // Between a speech and a Point of Information there is no clock to run: the speech is over, and its time is only kept
  // in case the chair goes back to it.
  // During a right of reply the clock is the reply's, whatever the speech underneath is doing.
  const toggle = () => { if (c?.reply || c?.speech?.phase !== "after") act((x) => (ch.running(x.reply?.timer ?? x.timer) ? ch.pauseTimer(x, ch.now()) : ch.startTimer(x, ch.now())), false); };
  // Space starts or pauses the timer. N calls the next speaker (or the proposer, co-sponsor or opposer at their step),
  // and only when no one is speaking, so a stray key can't end a speech. E ends the speech, Y yields it to the chair,
  // and Ctrl or Cmd with Z goes Back one step. Enter, 1 to 9 and R are pressed through the buttons themselves (below).
  // While a right of reply is heard, N, E and Y do nothing: the speech underneath is out of sight, and a stray key mustn't end it.
  const callNext = () => {
    if (!c || c.reply || ch.callNextSpeaker(c) === c) return;
    // The button showing N calls the same state with the time typed beside it, so press that one when it is there.
    const btn = document.querySelector<HTMLButtonElement>('button[data-key="n"]:not(:disabled)');
    if (btn) btn.click(); else act(ch.callNextSpeaker);
  };
  const endNow = () => { const sp = c?.speech; if (!c?.reply && sp?.phase === "speech") act((x) => ch.endSpeech(x, ch.now(), sp.who)); };
  const yieldNow = () => { const sp = c?.speech; if (!c?.reply && sp?.phase === "after") act((x) => ch.yieldToChair(x, sp.who, sp.pois)); };
  const backNow = () => {
    if (!c || !ch.canGoBack(c)) return;
    if (ch.backIsOthers(c, me())) { say(ch.BACK_OTHERS); return; }
    void backAct(act, me, redo);
  };
  const fwdNow = () => { if (c) void forwardAct(act, redo); };
  const keys = useRef({ toggle, callNext, endNow, yieldNow, backNow, fwdNow });
  keys.current = { toggle, callNext, endNow, yieldNow, backNow, fwdNow };
  // A button that moves the committee on to its next screen (Begin Debate, Start the Speeches, Record the Result)
  // may be far down a long page: the new screen is brought to the top, quickly, so the chair never has to scroll back.
  const stepSeen = useRef(c?.step);
  useEffect(() => {
    if (stepSeen.current === c?.step) return;
    const first = stepSeen.current === undefined;
    stepSeen.current = c?.step;
    if (!first && c) scrollToTop();
  }, [c?.step]);
  // The same when a committee opens from the Committees page (Open Committee at the foot of the form, or one of Your
  // Committees further down): the console starts at its top, not where the form was scrolled to.
  // A reload straight into a committee (loading, then the console) is left where the browser puts it.
  const page = status === "loading" || (cloudId && !c) ? "loading" : !c || home ? "home" : rank === "notes" ? `notes|${cloudId}` : `console|${cloudId ?? "here"}`;
  const pageSeen = useRef(page);
  useEffect(() => {
    if (page === "loading" || pageSeen.current === page) return;
    const from = pageSeen.current;
    pageSeen.current = page;
    if (from === "home") scrollToTop();
  }, [page]);
  // The site bar: away while the console is open (unless the chair brought it back), back everywhere else.
  const [barShown, setBarShown] = useState<boolean | null>(null);
  const consoleOn = page.startsWith("console") && status !== "signin" && status !== "denied";
  useLayoutEffect(() => {
    // The head script's guess stands while the committee loads; a sign-in or "not shared" page has the bar back.
    if (page === "loading" && status !== "signin" && status !== "denied") return;
    const el = document.documentElement;
    if (!consoleOn) { delete el.dataset.bar; delete el.dataset.console; return; }
    el.dataset.console = "on"; // the site's footer stays off the console
    let shown = barShown;
    if (shown === null) {
      try { shown = localStorage.getItem(BAR_KEY) === "show"; } catch { shown = false; }
      setBarShown(shown);
    }
    if (shown) delete el.dataset.bar; else el.dataset.bar = "off";
  }, [page, status, consoleOn, barShown]);
  useEffect(() => () => { delete document.documentElement.dataset.bar; delete document.documentElement.dataset.console; }, []);
  // The keys beside the stage's buttons, unless the chair turned them off in Settings (kept in this browser).
  useLayoutEffect(() => {
    try { if (localStorage.getItem(KEYHINTS) === "off") document.documentElement.dataset.keyhints = "off"; } catch { /* storage is off: the keys show */ }
    // And the side the navy column sits on, chosen in Settings (kept in this browser too).
    try { if (localStorage.getItem(RAIL_SIDE) === "left") document.documentElement.dataset.rail = "left"; } catch { /* storage is off: it stays on the right */ }
    return () => { delete document.documentElement.dataset.keyhints; delete document.documentElement.dataset.rail; };
  }, []);
  // The bar slides down into place when shown, and back up before it goes.
  const barAnim = useRef<number | undefined>(undefined);
  const flipBar = () => {
    const next = !barShown;
    const el = document.documentElement;
    window.clearTimeout(barAnim.current);
    try { if (next) localStorage.setItem(BAR_KEY, "show"); else localStorage.removeItem(BAR_KEY); } catch { /* kept for this visit only */ }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.dataset.barAt = window.scrollY > 4 ? "stuck" : "top";
    if (next) {
      setBarShown(true);
      el.dataset.barMove = "in";
      barAnim.current = window.setTimeout(() => { delete el.dataset.barMove; delete el.dataset.barAt; }, 400);
    } else if (still) setBarShown(false);
    else {
      el.dataset.barMove = "out";
      barAnim.current = window.setTimeout(() => { flushSync(() => setBarShown(false)); delete el.dataset.barMove; delete el.dataset.barAt; }, 240);
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.isComposing || el?.isContentEditable || el?.closest("input, textarea, select, [contenteditable]")) return; // never while typing
      if (document.querySelector("dialog[open], [aria-modal=true]")) return; // nor with a dialog open (search, report a problem)
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) keys.current.fwdNow(); else keys.current.backNow(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === " ") { if (el?.closest("button, a, [role=tab]")) return; e.preventDefault(); keys.current.toggle(); }
      else if (k === "enter" || /^[1-9]$/.test(k) || k === "r") {
        // Enter presses the navy button and 1 to 9 the others on the stage, as their hints say; R opens a right of reply.
        // Never while a button or link has the focus: Enter is that control's own.
        if (k === "enter" && el?.closest("button, a, [role=tab], summary")) return;
        const sel = k === "r" ? 'button[data-key="r"]' : `button[data-hk="${k === "enter" ? "Enter" : k}"]`;
        const btn = [...document.querySelectorAll<HTMLButtonElement>(sel)].find((b) => !b.disabled && b.offsetParent);
        if (btn) { e.preventDefault(); btn.click(); }
      }
      else if (k === "n") keys.current.callNext();
      else if (k === "e") keys.current.endNow();
      else if (k === "y") keys.current.yieldNow();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sideLayout = useSideLayout(); // before any early return, so the hooks keep their order
  const railWidth = sideLayout.width;
  if (cloudId && status === "signin") {
    return (
      <main id="top" className="container">
        <PageBand title="Committees" />
        <SignInGate title="Log in to" accent="open this committee" />
      </main>
    );
  }
  if (cloudId && status === "denied") {
    return (
      <main id="top" className={`container ${s.setup}`}>
        {/* The standard empty box: the drawing, a serif title, a muted line and the way on. */}
        <div className={`${board.empty} ${s.gate}`}>
          <Gavel />
          <h1 className={board.emptyTitle}>This committee isn’t <em>shared with you</em></h1>
          <Link href="/chambers?tab=yours" className="button">Your Committees</Link>
        </div>
      </main>
    );
  }
  if (status === "loading" || (cloudId && !c)) return <main id="top" className="container"><PageSkeleton /></main>;
  if (!c || home) return <>
    <Setup signedIn={!!session} local={c} onCreate={async (x, devices) => {
      // Every committee is saved to the account from the start, so it survives a cleared browser or a dead laptop.
      // A committee kept in this browser is never replaced: if saving fails while one is kept, the chair stays on the form.
      if (supabase && session) {
        let id: string | null = null;
        let message = "";
        let limit = false;
        try {
          const { data, error } = await supabase.rpc("create_chamber", { initial: x });
          if (error || !data) { message = error?.message ?? ""; limit = error?.code === "54000"; } else id = data as string;
        } catch { /* the network dropped part-way: handled like any other failure below */ }
        if (id) {
          // Delegates' devices are turned on straight away; a failure here leaves the committee made, and the Share tab can retry.
          if (devices) await supabase.rpc("chamber_devices", { cid: id, action: "on" });
          router.replace(`/chambers?c=${id}`);
          return;
        }
        // The account's own limit message is shown as it is, because keeping the committee in this browser would not fix it.
        if (limit && c) { say(message); return; }
        // At the account's limit with nothing kept here: the committee is kept in this browser, as it always could be.
        if (limit) { setLocal(x); say(message); if (home) router.replace("/chambers"); return; }
        if (c) { say(message || "Couldn't reach Collex"); return; }
        setLocal(x);
        say("Couldn't reach Collex, so this committee is kept in this browser for now. Share it from the Share tab once you're back online.");
        if (home) router.replace("/chambers");
        return;
      }
      if (c) { say("Log in to start another committee"); return; }
      setLocal(x); say("Committee opened");
      if (home) router.replace("/chambers");
    }} />
    {node}
  </>;

  const display = cloudId ? `/chambers/display?c=${cloudId}` : "/chambers/display";

  const finish = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await fn();
    if (error) { say(error.message); return; }
    if (cloudId) forgetChamber(cloudId); // deleted or left: the copy kept in this browser goes with it
    router.replace("/chambers");
  };
  const leave = () => cloudId && supabase && session && finish(() => supabase!.rpc("remove_chamber_member", { cid: cloudId, target: session.user.id }));
  const remove = () => {
    if (!cloudId) { setLocal(null); return; }
    if (!supabase) return;
    // A Head Chair deletes the committee (the database allows any of them to); everyone else leaves it.
    return rank === "head" ? finish(() => supabase!.rpc("delete_chamber", { cid: cloudId })) : leave();
  };

  // A Notepasser has the committee's name, the display, and a way out: nothing on the console is theirs to press.
  if (rank === "notes") return (
    <main id="top" className={`container ${s.setup}`}>
      <div className={`${board.empty} ${s.gate}`}>
        <Gavel />
        <h1 className={board.emptyTitle}>{c.name}</h1>
        <p>You&rsquo;re the {ROLE_NAME.notes} here. A Head Chair can change your role from the Share tab.</p>
        <a className="button" href={display} target="_blank" rel="noopener">Open the Display</a>
        <ArmedButton label="Leave This Committee" again="Click Again to Leave" onConfirm={() => void leave()} />
      </div>
      {node}
    </main>
  );

  const inDebate = c.step === "caucus" || c.step === "floor" || c.step === "amend";
  const t = c.tr;
  const trWork = !!t && c.step !== "welcome" && c.step !== "roll" && c.step !== "ended"; // the motions and documents
  const amendOpen = t ? ch.amendmentsOpen(c) : inDebate; // the same rule as the pill on the display
  const sideShow = {
    list: t ? ch.listOpen(c) : inDebate && ch.listOpen(c),
    amend: amendOpen,
    motions: trWork && (ch.motionsOpen(c) || c.poll?.kind === "motion" || t.motions.some((m) => m.status === "waiting")),
    docs: trWork && c.step !== "statements",
  };

  return (
    <BackCtx.Provider value={{ me, say, redo }}>
    <RankCtx.Provider value={rank}>
    <main id="top" className={`container ${s.page} ${s.console}`} data-from={from} data-rail-w={railWidth}>
      <header className={s.deskBar} data-link={link !== "ok" ? link : backOn ? "back" : undefined}>
        <div className={s.deskId}>
          <h1 className={s.deskName}>
            {c.name}
          </h1>
          {/* No connection: the whole bar turns red and says so in place of the procedure, wherever the chair is on the page. */}
          {link !== "ok" ? (
            <p className={s.deskLink} role="alert">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18M8.500 16.400a5 5 0 0 1 7 0M5 12.900a10 10 0 0 1 3.800-2.300M19 12.900a10 10 0 0 0-5.200-2.700M2 8.800a15 15 0 0 1 3.600-2.600M22 8.800a15 15 0 0 0-11.300-3.700" /><circle cx="12" cy="20" r="1" fill="currentColor" stroke="none" /></svg>
              <strong>{link === "offline" ? "No internet connection" : "Collex isn\u2019t answering"}</strong>
              <span>Keep this tab open</span>
            </p>
          ) : backOn ? (
            <p className={s.deskLink} role="status"><strong>Back online</strong></p>
          ) : (
            <dl className={s.deskFacts}>
              <div><dt className="sr-only">Procedure</dt><dd>{ch.procedureName(c)}</dd></div>
            </dl>
          )}
        </div>
        <DeskTabs tab={view} setTab={goView}
          tabs={[{ id: "manage", label: "Manage", badge: (devOn && (rm.data ? rm.data.asks.length + rm.data.seats.filter((x) => x.approved === false).length : 0)) || undefined }, ...(devOn ? [{ id: "room" as const, label: "Room" }] : []), { id: "analytics", label: "Analytics" }, { id: "share", label: "Share" }, { id: "settings", label: status === "offline" ? "Settings (offline)" : "Settings" }]} />
        <div className={s.deskActions}>
          <span className="tip" data-tip="Committees"><Link className="button secondary iconbtn" href="/chambers?tab=yours" aria-label="Committees">{LEFT}</Link></span>
          <span className="tip" data-tip="Open Display"><a className="button secondary iconbtn" href={display} target="_blank" rel="noopener" aria-label="Open Display">{MONITOR}</a></span>
          <span className="tip" data-tip={barShown ? "Hide Collex Bar" : "Show Collex Bar"}><button type="button" className="button secondary iconbtn" onClick={flipBar} aria-pressed={!!barShown} aria-label="Collex Bar">{BAR}</button></span>
          <ConfirmIconButton label={cloudId && rank !== "head" ? "Leave this committee" : cloudId ? "Delete this committee" : "Close this committee"}
            confirm="Click again to confirm" icon={cloudId && rank !== "head" ? ICONS.leave : ICONS.trash} onConfirm={() => void remove()} />
        </div>
      </header>
      {notice && (
        <div className={`${s.result} ${s.noticeRow}`} data-pass="false" role="alert">
          <span>{notice}</span>
          <IconButton label="Dismiss" icon={ICONS.close} onClick={clearNotice} />
        </div>
      )}
      {status === "offline" && <p className={s.result} data-pass="false" role="alert">Offline. Your changes are saved on this laptop and send when you&rsquo;re back. Other devices won&rsquo;t see them until then.</p>}

      <div className="sr-only" role="status" aria-live="polite">{live}</div>


      {view === "manage" ? (
        <div key="manage" id="chv-panel-manage" role="tabpanel" aria-labelledby="chv-tab-manage" className={s.desk} data-norail={sideLayout.on.length ? undefined : ""}>
          <div className={s.deskMain}>
            {/* A right of reply being heard is always on show, whatever step the committee has moved to underneath it. */}
            {c.reply ? <Floor c={c} act={act} left={left} now={now} state={state} toggle={toggle} />
              : c.step === "welcome" ? <Welcome c={c} act={act} />
              : c.step === "roll" ? <RollCallOpen c={c} act={act} />
              : c.step === "pick" ? (t ? <TrinityPick c={c} act={act} /> : <Pick c={c} act={act} />)
              : <Floor c={c} act={act} left={left} now={now} state={state} toggle={toggle} />}
            {devOn && rm.data && cloudId && <Inbox c={c} cid={cloudId} act={act} room={rm.data} say={say} refresh={rm.refresh} />}
            {c.step === "roll" && !c.reply && <RollGrid c={c} act={act} />}
            {(c.step === "vote" || c.step === "closed" || c.step === "ended") && <RollCall c={c} act={act} />}
            <Sections c={c} act={act} show={sideShow} />
            {c.step !== "welcome" && c.step !== "roll" && (
              <div id="sec-attend" className={`${s.section} ${s.deskLow}`}>
                <Attendance c={c} act={act} />
                <RollPanel c={c} act={act} />
              </div>
            )}
          </div>
          <Side c={c} act={act} show={sideShow} notesKey={cloudId ?? `local:${c.name}`} />
        </div>
      ) : view === "share" ? (
        <div key="share" id="chv-panel-share" role="tabpanel" aria-labelledby="chv-tab-share" className={s.tabGrid} data-share data-solo={!cloudId || undefined}>
          {/* The chairs' card and the delegates' card mirror each other side by side; the conference is one row under both. */}
          <Share c={c} cloudId={cloudId} rank={rank} signedIn={!!session} meId={session?.user.id} say={say} setLocal={setLocal} />
          {cloudId && <DevicesCard c={c} cid={cloudId} act={act} room={rm.data} manage say={say} refresh={rm.refresh} />}
          {cloudId && <ConferenceLink cid={cloudId} name={c.name} manage={manage} say={say} />}
        </div>
      ) : view === "room" && cloudId && rm.data ? (
        <div key="room" id="chv-panel-room" role="tabpanel" aria-labelledby="chv-tab-room" className={s.manage}>
          <NotesPanel c={c} cid={cloudId} notes={rm.data.notes} me="chair" rule={rm.data.room.notes ?? "on"} say={say} onSent={rm.refresh} />
          <RoomSettings cid={cloudId} room={rm.data} say={say} refresh={rm.refresh} />
          <FilesPanel c={c} cid={cloudId} files={rm.data.files} userId={session?.user.id} chair say={say} onChange={rm.refresh} />
        </div>
      ) : view === "analytics" ? (
        <Analytics c={c} say={say} act={act} cloudId={cloudId} />
      ) : (
        <div key="settings" id="chv-panel-settings" role="tabpanel" aria-labelledby="chv-tab-settings" className={s.tabGrid}>
          <div className={s.tabWide}><RailSide /></div>
          {t && !c.style && <div className={s.tabWide}><Resolutions c={c} act={act} /></div>}
          <div className={s.tabCol}>
            <Times c={c} act={act} />
            <AwaySetting />
            <Shortcuts reply={ch.hasReply(c)} />
          </div>
          <div className={s.tabCol}>
            <Sounds c={c} act={act} />
            <Look c={c} act={act} />
            <Background c={c} act={act} say={say} userId={session?.user.id} />
          </div>
          <div className={s.tabWide}><OfflineNote st={offline} /></div>
        </div>
      )}
      {node}
      <Away />
    </main>
    </RankCtx.Provider>
    </BackCtx.Provider>
  );
}

type DeskTab<T extends string> = { id: T; label: string; badge?: number };
/* The committee's views, as links along its navy bar: Left and Right move between them, Home and End go to the ends. */
function DeskTabs<T extends string>({ tabs, tab, setTab }: { tabs: DeskTab<T>[]; tab: T; setTab: (t: T) => void }) {
  const onKey = (e: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const at = tabs.findIndex((x) => x.id === tab);
    const to = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (at + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
    setTab(tabs[to].id);
    document.getElementById(`chv-tab-${tabs[to].id}`)?.focus();
  };
  // The white rule under the open tab slides to the next one rather than jumping.
  const row = useRef<HTMLDivElement>(null);
  const pill = usePill(row, '[aria-selected="true"]', tab);
  return (
    <div ref={row} className={s.deskTabs} role="tablist" aria-label="Committee" onKeyDown={onKey}>
      <span ref={pill} className={`t-pill ${s.deskRule}`} aria-hidden="true" />
      {tabs.map((x) => (
        <button key={x.id} id={`chv-tab-${x.id}`} type="button" role="tab" aria-selected={tab === x.id} aria-controls={`chv-panel-${x.id}`}
          tabIndex={tab === x.id ? 0 : -1} onClick={() => setTab(x.id)}>
          {x.label}
          {x.badge ? <><span className={s.deskBadge} aria-hidden="true">{x.badge}</span><span className="sr-only">, {x.badge} from delegates</span></> : null}
        </button>
      ))}
    </div>
  );
}
