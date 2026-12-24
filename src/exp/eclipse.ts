import { WW, WH, text, rr, clamp, type Experiment } from "./types";

// A lunar eclipse: the Moon passes through Earth's shadow.
// The shadow at the Moon's distance is about 2.6 Moons wide.
export function eclipse(): Experiment {
  let mx = 100; // Moon position across the shadow, -100 to 100 (0 = middle)
  let my = 0; // a little above or below
  let flat = 0;
  let turn = 0.35; // time of night: which way a flat disc would face the Sun
  let drag = false;
  let insideRound = false;
  let triedFlat = false;
  let held = 0;

  const SH_R = 130; // shadow radius in the close-up, Moon radius is 50
  const MR = 50;
  const shadowRx = () => (flat ? Math.max(6, SH_R * Math.abs(Math.cos(turn * Math.PI))) : SH_R);
  const inside = () => {
    // Is the whole Moon inside the shadow? Check points round its edge.
    const rx = shadowRx();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const x = mx * 2 + Math.cos(a) * MR, y = my + Math.sin(a) * MR;
      if ((x / rx) ** 2 + (y / SH_R) ** 2 > 1) return false;
    }
    return true;
  };

  return {
    id: "eclipse",
    title: "Eclipse Shadow",
    emoji: "🌘",
    topic: "Shadows in space",
    intro: "Drag the Moon into Earth's shadow and look at the shadow's edge on the Moon. Then try a flat Earth and change the time of night.",
    goal: "Put the Moon fully inside the round Earth's shadow, then switch to a flat Earth to compare.",
    learn: {
      title: "Only a ball always casts a round shadow",
      body: [
        "In a lunar eclipse, the Earth sits between the Sun and the Moon, and its shadow slides across the Moon. The edge of that shadow is always part of a circle.",
        "Eclipses happen at all times of night, seen from all over the world. A flat disc would sometimes face the Sun edge-on and cast a thin, straight-edged shadow. A ball looks round from every direction, so its shadow is always round.",
        "The Greek thinker Aristotle used this clue around 350 BC. Inside the shadow, the Moon turns a coppery red, lit only by sunlight bent through Earth's air: every sunrise and sunset in the world at once.",
      ],
      words: [["Lunar eclipse", "when the Earth's shadow falls on the Moon"], ["Sphere", "a perfectly round ball shape"]],
    },
    controls: [
      { kind: "choice", id: "flat", label: "Earth", options: [["Round ball", 0], ["Flat disc", 1]], value: 0 },
      { kind: "slider", id: "turn", label: "Time of night", min: 0, max: 1, step: 0.01, value: 0.35, fmt: (v) => { const hr = Math.round(18 + v * 12) % 24; return `${String(hr).padStart(2, "0")}:00`; } },
    ],
    reset() { mx = 100; my = 0; flat = 0; turn = 0.35; drag = false; insideRound = false; triedFlat = false; held = 0; },
    set(id, v) { if (id === "flat") { flat = v; if (v) triedFlat = true; } else turn = v; },
    step(dt) {
      if (!flat && inside()) { held += dt; if (held > 0.8) insideRound = true; } else held = 0;
    },
    readout() {
      if (flat) return Math.abs(Math.cos(turn * Math.PI)) < 0.4 ? "A flat disc side-on to the Sun casts a thin shadow with straight-ish edges. We never see that." : "Change the time of night. Watch the flat disc's shadow squash.";
      return inside() ? "Fully inside the shadow. The Moon glows red from sunsets all round the Earth." : "See the curved edge of the shadow on the Moon?";
    },
    solved() { return insideRound && triedFlat; },
    down(x, y) { if (Math.hypot(x - (180 + mx * 1.4), y - 120) < 40 || y > 210) { drag = true; this.move!(x, y); } },
    move(x, y) { if (drag) { mx = clamp((x - 180) / 1.4, -110, 110); my = clamp((y - 120) * 0.6, -20, 20); if (y > 210) my = 0; } },
    up() { drag = false; },
    draw(g) {
      g.fillStyle = "#04061a"; g.fillRect(0, 0, WW, WH);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + ((i * 37) % 10) / 20})`; g.fillRect((i * 97) % WW, (i * 53) % 210, 1.2, 1.2); }
      // top strip: Sun, Earth, shadow, Moon (not to scale)
      const ey = 120;
      const sg = g.createRadialGradient(-30, ey, 10, -30, ey, 90);
      sg.addColorStop(0, "#fff6d6"); sg.addColorStop(0.4, "#ffd36b"); sg.addColorStop(1, "rgba(255,180,60,0)");
      g.fillStyle = sg; g.beginPath(); g.arc(-30, ey, 90, 0, Math.PI * 2); g.fill();
      const ex = 110;
      // shadow cone
      const rx = shadowRx();
      g.fillStyle = "rgba(0,0,0,0.55)";
      g.beginPath(); g.moveTo(ex, ey - (flat ? 22 * (rx / SH_R) : 22)); g.lineTo(330, ey - (flat ? 14 * (rx / SH_R) : 14)); g.lineTo(330, ey + (flat ? 14 * (rx / SH_R) : 14)); g.lineTo(ex, ey + (flat ? 22 * (rx / SH_R) : 22)); g.fill();
      if (flat) {
        g.save(); g.translate(ex, ey); g.scale(Math.max(0.08, Math.abs(Math.cos(turn * Math.PI))), 1);
        g.fillStyle = "#3f7fc4"; g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#4f9a52"; g.beginPath(); g.arc(-4, -3, 10, 0, Math.PI * 2); g.fill();
        g.restore();
        text(g, "flat disc", ex, ey + 38, 10, "#9aa6d6", "center");
      } else {
        const eg = g.createRadialGradient(ex - 8, ey - 8, 4, ex, ey, 22);
        eg.addColorStop(0, "#6fb0ff"); eg.addColorStop(1, "#1f4f8f");
        g.fillStyle = eg; g.beginPath(); g.arc(ex, ey, 22, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#4f9a52"; g.beginPath(); g.arc(ex - 6, ey - 4, 8, 0, Math.PI * 2); g.arc(ex + 7, ey + 7, 5, 0, Math.PI * 2); g.fill();
        text(g, "Earth", ex, ey + 38, 10, "#9aa6d6", "center");
      }
      // moon in the strip
      const smx = 180 + mx * 1.4, smy = 120 + my / 0.6 * 0.3;
      g.fillStyle = "#d8d4c8"; g.beginPath(); g.arc(smx, smy, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(245,196,81,0.7)"; g.setLineDash([3, 3]); g.beginPath(); g.arc(smx, smy, 15, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      text(g, "drag the Moon", smx, smy - 22, 10, "#f5c451", "center");
      // close-up of the Moon as seen from Earth
      const bx = 334, by = 14, bw = 136, bh = 200;
      g.fillStyle = "#0c1230"; rr(g, bx, by, bw, bh, 12); g.fill();
      text(g, "WHAT YOU SEE", bx + bw / 2, by + 16, 10, "#9aa6d6", "center");
      const cx = bx + bw / 2, cy = by + 110, s = 0.95;
      g.save(); g.beginPath(); g.arc(cx, cy, MR * s, 0, Math.PI * 2); g.clip();
      const full = !flat && inside();
      g.fillStyle = full ? "#a4452a" : "#e9e4d6"; g.fillRect(cx - 60, cy - 60, 120, 120);
      g.fillStyle = full ? "rgba(70,20,10,0.25)" : "rgba(150,145,130,0.45)";
      for (const [ox, oy, r] of [[-14, -10, 9], [12, 6, 12], [-4, 20, 6], [18, -18, 5]]) { g.beginPath(); g.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2); g.fill(); }
      // shadow, centred at -mx*2 relative to the Moon
      g.fillStyle = "rgba(120,30,20,0.82)";
      g.beginPath(); g.ellipse(cx - mx * 2 * s, cy - my * s, rx * s, SH_R * s, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      g.strokeStyle = "rgba(255,255,255,0.2)"; g.beginPath(); g.arc(cx, cy, MR * s, 0, Math.PI * 2); g.stroke();
      text(g, full ? "Total eclipse!" : flat ? "flat Earth's shadow" : "round shadow edge", cx, by + bh - 14, 10.5, full ? "#ff9a7a" : "#eef1ff", "center");
      // drag track
      g.fillStyle = "rgba(255,255,255,0.08)"; rr(g, 30, 236, 290, 34, 17); g.fill();
      text(g, "◀ slide here to move the Moon ▶", 175, 257, 11, "#9aa6d6", "center", 700);
    },
  };
}
