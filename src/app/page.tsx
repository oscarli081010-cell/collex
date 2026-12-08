import type { Metadata } from "next";
import Link from "next/link";
import SiteNotice from "@/components/SiteNotice";
import { getSiteNotice } from "@/lib/data";
import ScrollFx from "@/components/home/ScrollFx";
import Tour from "@/components/home/Tour";
import NextUp from "@/components/home/NextUp";
import Search from "@/components/home/Search";
import HeroTitle from "@/components/home/HeroTitle";
import Model3D from "@/components/home/Model3D";
import Gather from "@/components/home/Gather";
import HeroMark from "@/components/home/HeroMark";
import { Browser, Laptop, Phone, Screen, Shot } from "@/components/home/Devices";
import s from "@/components/home/home.module.css";

// The title and description come from the layout; the home page just names its own address.
export const metadata: Metadata = { alternates: { canonical: "/" } };

// schema.org data naming the site and who runs it, for search results.
const SITE = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Collex",
  url: "https://collex.au",
  alternateName: "collex.au",
  description: "Every Model UN conference in Sydney on one calendar, with dates, committees and how to apply. Free tools to chair a committee or run a conference.",
  publisher: { "@id": "https://collex.au/#organization" },
};

const ORGANIZATION = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": "https://collex.au/#organization",
  name: "Collex",
  url: "https://collex.au",
  logo: "https://collex.au/pwa-512.png",
  email: "hello@collex.au",
  address: { "@type": "PostalAddress", addressLocality: "Sydney", addressRegion: "NSW", addressCountry: "AU" },
};

// The main pages, named for search engines, which may list them under the home page's result.
const NAV = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: [
    ["Conferences", "/conferences"], ["Calendar", "/calendar"], ["Committees", "/chambers"], ["Guides", "/guides"], ["List a Conference", "/list"], ["New to MUN?", "/start"],
  ].map(([name, path], i) => ({ "@type": "SiteNavigationElement", position: i + 1, name, url: `https://collex.au${path}` })),
};

const TOOLS: { title: string; text: string; art: React.ReactNode; wide?: boolean }[] = [
  { title: "The speakers’ list", text: "Add states as placards go up. One key calls the next speaker, and the timer runs on the display.", art: <Icon d="M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M16.5 6.5a4 4 0 010 5M19 4a7.5 7.5 0 010 10" />, wide: true },
  { title: "Motions and votes", text: "Put a motion to the vote, count placards or take a roll call, and record the result.", art: <Icon d="M4 12l5 5L20 6" /> },
  { title: "Analytics", text: "How long each state spoke, every speech, POI and amendment, and the chairs’ marks.", art: <Icon d="M4 20h16M7 16v-4M12 16V6M17 16v-7" /> },
  { title: "Two chairs, one committee", text: "Share a join code and run the console from two laptops at once.", art: <Icon d="M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM2.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5M13.8 15c.7-.3 1.4-.5 2.2-.5 2.5 0 4.7 1.5 5.5 4.5" /> },
  { title: "If the wifi drops", text: "The laptop keeps running the committee, and its display keeps up. Changes are sent when it reconnects.", art: <Icon d="M2 9a15 15 0 0120 0M5.5 12.5a10 10 0 0113 0M9 16a5 5 0 016 0M12 19.5h.01" /> },
];

function Icon({ d }: { d: string }) {
  return <svg className={s.icon} width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const ORGANISE = [
  { n: "01", title: "Applications", text: "Take registrations and chair applications on Collex, or link your own form." },
  { n: "02", title: "Allocation", text: "Accept delegates, allocate committees and countries, and email everyone in one go." },
  { n: "03", title: "Check-in", text: "Scan each delegate’s code at the door with a phone." },
  { n: "04", title: "Every room, live", text: "Link each committee to the conference and follow them all from one page." },
];

export default async function Home() {
  const notice = await getSiteNotice();
  return (
    <main id="top" className={s.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([SITE, ORGANIZATION, NAV]) }} />
      <ScrollFx />

      {/* The first screen: the admin's notice if there is one, the C, the line and the search. */}
      <section className={`container ${s.hero}`}>
        {notice && <div className={s.noticeRow}><SiteNotice notice={notice} /></div>}
        <HeroMark className={s.heroMark} />
        <HeroTitle />
        <div className={s.heroSearch}><Search /></div>
        <p className={s.heroLinks}>
          <Link href="/start" className="link">New to MUN?</Link>
          <span aria-hidden="true">·</span>
          <Link href="/list" className="link">List a Conference</Link>
          <span aria-hidden="true">·</span>
          <a href="https://www.instagram.com/collex.au/" className="link" target="_blank" rel="noopener noreferrer">Instagram</a>
        </p>
        {/* A quiet nudge that there is more below; it fades as soon as the page moves. */}
        <a href="#devices" className={s.scrollCue}>
          Scroll
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
      </section>

      {/* The C opens: its two blades part as the page moves, and the site comes out from between them. */}
      <div id="devices" className={`container ${s.stage}`}>
        <div className={s.stageInner}>
          <HeroMark className={s.stageMark} />
          <Browser className={s.stageBrowser} address="collex.au/calendar">
            <Shot name="laptop-calendar" alt="The Collex calendar, showing April 2027" kind="laptop" sizes="(max-width: 1100px) 92vw, 1000px" priority />
          </Browser>
          <Phone className={s.stagePhone}>
            <Shot name="phone-scmun" alt="The Sydney Collegiate MUN page on Collex, on a phone" kind="phone" sizes="(max-width: 900px) 30vw, 220px" />
          </Phone>
        </div>
      </div>

      <Gather />

      {/* Finding a conference: a dark band like Committees, with a laptop that stays while the steps pass. */}
      <section className={s.pro} aria-labelledby="find-h">
        <div className={`${s.proPanel} ${s.tourPanel}`}>
          <div className="container">
            <header className={`${s.head} ${s.proHead}`} data-rise>
              <p className={s.kicker}>For delegates and teachers</p>
              <h2 id="find-h" className={`serif ${s.h2}`}>Know what’s on, <em>and when.</em></h2>
            </header>
            <Tour />
          </div>
        </div>
      </section>

      <section className={`container ${s.section} ${s.nextSection}`} aria-labelledby="next-h">
        <div className={s.nextHead} data-rise>
          <h2 id="next-h" className={`serif ${s.h2}`}>Coming <em>up.</em></h2>
          <Link href="/calendar" className="link">Open Calendar →</Link>
        </div>
        <NextUp />
      </section>

      {/* Committees: the one dark band, a laptop at the front and the room's display behind it. */}
      <section className={s.pro} aria-labelledby="committees-h">
        <div className={s.proPanel}>
          <div className={`container ${s.proInner}`}>
            <header className={`${s.head} ${s.proHead}`} data-rise>
              <p className={s.kicker}>Committees</p>
              <h2 id="committees-h" className={`serif ${s.h2}`}>Run the room <em>from one laptop.</em></h2>
              <p className={s.proLead}>A free console for chairs, with a display for the projector. Delegates’ devices are optional.</p>
            </header>

            <div className={s.duo}>
              <figure className={s.duoScreen}>
                <Screen>
                  <Shot name="laptop-display" alt="The Committees display: Kenya speaking, 41 seconds left, Japan, Brazil and India up next" kind="laptop" sizes="(max-width: 900px) 92vw, 820px" />
                </Screen>
                <figcaption>On the projector</figcaption>
              </figure>
              <figure className={s.duoLaptop}>
                <Laptop bodyClassName={s.duoBody} model={<Model3D kind="laptop" screen={{ shot: "laptop-console" }} label="The Committees console, with Kenya speaking, on a laptop" />}>
                  <Shot name="laptop-console" alt="The Committees console: a General Assembly in general debate, with Kenya speaking" kind="laptop" sizes="(max-width: 900px) 80vw, 620px" />
                </Laptop>
                <figcaption>On your laptop</figcaption>
              </figure>
            </div>

            <ul className={s.bento}>
              {TOOLS.map((t) => (
                <li key={t.title} className={`${s.tile} ${t.wide ? s.tileWide : ""}`} data-rise>
                  <div className={s.tileArt}>{t.art}</div>
                  <h3 className={s.tileTitle}>{t.title}</h3>
                  <p className={s.tileText}>{t.text}</p>
                </li>
              ))}
            </ul>

            <div className={s.proActions} data-rise>
              <Link href="/chambers" className={`button lg ${s.proButton}`}>Open Committees</Link>
              <Link href="/guides/chairing-with-committees" className={s.proLink}>Read the Chair’s Guide →</Link>
            </div>
          </div>
        </div>
      </section>

      <section className={`container ${s.section}`} aria-labelledby="run-h">
        <header className={s.head} data-rise>
          <p className={s.kicker}>Your conferences</p>
          <h2 id="run-h" className={`serif ${s.h2}`}>List it free. <em>Run it here.</em></h2>
          <p className={s.headLead}>Once it’s listed, the secretariat runs it from one page.</p>
        </header>
        <ol className={s.organise}>
          {ORGANISE.map((o) => (
            <li key={o.n} className={s.orgItem} data-rise>
              <span className={`serif ${s.orgNum}`}>{o.n}</span>
              <h3 className={s.orgTitle}>{o.title}</h3>
              <p className={s.orgText}>{o.text}</p>
            </li>
          ))}
        </ol>
        <p className={s.orgMore} data-rise><Link href="/list" className="link">List a Conference →</Link></p>
      </section>

      {/* The site footer closes the page with the headline again and a way into the conferences. */}
      <section className={`container ${s.end}`} aria-label="Credits">
        {/* The 3D laptop is Ranguel's model, shared under CC BY 4.0, which asks for this line. */}
        <p className={s.credit}>
          3D model: <a href="https://sketchfab.com/3d-models/macbook-neo-f3dd26684f114b1baffd1b0800876627" className="link" rel="noopener noreferrer" target="_blank">MacBook Neo</a> by Ranguel, <a href="https://creativecommons.org/licenses/by/4.0/" className="link" rel="noopener noreferrer license" target="_blank">CC BY 4.0</a>, modified.
        </p>
      </section>
    </main>
  );
}
