/**
 * Passes per frame:
 *   WAKE   a small fluid field stirred by the pointer and by scrolling
 *   FIELD  light bent into ribbons by a moving surface, solved rather than painted
 *   SCENE  the light, the drafting grid and the oversized type
 *   WARP   the scene pushed around by the wake
 *   CAST   what each slab does to the wall behind it: a shadow, and the light it focuses
 *   GLASS  one quad per slab: in through a flat facet, across, out of the back, on to the scene
 * The scene's mip chain doubles as the smoke inside the glass, so it costs a few texture reads.
 *
 * One key light for everything, up and to the left. y points down, as in CSS.
 */
export const FULLSCREEN_VS = `#version 300 es
in vec2 a_pos; out vec2 v_uv;
void main(){ v_uv = a_pos*.5+.5; gl_Position = vec4(a_pos,0.,1.); }`;

/**
 * rg: velocity, carried along by itself. b: height of a ripple. a: its speed.
 * Stored in half floats, so it settles to true stillness.
 */
export const WAKE_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_px; uniform vec2 u_from, u_to, u_push; uniform float u_aspect, u_dt, u_scrollv, u_time;
void main(){
  vec4 q = texture(u_tex, v_uv);
  vec4 s = texture(u_tex, v_uv - q.xy*u_dt*.55);          // semi-Lagrangian: ask where this came from
  vec4 l = texture(u_tex, v_uv-vec2(u_px.x,0.)), r = texture(u_tex, v_uv+vec2(u_px.x,0.));
  vec4 d = texture(u_tex, v_uv-vec2(0.,u_px.y)), t = texture(u_tex, v_uv+vec2(0.,u_px.y));
  vec4 avg = (l+r+d+t)*.25;
  vec2 v = mix(s.xy, avg.xy, .09);
  // Ripples turn the flow along their own crests, which keeps eddies curling. The ripples
  // themselves never listen to the flow, so the whole thing can only lose energy.
  v += vec2(-(t.z-d.z), r.z-l.z)*.10;

  // Stir along the path the pointer took, not just where it ended up.
  vec2 k = vec2(u_aspect,1.);
  vec2 pa = (v_uv-u_from)*k, ba = (u_to-u_from)*k;
  float h = clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.);
  float g = exp(-dot(pa-ba*h,pa-ba*h)/(2.*.055*.055));
  v += u_push*g;
  v.y += u_scrollv*(.35+.65*sin(v_uv.x*9.+u_time*.7)*sin(v_uv.x*4.1-u_time*.4));

  float z = q.z, w = q.w;                                 // ripples stay put: only the flow is carried
  w = (w + (avg.z-z)*1.15)*.962;
  z = (z+w)*.984 + min(length(u_push)*.42,.05)*g;
  v *= exp(-u_dt*2.3);
  // Still at the edges, so nothing piles up there.
  vec2 e = smoothstep(vec2(0.),vec2(.03),v_uv)*smoothstep(vec2(0.),vec2(.03),1.-v_uv);
  o = vec4(clamp(v,-1.2,1.2), clamp(z,-.6,.6), clamp(w,-.3,.3))*vec4(e.x*e.y);
}`;

export const FIELD_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform vec2 u_res; uniform vec2 u_ptr; uniform vec2 u_ptrv;
uniform vec2 u_screen;                         // canvas to screen, when the canvas is taller than the screen
uniform float u_time, u_scroll, u_vel, u_ambient, u_mood, u_disp; uniform vec3 u_sig;

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
}

// A water surface as seven travelling waves. Returns its slope, and its curvature in H = (xx, yy, xy).
const int WAVES = 7;
vec2 surface(vec2 p, float t, out vec3 H){
  vec2 g = vec2(0.); H = vec3(0.);
  float ang = .35, k = 1.15, a = .215;
  for(int i=0;i<WAVES;i++){
    vec2 d = vec2(cos(ang),sin(ang));
    float ph = dot(d,p)*k + t*(.34+.085*float(i)) + float(i)*2.13;
    float s = sin(ph), c = cos(ph);
    g += d*(a*k*c);
    H -= vec3(d.x*d.x, d.y*d.y, d.x*d.y)*(a*k*k*s);
    ang += 2.399; k *= 1.36; a *= .560;     // golden-angle headings never line up into a grid
  }
  return g;
}

// Brightness is how much the surface squeezes a patch of light: one over the area it lands on.
// Each colour focuses at a slightly different depth, which is where the fringes come from.
vec3 caustic(vec2 q, float t, float depth, float soft){
  q += (vec2(noise(q*.55+t*.03),noise(q*.55+7.7-t*.03))-.5)*1.1;
  vec3 H; vec2 p = q;
  for(int i=0;i<3;i++) p = q - depth*surface(p,t,H);   // which ray lands here?
  surface(p,t,H);
  float T = H.x+H.y, D = H.x*H.y-H.z*H.z;
  vec3 z = depth*(1.+vec3(-1.,0.,1.)*u_disp*.085);
  vec3 area = 1.+z*T+z*z*D;
  // A fold is infinitely thin. Spread it over the pixel it crosses, or it breaks into beads.
  return 1./(sqrt(area*area+soft*soft)+fwidth(area)*1.1);
}
float blob(vec2 p, vec2 c, vec2 s){ vec2 d=(p-c)/s; return exp(-dot(d,d)); }

void main(){
  float aspect = u_res.x/u_res.y;
  vec2 uv = vec2(v_uv.x, v_uv.y*u_screen.x+u_screen.y);
  vec2 v = (uv-.5)*vec2(aspect,1.)*2.;        // screen-anchored, for the lamps
  vec2 m = (u_ptr-.5)*vec2(aspect,1.)*2.;
  vec2 d = v-m;
  float near = exp(-dot(d,d)*1.6);
  float narrow = 1.-smoothstep(.55,1.35,aspect);
  vec2 p = v*(1.+narrow*.85) + u_ptrv*near*1.6;   // the pointer drags the water; a tall screen sees more of it
  p.y -= u_scroll*.55;                        // the page moves through the field
  p.y += (v_uv.x-.5)*u_vel*.22;               // fast scrolling shears it

  float t = u_time;
  vec3 boneC = vec3(.95,.935,.90);
  vec3 steel = vec3(.55,.535,.505);

  // Pull the water out along one diagonal and its caustics become ribbons.
  mat2 R = mat2(.906,-.423,.423,.906);
  vec2 r = R*p;
  vec3 c1 = caustic(r*vec2(.62,2.35), t, 1.20, .15);
  vec3 c2 = caustic(r*vec2(.34,1.25)+vec2(4.7,9.1), t*.6, 1.10, .22);
  // Colour only at the folds. Everywhere else this is plain warm light on carbon.
  c1 = mix(vec3(dot(c1,vec3(.333))), c1, smoothstep(1.2,3.4,max(c1.r,max(c1.g,c1.b)))*.72);
  c1.b *= .94;
  c2 = vec3(dot(c2,vec3(.333)));
  // Subtract the unfocused level, so light that was moved away leaves real darkness behind.
  c1 = pow(max(c1-.62,0.)*.44, vec3(1.45));
  c2 = pow(max(c2-.58,0.)*.36, vec3(1.25));

  float s1 = sin(t*.07), s2 = cos(t*.053);
  float A = blob(v, vec2( aspect*.50+s1*.20, .34+s2*.18), vec2(1.05,.70));  // upper right
  float B = blob(v, vec2(-aspect*.74+s2*.16,-.36), vec2(.90,.80));          // left, low
  float C = blob(v, vec2( aspect*.10+s2*.34,-1.02), vec2(1.40,.46));        // floor
  float D = blob(v, vec2( aspect*(.18+.62*sin(t*.031+u_mood*5.)), .10+s1*.7), vec2(.46,.30)); // the signal lamp

  vec3 col = vec3(0.);
  col += boneC*A*(c1*.78+c2*.26);
  col += steel*B*(c1*.80+c2*.42);
  col += steel*C*(c1*.52+c2*.46);
  col += u_sig*D*(c1*1.05+c2*.40)*.85;
  col += boneC*near*c1*.34;
  col *= mix(.06,1.,u_ambient);

  // Filmic shoulder: folds can run hot without clipping, and the floor stays near black.
  col = col*(1.+col*.30)/(1.+col*.95);
  // Past the opening screen the light sits behind reading text, so it gets a ceiling.
  float cap = mix(1.25,.30,max(smoothstep(.25,.95,u_scroll),narrow));
  float lum = max(col.r,max(col.g,col.b));
  col *= cap*(1.-exp(-lum/cap))/max(lum,1e-4);
  col += vec3(.0196,.0196,.0235);           // carbon, #050506
  col += (hash(gl_FragCoord.xy)-.5)/255.;
  o = vec4(col,1.);
}`;

/** Light plus the drafting grid. The grid lives in the scene so the glass and the wake can bend it. */
export const SCENE_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_view; uniform vec4 u_grid; uniform float u_cols, u_lines;
// The light is worked out on a coarser grid. A cubic fit between its points keeps the folds smooth.
vec3 smoothly(vec2 uv){
  vec2 size = vec2(textureSize(u_tex,0)), p = uv*size-.5, f = fract(p); p -= f;
  vec2 f2 = f*f, f3 = f2*f;
  vec2 a = (1.-3.*f+3.*f2-f3)/6., b = (4.-6.*f2+3.*f3)/6., c = (1.+3.*f+3.*f2-3.*f3)/6., d = f3/6.;
  vec2 g0 = a+b, g1 = c+d, h0 = (p-.5+b/g0)/size, h1 = (p+1.5+d/g1)/size;
  return (textureLod(u_tex,h0,0.).rgb*g0.x+textureLod(u_tex,vec2(h1.x,h0.y),0.).rgb*g1.x)*g0.y
       + (textureLod(u_tex,vec2(h0.x,h1.y),0.).rgb*g0.x+textureLod(u_tex,h1,0.).rgb*g1.x)*g1.y;
}
void main(){
  vec3 c = smoothly(v_uv);
  vec2 px = vec2(v_uv.x, 1.-v_uv.y)*u_view;
  // u_grid: left edge, column width, row height, page scroll.
  vec2 cell = vec2((px.x-u_grid.x)/u_grid.y, (px.y+u_grid.w)/u_grid.z);
  vec2 near = round(cell);
  vec2 d = abs(cell-near)*u_grid.yz;
  float inside = step(-.02,cell.x)*step(cell.x,u_cols+.02);
  vec2 line = 1.-smoothstep(vec2(.35),vec2(.95),d);
  c += .045*max(line.x*inside, line.y)*u_lines;
  float node = inside*step(mod(near.x,3.),.5);
  float cross = max(line.x*step(d.y,6.5), line.y*step(d.x,6.5))*node;
  c += .34*cross*u_lines;
  o = vec4(c,1.);
}`;

export const WARP_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform sampler2D u_wake; uniform vec2 u_px; uniform float u_disp, u_spec;
void main(){
  vec4 w = texture(u_wake, v_uv);
  float zx = texture(u_wake,v_uv+vec2(u_px.x,0.)).z-texture(u_wake,v_uv-vec2(u_px.x,0.)).z;
  float zy = texture(u_wake,v_uv+vec2(0.,u_px.y)).z-texture(u_wake,v_uv-vec2(0.,u_px.y)).z;
  vec2 bend = w.xy*.125 + vec2(zx,zy)*.34;
  bend *= .055/max(length(bend),.055);                      // however hard it is thrown, type stays type
  float split = .10+u_disp*.34;                             // moving glass is still glass: it splits colour
  vec3 c = vec3(texture(u_tex,v_uv-bend*(1.-split)).r, texture(u_tex,v_uv-bend).g, texture(u_tex,v_uv-bend*(1.+split)).b);
  float glint = max(dot(vec2(zx,zy),normalize(vec2(-.62,.78))),0.);
  c += vec3(.95,.935,.90)*pow(min(glint*14.,1.),2.)*.16*u_spec;
  o = vec4(c,1.);
}`;

export const BLIT_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform float u_seed; uniform float u_grain;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c = textureLod(u_tex, v_uv, 0.).rgb;
  c += (hash(gl_FragCoord.xy+u_seed)-.5)*u_grain;   // breaks up banding in the dark gradients
  o = vec4(c,1.);
}`;

/** Adds the loose light to the scene, with a shoulder so that a crowd of points never clips. */
export const GATHER_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o; uniform sampler2D u_tex;
void main(){ vec3 c = texture(u_tex, v_uv).rgb; o = vec4(1.-exp(-c*1.35),0.); }`;

export const TYPE_VS = `#version 300 es
in vec2 a_pos; out vec2 v_uv;
uniform vec4 u_rect; uniform vec2 u_view; uniform float u_skew, u_stretch;
void main(){
  v_uv = a_pos*.5+.5;
  vec2 px = u_rect.xy + v_uv*u_rect.zw;
  px.x += (v_uv.y-.5)*u_skew;
  px.y += (v_uv.y-.5)*u_rect.w*u_stretch;
  vec2 ndc = px/u_view*2.-1.;
  gl_Position = vec4(ndc.x,-ndc.y,0.,1.);
}`;

export const TYPE_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform sampler2D u_field; uniform vec2 u_canvas;
uniform float u_alpha, u_reveal, u_lit; uniform vec3 u_tone;
void main(){
  // Curtain, for words that do not come apart: a hard edge falls through while it slides into place.
  vec2 uv = v_uv; uv.y -= (1.-u_reveal)*.34;
  if(uv.y<0. || v_uv.y>u_reveal*1.02) discard;
  float a = texture(u_tex, uv).a*u_alpha;
  vec3 light = textureLod(u_field, gl_FragCoord.xy/u_canvas, 2.).rgb;
  vec3 col = u_tone*mix(1.,.90,u_lit) + light*u_lit*.55;
  o = vec4(col*a, a);
}`;

/** Wires and packets: straight segments with a hard core and a short glow, drawn into the scene. */
export const BEAM_VS = `#version 300 es
in vec2 a_pos; in vec4 a_seg; in vec4 a_look;
out vec2 v_p; flat out vec4 v_look; flat out float v_len;
uniform vec2 u_view;
void main(){
  vec2 d = a_seg.zw-a_seg.xy;
  float len = max(length(d),.001);
  vec2 along = d/len, side = vec2(-along.y,along.x);
  float pad = a_look.x*.5 + (a_look.w>.5 ? 13. : 1.5);
  vec2 q = vec2(mix(-pad,len+pad,a_pos.x*.5+.5), a_pos.y*pad);
  vec2 ndc = (a_seg.xy+along*q.x+side*q.y)/u_view*2.-1.;
  v_p = q; v_look = a_look; v_len = len;
  gl_Position = vec4(ndc.x,-ndc.y,0.,1.);
}`;

export const BEAM_FS = `#version 300 es
precision highp float;
in vec2 v_p; flat in vec4 v_look; flat in float v_len; out vec4 o;
uniform vec3 u_sig;
void main(){
  float t = clamp(v_p.x/v_len,0.,1.);
  vec2 d = vec2(max(max(-v_p.x,v_p.x-v_len),0.), abs(v_p.y));
  float core = (1.-smoothstep(v_look.x*.5-.4,v_look.x*.5+.6,d.y))*(1.-smoothstep(0.,1.,d.x));
  float tail = v_look.w>.5 ? t*t : 1.;
  float glow = v_look.w>.5 ? exp(-dot(d,d)/42.)*.42*smoothstep(.35,1.,t) : 0.;
  vec3 tone = v_look.z<0. ? vec3(.62,.63,.65) : mix(vec3(.95,.94,.90),u_sig,v_look.z);
  float a = v_look.y*(core*tail+glow);
  o = vec4(tone*a, a*.7);
}`;

export const GLASS_VS = `#version 300 es
in vec2 a_pos; out vec2 v_local; out vec2 v_px;
uniform vec2 u_center, u_half, u_view, u_tilt; uniform float u_pad;
const float P = 1100.;
void main(){
  // Same transform the DOM card uses: perspective(1100px) rotateX() rotateY().
  vec2 l = a_pos*(u_half+u_pad);
  float cy=cos(u_tilt.y), sy=sin(u_tilt.y), cx=cos(u_tilt.x), sx=sin(u_tilt.x);
  vec3 q = vec3(l.x*cy, l.y, -l.x*sy);
  q = vec3(q.x, q.y*cx-q.z*sx, q.y*sx+q.z*cx);
  float w = 1.-q.z/P;
  vec2 px = u_center+q.xy/w;
  vec2 ndc = px/u_view*2.-1.;
  v_local = l; v_px = px;
  gl_Position = vec4(ndc.x*w,-ndc.y*w,0.,w);
}`;

/** Box with any corner cut at 45°. u_cut is top left, top right, bottom right, bottom left. */
const SHAPE = `
uniform vec4 u_cut;
float cutAt(vec2 p){ return p.y<0. ? (p.x<0.?u_cut.x:u_cut.y) : (p.x<0.?u_cut.w:u_cut.z); }
float sd(vec2 p, vec2 b){
  vec2 q = abs(p)-b; float c = cutAt(p), d = max(q.x,q.y);
  return c>0. ? max(d,(q.x+q.y+c)*.70710678) : d;
}
// Direction of the facet this point belongs to. Facets are flat, so they meet in hard mitred lines.
vec2 outward(vec2 p, vec2 b){
  vec2 q = abs(p)-b, s = vec2(p.x<0.?-1.:1., p.y<0.?-1.:1.);
  float c = cutAt(p);
  if(c>0. && (q.x+q.y+c)*.70710678>max(q.x,q.y)) return s*.70710678;
  return q.x>q.y ? vec2(s.x,0.) : vec2(0.,s.y);
}`;

/** Drawn into the scene, so a slab's shadow is itself bent by any glass in front of it. */
export const CAST_FS = `#version 300 es
precision highp float;
in vec2 v_local; out vec4 o;
uniform vec2 u_half; uniform float u_height, u_ior, u_frost, u_alpha;
${SHAPE}
void main(){
  vec2 away = normalize(vec2(.62,.78));              // straight away from the key light
  vec2 q = v_local - away*u_height;
  float blur = u_height*1.25;
  float d = sd(q, u_half);
  float shadow = 1.-smoothstep(-blur*.75, blur, d);
  shadow *= shadow*(3.-2.*shadow);
  // Glass is clear in the middle. The dark part of its shadow is the rim, where light was turned away.
  shadow *= mix(1., .34, smoothstep(-blur*.2, blur*1.15, -d));

  // A convex edge gathers the light it takes from the shadow, and lays it down on the far side.
  float power = clamp((u_ior-1.)/.52,0.,2.2);
  float clear = mix(1., .30, clamp(u_frost/22.,0.,1.));
  float facing = pow(max(dot(outward(q,u_half),away),0.),1.6);
  float w = 6.;
  float line = exp(-pow((d+w*1.6)/w,2.));
  float glow = exp(-pow((d+w*2.2)/(w*3.6),2.));
  vec3 light = vec3(.95,.935,.90)*(line*.17+glow*.05)*facing*power*clear;
  o = vec4(light*u_alpha, shadow*.86*u_alpha);
}`;

export const GLASS_FS = `#version 300 es
precision highp float;
in vec2 v_local; in vec2 v_px; out vec4 o;
uniform sampler2D u_scene;
uniform vec2 u_half, u_view, u_ptr, u_tilt; uniform vec3 u_sig;
uniform float u_bevel, u_thick, u_ior, u_disp, u_frost, u_spec, u_body, u_alpha, u_debug, u_scale, u_taps, u_drop;
${SHAPE}

// Snell's law at both faces. Ends at the lateral shift, in px, where the ray meets the scene.
vec2 trace(vec3 n, float ior, float h){
  vec3 r = refract(vec3(0.,0.,-1.), n, 1./ior);
  vec2 shift = r.xy/-r.z*(h+u_thick*.42);            // across the slab
  float s = length(r.xy);
  if(s>1e-4){
    float out_s = min(s*ior,.965);                   // past the critical angle light skims the back
    shift += r.xy/s*out_s/sqrt(1.-out_s*out_s)*u_thick*.40;
  }
  return shift;
}
vec3 fetch(vec2 px, float lod){
  vec2 uv = px/u_view; uv.y = 1.-uv.y;
  uv = 1.-abs(1.-mod(uv+2.,2.));                     // mirror at the screen edge
  return textureLod(u_scene, uv, lod).rgb;
}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }

// Thin film on the ground faces: the colour depends on how far light travels through the coating.
vec3 film(float path){ return .5+.5*cos(6.28318*(path*vec3(1.,1.16,1.34)+vec3(.02,.34,.66))); }

void main(){
  float dist = sd(v_local, u_half);
  float edge = clamp(.5-dist*u_scale,0.,1.);
  if(edge<=0.) discard;
  vec2 g = outward(v_local, u_half);

  // x runs from 0 on the flat table to 1 at the outer edge.
  float x = clamp(1.-(-dist)/u_bevel,0.,1.);
  float on = smoothstep(0.,.02,x);
  vec2 lean; float height;
  // A machined slab: one hard 45° facet, with a thinner steep one ground along its rim.
  float girdle = step(.84,x);
  lean = g*mix(.95,2.1,girdle)*on;
  height = u_bevel*(1.-x)*.95;
  vec3 n = normalize(vec3(lean,1.));

  // Nine wavelengths, not three channels. Colour appears only where the path is bent.
  float bent = smoothstep(.0,.05,length(lean));
  float spread = u_disp*.165;
  float frost = u_frost*mix(1.,.04,on);                 // smoke in the body, optical polish on the facets
  float lod = frost<.6 ? 0. : log2(max(frost*u_scale*.55,1.));
  float j = ign(gl_FragCoord.xy);
  vec3 col = vec3(0.), sum = vec3(0.);
  for(int i=0;i<9;i++){
    if(float(i)>=u_taps) break;
    float s = (float(i)+j)/u_taps;                 // 0 is red, 1 is violet
    vec2 shift = bent>0. ? trace(n, max(u_ior+spread*(s-.42)*2.,1.0005), height) : vec2(0.);
    float rr = sqrt((float(i)+.4)/u_taps)*frost, th = j*6.2832+float(i)*2.39996;
    vec3 w = vec3(smoothstep(.66,.12,s), max(0.,1.-abs(s-.46)*2.9), smoothstep(.40,.90,s));
    w = mix(vec3(1.),w+.004,bent);
    col += fetch(v_px+shift+vec2(cos(th),sin(th))*rr, lod)*w;
    sum += w;
  }
  col /= sum;

  // Smoked quartz. Beer-Lambert absorption, a touch warm, so the slab is dense but never milky.
  float path = (height+u_thick)/(u_bevel*.95+u_thick)/max(n.z,.45);
  col *= pow(vec3(max(u_body,.02)), vec3(1.,1.03,1.08)*path);

  // Fresnel, from the index itself: 4% face on for window glass, 17% for diamond.
  float f0 = pow((u_ior-1.)/(u_ior+1.),2.);
  float F = f0+(1.-f0)*pow(1.-n.z,5.);

  // Facets turn with the slab, so each one flares and dies as a whole.
  float cy=cos(u_tilt.y), sy=sin(u_tilt.y), cx=cos(u_tilt.x), sx=sin(u_tilt.x);
  vec3 N = vec3(n.x*cy+n.z*sy, n.y, -n.x*sy+n.z*cy);
  N = vec3(N.x, N.y*cx-N.z*sx, N.y*sx+N.z*cx);
  float run = dot(v_px-vec2(0.,u_drop), vec2(.0061,.0043));     // by its place on the screen
  float streak = .30+.70*pow(.5+.5*sin(run*3.1+N.x*4.),3.);        // the key light is a long tube, not a point
  float key = pow(max(dot(N,normalize(vec3(-.42,-.58,.70))),0.),7.)*streak;
  float back = pow(max(dot(N,normalize(vec3(.60,.62,.50))),0.),12.)*.55;
  vec2 to = u_ptr-v_px;
  float lamp = pow(max(dot(N,normalize(vec3(to,150.))),0.),22.)*exp(-dot(to,to)/(2.*240.*240.));
  vec3 boneC = vec3(.95,.935,.90);
  vec3 coat = film(.55+N.x*.62-N.y*.48+run*.10)*vec3(1.,.96,.80);   // held off blue and violet
  vec3 room = boneC*(key*.95+lamp*1.25+.035) + mix(coat,boneC,.25)*back*1.5;
  float face = on;
  col = col*(1.-F) + room*face*u_spec*.80;
  // Dichroic: what the coating reflects is taken out of what it lets through.
  col *= mix(vec3(1.), 1.10-coat*.42, face*.55);
  col += coat*face*(.018+F*.10)*u_spec;

  // The arris, one bright pixel where facet meets table, and one at the outer edge.
  float arris = 1.-smoothstep(.0,1.15,abs(-dist-u_bevel));
  float rim = 1.-smoothstep(.0,1.25,abs(-dist-.5));
  float lit = .30+.70*max(dot(g,normalize(vec2(-.62,-.78))),0.);
  col += boneC*(arris*.30+rim*.55)*lit*u_spec;

  if(u_debug>.5){
    float iso = smoothstep(.75,1.,abs(fract(dist/8.)-.5)*2.);
    vec3 nm = n*.5+.5;
    col = mix(col*.35, nm*.62, .22+.78*on) + iso*.07;
  }
  float a = edge*u_alpha;
  o = vec4(col*a,a);
}`;
