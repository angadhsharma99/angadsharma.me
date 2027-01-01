import { clamp } from './spring';

/**
 * Loose light. The big words come apart into points as they leave the screen and settle out of points
 * as they arrive, and the same points pour into the button under the pointer.
 *
 * To carry an even sheet of light on to the letters without tearing it, every point needs a place to
 * land: first across, in step with how much ink each column holds, then down. That is the plan below.
 */
export const PHOTON_VS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_plan; uniform vec4 u_rect, u_to; uniform vec2 u_view; uniform vec3 u_burst;
uniform float u_t, u_s, u_dir, u_gain, u_size, u_pour; uniform int u_mode; out vec3 v_c;
uint hh(uint x){ x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return x; }
float rn(uint i,uint k){ return float(hh(i*4u+k)>>8)/16777216.; }
vec2 plan(vec2 s){
  ivec2 z = textureSize(u_plan,0); vec2 q = s*vec2(z)-.5; ivec2 i = ivec2(floor(q)); vec2 f = q-vec2(i);
  vec2 a = texelFetch(u_plan,clamp(i,ivec2(0),z-1),0).xy, b = texelFetch(u_plan,clamp(i+ivec2(1,0),ivec2(0),z-1),0).xy;
  vec2 c = texelFetch(u_plan,clamp(i+ivec2(0,1),ivec2(0),z-1),0).xy, d = texelFetch(u_plan,clamp(i+ivec2(1,1),ivec2(0),z-1),0).xy;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
// The lean of a water surface: a handful of slow swells. Light that crosses it gathers into folds.
vec2 swell(vec2 p,float t){ vec2 g = vec2(0.); float an = .5, k = 2.2, am = .30; for(int i=0;i<5;i++){ vec2 d = vec2(cos(an),sin(an)); g += d*am*cos(dot(d,p)*k+t*(.20+.06*float(i))+float(i)*2.1); an += 2.4; k *= 1.6; am *= .58; } return g; }
void main(){
  int band = gl_VertexID%3; uint i = uint(gl_VertexID/3);
  vec2 s = vec2(rn(i,0u),rn(i,1u)); float e = rn(i,2u), w = rn(i,3u), lag = float(band)-1., L = 1.; vec2 P;
  if(u_mode==0){                                                     // a word
    vec2 T = u_rect.xy+plan(s)*u_rect.zw;
    float q = clamp(u_s*1.35-.35*e+lag*.030*(1.-u_s),0.,1.), off = 1.-q; off *= off*(1.4-.4*off);
    vec2 n = T/u_view.y;
    P = T + (swell(n*1.6+s*.25,u_t)*vec2(.62,.46)+swell(s*4.+3.,u_t*.7)*.10)*u_view.y*off;
    P.y += u_dir*u_view.y*(.10+.34*w)*off; P.x += (n.x-u_view.x/u_view.y*.5)*u_view.y*.22*off;
    L = smoothstep(.0,.22,q)*(1.-smoothstep(.90,1.,u_s));
  } else if(u_mode==1){                                              // into a button
    float ph = fract(u_t*(.55+.45*w)+w*17.+e*31.), u = ph*ph*(1.5-.5*ph);
    vec2 T = u_to.xy+u_to.zw*s, A = vec2(u_to.x+u_to.z*(.5+(s.x-.5)*1.25+(w-.5)*.3), u_to.y-u_view.y*(.035+.10*e));
    P = mix(A,T,u); P.x += sin(u*5.+w*20.+u_t)*u_view.y*.006*(1.-u); P.y += lag*(.8+2.2*u);
    L = u_pour*smoothstep(0.,.22,ph)*(1.-.6*smoothstep(.92,1.,ph));
  } else {                                                           // thrown out of one
    float a = w*6.2832+e*40., sp = .04+.34*pow(fract(w*91.7),2.2), g = u_burst.z;
    P = u_to.xy+u_to.zw*s+vec2(cos(a),sin(a)*.8-.2)*sp*(1.-exp(-g*3.2))*u_view.y+lag*1.3*vec2(cos(a),sin(a))+vec2(0.,.14*g*g*u_view.y);
    L = 1.4*exp(-g*2.8);
  }
  v_c = (band==0?vec3(.52,.24,.09):band==1?vec3(.32,.43,.27):vec3(.16,.31,.56))*L*u_gain;
  gl_Position = vec4(P.x/u_view.x*2.-1.,1.-P.y/u_view.y*2.,0.,1.); gl_PointSize = u_size;
}`;
export const PHOTON_FS = `#version 300 es
precision highp float; in vec3 v_c; out vec4 o; void main(){ o = vec4(v_c,0.); }`;

/** Where each point of an even sheet has to land so that the letters come out evenly lit. Values are 0 to 1 across the picture. */
export function planFor(canvas: HTMLCanvasElement): { data: Float32Array; w: number; h: number; cover: number } {
  const mw = 420;
  const mh = Math.max(24, Math.round((mw * canvas.height) / canvas.width));
  const small = document.createElement('canvas');
  small.width = mw;
  small.height = mh;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, mw, mh);
  const px = ctx.getImageData(0, 0, mw, mh).data;
  const ink = new Float32Array(mw * mh);
  const upTo = new Float64Array(mw + 1);
  let cover = 0;
  for (let x = 0; x < mw; x++) {
    let sum = 0;
    for (let y = 0; y < mh; y++) {
      const a = px[(y * mw + x) * 4 + 3] / 255;
      cover += a;
      sum += ink[y * mw + x] = a + 0.0008;
    }
    upTo[x + 1] = upTo[x] + sum;
  }
  const w = 512, h = 192, data = new Float32Array(w * h * 2);
  for (let i = 0, x = 0; i < w; i++) {
    const u = ((i + 0.5) / w) * upTo[mw];
    while (x < mw - 1 && upTo[x + 1] < u) x++;
    const column = upTo[x + 1] - upTo[x];
    const fx = (u - upTo[x]) / column;
    for (let j = 0, y = 0, run = 0; j < h; j++) {
      const v = ((j + 0.5) / h) * column;
      while (y < mh - 1 && run + ink[y * mw + x] < v) run += ink[y++ * mw + x];
      data[(j * w + i) * 2] = (x + fx) / mw;
      data[(j * w + i) * 2 + 1] = (y + Math.min(1, (v - run) / ink[y * mw + x])) / mh;
    }
  }
  return { data, w, h, cover: cover / (mw * mh) };
}

/** What the buttons ask of the light. Written by ui/light.ts, read once a frame by the stage. */
export const pour = { el: null as Element | null, last: null as Element | null, amount: 0, burst: null as Element | null, age: 9 };
export function stepPour(dt: number) {
  pour.amount += ((pour.el ? 1 : 0) - pour.amount) * (1 - Math.exp(-dt * (pour.el ? 11 : 8)));
  if (pour.el) pour.last = pour.el;
  pour.age += dt * 1.4;
}

/** How settled a word is, from where it stands on the screen: 1 is letters, 0 is light. `dir` is the way the light goes. */
export function settled(centre: number, leaves: boolean): { s: number; dir: number } {
  if (centre > 0.5) return { s: leaves ? 1 : clamp((1.06 - centre) / 0.40), dir: 1 };
  return { s: clamp((centre + 0.10) / 0.24), dir: -1 };
}
