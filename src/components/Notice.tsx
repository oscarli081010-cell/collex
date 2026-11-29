import s from "./Notice.module.css";

type Props = {
  /** The heading; `accent` follows it in the navy italic. */
  title: string; accent?: string;
  /** One line under the heading. */
  text?: React.ReactNode;
  /** The panel's buttons, stacked two to a row. */
  children?: React.ReactNode;
  /** Heading level: h2 under a page's own title (the default), h1 when the panel is the page. */
  as?: "h1" | "h2";
};

// The one panel the site uses to say something instead of content: a page needs an account (SignInGate), or there is
// nothing here yet. The home page's globe, a serif heading with its italic words, one line, and the actions.
export default function Notice({ title, accent, text, children, as: H = "h2" }: Props) {
  return (
    <section className={`t-reveal ${s.gate}`} aria-label={accent ? `${title} ${accent}` : title}>
      <Globe />
      <H className={s.title}>{title}{accent && <> <em>{accent}</em></>}</H>
      {text && <p className={s.text}>{text}</p>}
      {children && <div className={`btnStack ${s.actions}`}>{children}</div>}
    </section>
  );
}

// The home page's globe, drawn at emblem size with strokes that stay a readable weight.
export function Globe() {
  const line = { vectorEffect: "non-scaling-stroke" } as const;
  return (
    <svg className={s.globe} viewBox="-100 -100 200 200" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
      <circle r="96" style={line} />
      <path d="M-83.14 44.5A83.14 31.14 0 0 0 83.14 44.5M-96 0A96 35.96 0 0 0 96 0M-83.14 -44.5A83.14 31.14 0 0 0 83.14 -44.5" style={line} />
      <ellipse rx="48" ry="96" style={line} />
      <path d="M0-96V96" style={line} />
    </svg>
  );
}
