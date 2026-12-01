/**
 * The liquid wall's shaders (WebGL 1, GLSL ES 1.0). The body of LIQUID_FS is SplitIT's
 * (src/lib/glass/shaders.ts:21-60): soft-edged masses that merge and part, glossy at the rim, a
 * colour ripple (the new world spreading in a ring) and a touch ripple. FirstFifty adds moods for
 * the hero chapters: `warp` churns the liquid (storm), `flicker` brightens the sky like distant
 * lightning, `arcs` draws electric filaments crawling over the masses, `shade` darkens the wall,
 * and `uFlash` is the lightning strike's white-out.
 * Positions are CSS pixels, y down.
 */

const DITHER = "(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.";

/** A triangle over the whole target. */
export const FULL_VS =
  "attribute vec2 a;varying vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0.,1.);}";

export const LIQUID_FS = `precision highp float;
uniform vec2 uView,uL;uniform float uT,uGloss,uTouchA,uFlash;
uniform vec3 uA0,uA1,uC1,uC2,uA0p,uA1p,uC1p,uC2p,uGlow,uRip,uTouch;uniform vec3 uBl[7];
uniform vec4 uMood;
varying vec2 vUv;
vec3 gA0,gA1,gC1,gC2;float gF;
void pick(vec2 p){
  if(uRip.z<0.){gA0=uA0;gA1=uA1;gC1=uC1;gC2=uC2;return;}
  float s=smoothstep(uRip.z-46.,uRip.z+46.,length(p-uRip.xy));
  gA0=mix(uA0,uA0p,s);gA1=mix(uA1,uA1p,s);gC1=mix(uC1,uC1p,s);gC2=mix(uC2,uC2p,s);
}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
vec3 wall(vec2 p){
  vec2 uv=p/uView;
  float g=uv.y+.2*sin(uv.x*2.6+uT*.13)+.12*sin(uv.y*3.4-uT*.1+uv.x*1.3);
  vec3 c=mix(gA0,gA1,smoothstep(-.05,1.05,g));
  float f=0.;vec2 gr=vec2(0.);
  for(int i=0;i<7;i++){vec3 b=uBl[i];vec2 v=p-b.xy;float d2=dot(v,v)+30.;float k=b.z*b.z/d2;f+=k;gr-=2.*k/d2*v;}
  gF=f;
  float cov=smoothstep(.975,1.025,f);
  float halo=smoothstep(.38,1.,f)*(1.-cov);
  c=mix(c,gC2,halo*.22);
  if(cov>.001){
    float h=clamp((f-1.)/1.7,0.,1.);float sl=1.-h;
    vec2 gn=gr/(length(gr)+1e-4);
    vec3 n=normalize(vec3(-gn*sl*sl*1.7,1.));
    vec3 body=mix(gC1,gC2,smoothstep(0.,.9,h));
    body=mix(body,gC1,.5*(.5+.5*dot(n.xy,uL)));
    float fres=pow(1.-n.z,1.9);
    float sp=pow(max(dot(n,normalize(vec3(uL,.62))),0.),70.);
    float sp2=pow(max(dot(n,normalize(vec3(-uL,.7))),0.),12.);
    body*=1.+.2*sin(p.y*.011+p.x*.007+uT*.22);
    c=mix(c,body+uGlow*(fres*.6+sp*.9*uGloss+sp2*.12),cov);
  }
  return c;
}
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uView;
  float m=min(uView.x,uView.y);
  if(uMood.x>0.){vec2 q=p/m;p+=uMood.x*m*.045*vec2(sin(q.y*5.1+uT*1.3+sin(q.x*3.3-uT*.9)),cos(q.x*4.7-uT*1.1+sin(q.y*2.9+uT*.7)));}
  pick(p);
  if(uRip.z>=0.){float rd=length(p-uRip.xy);float rg=exp(-pow((rd-uRip.z)/34.,2.));p+=normalize(p-uRip.xy+1e-3)*rg*20.;}
  if(uTouchA>0.){float rd=length(p-uTouch.xy);float rg=exp(-pow((rd-uTouch.z)/22.,2.));p+=normalize(p-uTouch.xy+1e-3)*rg*13.*uTouchA;}
  vec3 c=wall(p);
  vec2 uv=p/uView;
  c*=1.-uMood.w*.55;
  c+=uGlow*uMood.y*.2*(1.25-uv.y);
  if(uMood.z>0.){
    vec2 q=p/m*3.;
    float n=vnoise(q+vec2(uT*.7,-uT*.45))*.7+vnoise(q*2.9-vec2(uT*1.6,uT*.9))*.3;
    float line=pow(max(1.-abs(n-.5)*38.,0.),2.);
    float gate=smoothstep(.52,.72,vnoise(q*.6+vec2(-uT*.35,uT*.25)+3.1));
    c+=mix(uGlow,vec3(1.),.6)*line*gate*uMood.z*smoothstep(.45,1.2,gF)*(.5+1.2*uMood.y);
  }
  c=mix(c,uGlow,clamp(uFlash,0.,1.)*.92);
  gl_FragColor=vec4(c+${DITHER},1.);
}`;
