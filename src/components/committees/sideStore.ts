"use client";

import { useSyncExternalStore } from "react";

/* What the column beside the stage holds, kept in this browser: which cards are shown, their order, which are pinned to
   the top, whether a card with nothing in it steps aside, how big the cards are and how wide the column is. The column and Settings both read and change it here, so a
   change in one is in the other at once. */
export type Widget = "tips" | "jump" | "add" | "next" | "amends" | "amendAdd" | "attend" | "notes" | "balance" | "warn";
export const WIDGETS: { id: Widget; label: string }[] = [
  { id: "tips", label: "Chair’s Script" },
  { id: "jump", label: "Jump To" },
  { id: "add", label: "Add to Speakers’ List" },
  { id: "next", label: "Speakers’ List" },
  { id: "amends", label: "Next Amendments" },
  { id: "amendAdd", label: "Add an Amendment" },
  { id: "attend", label: "Attendance" },
  { id: "notes", label: "Quick Notes" },
  { id: "balance", label: "Speaking Balance" },
  { id: "warn", label: "Warnings" },
];
const ALL = WIDGETS.map((w) => w.id);
const KEY = "collex:console-side-3";
const ORDER_KEY = "collex:console-side-order";
const PIN_KEY = "collex:console-side-pins";
const EMPTY_KEY = "collex:console-side-hide-empty";
const SIZE_KEY = "collex:console-side-size";
const WIDTH_KEY = "collex:console-side-width";
export type CardSize = "small" | "medium" | "large";
export type RailWidth = "narrow" | "medium" | "wide";
const SIZES: CardSize[] = ["small", "medium", "large"];
const WIDTHS: RailWidth[] = ["narrow", "medium", "wide"];
const DEFAULT: Widget[] = ["tips", "balance", "jump", "add", "next", "amends", "amendAdd"];
// The Chair's Script and, under it, the Speaking Balance ride at the top of the column unless the chair unpins them.
const DEFAULT_PINS: Widget[] = ["tips", "balance"];
const DEFAULT_ORDER: Widget[] = ["tips", "balance", ...WIDGETS.map((w) => w.id).filter((w) => w !== "tips" && w !== "balance")];
// Set once this browser's column has been given the Speaking Balance, pinned under the Chair's Script (10 Dec 2026).
const BALANCE_KEY = "collex:console-side-balance-pinned";

/* Ready-made columns. Standard: the Chair's Script and the Speaking Balance pinned at the top, then adding to the
   speakers' list and the list itself. None: no column at all, the stage across the whole width. */
export type Preset = "standard" | "none";
const PRESETS: Record<Preset, { on: Widget[]; pins: Widget[] }> = {
  standard: { on: ["tips", "balance", "add", "next"], pins: ["tips", "balance"] },
  none: { on: [], pins: [] },
};
export const PRESET_ITEMS: { id: Preset; label: string }[] = [{ id: "standard", label: "Standard" }, { id: "none", label: "No Sidebar" }];
const same = (a: Widget[], b: Widget[]) => a.length === b.length && a.every((x) => b.includes(x));

export type SideLayout = { on: Widget[]; order: Widget[]; pins: Widget[]; hideEmpty: boolean; size: CardSize; width: RailWidth };

const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
const ids = (v: unknown) => (Array.isArray(v) ? ALL.filter((id) => v.includes(id)) : null);
function load(): SideLayout {
  const saved = ids(read(KEY));
  const kept = Array.isArray(read(ORDER_KEY)) ? (read(ORDER_KEY) as unknown[]).filter((id): id is Widget => ALL.includes(id as Widget)) : [];
  let l: SideLayout = {
    on: saved ?? DEFAULT,
    order: saved ? [...kept, ...ALL.filter((id) => !kept.includes(id))] : DEFAULT_ORDER,
    pins: saved ? ids(read(PIN_KEY)) ?? [] : DEFAULT_PINS,
    hideEmpty: read(EMPTY_KEY) === true,
    size: SIZES.find((x) => x === read(SIZE_KEY)) ?? "medium",
    width: WIDTHS.find((x) => x === read(WIDTH_KEY)) ?? "medium",
  };
  // A column arranged before the Speaking Balance was pinned by default is given it once: shown, pinned, and placed
  // straight under the Chair's Script (which is pinned with it, so the script stays on top). A chair who then unpins
  // or hides it keeps their choice, and a browser set to No Sidebar is left with none.
  if (read(BALANCE_KEY) !== true) {
    if (saved && saved.length) {
      const order: Widget[] = l.order.filter((w) => w !== "balance");
      order.splice(order.indexOf("tips") + 1, 0, "balance");
      const on = l.on, pins = l.pins;
      const pin = (w: Widget) => w === "balance" || (w === "tips" && on.includes("tips")) || pins.includes(w);
      l = { ...l, on: ALL.filter((w) => w === "balance" || on.includes(w)), pins: ALL.filter(pin), order };
      try {
        localStorage.setItem(KEY, JSON.stringify(l.on)); localStorage.setItem(PIN_KEY, JSON.stringify(l.pins)); localStorage.setItem(ORDER_KEY, JSON.stringify(l.order));
      } catch { /* kept for this visit only */ }
    }
    try { localStorage.setItem(BALANCE_KEY, "true"); } catch { /* asked again next visit */ }
  }
  return l;
}

const SERVER: SideLayout = { on: DEFAULT, order: DEFAULT_ORDER, pins: DEFAULT_PINS, hideEmpty: false, size: "medium", width: "medium" };
let cur: SideLayout | null = null;
const subs = new Set<() => void>();
const get = () => (cur ??= load());
function save(next: SideLayout) {
  cur = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next.on));
    localStorage.setItem(ORDER_KEY, JSON.stringify(next.order));
    localStorage.setItem(PIN_KEY, JSON.stringify(next.pins));
    localStorage.setItem(EMPTY_KEY, JSON.stringify(next.hideEmpty));
    localStorage.setItem(SIZE_KEY, JSON.stringify(next.size));
    localStorage.setItem(WIDTH_KEY, JSON.stringify(next.width));
  } catch { /* kept for this visit only */ }
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const flip = (list: Widget[], id: Widget) => ALL.filter((w) => (w === id ? !list.includes(w) : list.includes(w)));

export function useSideLayout() {
  const l = useSyncExternalStore(subscribe, get, () => SERVER);
  return {
    ...l,
    toggle: (id: Widget) => save({ ...get(), on: flip(get().on, id) }),
    pin: (id: Widget) => save({ ...get(), pins: flip(get().pins, id) }),
    setHideEmpty: (v: boolean) => save({ ...get(), hideEmpty: v }),
    setSize: (v: CardSize) => save({ ...get(), size: v }),
    setWidth: (v: RailWidth) => save({ ...get(), width: v }),
    move: (from: number, to: number) => {
      const order = [...get().order];
      if (from < 0 || to < 0 || to >= order.length) return;
      order.splice(to, 0, ...order.splice(from, 1));
      save({ ...get(), order });
    },
    /** The preset the column matches now, if any. */
    preset: (Object.keys(PRESETS) as Preset[]).find((k) => same(l.on, PRESETS[k].on) && (k === "none" || same(l.pins, PRESETS[k].pins))) ?? null,
    usePreset: (k: Preset) => {
      const p = PRESETS[k];
      save({ ...get(), on: ALL.filter((w) => p.on.includes(w)), pins: ALL.filter((w) => p.pins.includes(w)), order: [...p.on, ...get().order.filter((w) => !p.on.includes(w))] });
    },
    /** The cards as the column shows them: pinned ones first, each group in the chair's order. */
    shown: () => { const { on, order, pins } = get(); const vis = order.filter((id) => on.includes(id)); return [...vis.filter((id) => pins.includes(id)), ...vis.filter((id) => !pins.includes(id))]; },
  };
}
