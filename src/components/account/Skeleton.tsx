// Placeholders shaped like the content they stand in for, with the same heights, so nothing jumps when it arrives.
type R = "sm" | "md" | "lg" | "btn";
const B = ({ w = "100%", h = 14, r = "sm", style }: { w?: number | string; h?: number; r?: R; style?: React.CSSProperties }) => (
  <span className="skel" style={{ width: w, height: h, borderRadius: `var(--r-${r})`, ...style }} />
);

/** A line of text: the bar is the height of the letters, centred in the line it stands for. */
const Line = ({ w, size = 14, lh = 1.35 }: { w: number | string; size?: number; lh?: number }) => (
  <span style={{ display: "flex", alignItems: "center", height: Math.round(size * lh) }}><B w={w} h={Math.round(size * 0.8)} /></span>
);

/** A centred form: title, a line of text, then fields. Used while the account or a form loads. */
export function FormSkeleton({ fields = 4, width = 440, grid = false }: { fields?: number; width?: number; grid?: boolean }) {
  return (
    <div className="skelWrap" style={{ width: "100%", maxWidth: width }} aria-busy="true" aria-label="Loading">
      <Line w="62%" size={48} lh={1.1} />
      <div style={{ marginTop: 8 }}><Line w="80%" size={16} lh={1.6} /></div>
      <div style={{ display: "grid", gridTemplateColumns: grid ? "1fr 1fr" : "1fr", gap: 20, marginTop: 32 }}>
        {Array.from({ length: fields }, (_, i) => (
          <span key={i} style={{ display: "flex", flexDirection: "column", gap: 6 }}><Line w={96} size={13} /><B h={44} r="md" /></span>
        ))}
      </div>
      <B h={44} r="btn" style={{ marginTop: 24 }} />
    </div>
  );
}

/** An inner page while it loads: the page header, then a panel of rows, in their real sizes. */
export function PageSkeleton() {
  return (
    <div className="skelWrap" aria-busy="true" aria-label="Loading">
      <div className="pagehead">
        <Line w="min(420px, 70%)" size={48} lh={1.1} />
        <div style={{ marginTop: 8 }}><Line w="min(480px, 85%)" size={16} lh={1.6} /></div>
      </div>
      <div className="panel rows">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="row" style={{ opacity: 1 - i * 0.14 }}>
            <span className="rowMain"><Line w={`${48 - i * 4}%`} size={15} /><Line w={`${68 - i * 6}%`} size={13} /></span>
            <B w={48} h={10} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A listing's workspace while it loads: tiles and two panels, as wide as the sections they stand in for. */
export function ActivitySkeleton() {
  return (
    <div className="skelWrap" style={{ width: "100%", display: "flex", flexDirection: "column", gap: 16 }} aria-busy="true" aria-label="Loading">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
        {Array.from({ length: 6 }, (_, i) => <B key={i} h={104} r="lg" style={{ opacity: 1 - (i % 3) * 0.12 }} />)}
      </div>
      <B h={232} r="lg" />
      <B h={300} r="lg" />
    </div>
  );
}

/** Rows in a list or table: ruled rows of the real height, each with a title and a line under it. */
export function RowsSkeleton({ rows = 3, height = 56 }: { rows?: number; height?: number }) {
  return (
    <div className="skelWrap rows" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="row" style={{ minHeight: height, opacity: 1 - i * 0.16 }}>
          <span className="rowMain"><Line w={`${44 - i * 4}%`} size={15} /><Line w={`${64 - i * 6}%`} size={13} /></span>
        </div>
      ))}
    </div>
  );
}
