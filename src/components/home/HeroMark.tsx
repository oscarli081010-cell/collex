import { BLADE_BOTTOM, BLADE_TOP, MARK_H, MARK_W } from "@/lib/brand";
import s from "./home.module.css";

/** The Collex C as its two blades, so each can move on its own: they sweep together on the first screen, and part again
 *  around the browser window below it. */
export default function HeroMark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${MARK_W} ${MARK_H}`} aria-hidden="true" focusable="false">
      <path className={s.bladeTop} d={BLADE_TOP} fill="currentColor" />
      <path className={s.bladeBottom} d={BLADE_BOTTOM} fill="currentColor" />
    </svg>
  );
}
