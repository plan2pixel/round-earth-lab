import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../src/physics.ts";
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("horizon dip matches the standard surveying formula and recovers the radius", () => {
  near(P.dipGlobe(0.1), Math.sqrt((2 * 0.1) / 6371) / P.DEG, 0.001);
  near(P.dipGlobe(420), 20.26, 0.05);
  near(P.radiusFromDip(11, P.dipGlobe(11)), 6371, 0.5);
});
test("dip with refraction matches the navigator's 1.75' x sqrt(h)", () => {
  const h = 25, dip = Math.sqrt((2 * h) / P.effectiveRadius(0.16)) / P.DEG * 60;
  near(dip, 1.75 * Math.sqrt(h), 0.1);
});
test("nothing is hidden before the horizon, and more is hidden further out", () => {
  assert.equal(P.hiddenHeight(3000, 2, 0), 0);
  near(P.seaHorizon(2, 0), 5048, 2);
  near(P.hiddenHeight(20000, 2, 0), 17.55, 0.05);
  assert.ok(P.hiddenHeight(20000, 2, 0.13) < P.hiddenHeight(20000, 2, 0));
});
test("one flat Sun height cannot fit every city", () => {
  const h = P.SITES.slice(1).map((s) => P.sunHeightNeeded(P.siteKm(s), s.lat - P.SOLSTICE_LAT));
  assert.ok(Math.max(...h) - Math.min(...h) > 1000);
  for (const s of P.SITES) near((P.siteKm(s) / (s.lat - P.SOLSTICE_LAT)) * 360, 40030, 1);
});
test("the horizon's curve in a photograph matches a separate 3D projection", () => {
  // worked out apart from the app, by projecting points on a 3D sphere's horizon through a pinhole camera
  near(P.horizonRise(420, 24) * 100, 6.2, 0.06);
  near(P.horizonRise(420, 50) * 100, 3.2, 0.06);
  near(P.horizonRise(39, 50) * 100, 0.97, 0.01);
  near(P.horizonRise(11, 50) * 100, 0.51, 0.01);
});
test("the Sun's path", () => {
  near(P.solar(172, 12).dec, 23.44, 0.05);
  near(P.solar(355, 12).dec, -23.43, 0.05);
  near(P.daylight(P.sunAltGlobe, 51.5, 0, 355), 7.83, 0.15); // London, winter solstice: 7 h 50 min
  assert.equal(P.daylight(P.sunAltGlobe, -79.77, -83.32, 350), 24); // Union Glacier, mid December
  assert.equal(P.daylight(P.sunAltFlat, 51.5, 0, 355), 24); // a flat-map Sun never sets
});
test("long-distance photographs", () => {
  near(P.eightInches(1609.344 * 10), 20.32, 0.001);
  near(P.hiddenHeight(47900, 2, 0.13), 123, 1); // Turning Torso: more than half of 190 m, as photographed
  near(P.hiddenHeight(163 * 1609.344, 800 * 0.3048, 1 / 7), 9013 * 0.3048, 15); // Canigou, against a published calculator
  for (const k of [0, 0.13, 0.4]) near(P.bendingNeeded(91000, 5, P.hiddenHeight(91000, 5, k))!, k, 1e-6);
  assert.equal(P.bendingNeeded(91000, 5, 0), null);
  near(P.heightAtWater(100, 400, 190, 2), 40, 1e-9);
});
test("the Bedford canal: Oldham measured the middle marker about 6 ft high", () => {
  near(P.waterBulge(4828, 9656), 1.83, 0.01);
  near(P.waterBulge(4828, 9656, 0.13), 1.59, 0.01);
});
test("a free gyroscope drifts 15.04 degrees an hour about the pole", () => {
  for (const lat of [-34, 0, 51.5, 90]) {
    const a = P.gyroAxis(lat, 1), b = P.gyroAxis(lat, 0);
    near(Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / P.DEG, 15.04, 0.01);
    near(a[1] * Math.cos(lat * P.DEG) + a[2] * Math.sin(lat * P.DEG), 0, 1e-9); // stays square to the Earth's axis
  }
  near(P.spinLift(0) * 100, 0.345, 0.005);
});
test("Sydney to Santiago", () => {
  const syd: P.LatLon = [-33.946, 151.177], scl: P.LatLon = [-33.393, -70.786];
  near(P.globeKm(syd, scl), 11340, 40); // published route distance
  near(P.flatKm(syd, scl), 25680, 60);
  const m = P.along(syd, scl, 0.5); near(Math.hypot(...m), 1, 1e-9);
});
test("the stars turn about a point as high as your latitude", () => {
  for (const lat of [-34, 10, 51.5]) { const p = P.starGlobe(90, 123, lat); near(Math.asin(p[2]) / P.DEG, lat, 1e-6); near(p[0], 0, 1e-9); }
  const e = P.starGlobe(0, -90, 40); near(e[0], 1, 1e-9); // on the celestial equator, rises due east
  const f = P.starFlat(90, 50, -34); near(f[0], 0, 1e-9); assert.ok(f[1] > 0); // the flat sky's only centre is north
  near(P.polarisFlat(0), 26.6, 0.1);
});
test("level flight", () => {
  near(P.noseRate(900), 0.135, 0.001);
  near(P.straightHeight(11, 150) - 11, 1.76, 0.01);
});
