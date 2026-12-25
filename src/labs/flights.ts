import { basis, flatBasis, flatPoint, flatPx, frag, globePx, lensF, lensG, shift, turning } from "./sun";
import { along, clamp, flatKm, globeKm, type LatLon } from "../physics";
import { label, num, tag, ticks, type Lab, type State, type V3 } from "./types";

const CRUISE = 900;
const SYD: LatLon = [-33.946, 151.177], SCL: LatLon = [-33.393, -70.786], JNB: LatLon = [-26.134, 28.242], LHR: LatLon = [51.47, -0.454], JFK: LatLon = [40.64, -73.779];
interface Route { name: string; a: LatLon; b: LatLon; from: string; to: string; hours: number; turn: number }
// Hours are timetabled, gate to gate.
const ROUTES: Route[] = [
  { name: "Sydney to Santiago", a: SYD, b: SCL, from: "Sydney", to: "Santiago", hours: 12.5, turn: 122 },
  { name: "Sydney to Johannesburg", a: SYD, b: JNB, from: "Sydney", to: "Johannesburg", hours: 14.5, turn: 178 },
  { name: "New York to London", a: JFK, b: LHR, from: "New York", to: "London", hours: 7, turn: 52 },
];
const R = (s: State) => ROUTES[s.route];
const face = (s: State) => { const m = along(R(s).a, R(s).b, 0.5); s.vlat = clamp((Math.asin(m[2]) * 180) / Math.PI, -58, 58); s.vlon = (Math.atan2(m[1], m[0]) * 180) / Math.PI; s.turn = R(s).turn; };
const start = (route: number) => { const s: State = { route, t: ROUTES[route].hours, run: 0, vlat: 0, vlon: 0, turn: 0 }; face(s); return s; };
const hm = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };
const flatAt = (r: Route, f: number): V3 => { const a = flatPoint(...r.a), b = flatPoint(...r.b); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0.004]; };

export const flights: Lab = {
  id: "flights",
  tab: "Flights",
  title: "Fly a real route on both maps",
  lead: "Both planes leave together and fly at the same speed. The globe's arrives on time.",
  sideBySide: true,
  models: ["Globe", "Flat map"],
  defaults: start(0),
  controls: [
    { kind: "choice", id: "route", label: "Route", options: ROUTES.map((r, i) => [r.name, i]) },
    { kind: "action", id: "run", label: "Fly it" },
    { kind: "range", id: "t", label: "Time since take-off", min: 0, max: 30, step: 0.05, fmt: hm },
  ],
  frag,
  textures: ["uDay", "uNight", "uClouds"],
  uniforms(s, v) {
    const o = basis(clamp(s.vlat + 22, -89, 89), s.vlon - 28)[2]; // daylight over whatever is facing us
    return { uG: basis(s.vlat, s.vlon).flat(), uFm: flatBasis(s).flat(), uFg: lensG(v), uFf: lensF(v), uShift: shift(v), uSun: o, uFsun: [0, 0, 40] };
  },
  overlay(g, s, v) {
    const r = R(s), dG = globeKm(r.a, r.b), dF = flatKm(r.a, r.b), speed = dG / r.hours;
    const path = (at: (f: number) => [number, number, boolean], done: number, m: "globe" | "flat", late: string) => {
      const draw = (from: number, to: number, color: string, w: number, dash: number[]) => {
        g.setLineDash(dash); g.lineJoin = "round";
        for (const [c, lw] of [["rgba(8,16,20,.5)", w + 2], [color, w]] as const) {
          g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); let pen = false;
          for (let i = 0; i <= 80; i++) { const [x, y, ok] = at(from + ((to - from) * i) / 80); if (ok) { if (pen) g.lineTo(x, y); else g.moveTo(x, y); } pen = ok; }
          g.stroke();
        }
        g.setLineDash([]);
      };
      draw(0, 1, "rgba(255,255,255,.85)", 1.5, [5, 5]);
      if (done > 0.001) draw(0, done, m === "globe" ? "#8fd0ff" : "#ffb56b", 3, []);
      const a = at(0), b = at(1), flip = a[0] > b[0], narrow = v.w < 560;
      for (const [p, n, left] of [[a, r.from, !flip], [b, r.to, flip]] as const) if (p[2]) {
        g.fillStyle = "#fff"; g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fill();
        const w = 90, edge = left ? p[0] < w : p[0] > v.w - w;
        label(g, n, p[0] + (narrow || edge ? 0 : left ? -10 : 10), p[1] + (narrow || edge ? 16 : 0), { align: narrow || edge ? "center" : left ? "right" : "left", size: narrow ? 12 : 13 });
      }
      const p = at(done), q = at(Math.min(1, done + 0.02)), o = at(Math.max(0, done - 0.02));
      if (p[2]) {
        g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(q[1] - o[1], q[0] - o[0])); g.scale(0.95, 0.95);
        g.beginPath(); // a plan view of an airliner, nose to the right
        for (const [x, y] of [[13, 0], [10, 1.8], [4, 2], [-3, 12], [-6, 12], [-3, 2], [-9, 1.6], [-12, 5], [-14, 5], [-12, 0], [-14, -5], [-12, -5], [-9, -1.6], [-3, -2], [-6, -12], [-3, -12], [4, -2], [10, -1.8]]) g.lineTo(x, y);
        g.closePath(); g.fillStyle = "#fff"; g.strokeStyle = "#0b1519"; g.lineWidth = 1.5; g.stroke(); g.fill(); g.restore();
        tag(g, late, p[0], p[1] + (p[1] > v.h - 130 ? -28 : 30), m, "center", 13);
      }
    };
    const dg = Math.min(1, (s.t * speed) / dG), df = Math.min(1, (s.t * speed) / dF), left = dF * (1 - df);
    if (v.mode !== "flat") path((f) => { const p = along(r.a, r.b, f); return globePx(p.map((n) => n * 1.004) as V3, s, v); }, dg, "globe", dg >= 1 ? "Landed" : `${num(dG * (1 - dg))} km to go`);
    if (v.mode !== "globe") path((f) => [...flatPx(flatAt(r, f), s, v), true], df, "flat", df >= 1 ? "Landed" : `${num(left)} km to go`);
  },
  onSet(s, id) { if (id === "route") { face(s); s.t = R(s).hours; s.run = 0; } if (id === "t") s.run = 0; },
  act(s) { if (s.run) s.run = 0; else { s.t = 0; s.run = 1; } },
  tick(s, dt) { if (!s.run) return false; s.t = Math.min(R(s).hours, s.t + dt * R(s).hours / 7); if (s.t >= R(s).hours) s.run = 0; return true; },
  drag: turning,
  readings(s) {
    const r = R(s), a = globeKm(r.a, r.b), b = flatKm(r.a, r.b);
    return [
      ["Shortest distance", `${num(a)} km`, `${num(b)} km`],
      [`Average speed to do it in ${hm(r.hours)}`, `${num(a / r.hours)} km/h`, `${num(b / r.hours)} km/h`],
      [`Time at an airliner's ${CRUISE} km/h`, hm(a / CRUISE), hm(b / CRUISE)],
    ];
  },
  plot(s) {
    const r = R(s), a = globeKm(r.a, r.b), b = flatKm(r.a, r.b), v = a / r.hours, X = Math.max(r.hours * 1.15, Math.min(30, (b / v) * 1.05));
    return {
      x: { label: "Hours since take-off", min: 0, max: X, ticks: ticks(X) }, y: { label: "Thousand km to go", min: 0, max: Math.max(a, b) / 950, ticks: ticks(Math.max(a, b) / 950, 3) },
      globe: (x) => Math.max(0, a - v * x) / 1000, flat: (x) => Math.max(0, b - v * x) / 1000, now: Math.min(s.t, X), scrub: ["t", 1],
    };
  },
  notes: [
    "Qantas flight QF27 is timetabled at 12 hours 30 minutes from Sydney to Santiago, and usually takes about 12. On the common flat map the trip is 25,700 km, which would need an average of more than 2,000 km/h. That's nearly twice the speed of sound where airliners fly. The plane is a Boeing 787, which cruises at about 900 km/h.",
    "The route to Johannesburg is slower than the distance suggests because it flies into strong westerly winds. Coming back with them is hours quicker. The wind can explain a difference like that, but not a doubling of the distance.",
    "New York to London is here as a fair comparison. In the north the flat map stretches distances much less, so that route nearly works on both. The southern ones are the real test, and those flights run every week.",
    "A different flat map could fix one of these routes, but only by breaking others. No flat map can keep all the distances between four cities spread around the world.",
  ],
};
