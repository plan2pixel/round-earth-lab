import dayUrl from "./assets/earth-day.webp";
import nightUrl from "./assets/earth-night.webp";
import cloudsUrl from "./assets/clouds.webp";
import moonUrl from "./assets/moon.webp";
import { coverageMap, noiseMap } from "./noise";

export type Uniforms = Record<string, number | number[]>;
export type TexName = "uDay" | "uNight" | "uClouds" | "uMoon" | "uNoise" | "uCover";

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;

// Shared by every view.
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
out vec4 outCol;
uniform vec2 uRes; uniform float uSplit,uTime,uF,uPitch;
uniform sampler2D uNoise;
const float PI=3.14159265;
vec2 screen(){ return (gl_FragCoord.xy-.5*uRes)/uRes.y; }
vec3 camRay(vec2 p){ vec3 d=normalize(vec3(p,uF)); float c=cos(uPitch),s=sin(uPitch); return vec3(d.x,d.y*c+d.z*s,d.z*c-d.y*s); }
bool flatSide(){ return gl_FragCoord.x>uSplit*uRes.x; }
// smoothstep that is also defined when the edges run downwards
float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
#define smoothstep ss
float dither(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ return texture(uNoise,p/256.).r; }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+17.; a*=.5; } return s; }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 film(vec3 x){ x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); return pow(clamp(x,0.,1.),vec3(1./2.2)); }
void put(vec3 c){ outCol=vec4(film(c)+(dither()-.5)/255.,1.); }
`;

export class Renderer {
  gl: WebGL2RenderingContext;
  private programs = new Map<string, { p: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> }>();
  private tex = new Map<TexName, WebGLTexture>();
  private pending = new Set<TexName>();
  constructor(public canvas: HTMLCanvasElement, private onChange: () => void) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no-webgl2");
    this.gl = gl;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }

  private bytes(name: TexName, size: number, data: Uint8Array, repeat: boolean) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const t = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    this.finish(repeat, repeat);
    this.tex.set(name, t);
  }
  private finish(rs: boolean, rt: boolean) {
    const gl = this.gl;
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rs ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, rt ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  private need(name: TexName) {
    if (this.tex.has(name) || this.pending.has(name)) return;
    if (name === "uNoise") return this.bytes(name, 256, noiseMap(), true);
    if (name === "uCover") return this.bytes(name, 512, coverageMap(), false);
    this.pending.add(name);
    const img = new Image();
    img.crossOrigin = "anonymous"; // needed inside a sandboxed frame
    img.onload = () => {
      const gl = this.gl, t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.finish(name !== "uMoon", false);
      this.tex.set(name, t);
      this.pending.delete(name);
      this.onChange();
    };
    img.src = { uDay: dayUrl, uNight: nightUrl, uClouds: cloudsUrl, uMoon: moonUrl }[name];
  }
  get loading() { return this.pending.size > 0; }

  private program(frag: string) {
    let e = this.programs.get(frag);
    if (e) return e;
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    e = { p, loc: new Map() };
    this.programs.set(frag, e);
    return e;
  }

  draw(frag: string, textures: TexName[], u: Uniforms) {
    const gl = this.gl, { p, loc } = this.program(frag);
    const at = (n: string) => { if (!loc.has(n)) loc.set(n, gl.getUniformLocation(p, n)); return loc.get(n)!; };
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(p);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    (["uNoise", ...textures] as TexName[]).forEach((n, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); // first, because making a texture binds it to the active unit
      this.need(n);
      gl.bindTexture(gl.TEXTURE_2D, this.tex.get(n) ?? null);
      gl.uniform1i(at(n), i);
    });
    gl.uniform2f(at("uRes"), this.canvas.width, this.canvas.height);
    for (const [k, v] of Object.entries(u)) {
      const l = at(k);
      if (!l) continue;
      if (typeof v === "number") gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v);
      else if (v.length === 3) gl.uniform3fv(l, v);
      else if (v.length === 9) gl.uniformMatrix3fv(l, false, v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
