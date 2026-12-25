import { DEG, SITES, SOLSTICE_LAT, shadowFlat, shadowGlobe, siteKm, sunHeightNeeded } from "../physics";
import { INK, deg, label, lens, line, num, tag, type Lab, type State, type View } from "./types";

const PITCH = -34 * DEG, YAW = 62 * DEG, DIST = 4.6, F = 1.35;
const LOOK = [0, 0.26, 0.1];
const angles = (s: State) => { const km = siteKm(SITES[s.site]); return [shadowGlobe(km), shadowFlat(km, s.sun)] as const; };
const f = (v: View) => (v.mode === "split" ? F * Math.min(1, v.w / v.h / 1.98) * 0.92 : lens(F, v));
const shift = (v: View) => (v.mode === "split" ? v.w / v.h / 4 : 0);

const frag = `
uniform float uZg,uZf,uShift; uniform vec3 uCam; uniform float uYaw;
vec3 S; 
float capsule(vec3 ro,vec3 rd,float h,float r,out vec3 n){ // upright rod, base at the origin
  vec2 o=ro.xz,d=rd.xz; float a=dot(d,d),b=dot(o,d),c=dot(o,o)-r*r,D=b*b-a*c; if(D<0.) return -1.; float t=(-b-sqrt(D))/a; float y=ro.y+rd.y*t; if(t>0.&&y>0.&&y<h){ n=vec3((o+d*t)/r,0.).xzy; return t; } return -1.; }
float ball(vec3 ro,vec3 rd,vec3 c,float r,out vec3 n){ vec3 q=ro-c; float b=dot(q,rd),D=b*b-dot(q,q)+r*r; if(D<0.) return -1.; float t=-b-sqrt(D); n=(q+rd*t)/r; return t; }
// how much of the Sun's disc the rod covers, seen from p
float sunlit(vec3 p){
  float hw=.00465; float s=1.; // Sun's half width in radians
  vec3 u=vec3(0,1,0); float b=dot(S,u), e=dot(p,S), g=dot(p,u), k=max(1.-b*b,1e-4);
  float h=clamp((g-b*e)/k,0.,1.), t=max(h*b-e,0.); float d=length(p+S*t-u*h);
  if(t>.0) s=min(s,smoothstep(-1.,1.,(d-.016)/max(t*hw,.0012)));
  vec3 q=p-vec3(0,1.,0); float tb=-dot(q,S); if(tb>0.) s=min(s,smoothstep(-1.,1.,(length(q+S*tb)-.03)/max(tb*hw,.0012)));
  return s;
}
vec3 sky(vec3 d){ return mix(vec3(.74,.74,.70),vec3(.16,.33,.62),1.-exp(-max(d.y,0.)*3.2)); }
float ringd(float r,float a,float px){ return smoothstep(px*1.2+.0035,.0015,abs(r-tan(a))); }
void main(){
  vec2 p=screen(); bool fl=flatSide(); if(uShift>0.) p.x+=fl?-uShift:uShift;
  float z=fl?uZf:uZg; S=vec3(0.,cos(z),-sin(z));
  vec3 d=camRay(p); float cy=cos(uYaw),sy=sin(uYaw); d=vec3(d.x*cy+d.z*sy,d.y,d.z*cy-d.x*sy); vec3 o=uCam, n; vec3 col=sky(d); float best=1e5;
  float tg=-o.y/d.y;
  if(d.y<0.){
    best=tg; vec3 q=o+d*tg; float r=length(q.xz), px=tg/(uF*uRes.y)/max(-d.y,.2); float lit=sunlit(q);
    float slab=smoothstep(1.62,1.62-px*1.5-.002,r); vec3 alb;
    float g=fbm(q.xz*14.)-.48, fine=(n2(q.xz*420.)-.5)*smoothstep(.006,.001,px);
    vec3 sand=vec3(.47,.35,.22)*(1.+g*.55+fine*.5+(fbm(vec2(q.x*3.+q.z,q.z*22.))-.48)*.35);
    vec3 stone=vec3(.60,.555,.475)*(1.+(fbm(q.xz*5.+7.)-.48)*.32+(fbm(q.xz*41.)-.48)*.22+fine*.3); stone*=1.-.35*smoothstep(.62,.70,fbm(q.xz*23.+50.));
    // scale cut into the stone: circles every 10 degrees of Sun angle, and a north line
    float cut=0.; for(int i=1;i<6;i++) cut=max(cut,ringd(r,float(i)*.174533,px)*(i==5?1.:.85));
    cut=max(cut,smoothstep(px+.003,.001,abs(q.x))*step(0.,q.z)*step(r,1.5)); 
    float five=0.; for(int i=0;i<5;i++) five=max(five,ringd(r,(float(i)*10.+5.)*.0174533,px)); cut=max(cut,five*step(abs(q.x),.05)*step(0.,q.z));
    stone*=1.-.55*cut; float edge=smoothstep(.03,0.,abs(r-1.60)); stone*=1.-.25*edge;
    alb=mix(sand*(1.-.45*smoothstep(1.78,1.62,r)),stone,slab);
    float ao=1.-.45*exp(-r*26.);
    col=alb*(lit*S.y*vec3(2.75,2.5,2.1)+vec3(.24,.32,.45)*ao);
    col=mix(col,sky(vec3(d.x,0.02,d.z)),1.-exp(-tg/90.));
  }
  float t=capsule(o,d,1.,.016,n); vec3 n2_; float tb=ball(o,d,vec3(0,1.,0),.03,n2_); float te=ball(o,d,vec3(0),.05,n2_); bool top=false;
  if(tb>0.){ vec3 m; ball(o,d,vec3(0,1.,0),.03,m); if(t<0.||tb<t){ t=tb; n=m; } }
  if(te>0.&&(o+d*te).y>0.&&(t<0.||te<t)){ t=te; n=n2_; }
  if(t>0.&&t<best){
    vec3 q=o+d*t; vec3 r=reflect(d,n); vec3 F0=vec3(.62,.42,.20); vec3 env=r.y>0.?sky(r):vec3(.42,.34,.25)*1.1; float br=.85+.3*n2(vec2(q.y*300.,1.));
    col=F0*env*br*.9+F0*1.6*max(dot(n,S),0.)*.55+vec3(1.,.85,.6)*5.*pow(max(dot(r,S),0.),70.);
  }
  put(col*.56);
}`;

const cam = (): [number, number, number] => {
  const c = Math.cos(PITCH), z = Math.cos(YAW) * c, x = Math.sin(YAW) * c;
  return [LOOK[0] - x * DIST, LOOK[1] - Math.sin(PITCH) * DIST, LOOK[2] - z * DIST];
};
function toScreen(q: number[], v: View, off: number): [number, number] {
  const c = cam(), x = q[0] - c[0], y = q[1] - c[1], z = q[2] - c[2];
  const rx = x * Math.cos(YAW) - z * Math.sin(YAW), rz = x * Math.sin(YAW) + z * Math.cos(YAW);
  const cz = rz * Math.cos(PITCH) + y * Math.sin(PITCH), cy = y * Math.cos(PITCH) - rz * Math.sin(PITCH);
  return [v.w / 2 + ((rx * f(v)) / cz + off) * v.h, v.h / 2 - ((cy * f(v)) / cz) * v.h];
}

export const shadows: Lab = {
  id: "shadows",
  tab: "Shadows",
  title: "Measure the same shadow in six cities",
  lead: "It's noon on the June solstice and the Sun is straight overhead in southern Egypt. Take a one-metre rod north, city by city, and read its shadow off the stone.",
  sideBySide: true,
  defaults: { site: 1, sun: Math.round(sunHeightNeeded(siteKm(SITES[1]), SITES[1].lat - SOLSTICE_LAT)) },
  controls: [
    { kind: "choice", id: "site", label: "City", options: SITES.map((s, i) => [s.name, i]) },
    { kind: "range", id: "sun", label: "Height of the flat-Earth Sun", min: 2000, max: 9000, step: 10, fmt: (v) => `${num(v)} km` },
  ],
  frag,
  textures: [],
  uniforms: (s, v) => { const [a, b] = angles(s); return { uZg: a * DEG, uZf: b * DEG, uShift: shift(v), uCam: cam(), uYaw: YAW, uPitch: PITCH, uF: f(v) }; },
  overlay(g, s, v) {
    const [a, b] = angles(s), site = SITES[s.site];
    const put = (angle: number, off: number, m: "globe" | "flat", name: string) => {
      const c = INK[m];
      const gap = Math.hypot(...[0, 1].map((k) => toScreen([0, 0, 0.36], v, off)[k] - toScreen([0, 0, 0.18], v, off)[k]));
      for (let i = 1; i < 6; i++) { if (gap < 22 && i % 2) continue; const p = toScreen([0.16, 0, Math.tan(i * 10 * DEG)], v, off); label(g, `${i * 10}°`, p[0], p[1], { size: 12, align: "center" }); }
      const tip = toScreen([0, 0, Math.tan(angle * DEG)], v, off);
      const q = toScreen([-0.55, 0, Math.tan(angle * DEG)], v, off);
      line(g, tip[0], tip[1], q[0], q[1], c, 2);
      tag(g, deg(angle, 1), q[0], q[1] + 4, m, "center", 16);
      const x = v.w / 2 + off * v.h;
      if (v.mode === "split") tag(g, name, x, v.w < 560 ? 76 : 24, m, "center", 13); else tag(g, name, 14, 24, m);
    };
    const o = shift(v);
    if (v.mode !== "flat") put(a, -o, "globe", v.w < 560 ? site.name : `${site.name}, real shadow`);
    if (v.mode !== "globe") put(b, o, "flat", v.w < 560 ? `Sun ${num(s.sun)} km up` : `Flat Earth, Sun ${num(s.sun)} km up`);
    if (v.mode === "split") line(g, v.w / 2, 0, v.w / 2, v.h, "#fff", 1);
  },
  readings(s) {
    const [a, b] = angles(s), km = siteKm(SITES[s.site]);
    return [
      [`Shadow angle, ${num(km)} km north`, deg(a, 1), Math.abs(b - a) < 0.05 ? deg(b, 1) : `${deg(b, 1)} (${b >= a ? "+" : "−"}${Math.abs(b - a).toFixed(1)}°)`],
      ["Distance round the Earth from this city", `${num((km / a) * 360)} km`, "none"],
      ["Sun height that fits this city", "any, if far away", `${num(sunHeightNeeded(km, a))} km`],
    ];
  },
  plot: (s) => ({
    x: { label: "Distance north of the overhead Sun, km", min: 0, max: 5400, ticks: [0, 1000, 2000, 3000, 4000, 5000], fmt: (v) => num(v) },
    y: { label: "Shadow angle", min: 0, max: 60, ticks: [0, 20, 40, 60], fmt: (v) => `${v}°` },
    globe: shadowGlobe, flat: (x) => shadowFlat(x, s.sun),
    points: SITES.map((c, i) => ({ x: siteKm(c), y: c.lat - SOLSTICE_LAT, name: c.name, on: i === s.site })),
  }),
  notes: [
    "Two sticks aren't enough. Eratosthenes compared two places, and a flat Earth with a nearby Sun can copy that result exactly: it starts here set to match Alexandria. With six cities it runs out of room. Move the Sun's height and try to make the orange curve pass through every point.",
    "On a globe the angle grows by the same amount for every kilometre you go north, so every city gives the same answer: about 40,000 km all the way round.",
    "The real angles come from each city's latitude and the Sun's position on the solstice, the same figures sailors and surveyors have checked against the Sun for centuries. The cities lie within a few degrees of one north-south line.",
  ],
};
