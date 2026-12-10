/* The chairs' notes are one piece of writing that two or three chairs can change at once. Nothing here knows about a
   committee: it only works out, from three copies of the writing, what the writing should now say.

   - `base`: what the box held when this chair's words not yet saved were begun.
   - `mine`: what the box holds now.
   - `theirs`: the writing as it now stands for everyone (another chair has saved meanwhile, or this change is being
     replayed on a newer copy of the committee).

   Each side's change is read as one stretch of `base` replaced by something else (everything a chair types between two
   saves is in one place, or is taken as the stretch from the first place to the last). Changes in different places are
   both made, each where it was made. Two chairs writing at the very same spot each get a line of their own. Where the
   two changed the same words, both versions are kept, one under the other, and never more than once however often the
   change is replayed. */

const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;

/** The stretch of `a` that `b` replaces: a[from..to) became b[from..to2). Never splits a character in two. */
export function span(a: string, b: string): { from: number; to: number; to2: number } {
  const max = Math.min(a.length, b.length);
  let p = 0;
  while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  if (p > 0 && isHigh(a.charCodeAt(p - 1))) p--;
  let s = 0;
  while (s < max - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
  if (s > 0 && isLow(a.charCodeAt(a.length - s))) s--;
  return { from: p, to: a.length - s, to2: b.length - s };
}

const joined = (first: string, second: string) => (!first || !second || first.endsWith("\n") || second.startsWith("\n") ? first + second : `${first}\n${second}`);

/** The writing with both chairs' changes in it. */
export function merge3(base: string, mine: string, theirs: string): string {
  if (mine === base || mine === theirs) return theirs;
  if (theirs === base) return mine;
  const m = span(base, mine);
  const t = span(base, theirs);
  const mIns = mine.slice(m.from, m.to2);
  const tIns = theirs.slice(t.from, t.to2);
  // This chair only added words, and the writing as it stands is this chair's with more words in it: it already has them.
  if (m.from === m.to) { const d = span(mine, theirs); if (d.from === d.to) return theirs; }
  const samePoint = m.from === m.to && t.from === t.to && m.from === t.from;
  if (samePoint) {
    // Both wrote at the same spot. Words that carry on a line stay on it: whichever of the two starts a new line goes
    // second. Otherwise the words already saved come first and these go on the line under them.
    const at = m.from;
    // The writing already has these words (the same words, or this change replayed on a copy that has it): once is enough.
    if (mIns === tIns || tIns.startsWith(mIns) || tIns.endsWith(`\n${mIns}`)) return theirs;
    if (mIns.startsWith(tIns)) return base.slice(0, at) + mIns + base.slice(at);
    if (tIns.startsWith("\n") && !mIns.startsWith("\n")) return base.slice(0, at) + mIns + tIns + base.slice(at);
    return base.slice(0, at) + joined(tIns, mIns) + base.slice(at);
  }
  if (m.to <= t.from) return base.slice(0, m.from) + mIns + base.slice(m.to, t.from) + tIns + base.slice(t.to);
  if (t.to <= m.from) return base.slice(0, t.from) + tIns + base.slice(t.to, m.from) + mIns + base.slice(m.to);
  // The same words were changed by both. Looked at over the whole stretch either of them touched:
  const from = Math.min(m.from, t.from);
  const to = Math.max(m.to, t.to);
  const tail = base.length - to;
  const mPart = mine.slice(from, mine.length - tail);
  const tPart = theirs.slice(from, theirs.length - tail);
  if (!mPart || mPart === tPart || tPart.includes(mPart)) return theirs; // theirs already has these words, or this chair only took words away
  if (!tPart || mPart.includes(tPart)) return base.slice(0, from) + mPart + base.slice(to);
  return base.slice(0, from) + joined(tPart, mPart) + base.slice(to);
}

/** Where the caret goes when the box's writing changes from `was` to `now` under it, so the chair carries on typing
    where they were. Words that arrive exactly at the caret go after it when they start a new line (the chair's own line
    carries on above them) and before it otherwise. */
export function moveCaret(was: string, now: string, caret: number): number {
  if (was === now) return caret;
  const d = span(was, now);
  if (caret < d.from) return caret;
  if (caret > d.to || (caret === d.to && d.to > d.from)) return caret + (d.to2 - d.to);
  if (caret === d.from && d.from === d.to) return now.slice(d.from, d.to2).startsWith("\n") ? caret : d.to2;
  return d.to2; // the caret was inside words that have been replaced
}

/** A box with words not yet saved, given the writing as it now stands: the box takes the other chair's words in at
    once, keeps its own, and the caret stays with the chair. `base` becomes the writing as it stands, so the next save
    is a plain change to it and nothing is ever merged twice. */
export function rebase(box: { base: string; text: string; caret: number }, value: string): { base: string; text: string; caret: number } {
  if (value === box.base) return box;
  const text = merge3(box.base, box.text, value);
  return { base: value, text, caret: moveCaret(box.text, text, box.caret) };
}
