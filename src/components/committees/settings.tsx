"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import { backgroundData, dataToBlob, uploadBackground, uploadBackgroundBlob } from "@/lib/photo";
import { supabase } from "@/lib/supabase";
import IconButton, { ICONS } from "../IconButton";
import s from "../Chambers.module.css";
import { CodeBoxes } from "../CodeInput";
import CoverFrame from "../CoverFrame";
import { Why } from "../RoomChair";
import Select from "../Select";
import { asRole, GIVEN, rankOf, ROLE_NAME, ROLE_NOTE, type Rank } from "@/lib/chamberRoles";

const CHAIRS_ONLY = "Only a Head Chair or Co-Chair can change this";
import { type OfflineState } from "../Offline";
import { useSideLayout, WIDGETS, type Widget } from "./sideStore";
import { SidePicker } from "./side";
import { COPY, SOUND_KEY, soundOn, chime, type Act, Duration, KEYHINTS, RAIL_SIDE, Seg } from "./shared";

/* The given resolutions: set when the committee is made, and here they can be added or renamed until they are debated. */
export function Resolutions({ c, act }: { c: Chamber; act: Act }) {
  const t = c.tr!;
  const title = (slot: number) => t.docs.find((d) => d.id === `agenda${slot}`)?.title ?? "";
  const [vals, setVals] = useState<string[]>(() => ch.SLOTS.map((_, i) => title(i)));
  const key = ch.SLOTS.map((_, i) => title(i)).join("\u0001");
  useEffect(() => { setVals(ch.SLOTS.map((_, i) => title(i))); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const locked = (slot: number) => { const d = t.docs.find((x) => x.id === `agenda${slot}`); return !!d && (!!d.result || t.current === d.id); };
  return (
    <section className={`panel ${s.list}`} aria-labelledby="rs-h">
      <div className={s.head}>
        <h2 id="rs-h" className={s.h2}>Resolutions</h2>
      </div>
      <div className={s.panelBody}>
        <div className={s.two} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          {ch.SLOTS.map((sl, i) => (
            <div className="field" key={i}>
              <label htmlFor={`rs-${i}`}>{sl.seen ? "Seen Resolution" : "Unseen Resolution"}</label>
              <input id={`rs-${i}`} className="control" value={vals[i] ?? ""} disabled={locked(i)} maxLength={160} placeholder="Title"
                onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
                onBlur={() => { if ((vals[i] ?? "").trim() !== title(i)) act((x) => ch.setAgenda(x, i, vals[i] ?? "")); }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Settings: the chime when a speaker's time is up. Kept on this device only. */
/* Trinity and Standard take the roll again for a new session. */
export function RollPanel({ c, act }: { c: Chamber; act: Act }) {
  if (!ch.canRetakeRoll(c)) return null;
  return <button type="button" className="button secondary block" onClick={() => act((x) => ch.retakeRoll(x, ch.now()))}>Retake the Roll</button>;
}

/* The keys a chair can use on the console. None of them work while typing in a box. */
export function Shortcuts({ reply = true }: { reply?: boolean }) {
  const rows: [string, string][] = [
    ["Enter", "The navy button"],
    ["1\u20139", "The stage\u2019s other buttons"],
    ["Space", "Start or pause the timer"],
    ["N", "Next speaker"],
    ["E", "End the speech"],
    ["Y", "Yield to the chair"],
    ...(reply ? [["R", "Right of reply"] as [string, string]] : []),
    ["\u2318 Z", "Back one step (Ctrl Z on Windows)"],
  ];
  // Whether the keys show beside the stage's buttons, in this browser. The console reads the same setting when it opens.
  const [hints, setHints] = useState(() => typeof document === "undefined" || document.documentElement.dataset.keyhints !== "off");
  const flip = (on: boolean) => {
    setHints(on);
    if (on) delete document.documentElement.dataset.keyhints; else document.documentElement.dataset.keyhints = "off";
    try { if (on) localStorage.removeItem(KEYHINTS); else localStorage.setItem(KEYHINTS, "off"); } catch { /* kept for this visit only */ }
  };
  return (
    <section className={`panel ${s.share}`} aria-labelledby="st-keys">
      <h2 id="st-keys" className={s.h2}>Keyboard Shortcuts</h2>
      <dl className={s.keys}>
        {rows.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}
      </dl>
      <button type="button" className={`button block ${hints ? "secondary" : ""}`} aria-pressed={hints} onClick={() => flip(!hints)}>
        <span key={String(hints)} className="t-swap">{hints ? "Hide the Keys on the Buttons" : "Show the Keys on the Buttons"}</span>
      </button>
    </section>
  );
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Which side of the console the navy column sits on, in this browser. A small sketch of the console shows it: drag the
   column across (or click either side, or use the arrow keys) and it settles on the nearer side, the committee's cards
   sliding over to make room. The switch beside the title does the same. */
export function RailSide() {
  const [side, setSide] = useState<"left" | "right">(() => typeof document !== "undefined" && document.documentElement.dataset.rail === "left" ? "left" : "right");
  // While the column is held: how far it is from the track's left edge, in pixels.
  const [drag, setDrag] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; from: number; moved: boolean; max: number; k: number } | null>(null);
  const pick = (v: "left" | "right") => {
    setSide(v);
    if (v === "left") document.documentElement.dataset.rail = "left"; else delete document.documentElement.dataset.rail;
    try { if (v === "left") localStorage.setItem(RAIL_SIDE, "left"); else localStorage.removeItem(RAIL_SIDE); } catch { /* kept for this visit only */ }
  };
  const geometry = () => {
    const t = track.current!;
    const rail = t.querySelector<HTMLElement>("[data-rail]")!;
    return { max: t.clientWidth - rail.offsetWidth };
  };
  // Past the middle, the cards already move over, so you see where it will land before you let go.
  const shown = drag === null ? side : drag > grip.current!.max / 2 ? "right" : "left";
  // The sketch's column draws the cards the console's column has, pinned ones first and tinted.
  const l = useSideLayout();
  const cards = l.order.filter((w) => l.on.includes(w));
  const drawn = [...cards.filter((w) => l.pins.includes(w)), ...cards.filter((w) => !l.pins.includes(w))];
  // A card switched on opens out in the sketch; one switched off folds away where it was before it goes.
  const [leaving, setLeaving] = useState<{ w: Widget; at: number }[]>([]);
  const was = useRef<Widget[] | null>(null);
  const drawnKey = drawn.join();
  useLayoutEffect(() => {
    const before = was.current;
    was.current = drawn;
    if (!before || !track.current) return;
    for (const w of drawn.filter((x) => !before.includes(x))) {
      const el = track.current.querySelector<HTMLElement>(`[data-card="${w}"]`);
      if (!el) continue;
      const { height, paddingTop, paddingBottom } = getComputedStyle(el);
      el.animate(still() ? [{ opacity: 0 }, { opacity: 1 }] : [{ height: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0 }, { height, paddingTop, paddingBottom, opacity: 1 }],
        { duration: still() ? 150 : 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
    const gone = before.filter((x) => !drawn.includes(x));
    setLeaving((v) => [...v.filter((x) => !drawn.includes(x.w) && !gone.includes(x.w)), ...gone.map((w) => ({ w, at: before.indexOf(w) }))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawnKey]);
  const fold = (w: Widget) => (el: HTMLElement | null) => {
    if (!el || el.dataset.folding) return;
    el.dataset.folding = "1";
    const { height, paddingTop, paddingBottom } = getComputedStyle(el);
    el.animate(still() ? [{ opacity: 1 }, { opacity: 0 }] : [{ height, paddingTop, paddingBottom, opacity: 1 }, { height: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0 }],
      { duration: still() ? 150 : 220, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }).onfinish = () => setLeaving((v) => v.filter((x) => x.w !== w));
  };
  // No Sidebar: the sketch is the console without a column, the stage across the whole width.
  const bare = l.on.length === 0;
  const sketch: { w: Widget; out?: true }[] = drawn.map((w) => ({ w }));
  for (const x of [...leaving].sort((a, b) => a.at - b.at)) if (!drawn.includes(x.w)) sketch.splice(Math.min(x.at, sketch.length), 0, { w: x.w, out: true });
  return (
    <section className={`panel ${s.share} ${s.railCard}`} aria-labelledby="st-rail">
      <div className={s.lookRow}>
        <h2 id="st-rail" className={s.h2}>Sidebar</h2>
        <Seg label="Sidebar side" value={side} className={s.lookSeg} items={[{ id: "left", label: "Left", off: bare, why: "No sidebar to place" }, { id: "right", label: "Right", off: bare, why: "No sidebar to place" }]} onPick={pick} />
      </div>
      <div className={s.railSet}>
      <div className={s.railSketch} aria-hidden="true">
        <div className={s.rsBar}><i /><span><i /><i /><i /></span></div>
        <div ref={track} className={s.rsTrack} data-side={shown} data-w={l.width} data-size={l.size} data-held={drag !== null || undefined} data-bare={bare || undefined}
          onClick={(e) => { if (!bare && !(e.target as HTMLElement).closest("[data-rail]")) pick(e.nativeEvent.offsetX > e.currentTarget.clientWidth / 2 ? "right" : "left"); }}>
          <div className={s.rsMain}>
            <div className={s.rsStage}><i /><i /><b /></div>
            <div className={s.rsRow}><div /><div /></div>
          </div>
          <div data-rail className={s.rsRail} inert={bare} style={drag !== null ? { left: drag, transition: "none" } : undefined}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const { max } = geometry();
              e.currentTarget.setPointerCapture(e.pointerId);
              const t = e.currentTarget;
              grip.current = { x: e.clientX, from: side === "right" ? max : 0, moved: false, max, k: t.getBoundingClientRect().width / Math.max(1, t.offsetWidth) };
              setDrag(grip.current.from);
            }}
            onPointerMove={(e) => {
              const g = grip.current;
              if (!g || drag === null) return;
              const dx = (e.clientX - g.x) / g.k;
              if (Math.abs(dx) > 3) g.moved = true;
              setDrag(Math.max(0, Math.min(g.max, g.from + dx)));
            }}
            onPointerUp={() => {
              const g = grip.current;
              if (!g || drag === null) return;
              pick(g.moved ? (drag > g.max / 2 ? "right" : "left") : side === "right" ? "left" : "right");
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)}>
            {sketch.map(({ w, out }) => (
              <span key={out ? `out-${w}` : w} ref={out ? fold(w) : undefined} className={s.rsCard} data-card={out ? undefined : w} data-pin={l.pins.includes(w) || undefined}>
                <i style={{ width: `${[52, 38, 60, 44][WIDGETS.findIndex((x) => x.id === w) % 4]}%` }} /><i />
              </span>
            ))}
            <b />
          </div>
        </div>
      </div>
      <div className={s.railPick} role="group" aria-label="Cards in the sidebar">
        <SidePicker id="st-pick" />
      </div>
      </div>
    </section>
  );
}

/* Whether this console will open without wifi. */
export function OfflineNote({ st }: { st: OfflineState }) {
  if (st === "none") return null;
  return (
    <p className={s.offlineLine} role="status" data-tone={st === "ready" ? "ok" : undefined}>
      {st === "ready" ? "Ready to work without wifi on this laptop. Other devices catch up once it\u2019s back online." : st === "checking" ? "Checking whether this page works without wifi\u2026" : "Open this page once with wifi so this laptop can run it offline"}
    </p>
  );
}

/* Sounds: the chime on this laptop (kept on this device) and the display's own sounds for the room (saved with the
   committee, off unless the chair turns them on). */
export function Sounds({ c, act }: { c: Chamber; act: Act }) {
  const [on, setOn] = useState(true);
  useEffect(() => { setOn(soundOn()); }, []);
  return (
    <section className={`panel ${s.share}`} aria-labelledby="st-sound">
      <h2 id="st-sound" className={s.h2}>Sounds</h2>
      <div className={s.checks}>
        <label className="check">
          <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); try { localStorage.setItem(SOUND_KEY, e.target.checked ? "on" : "off"); } catch { /* private window */ } if (e.target.checked) chime(true); }} />
          <span>Chime on this laptop when a speaker&rsquo;s time is up</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={!!c.chime?.end} onChange={(e) => act((x) => ch.setChime(x, "end", e.target.checked), false)} />
          <span>Chime on the display at the end of a speech, and 10 seconds later</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={!!c.chime?.warn} onChange={(e) => act((x) => ch.setChime(x, "warn", e.target.checked), false)} />
          <span>Warning tone on the display 10 seconds before the end</span>
        </label>
      </div>
    </section>
  );
}

/* How the display looks in the room, saved with the committee so every display shows the same: light (the usual) or
   dark, the time as a timer or a clock face, and whether the next speakers run along the bottom. Navy stays navy. */
export function Look({ c, act }: { c: Chamber; act: Act }) {
  const sc = c.screen ?? {};
  return (
    <section className={`panel ${s.share}`} aria-labelledby="st-look">
      <h2 id="st-look" className={s.h2}>Display</h2>
      <div className={s.lookRows}>
        <div className={s.lookRow}>
          <span>Theme</span>
          <Seg label="Display theme" value={sc.dark ? "dark" : "light"} className={s.lookSeg}
            items={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }]} onPick={(v) => act((x) => ch.setScreen(x, "dark", v === "dark"), false)} />
        </div>
        <div className={s.lookRow}>
          <span>Time</span>
          <Seg label="How the display shows the time" value={sc.dial ? "dial" : "timer"} className={s.lookSeg}
            items={[{ id: "timer", label: "Timer" }, { id: "dial", label: "Clock" }]} onPick={(v) => act((x) => ch.setScreen(x, "dial", v === "dial"), false)} />
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={!sc.noNext} onChange={(e) => act((x) => ch.setScreen(x, "noNext", !e.target.checked), false)} />
        <span>Show who speaks next along the bottom</span>
      </label>
    </section>
  );
}

/* Settings, 1: a photo behind the display. */
/* Settings: how long each kind of speech is, for the whole committee. The time the chair changes while someone is speaking is only for that speech. */
export function Times({ c, act }: { c: Chamber; act: Act }) {
  const t = !!c.tr;
  const rows: { k: ch.TimeKey; label: string; min: number; max: number }[] = [
    ...(t ? [{ k: "statement" as const, label: "Opening Statement", min: 5, max: 3600 }] : []),
    { k: "proposer", label: `Proposer, ${ch.roleName(c, "seconder")}, Opposer & Closing`, min: 5, max: 3600 },
    { k: "speaker", label: t ? "Speaker from the List" : "Speaker from the List", min: 5, max: 3600 },
    ...(t ? [{ k: "amendPer" as const, label: "Amendment Debate, per Speaker", min: 5, max: ch.TR.maxCaucus }, { k: "amendTotal" as const, label: "Amendment Debate, Total", min: 10, max: ch.TR.maxCaucus }] : [{ k: "amender" as const, label: "Amendment Proposer\u2019s Speech", min: 5, max: 3600 }]),
    { k: "poi", label: "POI, Question & Reply", min: 5, max: 300 },
    ...(ch.hasReply(c) ? [{ k: "reply" as const, label: "Right of Reply", min: 5, max: 300 }] : []),
  ];
  const set = Object.keys(c.times ?? {}).length > 0;
  return (
    <section className={`panel ${s.share}`} aria-labelledby="st-times">
      <h2 id="st-times" className={s.h2}>Speaking Times</h2>
      <div className={s.timesList}>
        <Duration id="tm-all" label="All Speeches" value={c.speakSecs} min={5} max={ch.TR.maxCaucus}
          onChange={(v, ok) => { if (ok && v !== null) act((x) => ch.setAllSpeeches(x, v)); }} />
        {rows.map((r) => (
          <Duration key={r.k} id={`tm-${r.k}`} label={r.label} value={ch.timeOf(c, r.k)} min={r.min} max={r.max}
            onChange={(v, ok) => { if (ok && v !== null) act((x) => (r.k === "proposer" ? ch.setTime(ch.setTime(ch.setTime(ch.setTime(x, "proposer", v), "seconder", v), "opposer", v), "closer", v) : ch.setTime(x, r.k, v))); }} />
        ))}
      </div>
      <Why why={!set && "Already using the standard times"}><button type="button" className="button secondary block" disabled={!set} onClick={() => act(ch.resetTimes)}>Use the Standard Times</button></Why>
    </section>
  );
}

export function Background({ c, act, say, userId }: { c: Chamber; act: Act; say: (t: string) => void; userId?: string }) {
  const [busy, setBusy] = useState(false);
  const [strength, setStrength] = useState(c.backgroundStrength);
  useEffect(() => { setStrength(c.backgroundStrength); }, [c.backgroundStrength]);
  const commit = () => { if (strength !== c.backgroundStrength) act((x) => ch.setBackgroundStrength(x, strength), false); };
  // Framing follows the drag here at once, and reaches the committee (and the display) once the drag pauses.
  const [at, setAt] = useState<[number, number]>(c.backgroundAt ?? [50, 50]);
  const atKey = (c.backgroundAt ?? [50, 50]).join();
  useEffect(() => { setAt(c.backgroundAt ?? [50, 50]); }, [atKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (at.join() === atKey) return;
    const t = setTimeout(() => act((v) => ch.setBackgroundAt(v, at[0], at[1]), false), 250);
    return () => clearTimeout(t);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  // The zoom the same way: the slider moves the frame at once, and the committee hears once it rests.
  const [zoom, setZoom] = useState(c.backgroundZoom ?? 100);
  useEffect(() => { setZoom(c.backgroundZoom ?? 100); }, [c.backgroundZoom]);
  useEffect(() => {
    if (zoom === (c.backgroundZoom ?? 100)) return;
    const t = setTimeout(() => act((v) => ch.setBackgroundZoom(v, zoom), false), 250);
    return () => clearTimeout(t);
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    // Logged in: the picture goes to Collex and the committee keeps its address. Not logged in: a smaller copy travels inside the committee.
    const r = userId ? await uploadBackground(file, userId) : await backgroundData(file);
    setBusy(false);
    if ("error" in r) { say(r.error); return; }
    const bg = "url" in r ? r.url : r.data;
    act((x) => ch.setBackground(x, bg), false);
  };

  return (
    <section className={`panel ${s.share}`} aria-labelledby="st-bg">
      <h2 id="st-bg" className={s.h2}>Display Background</h2>
      {c.background ? (
        <CoverFrame src={c.background} ratio={16 / 9} label="On the display" x={at[0]} y={at[1]} onChange={(x, y) => setAt([x, y])} zoom={zoom} onZoom={setZoom} />
      ) : <div className={s.bgPreview} data-empty><span className="sr-only">No photo</span></div>}
      <div className={s.bgActions} data-one={!c.background}>
        <label className={`button ${s.fileBtn}`} aria-disabled={busy}>
          {busy ? "Uploading…" : c.background ? "Change Photo" : "Choose a Photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {c.background && <button type="button" className="button secondary" onClick={() => act((x) => ch.setBackground(x, null), false)}>Remove Photo</button>}
      </div>
      {c.background && (
        <div className={s.strength}>
          <div className={s.strengthHead}>
            <label htmlFor="st-str">Photo Strength</label>
            <output htmlFor="st-str" className="num">{strength}%</output>
          </div>
          <input id="st-str" type="range" min={20} max={100} step={5} value={strength} className={s.range} style={{ "--fill": `${((strength - 20) / 80) * 100}%` } as React.CSSProperties}
            onChange={(e) => setStrength(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
        </div>
      )}
    </section>
  );
}

type Member = { user_id: string; name: string; email: string; is_owner: boolean; role?: string };
// The last join code and team seen for each committee. Share unmounts on every tab change; without these it would
// show "Make a Join Code" (and an empty People list) for a moment each time, until the database answers again.
const codeSeen = new Map<string, string | null>();
const teamSeen = new Map<string, Member[]>();

// Who can run this committee. A committee kept in this browser can be shared, which moves it to Collex so the people
// added (by the email on their account) can open the console and the display from their own devices.
// A Head Chair gives anyone any role; a Co-Chair adds and removes Notepassers, and runs both join codes.
export function Share({ c, cloudId, rank, signedIn, meId, say, setLocal }: {
  c: Chamber; cloudId: string | null; rank: Rank; signedIn: boolean; meId?: string; say: (t: string) => void; setLocal: (c: Chamber | null) => void;
}) {
  const head = rank === "head";
  const chair = rank !== "notes";
  const router = useRouter();
  const [team, setTeamState] = useState<Member[] | null>(() => (cloudId ? teamSeen.get(cloudId) ?? null : null));
  const setTeam = (m: Member[]) => { if (cloudId) teamSeen.set(cloudId, m); setTeamState(m); };
  const [email, setEmail] = useState("");
  const [given, setGiven] = useState<Rank>(head ? "cochair" : "notes");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (!cloudId || !supabase) return;
    const { data } = await supabase.rpc("chamber_team", { cid: cloudId });
    setTeam((data as Member[] | null) ?? []);
  };
  useEffect(() => { void load(); }, [cloudId]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    if (!supabase) return;
    setBusy(true);
    // A background carried inside the committee is too big to keep in the shared copy: it goes to Collex and the address is kept instead.
    let initial = c;
    if (c.background?.startsWith("data:")) {
      const blob = dataToBlob(c.background);
      const up = blob && meId ? await uploadBackgroundBlob(blob, meId) : null;
      initial = { ...c, background: up && "url" in up ? up.url : null };
    }
    const { data, error } = await supabase.rpc("create_chamber", { initial });
    setBusy(false);
    if (error) { say(error.message); return; }
    setLocal(null);
    router.replace(`/chambers?c=${data}`);
    say("Committee shared");
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !cloudId || !email.trim()) return;
    setBusy(true);
    const typed = email.trim();
    // The database answers the same whether or not the email has an account, so nothing it returns is shown.
    const { error } = await supabase.rpc("add_chamber_member", { cid: cloudId, invitee_email: typed, new_role: head ? given : "notes" });
    setBusy(false);
    if (error) { say(error.message); return; }
    setEmail("");
    say(`If ${typed} has a Collex account, they've been added as ${ROLE_NAME[head ? given : "notes"]}.`);
    supabase.functions.invoke("chamber-invite").catch(() => {});
    void load();
  };
  // undefined: not known yet, so the card holds its place instead of offering to make a code that may already exist.
  const [code, setCodeState] = useState<string | null | undefined>(() => (cloudId && supabase ? codeSeen.get(cloudId) : null));
  const setCode = (v: string | null) => { if (cloudId) codeSeen.set(cloudId, v); setCodeState(v); };
  useEffect(() => {
    if (!cloudId || !supabase) return;
    supabase.rpc("chamber_code", { cid: cloudId, action: "get" }).then(({ data }) => { codeSeen.set(cloudId, (data as string | null) ?? null); setCodeState((data as string | null) ?? null); });
  }, [cloudId]);
  const codeDo = async (action: "new" | "off") => {
    if (!supabase || !cloudId) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("chamber_code", { cid: cloudId, action });
    setBusy(false);
    if (error) { say(error.message); return; }
    setCode((data as string | null) ?? null);
    say(action === "off" ? "Join code turned off" : "New join code made");
  };
  const copy = (text: string, done: string) => navigator.clipboard?.writeText(text).then(() => say(done), () => say("Couldn't copy"));
  const regive = async (m: Member, to: Rank) => {
    if (!supabase || !cloudId) return;
    setTeam((team ?? []).map((x) => (x.user_id === m.user_id ? { ...x, role: to } : x)));
    const { error } = await supabase.rpc("set_chamber_role", { cid: cloudId, target: m.user_id, new_role: to });
    if (error) say(error.message); else say(`${m.name || m.email} is now ${ROLE_NAME[to]}`);
    void load();
  };
  const drop = async (target: string) => {
    if (!supabase || !cloudId) return;
    const { error } = await supabase.rpc("remove_chamber_member", { cid: cloudId, target });
    if (error) say(error.message); else void load();
  };

  if (!cloudId) return (
    <section id="ch-share" className={`panel ${s.share}`} aria-labelledby="st-share">
      <h2 id="st-share" className={s.h2}>Share</h2>
      <p className="muted">Share this committee to give other chairs a join code, or add them by the email on their Collex account.</p>
      {signedIn
        ? <Why why={busy && "Sharing…"}><button type="button" className="button block" onClick={share} disabled={busy}>Share This Committee</button></Why>
        : <Link href="/login" className="button block">Log in to Share</Link>}
    </section>
  );

  // The chairs' card mirrors the delegates' one beside it: a switch in the head, the code (six empty boxes while it is
  // off), what to do with it, then who has the committee and adding someone by email.
  const noCode = code === undefined ? "Loading the code\u2026" : !code && "Turn on the join code first";
  return (
    <>
    <section id="ch-share" className={`panel ${s.share}`} aria-labelledby="st-share">
      <div className={s.accessTop}>
        <h2 id="st-share" className={s.h2}>Chairs&rsquo; Join Code</h2>
      </div>
      {code === undefined && <div className={s.codeWait} role="status"><span className="sr-only">Loading the join code</span></div>}
      {code && (
        <>
          <CodeBoxes code={code} label="Chairs' join code" />
          <div className={s.codeActions}>
            <Why why={noCode}><button type="button" className="button secondary" onClick={() => copy(code, "Code copied")}>{COPY}Copy Code</button></Why>
            <Why why={noCode}><button type="button" className="button secondary" onClick={() => copy(`${location.origin}/chambers?join=${code}`, "Link copied")}>{COPY}Copy Link</button></Why>
            <Why why={(!chair && CHAIRS_ONLY) || (busy && "Saving\u2026")}><button type="button" className="button secondary" data-wide disabled={!chair || busy} onClick={() => codeDo("new")}>New Code</button></Why>
          </div>
        </>
      )}
      {code !== undefined && (
        <Why why={!chair ? CHAIRS_ONLY : busy && "Saving\u2026"}>
          <button type="button" className={`button ${code ? "secondary" : ""} block ${s.shareSwitch}`} aria-pressed={!!code} disabled={!chair || busy} onClick={() => codeDo(code ? "off" : "new")}><span key={String(!!code)} className="t-swap">{code ? "Turn Off Sharing" : "Turn On Sharing"}</span></button>
        </Why>
      )}
    </section>
    {/* Who has the committee, in a card of its own across the width under both join codes. */}
    <section className={`panel ${s.share}`} aria-labelledby="st-people" data-people>
      <div className={s.head}><h2 id="st-people" className={s.h2}>People</h2>{team && <span className={s.wCount}>{team.length}</span>}</div>
      <ul className={s.people}>
        {(team ?? []).map((m) => {
          const r = asRole(m.role, m.is_owner);
          const who = m.name || m.email;
          const mine = m.user_id === meId;
          // The owner and a Collex admin keep their places; you leave from the bar above rather than here.
          const fixed = r === "owner" || r === "admin" || mine;
          const removable = !fixed && (head || (rank === "cochair" && r === "notes"));
          return (
            <li key={m.user_id}>
              <span className={s.avatar} data-role={r} aria-hidden="true">{Array.from(who.trim())[0]?.toUpperCase() ?? "?"}</span>
              <span className={s.person}>
                <span className={s.whoName}>{who}{m.user_id === meId && <span className={s.youTag}> (you)</span>}</span>
                <span className={s.whoNote}>{ROLE_NOTE[r]}</span>
              </span>
              {head && !fixed
                ? <Select className={`control ${s.roleSel}`} aria-label={`${who}'s role`} value={rankOf(r)} onChange={(e) => void regive(m, e.target.value as Rank)}>
                    {GIVEN.map((g) => <option key={g} value={g}>{ROLE_NAME[g]}</option>)}
                  </Select>
                : <span className={`badge${r === "admin" ? " accent" : ""}`} title={r === "admin" ? "A Collex admin. Can do everything a Head Chair can, and doesn't take one of the 10 places." : undefined}>{ROLE_NAME[r]}</span>}
              {/* An admin leaves on their own, from the Admin page or with Leave; nobody else removes them. */}
              {removable ? <IconButton label={`Remove ${who}`} icon={ICONS.close} danger onClick={() => drop(m.user_id)} /> : chair ? <span className={s.peopleGap} aria-hidden="true" /> : null}
            </li>
          );
        })}
      </ul>
      <form className={s.addRow2} data-roles onSubmit={add} aria-label="Add someone by email">
        <label htmlFor="ch-inv" className="sr-only">Email on their Collex account</label>
        <Why why={!chair && CHAIRS_ONLY}>
          <input id="ch-inv" type="email" className="control" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" maxLength={254} disabled={!chair} />
        </Why>
        <Why why={!head && chair && "A Co-Chair can add Notepassers only"}>
          <Select className="control" aria-label="Their role" value={head ? given : "notes"} onChange={(e) => setGiven(e.target.value as Rank)} disabled={!head}>
            {GIVEN.map((g) => <option key={g} value={g}>{ROLE_NAME[g]}</option>)}
          </Select>
        </Why>
        <Why why={!chair ? CHAIRS_ONLY : busy ? "Saving\u2026" : !email.trim() && "Type their email first"}><button type="submit" className="button secondary" disabled={!chair || busy || !email.trim()}>Add</button></Why>
      </form>
    </section>
    </>
  );
}
