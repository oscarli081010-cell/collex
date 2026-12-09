"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import * as ch from "@/lib/chamber";
import { Mark } from "@/lib/brand";
import { flagCode } from "@/lib/flags";
import { isId, useChamber } from "@/lib/useChamber";
import { useAuth } from "./AuthProvider";
import { useNow } from "./Chambers";
import Flag from "./Flag";
import QrCode from "./QrCode";
import { useOfflineReady } from "./Offline";
import { supabase } from "@/lib/supabase";
import d from "./Display.module.css";

// What the room sees, read from the back of a classroom on a projector. One stage, one composition at a time, all
// left-aligned on the same margin: a quiet strip along the top (the committee, the time of day, the Collex mark), the main
// moment (who has the floor and their clock, a vote's figures, the roll), and a quiet strip along the bottom (who is
// next, what is open). The display only reads the committee the console keeps and redraws when that changes.
const icon = (p: React.ReactNode) => <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>;
const Expand = () => icon(<path d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" />);
const Shrink = () => icon(<path d="M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5" />);
const Back = () => icon(<path d="M13 8H3M7 4L3 8l4 4" />);
/** The side as the console's tag says it: "In Favour" or "Against". The proposer, seconder and opposer get none: their part says it. */
const SIDE: Record<ch.Side, string> = { for: "In Favour", against: "Against" };
const mainRole = (r: string) => r === "proposer" || r === "seconder" || r === "opposer";
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
// Headings and the names of things (steps, roles, motions) are in Title Case, as the engine names them; sentences stay sentences.

// A long name or heading steps down in size so it always fits the stage. `solo` is a heading with nothing beside it.
const fit = (text: string, solo: boolean) => {
  const n = text.length;
  if (solo) return n <= 12 ? 1.3 : n <= 20 ? 1.1 : n <= 32 ? 0.9 : n <= 60 ? 0.7 : 0.55;
  return n <= 10 ? 1 : n <= 16 ? 0.9 : n <= 24 ? 0.78 : n <= 40 ? 0.64 : 0.5;
};
// Who has the floor is set as large as the stage's width allows: a short name on one line, a long one on two at most.
const fitName = (text: string) => {
  const n = text.length;
  return n <= 6 ? 0.72 : n <= 8 ? 0.68 : n <= 12 ? 0.56 : n <= 18 ? 0.46 : n <= 26 ? 0.4 : n <= 34 ? 0.36 : 0.3;
};
// The same name beside its clock has the width left of the clock, so a long one steps down a little sooner.
const fitBeside = (text: string) => {
  const n = text.length;
  return n <= 6 ? 0.72 : n <= 8 ? 0.62 : n <= 12 ? 0.48 : n <= 18 ? 0.4 : n <= 26 ? 0.36 : n <= 34 ? 0.32 : 0.28;
};
// A state named in one of three columns (the speakers chosen, the closing speeches) steps down sooner, its column being narrow.
const fitRole = (text: string) => {
  const n = text.length;
  return n <= 7 ? 1 : n <= 9 ? 0.88 : n <= 12 ? 0.74 : n <= 18 ? 0.56 : n <= 26 ? 0.44 : 0.36;
};
// An amendment's own words: big while short, a reading size once long.
const fitQuote = (text: string) => {
  const n = text.length;
  return n <= 80 ? 1.45 : n <= 160 ? 1.2 : n <= 300 ? 1 : 0.85;
};

/** Pages of 15 states: the board follows the first state still to be marked, and once every one is marked it turns through the pages. */
const PER = 15;
function usePage(n: number, first: number) {
  const pages = Math.max(1, Math.ceil(n / PER));
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (pages < 2 || first !== -1) return;
    const t = setInterval(() => setTurn((x) => (x + 1) % pages), 6000);
    return () => clearInterval(t);
  }, [pages, first]);
  return { pages, at: pages < 2 ? 0 : first !== -1 ? Math.floor(first / PER) : turn % pages };
}
const Pages = ({ at, pages }: { at: number; pages: number }) => (pages > 1 ? <p className={d.pages} aria-live="polite">Page {at + 1} of {pages}</p> : null);
/** A state's name on a tile: its flag, then the short form of the name where there is one (the full name on hover), on
 *  one line. A longer name steps down in size to stay on that line. */
// A name keeps full size while it fits beside its tag (For, Against, P&V…); a longer one shrinks just enough to fit,
// measured in the tile itself, down to half size, past which it is cut short.
const Seat = ({ name, tag }: { name: string; tag?: string }) => {
  const short = ch.shortName(name);
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.setProperty("--k", "1");
      // scrollWidth rounds down, so a name that only just fits is given a little room.
      const k = el.scrollWidth > el.clientWidth ? Math.max(0.5, (el.clientWidth / el.scrollWidth) * 0.97) : 1;
      el.style.setProperty("--k", String(Math.floor(k * 100) / 100));
    };
    fit();
    void document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement ?? el);
    return () => ro.disconnect();
  }, [short, tag]);
  return <>{flagCode(name) ? <Flag name={name} size={64} /> : <i className={d.noFlag} />}<span ref={ref} className={d.tileName} title={name}>{short}</span></>;
};
/** The committee's name on the welcome: as big as its length allows, then made smaller still until it sits on one line
 *  (a short name like DISEC is huge; "Security Council" steps down rather than breaking over two lines). */
const WelcomeName = ({ name }: { name: string }) => {
  const ref = useRef<HTMLHeadingElement>(null);
  const base = fit(name, true) * 1.4;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const size = () => {
      el.style.setProperty("--k", String(base));
      el.style.whiteSpace = "nowrap";
      const k = el.scrollWidth > el.clientWidth ? Math.max(0.45, base * (el.clientWidth / el.scrollWidth) * 0.97) : base;
      el.style.setProperty("--k", String(Math.floor(k * 100) / 100));
      // Past the smallest size, a very long name wraps instead.
      el.style.whiteSpace = k <= 0.45 ? "" : "nowrap";
    };
    size();
    void document.fonts?.ready.then(size);
    const ro = new ResizeObserver(size);
    ro.observe(el.parentElement ?? el);
    return () => ro.disconnect();
  }, [name, base]);
  return <h1 ref={ref} className={d.heading} style={{ "--k": base } as React.CSSProperties}>{name}</h1>;
};
/** How a state was marked, short enough for a tile: the tallies above spell the letters out. */
const ATTEND_SHORT: Record<ch.Attend, string> = { voting: "P&V", present: "P", absent: "A" };

/** The roll call as pages of 15 states, filling in as the chair marks them. */
function RollBoard({ c, tag }: { c: ch.Chamber; tag: (id: string) => React.ReactNode }) {
  const { at, pages } = usePage(c.delegates.length, c.delegates.findIndex((x) => !c.roll[x.id]));
  return (
    <div className={d.boardWrap}>
      <div className={d.board}>
        {c.delegates.slice(at * PER, (at + 1) * PER).map((x) => <div key={x.id} className={d.tile} data-a={c.roll[x.id]}><Seat name={x.name} tag={tag(x.id) ? "Observer" : c.roll[x.id] && ATTEND_SHORT[c.roll[x.id]]} />{tag(x.id) ?? (c.roll[x.id] && <em title={ch.ATTEND_LABEL[c.roll[x.id]]}>{ATTEND_SHORT[c.roll[x.id]]}</em>)}</div>)}
      </div>
      <Pages at={at} pages={pages} />
    </div>
  );
}
/** The vote as pages of 15 states present, each ballot in words as well as colour. */
const BALLOT_WORD: Record<ch.Ballot, string> = { for: "For", against: "Against", abstain: "Abstain" };
function VoteBoard({ c, tag }: { c: ch.Chamber; tag: (id: string) => React.ReactNode }) {
  const here = c.delegates.filter((x) => ch.isHere(c, x.id));
  const { at, pages } = usePage(here.length, c.step === "vote" ? here.findIndex((x) => !c.ballots[x.id]) : -1);
  return (
    <div className={d.boardWrap}>
      <div className={d.board}>
        {here.slice(at * PER, (at + 1) * PER).map((x) => {
          const b = c.ballots[x.id];
          return <div key={x.id} className={d.tile} data-b={b}><Seat name={x.name} tag={tag(x.id) ? "Observer" : b ? BALLOT_WORD[b] : undefined} />{tag(x.id) ?? (b && <em>{BALLOT_WORD[b]}</em>)}</div>;
        })}
      </div>
      <Pages at={at} pages={pages} />
    </div>
  );
}

/** The code to join from a device, with a QR code, while the chair shows it. Only a chair's browser can read the code. */
function JoinCode({ cid }: { cid: string }) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    const get = async () => {
      const { data } = await supabase!.rpc("room_chair", { cid });
      if (live) setCode((data as { code?: string | null } | null)?.code ?? null);
    };
    void get();
    const t = setInterval(get, 30_000); // a new code made in the console shows here within half a minute
    return () => { live = false; clearInterval(t); };
  }, [cid]);
  if (!code) return null;
  const url = `${location.origin}/chambers/room?join=${code}`;
  return (
    <div className={d.join}>
      <span className={d.qr}><QrCode value={url} size={160} label={`QR code to join with the code ${code}`} /></span>
      <span className={d.joinText}><b className={d.joinCode}>{code}</b>Join on your device at {location.host}/chambers/room</span>
    </div>
  );
}

type Tally = { yes: number; no: number; abstain: number };
/** A vote: For, Against and Abstain as three big figures, a flat bar split between them, and the verdict once there is one. */
function Votes({ r, labels = ["For", "Against", "Abstain"], verdict, small, roll, who }: { r: Tally; labels?: [string, string, string]; verdict?: { passed: boolean; text: string }; small?: boolean; /** Attendance, not a vote: present & voting, present, absent. */ roll?: boolean;
  /** Who voted each way: names when the chair took it by roll call, a dot a vote when by placard. */ who?: { names?: Record<ch.Ballot, string[]> } }) {
  const total = r.yes + r.no + r.abstain;
  const share = (n: number) => (total ? `${(n / total) * 100}%` : "0%");
  return (
    <div className={d.votes} data-small={small || undefined} data-roll={roll || undefined}>
      <dl className={d.figures}>
        {([[labels[0], r.yes, "for"], [labels[1], r.no, "against"], [labels[2], r.abstain, "abstain"]] as const).map(([label, n, k]) => (
          <div key={k} className={d.figure} data-k={k}><dt>{label}</dt><dd className={d.figureN}>{n}</dd></div>
        ))}
      </dl>
      {who && (
        <div className={d.votersRow} aria-hidden="true">
          {([["for", r.yes], ["against", r.no], ["abstain", r.abstain]] as const).map(([k, n]) => <Voters key={k} k={k} n={n} names={who.names?.[k]} />)}
        </div>
      )}
      {!small && (
        <div className={d.split} aria-hidden="true">
          <i data-k="for" style={{ width: share(r.yes) }} /><i data-k="against" style={{ width: share(r.no) }} /><i data-k="abstain" style={{ width: share(r.abstain) }} />
        </div>
      )}
      {verdict && (
        <p className={d.band} data-pass={verdict.passed} role="status">
          <b>{verdict.text}</b>{small && <span className="num">{r.yes} For · {r.no} Against · {r.abstain} Abstaining</span>}
        </p>
      )}
    </div>
  );
}

/** Under a figure, who voted that way: each state's flag and name, or a dot a vote. The strip never grows past its own
 *  height: a long list steps down in size until it fits, and past the smallest size the rest are counted instead. */
function Voters({ k, n, names }: { k: ch.Ballot; n: number; names?: string[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const [hidden, setHidden] = useState(0);
  const key = names ? names.join("|") : String(n);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.setProperty("--vs", "1");
      let s = 1;
      while (el.scrollHeight > el.clientHeight + 1 && s > 0.5) { s = Math.round((s - 0.1) * 10) / 10; el.style.setProperty("--vs", String(s)); }
      // Still too many at the smallest size: the ones that fall below the strip are counted in its corner instead.
      const bottom = el.getBoundingClientRect().bottom;
      setHidden([...el.children].filter((x) => x.getBoundingClientRect().bottom > bottom + 1).length);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [key]);
  return (
    <div className={d.votersBox}>
      <ul ref={ref} className={d.voters} data-k={k} data-dots={names ? undefined : ""}>
        {names ? names.map((x) => <li key={x}><Flag name={x} size={32} />{x}</li>) : Array.from({ length: n }, (_, i) => <li key={i} />)}
      </ul>
      {hidden > 0 && <span className={d.votersMore}>+{hidden} more</span>}
    </div>
  );
}

/** The clock and the line under it. `dominant` (a caucus with no one speaking) makes the clock the biggest thing on the stage. */
type Clock = { text: string; state: "running" | "paused" | "low" | "up" | "over"; pct: number };
const ClockFace = ({ k, dominant }: { k: Clock; dominant?: boolean }) => (
  <div className={d.clock} data-state={k.state} data-dominant={dominant || undefined} role="timer">{k.text}</div>
);
/** Settings, Display, Timer: Clock. The time as a clock face, a ring that sweeps round as it runs down with the time in
    its middle, beside the words instead of under them. */
const DialCtx = createContext(false);
const R = 95;
const RING = 2 * Math.PI * R;
const Dial = ({ k }: { k: Clock }) => {
  const pct = k.state === "over" ? 100 : k.pct;
  return (
    <div className={d.dial} data-state={k.state} role="timer" style={{ "--dk": k.text.length <= 4 ? 1 : k.text.length === 5 ? 0.84 : 0.7 } as React.CSSProperties}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle className={d.dialTrack} cx="100" cy="100" r={R} />
        {/* What is left runs from the hand round to twelve o'clock, so the hand moves forward as a clock's does. */}
        <circle className={d.dialArc} cx="100" cy="100" r={R} strokeDasharray={`${(RING * pct) / 100} ${RING}`} strokeDashoffset={(-RING * (100 - pct)) / 100} transform="rotate(-90 100 100)" opacity={pct > 0 ? 1 : 0} />
      </svg>
      <span className={d.dialTime}>{k.text}</span>
    </div>
  );
};
/** How large the chair's message reads: a few words fill the card, a long message steps down so it all fits. */
const noteScale = (text: string) => {
  const w = text.trim().split(/\s+/).length;
  return w <= 3 ? 1.5 : w <= 6 ? 1.25 : w <= 12 ? 1 : w <= 20 ? 0.82 : w <= 32 ? 0.68 : 0.56;
};
const Track = ({ k }: { k: Clock }) => (
  <div className={d.track} data-state={k.state} aria-hidden="true"><i style={{ width: `${k.state === "over" ? 100 : k.pct}%` }} /></div>
);

/** One composition. A quiet line above (`kicker`: the role, the side, the motion), then either a state's name (with its
 *  flag, beside its clock) or a heading in the serif, then lines in plain words, then whatever there is to look at. */
/** "This amendment passes": the last word in green, or red for "fails" and "does not pass". */
function verdictWord(h: string): React.ReactNode {
  const m = /^(.*\s)(passes|fails|does not pass)([.!]?)$/i.exec(h);
  return m ? <>{m[1]}<span className={d.verdict} data-pass={/^passes$/i.test(m[2])}>{m[2]}</span>{m[3]}</> : h;
}

/** The states that signed an amendment, as one quiet line of flags and names: those that do not fit on it are counted
 *  at its end ("+3 more"), so the line never pushes the screen past its foot. */
function Signatories({ names }: { names: string[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const key = names.join("|");
  const [fit, setFit] = useState({ key, w: 0, shown: names.length });
  const shown = fit.key === key ? Math.min(fit.shown, names.length) : names.length;
  // One step at a time, before the screen is painted: while the line wraps, one name fewer (and the count grows).
  useLayoutEffect(() => {
    const ul = ref.current;
    if (!ul) return;
    const items = Array.from(ul.children) as HTMLElement[];
    const wraps = items.some((li) => li.offsetTop > items[0].offsetTop + 2);
    if (wraps && shown > 1) setFit({ key, w: ul.clientWidth, shown: shown - 1 });
  });
  // A wider or narrower screen starts again from every name.
  useLayoutEffect(() => {
    const ul = ref.current;
    if (!ul) return;
    let w = ul.clientWidth;
    const ro = new ResizeObserver(() => { if (ul.clientWidth !== w) { w = ul.clientWidth; setFit({ key, w, shown: names.length }); } });
    ro.observe(ul);
    return () => ro.disconnect();
  }, [key, names.length]);
  const rest = names.length - shown;
  return (
    <div className={d.sigs}>
      <span className={d.sigsLabel}>Signatories</span>
      <ul ref={ref}>
        {names.slice(0, shown).map((n, i) => <li key={`${n}-${i}`}><Flag name={n} size={28} />{n}</li>)}
        {rest > 0 && <li data-more="" className={d.sigsLabel}>+{rest} more</li>}
      </ul>
    </div>
  );
}

/** A screen's big line (a state's name, a question, a result) is one line: it starts at the size its length gives it
 *  and, if that would still wrap, is made smaller until it fits the room it has (wrapping only past the smallest size). */
function Big({ name, big, k, ink, floor }: { name?: string; big: string; k: number; ink?: boolean; floor?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const size = () => {
      el.style.setProperty("--k", String(k));
      el.style.whiteSpace = "nowrap";
      const f = el.scrollWidth > el.clientWidth ? Math.max(0.2, k * (el.clientWidth / el.scrollWidth) * 0.97) : k;
      el.style.setProperty("--k", String(Math.floor(f * 100) / 100));
      // At the smallest size the screen allows, a line that still will not fit wraps rather than running off the edge.
      if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = "";
    };
    size();
    void document.fonts?.ready.then(size);
    const ro = new ResizeObserver(size);
    ro.observe(el.parentElement ?? el);
    return () => ro.disconnect();
  }, [k, big, name]);
  return (
    <h1 ref={ref} className={`display ${name ? d.name : d.heading}`} data-one="" data-floor={floor && name ? "" : undefined} data-ink={ink || undefined} style={{ "--k": k } as React.CSSProperties}>
      {name && <Flag name={name} size={240} />}{name ? big : verdictWord(big)}
    </h1>
  );
}

function Screen({ kicker, side, name, heading, k, quote, quoteLabel, lines, note, clock, dominant, ink, children }: {
  kicker?: (string | false | null | undefined)[]; side?: ch.Side; name?: string; heading?: string; k?: number; quote?: string; quoteLabel?: string;
  lines?: (React.ReactNode | false | null | undefined)[]; note?: string; clock?: Clock | null; dominant?: boolean; ink?: boolean; children?: React.ReactNode;
}) {
  // The kicker is one navy line, its parts set off by dots: "Amend · Operative clause 1 · From Colombia".
  const text = (kicker ?? []).filter((x): x is string => !!x).map((x, i) => (i ? cap(x) : x)).join(" · ");
  const rows = (lines ?? []).filter(Boolean);
  const big = name ?? heading;
  // A clock past five characters (a long overtime, +12:30) takes more of the row, so the name beside it steps down too.
  const clockRoom = clock ? Math.max(0.6, 1 - 0.14 * Math.max(0, clock.text.length - 5)) : 1;
  const hk = k ?? (name ? (clock && !dominant ? fitBeside(name) * clockRoom : fitName(name)) : big ? fit(big, !clock && !children && !rows.length) : 1);
  const floorK = hk;
  const dial = useContext(DialCtx);
  if (clock && dial) {
    // The words on the left, the clock face on the right, its middle level with theirs.
    const dk = k ?? (name ? fitBeside(name) * clockRoom : big ? fit(big, false) : 1);
    return (
      <div className={d.dialRow}>
        <div className={d.dialMain}>
          {text && <div className={d.kickBox}><p className={d.kicker} data-side={side} data-long={text.length > 48 || undefined}>{text}</p></div>}
          {big && <Big name={name} big={big} k={dk} ink={ink} />}
          {quote && (
            <figure className={d.quote}>
              {quoteLabel && <figcaption>{quoteLabel}</figcaption>}
              <h1 className={d.quoteText} style={{ "--k": fitQuote(quote) } as React.CSSProperties}>{"“"}{quote}{"”"}</h1>
            </figure>
          )}
          {note && <p className={d.noteCard} data-solo style={{ "--nk": noteScale(note) } as React.CSSProperties}>{note}</p>}
          {rows.length > 0 && <div className={d.lines}>{rows.map((r, i) => <p key={i}>{r}</p>)}</div>}
          {children}
        </div>
        <Dial k={clock} />
      </div>
    );
  }
  return (
    <>
      {text && <div className={d.kickBox}><p className={d.kicker} data-side={side} data-long={text.length > 48 || undefined}>{text}</p></div>}
      {clock && !dominant ? (
        <div className={d.floor}>
          {big && <Big name={name} big={big} k={floorK} ink={ink} floor />}
          <ClockFace k={clock} />
        </div>
      ) : big && <Big name={name} big={big} k={hk} ink={ink} />}
      {quote && (
        <figure className={d.quote}>
          {quoteLabel && <figcaption>{quoteLabel}</figcaption>}
          <h1 className={d.quoteText} style={{ "--k": fitQuote(quote) } as React.CSSProperties}>{"“"}{quote}{"”"}</h1>
        </figure>
      )}
      {clock && dominant && (note ? (
        // A caucus with the chair's message: the clock on the left, the message beside it, sized to how much it says.
        <div className={d.noteRow}>
          <ClockFace k={clock} dominant />
          <p className={d.noteCard} style={{ "--nk": noteScale(note) } as React.CSSProperties}>{note}</p>
        </div>
      ) : <ClockFace k={clock} dominant />)}
      {clock && <Track k={clock} />}
      {note && !(clock && dominant) && <p className={d.noteCard} data-solo style={{ "--nk": noteScale(note) } as React.CSSProperties}>{note}</p>}
      {rows.length > 0 && <div className={d.lines}>{rows.map((r, i) => <p key={i}>{r}</p>)}</div>}
      {children}
    </>
  );
}

/* The display's sounds, when the chair turns them on in Settings (off by default): a chime when a speech reaches 0:00
   and again 10 seconds over, and a softer tone 10 seconds before the end. Played with the browser's own audio, so a
   muted tab stays silent. Browsers only allow sound after a click on the page, so until then a button asks for one. */
// A second display tab open in the same browser plays each tone only once between them: the first tab to reach a mark
// notes it here, and the other stays quiet for that mark.
function first(mark: string): boolean {
  try {
    const k = "collex-chime";
    const [was, at] = (localStorage.getItem(k) ?? "").split("@");
    if (was === mark && Date.now() - Number(at) < 5000) return false;
    localStorage.setItem(k, `${mark}@${Date.now()}`);
  } catch { /* no storage: just play it */ }
  return true;
}
function useChime(c: ch.Chamber | null, now: number) {
  const ctx = useRef<AudioContext | null>(null);
  const last = useRef<{ key: string; rem: number } | null>(null);
  const [ready, setReady] = useState(false);
  const want = !!(c?.chime?.end || c?.chime?.warn);
  const make = () => {
    if (ctx.current || typeof window === "undefined") return ctx.current;
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    const a = new A();
    a.onstatechange = () => setReady(a.state === "running");
    setReady(a.state === "running");
    ctx.current = a;
    return a;
  };
  useEffect(() => { if (want) make(); }, [want]);
  useEffect(() => () => { void ctx.current?.close(); }, []);
  const tone = (freq: number, at: number, len: number, vol: number) => {
    const a = ctx.current;
    if (!a || a.state !== "running") return;
    const o = a.createOscillator();
    const g = a.createGain();
    const t0 = a.currentTime + at;
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + len + 0.05);
  };
  // Each speech's clock is followed on its own; a tone plays when the time left crosses a mark while it runs. A right of
  // reply is followed the same way on its own clock, and the speech underneath (paused) is left until the reply is over.
  const sp = c?.speech;
  const rp = c?.reply ?? null;
  const timer = rp ? rp.timer : c?.timer ?? null;
  const key = rp ? `reply|${rp.by}|${rp.to ?? ""}|${rp.timer.total}` : sp && sp.phase === "speech" && timer ? `${sp.who}|${sp.role}|${timer.label}|${timer.total}` : "";
  const rem = timer ? ch.remaining(timer, now) - ch.overtime(timer, now) : 0;
  useEffect(() => {
    const prev = last.current;
    last.current = key ? { key, rem } : null;
    if (!key || !prev || prev.key !== key || !want || rem >= prev.rem) return;
    const crossed = (mark: number) => prev.rem > mark && rem <= mark;
    if (c?.chime?.warn && crossed(10_000) && first(`${key}|warn`)) tone(660, 0, 0.35, 0.18);
    if (c?.chime?.end && (crossed(0) || crossed(-10_000)) && first(`${key}|${crossed(0) ? "end" : "over"}`)) { tone(880, 0, 0.6, 0.3); tone(660, 0.28, 0.8, 0.3); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, rem]);
  // Browsers only play sound after a click or key on the page: the first one on the display, wherever it lands, turns the sound on.
  useEffect(() => {
    if (!want || ready) return;
    const on = () => { void make()?.resume(); };
    document.addEventListener("pointerdown", on);
    document.addEventListener("keydown", on);
    return () => { document.removeEventListener("pointerdown", on); document.removeEventListener("keydown", on); };
  }, [want, ready]);
}

/** The time of day for the top strip, "10:42 am", moved on every few seconds. */
function useWallClock() {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), 5000);
    return () => clearInterval(i);
  }, []);
  return new Date(t).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
}

export default function ChamberDisplay() {
  const q = useSearchParams().get("c");
  const cloudId = isId(q) ? q : null;
  const { ready: authReady, session } = useAuth();
  const { c, status } = useChamber(cloudId, { signedIn: !!session, authReady, readOnly: true });
  const [full, setFull] = useState(false);
  useOfflineReady(); // keeps the display's own scripts, so it opens again without wifi
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => document.removeEventListener("fullscreenchange", onFull);
  }, []);

  const now = useNow(ch.running(c?.reply?.timer ?? null) || ch.running(c?.timer ?? null) || ch.running(c?.tr?.cauc?.clock ?? null));
  const wall = useWallClock();
  const left = c?.timer ? ch.remaining(c.timer, now) : 0;
  useChime(c ?? null, now);
  // The display's theme is the committee's, light unless the chair chose dark, whatever this device's own theme is. The
  // lock keeps the account's theme from taking over while it shows; leaving puts the device's own back.
  const dark = !!c?.screen?.dark;
  useLayoutEffect(() => {
    const root = document.documentElement;
    const was = root.dataset.theme;
    root.dataset.themeLock = "";
    root.dataset.theme = dark ? "dark" : "light";
    return () => { delete root.dataset.themeLock; if (was) root.dataset.theme = was; };
  }, [dark]);

  if (!mounted) return null; // the saved committee is only known in the browser

  // Two quiet icon buttons; the name appears on hover or focus.
  const fullLabel = full ? "Exit Full Screen" : "Full Screen";
  const tools = (
    <div className={d.tools}>
      <span className="tip" data-tip={fullLabel}><button type="button" className="button ghost iconbtn sm" aria-label={fullLabel} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>{full ? <Shrink /> : <Expand />}</button></span>
      <span className="tip" data-tip="Console"><Link href={cloudId ? `/chambers?c=${cloudId}` : "/chambers"} className="button ghost iconbtn sm" aria-label="Console"><Back /></Link></span>
    </div>
  );

  const name = (id: string | null) => (c ? ch.nameOf(c, id) : "");
  const amendment = c?.amend ? c.amendments.find((a) => a.id === c.amend!.id) : undefined;
  const subA = c?.amend?.sub ? c.amendments.find((a) => a.id === c.amend!.sub!.id) : undefined;
  const timer: Clock | null = c?.timer ? {
    text: ch.timerText(c.timer, now),
    state: ch.overtime(c.timer, now) > 0 ? "over" : left === 0 ? "up" : c.timer.endsAt === null ? "paused" : left <= 10_000 ? "low" : "running",
    pct: Math.min(100, (left / c.timer.total) * 100),
  } : null;
  // A right of reply has a clock of its own; the committee's (a speech's, a caucus's) waits, paused, underneath it.
  const rt = c?.reply?.timer ?? null;
  const rLeft = rt ? ch.remaining(rt, now) : 0;
  const replyClock: Clock | null = rt ? {
    text: ch.timerText(rt, now),
    state: ch.overtime(rt, now) > 0 ? "over" : rLeft === 0 ? "up" : rt.endsAt === null ? "paused" : rLeft <= 10_000 ? "low" : "running",
    pct: Math.min(100, (rLeft / rt.total) * 100),
  } : null;
  // The states that signed an amendment, as one quiet line of flags and names.
  const signatories = (a?: ch.Amendment) => a && a.backers.length > 0 && <Signatories names={a.backers.map((id) => name(id))} />;
  const amendPill = (a: ch.Amendment) => [a.how && { strike: "Strike", amend: "Amend", add: "Add" }[a.how], a.clause, `from ${name(a.by)}`];
  const motionOf = (id?: string) => (c && id ? c.tr?.motions.find((m) => m.id === id) : undefined);
  const k = c?.tr?.cauc ?? null;
  const kLeft = k?.clock ? ch.remaining(k.clock, now) : 0;
  const kClock: Clock | null = k?.clock ? {
    text: ch.clock(kLeft),
    state: kLeft === 0 ? "up" : !ch.running(k.clock) ? "paused" : kLeft <= 10_000 ? "low" : "running",
    pct: Math.min(100, (kLeft / k.clock.total) * 100),
  } : null;
  const doc = c ? ch.currentDoc(c) : undefined;
  const obsTag = (id: string) => (c && ch.observing(c, id, now) ? <em>Observer</em> : null);
  const sideOf = (sp: ch.Speech) => (c && c.tr && !ch.sided(c) && (sp.role === "speaker" || sp.role === "statement") && !sp.stance ? undefined : sp.side);
  const resNoun = c ? cap(ch.resNoun(c)) : "Resolution";
  const whoOf = (b?: Record<string, ch.Ballot>) => ({
    names: b ? (Object.fromEntries((["for", "against", "abstain"] as const).map((v) => [v, Object.entries(b).filter(([, x]) => x === v).map(([id]) => name(id)).filter(Boolean).sort()])) as Record<ch.Ballot, string[]>) : undefined,
  });
  // A question put to the vote reads large: as large as its length leaves room for.
  // A question over a vote is one line at one size, a step below a speaker's name, so the tally and who signed sit under it.
  const askK = (q: string) => (q.length <= 30 ? 0.66 : q.length <= 50 ? 0.58 : 0.5);
  const motionResult = (r: ch.Result) => {
    const m = motionOf(r.motion);
    return (
      <Screen kicker={m ? ch.motionPill(c!, m) : ["Motion"]} heading={(m ? ch.motionDetail(c!, m) : r.title) || undefined} k={askK((m ? ch.motionDetail(c!, m) : r.title) || "")}>
        <Votes r={r} verdict={{ passed: !!r.passed, text: r.passed ? "Motion Passes" : "Motion Fails" }} who={whoOf(r.ballots)} />
      </Screen>
    );
  };

  // `kind` tells the stage how to stand the composition: centred in the space, or from the top (the boards), or as a welcome.
  let kind: "moment" | "board" | "welcome" = "moment";
  // Who is next, for the bottom strip. Opening statements bring their own order.
  let upNext: { id: string; side?: ch.Side; plain?: boolean }[] | null = null;
  let headlined: string | null = null; // the next speaker, when the stage itself already names them: the strip below starts after them
  let mid: React.ReactNode;
  // The chair's message for the room while the floor is empty, as in a caucus.
  if (!c) {
    mid = status === "signin" ? (
      <Screen heading="Log in to see this committee"><div className={d.act}><Link href="/login" className="button lg">Log In</Link></div></Screen>
    ) : status === "denied" ? (
      <Screen heading="This committee isn’t shared with you" lines={["Ask the person who runs it to add the email on your Collex account."]} />
    ) : status === "loading" || cloudId ? null : (
      <Screen heading="Nothing to show yet" lines={["Open a committee in the console, then keep this window open beside it."]} />
    );
  } else if (c.reply) {
    // A right of reply takes the stage from whatever it interrupted (a speech, a point, a caucus) until the chair ends it.
    mid = <Screen kicker={["Right of Reply", c.reply.to && `to ${name(c.reply.to)}`]} name={name(c.reply.by)} clock={replyClock} />;
  } else if (c.speech) {
    const sp = c.speech;
    const kLine = c.tr && k?.kind === "mod" && c.step === "caucus" ? k.topic : null; // the caucus's time left is in the bottom strip
    const points = ch.takingPoints(sp);
    const taken = sp.pois > 0 ? `${sp.pois} ${sp.pois === 1 ? "point" : "points"} of information taken` : null;
    mid = sp.phase === "ask" ? (
      <Screen kicker={["Point of Information", `for ${name(sp.who)}`]} name={name(sp.asker)} clock={timer} ink />
    ) : sp.phase === "answer" ? (
      <Screen kicker={["Reply", `to ${name(sp.asker)}`]} name={name(sp.who)} clock={timer} />
    ) : sp.phase === "after" && points ? (
      <Screen kicker={["Points of Information"]} name={name(sp.who)} lines={[taken]} />
    ) : (
      <Screen kicker={sp.from ? [`Yielded by ${name(sp.from).length > 20 ? ch.shortName(name(sp.from)) : name(sp.from)}`, sideOf(sp) && SIDE[sp.side]] : [sp.role !== "speaker" && ch.roleName(c, sp.role), sideOf(sp) && !mainRole(sp.role) && SIDE[sp.side]]} side={sideOf(sp)} name={name(sp.who)}
        lines={[kLine]} clock={sp.phase === "speech" ? timer : null} />
    );
  } else if (c.explain?.who) {
    const e = c.explain.who;
    mid = <Screen kicker={["Explanation of Vote", e.side === "for" ? "Yes with Rights" : "No with Rights"]} side={e.side} name={name(e.id)} clock={timer} />;
  } else if (c.step === "welcome") {
    kind = "welcome";
    mid = (
      <>
        <p className={d.welcomeTo}>Welcome to</p>
        <WelcomeName name={c.name} />
        {c.topic && <p className={d.welcomeTopic}>{c.topic}</p>}
      </>
    );
  } else if (c.step === "pick") {
    mid = (
      <Screen heading={c.tr && doc ? doc.title : "Choosing the Speakers"} kicker={c.tr ? [resNoun] : undefined}>
        <dl className={d.roles} style={{ "--k": Math.min(...(["proposer", "seconder", "opposer"] as const).map((r) => fitRole(name(c.roles[r])))) } as React.CSSProperties}>
          {([["proposer", "Proposer"], ["seconder", c.tr ? ch.roleName(c, "seconder") : "Seconder"], ["opposer", "Opposer"]] as const).map(([r, label]) => (
            <div key={r} className={d.role}><dt>{label}</dt><dd data-empty={!c.roles[r]}>{c.roles[r] ? <><Flag name={name(c.roles[r])} size={96} />{name(c.roles[r])}</> : r === "opposer" ? "None" : "\u2014"}</dd></div>
          ))}
        </dl>
      </Screen>
    );
  } else if (c.step === "roll") {
    const n = ch.rollCount(c);
    kind = "board";
    mid = (
      <Screen heading="Roll Call" k={0.8}>
        <Votes r={{ yes: n.voting, no: n.present, abstain: n.absent }} labels={["Voting (P&V)", "Present (P)", "Absent (A)"]} small roll />
        <RollBoard c={c} tag={obsTag} />
      </Screen>
    );
  } else if (c.poll?.kind === "motion") {
    const m = motionOf(c.poll.motion);
    mid = (
      <Screen kicker={m ? ch.motionPill(c, m) : ["Motion"]} heading={m ? ch.motionDetail(c, m) || ch.MOTION_LABEL[m.kind] : c.poll.title} k={askK(m ? ch.motionDetail(c, m) || ch.MOTION_LABEL[m.kind] : c.poll.title)}>
        <Votes r={c.poll} who={whoOf(c.poll.ballots)} />
      </Screen>
    );
  } else if (c.step === "statements") {
    upNext = ch.upcomingStatements(c, 3).map((id) => ({ id, plain: true }));
    mid = <Screen heading="Opening Statements" />;
  } else if (c.step === "general") {
    mid = c.result?.kind === "motion" ? motionResult(c.result)
      : c.style ? (() => { const up = ch.nextCandidate(c); if (up) headlined = up.id; return <Screen heading={"General Speakers’ List"} lines={[up ? `Next: ${name(up.id)}` : "The floor is open"]} />; })()
      : <Screen heading="The chair is choosing a resolution" />;
  } else if (c.step === "caucus" && c.tr && k?.kind === "mod") {
    mid = <Screen kicker={["Moderated Caucus"]} heading={k.topic} clock={kClock} dominant />;
  } else if (c.step === "caucus") {
    const kNote = ch.caucusNote(c).trim() || undefined;
    mid = <Screen heading={k?.kind === "final" ? "Final Unmoderated Caucus" : c.tr ? "Unmoderated Caucus" : "Caucus"} k={0.78} note={kNote} clock={timer} dominant />;
  } else if (c.step === "amend" && amendment && subA) {
    const subPill = ["Amendment to the amendment", `from ${name(subA.by)}`];
    mid = c.poll ? (
      <Screen kicker={subPill} heading="Adopt this amendment to the amendment?" k={askK("Adopt this amendment to the amendment?")}><Votes r={c.poll} who={whoOf(c.poll.ballots)} /></Screen>
    ) : (
      <Screen kicker={subPill} quote={subA.text} lines={[`Instead of: “${amendment.text}”`]} />
    );
  } else if (c.step === "amend" && amendment) {
    const stage = c.amend?.stage;
    const r = c.result && c.result.amendment === amendment.id && c.result.kind === "debate" ? c.result : null;
    // The ruling on whether to debate stays up until the next vote begins (when it failed, that is the vote to adopt, with no votes yet).
    const ruling = r && (stage === "debate" || (stage === "vote" && c.poll && c.poll.yes + c.poll.no + c.poll.abstain === 0)) ? r : null;
    mid = ruling ? (
      <Screen kicker={amendPill(amendment)} quote={amendment.text}>
        <Votes r={ruling} verdict={{ passed: ruling.passed, text: ruling.passed ? "Debate Approved" : "Debate Not Approved" }} small />
        {signatories(amendment)}
      </Screen>
    ) : c.poll ? (
      <Screen kicker={amendPill(amendment)} heading={stage === "ask" ? "Debate this amendment?" : "Adopt this amendment?"} k={askK("Adopt this amendment?")}>
        <Votes r={c.poll} who={whoOf(c.poll.ballots)} />
        {signatories(amendment)}
      </Screen>
    ) : (
      <Screen kicker={amendPill(amendment)} quote={amendment.text}>{signatories(amendment)}</Screen>
    );
  } else if (c.step === "vote" || c.step === "closed") {
    // The vote and its result are laid out alike, so the states on the board stay in the same place from the first
    // ballot to the result, and on every page.
    const n = ch.count(c);
    const o = c.step === "closed" ? c.outcome : null;
    const struck = o ? (o.struck?.length ? `Struck: ${o.struck.join("; ")}` : null)
      : ch.divisionPart(c) === null && c.divide?.parts.some((x) => x.result === "failed") ? `Struck: ${c.divide.parts.filter((x) => x.result === "failed").map((x) => x.label).join("; ")}` : null;
    const note = o ? struck : ch.partText(c) ?? struck;
    kind = "board";
    mid = (
      <Screen kicker={c.tr && doc ? [doc.title] : undefined} heading={o ? undefined : "Roll Call Vote"} k={0.72}>
        <Votes r={o ?? n} verdict={o ? { passed: o.passed, text: o.passed ? `${resNoun} Passes` : `${resNoun} Does Not Pass` } : undefined} />
        {note && <p className={d.oneLine} title={note}>{note}</p>}
        <VoteBoard c={c} tag={obsTag} />
      </Screen>
    );
  } else if (c.step === "ended") {
    kind = "welcome";
    mid = (
      <>
        <h1 className={d.heading} style={{ "--k": 1.3 } as React.CSSProperties}>Thank You</h1>
        <p className={d.welcomeTopic}>{c.name} has ended</p>
      </>
    );
  } else if (c.step === "closing") {
    const todo = ch.closingRoles(c).filter((r) => !c.closers.includes(r.id));
    const shown = c.tr ? todo.slice(0, 1) : todo; // Trinity: one at a time, in order
    // With no opposer the third place still shows, as None, so the room sees there is no one to speak against.
    const none = !c.tr && shown.length > 0 && !c.roles.opposer;
    mid = shown.length ? (
      <Screen kicker={[c.tr ? "Closing" : "Closing Speeches"]}>
        {/* Every name at one size: the size the longest of them fits at. */}
        <dl className={d.roles} style={{ "--k": Math.min(...shown.map((r) => fitRole(name(r.id)))) } as React.CSSProperties}>
          {shown.map((r) => <div key={r.id} className={d.role}><dt>{ch.roleName(c, r.role)}</dt><dd><Flag name={name(r.id)} size={96} />{name(r.id)}</dd></div>)}
          {none && <div className={d.role}><dt>Opposer</dt><dd data-empty="true">None</dd></div>}
        </dl>
      </Screen>
    ) : <Screen kicker={[c.tr ? "Closing" : "Closing Speeches"]} heading="The vote is next" />;
  } else if (c.step === "floor" && c.result?.kind === "amendment" && c.amendments.some((a) => a.id === c.result?.amendment)) {
    const r = c.result;
    mid = (
      <Screen kicker={[`${r.yes} For · ${r.no} Against · ${r.abstain} Abstaining`]} heading={r.passed ? "This Amendment Passes" : "This Amendment Fails"}
        lines={[r.passed && "Please make the relevant changes to your resolution."]} />
    );
  } else {
    const who = c.step === "proposer" ? c.roles.proposer : c.step === "seconder" ? c.roles.seconder : c.step === "opposer" ? c.roles.opposer : null;
    const role = c.step === "proposer" ? "Proposer" : c.step === "seconder" ? (c.tr ? ch.roleName(c, "seconder") : "Seconder") : "Opposer";
    mid = who
      ? <Screen kicker={[role]} side={c.step === "opposer" ? "against" : "for"} name={name(who)} />
      : c.tr
        ? (c.result?.kind === "motion" ? motionResult(c.result) : <Screen heading={`${resNoun} debate`} lines={[doc?.title]} />)
        : (() => { // Evatt: the speakers' list on the resolution comes first; amendments only when no one is listed
          const up = ch.nextCandidate(c);
          if (up) headlined = up.id;
          // A state yielded to is named as such while it waits to be called: "Yielded by UK · Next to Speak In Favour".
          const py = ch.pendingYield(c);
          const by = py?.id === up?.id && py?.from ? name(py.from) : null;
          if (up) return <Screen kicker={[by ? `Yielded by ${by.length > 20 ? ch.shortName(by) : by}` : "Speakers’ list", `Next to Speak ${SIDE[up.side]}`]} side={up.side} name={name(up.id)} />;
          if (c.amendments.some((a) => a.status === "waiting")) return <Screen heading="Amendments" />;
          return <Screen heading={"Speakers’ list"} />;
        })();
  }

  // While someone speaks in a caucus (a moderated one, or the debate on an amendment), its own time left sits in the bottom strip.
  const kBottom = c?.speech && !c.reply && c.tr && k?.clock && ((k.kind === "mod" && c.step === "caucus") || c.step === "amend") ? ch.clock(kLeft) : null;
  if (c?.screen?.noNext) upNext = [];
  else if (!upNext) {
    const listed = !!c && ch.listOpen(c);
    const order = c && listed ? ch.speakingOrder(c) : [];
    // In the order they will be called, three at most; the one the stage already names is not named again.
    upNext = (headlined && order[0]?.id === headlined ? order.slice(1) : order).slice(0, 3)
      .map((x) => ({ id: x.id, side: c && (ch.sided(c) || x.stance) ? x.side : undefined, plain: (c && !ch.sided(c) && !x.stance) || undefined }));
  }
  // A fresh composition rises in when the floor changes hands or the step moves on; a ticking clock or a new ballot doesn't move it.
  const moment = c ? [c.step, c.reply?.by, c.reply?.to, c.speech?.who, c.speech?.phase, c.speech?.asker, c.explain?.who?.id, c.poll?.title, c.result?.title, c.amend?.stage, c.amend?.sub?.id].join("|") : status;
  const photo = c?.background ? ({ "--photo": `url("${c.background}")`, "--bgw": `${100 - c.backgroundStrength}%`, "--photo-pos": c.backgroundAt ? `${c.backgroundAt[0]}% ${c.backgroundAt[1]}%` : "center", "--photo-zoom": (c.backgroundZoom ?? 100) / 100 } as React.CSSProperties) : undefined;
  const body = (
    <div className={d.stage} data-ui="display" data-photo={photo ? "" : undefined} style={photo}>
      <header className={d.top}>
        <p className={d.ident}><b>{c?.name ?? "Committees"}</b></p>
        <p className={d.where}><span className="num">{wall}</span></p>
        {tools}
        <span className={d.brand} role="img" aria-label="Collex"><Mark size={16} /></span>
      </header>
      <main id="top" className={d.main} data-kind={kind}>
        <DialCtx.Provider value={!!c?.screen?.dial}><div key={moment} className={d.moment}>{mid}</div></DialCtx.Provider>
      </main>
      {((c && upNext.length > 0) || kBottom || (c?.showJoin && cloudId)) && <footer className={d.lower} data-dense={upNext.reduce((n, x) => n + ch.shortName(name(x.id)).length, 0) > 56 || undefined}>
        <div className={d.next}>
          {c && upNext.length > 0 && (
            <>
              <span className={d.lowerLabel}>Next</span>
              <ol>{upNext.map((x) => <li key={x.id} data-side={x.side} data-plain={x.plain}><Flag name={name(x.id)} size={32} /><span className={d.nextName} title={name(x.id)}>{ch.shortName(name(x.id))}</span></li>)}</ol>
            </>
          )}
        </div>
        <div className={d.end}>
          {kBottom && <span className={d.caucLeft} role="timer"><span className={d.lowerLabel}>Caucus</span><b className="num">{kBottom}</b> left</span>}
          {c?.showJoin && cloudId && <JoinCode cid={cloudId} />}
        </div>
      </footer>}
    </div>
  );
  // Over the site's own header and footer, which this window has no use for.
  return createPortal(body, document.body);
}
