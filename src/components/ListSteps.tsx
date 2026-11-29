import lf from "./ListForm.module.css";

// Where a new listing is up to: "Step 2 of 14 · Name" over a thin bar of segments, one per step. A step already reached
// can be clicked to go back to it (or forward again, which checks the steps in between first); hovering one names it.
export default function ListSteps({ steps, current, furthest, onGo }: {
  steps: { id: string; label: string }[]; current: number; furthest: number; onGo: (to: number) => void;
}) {
  return (
    <nav className={lf.steps} aria-label="Steps">
      <p className={lf.stepsText} aria-live="polite">
        <span className={lf.stepsCount}>Step {current + 1} of {steps.length}</span>
        <span aria-hidden="true"> &middot; </span>
        <span key={current} className="t-swap">{steps[current].label}</span>
      </p>
      <ol className={lf.stepsBar} style={{ "--n": steps.length } as React.CSSProperties}>
        {steps.map((st, i) => {
          // "reached": got to already, and not the one open now, so it can be opened.
          const state = i === current ? "current" : i <= furthest ? "reached" : "todo";
          return (
            <li key={st.id}>
              <button
                type="button" className={lf.seg} data-state={state} data-past={i < current || undefined} disabled={state !== "reached"}
                aria-current={state === "current" ? "step" : undefined} onClick={() => onGo(i)} title={st.label}
              >
                <span className="sr-only">Step {i + 1}: {st.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
