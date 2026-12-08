"use client";

import { useEffect, useId, useRef, useState } from "react";
import { photoStyle } from "@/lib/conferences";
import s from "./CoverFrame.module.css";

// A photo is shown cropped to one shape (a conference page's wide cover, a list's square, a committee display's
// 16:9). Where it is cropped is saved as two percentages like CSS object-position, so the framing chosen here is
// the framing wherever that shape shows.
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** The whole photo with the part that shows kept lit and the rest dimmed. Drag the frame, click where it should be,
 *  or use the arrow keys. A live preview of the cropped shape sits underneath, then a zoom slider (when `onZoom` is
 *  given) and a button to reset it. Zoom is a percentage (50 to 400) centred on the framing point, as photoStyle shows it. */
export default function CoverFrame({ src, x, y, onChange, zoom = 100, onZoom, ratio = 3, label = "On its page" }: {
  src: string; x: number; y: number; onChange: (x: number, y: number) => void;
  zoom?: number; onZoom?: (zoom: number) => void;
  /** Width over height of the shape the photo is cropped to. */ ratio?: number; label?: string;
}) {
  const PAGE = ratio;
  const zid = useId();
  const box = useRef<HTMLDivElement>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number; k: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const img = useRef<HTMLImageElement>(null);
  // A photo already in the browser's cache can finish loading before React is listening, so check on every new src too.
  useEffect(() => {
    const el = img.current;
    setNat(el?.complete && el.naturalWidth ? { w: el.naturalWidth, h: el.naturalHeight } : null);
  }, [src]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [nat]);

  // The lit frame inside the shown photo, in pixels: the crop's shape at the largest size that fits. Zoomed in, the
  // frame gets smaller and has room on both sides. Zoomed out, the frame stays and the photo shrinks inside the stage
  // instead, about the same point the crop shrinks it about, so the frame always shows exactly what the crop will.
  // The zoom is centred on the framing point, so a frame at x% across sits x% of the way along the room it has.
  const W = size?.w ?? 0, H = size?.h ?? 0;
  const wide = W / Math.max(H, 1) > PAGE;
  const k = zoom / 100;
  const fw = (wide ? H * PAGE : W) / Math.max(1, k), fh = (wide ? H : W / PAGE) / Math.max(1, k);
  const roomX = W - fw, roomY = H - fh;
  const left = (roomX * x) / 100, top = (roomY * y) / 100;
  const out = k < 1;
  // Zoomed out, either way moves the photo within the frame, even where the frame itself has no room.
  const canX = roomX > 1 || out, canY = roomY > 1 || out;
  const moves = canX || canY;
  // How far a drag of one pixel moves the framing, per side: the frame's room, or zoomed out with none, the photo's shift.
  const travelX = roomX > 1 ? roomX : (1 - k) * fw, travelY = roomY > 1 ? roomY : (1 - k) * fh;
  const shrink = out && size ? { transform: `scale(${k})`, transformOrigin: `${left + (fw * x) / 100}px ${top + (fh * y) / 100}px` } : undefined;
  const setZoom = (z: number) => onZoom?.(Math.max(50, Math.min(400, Math.round(z))));

  const move = (nx: number, ny: number) => onChange(canX ? clamp(nx) : x, canY ? clamp(ny) : y);
  const onDown = (e: React.PointerEvent) => {
    if (!nat || !moves || e.button !== 0) return;
    e.preventDefault();
    const r = box.current!.getBoundingClientRect();
    // On-screen pixels to the stage's own (they differ where the page is zoomed, as Committees is).
    const k = r.width / Math.max(1, box.current!.offsetWidth);
    const px = (e.clientX - r.left) / k, py = (e.clientY - r.top) / k;
    const inFrame = px >= left && px <= left + fw && py >= top && py <= top + fh;
    // A press outside the frame first centres it there, then the drag carries on from that point.
    let sx = x, sy = y;
    if (!inFrame) {
      sx = roomX > 1 ? clamp(((px - fw / 2) / roomX) * 100) : x;
      sy = roomY > 1 ? clamp(((py - fh / 2) / roomY) * 100) : y;
      move(sx, sy);
    }
    drag.current = { px: e.clientX, py: e.clientY, x: sx, y: sy, k };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    move(travelX > 1 ? d.x + ((e.clientX - d.px) / d.k / travelX) * 100 : x, travelY > 1 ? d.y + ((e.clientY - d.py) / d.k / travelY) * 100 : y);
  };
  const onUp = () => { drag.current = null; setDragging(false); };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    const k = e.key;
    if (canX && (k === "ArrowLeft" || k === "ArrowRight")) { e.preventDefault(); move(x + (k === "ArrowLeft" ? -step : step), y); }
    else if (canY && (k === "ArrowUp" || k === "ArrowDown")) { e.preventDefault(); move(x, y + (k === "ArrowUp" ? -step : step)); }
    else if (onZoom && (k === "+" || k === "=" || k === "-")) { e.preventDefault(); setZoom(zoom + (k === "-" ? -10 : 10)); }
    else if (k === "Home") { e.preventDefault(); move(0, 0); }
    else if (k === "End") { e.preventDefault(); move(100, 100); }
  };
  const pos = `${x}% ${y}%`;
  const at = canX && !canY ? x : y;
  const where = wide ? (at < 34 ? "left" : at > 66 ? "right" : "middle") : (at < 34 ? "top" : at > 66 ? "bottom" : "middle");

  return (
    <div className={s.wrap}>
      <div
        ref={box}
        className={s.stage}
        data-moves={(nat && moves) || undefined}
        data-loading={!nat || undefined}
        data-dragging={dragging || undefined}
        style={nat ? { aspectRatio: `${nat.w} / ${nat.h}`, width: `min(100%, ${Math.round((340 * nat.w) / nat.h)}px)` } : undefined}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the picked file */}
        <img ref={img} src={src} alt="" draggable={false} style={shrink} onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
        {size && nat && (
          <div
            className={s.frame}
            style={{ left, top, width: fw, height: fh }}
            role="slider"
            tabIndex={moves ? 0 : -1}
            aria-label={`Photo position, ${label.toLowerCase()}`}
            aria-orientation={canX && !canY ? "horizontal" : "vertical"}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={at}
            aria-valuetext={moves ? `${where} of the photo` : "The whole photo shows"}
            onKeyDown={onKey}
          >
            {moves && (
              <span className={s.grip} aria-hidden="true">
                {canX && canY
                  ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 1.5v13M1.5 8h13M5.5 4L8 1.5 10.5 4M5.5 12L8 14.5 10.5 12M4 5.5L1.5 8 4 10.5M12 5.5L14.5 8 12 10.5" /></svg>
                  : canX
                  ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" /></svg>
                  : <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 5.5L8 2l3.5 3.5M4.5 10.5L8 14l3.5-3.5" /></svg>}
                Drag
              </span>
            )}
          </div>
        )}
      </div>
      <figure className={s.preview}>
        {/* eslint-disable-next-line @next/next/no-img-element -- preview */}
        <span className={s.shot} style={{ aspectRatio: String(ratio), width: ratio > 1.2 ? "min(100%, 320px)" : 96 }}><img src={src} alt="" style={photoStyle(pos, zoom)} /></span>
        <figcaption>{label}</figcaption>
      </figure>
      {onZoom && (
        <div className={s.zoom}>
          <div className={s.zoomHead}>
            <label htmlFor={`${zid}-zoom`}>Zoom</label>
            <output htmlFor={`${zid}-zoom`}>{zoom}%</output>
          </div>
          <input id={`${zid}-zoom`} type="range" min={50} max={400} step={5} value={zoom} className={s.range}
            style={{ "--fill": `${((zoom - 50) / 350) * 100}%` } as React.CSSProperties} onChange={(e) => setZoom(Number(e.target.value))} />
        </div>
      )}
      <button type="button" className="button secondary block" disabled={x === 50 && y === 50 && zoom === 100}
        onClick={() => { onChange(50, 50); if (onZoom) setZoom(100); }}>{onZoom ? "Reset" : "Centre"}</button>
    </div>
  );
}
