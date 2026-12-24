import { WW, WH, text, rr, type Experiment } from "./types";

// Eratosthenes, about 240 BC: two sticks, 800 km apart, at midday on the same day.
const APART = 800; // km between Syene and Alexandria
const TARGET = 7.2; // the angle he measured in Alexandria
const DEG = Math.PI / 180;

export function sticks(): Experiment {
  let C = 20000; // Earth's distance all the way round, in km, as the player sets it
  let flat = 0;
  let held = 0;

  const angle = () => (flat ? 0 : (APART / C) * 360);

  function stickBox(g: CanvasRenderingContext2D, x: number, y: number, name: string, ang: number) {
    const w = 140, h = 104;
    g.fillStyle = "#121a3d"; rr(g, x, y, w, h, 12); g.fill();
    text(g, name, x + w / 2, y + 16, 11, "#f5c451", "center");
    const gx = x + w / 2, gy = y + h - 18;
    g.strokeStyle = "#6b5a3e"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 10, gy); g.lineTo(x + w - 10, gy); g.stroke();
    // sunlight
    g.strokeStyle = "rgba(255,226,140,0.45)"; g.lineWidth = 1;
    for (let i = -3; i <= 3; i++) {
      const ox = gx + i * 18;
      g.beginPath(); g.moveTo(ox + Math.tan(ang * DEG) * 60, gy - 60); g.lineTo(ox, gy); g.stroke();
    }
    // stick and its shadow
    const L = 52;
    const sh = Math.tan(ang * DEG) * L;
    g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(gx, gy - 2, -Math.max(0, sh), 4);
    g.strokeStyle = "#e6d2a8"; g.lineWidth = 3; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx, gy - L); g.stroke();
    if (ang > 0.3) {
      g.strokeStyle = "#ff8aa0"; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(gx, gy - L); g.lineTo(gx - sh, gy); g.stroke();
      g.beginPath(); g.arc(gx, gy - L, 16, Math.PI / 2, Math.PI / 2 + ang * DEG); g.stroke();
    }
    text(g, ang < 0.05 ? "no shadow" : `shadow angle ${ang.toFixed(1)}°`, gx, y + 32, 10.5, "#eef1ff", "center", 700);
  }

  return {
    id: "sticks",
    title: "Two Sticks",
    emoji: "📏",
    topic: "Measuring the Earth",
    intro: "At midday, the Sun is straight above Syene, so its stick has no shadow. Alexandria is 800 km north. Change the size of the Earth and watch Alexandria's shadow.",
    goal: "Find the Earth size that gives Alexandria a 7.2° shadow, the angle Eratosthenes measured over 2,000 years ago.",
    learn: {
      title: "A stick and a shadow measured the world",
      body: [
        "The Sun is so far away that its light arrives in parallel lines. On a flat Earth, every stick would get the same shadow at the same moment. Alexandria's shadow was different, so the ground there must be tilted compared with Syene's.",
        "7.2° is one fiftieth of a full circle (360°). So the 800 km between the towns must be one fiftieth of the way round the world: 800 × 50 = 40,000 km.",
        "Eratosthenes worked this out in Egypt around 240 BC, using only sticks, shadows and someone who paced out the distance. Today's measurement is 40,075 km. He was very nearly spot on.",
      ],
      words: [["Circumference", "the distance all the way round a circle or ball"], ["Angle", "how far something is turned, measured in degrees"]],
    },
    controls: [
      { kind: "slider", id: "C", label: "Distance round the Earth", min: 10000, max: 80000, step: 500, value: 20000, fmt: (v) => `${v.toLocaleString("en-GB")} km` },
      { kind: "choice", id: "flat", label: "Earth", options: [["Round", 0], ["What if it were flat?", 1]], value: 0 },
    ],
    reset() { C = 20000; flat = 0; held = 0; },
    set(id, v) { if (id === "C") C = v; else flat = v; },
    step(dt) { held = !flat && Math.abs(angle() - TARGET) <= 0.25 ? held + dt : 0; },
    readout() {
      if (flat) return "On a flat Earth with a faraway Sun, both sticks get exactly the same shadow. That's not what Eratosthenes saw.";
      return `800 km is ${angle().toFixed(1)}° of the way round, so the Earth would be ${C.toLocaleString("en-GB")} km round.`;
    },
    solved() { return held > 0.8; },
    draw(g) {
      g.fillStyle = "#070b1f"; g.fillRect(0, 0, WW, WH);
      // the Earth, as a big circle seen from the side. Its size on screen grows with C.
      const Rpx = flat ? 0 : (C / 40000) * 330;
      const cx = 165, top = 74;
      const a = angle() * DEG;
      // sunlight from straight above
      g.strokeStyle = "rgba(255,226,140,0.25)"; g.lineWidth = 1;
      for (let x = 10; x < 320; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WH); g.stroke(); }
      text(g, "☀ sunlight (parallel)", 12, 16, 10.5, "#ffe7a6", "left");
      let syene: [number, number], alex: [number, number], alexTilt = 0;
      if (flat) {
        g.fillStyle = "#3d5a3a"; g.fillRect(0, top, 330, WH - top);
        syene = [cx, top]; alex = [cx - 100, top];
      } else {
        const cy = top + Rpx;
        g.fillStyle = "#2a4a7a"; g.beginPath(); g.arc(cx, cy, Rpx, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#3d5a3a"; g.beginPath(); g.arc(cx, cy, Rpx, Math.PI * 1.5 - 0.9, Math.PI * 1.5 + 0.4); g.lineTo(cx, cy); g.fill();
        // to show the angle, the drawing stretches the gap between the towns
        const shown = a * 6;
        syene = [cx, top];
        alex = [cx - Math.sin(shown) * Rpx, cy - Math.cos(shown) * Rpx];
        alexTilt = shown;
        // lines from the centre
        g.strokeStyle = "rgba(255,138,160,0.8)"; g.lineWidth = 1.2; g.setLineDash([4, 3]);
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(syene[0], syene[1]); g.moveTo(cx, cy); g.lineTo(alex[0], alex[1]); g.stroke(); g.setLineDash([]);
        if (cy < WH - 10) {
          g.beginPath(); g.arc(cx, cy, 24, -Math.PI / 2 - shown, -Math.PI / 2); g.stroke();
          text(g, `${angle().toFixed(1)}°`, cx - 6, cy - 30, 11, "#ff8aa0", "right");
        }
      }
      // the two sticks on the big picture
      for (const [[x, y], tilt] of [[syene, 0], [alex, alexTilt]] as [[number, number], number][]) {
        g.save(); g.translate(x, y); g.rotate(-tilt);
        g.strokeStyle = "#e6d2a8"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -20); g.stroke();
        g.restore();
      }
      text(g, "Syene", syene[0] + 6, syene[1] + 16, 10, "#eef1ff");
      text(g, "Alexandria", alex[0] - 4, alex[1] + 16, 10, "#eef1ff", "right");
      text(g, "800 km", (syene[0] + alex[0]) / 2, Math.min(syene[1], alex[1]) - 8, 10, "#9aa6d6", "center");
      if (!flat) text(g, "(gap drawn 6× bigger)", 12, WH - 10, 9, "#6c78a8", "left", 600);
      // close-ups of each stick
      stickBox(g, 330, 30, "SYENE", 0);
      stickBox(g, 330, 150, "ALEXANDRIA", angle());
      text(g, `Eratosthenes measured 7.2°`, 400, 272, 10, "#f5c451", "center");
    },
  };
}
