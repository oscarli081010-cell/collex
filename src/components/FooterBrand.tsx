"use client";

import Link from "next/link";
import { useRef } from "react";
import { Mark, Wordmark } from "@/lib/brand";
import styles from "./Footer.module.css";

// Collex at the top of the footer: the mark in its globe, the name and the line under it. While the pointer is over it,
// the globe turns and leans toward the pointer (and the mark drifts a little after it); it settles back when the pointer leaves.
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
      <span className={styles.mark}><Mark size={76} /></span>
      <Wordmark size={46} />
      <span className={styles.tagline}>Sydney Model UN, in one place</span>
    </Link>
  );
}
