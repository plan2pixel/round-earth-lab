import { Renderer } from "./gl";
import { drawPlot } from "./plot";
import { store } from "./store";
import type { Control, Lab, Mode, State, View } from "./labs/types";
import { horizon } from "./labs/horizon";
import { ship } from "./labs/ship";
import { beams } from "./labs/beams";
import { shadows } from "./labs/shadows";
import { eclipse } from "./labs/eclipse";
import { sun } from "./labs/sun";

const LABS: Lab[] = [horizon, ship, beams, shadows, eclipse, sun];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const view = $("view"), glCanvas = $<HTMLCanvasElement>("gl"), ink = $<HTMLCanvasElement>("ink"), wipe = $("wipe");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

let lab = LABS[0];
let state: State = {};
let mode: Mode = "split";
let split = 0.5;
let dirty = true;
let quality = 1; // lowered on slow graphics chips
const saved = new Map<Lab, State>();
const touch = () => { dirty = true; };

const names = (): [string, string] => lab.models ?? ["Globe", "Flat Earth"];
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// ---------- Controls ----------
let refresh: (() => void)[] = [];
function set(id: string, v: number) { state[id] = v; lab.onSet?.(state, id); touch(); }

function radios(options: [string, number][], id: string, name: string) {
  const row = el("div", "chips");
  row.setAttribute("role", "radiogroup");
  row.setAttribute("aria-label", name);
  const list = options.map(([text, v]) => {
    const b = el("button", "", text);
    b.type = "button";
    b.setAttribute("role", "radio");
    b.addEventListener("click", () => set(id, v));
    row.append(b);
    return [b, v] as const;
  });
  refresh.push(() => { for (const [b, v] of list) b.setAttribute("aria-checked", String(state[id] === v)); });
  return row;
}

function build(c: Control) {
  if (c.kind === "action") {
    const b = el("button", "act", c.label);
    b.type = "button";
    b.addEventListener("click", () => { lab.act?.(state, c.id); touch(); });
    if (c.id === "run") refresh.push(() => { b.textContent = state.run ? "Stop" : c.label; });
    return b;
  }
  const box = el("div", "ctl");
  if (c.kind === "choice") {
    if (c.options.length <= 3) box.classList.add("row");
    const top = el("div", "top"); top.append(el("span", "", c.label));
    box.append(top, radios(c.options, c.id, c.label));
    return box;
  }
  const to = (v: number) => (c.log ? Math.log(v / c.min) / Math.log(c.max / c.min) * 1000 : v);
  const from = (v: number) => (c.log ? c.min * (c.max / c.min) ** (v / 1000) : v);
  const lab_ = el("label", "ctl"), top = el("span", "top"), out = el("b"), input = el("input");
  top.append(el("span", "", c.label), out);
  input.type = "range";
  input.min = String(c.log ? 0 : c.min); input.max = String(c.log ? 1000 : c.max); input.step = String(c.log ? 1 : c.step ?? 1);
  input.addEventListener("input", () => set(c.id, from(Number(input.value))));
  lab_.append(top, input);
  box.append(lab_);
  refresh.push(() => {
    const v = state[c.id], p = to(v);
    if (document.activeElement !== input || Math.abs(Number(input.value) - p) > 1) input.value = String(p);
    input.style.setProperty("--p", `${((p - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100}%`);
    out.textContent = c.fmt(v);
    input.setAttribute("aria-valuetext", c.fmt(v));
  });
  if (c.marks) box.append(radios(c.marks, c.id, `${c.label} presets`));
  return box;
}

// ---------- Model switch and divider ----------
const modeButtons = (["globe", "split", "flat"] as Mode[]).map((m) => {
  const b = el("button", m === "globe" ? "g" : m === "flat" ? "f" : "");
  b.type = "button";
  b.setAttribute("role", "radio");
  b.addEventListener("click", () => { mode = m; if (m === "split" && (split < 0.08 || split > 0.92)) split = 0.5; touch(); });
  $("models").append(b);
  return [m, b] as const;
});
const splitNow = () => (mode === "globe" ? 1 : mode === "flat" ? 0 : lab.sideBySide ? 0.5 : split);

wipe.addEventListener("pointerdown", (e) => { wipe.setPointerCapture(e.pointerId); e.stopPropagation(); });
wipe.addEventListener("pointermove", (e) => {
  if (!wipe.hasPointerCapture(e.pointerId)) return;
  const r = view.getBoundingClientRect();
  split = Math.max(0.04, Math.min(0.96, (e.clientX - r.left) / r.width));
  touch();
});
wipe.addEventListener("keydown", (e) => {
  const d = e.key === "ArrowLeft" ? -0.03 : e.key === "ArrowRight" ? 0.03 : 0;
  if (d) { split = Math.max(0.04, Math.min(0.96, split + d)); touch(); e.preventDefault(); }
});

// ---------- Dragging in the picture ----------
let held = false, px = 0, py = 0;
ink.addEventListener("pointerdown", (e) => {
  if (!lab.drag) return;
  const r = ink.getBoundingClientRect();
  px = e.clientX - r.left; py = e.clientY - r.top;
  if (lab.drag.down && !lab.drag.down(px, py, state, viewNow())) return;
  held = true;
  ink.setPointerCapture(e.pointerId);
  $("hint").classList.add("gone");
});
ink.addEventListener("pointermove", (e) => {
  if (!held) return;
  const r = ink.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  lab.drag!.move(x - px, y - py, x, y, state, viewNow());
  px = x; py = y;
  touch();
});
for (const t of ["pointerup", "pointercancel"]) ink.addEventListener(t, () => { held = false; });

// ---------- Switching experiment ----------
const tabButtons = LABS.map((l) => {
  const b = el("button", "", l.tab);
  b.type = "button";
  b.addEventListener("click", () => open(l));
  $("tabs").append(b);
  return b;
});
function open(l: Lab) {
  lab = l;
  state = saved.get(l) ?? { ...l.defaults };
  saved.set(l, state);
  store.set("last", l.id);
  tabButtons.forEach((b, i) => { b.setAttribute("aria-current", String(LABS[i] === l)); if (LABS[i] === l) b.scrollIntoView({ block: "nearest", inline: "center" }); });
  $("title").textContent = l.title;
  $("lead").textContent = l.lead;
  refresh = [];
  const acts = el("div", "acts"), items = l.controls.map((c) => [c, build(c)] as const);
  acts.append(...items.filter(([c]) => c.kind === "action").map(([, e]) => e));
  $("controls").replaceChildren(...(acts.children.length ? [acts] : []), ...items.filter(([c]) => c.kind !== "action").map(([, e]) => e));
  const [g, f] = names();
  for (const [m, b] of modeButtons) b.textContent = m === "globe" ? g : m === "flat" ? f : l.sideBySide ? "Both" : "Split";
  $("m-globe").textContent = g; $("m-flat").textContent = f;
  $("notes").replaceChildren(...l.notes.map((n) => el("p", "", n)));
  $("hint").textContent = l.drag?.hint ?? "";
  $("hint").classList.remove("gone");
  view.classList.toggle("grab", !!l.drag);
  document.querySelector(".panel")!.scrollTop = 0;
  touch();
}

// ---------- Drawing ----------
const viewNow = (): View => ({ w: view.clientWidth, h: view.clientHeight, split: splitNow(), mode });
let renderer: Renderer | null = null;
function fail(text: string) { const f = $("fail"); f.hidden = false; f.textContent = text; }
function start() {
  try { renderer = new Renderer(glCanvas, touch); touch(); }
  catch { renderer = null; fail("These simulations need WebGL 2, which this browser has turned off or doesn't support. Try an up-to-date Chrome, Safari, Edge or Firefox."); }
}
glCanvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); renderer = null; });
glCanvas.addEventListener("webglcontextrestored", start);

let clock = 0;
function paint(q = quality) {
  const v = viewNow();
  if (!v.w || !v.h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = Math.min(dpr, Math.sqrt((lab.detail ?? 1_500_000) / (v.w * v.h))) * q;
  const W = Math.max(2, Math.round(v.w * scale)), H = Math.max(2, Math.round(v.h * scale));
  if (glCanvas.width !== W || glCanvas.height !== H) { glCanvas.width = W; glCanvas.height = H; }
  try { renderer?.draw(lab.frag, lab.textures, { uSplit: v.split, uTime: clock, ...lab.uniforms(state, v) }); }
  catch (e) { console.error(e); renderer = null; fail("This experiment couldn't start on this device's graphics chip."); }
  const iw = Math.round(v.w * dpr), ih = Math.round(v.h * dpr);
  if (ink.width !== iw || ink.height !== ih) { ink.width = iw; ink.height = ih; }
  const g = ink.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, v.w, v.h);
  lab.overlay(g, state, v);
}
function panel() {
  for (const f of refresh) f();
  for (const [m, b] of modeButtons) b.setAttribute("aria-checked", String(m === mode));
  wipe.hidden = mode !== "split" || !!lab.sideBySide;
  wipe.style.left = `${split * 100}%`;
  wipe.setAttribute("aria-valuenow", String(Math.round(split * 100)));
  const rows = lab.readings(state), body = $("readings");
  if (body.children.length !== rows.length) body.replaceChildren(...rows.map(() => { const tr = el("tr"); tr.append(el("td"), el("td", "g"), el("td", "f")); return tr; }));
  rows.forEach((r, i) => r.forEach((t, j) => { const c = body.children[i].children[j]; if (c.textContent !== t) c.textContent = t; }));
  drawPlot($<HTMLCanvasElement>("plot"), lab.plot(state), names());
}

let idle = 0;
let last = performance.now(), slow = 0, busy = false, stepping = false;
function frame(now: number) {
  const gap = now - last;
  last = now;
  if (!stepping) step(Math.min(0.1, gap / 1000), gap);
  requestAnimationFrame(frame);
}
function step(dt: number, gap = 16) {
  if (document.hidden) return;
  const running = lab.tick?.(state, dt) ?? false;
  if (running) dirty = true;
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
  paint();
  if (all) panel();
}

new ResizeObserver(touch).observe(view);
void document.fonts?.ready.then(touch);
start();
open(LABS.find((l) => l.id === store.get("last", "")) ?? LABS[0]);
requestAnimationFrame(frame);

// For tests: open an experiment, change its settings and draw one frame.
declare global { interface Window { __lab: unknown } }
window.__lab = {
  ids: LABS.map((l) => l.id),
  hold() { stepping = true; },
  go(id: string, s: State = {}, m: Mode = "split", cut = 0.5, dt = 0) { open(LABS.find((l) => l.id === id)!); Object.assign(state, s); mode = m; split = cut; dirty = true; step(dt); return renderer?.loading; },
  get state() { return state; }, get quality() { return quality; }, set quality(q: number) { quality = q; },
};
