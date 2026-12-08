import s from "./home.module.css";

// The places conference details used to be, crossed out and drifting past in two rows, over the line that says what
// Collex does instead. The rows move on their own; with reduced motion they sit still.
const ROWS = [
  ["School websites", "Group chats", "Instagram stories", "Google Forms", "Email chains", "Word of mouth"],
  ["Facebook events", "PDF flyers", "Teachers’ inboxes", "Old posters", "Screenshots", "Someone’s cousin"],
];

export default function Gather() {
  return (
    <section id="gather" className={s.gather} aria-labelledby="gather-h">
      <p className={s.kicker} data-rise>No more hunting through</p>
      <div className={s.rows}>
        {ROWS.map((row, r) => (
          <div key={r} className={s.row} data-back={r === 1 ? "" : undefined}>
            {/* The list twice over, so the row can loop without a seam; the second copy is for the eye only. */}
            {[0, 1].map((copy) => (
              <ul key={copy} className={s.sources} aria-hidden={copy === 1 ? "true" : undefined}>
                {row.map((t) => <li key={t} className={s.source}>{t}</li>)}
              </ul>
            ))}
          </div>
        ))}
      </div>
      <h2 id="gather-h" className={`container serif ${s.h2} ${s.gatherTitle}`} data-rise>Every conference, <em>one clear page.</em></h2>
    </section>
  );
}
