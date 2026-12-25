import { frag, ground } from "./horizon";
import { DEG, noseRate, straightHeight } from "../physics";
import { INK, deg, label, line, num, tag, ticks, type Lab, type State, type View } from "./types";

const H0 = 11;
const f = (v: View) => Math.min(2.2, (45 / 36) * (v.w / v.h) * 1.1);
const TILT = -4.2 * DEG; // the camera looks slightly below the nose
const km = (s: State) => (s.kmh * s.min) / 60;
const turned = (s: State) => noseRate(s.kmh) * s.min; // degrees, over the whole trip
const height = (s: State) => (s.hold ? H0 : straightHeight(H0, km(s)));
const nose = (s: State) => (s.hold ? 0 : turned(s)); // above level, on a globe
const yOf = (up: number, tip: number, v: View) => v.h / 2 - f(v) * Math.tan((up - tip) * DEG - TILT) * v.h;

export const plane: Lab = {
  id: "plane",
  tab: "Level flight",
  title: "Fly level, then fly dead straight",
  lead: "The view over the nose of an airliner at 11 km. Hold the altitude as pilots do, or lock the nose in one direction and see where that takes you.",
  defaults: { hold: 0, min: 10, kmh: 900, run: 0 },
  controls: [
    { kind: "choice", id: "hold", label: "Autopilot", options: [["Dead straight", 0], ["Hold altitude", 1]] },
    { kind: "action", id: "run", label: "Fly 30 minutes" },
    { kind: "range", id: "min", label: "Time in the air", min: 0, max: 30, step: 0.1, fmt: (v) => `${v.toFixed(v < 10 ? 1 : 0)} min` },
    { kind: "range", id: "kmh", label: "Speed", min: 200, max: 1000, step: 10, fmt: (v) => `${v} km/h` },
  ],
  frag,
  textures: ["uDay", "uClouds"],
  uniforms: (s, v) => ({ uHg: height(s), uHf: H0, uTip: nose(s) * DEG, uGo: [0, km(s)], uF: f(v), uPitch: TILT, uM: ground(km(s)) }),
  overlay(g, s, v) {
    const cut = v.mode === "split" ? v.split * v.w : v.mode === "globe" ? v.w : 0;
    const side = (globe: boolean) => {
      const a = globe ? 0 : cut, b = globe ? cut : v.w, tip = globe ? nose(s) : 0, h = globe ? height(s) : H0, m = globe ? "globe" : "flat";
      if (b - a < 60) return;
      const level = yOf(0, tip, v);
      line(g, a, level, b, level, INK.white, 1.25, [9, 7]);
      label(g, "Level", globe ? a + 14 : b - 14, level - 13, { align: globe ? "left" : "right" });
      tag(g, `Altitude ${h.toFixed(2)} km`, (a + b) / 2, 62, m, "center");
      tag(g, tip > 0.005 ? `Nose ${deg(tip)} above level` : "Nose level", (a + b) / 2, 90, m, "center", 13);
    };
    if (v.mode !== "flat") side(true);
    if (v.mode !== "globe") side(false);
    // where the nose points: the wings symbol from an attitude indicator
    const y = yOf(0, 0, v), x = v.w / 2;
    for (const [c, w] of [["rgba(8,16,20,.6)", 7], ["#ffe27a", 4]] as const) {
      g.strokeStyle = c; g.lineWidth = w; g.lineJoin = "round"; g.lineCap = "round"; g.beginPath();
      g.moveTo(x - 64, y); g.lineTo(x - 26, y); g.lineTo(x - 13, y + 12); g.lineTo(x, y); g.lineTo(x + 13, y + 12); g.lineTo(x + 26, y); g.lineTo(x + 64, y); g.stroke();
    }
  },
  onSet(s, id) { if (id === "min") s.run = 0; },
  act(s) { if (s.run) s.run = 0; else { s.min = 0; s.run = 1; } },
  tick(s, dt) { if (!s.run) return false; s.min = Math.min(30, s.min + dt * 3); if (s.min >= 30) s.run = 0; return true; },
  readings: (s) => [
    ["Nose turns down to stay level", `${deg(noseRate(s.kmh))} a minute`, "0°"],
    ["Compared with a clock", `${num(0.5 / noseRate(s.kmh), 1)} times slower than the hour hand`, "none"],
    ["Altitude now", `${height(s).toFixed(2)} km`, `${H0.toFixed(2)} km`],
    ["Distance flown", `${num(km(s))} km`, `${num(km(s))} km`],
  ],
  plot(s) {
    const Y = 30;
    return {
      x: { label: "Minutes flying dead straight", min: 0, max: 30, ticks: [0, 10, 20, 30] }, y: { label: "Altitude, km", min: 0, max: Y, ticks: ticks(Y, 3) },
      globe: (x) => straightHeight(H0, (s.kmh * x) / 60), flat: () => H0, now: s.min, scrub: ["min", 1],
    };
  },
  notes: [
    "Pilots don't dip the nose by hand. An aircraft is trimmed so that its lift matches its weight at one height. If it starts to climb, the thinner air gives less lift and it settles back. Following the curve happens by itself, and at a seventh of a degree a minute nobody on board could notice it.",
    "Flying dead straight means drifting away from the ground, so on a globe the plane slowly climbs. A real airliner couldn't keep it up, because the air soon gets too thin. The simulation ignores that limit to show the shape of the path.",
    "Aircraft gyroscopes do have to allow for this. Attitude instruments are kept lined up with gravity as the plane goes round the Earth, and inertial navigation systems correct for it as “transport rate”.",
  ],
};
