import { DEG, R_KM, FLAT_EDGE, dipFlat, dipGlobe, horizonKm, horizonRise, radiusFromDip } from "../physics";
import { INK, deg, label, line, num, tag, type Lab, type State, type View } from "./types";

// The picture is always 36 mm wide, like a full-frame photograph, so the lens numbers mean what they do on a real camera.
const lensF = (s: State, v: View) => ((s.lens / 36) * v.w) / v.h;
/** Tilt that keeps eye level and the globe's horizon both in the picture. */
const pitch = (s: State, v: View) => -Math.max(Math.atan(0.27 / lensF(s, v)), dipGlobe(s.h) * DEG - Math.atan(0.22 / lensF(s, v)));

// Looking south-west from above New Mexico: Baja California and the Gulf come into view.
const LAT = 33 * DEG, LON = -106 * DEG, HEAD = 238 * DEG;
const up = [Math.cos(LAT) * Math.cos(LON), Math.cos(LAT) * Math.sin(LON), Math.sin(LAT)];
const east = [-Math.sin(LON), Math.cos(LON), 0];
const north = [-Math.sin(LAT) * Math.cos(LON), -Math.sin(LAT) * Math.sin(LON), Math.cos(LAT)];
const fwd = up.map((_, i) => north[i] * Math.cos(HEAD) + east[i] * Math.sin(HEAD));
const right = up.map((_, i) => east[i] * Math.cos(HEAD) - north[i] * Math.sin(HEAD));

/** Which part of the globe is below, after flying this many km forwards. */
export function ground(km: number) {
  const a = km / R_KM, c = Math.cos(a), n = Math.sin(a);
  return [...right, ...up.map((u, i) => u * c + fwd[i] * n), ...fwd.map((f, i) => f * c - up[i] * n)];
}

export const frag = `
uniform float uHg,uHf,uTip; uniform vec2 uGo; uniform mat3 uM; float uH; uniform sampler2D uDay,uClouds;
const float R=6371.; const vec3 SUN=normalize(vec3(-.62,.78,-.28));
const vec3 BR=vec3(5.8,13.5,33.1)*1e-3; const float BM=1.5e-3; const float TOP=80.;
bool fl;
float alt(vec3 p){ if(fl) return p.y; float q=2.*R*p.y+dot(p,p); return q/(sqrt(R*R+q)+R); }
// distance to a shell at height a above the ground, near or far side; -1 if missed
vec2 shell(vec3 d,float a){
  if(fl){ if(abs(d.y)<1e-6) return vec2(-1.); float t=(a-uH)/d.y; return t>0.?vec2(t):vec2(-1.); }
  float b=(R+uH)*d.y, c=(uH-a)*(2.*R+uH+a), D=b*b-c; if(D<0.) return vec2(-1.);
  float s=sqrt(D); float q=b>0.?-(b+s):(-b+s); float t1=c/q, t2=q; return vec2(min(t1,t2),max(t1,t2));
}
float chap(float h,float H,float mu){ if(fl) return exp(-h/H)*H/max(mu,.02); float c=sqrt(1.5708*(R+h)/H); return exp(-h/H)*H*c/((c-1.)*max(mu,0.)+1.); }
vec3 tau(float h,float mu){ return BR*chap(h,8.,mu)+BM*1.1*chap(h,1.2,mu)+vec3(.65,1.88,.085)*1e-3*15.*smoothstep(45.,15.,h)/max(mu,.15); }
vec3 ground(vec3 p,float t){
  vec2 w=p.xz+uGo;
  vec3 n; if(fl){ float a=length(p.xz)/R; vec2 q=p.xz/max(length(p.xz),1e-4); n=vec3(q.x*sin(a),cos(a),q.y*sin(a)); } else n=normalize(vec3(p.x,R+p.y,p.z));
  vec3 e=uM*n; vec2 uv=vec2(atan(e.y,e.x)/(2.*PI)+.5,.5-asin(clamp(e.z,-1.,1.))/PI);
  float foot=t/(uF*uRes.y); float g=max(foot/max(-normalize(p-vec3(0,uH,0)).y,.03),foot);
  float lod=clamp(log2(g/9.8),0.,8.);
  vec3 c=lin(textureLod(uDay,uv,lod).rgb)*vec3(1.12,1.12,1.0);
  float water=smoothstep(.0,.06,c.b-c.r);
  float dt=(fbm(w*.55+90.)-.48)*smoothstep(3.,.3,g)+(fbm(w*6.)-.48)*smoothstep(.25,.02,g);
  c*=1.+dt*mix(1.5,.35,water);
  // clouds seen from above
  float base=textureLod(uClouds,uv,lod).r;
  vec2 q=w*.13; q+=(vec2(n2(q*3.1),n2(q*3.1+70.))-.5)*.35; float s=fbm(q)*.62+fbm(q*7.3+31.)*.38*smoothstep(9.,1.,g)+.19*smoothstep(1.,9.,g);
  vec2 q2=q-SUN.xz/SUN.y*.35; float s2=fbm(q2)*.62+.38*fbm(q2*7.3+31.)*smoothstep(9.,1.,g)+.19*smoothstep(1.,9.,g);
  float th=.60-.17*base; float lo=smoothstep(3.,.9,g), wd=mix(.16,.09,lo), k=smoothstep(th,th+wd,s)*lo, k2=smoothstep(th,th+wd,s2)*lo; float far=smoothstep(.30,.95,base+(fbm(w*.022)-.48)*.5)*(1.-lo); k=max(k,far); k2=max(k2,far);
  c*=1.-.45*k2;
  c=mix(c,vec3(.80)*(1.-.25*smoothstep(th+.05,th+.25,s2)),k*.93);
  return c;
}
vec3 sky(vec3 d){
  vec3 o=vec3(0,uH,0); vec2 g=shell(d,0.); bool hit=g.x>0.&&d.y<0.;
  if(fl&&hit&&g.x*length(d.xz)>${FLAT_EDGE.toFixed(1)}) hit=false;
  float t0=0.,t1; vec2 a=shell(d,TOP);
  if(uH>TOP){ if(a.x<=0.) return vec3(0); t0=a.x; t1=fl?t0+4000.:a.y; } else t1=fl?(d.y>0.?a.x:4000.):a.y;
  if(hit) t1=g.x; if(fl) t1=min(t1,t0+4000.);
  float pw=mix(2.2,1.,smoothstep(5.,90.,uH)); if(fl) pw=2.6;
  float mu=dot(d,SUN), pr=.0597*(1.+mu*mu), gg=.76, pm=.1194*(1.-gg*gg)*(1.+mu*mu)/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));
  vec3 L=vec3(0),T=vec3(1); const int N=28; float prev=0.;
  for(int i=0;i<N;i++){
    float s1=pow(float(i+1)/float(N),pw); float ds=(s1-prev)*(t1-t0); float t=t0+(t1-t0)*mix(prev,s1,.5); prev=s1;
    vec3 p=o+d*t; float h=max(alt(p),0.); float rr=exp(-h/8.), rm=exp(-h/1.2);
    vec3 up=fl?vec3(0,1,0):normalize(vec3(p.x,R+p.y,p.z));
    vec3 ex=BR*rr+BM*1.1*rm; vec3 st=exp(-ex*ds); vec3 S=(BR*rr*(pr+.035)+BM*rm*(pm+.03))*exp(-tau(h,dot(up,SUN)));
    L+=T*S*(1.-st)/max(ex,vec3(1e-7)); T*=st;
  }
  vec3 col=L*9.5;
  if(hit){ vec3 p=o+d*g.x; vec3 up=fl?vec3(0,1,0):normalize(vec3(p.x,R+p.y,p.z)); float nl=max(dot(up,SUN),0.); col+=T*ground(p,g.x)*(exp(-tau(0.,nl))*nl*2.0+vec3(.05,.08,.13)); }
  return col;
}
void main(){ fl=flatSide(); uH=fl?uHf:uHg; vec3 d=camRay(screen()); if(!fl){ float a=cos(uTip),b=sin(uTip); d=vec3(d.x,d.y*a+d.z*b,d.z*a-d.y*b); } vec3 c=sky(d)*.46; float y=dot(c,vec3(.3,.59,.11)); put(max(mix(vec3(y),c,1.22),0.)); }`;

const yOf = (below: number, s: State, v: View) => v.h / 2 - lensF(s, v) * Math.tan(-below * DEG - pitch(s, v)) * v.h;

/** Screen height of the globe's horizon at a given x, found by stepping down until the ray points at the dip angle. */
function limbY(x: number, s: State, v: View) {
  const f = lensF(s, v), a = pitch(s, v), px = (x - v.w / 2) / v.h, want = -Math.sin(dipGlobe(s.h) * DEG);
  let lo = -3, hi = 1;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2, up = (m * Math.cos(a) + f * Math.sin(a)) / Math.hypot(px, m, f);
    if (up < want) lo = m; else hi = m;
  }
  return v.h / 2 - lo * v.h;
}

export const horizon: Lab = {
  id: "horizon",
  tab: "Horizon",
  title: "Climb and watch the horizon drop",
  lead: "The dashed line is eye level, as a surveyor's level would show it. Climb, and measure how far below it the horizon falls.",
  wheel: "h",
  wheelDoes: "climb",
  defaults: { h: 39, lens: 50, ruler: 0 },
  controls: [
    { kind: "range", id: "h", label: "Height", min: 0.1, max: 420, log: true, fmt: (v) => (v < 1 ? `${Math.round(v * 1000)} m` : `${v.toFixed(v < 100 ? 1 : 0)} km`), marks: [["Hill", 0.3], ["Airliner", 11], ["Concorde", 18], ["Stratos jump", 39], ["Space Station", 420]] },
    { kind: "choice", id: "lens", label: "Camera lens", options: [["Wide, 24 mm", 24], ["Normal, 50 mm", 50]] },
    { kind: "choice", id: "ruler", label: "Straight edge", options: [["Off", 0], ["On", 1]] },
  ],
  frag,
  textures: ["uDay", "uClouds"],
  uniforms: (s, v) => ({ uHg: s.h, uHf: s.h, uTip: 0, uGo: [0, 0], uF: lensF(s, v), uPitch: pitch(s, v), uM: ground(0) }),
  overlay(g, s, v) {
    const level = yOf(0, s, v), dip = dipGlobe(s.h);
    line(g, 0, level, v.w, level, INK.white, 1.25, [9, 7]);
    label(g, "Eye level", 14, level - 14);
    const xg = v.mode === "split" ? Math.max(70, v.split * v.w * 0.5) : v.w / 2;
    const xf = v.mode === "split" ? v.split * v.w + (1 - v.split) * v.w * 0.5 : v.w / 2;
    const mark = (x: number, y: number, a: number, m: "globe" | "flat") => {
      const c = INK[m];
      if (y - level > 6) { line(g, x, level, x, y, c, 2); line(g, x - 9, y, x + 9, y, c, 2); }
      tag(g, `${deg(a)} below`, x + 14, y - level > 34 ? (level + y) / 2 : y + 18, m);
    };
    if (v.mode !== "flat") mark(xg, limbY(xg, s, v), dip, "globe");
    if (v.mode !== "globe") mark(xf, yOf(dipFlat(s.h), s, v), dipFlat(s.h), "flat");
    if (s.ruler && v.mode !== "flat") {
      const x2 = v.mode === "split" ? v.split * v.w : v.w;
      line(g, 0, limbY(0, s, v), x2, limbY(x2, s, v), "#ffe27a", 1.5);
    }
  },
  readings: (s) => [
    ["Horizon below eye level", deg(dipGlobe(s.h)), deg(dipFlat(s.h))],
    ["Curve across the picture", `${(horizonRise(s.h, s.lens) * 100).toFixed(1)}% of its width`, "none"],
    ["Distance to the horizon", `${num(horizonKm(s.h))} km`, `${num(FLAT_EDGE)} km (the edge)`],
    ["Earth's radius from this angle", `${num(radiusFromDip(s.h, dipGlobe(s.h)))} km`, "none"],
  ],
  plot: (s) => ({
    x: { label: "Height, km", min: 0.1, max: 420, log: true, ticks: [0.1, 1, 10, 100] },
    y: { label: "Degrees below eye level", min: 0, max: 21, ticks: [0, 5, 10, 15, 20] },
    globe: dipGlobe, flat: dipFlat, now: s.h, scrub: ["h", 1],
  }),
  notes: [
    "The curve is to scale. The picture is as wide as a full-frame photograph, and a normal 50 mm lens shows roughly what your eye does. From the Space Station that makes the middle of the horizon stand about 3% of the picture's width above its ends. A 24 mm wide lens nearly doubles that without anything about the Earth changing, so always ask which lens took a photo. NASA photograph ISS072-E-354948, taken from 415 km up with a 28 mm lens, shows a curve of 5.8%. The same sums used here give 5.4%, and a real lens bends the picture slightly.",
    "This is the test that needs no trust in photographs. Camera lenses can bend a straight horizon, but a level and an angle scale don't care about the lens. Al-Biruni used the same measurement from a mountain about a thousand years ago to work out the size of the Earth.",
    "From an airliner the horizon sits about 3° below eye level. That's easy to measure with a theodolite app, even though the curve itself is hard to see by eye at that height.",
    "Bending of light by the air is left out here. It makes the real angle slightly smaller, by up to a tenth near the ground and much less from high up.",
  ],
};
