import { clamp, effectiveRadius, hiddenHeight, seaHorizon } from "../physics";
import { INK, label, lens, line, num, tag, type Lab, type State, type View } from "./types";

const LEN = 210, TOP = 52;
const autoZoom = (d: number) => clamp((d * 0.72) / LEN, 1, 125);
// Angle the camera is tilted to: at the ship, halfway between the two predictions when both are shown.
function aim(s: State, v: View) {
  const drop = (s.d * s.d) / (2 * effectiveRadius(s.k));
  const w = v.mode === "globe" ? 1 : v.mode === "flat" ? 0 : 0.5;
  return Math.atan((TOP * 0.36 - drop * w - s.eye) / s.d);
}

const frag = `
uniform float uD,uEye,uReff,uFoot;
bool fl; const vec3 SUN=normalize(vec3(-.55,.42,-.72));
float box(vec3 p,vec3 c,vec3 b){ vec3 q=abs(p-c)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
// a 210 m container ship: x along its length (bow at +x), y up from the waterline
float gMat;
float ship(vec3 p){
  float bow=smoothstep(66.,106.,p.x), wd=15.*(1.-.92*bow*bow)*mix(1.,mix(.62,1.,clamp(p.y/13.,0.,1.)),bow);
  float flare=clamp((p.y-2.)*.35,0.,5.)*bow;
  vec3 q=vec3(abs(p.x)-(105.-(p.x>0.?6.-flare-3.:0.)),p.y-6.2-1.8*bow,abs(p.z)-wd); q.y=abs(q.y)-6.3-1.8*bow;
  float d=(length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.))*.8; gMat=0.;
  // container bays, each a little different in height
  float bay=clamp(floor((p.x+48.)/14.),0.,8.); float hh=13.+2.6*floor(5.+3.9*fract(sin(bay*37.7+4.)*91.7)-(bay>6.5?2.:0.));
  float c=box(p,vec3(-48.+14.*bay+7.,.5*(hh+12.5),0),vec3(6.3,.5*(hh-12.5),13.8)); if(c<d){d=c;gMat=1.;}
  float b=min(box(p,vec3(-70.,27.,0),vec3(8.,15.,13.)),box(p,vec3(-68.,42.6,0),vec3(6.,2.,16.5))); if(b<d){d=b;gMat=2.;}
  b=box(p,vec3(-88.,25.,0),vec3(5.5,13.,5.)); if(b<d){d=b;gMat=3.;}
  b=min(box(p,vec3(-69.,48.,0),vec3(.55,4.,.55)),box(p,vec3(-69.,49.,0),vec3(.35,.3,4.))); b=min(b,box(p,vec3(95.,20.,0),vec3(.4,6.,.4))); if(b<d){d=b;gMat=4.;}
  return d;
}
vec3 shipCol(vec3 p,vec3 n,float px){
  vec3 c;
  if(gMat<.5){ c=p.y<2.6?vec3(.30,.045,.03):vec3(.022,.045,.085); c=mix(c,vec3(.5),step(abs(p.y-2.8),.22)); c*=.82+.36*n2(vec2(p.x*.35,p.y*.05)*3.); if(p.y>11.6) c=vec3(.42); }
  else if(gMat<1.5){ float u=abs(n.z)>.5?p.x:p.z; vec2 id=vec2(floor((abs(n.z)>.5?(p.x+48.)/14.:p.z/2.5+40.)),floor((p.y-12.5)/2.6)); float h=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5);
    c=h<.24?vec3(.30,.06,.035):h<.42?vec3(.025,.09,.20):h<.58?vec3(.035,.13,.10):h<.72?vec3(.42,.40,.36):h<.86?vec3(.40,.15,.03):vec3(.13,.14,.16);
    float rib=.5+.5*sin(u*7.); c*=mix(1.,.8+.3*rib,smoothstep(.5,.1,px)); float e=abs(fract((p.y-12.5)/2.6)-.5); c*=1.-.6*smoothstep(.44,.5,e)*smoothstep(1.4,.3,px); }
  else if(gMat<2.5){ c=vec3(.66,.66,.62); float w=smoothstep(.30,.36,abs(fract(p.y/2.9)-.5)); float s=step(.35,fract((abs(n.z)>.5?p.x:p.z)/1.9)); if(p.y>41.6&&p.y<44.) c=vec3(.03,.045,.055); else if(p.y<40.) c=mix(c,vec3(.05,.07,.09),(1.-w)*s*.8*smoothstep(2.,.3,px)); }
  else if(gMat<3.5) c=p.y>31.?vec3(.36,.05,.03):vec3(.58,.56,.5); else c=vec3(.55);
  return c;
}
vec3 skyc(vec3 d){
  float e=max(d.y,0.); vec3 c=mix(vec3(.58,.68,.76),vec3(.20,.38,.66),1.-exp(-e*(3.+9.*smoothstep(1.,60.,uF)*uF*.12)));
  float cl=smoothstep(.50,.72,fbm(vec2(d.x*14.+3.,d.y*60.+uTime*.01))); c=mix(c,vec3(.86,.85,.83),cl*.5*smoothstep(.01,.08,e)); return c*1.05;
}
void main(){
  fl=flatSide(); vec2 p=screen();
  float ppx=1./(uF*uRes.y);
  // heat shimmer over the water, only noticeable through a long lens
  float sh=(n2(vec2(p.x*uF*9.,p.y*90.-uTime*3.))-.5); p+=sh*vec2(.9,.5)*uF*8e-6;
  vec3 d=camRay(p); vec3 haze=vec3(.58,.68,.76); float H=uEye;
  // sea
  float ts=-1.;
  if(fl){ if(d.y<0.) ts=-H/d.y; } else { float b=(uReff+H)*d.y,c=H*(2.*uReff+H),D=b*b-c; if(D>0.&&d.y<0.) ts=c/(-b+sqrt(D)); }
  vec3 col=skyc(d); float dist=1e6;
  if(ts>0.){
    dist=ts; float x=d.x*ts, z=d.z*ts; float fx=ts*ppx;
    float lz=log(z)*64.; float wx=1.6+fx*7.;
    lz+=(n2(vec2(x/(wx*4.),lz*.22))-.5)*7.+(n2(vec2(x/(wx*1.3),lz*.7))-.5)*2.4; float w1=n2(vec2(x/wx+uTime*.5,lz*1.7+uTime*1.1)), w2=n2(vec2(x/(wx*3.1)-uTime*.3,lz*.6+uTime*.6)), w3=n2(vec2(x/(wx*11.),lz*.21-uTime*.1));
    float w=w1*.45+w2*.35+w3*.3;
    float fres=mix(.16,.62,smoothstep(.3,.8,w));
    vec3 deep=vec3(.012,.060,.085); col=mix(deep,skyc(vec3(d.x,.10+.25*w,1.))*.86,fres);
    col+=vec3(.9,.86,.78)*pow(smoothstep(.72,.98,w1*.6+w2*.45),3.)*.35;
    col=mix(col,haze,1.-exp(-ts/90000.));
  }
  // ship, standing on the water at distance uD
  float y0=fl?0.:-uD*uD/(2.*uReff); float yaw=.42, cy=cos(yaw), sy=sin(yaw); vec3 o=vec3(0,H,0);
  float tn=(uD-140.)/d.z; vec3 a=o+d*tn-vec3(0,y0,uD);
  if(abs(a.x)<125.&&a.y>-3.&&a.y<60.){
    vec3 rp=vec3(a.x*cy-a.z*sy,a.y,a.x*sy+a.z*cy), rd=vec3(d.x*cy-d.z*sy,d.y,d.x*sy+d.z*cy);
    float t=0.; bool hit=false;
    for(int i=0;i<90;i++){ float h=ship(rp+rd*t); if(h<.06+uD*ppx*.3){hit=true;break;} t+=h; if(t>290.) break; }
    if(hit&&tn+t<dist&&(rp+rd*t).y>-.2){
      vec3 q=rp+rd*t; float px=uD*ppx; float e=max(.12,px*.6); ship(q); float m=gMat;
      vec3 n=normalize(vec3(ship(q+vec3(e,0,0))-ship(q-vec3(e,0,0)),ship(q+vec3(0,e,0))-ship(q-vec3(0,e,0)),ship(q+vec3(0,0,e))-ship(q-vec3(0,0,e)))); gMat=m;
      vec3 S=vec3(SUN.x*cy-SUN.z*sy,SUN.y,SUN.x*sy+SUN.z*cy);
      float s=1.,k=1.; for(int i=0;i<14;i++){ float h=ship(q+n*.4+S*k); s=min(s,6.*h/k); k+=max(h,1.); } gMat=m;
      vec3 c=shipCol(q,n,px)*(max(dot(n,S),0.)*clamp(s,0.,1.)*vec3(2.1,1.95,1.7)+vec3(.24,.30,.38)*(.65+.35*n.y));
      col=mix(c,haze,1.-exp(-uD/90000.));
    }
  }
  put(col*.60);
}`;

function toY(y: number, s: State, v: View) {
  const a = Math.atan((y - s.eye) / s.d) - aim(s, v);
  return v.h / 2 - lens(s.zoom, v) * Math.tan(a) * v.h;
}

export const ship: Lab = {
  id: "ship",
  tab: "Ship",
  title: "Zoom in on a ship past the horizon",
  lead: "A 52 m tall container ship, seen through a superzoom camera from the shore. If the hull were only too small to see, zooming in would bring it back.",
  moving: true,
  defaults: { d: 22000, eye: 3, zoom: autoZoom(22000), k: 0.13, manual: 0 },
  controls: [
    { kind: "range", id: "d", label: "Distance", min: 2000, max: 40000, step: 100, fmt: (v) => `${(v / 1000).toFixed(1)} km` },
    { kind: "range", id: "zoom", label: "Zoom", min: 1, max: 125, log: true, fmt: (v) => `×${v < 10 ? v.toFixed(1) : Math.round(v)}` },
    { kind: "range", id: "eye", label: "Camera height above the sea", min: 1, max: 60, log: true, fmt: (v) => `${v < 10 ? v.toFixed(1) : Math.round(v)} m` },
    { kind: "choice", id: "k", label: "Air bending the light", options: [["None", 0], ["Typical", 0.13], ["Strong", 0.5]] },
  ],
  onSet(s, id) { if (id === "zoom") s.manual = 1; else if (id === "d" && !s.manual) s.zoom = autoZoom(s.d); },
  frag,
  textures: [],
  uniforms: (s, v) => ({ uD: s.d, uEye: s.eye, uReff: effectiveRadius(s.k), uF: lens(s.zoom, v), uPitch: aim(s, v) }),
  overlay(g, s, v) {
    const ppm = (lens(s.zoom, v) * v.h) / s.d;
    const drop = (s.d * s.d) / (2 * effectiveRadius(s.k)), hid = Math.min(TOP, hiddenHeight(s.d, s.eye, s.k));
    if (ppm * TOP < 36) { label(g, `The ship is ${num(ppm * LEN)} pixels long. Zoom in.`, v.w / 2, v.h / 2 + 34, { align: "center" }); return; }
    const scale = (x: number, y0: number, h: number, c: string, side: -1 | 1) => {
      const Y = (m: number) => toY(y0 + m, s, v);
      if (h > 0.5) line(g, x, Y(0), x, Y(h), "#ff7a6b", 3, [4, 4]);
      line(g, x, Y(h), x, Y(TOP), c, 2);
      const step = ppm * 10 > 20 ? 10 : 25;
      for (let m = 0; m <= 50; m += step) {
        line(g, x, Y(m), x + side * 7, Y(m), m < h ? "#ff7a6b" : c, 1.5);
        label(g, `${m}${m === 50 ? " m" : ""}`, x + side * 12, Y(m), { align: side < 0 ? "right" : "left", size: 12, color: m < h ? "#ff9d92" : INK.white });
      }
      const text = h > 0.5 ? `${h.toFixed(h < 10 ? 1 : 0)} m hidden` : "nothing hidden";
      tag(g, text, x + side * 12, Y(0) + 24, h > 0.5 ? "lost" : side < 0 ? "globe" : "flat", side < 0 ? "right" : "left");
    };
    const half = Math.min((LEN / 2) * ppm * 0.98 + 22, v.w / 2 - 98);
    if (v.mode !== "flat") scale(v.w / 2 - half, -drop, hid, INK.globe, -1);
    if (v.mode !== "globe") scale(v.w / 2 + half, 0, 0, INK.flat, 1);
  },
  readings: (s) => [
    ["Ship hidden below the horizon", `${hiddenHeight(s.d, s.eye, s.k).toFixed(1)} m`, "0 m"],
    ["Distance to the horizon", `${(seaHorizon(s.eye, s.k) / 1000).toFixed(1)} km`, "no horizon line, only haze"],
    ["Change when you zoom in", "none", "none"],
  ],
  plot: (s) => ({
    x: { label: "Distance, km", min: 0, max: 40, ticks: [0, 10, 20, 30, 40] },
    y: { label: "Metres hidden", min: 0, max: 60, ticks: [0, 20, 40, 60] },
    globe: (x) => hiddenHeight(x * 1000, s.eye, s.k), flat: () => 0, now: s.d / 1000,
    lines: [{ y: 12.5, name: "deck" }, { y: 44, name: "bridge" }],
  }),
  notes: [
    "Zoom changes how big the ship looks. It can't change what is in the way. A boat that really is just too small to see does come back when you zoom, which is why videos of small, nearby boats seem to show the opposite. Move the ship inside the horizon and try it.",
    "Air bends light a little round the curve, so real ships are visible slightly further than plain geometry says. Surveyors allow for it with a standard figure of about 0.13. Over cold water the bending can be much stronger, which is why some long-distance photos show more than expected. Set it to Strong to see that.",
    "Raising the camera brings the hull back, because a higher eye sees over more of the curve. On a flat sea, height would make no difference.",
  ],
};
