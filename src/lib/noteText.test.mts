import { merge3, moveCaret, rebase, span } from "./noteText";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { console.error(`FAIL ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); process.exit(1); } };

// span
eq(span("abc", "abXc"), { from: 2, to: 2, to2: 3 }, "span: an insertion");
eq(span("abc", "ac"), { from: 1, to: 2, to2: 1 }, "span: a deletion");
eq(span("aaa", "aaaa"), { from: 3, to: 3, to2: 4 }, "span: repeated letters");
eq(span("a😀b", "a😁b"), { from: 1, to: 3, to2: 3 }, "span: an emoji is never split");

// merge3: the plain cases
eq(merge3("a", "a", "b"), "b", "nothing of mine: theirs");
eq(merge3("a", "b", "a"), "b", "nothing of theirs: mine");
eq(merge3("a", "b", "b"), "b", "both the same");
eq(merge3("", "", ""), "", "empty");

// Changes in different places are both made, where they were made.
eq(merge3("the quick brown fox", "the quick red fox", "the fast brown fox"), "the fast red fox", "two words changed");
eq(merge3("line one\nline two", "line one!\nline two", "line one\nline two?"), "line one!\nline two?", "ends of two lines");
eq(merge3("one\ntwo\nthree", "one\nthree", "one\ntwo\nthree\nfour"), "one\nthree\nfour", "one deletes a line, one adds a line");
eq(merge3("abc", "Xabc", "abcY"), "XabcY", "start and end");
eq(merge3("the quick brown fox", "the quickly brown fox", "the quack brown fox"), "the quackly brown fox", "touching, not the same spot");

// Two chairs writing at the same spot: a line each, the saved one first.
eq(merge3("", "Strong opener", "Good POIs"), "Good POIs\nStrong opener", "both start an empty note");
eq(merge3("X", "Xaa", "Xbb"), "Xbb\naa", "both add to the end");
eq(merge3("X\n", "X\naa", "X\nbb"), "X\nbb\naa", "both add after a line break");
eq(merge3("X", "Xaa", "Xaa"), "Xaa", "the same words");
// A chair carrying on their own line keeps it in one piece when the other's line has landed under it.
eq(merge3("Xaa", "Xaacc", "Xaa\nbb"), "Xaacc\nbb", "carrying on a line above theirs");
eq(merge3("Xaa", "Xaa\ncc", "Xaabb"), "Xaabb\ncc", "theirs carries on the line, mine starts a new one");

// The same words changed by both: both kept, once.
eq(merge3("hello world", "hello there world", "hello big world"), "hello big \nthere world", "both insert at the same spot inside a line");
eq(merge3("abcdef", "abXYef", "abcZZf"), "abcZZ\nXYef", "overlapping replacements keep both");
eq(merge3("abcdef", "af", "abXcdef"), "abXcdef", "mine deletes what they changed: theirs stays");
eq(merge3("abcdef", "abXcdef", "af"), "abXcdef", "they delete around what I changed: those words stay, with my change");
eq(merge3("note", "note more", "note more and more"), "note more and more", "theirs already has my words");

// Replays never duplicate. The same change put on top of a copy that already has it changes nothing.
{
  const base = "Opening was clear.";
  const mine = "Opening was very clear.";
  const theirs1 = "Opening was clear. Slow on POIs.";
  const once = merge3(base, mine, theirs1);
  eq(once, "Opening was very clear. Slow on POIs.", "first merge");
  eq(merge3(base, mine, once), once, "replayed on its own result");
  eq(merge3(base, mine, merge3(base, mine, once)), once, "replayed twice");
  eq(merge3(base, mine, once + " Good close."), once + " Good close.", "replayed after another chair added more");
}
{
  // Two chairs at the same spot, replayed: still one line each.
  const once = merge3("X", "Xaa", "Xbb");
  eq(merge3("X", "Xaa", once), once, "same spot replayed on its own result");
  const above = merge3("Xaa", "Xaacc", "Xaa\nbb");
  eq(merge3("Xaa", "Xaacc", above), above, "a carried-on line replayed on its own result");
  eq(merge3("note", "note more and more", "note more"), "note more and more", "mine already has their words");
}
{
  // A conflict, replayed: still one copy of each chair's words.
  const once = merge3("abcdef", "abXYef", "abcZZf");
  eq(merge3("abcdef", "abXYef", once), once, "a conflict replayed on its own result");
}

// moveCaret
eq(moveCaret("abc", "abc", 2), 2, "caret: nothing changed");
eq(moveCaret("abc", "XXabc", 2), 4, "caret: words arrive before it");
eq(moveCaret("abc", "abcXX", 2), 2, "caret: words arrive after it");
eq(moveCaret("abcdef", "aXf", 3), 2, "caret: inside words that were replaced");
eq(moveCaret("Xaa", "Xaa\nbb", 3), 3, "caret: a new line arrives at the caret, the chair's line carries on above it");
eq(moveCaret("X", "Xbb", 1), 3, "caret: words arrive on the caret's line, the caret goes after them");
eq(moveCaret("abcdef", "abef", 6), 4, "caret: words before it are deleted");
eq(moveCaret("abcdef", "abef", 4), 2, "caret: at the end of deleted words");

// rebase: two chairs typing at once, save by save, as the boxes see it.
{
  // A has typed "Stro" and saved; B is mid-word in an empty box.
  let b = rebase({ base: "", text: "Good", caret: 4 }, "Stro");
  eq(b, { base: "Stro", text: "Stro\nGood", caret: 9 }, "B takes A's words in above their own");
  // A carried on to "Strong opener"; B's save has landed as a line under A's.
  let a = rebase({ base: "Stro", text: "Strong opener", caret: 13 }, "Stro\nGood");
  eq(a, { base: "Stro\nGood", text: "Strong opener\nGood", caret: 13 }, "A's line stays whole, caret with A");
  // B types on; A's longer line arrives.
  b = rebase({ base: "Stro\nGood", text: "Stro\nGood POIs", caret: 14 }, "Strong opener\nGood");
  eq(b, { base: "Strong opener\nGood", text: "Strong opener\nGood POIs", caret: 23 }, "B's line stays whole, caret with B");
  // A's next save is now a plain change to the writing as it stands: nothing is merged twice.
  eq(merge3(a.base, a.text, "Stro\nGood"), "Strong opener\nGood", "A's save lands once");
  a = rebase(a, "Strong opener\nGood POIs");
  eq(a.text, "Strong opener\nGood POIs", "both boxes agree");
  eq(b.text, a.text, "both boxes agree (B)");
}
{
  // Many saves of two chairs editing the middle of the same note: the note never grows a second copy.
  let doc = "Intro line.\nMiddle line.\nLast line.";
  let a = { base: doc, text: doc, caret: 0 };
  let b = { base: doc, text: doc, caret: 0 };
  for (let i = 0; i < 12; i++) {
    a = { ...a, text: a.text.replace("Intro", "Intro" + "a") };
    b = { ...b, text: b.text.replace("Last line", "Last line" + "b") };
    doc = merge3(a.base, a.text, doc); a = { base: doc, text: doc, caret: 0 }; b = rebase(b, doc);
    doc = merge3(b.base, b.text, doc); b = { base: doc, text: doc, caret: 0 }; a = rebase(a, doc);
  }
  eq(doc, "Introaaaaaaaaaaaa line.\nMiddle line.\nLast linebbbbbbbbbbbb.", "twelve rounds, one copy");
  eq(a.text, doc, "A agrees"); eq(b.text, doc, "B agrees");
}
{
  // The old way doubled the note when a chair changed its middle while another chair's save came in. Not now.
  const base = "First.\nSecond.";
  const mine = "First, edited.\nSecond.";
  const theirs = "First.\nSecond.\nThird.";
  const out = merge3(base, mine, theirs);
  eq(out, "First, edited.\nSecond.\nThird.", "an edit in the middle with another chair's line added");
  eq(out.split("Second.").length - 1, 1, "no second copy");
}
console.log(`noteText: ${n} checks passed`);
