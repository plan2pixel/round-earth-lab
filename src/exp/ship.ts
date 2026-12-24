import { WW, WH, text, rr, clamp, type Experiment } from "./types";

// A ship sailing away, seen through a telescope that zooms to keep it the same size.
const R = 6_371_000; // Earth's radius in metres
const EYE = 2; // your eyes are 2 m above the water
const SHIP_H = 40; // waterline to the top of the mast
const HULL = 14;
const horizon = Math.sqrt(2 * R * EYE); // about 5 km

export function hidden(dKm: number) {
  const d = dKm * 1000;
  return d <= horizon ? 0 : ((d - horizon) ** 2) / (2 * R);
}

function drawShip(g: CanvasRenderingContext2D, x: number, water: number, s: number) {
  // s = pixels per metre. The ship is 60 m long, 40 m to the top of the mast.
  const m = (v: number) => v * s;
  g.fillStyle = "#c8432f"; // hull bottom
  g.beginPath(); g.moveTo(x - m(30), water - m(6)); g.lineTo(x + m(30), water - m(6)); g.lineTo(x + m(26), water); g.lineTo(x - m(27), water); g.closePath(); g.fill();
  g.fillStyle = "#1d2a44"; // hull
  g.beginPath(); g.moveTo(x - m(32), water - m(HULL)); g.lineTo(x + m(34), water - m(HULL)); g.lineTo(x + m(30), water - m(6)); g.lineTo(x - m(30), water - m(6)); g.closePath(); g.fill();
  g.fillStyle = "#f3efe6"; // cabins
  g.fillRect(x - m(18), water - m(22), m(30), m(8));
  g.fillRect(x - m(10), water - m(28), m(16), m(6));
  g.fillStyle = "#1d2a44";
  for (let i = 0; i < 6; i++) g.fillRect(x - m(16) + i * m(4.6), water - m(20), m(2.4), m(2.4));
  g.fillStyle = "#e0a63a"; g.fillRect(x + m(14), water - m(26), m(6), m(12)); // funnel
  g.strokeStyle = "#2b2b2b"; g.lineWidth = Math.max(1, m(0.8)); // mast
  g.beginPath(); g.moveTo(x - m(2), water - m(28)); g.lineTo(x - m(2), water - m(SHIP_H)); g.stroke();
  g.fillStyle = "#ff3b5c"; // flag
  g.beginPath(); g.moveTo(x - m(2), water - m(SHIP_H)); g.lineTo(x + m(6), water - m(SHIP_H - 2.5)); g.lineTo(x - m(2), water - m(SHIP_H - 5)); g.fill();
}

export function ship(): Experiment {
  let d = 1; // km
  let flat = 0;
  let triedFlat = false;
  let held = 0;
  let waves = 0;

  const inWindow = () => !flat && hidden(d) >= HULL && hidden(d) < SHIP_H - 3;

  return {
    id: "ship",
    title: "Over the Horizon",
    emoji: "🚢",
    topic: "The curve of the sea",
    intro: "Slide the ship out to sea. The telescope zooms in so the ship always looks the same size. Watch what happens to the bottom of it.",
    goal: "Sail the ship out until the hull has gone but the top of the mast still shows.",
    learn: {
      title: "The sea curves away from you",
      body: [
        "Ships don't just shrink as they sail away. The bottom disappears first, as if the ship is sinking behind a hill of water. That hill is the curve of the Earth.",
        "Standing on a beach, the horizon is only about 5 km away. Beyond that, the sea bends down out of sight, and more and more of the ship hides behind it.",
        "If the Earth were flat, a good telescope would always show the whole ship, just smaller and hazier. Sailors have watched masts appear before hulls for thousands of years.",
      ],
      words: [["Horizon", "the line where the sea or land seems to meet the sky"], ["Curvature", "how much something bends"]],
    },
    controls: [
      { kind: "slider", id: "d", label: "Distance", min: 1, max: 32, step: 0.1, value: 1, fmt: (v) => `${v.toFixed(1)} km` },
      { kind: "choice", id: "flat", label: "Earth", options: [["Round", 0], ["What if it were flat?", 1]], value: 0 },
    ],
    reset() { d = 1; flat = 0; triedFlat = false; held = 0; },
    set(id, v) { if (id === "d") d = v; else { flat = v; if (v) triedFlat = true; } },
    step(dt) { waves += dt; held = inWindow() ? held + dt : 0; },
    readout() {
      const hid = flat ? 0 : hidden(d);
      const zoom = Math.max(1, Math.round(d * 2));
      if (flat) return `Flat Earth: at ${d.toFixed(1)} km the whole ship would still be visible through a ×${zoom} telescope.`;
      return `Hidden behind the curve: ${hid.toFixed(1)} m of the ship's ${SHIP_H} m. Telescope ×${zoom}.`;
    },
    solved() { return held > 1; },
    draw(g) {
      void triedFlat;
      const hid = flat ? 0 : Math.min(SHIP_H + 5, hidden(d));
      // telescope view, left part of the picture
      const cx = 180, cy = 150, rad = 132;
      g.fillStyle = "#03061a"; g.fillRect(0, 0, WW, WH);
      g.save();
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
      const sky = g.createLinearGradient(0, cy - rad, 0, cy + 30);
      sky.addColorStop(0, "#6fb2e0"); sky.addColorStop(1, "#d9ecf5");
      g.fillStyle = sky; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      const water = cy + 40;
      const s = 3.2; // pixels per metre, kept steady by the zoom
      // the ship sits lower and lower behind the water's curve
      g.save(); g.beginPath(); g.rect(0, 0, WW, water); g.clip();
      drawShip(g, cx, water + hid * s, s);
      g.restore();
      // haze grows with distance
      g.fillStyle = `rgba(217,236,245,${clamp(d / 70, 0, 0.45)})`; g.fillRect(cx - rad, cy - rad, rad * 2, water - (cy - rad));
      const sea = g.createLinearGradient(0, water, 0, cy + rad);
      sea.addColorStop(0, "#2f6f9a"); sea.addColorStop(1, "#163a5a");
      g.fillStyle = sea; g.fillRect(cx - rad, water, rad * 2, rad * 2);
      g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        const y = water + 8 + i * i * 2.2, o = Math.sin(waves * 1.5 + i) * 10;
        g.beginPath(); for (let x = cx - rad; x < cx + rad; x += 22) { g.moveTo(x + o, y); g.lineTo(x + o + 8, y); } g.stroke();
      }
      g.restore();
      g.strokeStyle = "#8a93b8"; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "rgba(0,0,0,0.4)"; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.stroke();
      text(g, `×${Math.max(1, Math.round(d * 2))}`, cx + rad - 14, cy + rad - 10, 13, "#fff", "right");

      // side view diagram, right part
      const bx = 330, by = 24, bw = 140, bh = 252;
      g.fillStyle = "#121a3d"; rr(g, bx, by, bw, bh, 12); g.fill();
      text(g, "SIDE VIEW", bx + bw / 2, by + 18, 10, "#9aa6d6", "center");
      text(g, "(curve made bigger)", bx + bw / 2, by + 31, 9, "#6c78a8", "center", 600);
      // You stand on the left; Earth curves down to the right (exaggerated).
      const k = 0.0016; // exaggerated curvature for the drawing
      const sx = bx + 12, sy = by + 110, span = bw - 24;
      const yAt = (px: number) => sy + (flat ? 0 : k * (px - sx) ** 2);
      g.fillStyle = "#2f6f9a"; g.beginPath(); g.moveTo(sx, yAt(sx));
      for (let px = sx; px <= sx + span; px += 4) g.lineTo(px, yAt(px));
      g.lineTo(sx + span, by + bh - 10); g.lineTo(sx, by + bh - 10); g.closePath(); g.fill();
      // you
      g.fillStyle = "#f5c451"; g.beginPath(); g.arc(sx + 3, yAt(sx) - 10, 3.5, 0, Math.PI * 2); g.fill();
      g.fillRect(sx + 1, yAt(sx) - 7, 4, 7);
      // ship position
      const shipX = sx + 6 + ((d - 1) / 31) * (span - 10);
      const shipY = yAt(shipX);
      g.save(); g.translate(shipX, shipY); g.rotate(flat ? 0 : Math.atan(2 * k * (shipX - sx)));
      g.fillStyle = "#e8e8e8"; g.fillRect(-5, -6, 10, 6); g.fillRect(-1, -16, 2, 10);
      g.restore();
      // line of sight, just grazing the sea
      g.strokeStyle = "#ff8aa0"; g.setLineDash([4, 3]); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(sx + 3, yAt(sx) - 10);
      if (flat) g.lineTo(shipX, shipY - 8);
      else { const tx = sx + 3 + Math.sqrt(10 / k); g.lineTo(sx + span, yAt(sx) - 10 + ((sx + span - sx - 3) / (tx - sx - 3)) * (yAt(tx) - yAt(sx) + 10)); }
      g.stroke(); g.setLineDash([]);
      text(g, "your eyes", sx + 8, yAt(sx) - 18, 9, "#f5c451", "left", 700);
      text(g, flat ? "nothing in the way" : "sight line grazes the sea", bx + bw / 2, by + bh - 20, 9.5, "#ffd0da", "center", 600);
    },
  };
}
