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
