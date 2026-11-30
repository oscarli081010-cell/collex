import type { Metadata } from "next";
import Link from "next/link";
import PageBand from "@/components/PageBand";
import { GUIDES } from "@/lib/guides";
import s from "@/components/Guides.module.css";

export const metadata: Metadata = {
  alternates: { canonical: "/guides" },
  title: "Guides · Collex",
  description: "Short Model UN guides: your first conference, speaking, research, chairing, resolutions, a glossary and running a school conference.",
};

const GROUPS = ["Chairs", "Delegates", "Organisers"] as const;
// Every card in reading order, so the cards rise in one after another across the groups, as the conferences do.
const ORDER = GROUPS.flatMap((g) => GUIDES.filter((x) => x.for === g).map((x) => x.slug));
// Each card's place in the rise: its delay, and the full rise for all but the very first (t-stagger gives the first card
// of every group only the small lift meant for the top of the page, with no delay).
const rise = (slug: string) => {
  const i = ORDER.indexOf(slug);
  const n = Math.min(i, 12);
  return { "--i": n, ...(i > 0 && { animationName: "t-rise", animationDelay: `calc(${n} * var(--duration-stagger) * 2)` }) } as React.CSSProperties;
};

export default function GuidesPage() {
  return (
    <main id="top" className="container">
      <PageBand centre title="MUN" accent="guides" figures={[{ label: "Guides", value: String(GUIDES.length) }]} />
      <div className={s.wrap}>
        {GROUPS.map((g) => (
          <section key={g} aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className={s.group}>For <em>{g}</em></h2>
            <div className={`t-stagger ${s.grid}`}>
              {GUIDES.filter((x) => x.for === g).map((x) => (
                <Link key={x.slug} href={`/guides/${x.slug}`} className={`panel ${s.card}`} style={rise(x.slug)}>
                  <span className={s.title}>{x.title} <em>{x.accent}</em></span>
                  <span className={s.lead}>{x.lead}</span>
                  <span className={s.meta}>{x.minutes} min read</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
