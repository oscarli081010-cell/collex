import s from "./home.module.css";
import StatementGlint from "./StatementGlint";

// The statement: the page holds still while the sentence lights up word by word, then, as the page scrolls on, the two
// places people used to hunt through are struck out. Each word gets its own stretch of the scroll (its animation range); without scroll-driven
// animations, or with reduced motion, it is simply the finished sentence.

type Part = string | { em: string } | { chip: string; icon: "web" | "chat"; tail?: string };

const FIRST: Part[] = ["Dates,", "committees", "and", "the", "links", "to", "apply", "for", { em: "every" }, { em: "conference," }, "in", "the", "same", "clear", "format."];
const SECOND: Part[] = ["No", "more", "hunting", "through", { chip: "school websites", icon: "web" }, "and", { chip: "group chats", icon: "chat", tail: "." }];

const COUNT = FIRST.length + SECOND.length;
const START = 2; // where the first word starts lighting, as a share of the time the page holds still
const SPAN = 82; // over how much of it the words light up (the last one is lit just as the hold lets go)
const range = (i: number) => {
  const a = START + (i / COUNT) * SPAN;
  return { animationRange: `contain ${a.toFixed(1)}% contain ${(a + 9).toFixed(1)}%` };
};

// The accented words also catch a glint once both are lit: a light runs through "every", then on through
// "conference," (each word's share of the sweep matches its length, so it reads as one pass). It plays on a clock, not
// the scroll: StatementGlint starts it when the scroll passes LIT.
const EM = FIRST.flatMap((p, i) => (typeof p === "object" && "em" in p ? [{ i, len: p.em.length }] : []));
const LIT = START + (EM[EM.length - 1].i / COUNT) * SPAN + 9; // where the last accented word is fully lit (see range)
const SWEEP_MS = 1100;
const glintTiming = (i: number) => {
  const total = EM.reduce((n, e) => n + e.len, 0);
  let a = 0;
  for (const e of EM) {
    const d = (e.len / total) * SWEEP_MS;
    if (e.i === i) return { ...range(i), "--glint-delay": `${Math.round(a)}ms`, "--glint-ms": `${Math.round(d)}ms` } as React.CSSProperties;
    a += d;
  }
  return range(i);
};

const ICONS = {
  web: <svg width="1em" height="1em" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M2 8h12M8 2c1.8 1.7 2.6 3.7 2.6 6S9.8 12.3 8 14C6.2 12.3 5.4 10.3 5.4 8S6.2 3.7 8 2z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>,
  chat: <svg width="1em" height="1em" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3.5h10a1 1 0 011 1v6a1 1 0 01-1 1H7l-3 2.5v-2.5H3a1 1 0 01-1-1v-6a1 1 0 011-1z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>,
};

function Words({ parts, from }: { parts: Part[]; from: number }) {
  return parts.map((p, j) => {
    const i = from + j;
    const space = j < parts.length - 1 ? " " : null;
    if (typeof p === "string") return <span key={i}><span className={s.w} style={range(i)}>{p}</span>{space}</span>;
    if ("em" in p) return <span key={i}><em className={`${s.w} ${s.glint}`} style={glintTiming(i)}>{p.em}</em>{space}</span>;
    return (
      <span key={i}>
        <span className={s.w} style={range(i)}>
          <span className={s.chip}>
            <span className={s.chipIcon}>{ICONS[p.icon]}</span>
            <span className={s.chipText}>{p.chip}</span>
            <span className={s.strike} aria-hidden="true" />
          </span>
          {p.tail}
        </span>
        {space}
      </span>
    );
  });
}

export default function Statement() {
  return (
    <section className={s.statement} aria-label="Why Collex">
      <StatementGlint at={LIT} />
      <div className={s.statementHold}>
        <p className={`container serif ${s.statementText}`}>
          <span className={s.line}><Words parts={FIRST} from={0} /></span>{" "}
          <span className={s.line}><Words parts={SECOND} from={FIRST.length} /></span>
        </p>
      </div>
    </section>
  );
}
