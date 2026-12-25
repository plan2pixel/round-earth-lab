import { DEG, SPIN, clamp, polarisFlat, starFlat, starGlobe } from "../physics";
import { STARS } from "../stars-data";
import { INK, deg, label, line, tag, type Lab, type State, type V3, type View } from "./types";

// ---------- The real sky ----------
const raw = Uint8Array.from(atob(STARS), (c) => c.charCodeAt(0)), dv = new DataView(raw.buffer);
const tint = (bv: number) => (bv < 0 ? "170,195,255" : bv < 0.35 ? "215,226,255" : bv < 0.75 ? "255,248,232" : bv < 1.2 ? "255,220,172" : "255,190,130");
const SKY = Array.from({ length: raw.length / 6 }, (_, i) => ({
  ra: (dv.getInt16(i * 6, true) / 32767) * 180, dec: (dv.getInt16(i * 6 + 2, true) / 32767) * 90, mag: raw[i * 6 + 4] / 32 - 2, rgb: tint(raw[i * 6 + 5] / 90 - 0.5),
}));

const lens = (v: View) => 0.80 * Math.min(1, v.w / v.h / 1.05);
const tiltOf = (s: State, v: View) => { const half = Math.atan(0.5 / lens(v)) / DEG; return clamp(Math.abs(s.lat) * 0.72, half - 9, 58); };
/** Where a direction lands on the screen, or null behind the camera. */
function project(d: V3, s: State, v: View): [number, number] | null {
  const a = s.face * DEG, p = tiltOf(s, v) * DEG, x = d[0] * Math.cos(a) - d[1] * Math.sin(a), z = d[0] * Math.sin(a) + d[1] * Math.cos(a), y = d[2];
  const Y = y * Math.cos(p) - z * Math.sin(p), Z = z * Math.cos(p) + y * Math.sin(p);
  return Z < 0.12 ? null : [v.w / 2 + ((lens(v) * x) / Z) * v.h, v.h / 2 - ((lens(v) * Y) / Z) * v.h];
}

const frag = `
uniform float uFace;
void main(){
  vec2 p=screen(); vec3 d=camRay(p); float e=asin(d.y), a=atan(d.x,d.z)+uFace;
  vec3 col=mix(vec3(.020,.026,.036),vec3(.0022,.0036,.0085),smoothstep(-.02,.75,e));
  float h=.030+.055*n2(vec2(a*3.+20.,4.5))+.018*n2(vec2(a*13.+9.,8.5)); float t=.010*n2(vec2(a*90.,2.5))*n2(vec2(a*21.,6.5))+.004*n2(vec2(a*260.,1.5));
  float g=smoothstep(.0015,-.0015,e-h-t); vec3 land=vec3(.0022,.0026,.0030)+vec3(.006,.007,.007)*smoothstep(.0,-.5,e)*fbm(vec2(a*30.,30./max(-e+.12,.05)));
  col=mix(col,land,g); put(col*1.6);
}`;
const SIDES: [string, number][] = [["North", 0], ["South", 180], ["East", 90], ["West", 270]];

export const stars: Lab = {
  id: "stars",
  tab: "Stars",
  title: "Leave the shutter open and watch the stars turn",
  lead: "Two thousand real stars, photographed with a long exposure. Look north, then south, from different places.",
  defaults: { lat: -34, face: 180, h: 2.5, run: 0 },
  controls: [
    { kind: "action", id: "run", label: "Open the shutter" },
    { kind: "choice", id: "face", label: "Look", options: SIDES },
    { kind: "range", id: "h", label: "Exposure", min: 0, max: 8, step: 0.05, fmt: (v) => `${Math.floor(v + 1e-6)} h ${String(Math.round(((v + 1e-6) % 1) * 60)).padStart(2, "0")} min` },
    { kind: "range", id: "lat", label: "Latitude", min: -65, max: 65, step: 1, fmt: (v) => (v ? `${Math.abs(v)}° ${v < 0 ? "south" : "north"}` : "0°"), marks: [["London", 51], ["Quito", 0], ["Sydney", -34]] },
  ],
  frag,
  textures: [],
  uniforms: (s, v) => ({ uF: lens(v), uPitch: tiltOf(s, v) * DEG, uFace: s.face * DEG }),
  overlay(g, s, v) {
    const cut = v.mode === "split" ? v.split * v.w : v.mode === "globe" ? v.w : 0;
    const side = (globe: boolean) => {
      const x0 = globe ? 0 : cut, x1 = globe ? cut : v.w;
      if (x1 - x0 < 2) return;
      const dir = globe ? starGlobe : starFlat;
      g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, v.h); g.clip();
      g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
      const n = Math.max(1, Math.ceil(s.h * 5));
      for (const st of SKY) {
        const ha = 110 - st.ra, first = dir(st.dec, ha, s.lat), last = dir(st.dec, ha + SPIN * s.h, s.lat);
        if (first[2] < 0.03 && last[2] < 0.03 && s.h < 1) continue;
        const b = clamp(1.05 - st.mag * 0.16, 0.16, 1), w = clamp(2.5 - st.mag * 0.36, 0.7, 3);
        g.beginPath(); let pen = false, seen = false;
        for (let i = 0; i <= n; i++) {
          const d = dir(st.dec, ha + (SPIN * s.h * i) / n, s.lat), p = d[2] > 0.045 ? project(d, s, v) : null;
          if (p && p[0] > -60 && p[0] < v.w + 60 && p[1] > -60) { if (pen) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); if (s.h < 0.02) g.lineTo(p[0] + 0.01, p[1]); pen = seen = true; } else pen = false;
        }
        if (!seen) continue;
        g.strokeStyle = `rgba(${st.rgb},${(b * (s.h > 0.1 ? 0.8 : 1)).toFixed(2)})`; g.lineWidth = s.h > 0.1 ? w * 0.72 : w;
        g.stroke();
      }
      g.restore();
      // the point everything turns about, if it is in view
      const south = s.face === 180, pole = globe ? starGlobe(south ? -90 : 90, 0, s.lat) : starFlat(90, 0, s.lat);
      const p = s.face === 0 || south ? project(pole, s, v) : null, up = Math.asin(pole[2]) / DEG, mx = clamp((x0 + x1) / 2, x0 + 105, x1 - 105);
      const m = globe ? "globe" : "flat", c = INK[m];
      if (p && up > 2 && !(south && !globe) && p[1] > 0) {
        if (p[0] > x0 - 1 && p[0] < x1 + 1) { g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, v.h); g.clip(); line(g, p[0] - 11, p[1], p[0] + 11, p[1], c, 2); line(g, p[0], p[1] - 11, p[0], p[1] + 11, c, 2); g.restore(); }
        tag(g, `Turning point ${deg(up, 0)} up`, globe ? Math.min(p[0], x1) - 18 : Math.max(p[0], x0) + 18, p[1] + 24, m, globe ? "right" : "left", 13);
      } else if (s.face === 0 || south) tag(g, globe ? "Turning point is below the horizon" : south ? "No turning point here" : "Turning point is out of view", mx, 58, m, "center", 13);
    };
    if (v.mode !== "flat") side(true);
    if (v.mode !== "globe") side(false);
    label(g, `Looking ${SIDES.find((o) => o[1] === s.face)![0].toLowerCase()}`, 14, 22, { weight: 600 });
  },
  onSet(s, id) { if (id === "h") s.run = 0; },
  act(s) { if (s.run) s.run = 0; else { s.h = 0; s.run = 1; } },
  tick(s, dt) { if (!s.run) return false; s.h = Math.min(6, s.h + dt * 0.9); if (s.h >= 6) s.run = 0; return true; },
  readings: (s) => [
    ["Looking north, stars circle a point", s.lat > 0 ? `${deg(s.lat, 0)} up` : "below the horizon", `${deg(polarisFlat(s.lat), 0)} up`],
    ["Looking south, stars circle a point", s.lat < 0 ? `${deg(-s.lat, 0)} up` : "below the horizon", "never"],
    ["Polaris in the sky", s.lat > 0 ? `${deg(s.lat, 0)} up` : "never rises", `always up, ${deg(polarisFlat(s.lat), 0)}`],
  ],
  plot: (s) => ({
    x: { label: "Latitude, south to north", min: -90, max: 90, ticks: [-90, -45, 0, 45, 90], fmt: (n) => `${n}°` },
    y: { label: "Height of Polaris", min: -90, max: 90, ticks: [-90, -45, 0, 45, 90], fmt: (n) => `${n}°` },
    globe: (x) => x, flat: (x) => polarisFlat(x), now: s.lat, scrub: ["lat", 1], lines: [{ y: 0, name: "horizon" }],
  }),
  notes: [
    "From the northern half of the world, stars circle a point near Polaris. From the southern half they circle a different point, in the constellation Octans, and they go round it the other way. People in Australia, South Africa and Chile all see it by looking due south, although on the flat map those are three different directions.",
    "Polaris is as many degrees above the horizon as you are north of the equator, which is how sailors found their latitude. South of the equator it can't be seen at all.",
    "Flat-Earth supporters describe the sky in different ways. This version fixes the stars to a sheet 5,000 km up that turns above the North Pole, the same height used for the Sun in Midnight Sun. Changing the height moves things about, but a sheet turning on one centre can never show two. Its edge is also why the lower sky is empty when you look south.",
    "The star positions and colours are from a real catalogue. The landscape is made up.",
  ],
};
