import { bendingNeeded, clamp, effectiveRadius, eightInches, heightAtWater, hiddenHeight } from "../physics";
import { SEA } from "./sea";
import { INK, label, line, num, ruler, tag, ticks, type Lab, type State, type View } from "./types";

const FT = 0.3048, MILE = 1609.344;
const hid = (s: State) => hiddenHeight(s.d, s.eye, s.k);
const drop = (s: State) => (s.d * s.d) / (2 * effectiveRadius(s.k));
const size = (s: State, m: number) => { const v = s.imperial ? m / FT : m; return `${num(v, v && Math.abs(v) < 10 ? 1 : 0)} ${s.imperial ? "ft" : "m"}`; };

// Distances and heights as published. The camera height is our own estimate where the source gives none.
const EXAMPLES: [string, State][] = [
  ["Chicago", { d: 91000, eye: 5, top: 442, look: 0, dusk: 1 }],
  ["Turning Torso", { d: 47900, eye: 2, top: 190, look: 1, dusk: 0 }],
  ["Mount Canigou", { d: 263000, eye: 244, top: 2785, look: 2, dusk: 1 }],
];

let photo: HTMLImageElement | null = null; // only ever held in memory

// ---------- Simulated view, framed so both predictions fit ----------
function frame(s: State) {
  const line_ = hid(s) - drop(s), lo = Math.min(0, line_), hi = Math.max(s.top, line_), span = hi - lo;
  return { f: 0.56 / (span / s.d), mid: lo + span * 0.5 };
}
const tilt = (s: State) => Math.atan((frame(s).mid - s.eye) / s.d);
const toY = (m: number, s: State, v: View) => v.h / 2 - frame(s).f * Math.tan(Math.atan((m - s.eye) / s.d) - tilt(s)) * v.h;

const frag = `${SEA}
uniform float uD,uEye,uReff,uHid,uDrop,uTop,uLook,uDusk,uOff;
float rnd(float x){ return fract(sin(x*91.7)*43758.5); }
// height of the object at x, and a shade for it
vec2 thing(float x,float px){
  if(uLook<.5){
    float h=0.,s=.5;
    for(int k=0;k<3;k++){ float w=uTop*(k==0?.085:k==1?.12:.17), q=x+float(k)*w*.37, id=floor(q/w)+float(k)*57.; float a=abs(q)/uTop;
      float gap=step(.10,fract(q/w)); float hh=uTop*(.10+.58*pow(rnd(id),1.7))*exp(-a*a*.055)*(1.-.25*float(k))*gap; if(hh>h){h=hh;s=.3+.6*rnd(id+9.);} }
    float a=abs(x)/uTop; if(a<.075) { float t=a<.028?1.:a<.05?.80:.60; if(uTop*t>h){h=uTop*t;s=.12;} }
    if(abs(abs(x)-uTop*.018)<max(uTop*.0022,px*.5)) h=uTop*1.0;
    return vec2(h,s);
  }
  if(uLook<1.5){
    float h=uTop*(.05+.07*rnd(floor(x/(uTop*.16))))*step(.12,fract(x/(uTop*.16))),s=.4+.4*rnd(floor(x/(uTop*.16))+3.);
    return vec2(h,s);
  }
  float u=x/uTop; float r=n2(vec2(u*1.7+40.,3.5))*.5+n2(vec2(u*4.1+11.,9.5))*.26+n2(vec2(u*11.,21.5))*.13+n2(vec2(u*31.,33.5))*.06;
  float peak=max(0.,1.-abs(u)*.20-.10*smoothstep(0.,.5,abs(u))); return vec2(uTop*mix(.12+.50*r,1.-.35*(1.-r)*smoothstep(0.,1.6,abs(u)),smoothstep(.35,1.,peak))*exp(-u*u*.012)-uTop*.02*r*smoothstep(.0,.2,abs(u)),.2+.5*r);
}
void main(){
  if(uOff>.5){ outCol=vec4(.02,.03,.035,1.); return; }
  bool fl=flatSide(); vec2 p=screen(); float ppx=1./(uF*uRes.y), px=uD*ppx;
  p+=(n2(vec2(p.x*90.,p.y*160.-uTime*2.5))-.5)*vec2(.0022,.0012)*exp(-p.y*p.y*6.);
  vec3 d=camRay(p); vec3 tint=mix(vec3(1),vec3(1.02,.70,.58),uDusk);
  vec3 col=mix(skyc(vec3(d.x,max(d.y,0.)+.02*(p.y+.5),d.z)),mix(vec3(1.05,.50,.20),vec3(.40,.34,.44),smoothstep(-.35,.6,p.y+.06*fbm(vec2(p.x*3.,p.y*22.)))),uDusk);
  vec3 haze=mix(vec3(.58,.68,.76),vec3(.80,.42,.24),uDusk);
  float ts=toSea(d,uEye,uReff,fl);
  if(ts>0.) col=mix(mix(sea(d,ts,ppx),vec3(.20,.27,.33)*(.96+.08*n2(vec2(p.x*9.,p.y*300.))),smoothstep(30.,200.,uEye))*tint,haze,(1.-exp(-ts/140000.))*.8);
  // the object, a flat cut-out at its true distance; whatever stands below uHid is behind the water
  float x=d.x*uD/d.z, y=uEye+d.y*uD/d.z+(fl?0.:uDrop), low=fl?0.:uHid;
  vec2 t=thing(x,px); vec3 c=mix(vec3(.16,.19,.23),vec3(.42,.45,.48),t.y);
  float cover=smoothstep(-.7,.7,(t.x-y)/px);
  if(uLook<.5){ float w=smoothstep(.2,.6,abs(fract(y/(uTop*.012))-.5)*2.); c*=mix(1.,.72+.4*w,smoothstep(.5,.15,px/(uTop*.012))); }
  if(uLook>.5&&uLook<1.5){ // nine twisting blocks
    float n=clamp(y/uTop,0.,.999), seg=floor(n*9.), tw=radians(90.)*n, a=abs(cos(tw))+abs(sin(tw)), W=uTop*.082*a;
    float q=abs(x+uTop*.006*sin(n*5.)); float in_=smoothstep(.7,-.7,(q-W)/px)*smoothstep(.7,-.7,(y-uTop)/px);
    vec3 tc=mix(vec3(.62,.64,.66),vec3(.30,.33,.37),smoothstep(-.35,.45,x/W+cos(tw*2.)*.55)); float g=abs(fract(n*9.)-.5); tc*=1.-.55*smoothstep(.44,.47,g);
    float fl_=abs(fract(n*54.)-.5); tc*=mix(1.,.82+.36*smoothstep(.1,.4,fl_),smoothstep(.6,.2,px/(uTop/54.)));
    c=mix(c,tc,in_); cover=max(cover,in_); }
  if(uLook>1.5) c=mix(vec3(.12,.13,.17),vec3(.24,.24,.30),fbm(vec2(x,y*2.)/uTop*6.));
  c=mix(c,vec3(.14,.09,.10),uDusk*.8);
  c=mix(c,haze,.16+.20*smoothstep(1.,0.,(y-low)/uTop*3.));
  col=mix(col,c,cover*smoothstep(-.7,.7,(y-low)/px));
  put(col*mix(.60,.66,uDusk));
}`;

// ---------- Photograph ----------
/** Where the photograph sits on the screen. */
function place(s: State, v: View) {
  const k = Math.min(v.w / photo!.naturalWidth, v.h / photo!.naturalHeight) * s.pz;
  return { k, x: v.w / 2 - s.pcx * photo!.naturalWidth * k, y: v.h / 2 - s.pcy * photo!.naturalHeight * k };
}
const MARKS = ["m0", "m1", "m2"];
const markY = (i: number, s: State, v: View) => { const p = place(s, v); return p.y + s[MARKS[i]] * photo!.naturalHeight * p.k; };
const handleX = (i: number, v: View) => (v.w * (i === 0 ? 0.12 : i === 1 ? 0.22 : 0.32));
const active = (s: State) => (s.by ? [0, 2] : [0, 1, 2]);
/** Pixels in the photograph for each metre at the object. */
function scale(s: State) {
  if (s.by) return ((s.mm / 36) * Math.max(photo!.naturalWidth, photo!.naturalHeight)) / s.d;
  return ((s.m1 - s.m0) * photo!.naturalHeight) / (s.top - s.second);
}
/** Metres hidden in the photograph, going by the markers. Null if they don't make sense yet. */
function measured(s: State) {
  if (!photo) return null;
  const p = scale(s);
  if (!(p > 0) || !Number.isFinite(p) || s.m2 <= s.m0) return null;
  return heightAtWater(s.m0 * photo.naturalHeight, s.m2 * photo.naturalHeight, s.top, p);
}
const hasPhoto = (s: State) => !!(s.photo && photo);

export const check: Lab = {
  id: "check",
  tab: "Photo checker",
  title: "Check a long-distance photo",
  lead: "Put in how far away something is, how tall it is and how high the camera was. You'll see how much each Earth would hide. Then add your own photo and measure it.",
  moving: true,
  wheel: "pz",
  wheelDoes: "enlarge",
  defaults: { ...EXAMPLES[1][1], ex: 1, k: 0.13, imperial: 0, photo: 0, second: 100, by: 0, mm: 600, m0: 0.25, m1: 0.45, m2: 0.7, pz: 1, pcx: 0.5, pcy: 0.5, sel: 0 },
  controls: [
    { kind: "photo", label: "Add your photo" },
    { kind: "action", id: "remove", label: "Remove photo", show: (s) => hasPhoto(s) },
    { kind: "choice", id: "ex", label: "Known examples", options: EXAMPLES.map(([n], i) => [n, i]), show: (s) => !hasPhoto(s) },
    { kind: "number", id: "d", label: "Distance", unit: "km", min: 1, max: 1000, base: 1000, per: ["miles", MILE] },
    { kind: "number", id: "eye", label: "Camera height", unit: "m", min: 0.2, max: 9000, base: 1, per: ["ft", FT] },
    { kind: "number", id: "top", label: "Object's height", unit: "m", min: 2, max: 9000, base: 1, per: ["ft", FT] },
    { kind: "number", id: "second", label: "Second marker", unit: "m", min: 0, max: 9000, base: 1, per: ["ft", FT], show: (s) => hasPhoto(s) && !s.by },
    { kind: "number", id: "mm", label: "Lens, full-frame", unit: "mm", min: 8, max: 6000, base: 1, show: (s) => hasPhoto(s) && !!s.by },
    { kind: "choice", id: "by", label: "Get the scale from", options: [["A second known height", 0], ["The lens, if uncropped", 1]], show: (s) => hasPhoto(s) },
    { kind: "range", id: "pz", label: "Enlarge photo", min: 1, max: 20, log: true, fmt: (v) => `×${v.toFixed(1)}`, show: (s) => hasPhoto(s) },
    { kind: "range", id: "k", label: "Air bending the light", min: 0, max: 0.6, step: 0.01, fmt: (v) => v.toFixed(2), marks: [["None", 0], ["Typical", 0.13], ["Mirage", 0.5]] },
    { kind: "choice", id: "imperial", label: "Units", options: [["Metres", 0], ["Feet and miles", 1]] },
  ],
  onSet(s, id) {
    if (id === "ex") Object.assign(s, EXAMPLES[s.ex][1]);
    else if (["d", "eye", "top"].includes(id)) s.ex = -1;
    if (s.second >= s.top) s.second = s.top / 2;
  },
  photo(img, s) { photo = img; Object.assign(s, { photo: 1, pz: 1, pcx: 0.5, pcy: 0.5, m0: 0.25, m1: 0.45, m2: 0.7, ex: -1, second: Math.min(s.second, s.top / 2) }); },
  act(s, id) { if (id === "remove") { photo = null; s.photo = 0; } },
  noWipe: (s) => hasPhoto(s),
  frag,
  textures: [],
  uniforms: (s) => ({ uD: s.d, uEye: s.eye, uReff: effectiveRadius(s.k), uHid: hid(s), uDrop: drop(s), uTop: s.top, uLook: s.look, uDusk: s.dusk, uF: frame(s).f, uPitch: tilt(s), uOff: hasPhoto(s) ? 1 : 0 }),
  overlay(g, s, v) {
    if (!hasPhoto(s)) {
      const half = Math.min(s.top * (s.look === 1 ? 0.16 : 0.62) * ((frame(s).f * v.h) / s.d) + 26, v.w / 2 - 100), fmt = (m: number) => size(s, m), per = s.imperial ? FT : 1;
      if (v.mode !== "flat") {
        const y = toY(hid(s) - drop(s), s, v), x2 = v.mode === "split" ? v.split * v.w : v.w;
        if (hid(s) > 0) { line(g, 0, y, x2, y, INK.globe, 1, [3, 5]); }
        ruler(g, { x: v.w / 2 - half, y: (m) => toY(m - drop(s), s, v), top: s.top, hid: hid(s), side: -1, fmt, per });
      }
      if (v.mode !== "globe") ruler(g, { x: v.w / 2 + half, y: (m) => toY(m, s, v), top: s.top, hid: 0, side: 1, fmt, per });
      return;
    }
    const p = place(s, v), img = photo!;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, p.x, p.y, img.naturalWidth * p.k, img.naturalHeight * p.k);
    // where each Earth says the waterline should fall
    const ppm = scale(s) * p.k, ok = measured(s) !== null, top = markY(0, s, v);
    const want = (m: number, c: "globe" | "flat", text: string, dy: number) => {
      const y = top + (s.top - m) * ppm, off = y > v.h - 20;
      if (!off && y > 8) line(g, 0, y, v.w, y, INK[c], 2, [10, 6]);
      tag(g, off ? `${text}: below this picture` : text, v.w - 12, clamp(y + dy, 48, v.h - (c === "globe" ? 118 : 88)), c, "right", 13);
    };
    if (ok) {
      if (v.mode !== "flat") want(Math.min(hid(s), s.top), "globe", hid(s) >= s.top ? "Globe: all of it hidden" : "Globe: waterline here", -16);
      if (v.mode !== "globe") want(0, "flat", "Flat: waterline here", 16);
    }
    for (const i of active(s)) {
      const y = markY(i, s, v), x = handleX(i, v), on = s.sel === i;
      line(g, 0, y, v.w, y, on ? "#ffe27a" : INK.white, on ? 2 : 1.25);
      g.fillStyle = on ? "#ffe27a" : "#fff"; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.fillStyle = "#14242b"; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 4, y - 1.5); g.lineTo(x - 4, y - 1.5); g.moveTo(x, y + 6); g.lineTo(x + 4, y + 1.5); g.lineTo(x - 4, y + 1.5); g.fill();
      label(g, i === 0 ? `Top, ${size(s, s.top)}` : i === 1 ? `Point at ${size(s, s.second)}` : "Waterline", x + 16, y - 12, { weight: 620 });
    }
  },
  drag: {
    hint: "",
    down(_x, y, s, v) {
      if (!hasPhoto(s)) return false;
      const near = active(s).map((i) => [Math.abs(markY(i, s, v) - y), i]).sort((a, b) => a[0] - b[0])[0];
      s.held = near[0] < 22 ? near[1] : -1;
      if (s.held >= 0) s.sel = s.held;
      return true;
    },
    move(dx, dy, _x, y, s, v) {
      const p = place(s, v), H = photo!.naturalHeight * p.k, W = photo!.naturalWidth * p.k;
      if (s.held >= 0) s[MARKS[s.held]] = clamp((y - p.y) / H, 0, 1);
      else { s.pcx = clamp(s.pcx - dx / W, 0, 1); s.pcy = clamp(s.pcy - dy / H, 0, 1); }
    },
  },
  key(key, s, v) {
    if (!hasPhoto(s)) return false;
    const a = active(s), i = Math.max(0, a.indexOf(s.sel));
    if (key === "ArrowLeft" || key === "ArrowRight") s.sel = a[(i + (key === "ArrowRight" ? 1 : a.length - 1)) % a.length];
    else if (key === "ArrowUp" || key === "ArrowDown") { const m = MARKS[a[i]]; s[m] = clamp(s[m] + (key === "ArrowUp" ? -1 : 1) / (photo!.naturalHeight * place(s, v).k), 0, 1); }
    else return false;
    return true;
  },
  readings(s) {
    const h = Math.min(hid(s), s.top), m = measured(s), rows: [string, string, string][] = [
      ["Hidden behind the water", hid(s) >= s.top ? `all ${size(s, s.top)}` : size(s, h), size(s, 0)],
      ["Still showing", size(s, s.top - h), `all ${size(s, s.top)}`],
    ];
    if (hasPhoto(s)) {
      if (m === null) rows.push(["Your photo", "Put the markers in order, top to bottom", ""]);
      else {
        const by = (p: number) => { const e = m - p; return Math.abs(e) < s.top * 0.005 ? "matches" : `${size(s, Math.abs(e))} ${e > 0 ? "more" : "less"} hidden`; }, k = bendingNeeded(s.d, s.eye, m);
        rows.unshift([`Your photo: ${size(s, Math.max(0, m))} hidden`, by(Math.min(hid(s), s.top)), by(0)]);
        rows.push(["Air bending that would fit it", k === null ? "none does" : k.toFixed(2), m > s.top * 0.02 ? "none does" : "any"]);
      }
    }
    rows.push(["“8 inches per mile squared”", `${size(s, eightInches(s.d))}, ignoring the camera's height`, "none"]);
    return rows;
  },
  plot(s) {
    const u = s.imperial ? MILE : 1000, w = s.imperial ? FT : 1, X = (s.d / u) * 1.3, Y = Math.max(s.top, hid(s)) / w * 1.15;
    return {
      x: { label: s.imperial ? "Distance, miles" : "Distance, km", min: 0, max: X, ticks: ticks(X) },
      y: { label: s.imperial ? "Feet hidden" : "Metres hidden", min: 0, max: Y, ticks: ticks(Y, 3), fmt: (n) => (n >= 1000 ? `${n / 1000}k` : String(n)) },
      globe: (x) => hiddenHeight(x * u, s.eye, s.k) / w, flat: () => 0, now: s.d / u, scrub: ["d", u], lines: [{ y: s.top / w, name: "top of the object" }],
    };
  },
  notes: [
    "Your photo is opened by your own browser and never leaves your device. Nothing is uploaded or saved.",
    "To measure a photo you need something with a known height, such as a tower, and a second point on it whose height you also know. Drag the first marker to the top, the second to that point and the third to where the water cuts it off. Tilted photos should be straightened first. If your answer changes a lot when you nudge a marker, enlarge the photo.",
    "Joshua Nowicki photographed the Chicago skyline in April 2015 from Grand Mere State Park, almost 60 miles away. With typical air, even Willis Tower should be hidden from there, and on most days it is. The local weather forecaster explained that evening's view as a superior mirage: cool air over the lake bent the light much further than usual. It's a fair example of why one photo without the weather proves little either way.",
    "Mathias KP filmed the Turning Torso in Malmö from several distances. From 47.9 km away more than half of the 190 m tower is missing, and it is the bottom half. The height of his camera isn't given, so 2 m is our estimate.",
    "Mount Canigou can be seen from a hill near Marseille for a few days each February and November, when the Sun sets behind it. Only about the top tenth shows. On a flat Earth all 2,785 m would.",
    "Eight inches per mile squared is how far the surface drops below a level line from your feet. It doesn't tell you how much is hidden, because your eye is above the ground and sees past the horizon.",
  ],
};
