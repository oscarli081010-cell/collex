"use client";

import { useState, type CSSProperties } from "react";
import Photo from "@/components/Photo";
import { logoGround } from "@/lib/logoGround";
import s from "@/app/inner.module.css";

// The conference page's cover. A logo rather than a photo (flat light corners) is shown whole and small, centred on
// its own colour, instead of blown up and cropped to fill the banner.
export default function CoverPhoto({ src, style }: { src: string; style?: CSSProperties }) {
  const [logo, setLogo] = useState<string | null>(null);
  return (
    <span className={s.coverMedia} data-logo={logo ? "" : undefined} style={logo ? { background: logo } : undefined}>
      <Photo src={src} alt="" className={s.coverImg} fill priority sizes="(max-width: 720px) 100vw, 1170px"
        onLoad={(img) => setLogo(logoGround(img))} style={logo ? { objectFit: "contain" } : style} />
    </span>
  );
}
