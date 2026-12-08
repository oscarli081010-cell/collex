"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatRange, isPast, monogram, todayInSydney, type Conference, photoStyle } from "@/lib/conferences";
import { ICONS } from "../IconButton";
import Notice from "../Notice";
import Photo from "../Photo";
import SearchBox from "../SearchBox";
import { RowsSkeleton } from "../Skeleton";
import { STATUS } from "./activity/words";
import { CLOSED, TABS, VIEW_ONLY } from "./tabs";
import type { Listing } from "./useMyListings";
import s from "@/app/auth.module.css";

// A listing's picture, large: its cover (or its square photo when it has no cover), or its initials when it has neither.
function ListingThumb({ c }: { c: Conference }) {
  const src = c.cover ?? c.thumb, at = c.cover ? c.coverPos : c.thumbPos, zoom = c.cover ? c.coverZoom : c.thumbZoom;
  return (
    <span className={s.listingThumb} aria-hidden="true">
      {src ? <Photo src={src} alt="" width={760} height={570} sizes="(max-width: 860px) 100vw, 380px" style={photoStyle(at, zoom)} /> : <span className="serif">{monogram(c)}</span>}
    </span>
  );
}

// One listing you run: its picture large on the left, where it stands and its dates in the middle, and down the right a
// button for each of its tabs and one to its public page.
// A button that can't be used yet is still there, greyed out, and says why on hover.
function ListingCard({ c, status, note, coOrganiser, canEdit, today }: { c: Conference; status: string; note: string; coOrganiser: boolean; canEdit: boolean; today: string }) {
  const live = status === "published";
  const open = live || status === "pending";
  const whyNot = !canEdit ? VIEW_ONLY : open ? "" : CLOSED;
  // A listing that was sent back or taken down can still be edited, and sent again.
  const reopen = canEdit && (status === "rejected" || status === "unpublished");
  return (
    <li className={`panel ${s.listing}`}>
      <ListingThumb c={c} />
      <div className={s.listingMain}>
        <span className={s.listingMeta}>
          <span className={s.status} data-status={status}>{STATUS[status] ?? status}</span>
          {coOrganiser && <span className={s.tag}>Co-organiser</span>}
          {coOrganiser && !canEdit && <span className={s.tag}>View only</span>}
          {live && isPast(c, today) && <span className={s.tag}>Finished</span>}
        </span>
        {live ? <Link href={`/conferences/${c.slug}`} className={s.listingName}>{c.name}</Link> : <span className={s.listingName}>{c.name}</span>}
        <dl className={s.listingFacts}>
          <div><dt>Dates</dt><dd>{c.startDate ? formatRange(c) : "Not set"}</dd></div>
          {c.host && <div><dt>Host</dt><dd>{c.host}</dd></div>}
        </dl>
        {status === "pending" && <p className={s.listingNote}>The Collex team is reviewing it. Once approved, it gets its own page and joins the calendar.</p>}
        {(status === "rejected" || status === "unpublished") && note && <p className={s.listingNote} data-tone="danger">{note}</p>}
      </div>
      <div className={s.listingButtons}>
        {TABS.map((t) => (t.editors && whyNot && !(t.id === "edit" && reopen)
          ? <span key={t.id} className="tip" data-tip={whyNot} data-tip-align="start"><button type="button" className="button secondary" disabled>{t.icon}{t.label}</button></span>
          : <Link key={t.id} href={t.href(c.id!)} className="button secondary">{t.icon}{t.label}</Link>
        ))}
        {live
          ? <Link href={`/conferences/${c.slug}`} className="button secondary">{ICONS.view}View listing</Link>
          : <span className="tip" data-tip="It gets its own page once it is live"><button type="button" className="button secondary" disabled>{ICONS.view}View listing</button></span>}
      </div>
    </li>
  );
}

// The Your conferences page: each listing you run, then a tile to add another.
export function ListingsPanel({ rows }: { rows: Listing[] | null }) {
  const today = todayInSydney();
  const [find, setFind] = useState("");
  const q = find.trim().toLowerCase();
  const shown = useMemo(
    () => (rows ?? []).filter((r) => !q || [r.c.name, r.c.host, r.c.venue, STATUS[r.status] ?? r.status].join(" ").toLowerCase().includes(q)),
    [rows, q],
  );
  if (rows === null) return <RowsSkeleton rows={2} height={148} />;
  return (
    <section className={`t-stagger ${s.listingsWide}`} aria-label="Your conferences">
      {rows.length > 1 && (
        <div className={s.listingSearch} role="search">
          <SearchBox label="Search your conferences" placeholder="Search your conferences" value={find} onChange={setFind} />
          <span className="t-swap muted" key={q} aria-live="polite">{q ? `${shown.length} of ${rows.length}` : ""}</span>
        </div>
      )}
      {rows.length > 0 && shown.length === 0 && <p className={s.listingNote}>No conferences match. Try a different word, or clear the search.</p>}
      {shown.length > 0 && (
        <ul className={s.listingList}>
          {shown.map((r) => <ListingCard key={r.c.id} c={r.c} status={r.status} note={r.note} coOrganiser={!r.mine} canEdit={r.canEdit} today={today} />)}
        </ul>
      )}
      {rows.length === 0 && <AddListing />}
    </section>
  );
}

// Only when nothing is listed yet: the site's notice panel, with the one way to start.
function AddListing() {
  return (
    <Notice title="Nothing" accent="listed yet">
      <Link href="/list" className="button lg">List a Conference</Link>
    </Notice>
  );
}
