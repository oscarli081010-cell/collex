"use client";

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import s from "../Chambers.module.css";
import * as nm from "@/lib/noteMarks";
import { BOLD, ITALIC, UNDER, type Doc, type Kind, type Line, type Pos, type Sel } from "@/lib/noteMarks";

/* The box the chairs' private notes are written in: bold, italic and underlined words, bullets and numbered lists that
   carry on when Enter is pressed, Tab to set an item in. What it holds is still the plain string lib/noteMarks.ts
   describes, so saving, two chairs writing at once, the limit and the report are all as they were.

   How it is kept honest:
   - The string is the truth. The page is drawn from it, node by node (never as HTML made from the note's own text).
   - Ordinary typing and deleting are left to the browser, then read back off the page. Everything that shapes the
     writing (Enter, Tab, Backspace at the start of a list item, bold, italic, underline, paste, undo) is done here on
     the writing itself, so it comes out the same in every browser.
   - Nothing is written back unless the chair changed something: opening the box, clicking into it and leaving it, or
     another chair's words arriving never count as a change.
   - If anything here ever fails, the box turns into the plain text box it replaced (`onBroken`), with every word kept. */

export type RichHandle = {
  /** Where the selection is in the string, start and end. Null unless the box has the caret. */
  sel: () => [number, number] | null;
  setSel: (a: number, b: number) => void;
};

const BLOCKS = new Set(["DIV", "P", "LI", "UL", "OL", "BLOCKQUOTE", "PRE", "H1", "H2", "H3", "H4", "H5", "H6"]);

function flagsOf(el: HTMLElement, was: number): number {
  let f = was;
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") f |= BOLD;
  if (tag === "I" || tag === "EM") f |= ITALIC;
  if (tag === "U") f |= UNDER;
  const st = el.style;
  if (st.fontWeight) f = st.fontWeight === "bold" || Number(st.fontWeight) >= 600 ? f | BOLD : f & ~BOLD;
  if (st.fontStyle) f = st.fontStyle === "italic" ? f | ITALIC : f & ~ITALIC;
  if ((st.textDecorationLine || st.textDecoration).includes("underline")) f |= UNDER;
  return f;
}

/* The writing drawn into `into`: one block a line, the bold, italic and underlined stretches inside it. */
function paint(into: HTMLElement, doc: Doc) {
  const num = nm.numbers(doc);
  const kids = doc.map((l, i) => {
    const div = document.createElement("div");
    if (l.k !== "p") { div.dataset.k = l.k; div.dataset.d = String(l.d); if (l.k === "n") div.dataset.n = `${num[i]}.`; }
    for (const r of nm.runs(l)) {
      let node: Node = document.createTextNode(r.t);
      for (const [bit, tag] of [[UNDER, "u"], [ITALIC, "i"], [BOLD, "b"]] as const) if (r.f & bit) { const w = document.createElement(tag); w.appendChild(node); node = w; }
      div.appendChild(node);
    }
    if (!l.t.length) div.appendChild(document.createElement("br"));
    return div;
  });
  into.replaceChildren(...kids);
}

/* The writing and the selection, read back off the page, whatever the browser has done to it. */
function read(root: HTMLElement): { doc: Doc; sel: Sel | null } {
  const doc: Doc = [];
  let cur: Line | null = null;
  let block: HTMLElement | null = null; // the block the next characters belong to
  let owed = false; // a line break was seen: the line after it exists even if nothing is on it
  const g = document.getSelection();
  const pts: [Node, number][] | null = g && g.rangeCount && g.anchorNode && g.focusNode && root.contains(g.anchorNode) && root.contains(g.focusNode)
    ? [[g.anchorNode, g.anchorOffset], [g.focusNode, g.focusOffset]] : null;
  const got: (Pos | null)[] = [null, null];
  const open = (): Line => {
    const k = block?.dataset.k;
    const kind: Kind = k === "b" || k === "n" ? k : "p";
    cur = { k: kind, d: kind === "p" ? 0 : Math.max(0, Math.min(nm.MAX_DEPTH, Number(block?.dataset.d) || 0)), n: kind === "n" ? parseInt(block?.dataset.n ?? "", 10) || 0 : 0, t: "", f: [] };
    doc.push(cur);
    owed = false;
    return cur;
  };
  const here = (): Pos => (cur ? { line: doc.length - 1, at: cur.t.length } : { line: doc.length, at: 0 });
  const note = (node: Node, off: number) => { if (pts) for (let i = 0; i < 2; i++) if (pts[i][0] === node && pts[i][1] === off) got[i] = here(); };
  const kids = (el: Node, flags: number) => { const c = el.childNodes; for (let i = 0; i < c.length; i++) { note(el, i); walk(c[i], flags); } note(el, c.length); };
  const walk = (node: Node, flags: number) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const data = (node as Text).data;
      let done = 0;
      data.split("\n").forEach((part, i) => {
        const line: Line = (i ? null : cur) ?? open();
        if (pts) for (let k = 0; k < 2; k++) if (pts[k][0] === node && pts[k][1] >= done && pts[k][1] <= done + part.length) got[k] = { line: doc.length - 1, at: line.t.length + pts[k][1] - done };
        line.t += part.replace(/ /g, " ");
        for (let j = 0; j < part.length; j++) line.f.push(flags);
        done += part.length + 1;
      });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.tagName === "BR") {
      if (!el.nextSibling) return; // the last thing in its block: only there to give an empty line its height
      if (!cur) open();
      cur = null;
      owed = true;
      return;
    }
    if (BLOCKS.has(el.tagName)) {
      const outer = block, before = doc.length;
      block = el;
      cur = null;
      owed = false;
      kids(el, 0);
      if (doc.length === before || owed) open(); // an empty line is still a line
      cur = null;
      owed = false;
      block = outer;
      return;
    }
    kids(el, flagsOf(el, flags));
  };
  kids(root, 0);
  if (!doc.length || owed) open();
  if (!pts || !got[0] || !got[1]) return { doc, sel: null };
  const last = doc.length - 1;
  const fix = (p: Pos): Pos => (p.line > last ? { line: last, at: doc[last].t.length } : p); // a place after the last block is the end
  return { doc, sel: nm.tidy(doc, { a: fix(got[0]), b: fix(got[1]) }) };
}

/* The selection put on the page. On the edge between two stretches the caret goes to the end of the first, so the next
   word typed looks like the one before it. */
function place(root: HTMLElement, sel: Sel) {
  const pt = (p: Pos): [Node, number] => {
    const el = root.childNodes[p.line];
    if (!el) return [root, root.childNodes.length];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let acc = 0;
    let last: Text | null = null;
    for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
      if (p.at <= acc + n.data.length) return [n, p.at - acc];
      acc += n.data.length;
      last = n;
    }
    return last ? [last, last.data.length] : [el, 0];
  };
  const [an, ao] = pt(sel.a), [bn, bo] = pt(sel.b);
  document.getSelection()?.setBaseAndExtent(an, ao, bn, bo);
}

type Snap = { text: string; sel: Sel | null };
const samePos = (x: Pos, y: Pos) => x.line === y.line && x.at === y.at;

/* One box's working parts. Made once for each box and kept for as long as it is on the page. */
function createEditor() {
  let el: HTMLDivElement | null = null;
  let doc: Doc = nm.parse("");
  let text = "";
  let painted = false;
  // Bold, italic or underline switched on or off with nothing selected: what the next word typed here will carry.
  let pending: { flags: number; at: Sel } | null = null;
  let selBefore: Sel | null = null;
  let composing = false;
  const hist: { undo: Snap[]; redo: Snap[]; kind: string; at: number } = { undo: [], redo: [], kind: "", at: 0 };
  const cb = { max: Infinity, onChange: (_t: string) => {}, onState: (_f: number, _k: Kind) => {}, onBroken: () => {}, onFull: () => {} };

  const safe = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
    try { fn(...a); } catch (err) { console.error("Notes editor", err); cb.onBroken(); }
  };
  const end = (d: Doc): Sel => { const p = { line: d.length - 1, at: d[d.length - 1].t.length }; return { a: p, b: p }; };
  const focused = () => !!el && document.activeElement === el;

  /* The page made to match the writing. Left alone when it already does, so a word being typed keeps its spelling
     underline and the caret is never moved for nothing. */
  const show = (d: Doc, sel: Sel | null, force = false) => {
    if (!el) return;
    const want = document.createElement("div");
    paint(want, d);
    if (force || want.innerHTML !== el.innerHTML) {
      el.replaceChildren(...Array.from(want.childNodes));
      if (focused()) place(el, sel ?? end(d));
    }
    el.dataset.empty = String(d.length === 1 && !d[0].t && d[0].k === "p");
  };

  const mirror = () => {
    if (!el) return;
    const g = document.getSelection();
    if (!g || !g.anchorNode || !el.contains(g.anchorNode)) { pending = null; cb.onState(0, "p"); return; }
    const r = read(el);
    const sel = r.sel;
    if (!sel) return;
    if (pending && !(samePos(sel.a, pending.at.a) && samePos(sel.b, pending.at.b))) pending = null;
    const f = nm.collapsed(sel) ? pending?.flags ?? nm.flagsAt(r.doc, sel.a) : [BOLD, ITALIC, UNDER].reduce((x, bit) => x | (nm.allHave(r.doc, sel, bit) ? bit : 0), 0);
    cb.onState(f, r.doc[sel.a.line]?.k ?? "p");
  };

  /* A change to the writing. Refused if it would take the string past the limit. */
  const commit = (d: Doc, sel: Sel | null, kind: "type" | "op") => {
    const st = nm.settle(d, sel);
    if (st.text === text) { show(st.doc, st.sel); mirror(); return; }
    if (st.text.length > cb.max && st.text.length > nm.serialise(doc).length) { show(doc, selBefore, true); mirror(); cb.onFull(); return; }
    const now = Date.now();
    if (!(kind === "type" && hist.kind === "type" && now - hist.at < 900)) { hist.undo.push({ text, sel: selBefore }); if (hist.undo.length > 100) hist.undo.shift(); }
    hist.redo = [];
    hist.kind = kind;
    hist.at = now;
    doc = st.doc;
    text = st.text;
    cb.onChange(text); // first, so the words are kept even if drawing them were to fail
    show(st.doc, st.sel);
    mirror();
  };

  const now = (): { doc: Doc; sel: Sel } | null => { if (!el) return null; const r = read(el); return r.sel ? { doc: r.doc, sel: r.sel } : null; };
  // For a toolbar button pressed before the box was clicked into: the caret goes to the end.
  const ensure = () => { if (el && !focused()) { el.focus(); place(el, end(doc)); } return now(); };

  const toggle = (bit: number) => {
    const c = ensure();
    if (!c) return;
    selBefore = c.sel;
    if (nm.collapsed(c.sel)) { pending = { flags: (pending?.flags ?? nm.flagsAt(c.doc, c.sel.a)) ^ bit, at: c.sel }; mirror(); return; }
    const r = nm.format(c.doc, c.sel, bit);
    commit(r.doc, r.sel, "op");
  };
  const makeList = (kind: "b" | "n") => {
    const c = ensure();
    if (!c) return;
    selBefore = c.sel;
    const r = nm.list(c.doc, c.sel, kind);
    commit(r.doc, r.sel, "op");
  };
  const restore = (e: Snap) => {
    doc = nm.parse(e.text);
    text = e.text;
    hist.kind = "";
    pending = null;
    show(doc, e.sel, true);
    cb.onChange(text);
    mirror();
  };
  const undo = () => { const e = hist.undo.pop(); if (!e) return; hist.redo.push({ text, sel: now()?.sel ?? null }); restore(e); };
  const redo = () => { const e = hist.redo.pop(); if (!e) return; hist.undo.push({ text, sel: now()?.sel ?? null }); restore(e); };

  /* Pasted or dropped words go in as plain text, cut short if they would not fit. */
  const put = (raw: string) => {
    const c = now();
    if (!c) return;
    selBefore = c.sel;
    let t = raw.replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/\t/g, " ");
    for (let i = 0; i < 8 && t; i++) {
      const r = nm.insert(c.doc, c.sel, t, pending?.flags);
      const over = nm.settle(r.doc).text.length - cb.max;
      if (over <= 0) { pending = null; commit(r.doc, r.sel, "op"); if (i) cb.onFull(); return; }
      t = t.slice(0, Math.max(0, t.length - over));
      const tail = t.charCodeAt(t.length - 1);
      if (tail >= 0xd800 && tail <= 0xdbff) t = t.slice(0, -1); // never half an emoji
    }
    cb.onFull();
  };

  const onBeforeInput = safe((e: InputEvent) => {
    if (e.isComposing || composing) return;
    const c = now();
    selBefore = c?.sel ?? null;
    if (!c) return;
    const t = e.inputType;
    if (t === "insertParagraph" || t === "insertLineBreak") { e.preventDefault(); pending = null; const r = nm.enter(c.doc, c.sel); commit(r.doc, r.sel, "op"); return; }
    if (t === "insertFromPaste" || t === "insertFromPasteAsQuotation" || t === "insertFromYank") { e.preventDefault(); put(e.dataTransfer?.getData("text/plain") ?? e.data ?? ""); return; }
    if (t === "insertFromDrop" || t === "deleteByDrag") { e.preventDefault(); return; }
    if (t === "formatBold" || t === "formatItalic" || t === "formatUnderline") { e.preventDefault(); toggle(t === "formatBold" ? BOLD : t === "formatItalic" ? ITALIC : UNDER); return; }
    if (t === "historyUndo" || t === "historyRedo") { e.preventDefault(); if (t === "historyUndo") undo(); else redo(); return; }
    if (t === "deleteContentBackward") { const r = nm.unlist(c.doc, c.sel); if (r) { e.preventDefault(); commit(r.doc, r.sel, "op"); } return; }
    if (t === "insertText" && pending && e.data) { e.preventDefault(); const r = nm.insert(c.doc, c.sel, e.data, pending.flags); pending = null; commit(r.doc, r.sel, "type"); return; }
    if (t.startsWith("format") || t === "insertOrderedList" || t === "insertUnorderedList" || t === "insertHorizontalRule" || t === "insertLink") e.preventDefault();
  });
  const onInput = safe(() => { if (composing || !el) return; const r = read(el); commit(r.doc, r.sel, "type"); });
  const onKeyDown = safe((e: KeyboardEvent) => {
    if (e.isComposing || composing) return;
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && !e.altKey) {
      if (!e.shiftKey && (key === "b" || key === "i" || key === "u")) { e.preventDefault(); toggle(key === "b" ? BOLD : key === "i" ? ITALIC : UNDER); }
      else if (e.shiftKey && (e.code === "Digit8" || e.code === "Digit7")) { e.preventDefault(); makeList(e.code === "Digit8" ? "b" : "n"); }
      else if (key === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (key === "y" && !e.shiftKey) { e.preventDefault(); redo(); }
      return;
    }
    if (e.key === "Tab" && !e.altKey) {
      const c = now();
      const r = c && nm.shift(c.doc, c.sel, e.shiftKey ? -1 : 1);
      if (c && r) { e.preventDefault(); selBefore = c.sel; commit(r.doc, r.sel, "op"); } // outside a list, Tab moves on as it does everywhere
    }
  });
  const onPaste = safe((e: ClipboardEvent) => { e.preventDefault(); put(e.clipboardData?.getData("text/plain") ?? ""); });
  const onDrop = (e: DragEvent) => e.preventDefault();
  const onCompStart = () => { composing = true; };
  // Words built up with an input method are read once they are finished, never while they are being put together.
  const onCompEnd = () => { composing = false; setTimeout(onInput, 0); };
  const onSelection = safe(() => { if (!composing) mirror(); });

  return {
    cb,
    toggle: safe(toggle),
    makeList: safe(makeList),
    mount(node: HTMLDivElement) {
      el = node;
      node.addEventListener("beforeinput", onBeforeInput);
      node.addEventListener("input", onInput);
      node.addEventListener("keydown", onKeyDown);
      node.addEventListener("paste", onPaste);
      node.addEventListener("drop", onDrop);
      node.addEventListener("compositionstart", onCompStart);
      node.addEventListener("compositionend", onCompEnd);
      document.addEventListener("selectionchange", onSelection);
      return () => {
        node.removeEventListener("beforeinput", onBeforeInput);
        node.removeEventListener("input", onInput);
        node.removeEventListener("keydown", onKeyDown);
        node.removeEventListener("paste", onPaste);
        node.removeEventListener("drop", onDrop);
        node.removeEventListener("compositionstart", onCompStart);
        node.removeEventListener("compositionend", onCompEnd);
        document.removeEventListener("selectionchange", onSelection);
      };
    },
    /* The writing as it now stands for everyone. Drawn only if it is not what is already here; never reported back. */
    sync: safe((value: string) => {
      if (painted && value === text) return;
      painted = true;
      doc = nm.parse(value);
      text = value;
      hist.undo = [];
      hist.redo = [];
      hist.kind = "";
      pending = null;
      show(doc, null, true);
    }),
    sel(): [number, number] | null {
      if (!el || !focused()) return null;
      try { const r = read(el); return r.sel ? [nm.offsetOf(text, r.sel.a), nm.offsetOf(text, r.sel.b)] : null; } catch { return null; }
    },
    setSel: safe((a: number, b: number) => { if (el && focused()) place(el, { a: nm.posOf(text, a), b: nm.posOf(text, b) }); }),
  };
}

const LIST_B = <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M6.500 4h7M6.500 8h7M6.500 12h7" /><circle cx="2.750" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="2.750" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="2.750" cy="12" r="1" fill="currentColor" stroke="none" /></svg>;
const LIST_N = <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M7 4h6.500M7 8h6.500M7 12h6.500" /><path d="M2.250 3.250l1-.5v3M2 9.750c.3-.7 1.900-.7 1.900.2 0 .7-1.900 1.300-1.900 2.300h2" strokeWidth="1.200" strokeLinejoin="round" /></svg>;

export const RichText = forwardRef<RichHandle, {
  id: string; value: string; max: number; placeholder: string; label: ReactNode; status: ReactNode;
  onChange: (text: string) => void; onBlur: () => void; onBroken: () => void; onFull: () => void;
}>(function RichText({ id, value, max, placeholder, label, status, onChange, onBlur, onBroken, onFull }, ref) {
  const [ed] = useState(createEditor);
  const [on, setOn] = useState<{ f: number; k: Kind }>({ f: 0, k: "p" });
  const node = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ed.cb.max = max;
    ed.cb.onChange = onChange;
    ed.cb.onBroken = onBroken;
    ed.cb.onFull = onFull;
    ed.cb.onState = (f, k) => setOn((was) => (was.f === f && was.k === k ? was : { f, k }));
  });
  useLayoutEffect(() => (node.current ? ed.mount(node.current) : undefined), [ed]);
  useLayoutEffect(() => { ed.sync(value); }, [ed, value]);
  useImperativeHandle(ref, () => ({ sel: () => ed.sel(), setSel: (a, b) => ed.setSel(a, b) }), [ed]);
  // Buttons never take the caret out of the writing: they are pressed with the mouse, and the keyboard has the shortcuts.
  const btn = (tip: string, pressed: boolean, run: () => void, face: ReactNode, cls?: string) => (
    <span className="tip" data-tip={tip}>
      <button type="button" tabIndex={-1} className={`${s.richBtn} ${cls ?? ""}`} aria-label={tip} aria-pressed={pressed} onMouseDown={(e) => e.preventDefault()} onClick={run}>{face}</button>
    </span>
  );
  return (
    <>
      <div className={s.noteHead}>
        <span id={`${id}-label`} className={s.noteLabel} onClick={() => node.current?.focus()}>{label}</span>
        {status}
        <div className={s.richBar} role="toolbar" aria-label="Formatting" aria-controls={id}>
          {btn("Bold", !!(on.f & BOLD), () => ed.toggle(BOLD), "B", s.richB)}
          {btn("Italic", !!(on.f & ITALIC), () => ed.toggle(ITALIC), "I", s.richI)}
          {btn("Underline", !!(on.f & UNDER), () => ed.toggle(UNDER), "U", s.richU)}
          {btn("Bullets", on.k === "b", () => ed.makeList("b"), LIST_B)}
          {btn("Numbers", on.k === "n", () => ed.makeList("n"), LIST_N)}
        </div>
      </div>
      <div ref={node} id={id} className={`control ${s.rich}`} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true"
        aria-labelledby={`${id}-label`} data-placeholder={placeholder} spellCheck onBlur={onBlur} />
    </>
  );
});
