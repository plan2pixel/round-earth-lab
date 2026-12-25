// Runs the open simulation: its settings, the drawing loop and pointer input. The interface in ui/ reads from here.
import { useSyncExternalStore } from "react";
import { CLAIMS, type Claim } from "./claims";
import { Renderer } from "./gl";
import { beams } from "./labs/beams";
import { canal } from "./labs/canal";
import { check } from "./labs/check";
import { flights } from "./labs/flights";
import { horizon } from "./labs/horizon";
import { plane } from "./labs/plane";
import { shadows } from "./labs/shadows";
import { ship } from "./labs/ship";
import { spin } from "./labs/spin";
import { stars } from "./labs/stars";
import { sun } from "./labs/sun";
import type { Control, Lab, Mode, State, View } from "./labs/types";
import { store } from "./store";

export const LABS: Lab[] = [ship, horizon, beams, shadows, sun]; // these have their own tabs
const MORE: Lab[] = [check, canal, spin, flights, stars, plane]; // these are reached through a claim
const find = (id: string) => [...LABS, ...MORE].find((l) => l.id === id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

let lab = LABS[0];
let state: State = {};
let claim: Claim | undefined;
let page: "claims" | "lab" = "lab";
let mode: Mode = "split";
let split = 0.5; // where the divider was left
let cut = 0.5; // where it is now, while it moves to one side
let dirty = true;
let quality = 1; // lowered on slow graphics chips
let error = "";
let photoNote = "";
let touched = false; // has the picture been dragged since this simulation opened?
const saved = new Map<Lab, State>();
const touch = () => { dirty = true; };

// ---------- Telling the interface ----------
let version = 0;
const listeners = new Set<() => void>();
const notify = () => { version++; for (const f of [...listeners]) f(); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Redraws the calling component whenever the simulation changes. */
export function useEngine() {
  useSyncExternalStore(subscribe, () => version);
  return engine;
}
/** Redraws the calling component only when what it picks out changes. */
export const usePick = <T,>(pick: (e: typeof engine) => T): T => useSyncExternalStore(subscribe, () => pick(engine));

// ---------- Settings ----------
interface Tween { id: string; from: number; to: number; t: number; log: boolean }
let tween: Tween | null = null;
let holding = 0; // pointers down on a control or the picture
function put(id: string, v: number) { state[id] = v; lab.onSet?.(state, id); touch(); }

export const engine = {
  get lab() { return lab; }, get state() { return state; }, get claim() { return claim; }, get page() { return page; }, get mode() { return mode; },
  get cut() { return cut; }, get error() { return error; }, get photoNote() { return photoNote; }, get touched() { return touched; },
  /** True while numbers are changing continuously, so they shouldn't each be animated. */
  get live() { return !!tween || holding > 0 || !!state.run || !!state.fly; },
  get names(): [string, string] { return lab.models ?? ["Globe", "Flat Earth"]; },
  /** One view cut in half, rather than two objects side by side. */
  get divided() { return !lab.sideBySide && !lab.noWipe?.(state); },
  hold(on: boolean) { holding = Math.max(0, holding + (on ? 1 : -1)); if (!holding) touch(); },
  set(id: string, v: number) { tween = null; put(id, v); },
  /** Moves a setting smoothly to a preset, so you see everything in between. */
  glide(c: Extract<Control, { kind: "range" }>, to: number) {
    if (still) return engine.set(c.id, to);
    tween = { id: c.id, from: state[c.id], to, t: 0, log: !!c.log };
    if (state.run) state.run = 0;
    touch();
  },
  act(id: string) { tween = null; lab.act?.(state, id); touch(); },
  setMode(m: Mode) { mode = m; if (m === "split" && (split < 0.08 || split > 0.92)) split = 0.5; if (still || !engine.divided) cut = target(); touch(); },
  setSplit(v: number) { split = clamp(v, 0.04, 0.96); cut = split; mode = "split"; touch(); },
  reset() { const s = { ...lab.defaults, ...claim?.set }; for (const k of Object.keys(state)) delete state[k]; Object.assign(state, s); tween = null; mode = "split"; split = 0.5; touched = false; touch(); },
  open(l: Lab, c?: Claim) {
    if (page === "lab") leaveGhost();
    lab = l;
    state = c ? { ...l.defaults, ...c.set } : saved.get(l) ?? { ...l.defaults };
    if (c) { mode = "split"; split = 0.5; } else saved.set(l, state);
    claim = c; page = "lab"; tween = null; holding = 0; touched = false; photoNote = "";
    cut = target();
    store.set("last", c || !LABS.includes(l) ? "claims" : l.id);
    touch();
    notify();
  },
  openClaim(c: Claim) { engine.open(find(c.lab)!, c); },
  step(by: number) { engine.openClaim(CLAIMS[(CLAIMS.indexOf(claim!) + by + CLAIMS.length) % CLAIMS.length]); },
  openClaims() { page = "claims"; store.set("last", "claims"); notify(); },
  openTab(id: string) { if (id === "claims") engine.openClaims(); else engine.open(find(id)!); },
  openChecker() { engine.open(check); },
  /** Opens a picture in the photo checker. The file is read here and goes nowhere else. */
  addPhoto(f: File | undefined) {
    if (!f) return;
    const read = new FileReader(), img = new Image(); // a data address works in stricter frames than a blob one
    const failed = () => { photoNote = "That file didn't open as a picture. Try a JPEG or PNG."; notify(); };
    img.onload = async () => {
      await img.decode().catch(() => {});
      if (lab !== check || page !== "lab") engine.open(check);
      photoNote = "";
      check.photo?.(img, state);
      touch();
    };
    img.onerror = read.onerror = failed;
    read.onload = () => { img.src = String(read.result); };
    read.readAsDataURL(f);
  },
};
const target = () => (mode === "globe" ? 1 : mode === "flat" ? 0 : lab.sideBySide ? 0.5 : split);

// ---------- The picture ----------
let view: HTMLElement | null = null;
const glCanvas = document.createElement("canvas"), ink = document.createElement("canvas"), ghost = document.createElement("canvas");
glCanvas.id = "gl"; ink.id = "ink"; ghost.id = "ghost";
glCanvas.setAttribute("aria-hidden", "true"); ghost.setAttribute("aria-hidden", "true");
ink.setAttribute("role", "img"); ink.setAttribute("aria-label", "Simulation view");
const resized = new ResizeObserver(touch);
export function attach(el: HTMLElement | null) {
  resized.disconnect();
  view = el;
  if (!el) return;
  el.prepend(glCanvas, ink, ghost);
  resized.observe(el);
  touch();
}
/** Keeps the old picture on top for a moment, so the new one fades in through it. */
function leaveGhost() {
  if (still || !view || !glCanvas.width || !renderer) return;
  paint();
  ghost.width = glCanvas.width; ghost.height = glCanvas.height;
  ghost.getContext("2d")!.drawImage(glCanvas, 0, 0);
  ghost.animate([{ opacity: 1, filter: "blur(0)", transform: "scale(1)" }, { opacity: 0, filter: "blur(8px)", transform: "scale(1.04)" }], { duration: 500, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" });
}

/** Mode as drawn: both halves stay until the divider has finished moving. */
const viewNow = (): View => {
  const moving = engine.divided && Math.abs(cut - target()) > 0.002;
  return { w: view?.clientWidth ?? 0, h: view?.clientHeight ?? 0, split: cut, mode: moving ? "split" : mode, mix };
};
let mix = 0.5; // 1 on the globe alone, 0 on the flat Earth alone
let renderer: Renderer | null = null;
function start() {
  try { renderer = new Renderer(glCanvas, touch); touch(); }
  catch { renderer = null; error = "These simulations need WebGL 2, which this browser has turned off or doesn't support. Try an up-to-date Chrome, Safari, Edge or Firefox."; notify(); }
}
glCanvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); renderer = null; });
glCanvas.addEventListener("webglcontextrestored", start);

// ---------- Dragging, scrolling and pinching in the picture ----------
const range = (id: string) => lab.controls.find((c): c is Extract<Control, { kind: "range" }> => c.kind === "range" && c.id === id);
function zoomBy(factor: number) {
  const id = lab.wheel, c = id ? range(id) : undefined;
  if (!c || (c.show && !c.show(state))) return false;
  touched = true;
  engine.set(c.id, clamp(state[c.id] * factor, c.min, c.max));
  return true;
}
const down = new Map<number, [number, number]>();
let held = false, pinch = 0;
const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
ink.addEventListener("pointerdown", (e) => {
  const r = ink.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  down.set(e.pointerId, [x, y]);
  ink.setPointerCapture(e.pointerId);
  if (down.size === 2 && lab.wheel) { held = false; pinch = spread(); return; }
  if (!lab.drag || (lab.drag.down && !lab.drag.down(x, y, state, viewNow()))) return;
  held = touched = true;
  tween = null;
  touch();
});
ink.addEventListener("pointermove", (e) => {
  const p = down.get(e.pointerId);
  if (!p) return;
  const r = ink.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  down.set(e.pointerId, [x, y]);
  if (pinch && down.size === 2) { const d = spread(); zoomBy(d / pinch); pinch = d; return; }
  if (!held) return;
  lab.drag!.move(x - p[0], y - p[1], x, y, state, viewNow());
  touch();
});
for (const t of ["pointerup", "pointercancel"] as const) ink.addEventListener(t, (e) => { down.delete(e.pointerId); held = false; pinch = 0; });
ink.addEventListener("wheel", (e) => { if (zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * 0.005))) e.preventDefault(); }, { passive: false });
ink.addEventListener("keydown", (e) => { if (lab.key?.(e.key, state, viewNow())) { e.preventDefault(); touch(); } });

// ---------- Drawing ----------
let clock = 0;
function paint(q = quality) {
  const v = viewNow();
  if (!v.w || !v.h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = Math.min(dpr, Math.sqrt((lab.detail ?? 1_500_000) / (v.w * v.h))) * q;
  const W = Math.max(2, Math.round(v.w * scale)), H = Math.max(2, Math.round(v.h * scale));
  if (glCanvas.width !== W || glCanvas.height !== H) { glCanvas.width = W; glCanvas.height = H; }
  try { renderer?.draw(lab.frag, lab.textures, { uSplit: v.split, uTime: clock, ...lab.uniforms(state, v) }); }
  catch (e) { console.error(e); renderer = null; error = "This simulation couldn't start on this device's graphics chip."; }
  const iw = Math.round(v.w * dpr), ih = Math.round(v.h * dpr);
  if (ink.width !== iw || ink.height !== ih) { ink.width = iw; ink.height = ih; }
  const g = ink.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, v.w, v.h);
  lab.overlay(g, state, v);
}

let idle = 0, last = performance.now(), slow = 0, busy = false, stepping = false;
function frame(now: number) {
  const gap = now - last;
  last = now;
  if (!stepping) step(Math.min(0.1, gap / 1000), gap);
  requestAnimationFrame(frame);
}
function step(dt: number, gap = 16) {
  if (document.hidden || page !== "lab" || !view) return;
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 1.1);
    const e = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2, { id, from, to, log, t } = tween;
    put(id, t >= 1 ? to : log ? from * (to / from) ** e : from + (to - from) * e);
    if (t >= 1) tween = null;
  }
  const running = lab.tick?.(state, dt) ?? false;
  if (running) dirty = true;
  // the divider glides to its new place
  const go = target(), mid = mode === "globe" ? 1 : mode === "flat" ? 0 : 0.5, k = still ? 1 : 1 - Math.exp(-dt * 11);
  if (Math.abs(go - cut) > 0.002) { cut += (go - cut) * k; dirty = true; } else cut = go;
  if (Math.abs(mid - mix) > 0.002) { mix += (mid - mix) * k; dirty = true; } else mix = mid;
  const waves = !!lab.moving && !still;
  // if several frames in a row come in late, draw fewer pixels
  if (busy && (dirty || waves)) { slow = gap > 42 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 8 && quality > 0.4) { quality *= 0.8; slow = 0; } }
  busy = dirty || waves;
  if (busy) idle = 0;
  else if (quality < 1 && idle >= 0 && (idle += dt) > 0.3) { idle = -1; paint(1); } // everything is still: draw it once in full detail
  if (!busy) return;
  clock += waves ? dt : 0;
  const all = dirty;
  dirty = false;
  ink.tabIndex = lab.key && state.photo ? 0 : -1;
  ink.style.cursor = lab.drag && (lab !== check || state.photo) ? "grab" : "";
  paint();
  if (all) notify();
}

void document.fonts?.ready.then(touch);
start();
{
  const was = store.get<string>("last", ""), l = LABS.find((l) => l.id === was) ?? LABS[0];
  engine.open(l);
  if (was === "claims") engine.openClaims();
}
requestAnimationFrame(frame);

// For tests: open a simulation, change its settings and draw one frame.
declare global { interface Window { __lab: unknown } }
window.__lab = {
  ids: [...LABS, ...MORE].map((l) => l.id),
  hold() { stepping = true; },
  go(id: string, s: State = {}, m: Mode = "split", at = 0.5, dt = 0) { if (lab.id !== id || claim || page !== "lab") engine.open(find(id)!); Object.assign(state, s); mode = m; split = at; cut = target(); mix = m === "globe" ? 1 : m === "flat" ? 0 : 0.5; dirty = true; step(dt); return renderer?.loading; },
  claim(i: number) { engine.openClaim(CLAIMS[i]); dirty = true; step(0); return renderer?.loading; },
  /** Draws the open simulation again with the divider somewhere else. */
  again(at: number) { mode = "split"; split = at; cut = target(); mix = 0.5; dirty = true; step(0); return renderer?.loading; },
  get state() { return state; }, get quality() { return quality; }, set quality(q: number) { quality = q; },
};
