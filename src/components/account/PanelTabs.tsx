"use client";

import { useRef } from "react";
import { usePill } from "../usePill";

export type PanelTab<T extends string> = { id: T; label: string; icon: React.ReactNode; /** A count shown on the tab, for something waiting. */ badge?: number; badgeNote?: string };

// The sliding two-or-more tab control used on the account page and when editing a listing. The panels it switches
// are the page's own: each needs id `${idPrefix}-panel-${id}` and aria-labelledby `${idPrefix}-tab-${id}`.
export default function PanelTabs<T extends string>({ tabs, tab, setTab, label, idPrefix }: { tabs: PanelTab<T>[]; tab: T; setTab: (t: T) => void; label: string; idPrefix: string }) {
  const box = useRef<HTMLDivElement>(null);
  const pill = usePill(box, '[aria-selected="true"]', tab);
  // Left and right move between the tabs, wrapping round; Home and End go to the first and last.
  const onKey = (e: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const at = tabs.findIndex((t) => t.id === tab);
    const to = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (at + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
    const next = tabs[to].id;
    setTab(next);
    box.current?.querySelector<HTMLElement>(`#${idPrefix}-tab-${next}`)?.focus();
  };
  return (
    <div ref={box} className={`seg block ${tabs.length > 3 ? "segMany" : ""}`} role="tablist" aria-label={label} onKeyDown={onKey}>
      <span ref={pill} className="t-pill segThumb" aria-hidden="true" />
      {tabs.map((a) => (
        <button key={a.id} id={`${idPrefix}-tab-${a.id}`} type="button" role="tab" aria-selected={tab === a.id} aria-controls={`${idPrefix}-panel-${a.id}`}
          tabIndex={tab === a.id ? 0 : -1} onClick={() => setTab(a.id)} className="segBtn">
          {a.icon}{a.label}
          {a.badge ? (<>
            <span className="badge solid segCount" aria-hidden="true">{a.badge}</span>
            <span className="sr-only">, {a.badgeNote ?? `${a.badge} waiting`}</span>
          </>) : null}
        </button>
      ))}
    </div>
  );
}
