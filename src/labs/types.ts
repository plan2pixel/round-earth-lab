import type { TexName, Uniforms } from "../gl";

export type State = Record<string, number>;
export type Mode = "globe" | "split" | "flat";
export interface View { w: number; h: number; split: number; mode: Mode }

export type Control =
  | { kind: "range"; id: string; label: string; min: number; max: number; step?: number; log?: boolean; fmt: (v: number) => string; marks?: [string, number][] }
  | { kind: "choice"; id: string; label: string; options: [string, number][] }
  | { kind: "action"; id: string; label: string };

export interface Plot {
  x: { label: string; min: number; max: number; ticks: number[]; log?: boolean; fmt?: (v: number) => string };
  y: { label: string; min: number; max: number; ticks: number[]; fmt?: (v: number) => string };
  globe?: (x: number) => number;
  flat?: (x: number) => number;
  points?: { x: number; y: number; name: string; on?: boolean }[];
  now?: number;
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
}

// ---------- Drawing on top of the picture ----------
export const INK = { globe: "#8fd0ff", flat: "#ffb56b", white: "#ffffff" };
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
/** A measurement on a small paper tag, in the colour of its model. x is the left, middle or right of the tag. */
export function tag(g: CanvasRenderingContext2D, s: string, x: number, y: number, model: "globe" | "flat" | "lost", align: CanvasTextAlign = "left", size = 14) {
  g.font = `660 ${size}px Archivo, system-ui, sans-serif`;
  const w = g.measureText(s).width + 12, h = size + 9, max = g.canvas.width / g.getTransform().a - w - 6;
  const l = Math.max(6, Math.min(max, align === "center" ? x - w / 2 : align === "right" ? x - w : x));
  g.fillStyle = "rgba(243,246,246,.94)";
  g.beginPath(); g.roundRect(l, y - h / 2, w, h, 3); g.fill();
  g.fillStyle = { globe: "#0f5f9e", flat: "#a8480a", lost: "#b3261e" }[model];
  g.textAlign = "left"; g.textBaseline = "middle";
  g.fillText(s, l + 6, y + 0.5);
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
