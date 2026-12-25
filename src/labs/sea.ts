// Open water seen from low down. Shared by the ship and the photo checker.
export const SEA = `
vec3 skyc(vec3 d){
  float e=max(d.y,0.); vec3 c=mix(vec3(.58,.68,.76),vec3(.20,.38,.66),1.-exp(-e*(3.+9.*smoothstep(1.,60.,uF)*uF*.12)));
  float cl=smoothstep(.50,.72,fbm(vec2(d.x*14.+3.,d.y*60.+uTime*.01))); c=mix(c,vec3(.86,.85,.83),cl*.5*smoothstep(.01,.08,e)); return c*1.05;
}
// distance to the water, or -1 above the horizon
float toSea(vec3 d,float H,float R,bool flat_){
  if(d.y>=0.) return -1.;
  if(flat_) return -H/d.y;
  float b=(R+H)*d.y,c=H*(2.*R+H),D=b*b-c; return D>0.?c/(-b+sqrt(D)):-1.;
}
vec3 sea(vec3 d,float ts,float ppx){
  float x=d.x*ts, z=d.z*ts; float fx=ts*ppx;
  float lz=log(z)*64.; float wx=1.6+fx*7.;
  lz+=(n2(vec2(x/(wx*4.),lz*.22))-.5)*7.+(n2(vec2(x/(wx*1.3),lz*.7))-.5)*2.4; float w1=n2(vec2(x/wx+uTime*.5,lz*1.7+uTime*1.1)), w2=n2(vec2(x/(wx*3.1)-uTime*.3,lz*.6+uTime*.6)), w3=n2(vec2(x/(wx*11.),lz*.21-uTime*.1));
  float w=w1*.45+w2*.35+w3*.3;
  float fres=mix(.16,.62,smoothstep(.3,.8,w));
  vec3 deep=vec3(.012,.060,.085); vec3 col=mix(deep,skyc(vec3(d.x,.10+.25*w,1.))*.86,fres);
  col+=vec3(.9,.86,.78)*pow(smoothstep(.72,.98,w1*.6+w2*.45),3.)*.35;
  return col;
}`;
