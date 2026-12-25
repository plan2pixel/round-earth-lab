import { effectiveRadius, hiddenHeight, waterBulge } from "../physics";
import { SEA } from "./sea";
import { INK, label, line, num, tag, ticks, type Lab, type State, type View } from "./types";

const Rk = (s: State) => effectiveRadius(s.k);
const drop = (x: number, s: State) => (x * x) / (2 * Rk(s));
/** How far the middle marker stands above the line from the telescope to the far one. */
const above = (s: State) => waterBulge(s.L / 2, s.L, s.k) * 1;
const low = (s: State) => Math.max((s.h + drop(s.L / 2, s)) / (s.L / 2), (s.h + drop(s.L, s)) / s.L); // steepest angle worth showing
const f = (s: State) => 0.62 / low(s);
const pitch = (s: State) => -low(s) * 0.5;
const toY = (x: number, m: number, globe: boolean, s: State, v: View) => v.h / 2 - f(s) * Math.tan(Math.atan((m - s.h - (globe ? drop(x, s) : 0)) / x) - pitch(s)) * v.h;

const frag = `${SEA}
uniform float uL,uEye,uReff,uHid1,uHid2;
const float W=8.;
void main(){
  bool fl=flatSide(); vec2 p=screen(); float ppx=1./(uF*uRes.y);
  p+=(n2(vec2(p.x*70.,p.y*150.-uTime*2.))-.5)*vec2(.0016,.0010);
  vec3 d=camRay(p); vec3 haze=vec3(.62,.70,.76), col=mix(vec3(.66,.73,.78),vec3(.34,.50,.72),smoothstep(-.1,.7,p.y)); 
  float cl=smoothstep(.46,.75,fbm(vec2(p.x*2.2+uTime*.004,p.y*5.+4.))); col=mix(col,vec3(.88,.88,.86),cl*.7);
  float c1=fl?0.:uL*uL/8./uReff, c2=c1*4.;
  // trees and a low bank past the far marker
  float z=uL*1.15, x=d.x*z/d.z, y=uEye+d.y*z/d.z+(fl?0.:z*z/2./uReff); vec2 tq=vec2(x*.7,y*.8);
  float tr=5.2+7.*fbm(vec2(x*.16+7.,2.5))+1.1*fbm(vec2(x*2.2,9.5)); float cr=fbm(tq*2.6)*.5+fbm(tq*9.)*.5;
  vec3 leaf=mix(vec3(.050,.078,.032),vec3(.125,.165,.065),smoothstep(.30,.66,cr)); col=mix(col,mix(leaf,haze,.34),smoothstep(-.8,.8,(tr-y)/(z*ppx)));
  col=mix(col,mix(mix(vec3(.13,.18,.05),vec3(.27,.29,.11),n2(vec2(x*2.,y*14.))),haze,.30),smoothstep(.5,-.5,(y-1.5-.3*n2(vec2(x*.8,4.5)))/(z*ppx)));
  // canal, then the fields either side
  float ts=toSea(d,uEye,uReff,fl), tf=uEye>1.7?toSea(d,uEye-1.6,uReff,fl):-1.; float tb=W/max(abs(d.x),1e-9);
  if(ts>0.){ vec3 s=sea(d,ts,ppx); vec3 refl=mix(vec3(.10,.13,.09),vec3(.50,.57,.62),smoothstep(.2,.9,n2(vec2(d.x*ts*.8+uTime*.6,log(ts)*110.+uTime*.7)))); col=mix(mix(s,refl,.72),haze,1.-exp(-ts/30000.)); }
  // far marker
  z=uL; x=d.x*z/d.z; y=uEye+d.y*z/d.z+(fl?0.:c2); float px=z*ppx, vis=smoothstep(-.5,.5,(y-uHid2)/px);
  float m=smoothstep(.5,-.5,(abs(x)-.10)/px)*smoothstep(.5,-.5,(y-uEye)/px); col=mix(col,vec3(.12),m*vis);
  float r=length(vec2(x,y-uEye)); col=mix(col,mix(vec3(.9),vec3(.03),smoothstep(-.5,.5,(r-.42)/px)),smoothstep(.5,-.5,(r-.85)/px)*vis);
  // banks hide what is behind them
  float yb=uEye+d.y*tb+(fl?0.:tb*tb/2./uReff), top=1.6+.5*n2(vec2(tb*.05,1.5));
  vec3 grass=mix(vec3(.10,.17,.045),vec3(.24,.27,.10),n2(vec2(log(tb)*300.,yb*3.))*.6+n2(vec2(log(tb)*60.,yb))*.4);
  float inb=smoothstep(-.5,.5,(top-yb)/(tb*ppx))*step(0.,yb); if(tb<uL*1.15) col=mix(col,mix(grass,haze,1.-exp(-tb/30000.)),inb);
  if(tf>0.&&tf<uL*1.15&&abs(d.x*tf)>W) col=mix(mix(vec3(.17,.22,.07),vec3(.32,.30,.13),n2(vec2(d.x*tf*.4,log(tf)*90.))),haze,1.-exp(-tf/30000.));
  // middle marker
  z=uL*.5; x=d.x*z/d.z; y=uEye+d.y*z/d.z+(fl?0.:c1); px=z*ppx; vis=smoothstep(-.5,.5,(y-uHid1)/px);
  col=mix(col,vec3(.55,.53,.48),smoothstep(.5,-.5,(abs(x)-.07)/px)*smoothstep(.5,-.5,(y-uEye)/px)*vis);
  r=length(vec2(x,y-uEye)); col=mix(col,mix(vec3(.62,.05,.03),vec3(.9),smoothstep(-.5,.5,(r-.16)/px)*smoothstep(.5,-.5,(r-.28)/px)),smoothstep(.5,-.5,(r-.42)/px));
  put(col*.62);
}`;

export const canal: Lab = {
  id: "canal",
  tab: "Water level",
  title: "Look along six miles of still canal",
  lead: "Two markers stand at exactly the same height above the water as your telescope, one halfway along and one at the far end.",
  moving: true,
  defaults: { L: 9656, h: 4.06, k: 0.13 },
  controls: [
    { kind: "range", id: "L", label: "Distance to the far marker", min: 2000, max: 20000, step: 4, fmt: (v) => `${(v / 1000).toFixed(1)} km, ${(v / 1609.344).toFixed(1)} miles` },
    { kind: "range", id: "h", label: "Height of all three above the water", min: 0.5, max: 8, step: 0.02, fmt: (v) => `${v.toFixed(2)} m` },
    { kind: "range", id: "k", label: "Air bending the light", min: 0, max: 0.95, step: 0.01, fmt: (v) => v.toFixed(2), marks: [["None", 0], ["Typical", 0.13], ["Warm air on cool water", 0.9]] },
  ],
  frag,
  textures: [],
  uniforms: (s) => ({ uL: s.L, uEye: s.h, uReff: Rk(s), uHid1: hiddenHeight(s.L / 2, s.h, s.k), uHid2: hiddenHeight(s.L, s.h, s.k), uF: f(s), uPitch: pitch(s) }),
  overlay(g, s, v) {
    const cut = v.mode === "split" ? v.split * v.w : v.mode === "globe" ? v.w : 0;
    const side = (globe: boolean) => {
      const a = globe ? 0 : cut, b = globe ? cut : v.w, c = globe ? INK.globe : INK.flat, far = toY(s.L, s.h, globe, s, v), mid = toY(s.L / 2, s.h, globe, s, v);
      line(g, a, far, b, far, c, 1.5, [8, 6]);
      if (far - mid > 4) line(g, a, mid, b, mid, "#ff9d92", 1.5, [3, 4]);
      const x = globe ? Math.max(12, v.w / 2 - (v.w < 560 ? 34 : 60)) : Math.min(v.w - 12, v.w / 2 + 60);
      tag(g, far - mid > 4 ? `${v.w < 560 ? "" : "Middle marker "}${above(s).toFixed(2)} m too high` : "All three in line", x, far - mid > 4 ? mid - 18 : far - 18, globe ? "globe" : "flat", globe ? "right" : "left");
      label(g, "Sight line to the far marker", globe ? Math.max(12, a + 12) : v.w - 12, far + 14, { size: 12, align: globe ? "left" : "right" });
    };
    if (v.mode !== "flat") side(true);
    if (v.mode !== "globe") side(false);
  },
  readings: (s) => [
    ["Middle marker above the sight line", `${above(s).toFixed(2)} m`, "0 m"],
    ["Water in the middle, above a straight line end to end", `${waterBulge(s.L / 2, s.L).toFixed(2)} m`, "0 m"],
    ["Slope of the water you'd feel", "none", "none"],
  ],
  plot(s) {
    const X = s.L / 1000, Y = Math.max(0.5, waterBulge(s.L / 2, s.L) * 1.3);
    return { x: { label: "Along the canal, km", min: 0, max: X, ticks: ticks(X) }, y: { label: "Metres above a straight line", min: 0, max: Y, ticks: ticks(Y, 3), fmt: (n) => num(n, Y < 3 ? 1 : 0) }, globe: (x) => waterBulge(x * 1000, s.L), flat: () => 0, now: X / 2 };
  },
  notes: [
    "Water does find its level. Level means the same height everywhere against gravity, and gravity points to the middle of the Earth, so a level surface is curved. Over a glass or a swimming pool the curve is far too small to notice. Over six miles it's 1.8 m.",
    "This is the Bedford Level in Cambridgeshire, where the argument began. In 1838 Samuel Rowbotham watched a boat for six miles with his eye 20 cm above the water and saw it the whole way. Light passing that close to water can bend almost as much as the Earth does. Choose Warm air on cool water to see how that hides the curve.",
    "Alfred Russel Wallace repeated it in 1870 with his sight line about 4 m up, to keep away from that air, and saw the middle marker high. In 1901 Henry Yule Oldham used three equal poles and a theodolite and measured the middle one about 6 feet too high, which is what a globe predicts.",
  ],
};
