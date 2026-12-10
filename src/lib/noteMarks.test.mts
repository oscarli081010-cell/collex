import { BOLD, ITALIC, UNDER, parse, serialise, plain, numbers, offsetOf, posOf, insert, remove, enter, unlist, format, list, shift, allHave, flagsAt, runs, settle, type Doc, type Sel } from "./noteMarks";
import { merge3 } from "./noteText";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { console.error(`FAIL ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); process.exit(1); } };
const shape = (d: Doc) => d.map((l) => `${l.k}${l.d}:${runs(l).map((r) => `${r.f ? `[${r.f}]` : ""}${r.t}`).join("|")}`);
const sel = (l1: number, a1: number, l2 = l1, a2 = a1): Sel => ({ a: { line: l1, at: a1 }, b: { line: l2, at: a2 } });

// Reading
eq(shape(parse("Plain words.")), ["p0:Plain words."], "a plain note is one paragraph");
eq(shape(parse("")), ["p0:"], "an empty note is one empty line");
eq(shape(parse("a\n\nb")), ["p0:a", "p0:", "p0:b"], "blank lines are kept");
eq(shape(parse("**Strong** start")), ["p0:[1]Strong| start"], "bold");
eq(shape(parse("a *b* __c__")), ["p0:a |[2]b| |[4]c"], "italic and underline");
eq(shape(parse("**a *b** c*")), ["p0:[1]a |[3]b|[2] c"], "marks can overlap: each is a switch");
eq(shape(parse("***x***")), ["p0:[3]x"], "bold and italic together");
eq(shape(parse("- one\n- two\n  - under\n1. first\n2. second")), ["b0:one", "b0:two", "b1:under", "n0:first", "n0:second"], "bullets, a level in, and numbers");
eq(shape(parse("      - too deep")), ["p0:      - too deep"], "more than two levels in is not a list");
eq(shape(parse(" - one space")), ["p0: - one space"], "one space in is not a list");
eq(shape(parse("-no space")), ["p0:-no space"], "a dash with no space is not a bullet");
eq(shape(parse("2026. A year")), ["p0:2026. A year"], "a year is not a number in a list");
eq(shape(parse("a\r\nb")), ["p0:a", "p0:b"], "Windows line ends");

// Marks with no partner are only their characters, and nothing is ever lost
eq(shape(parse("5 * 3 = 15")), ["p0:5 * 3 = 15"], "a stray asterisk");
eq(shape(parse("snake_case and __init")), ["p0:snake_case and __init"], "stray underscores");
eq(shape(parse("**cut in ha")), ["p0:**cut in ha"], "a mark the limit cut off");
eq(shape(parse("*a* and *")), ["p0:[2]a| and *"], "the odd one out is the last");
eq(shape(parse("\\*not italic\\*")), ["p0:*not italic*"], "escaped asterisks are plain");
eq(shape(parse("back\\slash \\")), ["p0:back\\slash \\"], "a backslash before anything else is itself");
eq(shape(parse("**bold\nnext**")), ["p0:**bold", "p0:next**"], "a mark never runs over a line end");

// Writing it back
for (const t of ["", "Plain.", "**a** b", "a *b* __c__", "- one\n- two\n  - under\n    - deeper\n1. a\n2. b", "a\n\n\nb", "**a *b** c*", "\\*x\\* \\_ \\\\", "- - dash in a bullet", "3. three\n4. four"])
  eq(serialise(parse(t)), t, `written back unchanged: ${JSON.stringify(t)}`);
for (const t of ["5 * 3 = 15", "snake_case and __init", "**cut in ha", "C:\\path", "a_b__c", "- 5 * 3"])
  eq(serialise(parse(t)), t, `a plain line is written exactly as it reads: ${JSON.stringify(t)}`);
eq(serialise(parse("5 * 3 and **bold**")), "5 \\* 3 and **bold**", "beside real marks, a stray asterisk is written escaped so it stays plain");
eq(serialise(insert(parse("x"), { a: { line: 0, at: 1 }, b: { line: 0, at: 1 } }, "*y*").doc), "x\\*y\\*", "asterisks typed around a word stay asterisks");
eq(serialise(parse("1. a\n1. b\n7. c")), "1. a\n2. b\n3. c", "numbers count on from the first");
eq(serialise(parse("5. a\n9. b")), "5. a\n6. b", "a run keeps the number it starts from");
eq(numbers(parse("1. a\n  1. x\n  2. y\n2. b\n- c\n1. d\npara\n1. e")), [1, 1, 2, 2, 0, 1, 0, 1], "numbering restarts after a bullet, a paragraph, and under a new item");

// Any string at all: every character seen is kept, and a second pass changes nothing
{
  let seed = 7;
  const rnd = (k: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; };
  const bits = ["*", "**", "__", "_", "\\", "- ", "1. ", "  ", "\n", "a", "b ", "é", "😀", " ", "12. ", "\r\n", "***", "c"];
  for (let i = 0; i < 4000; i++) {
    let t = "";
    for (let j = rnd(14); j > 0; j--) t += bits[rnd(bits.length)];
    const once = serialise(parse(t));
    eq(serialise(parse(once)), once, `a second pass changes nothing: ${JSON.stringify(t)}`);
    const said = (x: string) => plain(x).replace(/[\d.\-• ]/g, ""); // list markers aside: "1. " typed mid-list becomes the next number
    eq(said(once), said(t), `what it says is the same after writing: ${JSON.stringify(t)}`);
    // Each place on the page has a place in the string, and comes back from it.
    const doc = parse(once);
    for (let l = 0; l < doc.length; l++) for (let a = 0; a <= doc[l].t.length; a++) {
      const back = posOf(once, offsetOf(once, { line: l, at: a }));
      if (back.line !== l || back.at !== a) eq(back, { line: l, at: a }, `a place comes back from the string: ${JSON.stringify(once)}`);
    }
    n -= 1; // the two checks above count once per string
  }
}
// What two chairs' changes make of each other is still a note, whatever it did to the marks
{
  const base = "- **Strong** opening\n- Weak on POIs";
  const merged = merge3(base, "- **Strong and clear** opening\n- Weak on POIs", "- Strong opening\n- Weak on POIs\n- Third");
  eq(typeof serialise(parse(merged)), "string", "a merge that broke a mark still reads");
  eq(plain(merged).includes("Third"), true, "and keeps the other chair's line");
}

// Places
eq(offsetOf("- **ab** c", { line: 0, at: 0 }), 2, "the start of a bullet is after its dash");
eq(offsetOf("- **ab** c", { line: 0, at: 2 }), 6, "after the last bold letter, before the mark closes");
eq(posOf("- **ab** c", 0), { line: 0, at: 0 }, "inside the dash is the start of the line");
eq(posOf("- **ab** c", 8), { line: 0, at: 2 }, "after the closing mark is still after the b");
eq(posOf("a\nbc", 3), { line: 1, at: 1 }, "second line");
eq(posOf("a\nbc", 99), { line: 1, at: 2 }, "past the end is the end");

// Changes
const D = (t: string) => parse(t);
const S = (r: { doc: Doc }) => serialise(r.doc);
eq(S(insert(D("ab"), sel(0, 1), "X")), "aXb", "typing in the middle");
eq(S(insert(D("**ab**"), sel(0, 1), "X")), "**aXb**", "typing inside bold is bold");
eq(S(insert(D("**ab**c"), sel(0, 2), "X")), "**abX**c", "typing right after bold is bold");
eq(S(insert(D("**ab**"), sel(0, 1), "X", 0)), "**a**X**b**", "typing with bold switched off");
eq(S(insert(D("ab"), sel(0, 1), "X", BOLD | UNDER)), "a**__X**__b", "typing with bold and underline switched on");
eq(S(insert(D("- a"), sel(0, 1), "x\ny\nz")), "- ax\n- y\n- z", "pasting lines into a bullet makes bullets");
eq(insert(D("ab"), sel(0, 1), "x\ny").sel, sel(1, 1), "the caret ends after what was put in");
eq(S(insert(D("hello world"), sel(0, 0, 0, 5), "bye")), "bye world", "typing over a selection");
eq(S(remove(D("one\n- two\nthree"), sel(0, 2, 2, 2))), "onree", "deleting across lines joins the first and the last");
eq(S(enter(D("- one"), sel(0, 3))), "- one\n- ", "Enter in a bullet starts the next bullet");
eq(S(enter(D("1. one\n2. two"), sel(0, 3))), "1. one\n2. \n3. two", "Enter in a numbered list renumbers what follows");
eq(S(enter(D("- one\n- "), sel(1, 0))), "- one\n", "Enter on an empty bullet ends the list");
eq(S(enter(D("- one\n  - "), sel(1, 0))), "- one\n- ", "Enter on an empty bullet a level in steps it out");
eq(S(enter(D("ab"), sel(0, 1))), "a\nb", "Enter in a paragraph splits it");
eq(S(enter(D("**ab**"), sel(0, 1))), "**a**\n**b**", "Enter inside bold keeps both halves bold");
eq(unlist(D("- one"), sel(0, 1)), null, "Backspace in the middle of a bullet is an ordinary Backspace");
eq(S(unlist(D("  - one"), sel(0, 0))!), "one", "Backspace at the start of a bullet takes the bullet off");
eq(unlist(D("one"), sel(0, 0)), null, "Backspace at the start of a paragraph is an ordinary Backspace");
eq(S(format(D("hello world"), sel(0, 0, 0, 5), BOLD)), "**hello** world", "bold on a word");
eq(S(format(D("**hello** world"), sel(0, 0, 0, 5), BOLD)), "hello world", "bold off a bold word");
eq(S(format(D("**he**llo"), sel(0, 0, 0, 5), BOLD)), "**hello**", "part bold: all of it becomes bold");
eq(S(format(D("**hello**"), sel(0, 1, 0, 4), ITALIC)), "**h*ell*o**", "italic inside bold");
eq(S(format(D("one\ntwo"), sel(0, 1, 1, 2), UNDER)), "o__ne__\n__tw__o", "underline across two lines");
eq(S(list(D("a\nb\nc"), sel(0, 0, 1, 1), "b")), "- a\n- b\nc", "bullets on two lines");
eq(S(list(D("- a\n- b"), sel(0, 0, 1, 1), "b")), "a\nb", "bullets off again");
eq(S(list(D("- a\n- b"), sel(0, 0, 1, 1), "n")), "1. a\n2. b", "bullets to numbers");
eq(S(list(D("a\nb\nc"), sel(0, 0, 1, 0), "b")), "- a\nb\nc", "a selection that ends at the start of the next line leaves that line alone");
eq(S(list(D("- a\nb"), sel(0, 0, 1, 0), "b")), "a\nb", "and one bullet selected that way comes off");
eq(S(list(D("a\nb\nc"), sel(0, 1, 2, 1), "n")), "1. a\n2. b\n3. c", "a selection into the third line takes all three");
eq(S(shift(D("- a\n- b"), sel(0, 0, 1, 0), 1)!), "  - a\n- b", "Tab on a line selected to the start of the next sets in that line only");
eq(S(shift(D("- a\n- b"), sel(1, 0), 1)!), "- a\n  - b", "Tab sets a bullet in");
eq(S(shift(D("    - b"), sel(0, 0), 1)!), "    - b", "never more than two levels in");
eq(S(shift(D("  - b"), sel(0, 0), -1)!), "- b", "Shift+Tab sets it back out");
eq(shift(D("para"), sel(0, 0), 1), null, "Tab outside a list is left alone");
eq(S(shift(D("1. a\n2. b\n3. c"), sel(2, 0), 1)!), "1. a\n2. b\n  1. c", "a numbered item set in starts its own count");
eq(allHave(D("**ab**c"), sel(0, 0, 0, 2), BOLD), true, "all selected is bold");
eq(allHave(D("**ab**c"), sel(0, 0, 0, 3), BOLD), false, "not all selected is bold");
eq(flagsAt(D("**ab**c"), { line: 0, at: 2 }), BOLD, "the caret after bold takes bold");
eq(flagsAt(D("**ab**c"), { line: 0, at: 3 }), 0, "the caret after plain takes plain");

// Typing a dash and a space at the start of a line makes it a bullet, because the string says so
eq(shape(parse(serialise(insert(D("-"), sel(0, 1), " ").doc))), ["b0:"], "dash, space: a bullet");
eq(shape(parse(serialise(insert(D("1."), sel(0, 2), " ").doc))), ["n0:"], "one, dot, space: a numbered item");

// Settling carries the caret with the words
{
  const typed = insert(D("-"), sel(0, 1), " ");
  const st = settle(typed.doc, typed.sel);
  eq([st.text, st.sel], ["- ", sel(0, 0)], "dash, space: the caret is at the start of the new bullet");
  const two = settle(D("- a\n1. b"), sel(1, 1));
  eq([two.text, two.sel], ["- a\n1. b", sel(1, 1)], "settled writing is left as it is");
  const st2 = settle([{ k: "p", d: 0, n: 0, t: "1. x", f: [0, 0, 0, 0] }], sel(0, 4));
  eq([st2.text, shape(st2.doc), st2.sel], ["1. x", ["n0:x"], sel(0, 1)], "a line that reads as a numbered item is one, caret after the x");
  eq(settle([], null).text, "", "nothing at all is an empty note");
}

// What it says
eq(plain("- **a** b\n1. c\n*d*"), "• a b\n1. c\nd", "plain text has bullets and numbers and no marks");
console.log(`noteMarks: ${n} checks passed`);
