import * as ch from "./chamber";
import type { Chamber } from "./chamber";

// The committee's analytics as one printed report for the chairs (the browser saves it as a PDF): what each state did,
// the chairs' marks, their private notes and the feedback they wrote for each delegate, the roll, every vote and motion,
// the activity and the minutes. The figures come from the same functions as the Analytics panel, so the paper and the
// screen agree. For the chairs only: it holds the marks and the private notes, which delegates are never sent.

const TZ = "Australia/Sydney";
const esc = (t: string) => t.replace(/[&<>"']/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]!);
const plural = (n: number, w: string, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;

/** "10:42 am", Sydney time. */
export const timeOf = (at: number) => new Date(at).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", timeZone: TZ });
/** "Saturday 28 November 2026", Sydney time. */
export const dayOf = (at: number) => new Date(at).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const dayKey = (at: number) => new Date(at).toLocaleDateString("en-CA", { timeZone: TZ });
const parts = (at: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { d: p.day, m: p.month, y: p.year };
};
/** The day or days of the session: "28 November 2026", "28–29 November 2026", "30 November – 1 December 2026". */
export function dateRange(from: number, to: number): string {
  const a = parts(from), b = parts(to);
  if (dayKey(from) === dayKey(to)) return `${a.d} ${a.m} ${a.y}`;
  if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
  return `${a.d}–${b.d} ${a.m} ${a.y}`;
}

export type Vote = {
  at: number; question: string; yes: number; no: number; abstain: number; needed: number | null;
  /** In the committee's own words: Passed, Failed, Kept or Struck. */
  result: string; passed: boolean; overruled: boolean; reopened: boolean;
  /** By roll call: the states that voted each way, as the minutes recorded them. */
  ballots: { for: string; against: string; abstain: string } | null;
};

const TALLY = String.raw`(\d+) for, (\d+) against, (\d+) abstaining(?:, (\d+) needed)?(, overruled)?(?:\. By roll call\. For: (.*?)\. Against: (.*?)\. Abstaining: (.*?))?`;
// "Amendment from France passed (…)", "Motion failed (…): title", "Amendment to be debated (…)", "Not to be debated (…); straight to the vote"
const PAREN = new RegExp(String.raw`^(.*?) \(${TALLY}\)(?=$|[:.;])(.*)$`, "s");
const RESOLUTION = /^Resolution (approved|not approved): (\d+) for, (\d+) against, (\d+) abstaining(?:, (\d+) needed)?/;
const PART = /^Part (\d+) of the resolution \((.*)\) (kept|struck): (\d+) for, (\d+) against, (\d+) abstaining(?:, (\d+) needed)?/s;
const INTRODUCED = /^(?:Resolution introduced|Next resolution): (.+)$/s;
const READ = /^(Amendment from .+) read to the council$/s;

/** Every vote the minutes recorded, oldest first. The minutes are the only place every vote is kept with its count:
    the committee itself holds only the latest. */
export function votesFrom(c: Chamber): Vote[] {
  const out: Vote[] = [];
  let title: string | null = null;
  let amendment: string | null = null;
  const later = (i: number) => c.log.slice(i + 1).some((e) => INTRODUCED.test(e.text));
  const n = (s: string | undefined) => (s === undefined ? null : Number(s));
  c.log.forEach((e, i) => {
    const t = e.text;
    let m: RegExpMatchArray | null;
    if ((m = t.match(INTRODUCED))) { title = m[1]; return; }
    if ((m = t.match(READ))) { amendment = m[1]; return; }
    if (t === "Vote reopened") {
      for (let j = out.length - 1; j >= 0; j--) if (out[j].question.startsWith("Resolution")) { out[j].reopened = true; break; }
      return;
    }
    if ((m = t.match(RESOLUTION))) {
      // Before any resolution was introduced in the minutes: the one the last speech before the vote was on, or, for an
      // Evatt council that has had only the one, its topic.
      const spoke = c.stats.filter((x) => x.at <= e.at && x.res).at(-1)?.res;
      const name = title ?? spoke ?? (!c.tr && !later(i) ? c.topic : null);
      const passed = m[1] === "approved";
      out.push({ at: e.at, question: name ? `Resolution: ${name}` : "Resolution", yes: +m[2], no: +m[3], abstain: +m[4], needed: n(m[5]), result: passed ? "Passed" : "Failed", passed, overruled: false, reopened: false, ballots: null });
      return;
    }
    if ((m = t.match(PART))) {
      const passed = m[3] === "kept";
      out.push({ at: e.at, question: `Part ${m[1]} of the resolution: ${m[2]}`, yes: +m[4], no: +m[5], abstain: +m[6], needed: n(m[7]), result: passed ? "Kept" : "Struck", passed, overruled: false, reopened: false, ballots: null });
      return;
    }
    if ((m = t.match(PAREN))) {
      const head = m[1], rest = m[10] ?? "";
      let question: string, passed: boolean;
      const verb = head.match(/^(.*) (passed|failed)$/s);
      if (head === "Amendment to be debated" || head === "Not to be debated") {
        passed = head === "Amendment to be debated";
        question = amendment ? `Debate the ${amendment[0].toLowerCase()}${amendment.slice(1)}` : "Debate the amendment";
      } else if (verb && verb[1] === "Motion") {
        passed = verb[2] === "passed";
        question = `Motion: ${rest.replace(/^:\s*/, "").replace(/\. It could not be carried out now.*$/s, "")}`;
      } else if (verb) {
        passed = verb[2] === "passed";
        question = verb[1];
      } else return;
      out.push({
        at: e.at, question, yes: +m[2], no: +m[3], abstain: +m[4], needed: n(m[5]), result: passed ? "Passed" : "Failed", passed, overruled: !!m[6], reopened: false,
        ballots: m[7] !== undefined ? { for: m[7], against: m[8], abstain: m[9] } : null,
      });
    }
  });
  return out;
}

/** Rights of reply, oldest first. Every procedure records one as a "right" stat; a Trinity or Standard committee also
    keeps it, with its outcome, in its own list (which is all a committee saved before every procedure had them has).
    The same reply in both is counted once. */
export function repliesOf(c: Chamber): { at: number; by: string; to: string | null; outcome: string | null; secs: number | null }[] {
  const kept = (c.tr?.replies ?? []).map((r) => ({ at: r.at, by: r.by, to: r.to, outcome: r.outcome as string | null, secs: null as number | null }));
  for (const x of c.stats) {
    if ((x.kind as string) !== "right") continue;
    const same = kept.find((r) => r.by === x.who && r.at === x.at);
    if (same) same.secs = x.secs;
    else kept.push({ at: x.at, by: x.who, to: x.with ?? null, outcome: null, secs: x.secs });
  }
  return kept.sort((a, b) => a.at - b.at);
}

export type StateRow = {
  id: string; name: string; roles: string[]; speeches: number; secs: number; asked: number; answered: number; replies: number;
  amendments: number; signed: number; marks: number[]; total: number;
  /** The chairs' private notes (never released), and the feedback written for the delegate (sent when marks are released). */
  memo: string; feedback: string;
};
export type Report = {
  title: string; procedure: string; topic: string; conference: string; dates: string;
  resolutions: { title: string; result: string }[];
  figures: { label: string; value: string }[];
  rollHeads: string[]; roll: { name: string; marks: string[] }[];
  marks: string[]; states: StateRow[];
  notes: { name: string; total: number; memo: string; feedback: string }[];
  votes: Vote[];
  motions: { at: number; motion: string; by: string; result: string }[];
  replies: { at: number; by: string; to: string; outcome: string; secs: number | null }[];
  activity: { at: number; who: string; what: string; secs: number | null }[];
  minutes: { at: number; text: string }[];
  /** The minutes keep their latest lines only, so the earliest may be gone. */
  minutesCut: boolean;
  /** More than one day: the minutes and activity say which day each line is from. */
  days: boolean;
  /** The organisers' copy: no chairs' marks or notes, and no votes or minutes (the secretariat's wall holds neither). */
  lean?: boolean;
};

const ATTEND: Record<ch.Attend, string> = { absent: "Absent", present: "Present", voting: "Present and voting" };
const MOTION_RESULT: Record<ch.Motion["status"], string> = { passed: "Passed", failed: "Failed", withdrawn: "Withdrawn", waiting: "Not voted on" };
const OUTCOME: Record<string, string> = { apologised: "Apologised", withdrew: "Withdrew", refused: "Refused" };

/** Whether there is anything to put in a report beyond the empty committee. */
export function hasActivity(c: Chamber): boolean {
  return c.stats.length > 0 || c.log.length > 1 || Object.keys(c.roll).length > 0
    || Object.values(c.scores ?? {}).some((sc) => String(sc?.note ?? "").trim() || String(sc?.memo ?? "").trim() || ch.SCORE_KEYS.some((k) => Number(sc?.[k]) > 0));
}

export function reportData(c: Chamber, opts: { conference?: string | null; /** The organisers' copy, built from what their wall holds. */ lean?: boolean } = {}): Report {
  const name = (id: string | null | undefined) => (id ? ch.nameOf(c, id) || "A removed state" : "");
  const t = c.tr;
  const replies = repliesOf(c);
  const sum = ch.summary(c);
  const states: StateRow[] = sum.map((r) => {
    const sc = ch.scoreOf(c, r.id);
    return {
      ...r,
      roles: (["proposer", "seconder", "opposer"] as const).filter((k) => c.roles[k] === r.id).map((k) => ch.roleName(c, k)),
      replies: replies.filter((x) => x.by === r.id).length,
      marks: ch.SCORE_KEYS.map((k) => sc[k]), total: ch.scoreTotal(sc), memo: ch.memoOf(c, r.id).trim(), feedback: sc.note.trim(),
    };
  }).sort((a, b) => b.secs - a.secs || b.speeches - a.speeches || a.name.localeCompare(b.name)); // as By State sorts

  const times = [...c.stats.map((x) => x.at), ...c.log.map((x) => x.at)].filter((x) => Number.isFinite(x) && x > 0);
  const from = times.length ? Math.min(...times) : 0, to = times.length ? Math.max(...times) : 0;
  const votes = votesFrom(c);

  // The roll: each one taken before it was taken again (Trinity and Standard), oldest first, then the one in force.
  const kept = Object.entries(t?.rolls ?? {}).map(([k, v]) => ({ at: Number(k), v })).filter((x) => Number.isFinite(x.at)).sort((a, b) => a.at - b.at);
  const plausible = (at: number) => at > 946684800000; // after 2000: a real moment, not an old placeholder
  const days = times.length > 0 && dayKey(from) !== dayKey(to);
  const short = (at: number) => new Date(at).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: TZ });
  const rollHeads = kept.length ? [...kept.map((x, i) => (plausible(x.at) ? `Roll ${i + 1}, to ${timeOf(x.at)}${days ? ` ${short(x.at)}` : ""}` : `Roll ${i + 1}`)), "Current Roll"] : ["Roll"];
  const mark = (r: Record<string, ch.Attend>, id: string) => (r[id] ? ATTEND[r[id]] ?? r[id] : "Not marked");
  const byName = [...c.delegates].sort((a, b) => a.name.localeCompare(b.name, "en-AU", { sensitivity: "base" }));
  const roll = byName.map((d) => ({ name: d.name, marks: [...kept.map((x) => mark(x.v, d.id)), mark(c.roll, d.id)] }));

  const speeches = sum.reduce((n, r) => n + r.speeches, 0);
  const secs = sum.reduce((n, r) => n + r.secs, 0);
  const count = (k: ch.StatKind) => c.stats.filter((x) => x.kind === k).length;
  const motions = t?.motions ?? [];
  const docs = t?.docs ?? [];
  const resVotes = votes.filter((v) => v.question.startsWith("Resolution") && !v.reopened);
  const all: { label: string; value: string }[] = [
    { label: "States", value: String(c.delegates.length) },
    { label: "Speeches", value: String(speeches) },
    { label: "Speaking Time", value: ch.clock(secs * 1000) },
    { label: "POIs Asked", value: String(count("poi")) },
    { label: "POIs Answered", value: String(count("reply")) },
    { label: "Amendments Submitted", value: String(count("amendment")) },
    { label: "Amendments Signed", value: String(count("signatory")) },
    { label: "Rights of Reply", value: String(replies.length) },
    { label: "Votes Taken", value: String(votes.length) },
    { label: "Resolutions Passed", value: String(t ? docs.filter((d) => d.result === "passed").length : resVotes.filter((v) => v.passed).length) },
    { label: "Resolutions Failed", value: String(t ? docs.filter((d) => d.result === "failed").length : resVotes.filter((v) => !v.passed).length) },
    ...(t ? [
      { label: "Motions Passed", value: String(motions.filter((m) => m.status === "passed").length) },
      { label: "Motions Failed", value: String(motions.filter((m) => m.status === "failed").length) },
      ...(Object.keys(ch.POINT_LABEL) as ch.PointKind[]).map((k) => ({ label: `Points of ${ch.POINT_LABEL[k]}`, value: String(t.points.filter((p) => p.kind === k).length) })),
    ] : []),
  ];

  // The organisers' copy leaves out the figures counted from the minutes, which their wall doesn't hold.
  const fromMinutes = t ? ["Votes Taken"] : ["Votes Taken", "Resolutions Passed", "Resolutions Failed"];
  const figures = opts.lean ? all.filter((f) => !fromMinutes.includes(f.label)) : all;

  return {
    title: c.name.trim() || "Committee",
    procedure: ch.procedureName(c),
    topic: c.topic.trim(),
    conference: (opts.conference ?? "").trim(),
    dates: times.length ? dateRange(from, to) : "",
    resolutions: docs.map((d) => ({ title: d.title, result: d.result === "passed" ? "Passed" : d.result === "failed" ? "Failed" : "Not voted on" })),
    figures, rollHeads, roll,
    ...(opts.lean ? { lean: true } : {}),
    marks: ch.SCORE_KEYS.map((k) => ch.SCORE_LABEL[k]),
    states,
    notes: states.filter((r) => r.memo || r.feedback).map((r) => ({ name: r.name, total: r.total, memo: r.memo, feedback: r.feedback })), // in the table's order
    votes,
    motions: [...motions].sort((a, b) => a.at - b.at).map((m) => ({ at: m.at, motion: [ch.MOTION_LABEL[m.kind] ?? m.kind, ch.motionDetail(c, m)].filter(Boolean).join(": "), by: name(m.by), result: MOTION_RESULT[m.status] ?? m.status })),
    replies: replies.map((r) => ({ at: r.at, by: name(r.by), to: r.to ? name(r.to) : "", outcome: r.outcome ? OUTCOME[r.outcome] ?? r.outcome : "", secs: r.secs })),
    activity: c.stats.map((x) => ({
      at: x.at, who: name(x.who),
      what: `${ch.statLabel(c, x.kind) ?? x.kind}${x.with ? (x.kind === "signatory" ? ` on ${name(x.with)}’s` : ` to ${name(x.with)}`) : ""}`,
      secs: x.kind === "amendment" || x.kind === "signatory" ? null : x.secs,
    })),
    minutes: c.log.map((e) => ({ at: e.at, text: e.text })),
    minutesCut: c.log.length >= ch.LOG_MAX,
    days,
  };
}

/* The page. Everything is set in the site's own typefaces; navy marks the title and the head of each table, and the
   rest is black on white with hairlines, so it prints cleanly in black and white too. */
export const REPORT_CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;color:#111;font-family:var(--sans);font-size:10pt;line-height:1.4;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4 portrait;margin:16mm 14mm 18mm;@bottom-right{content:counter(page) " of " counter(pages);font-family:var(--sans);font-size:8pt;color:#666}}
header{padding-bottom:4mm;border-bottom:0.6mm solid #213a73;margin-bottom:6mm}
h1{margin:0;font-family:var(--serif);font-weight:700;font-size:30pt;line-height:1.05;letter-spacing:-0.03em;word-spacing:0.1em;overflow-wrap:anywhere}
.meta{margin:2.5mm 0 0;color:#444;font-size:10pt}
.meta b{font-weight:600;color:#111}
.res{margin:1.5mm 0 0;padding:0;list-style:none;color:#444}
.res li{margin:0.6mm 0}
.credit{margin:3mm 0 0;font-size:8pt;color:#666}
h2{margin:8mm 0 2.5mm;font-size:12pt;font-weight:600;break-after:avoid;page-break-after:avoid}
h2 small{font-weight:400;color:#666;font-size:8.5pt;margin-left:2mm}
.figs{display:grid;grid-template-columns:repeat(5,1fr);border-top:0.2mm solid #c9c9c9;border-left:0.2mm solid #c9c9c9}
.fig{padding:1.6mm 2.2mm;border-right:0.2mm solid #c9c9c9;border-bottom:0.2mm solid #c9c9c9;break-inside:avoid}
.fig span{display:block;font-size:7.5pt;color:#666}
.fig b{display:block;font-size:12pt;font-weight:600;margin-top:0.5mm}
table{width:100%;border-collapse:collapse;font-size:9pt}
thead{display:table-header-group}
th{text-align:left;font-weight:600;font-size:8pt;color:#444;padding:0 1.6mm 1.6mm;border-bottom:0.4mm solid #213a73;vertical-align:bottom}
thead tr.grp th{border-bottom:0.2mm solid #c9c9c9;padding-bottom:1mm;text-align:center}
thead tr.grp th:first-child{border-bottom:0}
td{padding:1.5mm 1.6mm;border-bottom:0.2mm solid #d9d9d9;vertical-align:top;overflow-wrap:break-word}
tr{break-inside:avoid;page-break-inside:avoid}
.n{text-align:right;width:1%}
td.n{white-space:nowrap}
.t{white-space:nowrap;width:1%;color:#444}
.st{font-weight:500;min-width:36mm}
.role{display:block;font-size:7pt;color:#666;font-weight:400}
.tot{font-weight:600}
.sep{border-left:0.2mm solid #c9c9c9}
.day td{padding-top:3.5mm;font-weight:600;border-bottom:0.2mm solid #111}
tbody.keep{break-inside:avoid;page-break-inside:avoid}
.sub{font-size:7.5pt;color:#555;margin-top:0.8mm}
.none{color:#666;margin:0}
.note{margin:0 0 4mm;orphans:3;widows:3}
.note h3{margin:0 0 1mm;font-size:10pt;font-weight:600;break-after:avoid;page-break-after:avoid}
.note h3 span{font-weight:400;color:#666;margin-left:2mm}
.note h4{margin:1.8mm 0 0.6mm;font-size:8pt;font-weight:600;color:#333;letter-spacing:0;break-after:avoid;page-break-after:avoid}
.note p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.fine{margin:2mm 0 0;font-size:7.5pt;color:#666}
`;

const none = (what: string) => `<p class="none">${esc(what)}</p>`;
const section = (title: string, body: string, extra = "") => `<section><h2>${esc(title)}${extra ? `<small>${esc(extra)}</small>` : ""}</h2>${body}</section>`;

// The rows of a table in time order, as its bodies; past one day, a line for each new day, kept on the same page as the
// first row under it.
function timed<T extends { at: number }>(rows: T[], days: boolean, cols: number, cell: (r: T) => string): string {
  if (!days) return `<tbody>${rows.map(cell).join("")}</tbody>`;
  const groups: T[][] = [];
  let last = "";
  for (const r of rows) { const k = dayKey(r.at); if (k !== last) groups.push([]); groups[groups.length - 1].push(r); last = k; }
  return groups.map((g) => `<tbody class="keep"><tr class="day"><td colspan="${cols}">${esc(dayOf(g[0].at))}</td></tr>${cell(g[0])}</tbody>`
    + (g.length > 1 ? `<tbody>${g.slice(1).map(cell).join("")}</tbody>` : "")).join("");
}

export function reportHtml(r: Report): string {
  const meta = [
    r.conference && `<b>${esc(r.conference)}</b>`,
    esc(r.procedure),
    r.dates && esc(r.dates),
    esc(plural(r.states.length, "state")),
  ].filter(Boolean).join(" &middot; ");
  const head = `<header><h1>${esc(r.title)}</h1>`
    + (r.topic ? `<p class="meta"><b>Topic:</b> ${esc(r.topic)}</p>` : "")
    + (r.resolutions.length ? `<ul class="res">${r.resolutions.map((x) => `<li><b>Resolution:</b> ${esc(x.title)} &middot; ${esc(x.result)}</li>`).join("")}</ul>` : "")
    + `<p class="meta">${meta}</p><p class="credit">Compiled with Collex</p></header>`;

  const figures = section("Summary", `<div class="figs">${r.figures.map((f) => `<div class="fig"><span>${esc(f.label)}</span><b>${esc(f.value)}</b></div>`).join("")}</div>`);

  const mk = r.marks.length;
  const states = section("By State", r.states.length ? `<table><thead>`
    + (r.lean ? "" : `<tr class="grp"><th></th><th colspan="7">Activity</th><th colspan="${mk + 1}" class="sep">Chairs&rsquo; Marks</th></tr>`)
    + `<tr><th>State</th><th class="n">Speeches</th><th class="n">Speaking Time</th><th class="n">POIs Asked</th><th class="n">POIs Answered</th><th class="n">Rights of Reply</th><th class="n">Amendments</th><th class="n">Signed</th>`
    + (r.lean ? "" : r.marks.map((m, i) => `<th class="n${i === 0 ? " sep" : ""}">${esc(m)}</th>`).join("") + `<th class="n">Total</th>`) + `</tr></thead><tbody>`
    + r.states.map((s) => `<tr><td class="st">${esc(s.name)}${s.roles.map((x) => `<span class="role">${esc(x)}</span>`).join("")}</td>`
      + `<td class="n">${s.speeches}</td><td class="n">${ch.clock(s.secs * 1000)}</td><td class="n">${s.asked}</td><td class="n">${s.answered}</td><td class="n">${s.replies}</td><td class="n">${s.amendments}</td><td class="n">${s.signed}</td>`
      + (r.lean ? "" : s.marks.map((m, i) => `<td class="n${i === 0 ? " sep" : ""}">${Number(m) || 0}</td>`).join("") + `<td class="n tot">${Number(s.total) || 0}&thinsp;/&thinsp;${mk * 10}</td>`) + `</tr>`).join("")
    + `</tbody></table><p class="fine">${r.lean ? "Sorted by speaking time. The chairs&rsquo; marks and notes, the votes and the minutes stay with the chairs." : "Sorted by speaking time. Each mark is out of 10."}</p>` : none("No states in this committee."));

  // Two kinds of writing, each under its own name: only the feedback is ever sent to a delegate.
  const written = (title: string, text: string) => (text ? `<h4>${esc(title)}</h4><p>${esc(text)}</p>` : "");
  const notes = section("Chairs’ Notes", r.notes.length
    ? r.notes.map((x) => `<div class="note"><h3>${esc(x.name)}<span>${Number(x.total) || 0}&thinsp;/&thinsp;${mk * 10}</span></h3>${written("Private Notes", x.memo)}${written("Feedback for the Delegate", x.feedback)}</div>`).join("")
      + `<p class="fine">Private Notes are the chairs&rsquo; own and are never released. Feedback for the Delegate is what each delegate sees when the marks are released.</p>`
    : none("No notes yet."));

  const roll = section("Attendance", r.roll.length ? `<table><thead><tr><th>State</th>${r.rollHeads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>`
    + r.roll.map((x) => `<tr><td class="st">${esc(x.name)}</td>${x.marks.map((m) => `<td>${esc(m)}</td>`).join("")}</tr>`).join("") + `</tbody></table>` : none("No states in this committee."));

  const votes = section("Votes", (r.votes.length ? `<table><thead><tr><th class="t">Time</th><th>Question</th><th class="n">For</th><th class="n">Against</th><th class="n">Abstain</th><th>Result</th></tr></thead>`
    + timed(r.votes, r.days, 6, (v) => `<tr><td class="t">${esc(timeOf(v.at))}</td><td>${esc(v.question)}`
      + (v.ballots ? `<div class="sub">By roll call. For: ${esc(v.ballots.for)}. Against: ${esc(v.ballots.against)}. Abstaining: ${esc(v.ballots.abstain)}.</div>` : "")
      + `</td><td class="n">${v.yes}</td><td class="n">${v.no}</td><td class="n">${v.abstain}</td><td>${esc(v.result)}`
      + [v.needed !== null ? `${v.needed} needed` : "", v.overruled ? "Overruled by the chair" : "", v.reopened ? "Vote reopened afterwards" : ""].filter(Boolean).map((x) => `<div class="sub">${esc(x)}</div>`).join("")
      + `</td></tr>`) + `</table>` : none("No votes yet."))
    + (r.minutesCut ? `<p class="fine">Votes are read from the minutes, which keep their latest ${ch.LOG_MAX} entries; votes taken before those are not listed or counted.</p>` : ""));

  const motions = r.motions.length || r.procedure !== "Evatt" ? section("Motions", r.motions.length ? `<table><thead><tr><th class="t">Time</th><th>Motion</th><th>Raised By</th><th>Result</th></tr></thead>`
    + timed(r.motions, r.days, 4, (m) => `<tr><td class="t">${esc(timeOf(m.at))}</td><td>${esc(m.motion)}</td><td>${esc(m.by || "The chair")}</td><td>${esc(m.result)}</td></tr>`) + `</table>` : none("No motions yet.")) : "";

  const replies = r.replies.length ? section("Rights of Reply", `<table><thead><tr><th class="t">Time</th><th>Claimed By</th><th>In Answer To</th><th>Outcome</th><th class="n">Time Taken</th></tr></thead>`
    + timed(r.replies, r.days, 5, (x) => `<tr><td class="t">${esc(timeOf(x.at))}</td><td>${esc(x.by)}</td><td>${esc(x.to || "The speaker")}</td><td>${esc(x.outcome)}</td><td class="n">${x.secs === null ? "" : ch.clock(x.secs * 1000)}</td></tr>`) + `</table>`) : "";

  const activity = section("Activity", r.activity.length ? `<table><thead><tr><th class="t">Time</th><th>State</th><th>What</th><th class="n">Time Taken</th></tr></thead>`
    + timed(r.activity, r.days, 4, (x) => `<tr><td class="t">${esc(timeOf(x.at))}</td><td class="st">${esc(x.who)}</td><td>${esc(x.what)}</td><td class="n">${x.secs === null ? "" : ch.clock(x.secs * 1000)}</td></tr>`) + `</table>` : none("No activity yet."));

  const minutes = section("Minutes", r.minutes.length ? `<table><thead><tr><th class="t">Time</th><th>Entry</th></tr></thead>`
    + timed(r.minutes, r.days, 2, (x) => `<tr><td class="t">${esc(timeOf(x.at))}</td><td>${esc(x.text)}</td></tr>`) + `</table>`
    + (r.minutesCut ? `<p class="fine">The minutes keep their latest ${ch.LOG_MAX} entries; earlier ones, and any votes in them, are no longer held.</p>` : "") : none("No minutes yet."));

  if (r.lean) return head + figures + states + roll + motions + replies + activity;
  return head + figures + states + notes + roll + votes + motions + replies + activity + minutes;
}

// A value for a CSS string: quotes and backslashes escaped, line breaks and anything that could close the style dropped.
const cssString = (t: string) => t.replace(/[\\"]/g, (x) => `\\${x}`).replace(/[\n\r\f<>]/g, " ");
/** The page's style, with the committee's name at the foot of every page beside the page number. */
export const reportCss = (r: Pick<Report, "title">) =>
  `${REPORT_CSS}\n@page{@bottom-left{content:"${cssString(`${r.title} \u00B7 Analytics`)}";font-family:var(--sans);font-size:8pt;color:#666}}`;
