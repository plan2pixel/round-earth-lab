import { WW, WH, text, rr, type Experiment } from "./types";

// Day and night around the world, on the spring equinox (the Sun is over the equator).
const DEG = Math.PI / 180;
const CITIES = [
  { name: "London", lat: 51.5, lon: 0, col: "#f5c451" },
  { name: "New York", lat: 40.7, lon: -74, col: "#7fe3ec" },
  { name: "Sydney", lat: -33.9, lon: 151.2, col: "#ff8aa0" },
];

// Sun height in degrees for a city when it's `t` hours (GMT) in London.
function altitude(lat: number, lon: number, t: number) {
  const solar = t + lon / 15;
  const H = (solar - 12) * 15 * DEG;
  return Math.asin(Math.cos(lat * DEG) * Math.cos(H)) / DEG;
}
// On a flat Earth with a small Sun 5,000 km up, how high would it look?
function flatAltitude(lat: number, lon: number, t: number) {
  // Flat map centred on the North Pole. The Sun circles over the equator.
  const toPole = (90 - lat) * 111; // km
  const ang = lon * DEG;
  const sunAng = (12 - t) * 15 * DEG;
  const sunR = 90 * 111;
  const dx = Math.cos(ang) * toPole - Math.cos(sunAng) * sunR, dy = Math.sin(ang) * toPole - Math.sin(sunAng) * sunR;
  return Math.atan2(5000, Math.hypot(dx, dy)) / DEG;
}

const fmt = (h: number) => { const m = Math.round(((h % 24) + 24) % 24 * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

export function sunset(): Experiment {
  let t = 12; // London time (GMT)
  let flat = 0;
  let held = 0;

  const londonAlt = () => altitude(CITIES[0].lat, CITIES[0].lon, t);
  const atSunset = () => !flat && t > 16 && t < 20 && Math.abs(londonAlt()) < 2.5;

  function sky(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alt: number, sunSize: number, city: (typeof CITIES)[number], local: number) {
    const day = alt > 0, dusk = alt > -6 && alt < 8;
    const grd = g.createLinearGradient(0, y, 0, y + h);
    if (day && !dusk) { grd.addColorStop(0, "#3b8fd9"); grd.addColorStop(1, "#bfe3fb"); }
    else if (dusk) { grd.addColorStop(0, alt > 0 ? "#3a5ea8" : "#1b2350"); grd.addColorStop(1, alt > 0 ? "#ffb36b" : "#c0607a"); }
    else { grd.addColorStop(0, "#03061a"); grd.addColorStop(1, "#14204a"); }
    g.save(); rr(g, x, y, w, h, 10); g.clip();
    g.fillStyle = grd; g.fillRect(x, y, w, h);
    if (!day) for (let i = 0; i < 14; i++) { g.fillStyle = "rgba(255,255,255,0.7)"; g.fillRect(x + ((i * 37) % w), y + ((i * 23) % (h - 22)), 1.3, 1.3); }
    const groundY = y + h - 16;
    const sy = groundY - (alt / 90) * (h - 24);
    if (alt > -8) {
      g.fillStyle = alt > 8 ? "#fff3c4" : "#ffcf6b";
      g.beginPath(); g.arc(x + w * 0.62, sy, sunSize, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "#1d2b1f"; g.fillRect(x, groundY, w, 16);
    g.restore();
    text(g, city.name, x + 8, y + 15, 11, city.col);
    text(g, fmt(local), x + w - 8, y + 15, 11, "#fff", "right");
    text(g, alt > 0.5 ? "day" : alt > -0.5 ? "sunset/sunrise" : "night", x + 8, y + h - 4, 9.5, "#e6ecff", "left", 600);
  }

  return {
    id: "sunset",
    title: "Sunset Clock",
    emoji: "🌇",
    topic: "Day, night and time zones",
    intro: "Turn the clock and watch the Earth spin. Each city's sky shows where its Sun is. Then see what a flat Earth with a small Sun would do.",
    goal: "Set the clock to sunset in London, then look at Sydney and New York.",
    learn: {
      title: "Half the world is always in the dark",
      body: [
        "The Sun only lights the half of the Earth facing it. As the Earth spins once a day, each place turns into the light (sunrise) and back out of it (sunset).",
        "So when the Sun sets in London, it's still the afternoon in New York and before dawn in Sydney. That's why we have time zones, and why you can phone someone where it's tomorrow already.",
        "On a flat Earth with a small, close Sun circling overhead, the Sun would never truly set. It would just shrink and drift lower, and everyone could see it all the time.",
      ],
      words: [["Time zone", "a region that sets its clocks to the same time"], ["Rotation", "spinning around, like the Earth does once a day"]],
    },
    controls: [
      { kind: "slider", id: "t", label: "London time", min: 0, max: 24, step: 0.05, value: 12, fmt: (v) => fmt(v) },
      { kind: "choice", id: "flat", label: "Earth", options: [["Round", 0], ["What if it were flat?", 1]], value: 0 },
    ],
    reset() { t = 12; flat = 0; held = 0; },
    set(id, v) { if (id === "t") t = v; else flat = v; },
    step(dt) { held = atSunset() ? held + dt : 0; },
    readout() {
      if (flat) return "On a flat Earth the small Sun is always above everyone's horizon. Nobody ever gets a real sunset.";
      const a = londonAlt();
      return atSunset() ? "Sunset in London! It's afternoon in New York and still night in Sydney." : a > 0 ? `The Sun is ${a.toFixed(0)}° up in London.` : "It's night in London.";
    },
    solved() { return held > 1; },
    draw(g) {
      g.fillStyle = "#070b1f"; g.fillRect(0, 0, WW, WH);
      // Earth seen from above the North Pole. The Sun shines from the right.
      const cx = 140, cy = 150, R = 110;
      g.fillStyle = "rgba(255,226,140,0.18)";
      for (let y = 30; y < 280; y += 18) g.fillRect(cx + 10, y, WW - cx - 180, 2);
      text(g, "☀ sunlight", 268, 24, 10.5, "#ffe7a6", "right");
      if (flat) {
        // a flat disc map with a spotlight Sun
        const sunAng = (12 - t) * 15 * DEG;
        g.fillStyle = "#2a5d9a"; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
        const sx = cx + Math.cos(-sunAng) * R * 0.55, sy = cy + Math.sin(-sunAng) * R * 0.55;
        const sg = g.createRadialGradient(sx, sy, 2, sx, sy, R * 1.1);
        sg.addColorStop(0, "rgba(255,240,180,0.85)"); sg.addColorStop(1, "rgba(255,240,180,0.08)");
        g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffe066"; g.beginPath(); g.arc(sx, sy, 7, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#e6ecff"; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
        text(g, "flat map, small Sun", cx, cy + R + 22, 10, "#9aa6d6", "center");
      } else {
        g.fillStyle = "#2a5d9a"; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
        // night side on the left
        g.fillStyle = "rgba(3,6,26,0.72)"; g.beginPath(); g.arc(cx, cy, R, Math.PI / 2, Math.PI * 1.5); g.fill();
        g.strokeStyle = "#ffb36b"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
        text(g, "night", cx - R / 2, cy + 4, 11, "#9aa6d6", "center");
        text(g, "day", cx + R / 2, cy + 4, 11, "#0b1a33", "center");
        text(g, "North Pole view", cx, cy + R + 22, 10, "#9aa6d6", "center");
      }
      // cities on the spinning Earth. Local noon faces the Sun (right).
      for (const c of CITIES) {
        const solar = t + c.lon / 15;
        const a = (solar - 12) * 15 * DEG; // 0 = facing the Sun
        const r = R * (90 - Math.abs(c.lat)) / 90 * (flat ? (90 - c.lat) / (90 - Math.abs(c.lat)) * 0.5 : 1);
        const x = cx + Math.cos(-a + Math.PI * 0) * r * (c.lat < 0 && !flat ? 1 : 1), y = cy - Math.sin(-a) * r;
        g.fillStyle = c.col; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#070b1f"; g.lineWidth = 1.5; g.stroke();
        text(g, c.name, x + 8, y + 4, 10, c.col);
      }
      // three skies
      CITIES.forEach((c, i) => {
        const alt = flat ? flatAltitude(c.lat, c.lon, t) : altitude(c.lat, c.lon, t);
        const local = t + (c.name === "New York" ? -5 : c.name === "Sydney" ? 11 : 0);
        const size = flat ? 4 + alt / 10 : 9;
        sky(g, 300, 14 + i * 92, 170, 84, alt, size, c, local);
      });
    },
  };
}
