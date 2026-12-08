"use client";

import Link from "next/link";
import { useRef } from "react";
import { Wordmark } from "@/lib/brand";
import styles from "./Footer.module.css";

// The globe's lines: meridians turned about its axis, and parallels at these latitudes.
const MERIDIANS = [0, 30, 60, 90, 120, 150];
const PARALLELS = [-60, -30, 0, 30, 60];

// Collex at the top of the footer: a wireframe globe turning slowly in 3D, the name and the line under it. While the
// pointer is over it, the globe leans toward the pointer; it settles back when the pointer leaves.
export default function FooterBrand() {
  const ref = useRef<HTMLAnchorElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    const globe = el?.firstElementChild as HTMLElement | null;
    if (!el || !globe || e.pointerType === "touch") return;
    const r = globe.getBoundingClientRect();
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    el.style.setProperty("--gx", clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 1.2)).toFixed(3));
    el.style.setProperty("--gy", clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 1.2)).toFixed(3));
  };
  const leave = () => { ref.current?.style.setProperty("--gx", "0"); ref.current?.style.setProperty("--gy", "0"); };
  return (
    <Link ref={ref} href="/" className={styles.brand} aria-label="Collex home" onPointerMove={move} onPointerLeave={leave}>
      <span className={styles.globe} aria-hidden="true">
        <span className={styles.globeLean}>
          <span className={styles.globeSpin}>
            {MERIDIANS.map((d) => <i key={`m${d}`} style={{ transform: `rotateY(${d}deg)` }} />)}
            {PARALLELS.map((d) => {
              const rad = (d * Math.PI) / 180;
              return <i key={`p${d}`} data-eq={d === 0 || undefined} style={{ width: `${Math.cos(rad) * 100}%`, height: `${Math.cos(rad) * 100}%`, transform: `translateY(${-Math.sin(rad) * 50}cqw) rotateX(90deg)` }} />;
            })}
          </span>
        </span>
      </span>
      <Wordmark size={46} />
      <span className={styles.tagline}>Sydney Model UN, in one place</span>
    </Link>
  );
}
