// Small textures worked out once at start-up.
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const wrap = (v: number, n: number) => ((v % n) + n) % n;
function value(x: number, y: number, period: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => hash(wrap(a, period) + period * 31, wrap(b, period));
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}

/** Tiling smooth noise, 256 x 256. One texel is one unit in the shaders. */
export function noiseMap() {
  const N = 256, out = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] = Math.round(255 * hash(x + 991, y + 77));
  return out;
}

// ---------- Cloud deck for the sunbeams ----------
/** Openings in the cloud: x, z and radius in km. The light shafts come through these. */
export const HOLES: [number, number, number][] = [
  [-2.9, 4.5, 0.16], [-2.0, 6.6, 0.17], [-1.5, 3.1, 0.13], [-0.7, 5.2, 0.16], [0.1, 7.2, 0.18], [0.75, 3.8, 0.13], [1.5, 5.9, 0.17], [2.4, 2.4, 0.13],
];
export const COVER_KM = 30; // width of the map
export const COVER_CENTRE = 4; // z of its middle
export function coverageMap() {
  const N = 512, out = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / N - 0.5) * COVER_KM, z = (j / N - 0.5) * COVER_KM + COVER_CENTRE;
    let s = 0, a = 0.5, f = 0.7;
    for (let o = 0; o < 5; o++) { s += a * value(x * f + 40, z * f + 40, 4096); a *= 0.5; f *= 2.1; }
    let c = 0.86 + (s - 0.48) * 0.9;
    for (const [hx, hz, r] of HOLES) {
      const a = Math.atan2(z - hz, x - hx), d = Math.hypot(x - hx, z - hz) * (1 + 0.28 * Math.sin(a * 2 + hx * 7) + 0.14 * Math.sin(a * 5 + hz * 3)) + (value(x * 6 + 90, z * 6 + 90, 4096) - 0.5) * 0.12;
      c = Math.min(c, Math.max(0, (d - r) / 0.09));
    }
    // the deck thins out a long way off, so the horizon stays bright
    const far = Math.hypot(x, z - COVER_CENTRE);
    c -= Math.max(0, far - 10) * 0.2;
    out[j * N + i] = Math.round(255 * Math.max(0, Math.min(1, c)));
  }
  return out;
}
