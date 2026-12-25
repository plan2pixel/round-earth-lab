import { Renderer } from "./gl";
import { drawPlot } from "./plot";
import { store } from "./store";
import type { Control, Lab, Mode, State, View } from "./labs/types";
import { horizon } from "./labs/horizon";
import { ship } from "./labs/ship";
import { beams } from "./labs/beams";
import { shadows } from "./labs/shadows";
import { sun } from "./labs/sun";
import { check } from "./labs/check";
import { canal } from "./labs/canal";
import { spin } from "./labs/spin";
import { flights } from "./labs/flights";
import { stars } from "./labs/stars";
import { plane } from "./labs/plane";
import { CLAIMS, type Claim } from "./claims";

const LABS: Lab[] = [horizon, ship, beams, shadows, sun]; // these have their own tabs
const MORE: Lab[] = [check, canal, spin, flights, stars, plane]; // these are reached through a claim
const find = (id: string) => [...LABS, ...MORE].find((l) => l.id === id);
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

function numberBox(c: Extract<Control, { kind: "number" }>) {
  const box = el("label", "num"), row = el("span"), input = el("input"), unit = el("i");
  unit.style.fontStyle = "normal";
  input.type = "number"; input.inputMode = "decimal"; input.step = "any";
  const per = () => (state.imperial && c.per ? c.per[1] : c.base);
  row.append(input, unit); box.append(c.label, row);
  input.addEventListener("input", () => {
    const v = Number(input.value) * per(), ok = input.value !== "" && v >= c.min * c.base && v <= c.max * c.base;
    row.classList.toggle("bad", !ok);
    input.setAttribute("aria-invalid", String(!ok));
    if (ok) set(c.id, v);
  });
  input.addEventListener("blur", () => { row.classList.remove("bad"); input.removeAttribute("aria-invalid"); touch(); });
  refresh.push(() => {
    unit.textContent = state.imperial && c.per ? c.per[0] : c.unit;
    if (document.activeElement !== input) input.value = String(Number((state[c.id] / per()).toPrecision(5)));
  });
  return box;
}
function photoButton(text: string) {
  const box = el("div", "photo"), b = el("label", "", text), input = el("input"), note = el("span", "", "It stays on your device.");
  input.type = "file"; input.accept = "image/*"; input.setAttribute("aria-label", text);
  b.append(input); box.append(b, note);
  input.addEventListener("change", () => {
    const f = input.files?.[0], owner = lab;
    input.value = "";
    if (!f) return;
    const read = new FileReader(), img = new Image(); // a data address works in stricter frames than a blob one
    img.onload = async () => {
      await img.decode().catch(() => {});
      if (lab !== owner) return;
      note.textContent = "It stays on your device.";
      lab.photo?.(img, state);
      ink.tabIndex = 0;
      touch();
    };
    img.onerror = () => { note.textContent = "That file didn't open as a picture. Try a JPEG or PNG."; };
    read.onload = () => { img.src = String(read.result); };
    read.readAsDataURL(f);
  });
  return box;
}

function build(c: Control) {
  if (c.kind === "action") {
    const b = el("button", "act", c.label);
    b.type = "button";
    b.addEventListener("click", () => { lab.act?.(state, c.id); touch(); });
    if (c.id === "run") refresh.push(() => { b.textContent = state.run ? "Stop" : c.label; });
    return b;
  }
  if (c.kind === "photo") return photoButton(c.label);
  if (c.kind === "number") return numberBox(c);
  const box = el("div", "ctl");
  if (c.kind === "choice") {
    if (c.options.length <= 3 && c.options.join("").length + c.label.length < 42) box.classList.add("row");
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

ink.addEventListener("keydown", (e) => { if (lab.key?.(e.key, state, viewNow())) { e.preventDefault(); touch(); } });

// ---------- Claims ----------
const claimsPage = $("claims"), panelBox = document.querySelector<HTMLElement>(".panel")!;
let now: Claim | undefined;
const claimsTab = el("button", "", "Check a claim");
claimsTab.type = "button";
claimsTab.addEventListener("click", openClaims);
$("tabs").append(claimsTab);
const openClaim = (c: Claim) => open(find(c.lab)!, c);
{
  const own = el("button", "own", "Check your own photo"), head = el("header"), words = el("div"), page = el("div");
  own.type = "button";
  own.addEventListener("click", () => open(check));
  words.append(el("h1", "", "Check a claim"), el("p", "", "Pick something you've heard. The simulation opens already set up to test it, on a round Earth and a flat one."));
  head.append(words, own);
  page.append(head);
  for (const topic of new Set(CLAIMS.map((c) => c.topic))) {
    const s = el("section"), list = el("ul");
    for (const c of CLAIMS.filter((c) => c.topic === topic)) {
      const li = el("li"), b = el("button");
      b.type = "button";
      b.append(el("b", "", `“${c.says}”`), el("span", "", c.test));
      b.addEventListener("click", () => openClaim(c));
      li.append(b); list.append(li);
    }
    s.append(el("h2", "", topic), list); page.append(s);
  }
  claimsPage.append(page);
}
$("all").addEventListener("click", openClaims);
$("next").addEventListener("click", () => openClaim(CLAIMS[(CLAIMS.indexOf(now!) + 1) % CLAIMS.length]));

// ---------- Switching experiment ----------
const tabButtons = LABS.map((l) => {
  const b = el("button", "", l.tab);
  b.type = "button";
  b.addEventListener("click", () => open(l));
  $("tabs").append(b);
  return b;
});
function show(page: "claims" | "lab", tab: HTMLElement) {
  claimsPage.hidden = page !== "claims";
  view.hidden = panelBox.hidden = page === "claims";
  for (const b of [claimsTab, ...tabButtons]) b.setAttribute("aria-current", String(b === tab));
  tab.scrollIntoView({ block: "nearest", inline: "center" });
}
function openClaims() {
  show("claims", claimsTab);
  store.set("last", "claims");
}
/** Open an experiment from its tab, or set up for a claim. */
function open(l: Lab, claim?: Claim) {
  lab = l;
  state = claim ? { ...l.defaults, ...claim.set } : saved.get(l) ?? { ...l.defaults };
  if (claim) { mode = "split"; split = 0.5; } else saved.set(l, state);
  now = claim;
  const tab = tabButtons[LABS.indexOf(l)];
  show("lab", claim || !tab ? claimsTab : tab);
  store.set("last", claim || !tab ? "claims" : l.id);
  $("back").hidden = !claim;
  $("title").textContent = claim ? `“${claim.says}”` : l.title;
  $("lead").textContent = claim ? claim.answer : l.lead;
  refresh = [];
  // buttons go together at the top and number boxes sit side by side
  const acts = el("div", "acts"), nums = el("div", "nums"), out: HTMLElement[] = [];
  for (const c of l.controls) {
    const e = build(c), group = c.kind === "action" ? acts : c.kind === "number" ? nums : null;
    if (c.show) refresh.push(() => { e.hidden = !c.show!(state); });
    if (group) { group.append(e); if (!out.includes(group)) out.push(group); } else out.push(e);
  }
  if (l.controls[0].kind !== "photo" && acts.firstChild) { out.splice(out.indexOf(acts), 1); out.unshift(acts); }
  $("controls").replaceChildren(...out);
  const [g, f] = names();
  for (const [m, b] of modeButtons) b.textContent = m === "globe" ? g : m === "flat" ? f : "Split";
  $("m-globe").textContent = g; $("m-flat").textContent = f;
  $("notes").replaceChildren(...l.notes.map((n) => el("p", "", n)));
  $("hint").textContent = l.drag?.hint ?? "";
  $("hint").classList.remove("gone");
  view.classList.toggle("grab", !!l.drag);
  ink.tabIndex = -1;
  panelBox.scrollTop = 0;
  panel();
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
  const cutView = !lab.sideBySide && !lab.noWipe?.(state);
  modeButtons[1][1].textContent = cutView ? "Split" : "Both";
  wipe.hidden = mode !== "split" || !cutView;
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
  if (document.hidden || view.hidden) return;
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
if (store.get<string>("last", "") === "claims") { open(LABS[0]); openClaims(); }
else open(LABS.find((l) => l.id === store.get<string>("last", "")) ?? LABS[0]);
requestAnimationFrame(frame);

// For tests: open an experiment, change its settings and draw one frame.
declare global { interface Window { __lab: unknown } }
window.__lab = {
  ids: [...LABS, ...MORE].map((l) => l.id),
  hold() { stepping = true; },
  go(id: string, s: State = {}, m: Mode = "split", cut = 0.5, dt = 0) { open(find(id)!); Object.assign(state, s); mode = m; split = cut; dirty = true; step(dt); return renderer?.loading; },
  get state() { return state; }, get quality() { return quality; }, set quality(q: number) { quality = q; },
};
