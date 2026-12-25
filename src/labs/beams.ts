import { DEG, clamp } from "../physics";
import { COVER_CENTRE, COVER_KM, HOLES } from "../noise";
import { INK, deg, label, lens, line, num, type Lab, type State, type View } from "./types";

type V = [number, number, number];
const F = 0.72, BASE = 1.5, DECK = 1.75, ELEV = 30 * DEG, MID = 3.4;
const SUN: V = [0, Math.sin(ELEV), Math.cos(ELEV)];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Drone position and tilt from its height and how far round it has flown. */
function camera(s: State) {
  const a = s.orbit * DEG, t = s.orbit / 90, r = mix(MID, 6.6, t);
  const p: V = [-Math.sin(a) * r, s.alt, MID - Math.cos(a) * r];
  const look = mix(1.5, 0.95, t);
  return { p, yaw: a, pitch: clamp(Math.atan2(look - s.alt, r), -0.6, 0.6) };
}
function project(q: V, s: State, v: View): [number, number, number] {
  const c = camera(s), f = lens(F, v);
  const x = q[0] - c.p[0], y = q[1] - c.p[1], z = q[2] - c.p[2];
  const rx = x * Math.cos(c.yaw) - z * Math.sin(c.yaw), rz = x * Math.sin(c.yaw) + z * Math.cos(c.yaw);
  const cz = rz * Math.cos(c.pitch) + y * Math.sin(c.pitch), cy = y * Math.cos(c.pitch) - rz * Math.sin(c.pitch);
  return [v.w / 2 + ((rx * f) / cz) * v.h, v.h / 2 - ((cy * f) / cz) * v.h, cz];
}
const near = (s: State): V => [0, SUN[1] * s.near, SUN[2] * s.near];
function towardsSun(h: V, s: State, flat: boolean): V {
  if (!flat) return SUN;
  const n = near(s), d: V = [n[0] - h[0], n[1] - h[1], n[2] - h[2]], l = Math.hypot(...d);
  return [d[0] / l, d[1] / l, d[2] / l];
}
/** The two ends of a beam: on the sea, and some way above the cloud. */
function beam(i: number, s: State, flat: boolean, above: number): [V, V] {
  const h: V = [HOLES[i][0], DECK, HOLES[i][1]], d = towardsSun(h, s, flat);
  const go = (y: number): V => { const k = (y - DECK) / d[1]; return [h[0] + d[0] * k, y, h[2] + d[2] * k]; };
  return [go(0), go(Math.min(above, flat ? near(s)[1] : 1e9))];
}
const angleBetween = (a: V, b: V) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / DEG;
function realSpread(s: State, flat: boolean) {
  const d = HOLES.map((h) => towardsSun([h[0], DECK, h[1]], s, flat));
  let m = 0;
  for (const a of d) for (const b of d) m = Math.max(m, angleBetween(a, b));
  return m;
}
function seenSpread(s: State, flat: boolean) {
  const v: View = { w: 1600, h: 900, split: 1, mode: "globe", mix: 1 };
  const a = HOLES.map((_, i) => {
    const [g, t] = beam(i, s, flat, DECK), p = project(g, s, v), q = project(t, s, v);
    return p[2] > 0.02 && q[2] > 0.02 ? Math.atan2(q[0] - p[0], p[1] - q[1]) / DEG : null;
  }).filter((x): x is number => x !== null);
  return a.length > 1 ? Math.max(...a) - Math.min(...a) : 0;
}

const frag = `
uniform vec3 uCam,uNear; uniform float uYaw; uniform sampler2D uCover;
const float BASE=${BASE.toFixed(2)}, TOPY=2.45, DECK=${DECK.toFixed(2)}; const vec3 SUN=vec3(0.,${SUN[1].toFixed(5)},${SUN[2].toFixed(5)});
bool fl;
vec3 L(vec3 p){ return fl?normalize(uNear-p):SUN; }
float cov(vec2 q){ return texture(uCover,vec2(q.x,q.y-${COVER_CENTRE.toFixed(1)})/${COVER_KM.toFixed(1)}+.5).r; }
float vis(vec3 p){ vec3 l=L(p); vec2 q=p.xz+l.xz*(DECK-p.y)/max(l.y,.05); float c=cov(q); return (1.-smoothstep(.06,.50,c))*(.62+.76*n2(q*26.)*n2(q*11.+4.)+.2*n2(q*60.)); }
float hg(float m,float g){ return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5); }
vec3 skyc(vec3 d){
  float e=max(d.y,0.); vec3 c=mix(vec3(.95,.78,.60),vec3(.24,.40,.66),1.-exp(-e*3.6)); float m=max(dot(d,SUN),0.);
  c+=vec3(1.,.72,.42)*(.35*pow(m,6.)+1.4*pow(m,90.)); c+=vec3(1.,.93,.8)*9.*smoothstep(.99990,.99996,m); return c*.55;
}
// the deck: a lumpy top, a softer base, and gaps where the map says so
float lump(vec2 q){ return n2(q*1.9)*.44+n2(q*4.3+5.)*.27+n2(q*9.7+9.)*.18+n2(q*21.+3.)*.11; }
float dens(vec3 p){
  float c=cov(p.xz); if(c<.03) return 0.;
  float n=lump(p.xz+p.y*.35), top=1.62+.74*smoothstep(.2,.85,n)*c, bot=BASE+.16*(1.-n)+.30*(1.-c);
  return smoothstep(0.,.13,min(top-p.y,(p.y-bot)*1.4))*smoothstep(.03,.35,c);
}
void main(){
  fl=flatSide(); vec3 d=camRay(screen()); float cy=cos(uYaw),sy=sin(uYaw); d=vec3(d.x*cy+d.z*sy,d.y,d.z*cy-d.x*sy); vec3 o=uCam;
  float tg=d.y<-1e-4?-o.y/d.y:1e5; float j=dither();
  vec3 col; 
  if(tg<900.){
    vec3 p=o+d*tg; float foot=tg*tg/(max(o.y,.02)*uF*uRes.y); float v=vis(p)*smoothstep(24.,8.,length(p.xz-vec2(0,4)))+.35*smoothstep(9.,20.,length(p.xz-vec2(0,4)));
    float w=n2(vec2(p.x*60.+uTime,p.z*90.))*.5+n2(vec2(p.x*19.,p.z*31.+uTime*.4))*.5; w=mix(.5,w,smoothstep(.25,.01,foot));
    vec3 n=normalize(vec3((w-.5)*.22,1.,(w-.5)*.3)); float fr=.03+.97*pow(1.-max(dot(-d,n),0.),5.);
    vec3 r=reflect(d,n); r.y=abs(r.y); vec3 under=vec3(.09,.11,.14); col=vec3(.012,.045,.06)*(.5+1.6*v)+min(fr,.7)*mix(under,skyc(r)*.8,.35+.5*smoothstep(10.,25.,length(p.xz-vec2(0,4))));
    col+=vec3(1.,.86,.62)*v*(.16+.9*pow(max(dot(r,L(p)),0.),24.)*w); col=mix(col,vec3(.95,.78,.60)*.5,1.-exp(-tg/40.));
  } else col=skyc(d);
  // cloud deck, back to front order handled by compositing deck and haze separately
  vec4 cl=vec4(0); float tc=1e5;
  if(abs(d.y)>1e-4){
    float a=(BASE-.02-o.y)/d.y,b=(TOPY-o.y)/d.y; if(a>b){float q=a;a=b;b=q;} a=max(a,0.); b=min(b,min(tg,26.));
    if(b>a){
      tc=a; float ds=(b-a)/38.; float T=1.; vec3 S=vec3(0); float m=max(dot(d,SUN),0.);
      for(int i=0;i<38;i++){ float t=a+(float(i)+.15+.7*j)*ds; vec3 p=o+d*t; float r=length(p.xz-vec2(0,4.)); float q=dens(p)*smoothstep(20.,12.,r); if(q<.01) continue;
        float up=clamp((p.y-BASE)/(TOPY-BASE),0.,1.); vec3 l=L(p); float s=dens(p+l*.10)*.8+dens(p+l*.28)*1.1; float lit=exp(-s*1.7)*(.25+.75*up);
        vec3 c=vec3(1.45,1.22,.95)*lit*(.55+.9*hg(m,.6)*3.)+mix(vec3(.050,.060,.082)*(.45+1.5*lump(p.xz*.8+3.)),vec3(.24,.31,.43),up)+vec3(1.,.72,.40)*(.16*pow(m,14.)+.10*pow(m,3.)*(1.-up))*(1.-.6*q);
        float al=1.-exp(-q*ds*22.); S+=T*al*c; T*=1.-al; if(T<.01) break; }
      float hz=exp(-a/22.); cl=vec4(mix(skyc(vec3(d.x,abs(d.y)*.3,d.z))*(1.-T),S,hz),1.-T);
    }
  }
  // light shafts in the hazy air under the cloud
  float t0=0.,t1=min(tg,17.); if(o.y>DECK){ if(d.y<0.) t0=(DECK-o.y)/d.y; else t1=0.; } else if(d.y>0.) t1=min(t1,(DECK-o.y)/d.y);
  vec3 sh=vec3(0); float amb=0.;
  if(t1>t0){ float ds=(t1-t0)/56.; float m; for(int i=0;i<56;i++){ float t=t0+(float(i)+j)*ds; vec3 p=o+d*t; m=dot(d,L(p)); float h=exp(-p.y*.35)*exp(-t*.06); float in_=smoothstep(7.,5.5,length(p.xz-vec2(0,3.4)));
      sh+=vis(p)*in_*h*ds*(.07+.34*hg(m,.6)); amb+=h*ds; } }
  vec3 shaft=vec3(1.,.80,.52)*sh*8.; float veil=1.-exp(-amb*.022);
  bool below=o.y<DECK;
  if(below){ col=col*(1.-cl.a)+cl.rgb; col=mix(col,vec3(.20,.215,.25),veil)+shaft; }
  else { col=mix(col,vec3(.20,.215,.25),veil)+shaft; col=col*(1.-cl.a)+cl.rgb; }
  put(col*.8);
}`;

export const beams: Lab = {
  id: "beams",
  tab: "Sunbeams",
  title: "Fly a drone round the sunbeams",
  lead: "From the ground, sunbeams fan out as if the Sun were just behind the clouds. Fly the drone up and round to the side to see which way they really point.",
  models: ["Distant Sun", "Nearby Sun"],
  detail: 700_000,
  defaults: { alt: 0.03, orbit: 0, near: 6, trace: 0, fly: 0 },
  controls: [
    { kind: "action", id: "fly", label: "Fly the drone" },
    { kind: "range", id: "alt", label: "Drone height", min: 0.03, max: 4, step: 0.01, fmt: (v) => `${num(v * 1000)} m` },
    { kind: "range", id: "orbit", label: "Flown round", min: 0, max: 90, step: 0.5, fmt: (v) => (v < 1 ? "facing the Sun" : v > 89 ? "side on" : `${Math.round(v)}°`) },
    { kind: "range", id: "near", label: "Nearby Sun's distance", min: 5, max: 5000, log: true, fmt: (v) => `${v < 10 ? v.toFixed(1) : num(v)} km` },
    { kind: "choice", id: "trace", label: "Trace the beams", options: [["Off", 0], ["On", 1]] },
  ],
  frag,
  textures: ["uCover"],
  uniforms: (s, v) => { const c = camera(s); return { uCam: c.p, uYaw: c.yaw, uPitch: c.pitch, uF: lens(F, v), uNear: near(s) }; },
  overlay(g, s, v) {
    const cut = v.mode === "globe" ? v.w : v.mode === "flat" ? 0 : v.split * v.w;
    if (s.trace) for (const flat of [false, true]) {
      if ((flat && cut >= v.w) || (!flat && cut <= 0)) continue;
      g.save(); g.beginPath(); g.rect(flat ? cut : 0, 0, flat ? v.w - cut : cut, v.h); g.clip();
      HOLES.forEach((_, i) => {
        const [a, b] = beam(i, s, flat, s.orbit < 45 ? 40 : 7), p = project(a, s, v), q = project(b, s, v);
        if (p[2] > 0.05 && q[2] > 0.05) line(g, p[0], p[1], q[0], q[1], flat ? INK.flat : INK.globe, 1.5, [7, 5]);
      });
      g.restore();
    }
    label(g, `Height ${num(s.alt * 1000)} m`, 14, 22, { weight: 600 });
  },
  act(s) { if (s.orbit > 45) { s.orbit = 0; s.alt = 0.03; } s.fly = 0.0001; },
  tick(s, dt) {
    if (!s.fly) return false;
    s.fly = Math.min(1, s.fly + dt / 9);
    const e = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    s.orbit = 90 * e((s.fly - 0.12) / 0.88);
    s.alt = 0.03 + 2.9 * e(s.fly / 0.45) - 2.0 * e((s.fly - 0.55) / 0.45);
    if (s.fly >= 1) s.fly = 0;
    return true;
  },
  onSet(s) { s.fly = 0; },
  drag: {
    hint: "Drag to fly",
    move(dx, dy, _x, _y, s, v) { s.fly = 0; s.orbit = clamp(s.orbit + (dx / v.w) * 110, 0, 90); s.alt = clamp(s.alt + (dy / v.h) * 4, 0.03, 4); },
  },
  readings: (s) => [
    ["Spread seen by the camera", deg(seenSpread(s, false), 0), deg(seenSpread(s, true), 0)],
    ["Real angle between beams", realSpread(s, false) < 0.01 ? "0.0°" : deg(realSpread(s, false), 1), deg(realSpread(s, true), realSpread(s, true) < 1 ? 3 : 1)],
    ["Distance to the Sun", "150 million km", `${num(s.near, s.near < 10 ? 1 : 0)} km`],
  ],
  plot: (s) => ({
    x: { label: "Distance to the Sun, km", min: 5, max: 5000, log: true, ticks: [5, 50, 500, 5000] },
    y: { label: "Real angle between beams", min: 0, max: 90, ticks: [0, 30, 60, 90], fmt: (v) => `${v}°` },
    globe: () => 0, flat: (x) => realSpread({ ...s, near: x }, true), now: s.near, scrub: ["near", 1],
  }),
  notes: [
    "Both Suns are placed in exactly the same part of the sky, so the view from the ground is nearly the same. Only the view from the side tells them apart. The fan is perspective, like railway lines that seem to meet in the distance.",
    "What this rules out is a Sun just above the clouds. On its own it doesn't show that the Earth is round, or give the Sun's distance: slide the nearby Sun out to a few hundred kilometres and its beams look parallel too. The shadow test is the one that settles that.",
    "On some evenings you can turn your back to the sunset and see the beams come together again on the opposite side of the sky. Beams that truly spread out from a nearby point could never do that.",
  ],
};
