import type { Plot } from "./labs/types";

const C = { ink: "#14242b", soft: "#4c5f67", rule: "#ccd5d8", globe: "#0f5f9e", flat: "#a8480a" };

export function drawPlot(cv: HTMLCanvasElement, p: Plot, names: [string, string]) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
  if (!w) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const L = 34, R = w - 8, T = 24, B = h - 34;
  const lx = (v: number) => (p.x.log ? Math.log(v) : v);
  const X = (v: number) => L + ((lx(v) - lx(p.x.min)) / (lx(p.x.max) - lx(p.x.min))) * (R - L);
  const Y = (v: number) => B - ((v - p.y.min) / (p.y.max - p.y.min)) * (B - T);
  const font = (s = 11.5, k = 480) => { g.font = `${k} ${s}px Archivo, system-ui, sans-serif`; };
  g.textBaseline = "middle";
  font();
  g.lineWidth = 1;
  for (const t of p.y.ticks) {
    g.strokeStyle = C.rule; g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(R, Y(t)); g.stroke();
    g.fillStyle = C.soft; g.textAlign = "right"; g.fillText(p.y.fmt?.(t) ?? String(t), L - 5, Y(t));
  }
  g.strokeStyle = C.soft; g.beginPath(); g.moveTo(L, B); g.lineTo(R, B); g.stroke();
  for (const t of p.x.ticks) {
    g.beginPath(); g.moveTo(X(t), B); g.lineTo(X(t), B + 4); g.stroke();
    g.textAlign = X(t) > R - 14 ? "right" : X(t) < L + 8 ? "left" : "center"; g.fillStyle = C.soft;
    g.fillText(p.x.fmt?.(t) ?? t.toLocaleString("en-GB"), Math.min(X(t), R), B + 13);
  }
  g.textAlign = "right"; g.fillText(p.x.label, R, h - 6);
  g.textAlign = "left"; g.fillText(p.y.label, 0, 8);
  // key, on the same line as the axis name
  font(12, 640);
  let kx = R;
  for (const [n, c] of [[names[1], C.flat], [names[0], C.globe]]) {
    g.textAlign = "right"; g.fillStyle = c; g.fillText(n, kx, 8); kx -= g.measureText(n).width + 5;
    g.fillRect(kx - 12, 7, 12, 2.5); kx -= 24;
  }
  for (const l of p.lines ?? []) {
    g.strokeStyle = C.soft; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(L, Y(l.y)); g.lineTo(R, Y(l.y)); g.stroke(); g.setLineDash([]);
    font(11); g.fillStyle = C.soft; g.textAlign = "left"; g.fillText(l.name, L + 4, Y(l.y) + 8);
  }
  g.save(); g.beginPath(); g.rect(L, T - 3, R - L, B - T + 6); g.clip();
  for (const [f, c] of [[p.flat, C.flat], [p.globe, C.globe]] as const) {
    if (!f) continue;
    g.strokeStyle = c; g.lineWidth = 2.25; g.lineJoin = "round"; g.beginPath();
    let pen = false;
    for (let i = 0; i <= 120; i++) {
      const u = lx(p.x.min) + ((lx(p.x.max) - lx(p.x.min)) * i) / 120, x = p.x.log ? Math.exp(u) : u, y = f(x);
      if (!Number.isFinite(y)) { pen = false; continue; }
      if (pen) g.lineTo(X(x), Y(y)); else g.moveTo(X(x), Y(y));
      pen = true;
    }
    g.stroke();
  }
  if (p.now !== undefined) {
    const x = Math.max(p.x.min, Math.min(p.x.max, p.now));
    g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(x), T); g.lineTo(X(x), B); g.stroke();
    for (const [f, c] of [[p.flat, C.flat], [p.globe, C.globe]] as const) {
      const y = f?.(x); if (y === undefined || !Number.isFinite(y)) continue;
      g.fillStyle = "#e6ebeb"; g.beginPath(); g.arc(X(x), Y(y), 6, 0, 7); g.fill();
      g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), 4, 0, 7); g.fill();
    }
  }
  g.restore();
  for (const q of p.points ?? []) {
    g.beginPath(); g.arc(X(q.x), Y(q.y), q.on ? 5.5 : 4, 0, 7);
    g.fillStyle = q.on ? C.ink : "#e6ebeb"; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 1.75; g.stroke();
    if (q.on) { font(12, 640); g.fillStyle = C.ink; g.textAlign = "right"; g.fillText(q.name, Math.max(X(q.x) - 9, L + g.measureText(q.name).width + 2), Y(q.y) - 11); }
  }
}
