"use client";

import { useRef } from "react";
import s from "./home.module.css";

const LINE = "Sydney Model UN,";
const ACCENT = "in one place.";
const RUN_MS = 1700; // the sheen crossing both parts, and a little slack

// The headline. Touching or hovering it sends one soft sheen across the words, the same light the search field and the
// projector catch. Once started it plays to the end, even if the pointer leaves at once; touching it again while it
// plays does nothing.
export default function HeroTitle() {
  const h1 = useRef<HTMLHeadingElement>(null);
  const playing = useRef(false);

  function sheen() {
    if (playing.current || !h1.current) return;
    playing.current = true;
    h1.current.dataset.sheen = "";
    setTimeout(() => {
      playing.current = false;
      if (h1.current) delete h1.current.dataset.sheen;
    }, RUN_MS);
  }

  return (
    <h1 ref={h1} className={`serif ${s.title}`} onPointerEnter={sheen} onPointerDown={sheen}>
      <span className={s.lit}>{LINE}</span> <em className={s.lit}>{ACCENT}</em>
    </h1>
  );
}
