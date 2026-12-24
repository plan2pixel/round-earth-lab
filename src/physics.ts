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

// ---------- Lunar eclipse of 14 March 2025 (all sizes in arcminutes) ----------
export const ECL = {
  moon: 14.88,
  umbra: 39.28,
  penumbra: 71.45,
  offset: 19.03, // closest approach of the Moon's centre to the middle of the shadow
  rate: 0.4632, // per minute
  mid: 6 * 60 + 58.78, // minutes after 00:00 UTC
};
/** Middle of the shadow relative to the Moon, x to the west (right), y to the north. */
export const shadowCentre = (min: number): [number, number] => [(min - ECL.mid) * ECL.rate, -ECL.offset];
export type P2 = [number, number];
export function circleThrough(a: P2, b: P2, c: P2): { x: number; y: number; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-3) return null;
  const q = (p: P2) => p[0] * p[0] + p[1] * p[1];
  const x = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / d;
  const y = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / d;
  return { x, y, r: Math.hypot(a[0] - x, a[1] - y) };
}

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
