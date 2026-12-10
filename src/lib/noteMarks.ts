/* The chairs' private notes can carry bold, italic and underlined words, bullets and numbered lists. They are still kept
   as one plain string, so everything that already works on that string (two chairs writing at once, the length limit,
   the report) carries on, and a note written before any of this reads the same as it always did.

   The string, line by line:
   - `- ` at the start of a line is a bullet and `1. ` a numbered item; two spaces before it for each level it is set in.
   - `**` turns bold on or off, `__` underline, `*` italic. Each is a switch, so words can be any mix of the three.
   - A mark that is never switched off again on its line is not a mark: it is shown as the characters it is. So a note
     with a stray asterisk, or one cut in half by the limit, or two chairs' changes that met in the middle of a mark, is
     still shown, and nothing is ever thrown away.
   - `\*`, `\_` and `\\` are the plain characters.

   Nothing here touches the page. The box the notes are written in (committees/rich.tsx) reads and writes them through this. */

export const BOLD = 1;
export const ITALIC = 2;
export const UNDER = 4;
export const MAX_DEPTH = 2;

export type Kind = "p" | "b" | "n";
/** One line: what it is, how far it is set in (lists only), the number a numbered run starts from, the characters as
 *  the chair sees them and, for each one, which of bold, italic and underline it carries. */
export type Line = { k: Kind; d: number; n: number; t: string; f: number[] };
export type Doc = Line[];
/** A place in the writing as the chair sees it: which line, and how many characters along. */
export type Pos = { line: number; at: number };
export type Sel = { a: Pos; b: Pos };

const PREFIX = /^((?: {2}){0,2})(?:(- )|(\d{1,3})\. )/;
const TOKENS: [string, number][] = [["**", BOLD], ["__", UNDER], ["*", ITALIC]];
const ESCAPED = "*_\\";

/* Reads the string, keeping for every character where in the string it came from, so a place in the string and a place
   on the page can be turned into each other. */
function scan(text: string): Layout & { doc: Doc } {
  const doc: Doc = [];
  const start: number[] = [];
  const body: number[] = [];
  const after: number[][] = [];
  let off = 0;
  for (const raw of text.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    const m = PREFIX.exec(line);
    const k: Kind = !m ? "p" : m[2] ? "b" : "n";
    const from = m ? m[0].length : 0;
    const { t, f, ends } = inline(line, from);
    const aft = ends.map((e) => off + e);
    doc.push({ k, d: m && k !== "p" ? m[1].length / 2 : 0, n: m?.[3] ? Number(m[3]) : 0, t, f });
    start.push(off);
    body.push(off + from);
    after.push(aft);
    off += raw.length + 1;
  }
  return { text, doc, start, body, after };
}

/** The writing, read from its string. Never fails, whatever the string holds. */
export const parse = (text: string): Doc => scan(text).doc;

/** The number each line shows: 0 unless it is a numbered item. A run counts on from its first item's own number, and
 *  starts again after a paragraph, after a bullet at its level, and under a new item of the level above. */
export function numbers(doc: Doc): number[] {
  const cur: number[] = [];
  return doc.map((l) => {
    if (l.k === "p") { cur.length = 0; return 0; }
    cur.length = Math.min(cur.length, l.d + 1);
    if (l.k === "b") { cur[l.d] = 0; return 0; }
    cur[l.d] = cur[l.d] ? cur[l.d] + 1 : Math.min(999, l.n || 1);
    return cur[l.d];
  });
}

const escape = (c: string) => (ESCAPED.includes(c) ? `\\${c}` : c);

/* One line's words read from `from` on: the characters, what each carries, and where in the line each one ends. */
function inline(line: string, from: number): { t: string; f: number[]; ends: number[] } {
  // First the marks and the characters, in order.
  const parts: { bit: number; ch: string; end: number }[] = [];
  for (let i = from; i < line.length;) {
    const c = line[i];
    if (c === "\\" && i + 1 < line.length && ESCAPED.includes(line[i + 1])) { parts.push({ bit: 0, ch: line[i + 1], end: i + 2 }); i += 2; continue; }
    const tok = TOKENS.find(([s]) => line.startsWith(s, i));
    if (tok) { parts.push({ bit: tok[1], ch: tok[0], end: i + tok[0].length }); i += tok[0].length; continue; }
    parts.push({ bit: 0, ch: c, end: i + 1 });
    i++;
  }
  // A mark with no partner on its line is only its characters.
  for (const [, bit] of TOKENS) {
    const mine = parts.filter((p) => p.bit === bit);
    if (mine.length % 2) mine[mine.length - 1].bit = 0;
  }
  let t = "";
  const f: number[] = [];
  const ends: number[] = [];
  let on = 0;
  for (const p of parts) {
    if (p.bit) { on ^= p.bit; continue; }
    for (let j = 0; j < p.ch.length; j++) { t += p.ch[j]; f.push(on); ends.push(p.end - (p.ch.length - 1 - j)); }
  }
  return { t, f, ends };
}

type Layout = { text: string; start: number[]; body: number[]; after: number[][] };

/* The string for the writing exactly as it stands, with where each character landed in it. */
function lay(doc: Doc): Layout {
  const num = numbers(doc);
  const start: number[] = [], body: number[] = [], after: number[][] = [];
  let text = "";
  doc.forEach((l, i) => {
    if (i) text += "\n";
    start.push(text.length);
    if (l.k !== "p") text += "  ".repeat(l.d) + (l.k === "b" ? "- " : `${num[i]}. `);
    body.push(text.length);
    const aft: number[] = [];
    // A line with nothing bold, italic or underlined is written exactly as it reads wherever that reads back the same,
    // so a note from before any of this (a stray asterisk, snake_case) is never changed by being opened and typed in.
    const asIs = !l.f.some(Boolean) && (() => { const r = inline(l.t, 0); return r.t === l.t && !r.f.some(Boolean); })();
    let on = 0;
    const flip = (to: number) => { for (const [s, bit] of TOKENS) if ((on ^ to) & bit) text += s; on = to; };
    for (let j = 0; j < l.t.length; j++) { if ((l.f[j] ?? 0) !== on) flip(l.f[j] ?? 0); text += asIs ? l.t[j] : escape(l.t[j]); aft.push(text.length); }
    flip(0);
    after.push(aft);
  });
  return { text, start, body, after };
}
// Right after the character before it, so words typed there take that character's bold, italic and underline.
const offAt = (L: Layout, p: Pos) => (p.at === 0 ? L.body[p.line] : L.after[p.line][p.at - 1]);
function posAt(L: Layout, off: number): Pos {
  let line = 0;
  while (line + 1 < L.start.length && L.start[line + 1] <= off) line++;
  let at = 0;
  while (at < L.after[line].length && L.after[line][at] <= off) at++;
  return { line, at };
}

/** The writing as its string says it is, with the selection carried along. A plain line that begins like a list item
 *  ("- " typed at the start of a line) is a list item from here on, numbered with the items around it; the caret stays
 *  with the words. What `parse` makes of the string is the same writing again, and settling that changes nothing. */
export function settle(doc: Doc, sel?: Sel | null): { doc: Doc; text: string; sel: Sel | null } {
  let d = doc.length ? doc : parse("");
  let s = sel ? tidy(d, sel) : null;
  for (let i = 0; ; i++) {
    const L = lay(d);
    const sc = scan(L.text);
    if (s) s = { a: posAt(sc, offAt(L, s.a)), b: posAt(sc, offAt(L, s.b)) };
    d = sc.doc;
    if (i >= 4 || lay(d).text === L.text) return { doc: d, text: lay(d).text, sel: s };
  }
}

/** The string for the writing. */
export const serialise = (doc: Doc): string => settle(doc).text;

/** Where in the string a place on the page is. */
export function offsetOf(text: string, pos: Pos): number {
  const sc = scan(text);
  return offAt(sc, clamp(sc.doc, pos));
}

/** Where on the page a place in the string is. */
export const posOf = (text: string, off: number): Pos => posAt(scan(text), off);

/** The writing with the marks taken out: what it says, with a bullet or a number in front of each list item. */
export function plain(text: string): string {
  const doc = parse(text);
  const num = numbers(doc);
  return doc.map((l, i) => (l.k === "p" ? "" : "  ".repeat(l.d) + (l.k === "b" ? "• " : `${num[i]}. `)) + l.t).join("\n");
}

/** Each line as stretches of characters that share the same bold, italic and underline. */
export function runs(l: Line): { t: string; f: number }[] {
  const out: { t: string; f: number }[] = [];
  for (let j = 0; j < l.t.length; j++) {
    const f = l.f[j] ?? 0;
    if (out.length && out[out.length - 1].f === f) out[out.length - 1].t += l.t[j];
    else out.push({ t: l.t[j], f });
  }
  return out;
}

// ---- Changes to the writing. Each takes the writing and gives back a new one; none changes what it was given. ----

function cmp(x: Pos, y: Pos) { return x.line - y.line || x.at - y.at; }
function clamp(doc: Doc, p: Pos): Pos { const line = Math.max(0, Math.min(p.line, doc.length - 1)); return { line, at: Math.max(0, Math.min(p.at, doc[line].t.length)) }; }
/** The selection with its ends in order and inside the writing. */
export function tidy(doc: Doc, sel: Sel): Sel {
  const a = clamp(doc, sel.a), b = clamp(doc, sel.b);
  return cmp(a, b) <= 0 ? { a, b } : { a: b, b: a };
}
export const collapsed = (sel: Sel) => cmp(sel.a, sel.b) === 0;
const at = (p: Pos): Sel => ({ a: p, b: p });
const cut = (l: Line, from: number, to: number): Line => ({ ...l, t: l.t.slice(from, to), f: l.f.slice(from, to) });
const glue = (x: Line, y: Line): Line => ({ ...x, t: x.t + y.t, f: [...x.f, ...y.f] });

/** The bold, italic and underline that words typed at this place would take: those of the character before it, or at
 *  the start of a line those of its first character. */
export function flagsAt(doc: Doc, p: Pos): number {
  const q = clamp(doc, p);
  const l = doc[q.line];
  return l.f[Math.max(0, q.at - 1)] ?? 0;
}

/** Whether every character selected carries this mark. */
export function allHave(doc: Doc, sel: Sel, bit: number): boolean {
  const s = tidy(doc, sel);
  let any = false;
  for (let i = s.a.line; i <= s.b.line; i++) {
    const from = i === s.a.line ? s.a.at : 0, to = i === s.b.line ? s.b.at : doc[i].t.length;
    for (let j = from; j < to; j++) { any = true; if (!((doc[i].f[j] ?? 0) & bit)) return false; }
  }
  return any;
}

/** What is selected, taken out. */
export function remove(doc: Doc, sel: Sel): { doc: Doc; sel: Sel } {
  const s = tidy(doc, sel);
  if (collapsed(s)) return { doc, sel: s };
  const first = doc[s.a.line], last = doc[s.b.line];
  const joined = glue(cut(first, 0, s.a.at), cut(last, s.b.at, last.t.length));
  return { doc: [...doc.slice(0, s.a.line), joined, ...doc.slice(s.b.line + 1)], sel: at(s.a) };
}

/** Text put in place of what is selected. New lines in it start new lines of the same kind as the one typed in. */
export function insert(doc: Doc, sel: Sel, text: string, flags?: number): { doc: Doc; sel: Sel } {
  const r = remove(doc, sel);
  const p = r.sel.a;
  const l = r.doc[p.line];
  const f = flags ?? flagsAt(r.doc, p);
  const parts = text.replace(/\r\n?/g, "\n").split("\n");
  const made = (t: string): Line => ({ k: l.k, d: l.d, n: 0, t, f: Array.from({ length: t.length }, () => f) });
  const head = cut(l, 0, p.at), tail = cut(l, p.at, l.t.length);
  const lines = parts.map(made);
  lines[0] = glue(head, lines[0]);
  const end: Pos = { line: p.line + lines.length - 1, at: lines[lines.length - 1].t.length };
  lines[lines.length - 1] = glue(lines[lines.length - 1], tail);
  return { doc: [...r.doc.slice(0, p.line), ...lines, ...r.doc.slice(p.line + 1)], sel: at(end) };
}

/** Enter. A new line of the same kind, so a list carries on. On an empty list item it ends the list instead (or steps
 *  it out one level), as pressing Enter twice does everywhere else. */
export function enter(doc: Doc, sel: Sel): { doc: Doc; sel: Sel } {
  const r = remove(doc, sel);
  const p = r.sel.a;
  const l = r.doc[p.line];
  if (l.k !== "p" && !l.t.length) {
    const out: Line = l.d > 0 ? { ...l, d: l.d - 1 } : { ...l, k: "p", d: 0, n: 0 };
    return { doc: [...r.doc.slice(0, p.line), out, ...r.doc.slice(p.line + 1)], sel: r.sel };
  }
  return insert(r.doc, r.sel, "\n");
}

/** Backspace at the very start of a list item: the bullet or number goes and the words stay. Null where that isn't the case. */
export function unlist(doc: Doc, sel: Sel): { doc: Doc; sel: Sel } | null {
  const s = tidy(doc, sel);
  const l = doc[s.a.line];
  if (!collapsed(s) || s.a.at !== 0 || l.k === "p") return null;
  return { doc: [...doc.slice(0, s.a.line), { ...l, k: "p", d: 0, n: 0 }, ...doc.slice(s.a.line + 1)], sel: s };
}

/** Bold, italic or underline on what is selected: taken off if all of it has it, put on all of it otherwise. */
export function format(doc: Doc, sel: Sel, bit: number): { doc: Doc; sel: Sel } {
  const s = tidy(doc, sel);
  if (collapsed(s)) return { doc, sel: s };
  const off = allHave(doc, s, bit);
  const next = doc.map((l, i) => {
    if (i < s.a.line || i > s.b.line) return l;
    const from = i === s.a.line ? s.a.at : 0, to = i === s.b.line ? s.b.at : l.t.length;
    return { ...l, f: l.t.split("").map((_, j) => { const f = l.f[j] ?? 0; return j >= from && j < to ? (off ? f & ~bit : f | bit) : f; }) };
  });
  return { doc: next, sel: s };
}

// The last line a selection takes in. One that ends at the very start of a line (Shift+Down, a triple click) has
// nothing of that line in it, so that line is left out.
const lastLine = (s: Sel) => (s.b.at === 0 && s.b.line > s.a.line ? s.b.line - 1 : s.b.line);

/** The lines selected made bullets or numbered items, or plain lines again if they all already are that. */
export function list(doc: Doc, sel: Sel, kind: "b" | "n"): { doc: Doc; sel: Sel } {
  const s = tidy(doc, sel);
  const to = lastLine(s);
  const all = doc.slice(s.a.line, to + 1).every((l) => l.k === kind);
  const next = doc.map((l, i) => (i < s.a.line || i > to ? l : all ? { ...l, k: "p" as Kind, d: 0, n: 0 } : { ...l, k: kind, n: 0 }));
  return { doc: next, sel: s };
}

/** The list items selected set in one level further, or back out one. Null if none of the lines is a list item. */
export function shift(doc: Doc, sel: Sel, by: 1 | -1): { doc: Doc; sel: Sel } | null {
  const s = tidy(doc, sel);
  const to = lastLine(s);
  if (!doc.slice(s.a.line, to + 1).some((l) => l.k !== "p")) return null;
  const next = doc.map((l, i) => (i < s.a.line || i > to || l.k === "p" ? l : { ...l, n: 0, d: Math.max(0, Math.min(MAX_DEPTH, l.d + by)) }));
  return { doc: next, sel: s };
}
