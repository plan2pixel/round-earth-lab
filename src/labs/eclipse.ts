import { DEG, ECL, circleThrough, clamp, shadowCentre, type P2 } from "../physics";
import { INK, deg, label, line, type Lab, type State, type View } from "./types";

const SUN_R = (ECL.penumbra - ECL.umbra) / 2, EARTH_R = (ECL.penumbra + ECL.umbra) / 2;
const span = (s: State, v: View) => (s.wide ? 205 : 40) * Math.max(1, 1.02 / (v.w / v.h)); // arcminutes from top to bottom

/** Signed distance to the edge of the Earth's outline, seen from the Moon. Flat discs look squashed. */
function edge(x: number, y: number, flat: boolean, tilt: number) {
  if (!flat) return Math.hypot(x, y) - EARTH_R;
  const a = EARTH_R, b = Math.max(EARTH_R * Math.cos(tilt * DEG), 2);
  const k0 = Math.hypot(x / a, y / b), k1 = Math.hypot(x / (a * a), y / (b * b));
  return k1 < 1e-6 ? -b : (k0 * (k0 - 1)) / k1;
}
function sunlight(x: number, y: number, flat: boolean, tilt: number) {
  const q = clamp(edge(x, y, flat, tilt) / SUN_R, -1, 1);
  return 0.5 + (q * Math.sqrt(1 - q * q) + Math.asin(q)) / Math.PI;
}
function exposure(s: State, v: View) {
  const [cx, cy] = shadowCentre(s.t);
  let sum = 0, n = 0;
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const x = (i / 4.5) * ECL.moon, y = (j / 4.5) * ECL.moon;
    if (Math.hypot(x, y) > ECL.moon) continue;
    const cut = v.mode === "globe" ? 1 : v.mode === "flat" ? 0 : v.split;
    sum += sunlight(x - cx, y - cy, x / 40 + 0.5 > cut, s.tilt); n++;
  }
  return 1 / (0.0035 + (sum / n) ** 1.25);
}

const frag = `
uniform vec2 uC; uniform float uSpan,uTilt,uExp; uniform sampler2D uMoon;
const float RM=${ECL.moon.toFixed(2)},RS=${SUN_R.toFixed(3)},RE=${EARTH_R.toFixed(3)};
bool fl;
float edge(vec2 p){ if(!fl) return length(p)-RE; vec2 ab=vec2(RE,max(RE*cos(uTilt),2.)); float k0=length(p/ab),k1=length(p/(ab*ab)); return k1<1e-6?-ab.y:k0*(k0-1.)/k1; }
void main(){
  fl=flatSide(); vec2 q=screen()*uSpan; float r=length(q)/RM; vec3 col=vec3(.00002,.00003,.00005);
  vec2 cell=floor(q*1.7), fr=fract(q*1.7)-.5; float h=hash(cell);
  if(h>(uSpan>100.?.992:.965)){ vec2 o=vec2(fract(h*917.),fract(h*3571.))-.5; float px=uSpan/uRes.y*1.7; float m=fract(h*7919.); col+=vec3(1.,.95,.9)*.006*m*m*m*smoothstep(px*1.3+.02,0.,length(fr-o*.7)); }
  float aa=uSpan/uRes.y/RM; float disc=smoothstep(1.+aa,1.-aa,r);
  if(disc>0.){
    float z=sqrt(max(1.-r*r,0.)); vec2 n=q/RM; vec2 uv=vec2(atan(n.x,max(z,1e-3))/PI+.5,.5-asin(clamp(n.y,-1.,1.))/PI);
    float a=texture(uMoon,uv).r; a=pow(mix(a,.5,.16),1.35); a*=mix(.80,1.,pow(z,.35));
    float s=edge(q-uC), k=clamp(s/RS,-1.,1.); float sun=.5+(k*sqrt(1.-k*k)+asin(k))/PI;
    float dp=max(-s-RS,0.)/(RE-RS); // 0 at the edge of the full shadow, 1 at the middle
    vec3 red=mix(vec3(.0052,.0026,.0021),vec3(.0030,.00072,.00024),smoothstep(0.,.35,dp)); red=mix(red,vec3(.0013,.00026,.00008),smoothstep(.3,1.,dp)); red*=smoothstep(RS*1.2,-RS,s);
    vec3 moon=a*(vec3(1.,.97,.92)*sun*1.05+red*1.15); col=mix(col,moon,disc);
  }
  put(col*uExp*.72);
}`;

const toPx = (x: number, y: number, s: State, v: View): P2 => [v.w / 2 + (x / span(s, v)) * v.h, v.h / 2 - (y / span(s, v)) * v.h];
const useFlat = (v: View) => v.mode === "flat";

/** Three points where the shadow's edge crosses the Moon's face, spread as widely as they will go. */
function snap(s: State, flat: boolean) {
  const [cx, cy] = shadowCentre(s.t), pts: P2[] = [];
  const isEdge = (x: number, y: number) => edge(x - cx, y - cy, flat, s.tilt) + SUN_R;
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * Math.PI * 2;
    // walk out from the middle of the shadow and stop at its edge
    let lo = 0, hi = 200;
    for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2; if (isEdge(cx + Math.cos(a) * m, cy + Math.sin(a) * m) < 0) lo = m; else hi = m; }
    const x = cx + Math.cos(a) * lo, y = cy + Math.sin(a) * lo;
    if (lo > 0.5 && Math.hypot(x, y) < ECL.moon * 0.97) pts.push([x, y]);
  }
  if (pts.length < 6) { s.fit = 0; return; }
  // put the points in order along the edge: start after the biggest gap
  let gap = 0, at = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > gap) { gap = d; at = i + 1; } });
  const o = [...pts.slice(at), ...pts.slice(0, at)];
  [o[0], o[o.length >> 1], o[o.length - 1]].forEach((p, i) => { s[`x${i}`] = p[0]; s[`y${i}`] = p[1]; });
  s.fit = 1;
}
const fitted = (s: State) => (s.fit ? circleThrough([s.x0, s.y0], [s.x1, s.y1], [s.x2, s.y2]) : null);
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")} UTC`;
let held = -1;

export const eclipse: Lab = {
  id: "eclipse",
  tab: "Eclipse",
  title: "Size the Earth from its shadow",
  lead: "The total lunar eclipse of 14 March 2025, with its real timing and size. Put three markers on the edge of the shadow, and the circle through them gives the size of the Earth.",
  models: ["Globe", "Flat disc"],
  defaults: { t: 486, wide: 0, tilt: 50, run: 0, fit: 0, x0: 0, y0: 0, x1: 0, y1: 0, x2: 0, y2: 0, auto: 1, flatfit: 0 },
  controls: [
    { kind: "range", id: "t", label: "Time", min: 237, max: 600, step: 0.5, fmt: clock, marks: [["Partial", 346], ["Deepest", 418.8], ["Leaving", 486]] },
    { kind: "choice", id: "wide", label: "View", options: [["Telescope", 0], ["Whole shadow", 1]] },
    { kind: "range", id: "tilt", label: "Flat disc's tilt to the Sun", min: 0, max: 85, step: 1, fmt: (v) => `${v}°` },
    { kind: "action", id: "run", label: "Play the eclipse" },
    { kind: "action", id: "snap", label: "Reset markers" },
  ],
  frag,
  textures: ["uMoon"],
  uniforms: (s, v) => ({ uC: shadowCentre(s.t), uSpan: span(s, v), uTilt: s.tilt * DEG, uExp: exposure(s, v) }),
  overlay(g, s, v) {
    if (s.auto) { s.flatfit = useFlat(v) ? 1 : 0; snap(s, useFlat(v)); }
    const c = fitted(s), ppa = v.h / span(s, v), col = s.flatfit ? INK.flat : INK.globe;
    if (s.wide) {
      const [x, y] = toPx(...shadowCentre(s.t), s, v);
      g.lineWidth = 1.5; g.setLineDash([6, 5]);
      const flat = useFlat(v), sq = flat ? Math.max(Math.cos(s.tilt * DEG), 0.04) : 1;
      for (const [r, cc] of [[ECL.umbra, flat ? INK.flat : INK.globe], [ECL.penumbra, "rgba(255,255,255,.4)"]] as const) {
        const ry = flat ? Math.max(1, EARTH_R * sq + (r - EARTH_R)) : r;
        g.strokeStyle = cc; g.beginPath(); g.ellipse(x, y, r * ppa, ry * ppa, 0, 0, Math.PI * 2); g.stroke();
      }
      g.setLineDash([]);
      label(g, "Full shadow", x, y, { align: "center", color: col });
    }
    if (c && Math.abs(c.r) < 400) {
      const [x, y] = toPx(c.x, c.y, s, v);
      g.strokeStyle = col; g.lineWidth = 1.75; g.setLineDash([8, 6]);
      g.beginPath(); g.arc(x, y, c.r * ppa, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    if (s.fit && !s.wide) for (let i = 0; i < 3; i++) {
      const [x, y] = toPx(s[`x${i}`], s[`y${i}`], s, v);
      g.lineWidth = 3.5; g.strokeStyle = "rgba(8,16,20,.6)"; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke();
      g.lineWidth = 2; g.strokeStyle = "#fff"; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke();
      line(g, x - 4, y, x + 4, y, "#fff", 1); line(g, x, y - 4, x, y + 4, "#fff", 1);
    }
    label(g, `14 March 2025, ${clock(s.t)}`, 14, 22, { weight: 600 });
    if (!s.fit) label(g, "The shadow's edge isn't on the Moon at this moment", 14, 44);
  },
  onSet(s, id) { if (id === "t" || id === "tilt") s.auto = 1; if (id === "t") s.run = 0; },
  act(s, id) { if (id === "snap") s.auto = 1; else { s.run = s.run ? 0 : 1; if (s.t > 595) s.t = 237; } },
  tick(s, dt) { if (!s.run) return false; s.t += dt * 16; s.auto = 1; if (s.t >= 600) { s.t = 600; s.run = 0; } return true; },
  drag: {
    hint: "Drag the markers",
    down(x, y, s, v) {
      held = -1;
      if (!s.fit || s.wide) return false;
      let best = 30;
      for (let i = 0; i < 3; i++) { const p = toPx(s[`x${i}`], s[`y${i}`], s, v), d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; held = i; } }
      return held >= 0;
    },
    move(_dx, _dy, x, y, s, v) {
      if (held < 0) return;
      s.auto = 0; s.run = 0;
      s[`x${held}`] = ((x - v.w / 2) / v.h) * span(s, v);
      s[`y${held}`] = ((v.h / 2 - y) / v.h) * span(s, v);
    },
  },
  readings(s) {
    const g = { ...s }, f = { ...s };
    if (s.auto || s.flatfit) snap(g, false);
    if (s.auto || !s.flatfit) snap(f, true);
    const size = (q: State) => { const c = fitted(q); return c ? c.r / ECL.moon : null; };
    const a = size(g), b = size(f), show = (v: number | null) => (v === null ? "no edge" : v > 20 ? "almost straight" : `${v.toFixed(2)} Moons`);
    return [
      ["Shadow width, from the circle", show(a), show(b)],
      ["Earth's width, adding one Moon", a === null ? "no edge" : `${(a + 1).toFixed(2)} Moons`, b === null ? "no edge" : b > 20 ? "no answer" : `${(b + 1).toFixed(2)} Moons`],
      ["Shape of the shadow", "always a circle", s.tilt < 5 ? "circle" : `oval, ${deg(s.tilt, 0)} tilt`],
    ];
  },
  plot(s) {
    const at = (flat: boolean) => (t: number) => { const q = { ...s, t: t * 60 }; snap(q, flat); const c = fitted(q); return c ? Math.min(c.r / ECL.moon, 99) : NaN; };
    return {
      x: { label: "Time, UTC", min: 5, max: 9, ticks: [5, 6, 7, 8, 9], fmt: (v) => `${v}:00` },
      y: { label: "Shadow width in Moons", min: 0, max: 8, ticks: [0, 2, 4, 6, 8] },
      globe: at(false), flat: at(true), now: s.t / 60,
    };
  },
  notes: [
    "The shadow at the Moon is a little narrower than the Earth itself, by about one Moon's width, because the Sun is wider than the Earth and its light creeps in round the edges. Add that back and you get about 3.7 Moons. The accepted figure is 3.67. Aristarchus tried the same method over 2,200 years ago.",
    "A flat disc can throw a round shadow, but only when it faces the Sun squarely. At any other angle the shadow is an oval, and the size you measure drifts through the eclipse, as the graph shows. Eclipses have been seen with the Sun and Moon at every angle to the ground, and the edge has been part of a circle every time. A ball is the only shape that does that from every direction.",
    "The red is real: it's sunlight bent through the ring of air round the Earth. The camera's exposure rises as the Moon darkens, as it would in a photograph. Times and sizes follow the published figures for this eclipse. The Moon's face is a mosaic from the Clementine spacecraft.",
  ],
};
