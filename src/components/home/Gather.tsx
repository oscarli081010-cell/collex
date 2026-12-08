import HeroMark from "./HeroMark";
import s from "./home.module.css";

// Where conference details used to be, and what Collex makes of them. The page holds still while the old places are
// drawn into the C one by one, then the line and the three things every page carries come up. Each piece has its own
// stretch of the scroll; without scroll-driven animations, or with reduced motion, it is simply the finished section
// with the old places crossed out.

// x and y are how far each starts from the C, in steps that shrink with the window (see --ux and --uy); r is its tilt.
const SOURCES = [
  { text: "School websites", x: -27, y: -10, r: -5 },
  { text: "Group chats", x: 25, y: -11, r: 4 },
  { text: "Instagram stories", x: -26, y: 3, r: 3 },
  { text: "Google Forms", x: 26, y: 2, r: -4 },
  { text: "Email chains", x: -19, y: 11, r: 5 },
  { text: "Word of mouth", x: 18, y: 12, r: -3 },
];
const FACTS = ["Dates", "Committees", "How to apply"];

export default function Gather() {
  return (
    <section className={s.gather} aria-labelledby="gather-h">
      <div className={s.gatherHold}>
        <div className={`container ${s.gatherInner}`}>
          <p className={s.kicker}>No more hunting through</p>
          <div className={s.gatherCore}>
            <ul className={s.sources}>
              {SOURCES.map((c, i) => (
                <li key={c.text} className={s.source} style={{ "--x": c.x, "--y": c.y, "--r": `${c.r}deg`, animationRange: `contain ${4 + i * 6}% contain ${30 + i * 6}%` } as React.CSSProperties}>{c.text}</li>
              ))}
            </ul>
            <HeroMark className={s.gatherMark} />
          </div>
          <h2 id="gather-h" className={`serif ${s.h2} ${s.gatherTitle}`}>Every conference, <em>one clear page.</em></h2>
          <ul className={s.facts}>
            {FACTS.map((f, i) => <li key={f} className={s.fact} style={{ animationRange: `contain ${66 + i * 5}% contain ${78 + i * 5}%` }}>{f}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
