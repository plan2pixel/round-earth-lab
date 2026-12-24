import { WW, WH, text, clamp, type Experiment } from "./types";

// Sunbeams through gaps in the clouds, in real 3D (metres).
// x points towards the Sun along the ground, y is up, z is sideways.
// Every beam travels in exactly the same direction. Only perspective makes them fan out.
type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => mul(a, 1 / Math.hypot(a[0], a[1], a[2]));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpV = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t: number) => t * t * (3 - 2 * t);

const ELEV = (34 * Math.PI) / 180; // the Sun is 34 degrees up, hidden behind the clouds
const TO_SUN: V = [Math.cos(ELEV), Math.sin(ELEV), 0];
const BEAM: V = mul(TO_SUN, -1); // the way the light travels
const CLOUD_Y = 1500;
// Holes in the cloud bank, each at its own spot: [x, z] in metres.
const GAPS: [number, number][] = [[4300, -1700], [5200, -1050], [4600, -420], [5600, 180], [4400, 760], [5000, 1320], [5800, 1900]];
const CLOUD_X = 5000; // middle of the cloud bank

// Puffs of cloud, leaving the holes open.
const PUFFS: { p: V; r: number }[] = [];
{
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = 3600; x < 8600; x += 200) {
    for (let z = -3200; z <= 3200; z += 180) {
      const px = x + rnd() * 100, pz = z + rnd() * 70;
      if (GAPS.some(([gx, gz]) => Math.abs(gx - px) < 190 && Math.abs(gz - pz) < 150)) continue;
      PUFFS.push({ p: [px, CLOUD_Y + rnd() * 90, pz], r: 110 + rnd() * 80 });
    }
  }
}

type Cam = { p: V; f: V; r: V; u: V; focal: number };
function camera(t: number): Cam {
  const e = ease(t);
  // From standing on the ground looking at the Sun, up and round to a side-on view far away.
  const centre: V = [CLOUD_X - 500, 700, 0];
  const ground: V = [0, 2, 0];
  const far: V = [centre[0], 900, -9800];
  const arc = Math.sin(e * Math.PI) * 2500; // swing out wide on the way round
  const p: V = [lerp(ground[0], far[0], e) - arc * 0.4, lerp(ground[1], far[1], Math.sqrt(e)), lerp(ground[2], far[2], e) - arc * 0.2];
  const lookGround: V = add(ground, mul(norm([1, Math.tan((14 * Math.PI) / 180), 0]), 1000));
  const look = lerpV(lookGround, centre, e);
  const f = norm(sub(look, p));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  return { p, f, r, u, focal: lerp(300, 620, e) };
}

function project(c: Cam, q: V): [number, number, number] | null {
  const d = sub(q, c.p);
  const z = dot(d, c.f);
  if (z < 1) return null;
  return [WW / 2 + (dot(d, c.r) / z) * c.focal, WH * 0.55 - (dot(d, c.u) / z) * c.focal, z];
}

// Clip a 3D segment to the space in front of the camera, then project it.
function seg(c: Cam, a: V, b: V): [number, number, number, number] | null {
  const za = dot(sub(a, c.p), c.f), zb = dot(sub(b, c.p), c.f);
  const near = 5;
  if (za < near && zb < near) return null;
  if (za < near) a = lerpV(a, b, (near - za) / (zb - za));
  if (zb < near) b = lerpV(b, a, (near - zb) / (za - zb));
  const pa = project(c, a), pb = project(c, b);
  if (!pa || !pb) return null;
  return [pa[0], pa[1], pb[0], pb[1]];
}

export function rays(): Experiment {
  let h = 0; // drone position from 0 (on the ground) to 1 (high, side-on)
  let rulers = 0;
  let heldTop = 0;
  let flown = false;

  return {
    id: "rays",
    title: "Sunbeam Drone",
    emoji: "🛸",
    topic: "Perspective and light",
    intro: "From the ground, the sunbeams look like they fan out from a point just above the clouds. Fly the drone up and round to look from the side.",
    goal: "Fly the drone all the way up until you can see the beams are really parallel.",
    learn: {
      title: "The beams were parallel all along",
      body: [
        "Sunbeams poking through clouds are called crepuscular rays. From the ground they seem to spread out from a spot just behind the clouds, which makes the Sun look small and close.",
        "It's perspective, the same trick that makes straight railway lines seem to meet in the distance. The beams that are further away look closer together, so parallel lines appear to fan out.",
        "From the side, you see them as they really are: all pointing the same way. That only happens when the light comes from something very big and very far away. The Sun is about 150 million kilometres from us.",
      ],
      words: [["Crepuscular rays", "beams of sunlight shining through gaps in clouds"], ["Perspective", "how things further away look smaller and closer together"], ["Parallel", "lines that always stay the same distance apart"]],
    },
    controls: [
      { kind: "slider", id: "h", label: "Drone", min: 0, max: 1, step: 0.005, value: 0, fmt: (v) => (v < 0.02 ? "on the ground" : v > 0.98 ? "high, side view" : `${Math.round(lerp(2, 3000, ease(v)))} m up`) },
      { kind: "choice", id: "rulers", label: "Ruler lines", options: [["Off", 0], ["On", 1]], value: 0 },
    ],
    reset() { h = 0; rulers = 0; heldTop = 0; flown = false; },
    set(id, v) { if (id === "h") { h = v; if (v > 0.3) flown = true; } else rulers = v; },
    step(dt) { heldTop = h > 0.97 ? heldTop + dt : 0; },
    readout() {
      if (h < 0.05) return "The beams seem to spread out from one spot. Is the Sun just behind the clouds?";
      if (h < 0.6) return "Keep climbing and swing round to the side...";
      if (h < 0.97) return "Look how the beams are straightening out.";
      return "From the side, every beam points the same way. They're parallel!";
    },
    solved() { return flown && heldTop > 1.2; },
    draw(g) {
      const c = camera(h);
      const e = ease(h);
      // sky
      const sky = g.createLinearGradient(0, 0, 0, WH);
      sky.addColorStop(0, `rgb(${lerp(40, 70, e)},${lerp(80, 120, e)},${lerp(140, 190, e)})`);
      sky.addColorStop(1, "#f6c58a");
      g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
      // sun glow (only when the camera faces it)
      const sun = project(c, add(c.p, mul(TO_SUN, 1e7)));
      if (sun) {
        const rg = g.createRadialGradient(sun[0], sun[1], 0, sun[0], sun[1], 160);
        rg.addColorStop(0, "rgba(255,244,214,1)"); rg.addColorStop(0.12, "rgba(255,226,160,0.9)"); rg.addColorStop(1, "rgba(255,210,140,0)");
        g.fillStyle = rg; g.fillRect(0, 0, WW, WH);
      }
      // ground: horizon from a far point straight ahead
      const fh = norm([c.f[0], 0, c.f[2]]);
      const hz = project(c, add([c.p[0], 0, c.p[2]], mul(fh, 1e7)));
      const hy = hz ? clamp(hz[1], -50, WH + 50) : WH;
      const gr = g.createLinearGradient(0, hy, 0, WH);
      gr.addColorStop(0, "#5b6b4a"); gr.addColorStop(1, "#2d3a26");
      g.fillStyle = gr; g.fillRect(0, hy, WW, WH - hy);
      // sunbeams
      g.lineCap = "butt";
      for (const [gx, z] of GAPS) {
        for (const dz of [-60, 0, 60]) {
          const a: V = [gx, CLOUD_Y - 40, z + dz];
          const len = (CLOUD_Y - 40) / Math.sin(ELEV);
          const b = add(a, mul(BEAM, len));
          const s = seg(c, a, b);
          if (!s) continue;
          const mid = project(c, lerpV(a, b, 0.4));
          const w = mid ? clamp((90 / mid[2]) * c.focal, 1.5, 22) : 4;
          const lg = g.createLinearGradient(s[0], s[1], s[2], s[3]);
          lg.addColorStop(0, "rgba(255,246,214,0.5)"); lg.addColorStop(1, "rgba(255,246,214,0.06)");
          g.strokeStyle = lg; g.lineWidth = w;
          g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); g.stroke();
        }
      }
      // clouds, far ones first
      const drawn = PUFFS.map((q) => ({ q, pr: project(c, q.p) })).filter((o) => o.pr).sort((a, b) => b.pr![2] - a.pr![2]);
      for (const { q, pr } of drawn) {
        const r = (q.r / pr![2]) * c.focal;
        if (r < 0.6) continue;
        const cg = g.createRadialGradient(pr![0], pr![1] - r * 0.3, r * 0.1, pr![0], pr![1], r);
        cg.addColorStop(0, "rgba(255,250,242,0.98)"); cg.addColorStop(0.7, "rgba(214,206,214,0.95)"); cg.addColorStop(1, "rgba(160,150,170,0)");
        g.fillStyle = cg; g.beginPath(); g.arc(pr![0], pr![1], r, 0, Math.PI * 2); g.fill();
      }
      // ruler lines along each beam, carried on past the clouds
      if (rulers) {
        g.strokeStyle = "rgba(255,80,120,0.9)"; g.lineWidth = 1.5; g.setLineDash([6, 5]);
        for (const [gx, z] of GAPS) {
          const a: V = [gx, CLOUD_Y - 40, z];
          const s = seg(c, add(a, mul(TO_SUN, 60000)), add(a, mul(BEAM, (CLOUD_Y - 40) / Math.sin(ELEV))));
          if (!s) continue;
          g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); g.stroke();
        }
        g.setLineDash([]);
      }
      // the drone's own view frame
      g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 2;
      for (const [x, y, dx, dy] of [[12, 12, 1, 1], [WW - 12, 12, -1, 1], [12, WH - 12, 1, -1], [WW - 12, WH - 12, -1, -1]]) {
        g.beginPath(); g.moveTo(x, y + dy * 18); g.lineTo(x, y); g.lineTo(x + dx * 18, y); g.stroke();
      }
      text(g, h < 0.02 ? "● GROUND CAMERA" : "● DRONE CAMERA", 22, 30, 11, "#fff");
      text(g, `ALT ${Math.round(lerp(2, 3000, e))} m`, WW - 22, 30, 11, "#fff", "right");
      if (e > 0.85) text(g, "← Sun this way, 150 million km", 22, WH - 24, 12, "#fff6d6", "left");
    },
  };
}
