"use client";

import { useEffect, useRef, useState } from "react";
import HeroMark from "./HeroMark";
import s from "./home.module.css";

// Where conference details used to be, and what Collex makes of them. The old places start scattered around the C; once
// the section is in view they are drawn into it one after another, the C grows, and the line lights up. It plays once,
// on a clock, so it is as smooth as the screen allows however the page is scrolled. Without script, or with reduced
// motion, it is simply the finished section with the old places crossed out.

// x and y are how far each starts from the C, in steps that shrink with the window (see --ux and --uy); r is its tilt.
const SOURCES = [
  { text: "School websites", x: -27, y: -10, r: -5 },
  { text: "Group chats", x: 25, y: -11, r: 4 },
  { text: "Instagram stories", x: -27, y: 2, r: 3 },
  { text: "Google Forms", x: 27, y: 1, r: -4 },
  { text: "Email chains", x: -19, y: 10, r: 5 },
  { text: "Word of mouth", x: 18, y: 11, r: -3 },
];

export default function Gather() {
  const hold = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"still" | "live" | "play">("still");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !hold.current) return;
    setState("live");
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setState("play"); io.disconnect(); }
    }, { threshold: 0.7 });
    io.observe(hold.current);
    return () => io.disconnect();
  }, []);

  return (
    <section id="gather" className={s.gather} aria-labelledby="gather-h" data-state={state}>
      <div ref={hold} className={s.gatherHold}>
        <div className={`container ${s.gatherInner}`}>
          <p className={s.kicker}>No more hunting through</p>
          <div className={s.gatherCore}>
            <ul className={s.sources}>
              {SOURCES.map((c, i) => (
                <li key={c.text} className={s.source} style={{ "--x": c.x, "--y": c.y, "--r": `${c.r}deg`, "--i": i } as React.CSSProperties}>{c.text}</li>
              ))}
            </ul>
            <HeroMark className={s.gatherMark} />
          </div>
          <h2 id="gather-h" className={`serif ${s.h2} ${s.gatherTitle}`}>Every conference, <em>one clear page.</em></h2>
        </div>
      </div>
    </section>
  );
}
