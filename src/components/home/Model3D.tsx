"use client";

import { useEffect, useRef } from "react";
import type * as T from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import s from "./home.module.css";

/* Real 3D models drawn over the CSS laptop and phone in Devices.tsx. The CSS device stays in the page: it sets the size
   and place, its scroll animations keep running, and this reads them each frame (the lid's angle, the body's turn, the
   phone's rise) and poses the model to match. Once the first 3D frame is drawn the CSS device is hidden; if WebGL or the
   model fails, it simply stays. three.js loads only when a device comes near the screen.

   Models: "MacBook Neo" and "iPhone 18 Pro Max" by Ranguel (sketchfab.com/Ranguel), CC BY 4.0, modified: recoloured,
   textures and the back's mark removed, compressed. Credited on the home page. */

const MODELS = { laptop: "/models/macbook-neo-1.glb", phone: "/models/iphone-18-pro-max-1.glb" };
const LAPTOP_LID_W = 0.2975; // metres, the model's lid width
const PHONE_W = 0.0792;
const BLEED = 0.3; // the canvas reaches this share of the device's width past each edge, so nothing clips as it turns
const LAPTOP_SHOT = { w: 1600, h: 1000 };
const PHONE_SCREEN = { w: 780, h: 1712 }; // the phone's screen is 0.072 × 0.158 m
const STATUS_H = 105; // the status bar, as in the CSS phone: 12.6cqw of a 93.4cqw-wide screen
const FADE_MS = 900; // a new screenshot rising into place on the laptop (the phone keeps a plain cross-fade)
// The eye: square in front of the device's middle, this many device widths away. Far enough that the near edge is only a
// little bigger than the far one, as in a photo taken from across a room, so the model keeps to the CSS device's size.
const EYE = { x: 0.5, y: 0.5, d: 4 };
const FIT = 0.94; // the model a touch smaller than the CSS device, so its nearer corners stay within the device's place

type Kind = "laptop" | "phone";
type Three = typeof T;
type Mods = { THREE: Three; GLTFLoader: typeof import("three/examples/jsm/loaders/GLTFLoader.js").GLTFLoader; RoomEnvironment: typeof import("three/examples/jsm/environments/RoomEnvironment.js").RoomEnvironment };

let mods: Promise<Mods> | null = null;
function loadMods() {
  mods ??= Promise.all([
    import("three"),
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/environments/RoomEnvironment.js"),
  ]).then(([THREE, g, r]) => ({ THREE, GLTFLoader: g.GLTFLoader, RoomEnvironment: r.RoomEnvironment }));
  return mods;
}
const gltfs = new Map<Kind, Promise<GLTF>>();
function loadModel(m: Mods, kind: Kind) {
  let p = gltfs.get(kind);
  if (!p) {
    p = new m.GLTFLoader().loadAsync(MODELS[kind]);
    p.catch(() => gltfs.delete(kind)); // let a later visit try again
    gltfs.set(kind, p);
  }
  return p;
}
const images = new Map<string, Promise<HTMLImageElement>>();
function loadImage(src: string) {
  let p = images.get(src);
  if (!p) {
    const img = new Image();
    img.src = src;
    p = img.decode().then(() => img);
    p.catch(() => images.delete(src));
    images.set(src, p);
  }
  return p;
}

function isDark() {
  const bg = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g)?.map(Number) ?? [255, 255, 255];
  return 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] < 128;
}

// Colours by material name, light and dark, to match the CSS devices (silver by day, space grey at night).
type Paint = { color: number; metal?: number; rough?: number };
const LAPTOP_PAINT: Record<string, [Paint, Paint]> = {
  Anodized_aluminum: [{ color: 0xd2d3d7, metal: 1, rough: 0.3 }, { color: 0x5b5d63, metal: 1, rough: 0.32 }],
  Touchpad_glass: [{ color: 0xc9cace, metal: 1, rough: 0.2 }, { color: 0x4e5056, metal: 1, rough: 0.22 }],
  Touchpad_tint: [{ color: 0xc9cace, metal: 1, rough: 0.2 }, { color: 0x4e5056, metal: 1, rough: 0.22 }],
  Keycap: [{ color: 0x1d1e21, metal: 0, rough: 0.42 }, { color: 0x141518, metal: 0, rough: 0.42 }],
  Display_frame: [{ color: 0x050506, metal: 0, rough: 0.07 }, { color: 0x050506, metal: 0, rough: 0.07 }],
  Speaker_mesh: [{ color: 0x2a2b2f, metal: 0.2, rough: 0.7 }, { color: 0x1e1f22, metal: 0.2, rough: 0.7 }],
  Rubber_feet: [{ color: 0x232427, metal: 0, rough: 0.9 }, { color: 0x1a1b1d, metal: 0, rough: 0.9 }],
  Metal_screw: [{ color: 0x8a8b90, metal: 0.9, rough: 0.4 }, { color: 0x4a4b50, metal: 0.9, rough: 0.4 }],
  Gold_pads: [{ color: 0x3a3b3f }, { color: 0x2a2b2e }],
  USBC_port: [{ color: 0x3a3b3f }, { color: 0x2a2b2e }],
  Steel: [{ color: 0x6a6b70 }, { color: 0x3a3b3f }],
};
const PHONE_PAINT: Record<string, [Paint, Paint]> = {
  Anodized_aluminum: [{ color: 0xcfd0d4, metal: 1, rough: 0.28 }, { color: 0x45464c, metal: 1, rough: 0.3 }],
  Plastic_antena: [{ color: 0xb4b5b9, metal: 0.2, rough: 0.5 }, { color: 0x35363b, metal: 0.2, rough: 0.5 }],
  Frosted_glass: [{ color: 0xe2e3e6, metal: 0, rough: 0.55 }, { color: 0x2c2d31, metal: 0, rough: 0.55 }],
  Metal_tint: [{ color: 0xe2e3e6, metal: 0, rough: 0.55 }, { color: 0x2c2d31, metal: 0, rough: 0.55 }],
  Metal_Screw: [{ color: 0xcfd0d4, metal: 1, rough: 0.3 }, { color: 0x45464c, metal: 1, rough: 0.3 }],
};


/* The laptop's shading: each point is lit as seen from an eye offset by uEye (in view space, set on resize). The camera
   is a perspective one now, so uEye is zero and this is the plain view direction; it stays as the one hook the keyboard
   well below shades through. */
const ORTHO_VIEW = "vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );";
function seenFromEye(THREE: Three, mat: T.Material, eye: { value: T.Vector3 }, well?: T.Box3) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEye = eye;
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace(ORTHO_VIEW, "vec3 geometryViewDir = normalize( uEye + vViewPosition );");
    sh.fragmentShader = "uniform vec3 uEye;\n" + sh.fragmentShader.replace("#include <lights_fragment_begin>", lights);
    if (!well) return;
    // The keyboard well: the deck between the keys is in the keys' shadow, not lit like the open deck.
    sh.uniforms.uWellMin = { value: well.min };
    sh.uniforms.uWellMax = { value: well.max };
    sh.vertexShader = "varying vec3 vLocal;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocal = position;");
    sh.fragmentShader = "uniform vec3 uWellMin;\nuniform vec3 uWellMax;\nvarying vec3 vLocal;\n" + sh.fragmentShader.replace(
      "#include <opaque_fragment>",
      "{ vec3 q = max( uWellMin - vLocal, vLocal - uWellMax ); outgoingLight *= ( max( q.x, max( q.y, q.z ) ) < 0.0 ) ? 0.3 : 1.0; }\n#include <opaque_fragment>",
    );
  };
  mat.customProgramCacheKey = () => (well ? "collex-eye-well" : "collex-eye");
}

/* Key legends, drawn once on a canvas laid over the keycaps from above. The keys are found in the model itself: each
   keycap is a few separate pieces of one mesh, so its pieces are gathered and the caps sorted into rows, back to front. */
type Rect = { x0: number; x1: number; z0: number; z1: number };
const ROWS: string[][] = [
  ["esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "touchid"],
  ["~`", "!1", "@2", "#3", "$4", "%5", "^6", "&7", "*8", "(9", ")0", "_–", "+=", "delete"],
  ["tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "{[", "}]", "|\\"],
  ["caps lock", "A", "S", "D", "F", "G", "H", "J", "K", "L", ":;", "\"'", "return"],
  ["shift", "Z", "X", "C", "V", "B", "N", "M", "<,", ">.", "?/", "shift "],
  ["fn", "control", "option", "command", "", "command ", "option ", "left", "updown", "right"],
];
const legendCache = new WeakMap<T.BufferGeometry, HTMLCanvasElement>();

function keycapLegends(THREE: Three, g: T.BufferGeometry): HTMLCanvasElement | null {
  const cached = legendCache.get(g);
  if (cached) return cached;
  const pos = g.attributes.position;
  const index = g.index;
  if (!index) return null;
  // Gather the mesh's separate pieces.
  const parent = new Int32Array(pos.count).map((_, i) => i);
  const root = (i: number) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i));
    parent[root(index.getX(i + 1))] = a;
    parent[root(index.getX(i + 2))] = a;
  }
  const pieces = new Map<number, Rect>();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = root(i);
    const p = pieces.get(r);
    if (p) { p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.z0 = Math.min(p.z0, z); p.z1 = Math.max(p.z1, z); }
    else pieces.set(r, { x0: x, x1: x, z0: z, z1: z });
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  // A key is the pieces sharing a centre; its outline is the largest of them.
  const keys = new Map<string, Rect>();
  for (const p of pieces.values()) {
    const id = `${Math.round((p.x0 + p.x1) * 100)}|${Math.round((p.z0 + p.z1) * 100)}`;
    const k = keys.get(id);
    if (k) { k.x0 = Math.min(k.x0, p.x0); k.x1 = Math.max(k.x1, p.x1); k.z0 = Math.min(k.z0, p.z0); k.z1 = Math.max(k.z1, p.z1); }
    else keys.set(id, { ...p });
  }
  const sorted = [...keys.values()].sort((a, b) => a.z0 + a.z1 - b.z0 - b.z1);
  const rows: Rect[][] = [];
  const pitch = (z1 - z0) / 6;
  for (const k of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs((k.z0 + k.z1) / 2 - (row[0].z0 + row[0].z1) / 2) < pitch * 0.45) row.push(k);
    else rows.push([k]);
  }

  // UVs: straight down onto the keyboard, the back-left corner at the canvas's top left.
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - x0) / (x1 - x0);
    uv[i * 2 + 1] = (pos.getZ(i) - z0) / (z1 - z0);
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

  const W = innerWidth < 768 ? 1280 : 2048; // a key is about 1/17 of it; enough for the size it is drawn at
  const H = Math.round((W * (z1 - z0)) / (x1 - x0));
  const sx = W / (x1 - x0), sz = H / (z1 - z0);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineCap = ctx.lineJoin = "round";
  const font = `-apple-system, BlinkMacSystemFont, "Helvetica Neue", ${getComputedStyle(document.body).fontFamily}`;
  const unit = sx * ((x1 - x0) / 16.7); // about one key's width, in canvas pixels
  const tri = (cx: number, cy: number, r: number, dir: "up" | "down" | "left" | "right") => {
    ctx.beginPath();
    if (dir === "up") { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r * 0.7); ctx.lineTo(cx - r, cy + r * 0.7); }
    if (dir === "down") { ctx.moveTo(cx, cy + r); ctx.lineTo(cx + r, cy - r * 0.7); ctx.lineTo(cx - r, cy - r * 0.7); }
    if (dir === "left") { ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r * 0.7, cy - r); ctx.lineTo(cx + r * 0.7, cy + r); }
    if (dir === "right") { ctx.moveTo(cx + r, cy); ctx.lineTo(cx - r * 0.7, cy - r); ctx.lineTo(cx - r * 0.7, cy + r); }
    ctx.closePath();
    ctx.fill();
  };
  // The picture over each function key, as on a Mac: brightness, Mission Control, Spotlight, dictation, Focus, media
  // and volume. Drawn in strokes about the size of a letter, centred at (x, y).
  const fnIcon = (n: number, x: number, y: number, s: number) => {
    ctx.lineWidth = s * 0.11;
    const sun = (r: number, ray: number) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r + s * 0.12), y + Math.sin(a) * (r + s * 0.12));
        ctx.lineTo(x + Math.cos(a) * (r + s * 0.12 + ray), y + Math.sin(a) * (r + s * 0.12 + ray)); ctx.stroke();
      }
    };
    const speaker = () => {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.5, y - s * 0.16); ctx.lineTo(x - s * 0.3, y - s * 0.16); ctx.lineTo(x - s * 0.05, y - s * 0.4);
      ctx.lineTo(x - s * 0.05, y + s * 0.4); ctx.lineTo(x - s * 0.3, y + s * 0.16); ctx.lineTo(x - s * 0.5, y + s * 0.16);
      ctx.closePath(); ctx.fill();
    };
    const waves = (k: number) => {
      for (let i = 1; i <= k; i++) { ctx.beginPath(); ctx.arc(x - s * 0.02, y, s * (0.12 + 0.16 * i), -Math.PI / 4, Math.PI / 4); ctx.stroke(); }
    };
    const play = (ox: number, r: number) => { ctx.beginPath(); ctx.moveTo(ox + r, y); ctx.lineTo(ox - r * 0.7, y - r); ctx.lineTo(ox - r * 0.7, y + r); ctx.closePath(); ctx.fill(); };
    const back = (ox: number, r: number) => { ctx.beginPath(); ctx.moveTo(ox - r, y); ctx.lineTo(ox + r * 0.7, y - r); ctx.lineTo(ox + r * 0.7, y + r); ctx.closePath(); ctx.fill(); };
    if (n === 1) sun(s * 0.16, s * 0.08);
    else if (n === 2) sun(s * 0.2, s * 0.16);
    else if (n === 3) { // Mission Control: three windows
      const r = (rx: number, ry: number, rw: number, rh: number) => { ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, s * 0.05); ctx.stroke(); };
      r(x - s * 0.5, y - s * 0.34, s * 0.42, s * 0.3); r(x + s * 0.08, y - s * 0.34, s * 0.42, s * 0.3); r(x - s * 0.24, y + s * 0.06, s * 0.48, s * 0.3);
    } else if (n === 4) { // Spotlight
      ctx.beginPath(); ctx.arc(x - s * 0.08, y - s * 0.08, s * 0.26, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + s * 0.11, y + s * 0.11); ctx.lineTo(x + s * 0.38, y + s * 0.38); ctx.stroke();
    } else if (n === 5) { // dictation
      ctx.beginPath(); ctx.roundRect(x - s * 0.12, y - s * 0.42, s * 0.24, s * 0.5, s * 0.12); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y - s * 0.06, s * 0.26, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + s * 0.2); ctx.lineTo(x, y + s * 0.38); ctx.stroke();
    } else if (n === 6) { // Focus: a crescent moon
      ctx.beginPath(); ctx.arc(x, y, s * 0.34, Math.PI * 0.35, Math.PI * 1.65);
      ctx.arc(x + s * 0.16, y - s * 0.06, s * 0.27, Math.PI * 1.45, Math.PI * 0.55, true); ctx.closePath(); ctx.fill();
    } else if (n === 7) { back(x - s * 0.18, s * 0.22); back(x + s * 0.18, s * 0.22); }
    else if (n === 8) { play(x - s * 0.18, s * 0.22); ctx.fillRect(x + s * 0.1, y - s * 0.22, s * 0.1, s * 0.44); ctx.fillRect(x + s * 0.28, y - s * 0.22, s * 0.1, s * 0.44); }
    else if (n === 9) { play(x - s * 0.18, s * 0.22); play(x + s * 0.18, s * 0.22); }
    else if (n === 10) speaker();
    else if (n === 11) { speaker(); waves(1); }
    else if (n === 12) { speaker(); waves(3); }
  };
  // The symbol a Mac prints above a modifier's name.
  const SYMBOL: Record<string, string> = { command: "\u2318", option: "\u2325", control: "\u2303", shift: "\u21e7", "caps lock": "\u21ea", tab: "\u21e5", delete: "\u232b", return: "\u21a9", esc: "" };
  const symbolFont = `"SF Pro Text", "Apple Symbols", "Segoe UI Symbol", ${font}`;
  rows.forEach((row, ri) => {
    const labels = ROWS[ri];
    if (!labels || labels.length !== row.length) return; // a model with another layout keeps blank keys
    row.sort((a, b) => a.x0 - b.x0);
    row.forEach((k, ki) => {
      const label = labels[ki];
      const L = (k.x0 - x0) * sx, R = (k.x1 - x0) * sx, T0 = (k.z0 - z0) * sz, B = (k.z1 - z0) * sz;
      const w = R - L, h = B - T0, cx = (L + R) / 2, cy = (T0 + B) / 2, pad = unit * 0.13;
      ctx.textBaseline = "alphabetic";
      if (label === "left" || label === "right") return tri(cx, cy, h * 0.16, label);
      if (label === "updown") { tri(cx, T0 + h * 0.27, h * 0.08, "up"); tri(cx, B - h * 0.27, h * 0.08, "down"); return; }
      if (label === "touchid") {
        ctx.lineWidth = unit * 0.025;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.36, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      if (label.length === 1) { // a letter, in the middle
        ctx.font = `400 ${unit * 0.3}px ${font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, cx, cy + unit * 0.01);
        return;
      }
      if (label.length === 2 && ri > 0 && label !== "fn") { // a shifted symbol over its plain one
        ctx.font = `400 ${unit * 0.22}px ${font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label[0], cx, cy - h * 0.2);
        ctx.fillText(label[1], cx, cy + h * 0.2);
        return;
      }
      if (ri === 0 && label !== "esc") { // F1 to F12, small and centred low, with the key's picture above
        fnIcon(Number(label.slice(1)), cx, T0 + h * 0.36, Math.min(w, h) * 0.42);
        ctx.font = `400 ${unit * 0.15}px ${font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(label, cx, B - pad * 1.1);
        return;
      }
      if (label === "") return; // the space bar
      // Modifiers: a small word in a lower corner, left on the left of the board and right on the right.
      const right = label.endsWith(" ") || label === "delete" || label === "return";
      ctx.font = `400 ${unit * 0.17}px ${font}`;
      ctx.textAlign = right ? "right" : "left";
      const word = label.trim();
      ctx.fillText(word, right ? R - pad : L + pad, B - pad * 1.3);
      const sym = SYMBOL[word];
      if (sym) { // its symbol in the upper corner: the opposite one for command, option and control, the same one otherwise
        const mirror = word === "command" || word === "option" || word === "control";
        const symRight = mirror ? !right : right;
        ctx.font = `400 ${unit * 0.27}px ${symbolFont}`;
        ctx.textAlign = symRight ? "right" : "left";
        ctx.textBaseline = "top";
        ctx.fillText(sym, symRight ? R - pad : L + pad, T0 + pad * 0.9);
        ctx.textBaseline = "alphabetic";
      }
      if (word === "fn") { // the globe, upper right
        const r = unit * 0.09, gx = R - pad - r, gy = T0 + pad + r;
        ctx.lineWidth = unit * 0.018;
        ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(gx, gy, r * 0.45, r, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(gx - r, gy); ctx.lineTo(gx + r, gy); ctx.stroke();
      }
    });
  });
  legendCache.set(g, c);
  return c;
}

export type ModelScreen = { shot: string; ring?: boolean };

export default function Model3D({ kind, screen, label }: { kind: Kind; screen: ModelScreen; label?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const want = useRef(screen); // the screen the page wants now; the drawing loop reads it each frame
  const { shot, ring } = screen;
  useEffect(() => { want.current = { shot, ring }; }, [shot, ring]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const device = canvas?.parentElement;
    if (!canvas || !device) return;
    let dead = false;
    let cleanup: (() => void) | null = null;

    // Start loading once the device is within a screen of view.
    const near = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      near.disconnect();
      loadMods()
        .then((m) => Promise.all([m, loadModel(m, kind)]))
        .then(([m, gltf]) => document.fonts.ready.then(() => { if (!dead) cleanup = start(m, gltf, canvas, device, kind, want); }))
        .catch(() => { /* the CSS device stays */ });
    }, { rootMargin: "100% 0px" });
    near.observe(device);

    return () => { dead = true; near.disconnect(); cleanup?.(); };
  }, [kind]);

  return <canvas ref={canvasRef} className={s.model} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}

function start(m: Mods, gltf: GLTF, canvas: HTMLCanvasElement, device: HTMLElement, kind: Kind, want: React.RefObject<ModelScreen>) {
  const { THREE } = m;
  let renderer: T.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return () => {};
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new m.RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  // A perspective camera whose frustum is cut so the plane z = 0 maps one unit to one CSS pixel, the model lining up with
  // the CSS device there, while what's nearer the eye is drawn bigger and what's further smaller.
  const camera = new THREE.PerspectiveCamera();

  // One copy of the model per device, with its own materials (clone() would share them between the hero and the tour).
  const model = gltf.scene.clone(true);
  const owned: T.Material[] = [];
  const paints = kind === "laptop" ? LAPTOP_PAINT : PHONE_PAINT;
  const painted: [T.MeshStandardMaterial, [Paint, Paint]][] = [];
  let screenMesh: T.Mesh | null = null;
  const eye = { value: new THREE.Vector3() };
  let legendTex: T.CanvasTexture | null = null;
  let keyMesh: T.Mesh | null = null;
  const aluMeshes: T.Mesh[] = [];
  model.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    const mat = (mesh.material as T.Material).clone() as T.MeshStandardMaterial;
    mesh.material = mat;
    owned.push(mat);
    if (mat.name === "Screen") screenMesh = mesh;
    if (kind === "laptop" && mat.name === "Anodized_aluminum") aluMeshes.push(mesh);
    else if (kind === "laptop") seenFromEye(THREE, mat, eye);
    if (kind === "laptop" && mat.name === "Keycap") {
      keyMesh = mesh;
      const legends = keycapLegends(THREE, mesh.geometry);
      if (legends) {
        legendTex = new THREE.CanvasTexture(legends);
        legendTex.flipY = false;
        legendTex.colorSpace = THREE.SRGBColorSpace;
        legendTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        mat.emissiveMap = legendTex;
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 0.72;
        mat.envMap = env; // its own map, so its own intensity applies (scene.environment would override it)
        mat.envMapIntensity = 0.4; // black caps with a soft sheen, not grey ones
      }
    }
    const p = paints[mat.name];
    if (p) {
      mat.transparent = false;
      mat.opacity = 1;
      painted.push([mat, p]);
    }
  });
  // The aluminium, with the keyboard's box carried into each mesh's own space for the well's shade. The box is the
  // keys' footprint and runs from their tops down past the deck between them, so the open deck stays as it is.
  if (aluMeshes.length) {
    model.updateMatrixWorld(true);
    let keys: T.Box3 | null = null;
    if (keyMesh) {
      const km = keyMesh as T.Mesh;
      km.geometry.computeBoundingBox();
      const b = km.geometry.boundingBox!.clone();
      const h = b.max.y - b.min.y;
      b.min.y -= h * 3;
      keys = b.applyMatrix4(km.matrixWorld);
    }
    const inv = new THREE.Matrix4();
    for (const mesh of aluMeshes) {
      const well = keys ? keys.clone().applyMatrix4(inv.copy(mesh.matrixWorld).invert()) : undefined;
      seenFromEye(THREE, mesh.material as T.Material, eye, well);
    }
  }
  if (!screenMesh) { renderer.dispose(); return () => {}; }
  const scr = screenMesh as T.Mesh;

  // The screen: an unlit picture, painted on a canvas, mapped by the screen's own shape (top-left at the top-left).
  const size = kind === "laptop" ? LAPTOP_SHOT : PHONE_SCREEN;
  const paper = document.createElement("canvas");
  paper.width = size.w;
  paper.height = size.h;
  const ctx = paper.getContext("2d")!;
  const tex = new THREE.CanvasTexture(paper);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
  owned.push(screenMat);
  scr.material = screenMat;
  {
    const pos = scr.geometry.attributes.position;
    const flipU = kind === "phone"; // the phone's screen runs the other way across
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - x0) / (x1 - x0), v = (pos.getZ(i) - z0) / (z1 - z0);
      uv[i * 2] = flipU ? 1 - u : u;
      uv[i * 2 + 1] = kind === "laptop" ? 1 - v : v;
    }
    scr.geometry = scr.geometry.clone();
    scr.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  // The laptop's glass: a soft sheen across it from the top right, the side the room's light comes from, as a window or a softbox reflects in a real screen.
  // Added light only, and faint, so the picture never darkens and stays easy to read.
  let glassMat: T.MeshBasicMaterial | null = null;
  let glassTex: T.CanvasTexture | null = null;
  if (kind === "laptop") {
    const sheen = document.createElement("canvas");
    sheen.width = 512;
    sheen.height = 320;
    const gc = sheen.getContext("2d")!;
    const band = gc.createLinearGradient(512, 0, 0, 320 * 1.6);
    band.addColorStop(0, "rgba(255,255,255,0.16)");
    band.addColorStop(0.26, "rgba(255,255,255,0.06)");
    band.addColorStop(0.42, "rgba(255,255,255,0)");
    band.addColorStop(0.55, "rgba(255,255,255,0)");
    band.addColorStop(0.62, "rgba(255,255,255,0.035)");
    band.addColorStop(0.7, "rgba(255,255,255,0)");
    gc.fillStyle = band;
    gc.fillRect(0, 0, 512, 320);
    glassTex = new THREE.CanvasTexture(sheen);
    glassTex.flipY = false;
    glassMat = new THREE.MeshBasicMaterial({ map: glassTex, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    owned.push(glassMat);
    const glass = new THREE.Mesh(scr.geometry, glassMat);
    glass.renderOrder = 1;
    scr.add(glass);
  }

  // The glint: a brighter streak of the same top-right light that slides across the glass as the device turns, and
  // fades once it holds still. Drawn on a strip three screens wide with the streak in the middle; sliding the strip's
  // offset moves the streak, and past either edge it is off the glass.
  const unit = kind === "laptop" ? { w: 512, h: 320 } : { w: 256, h: 562 };
  const streak = document.createElement("canvas");
  streak.width = unit.w * 3;
  streak.height = unit.h;
  {
    const c = streak.getContext("2d")!;
    const cx = unit.w * 1.5, cy = unit.h / 2, L = Math.max(unit.w, unit.h) * 0.62;
    const g = c.createLinearGradient(cx + L, cy - L, cx - L, cy + L); // across the streak, from the top right, as the sheen
    g.addColorStop(0.36, "rgba(255,255,255,0)");
    g.addColorStop(0.45, "rgba(255,255,255,0.1)");
    g.addColorStop(0.5, "rgba(255,255,255,0.42)");
    g.addColorStop(0.55, "rgba(255,255,255,0.1)");
    g.addColorStop(0.62, "rgba(255,255,255,0)");
    g.addColorStop(0.655, "rgba(255,255,255,0)");
    g.addColorStop(0.67, "rgba(255,255,255,0.16)");
    g.addColorStop(0.685, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, streak.width, streak.height);
  }
  const glintTex = new THREE.CanvasTexture(streak);
  glintTex.flipY = false;
  glintTex.wrapS = glintTex.wrapT = THREE.ClampToEdgeWrapping;
  glintTex.repeat.set(1 / 3, 1);
  const glintMat = new THREE.MeshBasicMaterial({ map: glintTex, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  owned.push(glintMat);
  {
    // A little larger than the screen, so the streak also crosses the black bezel round it, where it shows best.
    const glint = new THREE.Mesh(scr.geometry, glintMat);
    glint.renderOrder = 2;
    scr.geometry.computeBoundingBox();
    const c = scr.geometry.boundingBox!.getCenter(new THREE.Vector3());
    const f = kind === "laptop" ? 1.05 : 1.03;
    glint.scale.set(f, 1, f);
    glint.position.set(c.x * (1 - f), 0, c.z * (1 - f));
    scr.add(glint);
  }

  // A soft shadow under the laptop, or behind the phone, that turns with it.
  const shade = document.createElement("canvas");
  shade.width = shade.height = 128;
  const sc = shade.getContext("2d")!;
  const grad = sc.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.22)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  sc.fillStyle = grad;
  sc.fillRect(0, 0, 128, 128);
  const shadeTex = new THREE.CanvasTexture(shade);
  const shadeMat = new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false, opacity: 0.5 });
  owned.push(shadeMat);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadeMat);
  shadow.renderOrder = -1;

  // Pose: the model inside a pivot. For the laptop the pivot is the middle of the upright lid, where the CSS body turns.
  const pivot = new THREE.Group();
  scene.add(pivot);
  const holder = new THREE.Group();
  pivot.add(holder);
  holder.add(model);
  let lid: T.Object3D | null = null;
  let lidBase: T.Quaternion | null = null;
  if (kind === "laptop") {
    holder.position.set(0, -0.1, 0.1);
    lid = model.getObjectByName("Lid_2_18") ?? null;
    lidBase = lid?.quaternion.clone() ?? null;
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, -0.0086, 0.004);
    shadow.scale.set(0.42, 0.3, 1);
    holder.add(shadow);
  } else {
    model.rotation.y = Math.PI; // its screen faces away as modelled
    shadow.position.set(0, -0.012, -0.012);
    shadow.scale.set(0.13, 0.22, 1);
    holder.add(shadow);
  }

  // The CSS parts this follows.
  const cssBody = device.querySelector<HTMLElement>(`.${s.l3Body}`);
  const cssLid = device.querySelector<HTMLElement>(`.${s.l3Lid}`);
  const cssPhone = device.querySelector<HTMLElement>(`.${s.phone}`);

  // Painting the screen: the current picture, fading in over the last one.
  let shown: { key: string; img: HTMLImageElement | null; ring: boolean } | null = null;
  let fading: { from: HTMLCanvasElement; t0: number } | null = null;
  let dark = isDark();
  let pending = "";
  let dirty = true;
  const prev = document.createElement("canvas");
  prev.width = size.w;
  prev.height = size.h;
  const next = document.createElement("canvas"); // the incoming picture, drawn once per frame of a change
  next.width = size.w;
  next.height = size.h;
  const nctx = next.getContext("2d")!;
  // Quick out, long settle: the same feel as the page's --ease-smooth-out.
  const settle = (t: number) => 1 - Math.pow(1 - t, 4);

  function draw(img: HTMLImageElement | null, ring: boolean) {
    const cs = getComputedStyle(document.body);
    ctx.fillStyle = cs.backgroundColor;
    ctx.fillRect(0, 0, size.w, size.h);
    if (kind === "laptop") {
      if (img) ctx.drawImage(img, 0, 0, size.w, size.h);
      if (ring) {
        const x = 0.6667 * size.w, y = 0.6040 * size.h, w = 0.1306 * size.w, h = 0.0489 * size.h;
        const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#213a73";
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 8, y - 8, w + 16, h + 16, (h + 16) / 2);
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.roundRect(x - 1, y - 1, w + 2, h + 2, (h + 2) / 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // The status bar, then the page below it.
      ctx.fillStyle = cs.color;
      ctx.font = `600 33px ${cs.fontFamily}`;
      ctx.textBaseline = "middle";
      ctx.fillText("9:41", 83, STATUS_H / 2 + 4);
      const right = size.w - 70;
      ctx.beginPath();
      ctx.roundRect(right - 47, STATUS_H / 2 - 7, 47, 23, 7);
      ctx.lineWidth = 3;
      ctx.strokeStyle = cs.color;
      ctx.stroke();
      ctx.fillRect(right - 43, STATUS_H / 2 - 3, 32, 15);
      ctx.beginPath();
      ctx.roundRect(right - 47 - 10 - 28, STATUS_H / 2 - 5, 28, 19, 4);
      ctx.fill();
      if (img) ctx.drawImage(img, 0, STATUS_H, size.w, (size.w * img.naturalHeight) / img.naturalWidth);
    }
  }

  function sync() {
    const w = want.current;
    const key = `${w.shot}|${w.ring ? 1 : 0}|${dark ? "d" : "l"}`;
    if (shown?.key === key || pending === key) return;
    pending = key;
    loadImage(`/img/home2/${w.shot}-${dark ? "dark" : "light"}.webp`).then((img) => {
      if (pending !== key) return;
      pending = "";
      const sameShot = shown && shown.key.split("|")[0] === w.shot; // a ring or a theme change swaps at once
      if (shown && !sameShot && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        prev.getContext("2d")!.drawImage(paper, 0, 0);
        fading = { from: prev, t0: performance.now() };
      }
      shown = { key, img, ring: !!w.ring };
      draw(img, shown.ring);
      tex.needsUpdate = true;
      dirty = true;
    }).catch(() => { pending = ""; });
  }

  function applyPaint() {
    for (const [mat, [light, night]] of painted) {
      const p = dark ? night : light;
      mat.color.setHex(p.color);
      if (p.metal !== undefined) mat.metalness = p.metal;
      if (p.rough !== undefined) mat.roughness = p.rough;
      mat.needsUpdate = true;
    }
    shadeMat.opacity = dark ? 0.7 : 0.45;
    if (glassMat) glassMat.opacity = dark ? 0.75 : 0.5;
  }
  applyPaint();

  // Size: the canvas covers the device and a margin round it; the camera counts in CSS pixels, y up.
  let W = 0, H = 0, bleed = 0;
  function resize() {
    W = device.offsetWidth;
    H = device.offsetHeight;
    bleed = Math.round(W * BLEED);
    const cw = W + bleed * 2, ch = H + bleed * 2;
    Object.assign(canvas.style, { left: `${-bleed}px`, top: `${-bleed}px`, width: `${cw}px`, height: `${ch}px` });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(cw, ch, false);
    const ex = cw * EYE.x, ey = ch * EYE.y, d = W * EYE.d, near = d * 0.05, far = d * 4, f = near / d;
    camera.position.set(ex, -ey, d);
    camera.projectionMatrix.makePerspective(-ex * f, (cw - ex) * f, ey * f, (ey - ch) * f, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    eye.value.set(0, 0, 0); // the camera now sees each point from its own direction, so the shading needs no stand-in eye
    dirty = true;
  }
  resize();

  const S = new THREE.Matrix4().makeScale(1, -1, 1);
  const mat4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const ax = new THREE.Vector3(1, 0, 0);
  const pos = new THREE.Vector3();
  const sca = new THREE.Vector3();
  let lastPose = "";

  function pose() {
    if (kind === "laptop" && cssBody) {
      const bw = cssBody.offsetWidth, bh = cssBody.offsetHeight;
      const k = bw / LAPTOP_LID_W;
      const bm = new DOMMatrix(getComputedStyle(cssBody).transform === "none" ? undefined : getComputedStyle(cssBody).transform);
      const lm = cssLid ? new DOMMatrix(getComputedStyle(cssLid).transform === "none" ? undefined : getComputedStyle(cssLid).transform) : null;
      const lidDeg = lm ? (Math.atan2(lm.m23, lm.m22) * 180) / Math.PI : 8;
      const key = `${W}|${bm.toString()}|${lidDeg.toFixed(2)}`;
      if (key === lastPose) return false;
      lastPose = key;
      // The CSS rotation, turned from y-down to y-up.
      mat4.set(bm.m11, bm.m21, bm.m31, 0, bm.m12, bm.m22, bm.m32, 0, bm.m13, bm.m23, bm.m33, 0, 0, 0, 0, 1);
      mat4.premultiply(S).multiply(S);
      mat4.decompose(pos, q, sca);
      pivot.quaternion.copy(q);
      pivot.scale.setScalar(k * FIT);
      const cx = bleed + cssBody.offsetLeft + bw / 2 + bm.m41;
      const cy = bleed + cssBody.offsetTop + bh / 2 + bm.m42;
      pivot.position.set(cx, -cy, 0);
      // CSS lid: 8° is open, about -80° is shut. The model's lid: 0 upright, 90° shut onto the keys, -18° open.
      if (lid && lidBase) {
        const shut = Math.min(1, Math.max(0, (8 - lidDeg) / 88));
        const phi = ((-18 + shut * 106) * Math.PI) / 180;
        lid.quaternion.copy(q.setFromAxisAngle(ax, phi)).multiply(lidBase);
      }
    } else if (cssPhone) {
      const k = (cssPhone.offsetWidth / PHONE_W) * 0.97;
      // The CSS phone rises into place (its wrapper slides up from 34% lower); the model also turns as it rises.
      const dm = getComputedStyle(device).transform;
      const ty = dm === "none" ? 0 : new DOMMatrix(dm).m42;
      const rise = 1 - Math.min(1, Math.max(0, ty / (0.34 * H)));
      const key = `${W}|${H}|${rise.toFixed(3)}`;
      if (key === lastPose) return false;
      lastPose = key;
      pivot.scale.setScalar(k);
      pivot.position.set(bleed + cssPhone.offsetLeft + cssPhone.offsetWidth / 2, -(bleed + cssPhone.offsetTop + cssPhone.offsetHeight / 2), 0);
      pivot.rotation.set(((-16 + rise * 10) * Math.PI) / 180, ((-62 + rise * 44) * Math.PI) / 180, ((-7 + rise * 5) * Math.PI) / 180, "YXZ");
    }
    return true;
  }

  // The glint follows the turn: its place on the glass from the device's angle, its strength from how fast it is turning.
  const euler = new THREE.Euler();
  const lastQ = new THREE.Quaternion();
  let glow = 0, seenQ = false, lastT = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function glintStep() {
    const now = performance.now();
    const dt = lastT ? Math.min(100, now - lastT) : 16;
    lastT = now;
    const turn = seenQ ? 2 * Math.acos(Math.min(1, Math.abs(lastQ.dot(pivot.quaternion)))) : 0;
    lastQ.copy(pivot.quaternion);
    seenQ = true;
    const speed = turn / (dt / 1000); // radians a second
    const target = still.matches ? 0 : Math.min(1, speed * 1.4);
    const before = glow;
    glow += (target - glow) * (1 - Math.exp(-dt / (target > glow ? 90 : 520))); // quick to catch, slow to fade
    if (glow < 0.004 && target === 0) glow = 0;
    euler.setFromQuaternion(pivot.quaternion, "YXZ");
    const across = 0.5 + 2.6 * euler.y + 1.3 * euler.x + (kind === "laptop" ? 0.6 : 1.3); // where the streak sits, 0 to 1 across the glass
    glintTex.offset.set(0.5 - across / 3, 0);
    glintMat.opacity = glow * (dark ? 0.9 : 0.6);
    return glow > 0 || before > 0;
  }

  // Render only when something changed, and only while on screen.
  let raf = 0;
  let visible = false;
  let ready = false;
  function frame() {
    raf = 0;
    if (!visible) return;
    sync();
    let changed = pose() || dirty;
    if (glintStep()) changed = true;
    if (fading) {
      const t = Math.min(1, (performance.now() - fading.t0) / FADE_MS);
      draw(shown?.img ?? null, shown?.ring ?? false);
      if (t < 1 && kind === "laptop") {
        // The old page sinks back and fades; the new one rises a little into place over it, like a page loading.
        const e = settle(t);
        nctx.drawImage(paper, 0, 0);
        const sc = 1 - 0.035 * e;
        ctx.fillRect(0, 0, size.w, size.h);
        ctx.globalAlpha = 1 - e;
        ctx.drawImage(fading.from, (size.w * (1 - sc)) / 2, (size.h * (1 - sc)) / 2, size.w * sc, size.h * sc);
        ctx.globalAlpha = Math.min(1, e * 1.4);
        ctx.drawImage(next, 0, size.h * 0.06 * (1 - e));
        ctx.globalAlpha = 1;
      } else if (t < 1) {
        ctx.globalAlpha = 1 - t;
        ctx.drawImage(fading.from, 0, 0);
        ctx.globalAlpha = 1;
      } else fading = null;
      tex.needsUpdate = true;
      changed = true;
    }
    if (changed && shown) {
      dirty = false;
      renderer.render(scene, camera);
      if (!ready) {
        ready = true;
        device.dataset.model = "";
      }
    }
    raf = requestAnimationFrame(frame);
  }
  const seen = new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting);
    if (visible && !raf) raf = requestAnimationFrame(frame);
  }, { rootMargin: "10% 0px" });
  seen.observe(device);
  const ro = new ResizeObserver(() => { resize(); lastPose = ""; });
  ro.observe(device);

  // The theme: swap the screenshot and the paint when it changes.
  function onTheme() {
    const d = isDark();
    if (d === dark) return;
    dark = d;
    applyPaint();
    fading = null;
    dirty = true;
  }
  const mo = new MutationObserver(onTheme);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
  const mq = matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onTheme);

  // If the GPU drops the context, fall back to the CSS device.
  function lost(e: Event) { e.preventDefault(); delete device.dataset.model; visible = false; }
  canvas.addEventListener("webglcontextlost", lost);

  return () => {
    cancelAnimationFrame(raf);
    seen.disconnect();
    ro.disconnect();
    mo.disconnect();
    mq.removeEventListener("change", onTheme);
    canvas.removeEventListener("webglcontextlost", lost);
    delete device.dataset.model;
    for (const mat of owned) mat.dispose();
    tex.dispose();
    legendTex?.dispose();
    glassTex?.dispose();
    glintTex.dispose();
    shadeTex.dispose();
    shadow.geometry.dispose();
    scr.geometry.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
