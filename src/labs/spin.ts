import { DEG, SPIN, clamp, gyroAxis, spinLift } from "../physics";
import { deg, label, line, tag, type Lab, type State, type V3, type View } from "./types";

const both = (v: View) => v.mode === "split";
const shift = (v: View) => (both(v) ? v.w / v.h / 4 : 0);
const lens = (v: View) => { const a = v.w / v.h; return Math.min(1.75, a * (both(v) ? 1.08 : 2)); };
const CAM: V3 = [0, 1.5, -7.4], PITCH = -Math.atan2(1.85, 7.4);
// Room axes: x east, y up, z north. The camera looks north.
const room = (a: V3): V3 => [a[0], a[2], a[1]];
function px(p: V3, side: -1 | 1, v: View): [number, number] {
  const y = p[1] - CAM[1], z = p[2] - CAM[2], c = Math.cos(PITCH), s = Math.sin(PITCH), Y = y * c - z * s, Z = z * c + y * s;
  return [v.w / 2 + (side * shift(v) + (lens(v) * p[0]) / Z) * v.h, v.h / 2 - ((lens(v) * Y) / Z) * v.h];
}
const drift = (s: State) => Math.acos(clamp(gyroAxis(s.lat, s.t)[0], -1, 1)) / DEG;

const frag = `
uniform vec3 uAxis; uniform float uShift;
vec3 A,X,F; float mt;
float tor(vec3 p,vec3 n,float R,float r,float w){ float h=dot(p,n), q=length(p-n*h)-R; vec2 k=abs(vec2(q,h))-vec2(r,w); return length(max(k,0.))+min(max(k.x,k.y),0.)-.012; }
float cyl(vec3 p,vec3 a,float R,float h){ float y=dot(p,a), q=length(p-a*y); vec2 k=vec2(q-R,abs(y)-h); return length(max(k,0.))+min(max(k.x,k.y),0.)-.012; }
float map(vec3 p){
  float d=p.y+1.9; mt=0.;
  float b=min(cyl(p+vec3(0,1.84,0),vec3(0,1,0),.72,.05),cyl(p+vec3(0,1.60,0),vec3(0,1,0),.075,.24)); if(b<d){d=b;mt=1.;}
  // fork, which turns about the vertical
  float y=max(tor(p,F,1.32,.035,.06),p.y-.02); y=min(y,cyl(p-X*1.32,X,.09,.05)); y=min(y,cyl(p+X*1.32,X,.09,.05)); y=min(y,cyl(vec3(p.x,p.y,p.z)-X*clamp(dot(p,X)>0.?1.18:-1.18,-1.18,1.18),X,.035,.13)); if(y<d){d=y;mt=1.;}
  // ring, which tips inside the fork
  float r=tor(p,normalize(cross(A,X)),1.04,.032,.055); if(r<d){d=r;mt=2.;}
  // axle and wheel
  float w=cyl(p,A,.035,1.0); if(w<d){d=w;mt=2.;}
  w=min(tor(p,A,.68,.10,.13),max(cyl(p,A,.62,.035),-(.0))); w=min(w,cyl(p,A,.15,.12)); if(w<d){d=w;mt=3.;}
  float c=cyl(p-A*1.16,A,.055,.07); if(c<d){d=c;mt=4.;}
  return d;
}
vec3 env(vec3 r){ float w=smoothstep(.25,.3,r.x+.3*r.y)*smoothstep(.95,.9,r.y)*smoothstep(-.2,-.1,-r.z)*smoothstep(.02,.05,abs(fract(r.y*2.2)-.5)); return mix(vec3(.10,.09,.085),vec3(.42,.44,.46),smoothstep(-.3,.9,r.y))+w*vec3(2.2,2.3,2.4); }
void main(){
  bool fl=flatSide(); vec2 p=screen(); if(uShift>0.) p.x+=fl?-uShift:uShift;
  A=fl?vec3(1,0,0):uAxis; float l=length(A.xz); X=l<1e-3?vec3(0,0,1):vec3(A.z,0,-A.x)/l; F=cross(X,vec3(0,1,0));
  vec3 o=vec3(${CAM.map((n) => n.toFixed(3)).join(",")}), d=camRay(p); float t=4.5; bool hit=false;
  for(int i=0;i<110;i++){ float h=map(o+d*t); if(h<.0012*t*.4){hit=true;break;} t+=h*.95; if(t>30.) break; }
  vec3 wall=mix(vec3(.105,.12,.125),vec3(.23,.25,.255),smoothstep(-.5,.7,p.y))*(1.-.35*length(p*vec2(.7,1.))); vec3 col=wall;
  if(hit){
    vec3 q=o+d*t; map(q); float m=mt; vec2 e=vec2(.0015,0); vec3 n=normalize(vec3(map(q+e.xyy)-map(q-e.xyy),map(q+e.yxy)-map(q-e.yxy),map(q+e.yyx)-map(q-e.yyx)));
    vec3 S=normalize(vec3(.62,.80,-.42)); float s=1.,k=.03; for(int i=0;i<26;i++){ float h=map(q+n*.01+S*k); s=min(s,9.*h/k); k+=clamp(h,.03,.3); if(k>5.) break; } s=clamp(s,0.,1.);
    float ao=clamp(map(q+n*.18)/.18,0.,1.)*.6+.4; float nl=max(dot(n,S),0.);
    if(m<.5){ vec2 g=q.xz*vec2(.9,7.); float gr=fbm(g*3.+n2(q.xz*2.)*1.5); vec3 wood=mix(vec3(.060,.030,.016),vec3(.17,.090,.045),gr)*(.8+.4*n2(vec2(q.z*1.4,3.))); wood*=smoothstep(.0,.02,abs(fract(q.z*.7+.35)-.5)*.1+.012);
      vec3 rf=reflect(d,n); float fr=.04+.5*pow(1.-max(dot(n,-d),0.),5.); col=wood*(nl*s*vec3(2.1,1.95,1.75)+vec3(.35,.38,.42)*ao)+env(rf)*fr*.35; col=mix(col,wall,smoothstep(7.,24.,t)); }
    else { vec3 base=m<1.5?vec3(.16,.17,.18):m<2.5?vec3(.62,.63,.64):m<3.5?vec3(.78,.52,.20):vec3(.75,.06,.03);
      vec3 rf=reflect(d,n); if(m>2.5&&m<3.5){ vec3 r=q-A*dot(q,A); vec3 tn=normalize(cross(A,r)); float an=atan(dot(r,X),dot(r,cross(A,X))); rf=normalize(rf+tn*.10*sin(an*3.+uTime*31.)); }
      vec3 h=normalize(S-d); float sp=pow(max(dot(n,h),0.),m<1.5?30.:90.); vec3 fr=base+(1.-base)*pow(1.-max(dot(n,-d),0.),5.);
      col=m>3.5?base*(nl*s*2.+.35*ao):env(rf)*fr*ao*(m<1.5?.55:1.)+base*(nl*s*.9+.10)+fr*sp*s*2.2; }
  }
  put(col*.8);
}`;

const LATS: [string, number][] = [["North Pole", 90], ["London", 51.5], ["Equator", 0], ["Sydney", -33.9]];

export const spin: Lab = {
  id: "spin",
  tab: "Spin",
  title: "Leave a gyroscope running for a day",
  lead: "A spinning wheel in free gimbals keeps pointing the same way in space. It starts out pointing due east. If the ground under it turns, it will seem to drift.",
  sideBySide: true,
  models: ["Spinning globe", "Still, flat Earth"],
  detail: 900_000,
  moving: true,
  defaults: { lat: 51.5, t: 3, run: 0 },
  controls: [
    { kind: "action", id: "run", label: "Run 24 hours" },
    { kind: "range", id: "t", label: "Time running", min: 0, max: 24, step: 0.05, fmt: (v) => `${Math.floor(v + 1e-6)} h ${String(Math.round(((v + 1e-6) % 1) * 60)).padStart(2, "0")} min` },
    { kind: "range", id: "lat", label: "Latitude", min: -90, max: 90, step: 0.5, fmt: (v) => `${Math.abs(v).toFixed(1)}° ${v < 0 ? "south" : "north"}`, marks: LATS },
  ],
  frag,
  textures: [],
  uniforms: (s, v) => ({ uAxis: room(gyroAxis(s.lat, s.t)), uShift: shift(v), uF: lens(v), uPitch: PITCH }),
  overlay(g, s, v) {
    const one = (side: -1 | 1, a: V3, d: number, m: "globe" | "flat") => {
      const w = both(v) ? side : 1, at = (p: V3) => px(p, w as -1 | 1, v), o = at([0, 0, 0]), e = at([1.75, 0, 0]);
      line(g, o[0], o[1], e[0], e[1], "rgba(255,255,255,.75)", 1.25, [4, 5]);
      const tip = at(room(a).map((n) => n * 1.6) as V3);
      line(g, o[0], o[1], tip[0], tip[1], m === "globe" ? "#8fd0ff" : "#ffb56b", 2);
      g.strokeStyle = m === "globe" ? "#8fd0ff" : "#ffb56b"; g.lineWidth = 2; g.beginPath();
      if (d > 1 && m === "globe") { for (let i = 0; i <= 60; i++) { const p = at(room(gyroAxis(s.lat, (s.t * i) / 60)).map((n) => n * 1.42) as V3); if (i) g.lineTo(...p); else g.moveTo(...p); } g.stroke(); }
      const b = at([0, -1.9, 0]);
      tag(g, d > 0.05 ? `Drifted ${deg(d, 0)}` : "No drift", o[0], Math.min(b[1] + 34, v.h - 78), m, "center");
      if (v.w > 560 && m === "globe") label(g, "Start, due east", e[0] + 4, e[1] + 14, { size: 12, align: e[0] > v.w - 100 ? "right" : "center" });
    };
    if (v.mode !== "flat") one(-1, gyroAxis(s.lat, s.t), drift(s), "globe");
    if (v.mode !== "globe") one(1, [1, 0, 0], 0, "flat");
  },
  onSet(s, id) { if (id === "t") s.run = 0; },
  act(s) { if (s.run) s.run = 0; else { s.t = 0; s.run = 24; } },
  tick(s, dt) { if (!s.run) return false; s.t = Math.min(24, s.t + dt * 2); if (s.t >= 24) s.run = 0; return true; },
  readings: (s) => [
    ["Drift so far", deg(drift(s), 0), "0°"],
    ["Drift each hour", deg(SPIN), "0°"],
    ["Speed of the turn", "half a clock's hour hand", "none"],
    ["Weight you lose to the spin here", `${(spinLift(s.lat) * 100).toFixed(2)}%`, "none"],
  ],
  plot: (s) => ({
    x: { label: "Hours", min: 0, max: 24, ticks: [0, 6, 12, 18, 24] },
    y: { label: "Angle from the start", min: 0, max: 180, ticks: [0, 90, 180], fmt: (n) => `${n}°` },
    globe: (x) => drift({ ...s, t: x }), flat: () => 0, now: s.t, scrub: ["t", 1],
  }),
  notes: [
    "You feel changes in motion, not motion itself. A turn that takes a whole day is so gentle that nothing in your body can sense it, just as you can't see an hour hand move. A sensitive enough instrument can.",
    "In the 2018 documentary Behind the Curve, a flat-Earth group bought a ring laser gyroscope for about $20,000 to show there was no spin. Bob Knodel said on camera that when they turned it on they were “picking up a drift. A 15 degree per hour drift”. Ships and aircraft find north using this same effect.",
    "The model here has perfect bearings. A real toy gyroscope drifts far more than this from friction, so you need a precision instrument for the test. One lying along the Earth's axis wouldn't drift at all, which is why it starts out pointing east.",
  ],
};
