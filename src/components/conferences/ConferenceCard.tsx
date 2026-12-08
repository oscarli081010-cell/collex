"use client";

import Link from "next/link";
import { useState, ViewTransition } from "react";
import { formatRange, MONTHS, shown, type ConferenceSummary, photoStyle } from "@/lib/conferences";
import { shortOpens } from "@/lib/schedule";
import Photo from "@/components/Photo";
import { Mark } from "@/lib/brand";
import { useOpen } from "@/components/useOpen";
import g from "./conferences.module.css";

const mon = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3);
const day = (iso: string) => String(Number(iso.slice(8, 10)));
// "1st", "2nd", "3rd", "4th" … "11th", "12th", "13th", "21st": the ending on the last day of the date block.
const ordinal = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");

// The card's date block: the day (or days) large, the month and year under it. "12–14th" over "Mar 2027".
function dateBlock(c: ConferenceSummary): { days: string; suffix?: string; month: string } {
  const a = c.startDate, b = c.endDate && c.endDate !== c.startDate ? c.endDate : null;
  if (!a) return { days: "TBA", month: "Date" };
  const suffix = ordinal(Number((b ?? a).slice(8, 10)));
  if (!b) return { days: day(a), suffix, month: `${mon(a)} ${a.slice(0, 4)}` };
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  return {
    days: `${day(a)}–${day(b)}`,
    suffix,
    month: sameMonth ? `${mon(a)} ${a.slice(0, 4)}` : sameYear ? `${mon(a)}–${mon(b)} ${a.slice(0, 4)}` : `${mon(a)} ${a.slice(2, 4)}–${mon(b)} ${b.slice(2, 4)}`,
  };
}

// The card's name: the long phrases shortened, and the year dropped when the date block shows it. It wraps to two lines.
// "UN Youth New South Wales State Conference 2027" → "UN Youth NSW State Conference".
const shorten = (s: string) => s.replace(/Model United Nations/gi, "MUN").replace(/New South Wales/gi, "NSW").replace(/\s+/g, " ").trim();
function cardName(c: ConferenceSummary): string {
  let n = shorten(c.name);
  const year = c.startDate?.slice(0, 4);
  if (year) n = n.replace(new RegExp(`\\s*(?:${year}|['’]${year.slice(2)})$`), "").trim() || n;
  return n;
}

/** `short` is what a phone card shows, where the strip is narrow. */
type Status = { open: boolean; text: string; short?: string };

// Whether registration or chair applications are open, the way the listing's own buttons work it out. Open is said
// plainly; otherwise a quiet line says when it opens, if the organisers scheduled it.
function useStatus(c: ConferenceSummary, today: string): Status | null {
  const reg = useOpen(c.delegationOpensAt);
  const chair = useOpen(c.chairOpensAt);
  if (c.startDate && c.startDate <= today && (c.endDate ?? c.startDate) >= today) return { open: true, text: "On now" };
  const regLive = Boolean(c.delegationUrl || c.collexRegistration);
  const chairLive = Boolean(c.chairUrl);
  const regOpen = regLive && reg === "open";
  const chairOpen = (chairLive && chair === "open") || Boolean(c.collexApplications && c.id);
  if (regOpen && chairOpen) return { open: true, text: "Registration and chairs open", short: "Reg. and chairs open" };
  if (regOpen) return { open: true, text: "Registration open" };
  if (chairOpen) return { open: true, text: "Chair applications open", short: "Chair apps open" };
  // Before the browser has read the clock a scheduled opening isn't known yet: say nothing rather than the wrong thing.
  if ((regLive && reg === "unknown") || (chairLive && chair === "unknown")) return null;
  if (regLive && c.delegationOpensAt) return { open: false, text: `Registration opens ${shortOpens(c.delegationOpensAt)}` };
  if (chairLive && c.chairOpensAt) return { open: false, text: `Chair applications open ${shortOpens(c.chairOpensAt)}` };
  // No link and no opening date posted: nothing is known about applications yet.
  return { open: false, text: "Applications not posted", short: "Not posted yet" };
}

// A logo rather than a photo: all four corners are see-through or the same flat, light colour. Such a picture is shown
// whole and small on that colour (white if see-through) instead of cropped to fill the card. Returns the colour, or
// null for a photo. (An image the canvas may not read, from another site, is treated as a photo.)
function logoGround(img: HTMLImageElement): string | null {
  try {
    const n = 24, cv = document.createElement("canvas");
    cv.width = cv.height = n;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    if (!cx) return null;
    cx.drawImage(img, 0, 0, n, n);
    let r = 0, g = 0, b = 0, seen = 0, clear = 0;
    const first: number[] = [];
    for (const [x, y] of [[0, 0], [n - 2, 0], [0, n - 2], [n - 2, n - 2]]) {
      const d = cx.getImageData(x, y, 2, 2).data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 24) { clear++; continue; }
        if (Math.min(d[i], d[i + 1], d[i + 2]) < 212) return null; // a photo, or a dark ground
        if (!first.length) first.push(d[i], d[i + 1], d[i + 2]);
        else if (Math.abs(d[i] - first[0]) + Math.abs(d[i + 1] - first[1]) + Math.abs(d[i + 2] - first[2]) > 30) return null; // not one flat colour
        r += d[i]; g += d[i + 1]; b += d[i + 2]; seen++;
      }
    }
    if (!seen) return "#fff";
    if (clear) return "#fff"; // partly see-through: white shows through it
    return `rgb(${Math.round(r / seen)}, ${Math.round(g / seen)}, ${Math.round(b / seen)})`;
  } catch { return null; }
}

// A square-ish card: the photo with the date on it, the name and host, and a strip saying whether applications are open.
// The whole card opens the conference's page.
// `past`: the conference has run, so the strip only leads to its page.
export default function ConferenceCard({ c, today, past = false }: { c: ConferenceSummary; today: string; past?: boolean }) {
  const page = `/conferences/${c.slug}`;
  const { days, suffix, month } = dateBlock(c);
  const live = useStatus(c, today);
  const status: Status | null = past ? { open: false, text: "Finished" } : live;
  const [logo, setLogo] = useState<string | null>(null);
  const name = cardName(c);
  const src = c.thumb ?? c.cover; // the photo chosen for the lists comes first
  const pos = c.thumb ? c.thumbPos : c.coverPos;
  const zoom = c.thumb ? c.thumbZoom : c.coverZoom;

  // No photo: the navy, with the Collex mark in the middle.
  const media = (
    <span className={g.media} data-logo={logo ? "" : undefined} style={logo ? { background: logo } : undefined} aria-hidden="true">
      {src
        ? <Photo src={src} alt="" fill sizes="(max-width: 720px) 50vw, 320px" onLoad={(img) => setLogo(logoGround(img))}
            style={logo ? { objectFit: "contain" } : { ...photoStyle(pos, zoom), objectFit: "cover" }} />
        : <span className={g.blank}><Mark size={64} /></span>}
    </span>
  );

  return (
    <article className={g.card} data-open={status?.open || undefined}>
      <div className={g.top}>
        {c.thumb ? media : <ViewTransition name={`cover-${c.slug}`} share="morph" default="none">{media}</ViewTransition>}
        <span className={g.date} aria-hidden="true">
          <span className={`serif ${g.days}`}>{days}{suffix}</span>
          <span className={g.month}>{month}</span>
        </span>
      </div>
      <div className={g.body}>
        <h2 className={g.name}>
          <Link href={page} className={g.link} title={name !== c.name ? c.name : undefined} aria-label={c.name}>{name}</Link>
        </h2>
        <p className={g.host}>
          <span className="sr-only">{formatRange(c)}, hosted by </span>
          <span className={g.hostName} title={shown(c.host)}>{shorten(shown(c.host))}</span>
          {c.verified && (
            <span className={`tip ${g.verified}`} data-tip="Verified: listed by the conference's own secretariat, checked by Collex" data-tip-align="end">
              <span className={g.tick} role="img" aria-label="Verified: listed by the conference's own secretariat, checked by Collex">
                <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </span>
          )}
          {c.isTemplate && <span className="badge accent">Demo</span>}
        </p>
      </div>
      <p className={g.strip} data-open={status?.open || undefined}>
        <span className={g.dot} aria-hidden="true" />
        {status?.short ? (
          <span className={g.stripText} title={status.text}>
            <span className={g.long}>{status.text}</span>
            <span className={g.short} aria-hidden="true">{status.short}</span>
          </span>
        ) : <span className={g.stripText}>{status?.text ?? "\u00a0"}</span>}
      </p>
    </article>
  );
}
