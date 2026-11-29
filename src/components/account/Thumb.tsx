import { ViewTransition } from "react";
import { monogram, type ConferenceSummary } from "@/lib/conferences";
import Photo from "../Photo";
import s from "./Thumb.module.css";

// The account page's copy of the redesign's listing thumbnail: the cover photo, or the listing's initials.
export default function Thumb({ c, size }: { c: ConferenceSummary; size?: "sm" }) {
  const src = c.thumb ?? c.cover;
  const pos = c.thumb ? c.thumbPos : c.coverPos;
  const box = (
    <span className={`${s.thumb} ${size === "sm" ? s.thumbSm : ""}`} aria-hidden="true">
      {src ? <Photo src={src} alt="" width={96} height={96} sizes="48px" style={pos ? { objectPosition: pos } : undefined} /> : <span>{monogram(c)}</span>}
    </span>
  );
  return c.thumb ? box : <ViewTransition name={`cover-${c.slug}`} share="morph" default="none">{box}</ViewTransition>;
}
