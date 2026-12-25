import { type PointerEvent, useEffect, useRef, useState } from "react";
import { engine, useEngine } from "../engine";
import type { Control } from "../labs/types";

const H = 190, T = 12, B = H - 24, R = 6, N = 120;
const plain = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-GB") : String(Number(v.toPrecision(3))));

/** The two predictions as lines. Point at it to read values; drag to move the simulation there. */
export function Graph() {
  const { lab, state, names } = useEngine(), p = lab.plot(state);
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(330), [at, setAt] = useState<number | null>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect(); }, []);
  const yText = p.y.fmt ?? plain, xText = p.x.fmt ?? ((v: number) => v.toLocaleString("en-GB"));
  const L = 14 + Math.max(...p.y.ticks.map((t) => yText(t).length)) * 6.6;
  const lx = (v: number) => (p.x.log ? Math.log(v) : v), x0 = lx(p.x.min), x1 = lx(p.x.max);
  const X = (v: number) => L + ((lx(v) - x0) / (x1 - x0)) * (w - R - L), Y = (v: number) => B - ((v - p.y.min) / (p.y.max - p.y.min)) * (B - T);
  const inv = (px: number) => { const u = x0 + Math.max(0, Math.min(1, (px - L) / (w - R - L))) * (x1 - x0); return p.x.log ? Math.exp(u) : u; };
  const path = (f: (x: number) => number) => {
    let d = "", pen = false;
    for (let i = 0; i <= N; i++) {
      const u = x0 + ((x1 - x0) * i) / N, x = p.x.log ? Math.exp(u) : u, y = f(x);
      if (!Number.isFinite(y)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${X(x).toFixed(1)} ${Math.max(-500, Math.min(900, Y(y))).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const lines = [["flat", p.flat, names[1]], ["globe", p.globe, names[0]]] as const;
  const range = p.scrub && lab.controls.find((c): c is Extract<Control, { kind: "range" | "number" }> => (c.kind === "range" || c.kind === "number") && c.id === p.scrub![0]);
  const scrub = (e: PointerEvent) => {
    const x = inv(e.clientX - box.current!.getBoundingClientRect().left);
    setAt(x);
    if (!range || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const base = range.kind === "number" ? range.base : 1;
    engine.set(range.id, Math.max(range.min * base, Math.min(range.max * base, x * p.scrub![1])));
  };
  const now = p.now === undefined ? undefined : Math.max(p.x.min, Math.min(p.x.max, p.now)), show = at ?? now;
  return (
    <figure className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <figcaption className="flex items-baseline justify-between gap-3 px-1 text-[13px]">
        <span className="font-medium text-muted-foreground">{p.y.label}</span>
        <span className="flex gap-3">{[...lines].reverse().map(([k, f, n]) => f && <span key={k} className="flex items-center gap-1.5 font-medium"><i className="h-[3px] w-3.5 rounded-full" style={{ background: `var(--${k})` }} />{n}</span>)}</span>
      </figcaption>
      <div ref={box} className="relative touch-pan-y select-none" style={{ cursor: range ? "ew-resize" : "crosshair" }}
        onPointerDown={(e) => { if (range) { e.currentTarget.setPointerCapture(e.pointerId); engine.hold(true); } scrub(e); }} onPointerMove={scrub} onPointerLeave={() => setAt(null)}
        onLostPointerCapture={() => { engine.hold(false); setAt(null); }}>
        <svg width={w} height={H} role="img" aria-label={`Graph of ${p.y.label.toLowerCase()} against ${p.x.label.toLowerCase()}, comparing ${names[0]} and ${names[1]}`} className="block overflow-visible">
          <defs>
            {["globe", "flat"].map((k) => <linearGradient key={k} id={`fill-${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={`var(--${k})`} stopOpacity="0.22" /><stop offset="1" stopColor={`var(--${k})`} stopOpacity="0" /></linearGradient>)}
            <clipPath id="plot-area"><rect x={L} y={T - 3} width={Math.max(0, w - R - L)} height={B - T + 6} /></clipPath>
          </defs>
          <g fontSize="11.5" fill="var(--muted-foreground)" stroke="none">
            {p.y.ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={Y(t)} y2={Y(t)} stroke="var(--border)" /><text x={L - 7} y={Y(t) + 4} textAnchor="end">{yText(t)}</text></g>)}
            {p.x.ticks.map((t) => <text key={t} x={Math.min(X(t), w - R)} y={H - 6} textAnchor={X(t) > w - 24 ? "end" : X(t) < L + 10 ? "start" : "middle"}>{xText(t)}</text>)}
            {p.lines?.map((l) => <g key={l.name}><line x1={L} x2={w - R} y1={Y(l.y)} y2={Y(l.y)} stroke="var(--muted-foreground)" strokeDasharray="3 4" /><text x={L + 6} y={Y(l.y) + 14}>{l.name}</text></g>)}
          </g>
          <g clipPath="url(#plot-area)">
            {lines.map(([k, f]) => {
              if (!f) return null;
              const d = path(f);
              return <g key={k}>{d.lastIndexOf("M") === 0 && <path d={`${d}L${w - R} ${B}L${L} ${B}Z`} fill={`url(#fill-${k})`} />}<path d={d} fill="none" stroke={`var(--${k})`} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /></g>;
            })}
            {show !== undefined && <line x1={X(show)} x2={X(show)} y1={T} y2={B} stroke="var(--foreground)" strokeOpacity="0.45" />}
          </g>
          {show !== undefined && lines.map(([k, f]) => { const y = f?.(show); return y !== undefined && Number.isFinite(y) && Y(y) > T - 8 && <circle key={k} cx={X(show)} cy={Y(y)} r="5.5" fill={`var(--${k})`} stroke="var(--card)" strokeWidth="2.5" />; })}
          {p.points?.map((q) => <g key={q.name}><circle cx={X(q.x)} cy={Y(q.y)} r={q.on ? 6 : 4} fill={q.on ? "var(--foreground)" : "var(--card)"} stroke="var(--foreground)" strokeWidth="2" />{q.on && <text x={Math.max(X(q.x) - 11, L + q.name.length * 6.8)} y={Y(q.y) - 9} textAnchor="end" fontSize="12.5" fontWeight="650" fill="var(--foreground)">{q.name}</text>}</g>)}
        </svg>
        {at !== null && lines.some(([, f]) => f) && (
          <div className="pointer-events-none absolute top-0 z-10 grid gap-0.5 rounded-xl bg-primary px-3 py-2 text-xs font-medium tabular-nums text-primary-foreground shadow-lg" style={X(at) > w / 2 ? { right: w - X(at) + 12 } : { left: X(at) + 12 }}>
            <span className="opacity-70">{p.x.fmt ? xText(at) : `${plain(at)}`} <span>{p.x.label.toLowerCase()}</span></span>
            {[...lines].reverse().map(([k, f, n]) => { const y = f?.(at); return y !== undefined && <span key={k}>{n}: {Number.isFinite(y) ? (p.y.fmt ?? plain)(y) : "none"}</span>; })}
          </div>
        )}
      </div>
      <p className="px-1 text-right text-[13px] text-muted-foreground">{p.x.label}{range ? ". Drag the graph to move." : ""}</p>
    </figure>
  );
}
