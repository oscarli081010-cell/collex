import Image from "next/image";
import s from "./home.module.css";

// Frames drawn in CSS around real Collex screenshots. Each screen comes in a light and a dark copy; the page shows
// the one that matches the theme (the other is display: none, so a lazy image never loads it).

const LAPTOP = { w: 1600, h: 1000 };
const PHONE = { w: 780, h: 1688 };

export function Shot({ name, alt, kind, sizes, priority }: { name: string; alt: string; kind: "laptop" | "phone"; sizes: string; priority?: boolean }) {
  const { w, h } = kind === "laptop" ? LAPTOP : PHONE;
  return (
    <>
      <Image className={`${s.shot} ${s.onLight}`} src={`/img/home2/${name}-light.webp`} alt={alt} width={w} height={h} sizes={sizes} fetchPriority={priority ? "high" : undefined} />
      <Image className={`${s.shot} ${s.onDark}`} src={`/img/home2/${name}-dark.webp`} alt={alt} width={w} height={h} sizes={sizes} fetchPriority={priority ? "high" : undefined} />
    </>
  );
}

/** The room's display: a plain wide screen, as on a projector or a television. */
export function Screen({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`${s.device} ${className ?? ""}`}>
      <div className={s.screen}><div className={s.screenInner}>{children}</div></div>
    </div>
  );
}

/** A plain browser window: a bar with the address, and the page under it. */
export function Browser({ children, className, address }: { children: React.ReactNode; className?: string; address: string }) {
  return (
    <div className={`${s.device} ${className ?? ""}`}>
      <div className={s.browser}>
        <div className={s.browserBar} aria-hidden="true"><i /><i /><i /><span>{address}</span></div>
        <div className={s.browserView}>{children}</div>
      </div>
    </div>
  );
}
