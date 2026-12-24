import { DEG, FLAT_EDGE, FLAT_SUN_KM, clamp, daylight, flatXY, solar, sunAltFlat, sunAltGlobe } from "../physics";
import { deg, label, line, tag, type Lab, type State, type View } from "./types";

type V3 = [number, number, number];
export const PLACES: [string, number, number][] = [["Union Glacier, Antarctica", -79.77, -83.32], ["Sydney", -33.87, 151.21], ["Quito", -0.18, -78.47], ["London", 51.51, -0.13], ["Tromsø", 69.65, 18.96]];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const date = (d: number) => { const t = new Date(Date.UTC(2025, 0, Math.round(d))); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`; };
const clock = (h: number) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")} UTC`; };
const both = (v: View) => v.mode === "split";
const SCALE = 1 / FLAT_EDGE; // flat map drawn with radius 1
const SUN_UP = FLAT_SUN_KM * SCALE;

// ---------- Cameras. Both sit on a circle round the object and look at its middle. ----------
const DIST = 7;
const lensG = (v: View) => { const a = v.w / v.h; return both(v) ? Math.min(2.75, a * 1.6) : Math.min(2.75, a * 2.6); };
const lensF = (v: View) => { const a = v.w / v.h; return both(v) ? Math.min(3.0, a * 1.66) : Math.min(3.0, a * 2.8); };
const shift = (v: View) => (both(v) ? v.w / v.h / 4 : 0);
function basis(lat: number, lon: number): [V3, V3, V3] {
  const a = lat * DEG, b = lon * DEG;
  const out: V3 = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
  const right: V3 = [-Math.sin(b), Math.cos(b), 0];
  const up: V3 = [-Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a)];
  return [right, up, out];
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (lat: number, lon: number): V3 => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
const TILT = 40;
// In the flat map's own space x is towards 90°E, y towards the 180° meridian, z up.
const flatPoint = (lat: number, lon: number, up = 0): V3 => { const p = flatXY(lat, lon); return [p[0] * SCALE, p[1] * SCALE, up]; };

const frag = `
uniform mat3 uG,uFm; uniform float uFg,uFf,uShift; uniform vec3 uSun,uFsun; uniform sampler2D uDay,uNight,uClouds;
const float D=${DIST.toFixed(1)};
vec3 surf(vec2 uv,vec2 dx,vec2 dy){ return lin(textureGrad(uDay,uv,dx,dy).rgb); }
void main(){
  vec2 p=screen(); bool fl=flatSide(); if(uShift>0.) p.x+=fl?-uShift:uShift;
  float px=1./uRes.y; vec3 col=vec3(.0004,.0006,.001);
  vec2 sc=gl_FragCoord.xy/uRes.y*70.; vec2 id=floor(sc); float h=hash(id); if(h>.975){ vec2 o=vec2(fract(h*917.),fract(h*3571.))-.5; float m=fract(h*7919.); col+=vec3(.9,.95,1.)*m*m*m*.35*smoothstep(.10,0.,length(fract(sc)-.5-o*.7)); }
  if(!fl){
    vec3 d=normalize(vec3(p,-uFg)); vec3 o=vec3(0,0,D); float b=dot(o,d); float per=sqrt(max(dot(o,o)-b*b,0.)); 
    vec3 np=normalize(o-d*b); // closest approach, for the air at the rim
    vec3 S=vec3(dot(uG[0],uSun),dot(uG[1],uSun),dot(uG[2],uSun));
    float rim=smoothstep(1.055,1.,per)*step(1.,per); col+=vec3(.22,.48,1.)*rim*rim*rim*.75*smoothstep(-.18,.3,dot(np,S));
    float aa=smoothstep(1.+D*px/uFg*.7,1.-D*px/uFg*.7,per);
    if(aa>0.){ float disc=max(b*b-dot(o,o)+1.,0.); vec3 q=o+d*(-b-sqrt(disc)); vec3 n=normalize(q); vec3 e=uG*n;
      vec2 uv=vec2(atan(e.y,e.x)/(2.*PI)+.5,.5-asin(clamp(e.z,-1.,1.))/PI); vec2 dx=dFdx(uv),dy=dFdy(uv); dx.x=fract(dx.x+.5)-.5; dy.x=fract(dy.x+.5)-.5; if(per>1.){dx=vec2(0);dy=vec2(0);} 
      float nl=dot(n,S); vec3 a=surf(uv,dx,dy); float w=smoothstep(.0,.05,a.b-a.r*1.2); float cl=smoothstep(.12,.9,textureGrad(uClouds,uv,dx,dy).r); a=mix(a*1.2,vec3(.78),cl*.85);
      float day=smoothstep(-.02,.25,nl)*max(nl,.0)+.012*smoothstep(-.2,.05,nl); vec3 warm=mix(vec3(1.,.55,.30),vec3(1.,.97,.92),smoothstep(0.,.28,nl));
      vec3 c=a*day*warm*2.3; vec3 hv=normalize(S-d); c+=vec3(1.,.9,.7)*w*(1.-cl)*.7*pow(max(dot(n,hv),0.),90.)*step(0.,nl);
      vec3 li=lin(textureGrad(uNight,uv,dx,dy).rgb); c+=li*vec3(1.,.78,.5)*2.6*smoothstep(.06,-.14,nl)*(1.-cl*.7);
      float fr=pow(1.-max(dot(n,-d),0.),3.); c+=vec3(.20,.42,.85)*fr*.55*smoothstep(-.12,.35,nl); col=mix(col,c,aa); }
  } else {
    vec3 d=uFm*normalize(vec3(p,-uFf)); vec3 o=uFm[2]*D; float t=-o.z/d.z; vec3 q=o+d*t; float r=length(q.xy);
    float te=(-.035-o.z)/d.z; vec3 q2=o+d*te; float aa=D*px/uFf;
    if(length(q2.xy)<1.) col=vec3(.045,.05,.055);
    float m=smoothstep(1.+aa,1.-aa,r);
    if(m>0.){ float lon=atan(q.x,-q.y); vec2 uv=vec2(lon/(2.*PI)+.5,r); vec2 dx=dFdx(uv),dy=dFdy(uv); dx.x=fract(dx.x+.5)-.5; dy.x=fract(dy.x+.5)-.5;
      vec3 a=surf(uv,dx,dy)*1.2; float cl=smoothstep(.12,.9,textureGrad(uClouds,uv,dx,dy).r); a=mix(a,vec3(.78),cl*.6);
      vec3 l=uFsun-q; float dd=dot(l,l); float E=l.z/sqrt(dd)*uFsun.z*uFsun.z/dd; vec3 c=a*(sqrt(E)*1.5*smoothstep(0.,.05,E)+.03)*mix(vec3(1.,.80,.58),vec3(1.,.97,.92),smoothstep(0.,.5,E)); col=mix(col,c,m); }
    // the small nearby Sun, 5,000 km up
    vec3 w=o-uFsun; float b=dot(w,d); float per=sqrt(max(dot(w,w)-b*b,0.)); col+=vec3(1.,.78,.45)*.0022/(per*per+.0010); col=mix(col,vec3(9.,8.,6.4),smoothstep(.030+aa,.030-aa,per));
  }
  put(col*.95);
}`;

const flatBasis = (s: State) => {
  // camera outside the southern edge of the map, turned by dragging
  const b = basis(TILT, -90 + s.turn);
  return b;
};
function globePx(p: V3, s: State, v: View): [number, number, boolean] {
  const [r, u, o] = basis(s.vlat, s.vlon), z = DIST - dot(p, o), x = v.w / 2 - shift(v) * v.h;
  return [x + ((dot(p, r) * lensG(v)) / z) * v.h, v.h / 2 - ((dot(p, u) * lensG(v)) / z) * v.h, dot(p, o) > 1 / DIST];
}
function flatPx(p: V3, s: State, v: View): [number, number] {
  const [r, u, o] = flatBasis(s), z = DIST - dot(p, o), x = v.w / 2 + shift(v) * v.h;
  return [x + ((dot(p, r) * lensF(v)) / z) * v.h, v.h / 2 - ((dot(p, u) * lensF(v)) / z) * v.h];
}
const face = (s: State) => { const p = PLACES[s.place]; s.vlat = clamp(p[1] * 0.72, -62, 62); s.vlon = p[2]; };

export const sun: Lab = {
  id: "sun",
  tab: "Midnight Sun",
  title: "Follow the Sun for 24 hours",
  lead: "In December 2024 a group with both flat-Earth and globe supporters flew to Union Glacier in Antarctica and filmed the Sun staying up all day and all night. Run the same 24 hours here.",
  sideBySide: true,
  models: ["Globe", "Flat map"],
  defaults: { place: 0, day: 349, utc: 5.5, run: 0, vlat: -57, vlon: -83, turn: 0 },
  controls: [
    { kind: "choice", id: "place", label: "Stand at", options: PLACES.map((p, i) => [p[0].split(",")[0], i]) },
    { kind: "action", id: "run", label: "Run 24 hours" },
    { kind: "range", id: "utc", label: "Time", min: 0, max: 24, step: 0.05, fmt: clock },
    { kind: "range", id: "day", label: "Date", min: 1, max: 365, step: 1, fmt: date, marks: [["March equinox", 79], ["June solstice", 172], ["Antarctic trip", 349]] },
  ],
  frag,
  textures: ["uDay", "uNight", "uClouds"],
  uniforms(s, v) {
    const p = solar(s.day, s.utc), f = flatPoint(p.dec, p.lon, SUN_UP);
    return { uG: basis(s.vlat, s.vlon).flat(), uFm: flatBasis(s).flat(), uFg: lensG(v), uFf: lensF(v), uShift: shift(v), uSun: unit(p.dec, p.lon), uFsun: f };
  },
  overlay(g, s, v) {
    const [name, lat, lon] = PLACES[s.place];
    const pin = (x: number, y: number, a: number, m: "globe" | "flat") => {
      g.fillStyle = "rgba(8,16,20,.55)"; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
      if (v.w < 560 && both(v)) { tag(g, a > -0.833 ? `Sun ${deg(Math.max(a, 0), 0)} up` : `Night, ${deg(-a, 0)} down`, x, y + 24, m, "center", 13); return; }
      const flip = x > v.w - 190;
      label(g, name.split(",")[0], x + (flip ? -14 : 14), y - 9, { align: flip ? "right" : "left" });
      tag(g, a > -0.833 ? `Sun ${deg(Math.max(a, 0), 0)} up` : `Night, Sun ${deg(-a, 0)} down`, x + (flip ? -14 : 14), y + 14, m, flip ? "right" : "left", 13);
    };
    if (v.mode !== "flat") {
      const [x, y, front] = globePx(unit(lat, lon), s, v), a = sunAltGlobe(lat, lon, s.day, s.utc);
      if (front) pin(x, y, a, "globe");
    }
    if (v.mode !== "globe") {
      const [x, y] = flatPx(flatPoint(lat, lon), s, v), p = solar(s.day, s.utc);
      const a = flatPx(flatPoint(p.dec, p.lon), s, v), b = flatPx(flatPoint(p.dec, p.lon, SUN_UP), s, v);
      line(g, a[0], a[1], b[0], b[1], "rgba(255,226,150,.8)", 1.25, [4, 4]);
      pin(x, y, sunAltFlat(lat, lon, s.day, s.utc), "flat");
    }
    label(g, `${date(s.day)}, ${clock(s.utc)}`, 14, 22, { weight: 600 });
  },
  onSet(s, id) { if (id === "place") face(s); if (id === "utc") s.run = 0; },
  act(s) { s.run = s.run ? 0 : 24; },
  tick(s, dt) { if (!s.run) return false; const d = Math.min(s.run, dt * 2); s.utc = (s.utc + d) % 24; s.run = Math.max(0, s.run - d); return true; },
  drag: {
    hint: "Drag to turn",
    move(dx, dy, x, _y, s, v) {
      if (v.mode === "flat" || (v.mode === "split" && x > v.w / 2)) s.turn -= (dx / v.h) * 90;
      else { s.vlon -= (dx / v.h) * 110; s.vlat = clamp(s.vlat + (dy / v.h) * 110, -85, 85); }
    },
  },
  readings(s) {
    const [, lat, lon] = PLACES[s.place], other = PLACES[s.place === 3 ? 0 : 3], d = (f: typeof sunAltGlobe, p = PLACES[s.place]) => { const h = daylight(f, p[1], p[2], s.day); return h >= 24 ? "24 h, never sets" : h <= 0 ? "0 h, never rises" : `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`; };
    let lo = 90, hi = -90, flo = 90, fhi = -90;
    for (let i = 0; i < 96; i++) { const a = sunAltGlobe(lat, lon, s.day, i / 4), b = sunAltFlat(lat, lon, s.day, i / 4); lo = Math.min(lo, a); hi = Math.max(hi, a); flo = Math.min(flo, b); fhi = Math.max(fhi, b); }
    return [
      ["Daylight on this date", d(sunAltGlobe), d(sunAltFlat)],
      ["Lowest and highest Sun", `${deg(lo, 0)} to ${deg(hi, 0)}`, `${deg(flo, 0)} to ${deg(fhi, 0)}`],
      [`Daylight in ${other[0].split(",")[0]}, same day`, d(sunAltGlobe, other), d(sunAltFlat, other)],
    ];
  },
  plot(s) {
    const [, lat, lon] = PLACES[s.place];
    return {
      x: { label: "Time, UTC", min: 0, max: 24, ticks: [0, 6, 12, 18, 24], fmt: (v) => `${v}:00` },
      y: { label: "Sun's height in the sky", min: -90, max: 90, ticks: [-90, -45, 0, 45, 90], fmt: (v) => `${v}°` },
      globe: (x) => sunAltGlobe(lat, lon, s.day, x), flat: (x) => sunAltFlat(lat, lon, s.day, x), now: s.utc,
      lines: [{ y: 0, name: "horizon" }],
    };
  },
  notes: [
    "On the usual flat map the Sun circles about 5,000 km above the ground. Work out the angle to it from anywhere on that map and it never reaches the horizon, so there would be no sunset anywhere. London's winter night, which is over 16 hours long, can't happen.",
    "Flat-Earth supporters often answer that the Sun shines downwards like a spotlight. Then the middle of Antarctica is the hard case. On this map Antarctica is a ring round the outside, so a Sun on the far side of the map is tens of thousands of kilometres away, and still has to light it at midnight while cities much closer are dark.",
    "The globe's figures use the standard formula for the Sun's position, good to a fraction of a degree. The flat map's figures are plain trigonometry on the most widely shared version of that map.",
  ],
};
