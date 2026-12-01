"use client";

import { useEffect, useRef, useState } from "react";
import * as ch from "@/lib/chamber";
import type { Chamber } from "@/lib/chamber";
import s from "../Chambers.module.css";
import board from "../board.module.css";
import PanelTabs from "../PanelTabs";
import { Placard } from "../Drawings";
import { type Act } from "./shared";
import { Lists, AmendmentForm, AmendmentQueue, DecidedAmendments } from "./amendments";
import { Motions, Documents } from "./motions";

export type SidePanel = "list" | "amend" | "motions" | "docs";
const ORDER: SidePanel[] = ["list", "amend", "motions", "docs"];
const LABEL: Record<SidePanel, string> = { list: "List", amend: "Amendments", motions: "Motions", docs: "Resolutions" };

/* The column beside the stage: the speakers' list, the amendments, the motions and the resolutions, whichever this step
   has open. With more than one, a row of tabs switches between them; the one that matters for the step is chosen as
   the step changes, but never while the chair is typing in the column. Every panel stays mounted, so a half-typed
   amendment or motion is kept when the chair looks at another. */
export function Side({ c, act, show }: { c: Chamber; act: Act; show: Record<SidePanel, boolean> }) {
  const ids = ORDER.filter((p) => show[p]);
  const k = c.tr?.cauc?.kind ?? null;
  const want: SidePanel | undefined =
    c.poll?.kind === "motion" && show.motions ? "motions"
    : c.step === "amend" && c.amend?.stage !== "debate" && show.amend ? "amend"
    : c.step === "caucus" && (k === "unmod" || k === "final") && show.motions ? "motions"
    : ids[0];
  const key = [c.step, c.amend?.stage ?? "", k ?? "", c.poll?.kind ?? ""].join("|");
  const box = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<SidePanel | undefined>(want);
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    // eslint-disable-next-line react-hooks/refs -- read once as the step changes: the chair's focus decides whether the column may switch
    if (typeof document === "undefined" || !box.current?.contains(document.activeElement)) setTab(want);
  }
  const cur = tab && ids.includes(tab) ? tab : want;

  // "Add States to Speakers' List" on the stage: the list's tab, with its picker ready.
  useEffect(() => {
    const toList = () => {
      setTab("list");
      setTimeout(() => {
        const el = document.getElementById("ch-add");
        if (!el) return;
        el.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        el.focus({ preventScroll: true });
      }, 40);
    };
    const toMotion = () => setTab("motions");
    window.addEventListener("chambers:list", toList);
    window.addEventListener("chambers:motion", toMotion);
    return () => { window.removeEventListener("chambers:list", toList); window.removeEventListener("chambers:motion", toMotion); };
  }, []);

  const count: Record<SidePanel, number> = {
    list: c.debate.list.length,
    amend: ch.waitingAmendments(c).length,
    motions: c.tr ? ch.waitingMotions(c).length : 0,
    docs: c.tr ? c.tr.docs.filter((d) => !d.result).length : 0,
  };
  const tabs = ids.length > 1;
  const opened = c.step !== "welcome" && c.step !== "roll"; // decided amendments are shown from the debate on, as before
  const decided = c.amendments.some((a) => a.status !== "waiting" && a.status !== "entertained");
  const voting = c.step === "vote" || c.step === "closed" || c.step === "ended";
  const panel = (id: SidePanel, node: React.ReactNode) => !show[id] ? null : (
    <div key={id} id={tabs ? `rl-panel-${id}` : undefined} role={tabs ? "tabpanel" : undefined} aria-labelledby={tabs ? `rl-tab-${id}` : undefined}
      hidden={cur !== id} className={s.sidePanel}>
      {node}
    </div>
  );

  return (
    <aside ref={box} className={s.sideRail} aria-label="Lists, amendments and motions">
      {tabs && cur && (
        <div className={s.sideTabs}>
          <PanelTabs idPrefix="rl" label="Beside the floor" tab={cur} setTab={setTab}
            tabs={ids.map((id) => ({ id, label: LABEL[id], icon: null, badge: count[id] || undefined, badgeNote: id === "list" ? "on the list" : "waiting" }))} />
        </div>
      )}
      {ids.length === 0 && !(opened && decided) && (
        <div className={`${board.empty} ${s.emptyCard} ${s.sideEmpty}`}>
          <Placard />
          {voting
            ? <p className={board.emptyTitle}>No Lists <em>During the Vote</em></p>
            : <p className={board.emptyTitle}>Lists Open <em>With the Debate</em></p>}
        </div>
      )}
      {panel("list", <Lists c={c} act={act} />)}
      {panel("amend", <>
        <AmendmentForm c={c} act={act} />
        <AmendmentQueue c={c} act={act} />
        <DecidedAmendments c={c} />
      </>)}
      {panel("motions", <Motions c={c} act={act} />)}
      {panel("docs", <Documents c={c} act={act} />)}
      {!show.amend && opened && <DecidedAmendments c={c} />}
    </aside>
  );
}
