// The numbers behind every view. No drawing in here, so it can be tested on its own.
export const R_KM = 6371;
export const R_M = 6_371_000;
export const DEG = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------- Horizon ----------
/** Angle of the horizon below eye level on a globe, in degrees. Height in km. */
export const dipGlobe = (h: number) => Math.acos(R_KM / (R_KM + h)) / DEG;
/** The same angle on a flat disc whose edge is half the Earth's circumference away. */
export const FLAT_EDGE = Math.PI * R_KM;
export const dipFlat = (h: number) => Math.atan(h / FLAT_EDGE) / DEG;
/** Al-Biruni's method: the radius of the Earth from one height and one dip angle. */
export const radiusFromDip = (h: number, dip: number) => (h * Math.cos(dip * DEG)) / (1 - Math.cos(dip * DEG));
export const horizonKm = (h: number) => Math.sqrt(h * (2 * R_KM + h));

/** How far the middle of the horizon stands above its ends in a photograph, as a share of the picture's width.
 *  For a distortion-free lens on a 36 mm wide frame, pointed at the horizon. */
export function horizonRise(h: number, mm: number) {
  const dip = dipGlobe(h) * DEG, u = 18 / mm, want = -Math.sin(dip);
  let lo = -1, hi = 0; // find the ray at the edge of the picture that also meets the horizon
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if ((m * Math.cos(dip) - Math.sin(dip)) / Math.hypot(u, m, 1) < want) lo = m; else hi = m;
  }
  return (-hi * mm) / 36;
}

// ---------- Ship ----------
/** Air bends light slightly round the curve. k = 0 is no bending, about 0.13 is typical. */
export const effectiveRadius = (k: number) => R_M / (1 - k);
export const seaHorizon = (eye: number, k: number) => Math.sqrt(2 * effectiveRadius(k) * eye);
/** Metres of a distant object hidden below the horizon. Eye height and distance in metres. */
export function hiddenHeight(d: number, eye: number, k: number) {
  const past = d - seaHorizon(eye, k);
  return past <= 0 ? 0 : (past * past) / (2 * effectiveRadius(k));
}

// ---------- Shadows ----------
export const SOLSTICE_LAT = 23.44; // the Sun is overhead here at noon on the June solstice
export const KM_PER_DEG = (2 * Math.PI * R_KM) / 360;
export type Site = { name: string; lat: number };
// All close to the same north-south line, 30 to 33 degrees east.
export const SITES: Site[] = [
  { name: "Aswan", lat: 24.09 },
  { name: "Alexandria", lat: 31.2 },
  { name: "Ankara", lat: 39.93 },
  { name: "Kyiv", lat: 50.45 },
  { name: "St Petersburg", lat: 59.94 },
  { name: "Murmansk", lat: 68.97 },
];
export const siteKm = (s: Site) => (s.lat - SOLSTICE_LAT) * KM_PER_DEG;
export const shadowGlobe = (km: number) => km / KM_PER_DEG;
export const shadowFlat = (km: number, sunKm: number) => Math.atan(km / sunKm) / DEG;
/** How high a flat-Earth Sun must be to give this shadow angle. */
export const sunHeightNeeded = (km: number, angle: number) => km / Math.tan(angle * DEG);

export type P2 = [number, number];
// ---------- The Sun through the day ----------
/** Sun's declination and the equation of time (minutes), from the day of the year. */
export function solar(day: number, utc: number) {
  const g = ((2 * Math.PI) / 365) * (day - 1 + (utc - 12) / 24);
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const lon = -15 * (utc - 12 + eot / 60);
  return { dec: dec / DEG, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}
export function sunAltGlobe(lat: number, lon: number, day: number, utc: number) {
  const s = solar(day, utc);
  return Math.asin(clamp(Math.sin(lat * DEG) * Math.sin(s.dec * DEG) + Math.cos(lat * DEG) * Math.cos(s.dec * DEG) * Math.cos((lon - s.lon) * DEG), -1, 1)) / DEG;
}
export const FLAT_SUN_KM = 5000;
/** Position on the usual flat map: north pole in the middle, distances true along each meridian. */
export const flatXY = (lat: number, lon: number): P2 => {
  const r = (90 - lat) * KM_PER_DEG;
  return [r * Math.sin(lon * DEG), -r * Math.cos(lon * DEG)];
};
export function sunAltFlat(lat: number, lon: number, day: number, utc: number) {
  const s = solar(day, utc), a = flatXY(lat, lon), b = flatXY(s.dec, s.lon);
  return Math.atan2(FLAT_SUN_KM, Math.hypot(a[0] - b[0], a[1] - b[1])) / DEG;
}
/** Hours in the day with the Sun above the horizon. -0.833 allows for refraction and the Sun's width. */
export function daylight(f: typeof sunAltGlobe, lat: number, lon: number, day: number) {
  let n = 0;
  for (let i = 0; i < 288; i++) if (f(lat, lon, day, i / 12) > -0.833) n++;
  return n / 12;
}

// ---------- Long-distance photographs ----------
/** The rule "8 inches per mile squared", in metres. It ignores the height of the camera. */
export const eightInches = (d: number) => 0.2032 * (d / 1609.344) ** 2;
/** How much air bending (k) would leave exactly this much hidden. Null if no ordinary value does. */
export function bendingNeeded(d: number, eye: number, hidden: number) {
  if (hidden <= 0 || hidden > hiddenHeight(d, eye, -1)) return null;
  let lo = -1, hi = 0.99; // more bending always hides less
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (hiddenHeight(d, eye, m) > hidden) lo = m; else hi = m; }
  return lo;
}
/** Height on the object that sits at the waterline. Positions are pixels down the photograph. */
export const heightAtWater = (top: number, water: number, topHeight: number, pxPerM: number) => topHeight - (water - top) / pxPerM;

// ---------- Canal ----------
/** How far the water stands above a straight line drawn between two points on it, x metres along a stretch of length L. */
export const waterBulge = (x: number, L: number, k = 0) => (x * (L - x)) / (2 * effectiveRadius(k));

// ---------- Spin ----------
export const SPIN = 360 / 23.9345; // degrees an hour, against the stars
export type V3 = [number, number, number];
/** Where a free gyroscope that started out pointing due east points later, as [east, north, up]. */
export function gyroAxis(lat: number, hours: number): V3 {
  const t = SPIN * hours * DEG, a = lat * DEG;
  return [Math.cos(t), -Math.sin(a) * Math.sin(t), Math.cos(a) * Math.sin(t)];
}
/** Share of your weight that the spin cancels at this latitude. */
export const spinLift = (lat: number) => ((2 * Math.PI / 86164) ** 2 * R_M * Math.cos(lat * DEG) ** 2) / 9.81;

// ---------- Flights ----------
export const sphere = (lat: number, lon: number): V3 => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
const angle = (a: V3, b: V3) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
export type LatLon = [number, number];
export const globeKm = (a: LatLon, b: LatLon) => R_KM * angle(sphere(...a), sphere(...b));
export const flatKm = (a: LatLon, b: LatLon) => { const p = flatXY(...a), q = flatXY(...b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
/** A point part of the way along the shortest route on the globe. */
export function along(a: LatLon, b: LatLon, f: number): V3 {
  const p = sphere(...a), q = sphere(...b), w = angle(p, q), s = Math.sin((1 - f) * w) / Math.sin(w), t = Math.sin(f * w) / Math.sin(w);
  return [p[0] * s + q[0] * t, p[1] * s + q[1] * t, p[2] * s + q[2] * t];
}

// ---------- Stars ----------
/** Direction to a star, as [east, north, up]. Hour angle in degrees, west positive. */
export function starGlobe(dec: number, ha: number, lat: number): V3 {
  const d = dec * DEG, h = ha * DEG, a = lat * DEG;
  return [-Math.cos(d) * Math.sin(h), Math.sin(d) * Math.cos(a) - Math.cos(d) * Math.cos(h) * Math.sin(a), Math.sin(a) * Math.sin(d) + Math.cos(a) * Math.cos(d) * Math.cos(h)];
}
/** The same star on a flat Earth: fixed to a sheet 5,000 km up that turns above the North Pole. */
export function starFlat(dec: number, ha: number, lat: number): V3 {
  const p = flatXY(dec, -ha), o = flatXY(lat, 0), e = p[0] - o[0], n = p[1] - o[1], l = Math.hypot(e, n, FLAT_SUN_KM);
  return [e / l, n / l, FLAT_SUN_KM / l];
}
export const polarisFlat = (lat: number) => Math.atan(FLAT_SUN_KM / Math.max(1e-6, (90 - lat) * KM_PER_DEG)) / DEG;

// ---------- Level flight ----------
/** Degrees the nose turns downwards each minute to stay level with the ground. */
export const noseRate = (kmh: number) => kmh / 60 / R_KM / DEG;
/** Height after flying dead straight, starting level, in km. */
export const straightHeight = (h: number, km: number) => Math.hypot(R_KM + h, km) - R_KM;
