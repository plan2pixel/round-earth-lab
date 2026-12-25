import type { TexName, Uniforms } from "../gl";
export type { V3 } from "../physics";

export type State = Record<string, number>;
export type Mode = "globe" | "split" | "flat";
export interface View { w: number; h: number; split: number; mode: Mode; mix: number } // mix: 1 on the globe alone, 0.5 on both, 0 on the flat Earth

export type Control = Shown & (
  | { kind: "range"; id: string; label: string; min: number; max: number; step?: number; log?: boolean; fmt: (v: number) => string; marks?: [string, number][] }
  | { kind: "choice"; id: string; label: string; options: [string, number][] }
  | { kind: "action"; id: string; label: string }
  | { kind: "number"; id: string; label: string; unit: string; min: number; max: number; base: number; per?: [string, number] } // base: state value of one unit. per: the same for the unit used when state.imperial is set
  | { kind: "photo"; label: string }
);
type Shown = { show?: (s: State) => boolean };

export interface Plot {
  x: { label: string; min: number; max: number; ticks: number[]; log?: boolean; fmt?: (v: number) => string };
  y: { label: string; min: number; max: number; ticks: number[]; fmt?: (v: number) => string };
  globe?: (x: number) => number;
  flat?: (x: number) => number;
  points?: { x: number; y: number; name: string; on?: boolean }[];
  now?: number;
  scrub?: [string, number]; // the setting that dragging on the graph changes, and how many of its units one x unit is
  lines?: { y: number; name: string }[];
}

export interface Lab {
  id: string;
  tab: string;
  title: string;
  lead: string;
  models?: [string, string]; // names for the two halves, if not Globe and Flat
  sideBySide?: boolean; // draws two objects rather than one view cut in half
  detail?: number; // most pixels to draw, for the heavier views
  wheel?: string; // the setting that scrolling or pinching the picture changes
  wheelDoes?: string; // what that does, as in "Scroll to zoom"
  noWipe?(s: State): boolean; // hides the divider and model switch
  moving?: boolean; // keeps drawing while nothing is touched
  defaults: State;
  controls: Control[];
  frag: string;
  textures: TexName[];
  uniforms(s: State, v: View): Uniforms;
  overlay(g: CanvasRenderingContext2D, s: State, v: View): void;
  readings(s: State): [string, string, string][];
  plot(s: State): Plot;
  notes: string[];
  onSet?(s: State, id: string): void;
  act?(s: State, id: string): void;
  tick?(s: State, dt: number): boolean; // true while an animation is running
  drag?: { down?(x: number, y: number, s: State, v: View): boolean; move(dx: number, dy: number, x: number, y: number, s: State, v: View): void; hint: string };
  key?(key: string, s: State, v: View): boolean; // arrow keys on the picture
  photo?(img: HTMLImageElement, s: State): void;
}

// ---------- Drawing on top of the picture ----------
export const INK = { globe: "#6cb8ff", flat: "#ffa45c", white: "#ffffff" };
export const deg = (v: number, dp = 2) => `${v.toFixed(dp)}°`;
export const num = (v: number, dp = 0) => v.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** Text with a soft dark edge so it reads on sky, cloud and sea. */
export function label(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: { color?: string; align?: CanvasTextAlign; size?: number; weight?: number } = {}) {
  g.font = `${o.weight ?? 560} ${o.size ?? 13}px Archivo, system-ui, sans-serif`;
  g.textAlign = o.align ?? "left";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 2.5;
  g.strokeStyle = "rgba(8,16,20,.5)";
  g.strokeText(s, x, y);
  g.fillStyle = o.color ?? INK.white;
  g.fillText(s, x, y);
}
/** A measurement in a small dark pill, with a dot in the colour of its model. x is the left, middle or right of it. */
export function tag(g: CanvasRenderingContext2D, s: string, x: number, y: number, model: "globe" | "flat" | "lost", align: CanvasTextAlign = "left", size = 13) {
  g.font = `600 ${Math.min(size, 14)}px Archivo, system-ui, sans-serif`;
  const w = g.measureText(s).width + 31, h = 28, max = g.canvas.width / g.getTransform().a - w - 8;
  const l = Math.max(8, Math.min(max, align === "center" ? x - w / 2 : align === "right" ? x - w : x));
  g.fillStyle = "rgba(14,17,20,.78)";
  g.beginPath(); g.roundRect(l, y - h / 2, w, h, h / 2); g.fill();
  g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1; g.stroke();
  g.fillStyle = { globe: "#6cb8ff", flat: "#ffa45c", lost: "#ff7a6b" }[model];
  g.beginPath(); g.arc(l + 13, y, 4, 0, 7); g.fill();
  g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle";
  g.fillText(s, l + 22, y + 0.5);
}
export function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color = INK.white, w = 1.5, dash: number[] = []) {
  g.lineCap = "butt";
  for (const [c, lw] of [["rgba(8,16,20,.3)", w + 1.5], [color, w]] as const) {
    g.setLineDash(dash);
    g.strokeStyle = c; g.lineWidth = lw;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  g.setLineDash([]);
}
/** Narrow windows need a wider lens. */
export const lens = (f: number, v: View) => f * Math.min(1, v.w / v.h / 1.25);

/** A height scale standing beside an object, with the part below the horizon dashed in red. */
export function ruler(g: CanvasRenderingContext2D, o: { x: number; y: (m: number) => number; top: number; hid: number; side: -1 | 1; fmt?: (m: number) => string; per?: number }) {
  const { x, y, top, side } = o, c = side < 0 ? INK.globe : INK.flat, per = o.per ?? 1, hid = Math.min(o.hid, top);
  const fmt = o.fmt ?? ((m: number) => `${m.toFixed(m < 10 ? 1 : 0)} m`);
  if (hid > 0.5) line(g, x, y(0), x, y(hid), "#ff7a6b", 3, [4, 4]);
  if (hid < top) line(g, x, y(hid), x, y(top), c, 2);
  const px = (y(0) - y(top)) / top, step = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000].find((n) => n * per * px > 20) ?? 10000;
  for (let m = 0; m * per <= top * 1.001; m += step) {
    const h = m * per, last = h + step * per > top * 1.001;
    line(g, x, y(h), x + side * 7, y(h), h < hid ? "#ff7a6b" : c, 1.5);
    label(g, last ? fmt(h).replace(/\.0(?= )/, "") : num(m), x + side * 12, y(h), { align: side < 0 ? "right" : "left", size: 12, color: h < hid ? "#ff9d92" : INK.white });
  }
  const text = hid >= top ? "all hidden" : hid > 0.5 ? `${fmt(hid)} hidden` : "nothing hidden";
  tag(g, text, x + side * 12, Math.min(y(0) + 24, g.canvas.height / g.getTransform().a - 78), hid > 0.5 ? "lost" : side < 0 ? "globe" : "flat", side < 0 ? "right" : "left");
}
/** Round numbers from zero to just under max. */
export function ticks(max: number, n = 4) {
  const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find((m) => m * p >= raw)! * p;
  return Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) => Number((i * step).toPrecision(6)));
}
