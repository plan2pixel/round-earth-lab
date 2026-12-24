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
test("eclipse contacts match the published times for 14 March 2025", () => {
  const at = (r: number) => Math.sqrt(r * r - P.ECL.offset ** 2) / P.ECL.rate;
  near(P.ECL.mid - at(P.ECL.umbra + P.ECL.moon), 5 * 60 + 9.42, 0.5); // U1
  near(P.ECL.mid - at(P.ECL.umbra - P.ECL.moon), 6 * 60 + 26.0, 0.5); // U2
  near(P.ECL.mid + at(P.ECL.umbra - P.ECL.moon), 7 * 60 + 32.07, 0.5); // U3
  near(P.ECL.mid + at(P.ECL.umbra + P.ECL.moon), 8 * 60 + 48.35, 0.5); // U4
  near(P.ECL.mid - at(P.ECL.penumbra + P.ECL.moon), 3 * 60 + 57.2, 0.5); // P1
});
test("circle fit", () => {
  const c = P.circleThrough([5, 0], [0, 5], [-5, 0])!;
  near(c.r, 5, 1e-9);
});
test("the Sun's path", () => {
  near(P.solar(172, 12).dec, 23.44, 0.05);
  near(P.solar(355, 12).dec, -23.43, 0.05);
  near(P.daylight(P.sunAltGlobe, 51.5, 0, 355), 7.83, 0.15); // London, winter solstice: 7 h 50 min
  assert.equal(P.daylight(P.sunAltGlobe, -79.77, -83.32, 350), 24); // Union Glacier, mid December
  assert.equal(P.daylight(P.sunAltFlat, 51.5, 0, 355), 24); // a flat-map Sun never sets
});
