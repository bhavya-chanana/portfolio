/* GLSL for the carved stone. */
(function (K) {
K.FULL_VS = `#version 300 es
layout(location=0) in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

const SUNP = `
uniform vec4 uShade;
float sunPatch(vec2 p, vec3 sun){
  vec2 dir = normalize(vec2(.58, 1.));
  float u = dot(p, dir) + sun.x * 90. + sun.y * 60.;
  float v = dot(p, vec2(-dir.y, dir.x));
  u += 10. * sin(v / 240.);
  float a = smoothstep(uShade.x - 40., uShade.x + 40., u) * (1. - smoothstep(uShade.y - 60., uShade.y + 60., u));
  float b = smoothstep(uShade.z - 50., uShade.z + 50., u) * (1. - smoothstep(uShade.w - 60., uShade.w + 60., u));
  return 1. - max(a, b);
}
`;
const HASH = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
`;

// Tileable stone noise: R big chipped scallops, G small pits, B fbm, A crystal grain.
K.BAKE_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform float uSize;
${HASH}
float vnoise(vec2 p, float per){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  float a = hash12(mod(i, per)), b = hash12(mod(i + vec2(1,0), per)), c = hash12(mod(i + vec2(0,1), per)), d = hash12(mod(i + vec2(1,1), per));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
float fbm(vec2 p, float per){ float s = 0., a = .5; for (int i = 0; i < 6; i++){ s += a * vnoise(p, per); p *= 2.; per *= 2.; a *= .5; } return s; }
float scallop(vec2 p, float per){ vec2 i = floor(p), f = fract(p); float m = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y); vec2 c = mod(i + g, per); vec2 r = hash22(c);
    vec2 d = g + r - f;
    // flakes of different sizes, tilted, some nearly flat
    vec2 tilt = (hash22(c + 5.7) - .5) * 1.4;
    float k = .25 + 1.4 * pow(hash12(c + 7.1), 2.);
    float h = dot(d, d) * k + dot(d, tilt) * .35 + .3 * hash12(c + 3.3);
    m = min(m, h); }
  return m; }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 w = vec2(fbm(uv * 8. + 3.1, 8.), fbm(uv * 8. + 9.7, 8.)) - .5;
  float big = min(scallop(uv * 7. + w * 1.4, 7.) * 1.1, scallop(uv * 19. + w * 2.6, 19.) * .9 + .12);
  float pock = scallop(uv * 48. + w * 3., 48.);
  float fine = fbm(uv * 12., 12.);
  float crystal = hash12(mod(floor(uv * 640.), 640.));
  o = vec4(clamp(big * 1.25, 0., 1.), clamp(pock * 1.4, 0., 1.), fine, crystal);
}`;

// A chisel bite, stamped into the carve map. A = depth removed (added), RGB = direction (cos2t, sin2t) and finish (blended over).
K.STAMP_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aA; // x, y, angle, length
layout(location=2) in vec4 aB; // width, strength, finish, seed
uniform vec2 uCarveSize; uniform float uCarveK;
out vec2 vQ; out vec4 vB; out float vAng;
void main(){
  float c = cos(aA.z), s = sin(aA.z);
  vec2 local = aCorner * vec2(aA.w, aB.x) * .5 * 1.25;
  vec2 world = aA.xy + vec2(c * local.x - s * local.y, s * local.x + c * local.y);
  vec2 uv = world * uCarveK / uCarveSize;
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
  vQ = aCorner * 1.25; vB = aB; vAng = aA.z;
}`;
K.STAMP_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec4 vB; in float vAng;
out vec4 o;
${HASH}
void main(){
  vec2 q = vQ;
  float an = atan(q.y, q.x);
  float edge = .86 + .1 * sin(an * 3. + vB.w * 40.) + .05 * sin(an * 7. + vB.w * 90.);
  float d = length(q) / edge;
  // the bite is deeper at its head (the end the chisel stops at)
  float head = .75 + .25 * smoothstep(-1., 1., q.x);
  float a = vB.y * (1. - smoothstep(.25, 1., d)) * head;
  if (a <= .002) discard;
  o = vec4(cos(2. * vAng) * .5 + .5, sin(2. * vAng) * .5 + .5, vB.z, a);
}`;

// Copies an old carve map into a resized one.
K.COPY_FS = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uDst;
out vec4 o;
void main(){ o = texture(uSrc, gl_FragCoord.xy / uDst); }`;

K.STONE_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
out vec4 o;
uniform vec2 uRes, uView, uPage;
uniform float uScroll, uTime, uNight, uFlameOn, uDust;
uniform sampler2D uNoise, uCarve;
uniform vec2 uCarveSize; uniform float uCarveK;
uniform sampler2DArray uTiles; uniform float uTileH; uniform ivec4 uSlot[16];
uniform vec3 uSun, uFlame;
uniform vec4 uDamage, uPatch;
uniform float uEdgeTop, uGround;
uniform int uSteps;
uniform vec4 uReg[8]; uniform vec4 uRegP[8]; uniform int uRegN;
${HASH}
${SUNP}

const mat2 ROT = mat2(.8, -.6, .6, .8);
float patchK(vec2 p){
  if (uPatch.z <= 0. || p.x < uPatch.x || p.y < uPatch.y || p.x > uPatch.x + uPatch.z || p.y > uPatch.y + uPatch.w) return 0.;
  vec2 l = (p - uPatch.xy) / uPatch.zw;
  float d = length((l - .5) * 2.) + (texture(uNoise, p / 260.).b - .5) * .25;
  return 1. - smoothstep(.62, .92, d);
}
vec4 carveAt(vec2 p){
  vec4 cv = texture(uCarve, p * uCarveK / uCarveSize);
  float k = patchK(p);
  return k > 0. ? mix(cv, vec4(cos(1.8) * .5 + .5, sin(1.8) * .5 + .5, .4, .26), k) : cv;
}
vec4 tileAt(vec2 p){
  float fi = floor(p.y / uTileH); int ti = int(fi);
  if (ti < 0 || ti > 63) return vec4(0., .5, 0., 1.);
  int s = uSlot[ti >> 2][ti & 3];
  if (s < 0) return vec4(0., .5, 0., 1.);
  return texture(uTiles, vec3(p.x / uPage.x, (p.y - fi * uTileH) / uTileH, float(s)));
}
float skin(vec2 p){
  vec4 a = texture(uNoise, p / 1400.); vec4 b = texture(uNoise, ROT * p / 3300. + .31);
  return a.r * .55 + b.r * .3 + (a.b - .5) * .7 + (b.b - .5) * .5 + a.g * .05;
}
float damage(vec2 p){
  if (uDamage.z <= 0.) return 0.;
  vec2 c = uDamage.xy + uDamage.zw * .5; vec2 q = p - c;
  float a = -.42; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  vec4 n = texture(uNoise, p / 300.);
  vec2 e = q / (uDamage.zw * vec2(.5, .2));
  float d = length(e) + (n.b - .5) * .55 + (n.r - .4) * .25;
  float gouge = -(1. - smoothstep(.62, 1., d)) * (16. + n.g * 6.);
  // a row of drill holes left by the earlier hand
  float holes = 0.;
  for (int i = 0; i < 2; i++){
    vec2 hc = c + (i == 0 ? vec2(-uDamage.z * .3, uDamage.w * .42) : vec2(uDamage.z * .05, uDamage.w * .5));
    float r = length(p - hc) + (n.r - .5) * 3.;
    holes = min(holes, -(1. - smoothstep(4., 9., r)) * 7.);
  }
  return min(gouge, holes);
}
// regions of the face: charcoal drawn on the rough stone shows before any cut
float regionMod(vec2 p, float g, out float inkMul){
  inkMul = 1.;
  for (int i = 0; i < 8; i++){
    if (i >= uRegN) break;
    vec4 r = uReg[i]; vec4 q = uRegP[i];
    if (p.x < r.x || p.y < r.y || p.x > r.x + r.z || p.y > r.y + r.w) continue;
    if (int(q.x + .5) == 5) inkMul = 1000.;
  }
  return g;
}
float contentH(vec2 p, vec4 t, float rev, out float inkMul){
  float g = (t.g - .5) * 40. * (1. - patchK(p));
  g = regionMod(p, g, inkMul);
  return g * rev;
}
float footEdge(vec2 p){ float t = smoothstep(uGround - 14., uGround, p.y); return -t * t * 12.; }
float coarseH(vec2 p){
  vec4 cv = carveAt(p); vec4 t = tileAt(p);
  float c = cv.a; float rem = 1. - smoothstep(0., .6, c);
  float rev = smoothstep(.2, .55, c);
  float im;
  return 6.5 * rem * (.3 + .7 * skin(p)) + contentH(p, t, rev, im) + damage(p) + footEdge(p);
}
float grooves(vec2 p, float ang, float sp){
  vec2 d = vec2(cos(ang), sin(ang)); float u = dot(p, vec2(-d.y, d.x)); float v = dot(p, d);
  // short strokes: each run of grooves starts and stops, offset from its neighbours
  float lane = floor(u / (sp * 5.));
  float seg = v / (sp * 9.) + hash12(vec2(lane, floor(ang * 7.))) * 7.;
  float cell = floor(seg);
  float along = fract(seg);
  float run = smoothstep(0., .18, along) * (1. - smoothstep(.75, 1., along));
  float w = (u + hash12(vec2(lane, cell)) * sp) / sp + (texture(uNoise, vec2(v * .0011, u * .0004)).b - .5) * .35;
  float s = abs(fract(w) - .5) * 2.;
  return mix(.5, smoothstep(.0, 1., s), run);
}
float tool(vec2 p, vec4 cv){
  float c = cv.a; if (c < .02) return 0.;
  vec2 de = cv.rg * 2. - 1.; float mag = clamp(length(de) * 1.4, 0., 1.);
  float th = atan(de.y, de.x) * .5;
  float bins = 10.; float tq = th / 3.14159 * bins; float t0 = floor(tq); float fr = tq - t0;
  float a0 = t0 / bins * 3.14159, a1 = (t0 + 1.) / bins * 3.14159;
  float f = cv.b;
  float claw = smoothstep(.12, .26, f) * (1. - smoothstep(.42, .56, f));
  float flt = smoothstep(.42, .56, f) * (1. - smoothstep(.72, .84, f));
  float rasp = smoothstep(.7, .8, f) * (1. - smoothstep(.9, .99, f));
  float g0 = claw * grooves(p, a0, 7.5) * 1.6 + flt * grooves(p, a0, 19.) * .7 + rasp * grooves(p, a0, 3.) * .18;
  float g1 = claw * grooves(p, a1, 7.5) * 1.6 + flt * grooves(p, a1, 19.) * .7 + rasp * grooves(p, a1, 3.) * .18;
  float pock = (1. - smoothstep(.1, .24, f)) * ((1. - texture(uNoise, p / 1100.).g) * 3.4 + (1. - texture(uNoise, p / 530.).g) * 1.3);
  return ((g0 * (1. - fr) + g1 * fr) * mag + pock) * smoothstep(.05, .35, c);
}
float fullH(vec2 p, out vec4 cvO, out vec4 tO, out float inkMul, out float figIn){
  vec4 cv = carveAt(p); vec4 t = tileAt(p);
  float c = cv.a; float rem = 1. - smoothstep(0., .6, c);
  float rev = smoothstep(.2, .55, c);
  float sk = skin(p);
  float pits = texture(uNoise, p / 700. + .5).g;
  figIn = 0.;
  float h = 6.5 * rem * (.3 + .7 * sk) + pits * 1.2 * rem * rem
          + contentH(p, t, rev, inkMul) + damage(p) + tool(p, cv) + footEdge(p);
  cvO = cv; tO = t;
  return h;
}
float shadowDir(vec2 p, float h0, vec3 L){
  vec2 d = normalize(L.xy); float slope = L.z / max(length(L.xy), .05);
  float res = 1., t = 1.6;
  for (int i = 0; i < 16; i++){
    if (i >= uSteps) break;
    float dh = coarseH(p + d * t) - (h0 + t * slope);
    res = min(res, 1. - clamp(dh / (.16 * t + .5), 0., 1.));
    t += i < 9 ? 2.4 : t * .45;
  }
  return res;
}
float shadowPoint(vec2 p, float h0, vec3 F){
  vec2 dv = F.xy - p; float dist = length(dv); vec2 d = dv / max(dist, 1.);
  float slope = (F.z - h0) / max(dist, 1.);
  float res = 1., t = 1.6;
  for (int i = 0; i < 16; i++){
    if (i >= uSteps || t > dist) break;
    float dh = coarseH(p + d * t) - (h0 + t * slope);
    res = min(res, 1. - clamp(dh / (.16 * t + .5), 0., 1.));
    t += i < 9 ? 2.4 : t * .45;
  }
  return res;
}
vec3 marble(vec2 p){
  vec2 q = p / 1100.;
  float w = texture(uNoise, q * .61).b * 2.2 + texture(uNoise, q * 1.7 + .3).b * .9 + texture(uNoise, p / 380.).b * .35;
  float v = abs(sin((q.x * 1.0 + q.y * 2.4 + w * 1.7) * 3.6));
  float vein = 1. - smoothstep(0., .09, v);
  float v2 = abs(sin((-q.x * 1.8 + q.y * .7 + w * 2.6) * 6.3));
  float vein2 = (1. - smoothstep(0., .12, v2)) * .6;
  float cloud = texture(uNoise, p / 1900. + .2).b;
  float vein3 = 1. - smoothstep(0., .22, v);
  vec3 c = vec3(.93, .915, .89) * (.95 + cloud * .1);
  c = mix(c, vec3(.52, .54, .58), clamp(vein * .6 + vein2 * .32 + vein3 * .12 + (cloud - .5) * .1, 0., 1.));
  return c;
}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }

void main(){
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uView;
  vec2 p = sp + vec2(0., uScroll);
  vec3 col;
  // above the block: the yard by morning, the workshop by night
  float edge = uEdgeTop + (texture(uNoise, vec2(p.x / 1300., .37)).b - .5) * 34. + (texture(uNoise, vec2(p.x / 210., .71)).r - .4) * 10.;
  if (p.y < edge){
    float y = clamp(p.y / max(edge, 1.), 0., 1.);
    vec3 day = mix(vec3(.93, .89, .80), vec3(.99, .95, .86), y) + (texture(uNoise, p / 900.).b - .5) * .03;
    vec3 night = mix(vec3(.035, .03, .035), vec3(.07, .055, .05), y);
    col = mix(day, night, uNight);
    o = vec4(col, 1.); return;
  }
  // a little marble dust lying at the foot of the stone
  if (uDust > .001){
    float cx = uPage.x * .5;
    float pw = 30. + 70. * uDust;
    float dx = (p.x - cx) / pw;
    float prof = exp(-dx * dx);
    float ph = prof * (6. + 22. * uDust) * (.85 + .3 * texture(uNoise, vec2(p.x / 40., .3)).b);
    float up = uGround - p.y;
    if (up < ph){
      float grain = texture(uNoise, p / 9.).a;
      vec3 dust = vec3(.95, .94, .91) * (.84 + .16 * smoothstep(-1., 1., -dx)) * (.92 + .1 * grain);
      float crest = smoothstep(0., 6., ph - up);
      vec3 dayD = dust * (vec3(1., .88, .72) * 1.3 * sunPatch(p, uSun) * (.6 + .4 * crest) + vec3(.82, .8, .78) * (.55 + .2 * crest));
      float fd = length(vec2(p.x - uFlame.x, (p.y - uFlame.y) * 1.4));
      vec3 nightD = dust * (vec3(1., .55, .22) * 2.6 * uFlameOn / (1. + fd * fd / 90000.) * (.6 + .4 * crest) + vec3(.25, .3, .45) * .14);
      col = aces(mix(dayD, nightD, uNight));
      o = vec4(pow(col, vec3(1. / 2.2)), 1.); return;
    }
  }

  float e = .8;
  vec4 cv, tl, cvx, tlx, cvy, tly; float im, imx, imy, fin, finx, finy;
  float h0 = fullH(p, cv, tl, im, fin);
  float hx = fullH(p + vec2(e, 0.), cvx, tlx, imx, finx);
  float hy = fullH(p + vec2(0., e), cvy, tly, imy, finy);
  vec3 n = normalize(vec3(-(hx - h0) / e, -(hy - h0) / e, 1.));

  float c = cv.a, f = cv.b;
  float rev = smoothstep(.2, .55, c);
  float dmg = damage(p);
  float fresh = smoothstep(.03, .3, c) * (1. - smoothstep(-2., -7., dmg)) * mix(1., .12, patchK(p));
  vec3 alb = marble(p);
  float sk = skin(p);
  vec3 weath = mix(alb, vec3(.9, .88, .85), .8) * vec3(.70, .655, .57);
  float cav = clamp((.55 - sk) * 1.5, 0., 1.);
  weath *= 1. - cav * .3;
  float grime = texture(uNoise, p / 2300. + .4).b;
  weath *= .94 + .08 * smoothstep(.3, .7, grime);
  float stain = smoothstep(.55, .78, texture(uNoise, p / 1500. + .7).b);
  weath = mix(weath, weath * vec3(1.02, .86, .7), stain * .45);
  float grey = smoothstep(.5, .75, texture(uNoise, ROT * p / 900. + .2).b);
  
  weath = mix(weath, weath * .62, (1. - smoothstep(-3., -12., -dmg)) * 0.);
  if (dmg < -1.) weath *= mix(1., .7, smoothstep(-1., -14., dmg));
  vec3 base = mix(weath, alb, fresh);
  float chalk = im > 100. ? 1. : 0.;
  if (chalk > .5) im = 1.;
  float ink = smoothstep(.04, .55, tl.r) * (chalk > .5 ? 0. : rev) * im;
  float coal = chalk * smoothstep(.1, .5, tl.r) * (1. - rev) * smoothstep(.15, .45, sk + (texture(uNoise, p / 9.).b - .5) * .4);
  float gild = clamp(tl.b * rev * im, 0., 1.);
  // hovering a gilded thing brightens it
  float hov = 0.;
  vec3 inkC = mix(vec3(.05, .045, .04), vec3(.035, .03, .028), uNight);
  base = mix(base, inkC, ink * .93);
  base = mix(base, vec3(.08, .075, .075), coal * .92);
  vec3 gold = vec3(.98, .72, .30);
  base = mix(base, vec3(.15, .102, .036) * (1. + .6 * hov), gild);
  // depth occlusion in cuts and pits
  float depth = -min((tl.g - .5) * 40. * rev, 0.);
  float ao = clamp(1. - depth * .07, .32, 1.) * (1. - cav * .25 * (1. - fresh));
  if (dmg < -1.) ao *= mix(1., .55, smoothstep(-2., -16., dmg));

  float polish = smoothstep(.82, 1., f) * fresh;
  vec3 V = vec3(0., 0., 1.);
  float wrap = .32;
  // crystal sparkle in fresh-cut marble
  float crystal = texture(uNoise, p / 512.).a;
  float spark = smoothstep(.965, 1., crystal) * fresh * (1. - ink);

  vec3 dayC = vec3(0.), nightC = vec3(0.);
  if (uNight < .999){
    vec3 L = uSun;
    float ndl = dot(n, L);
    float diff = clamp((ndl + wrap) / (1. + wrap), 0., 1.);
    float sh = shadowDir(p, h0 + 1.1, L);
      vec3 H = normalize(L + V);
    float nh = max(dot(n, H), 0.);
    float spec = pow(nh, mix(10., 64., polish)) * mix(.035, .28, polish) * (1. - ink);
    spec += gild * (pow(nh, 18.) * .22 + pow(nh, 40.) * 1.2) * (1. + hov);
    spec += spark * pow(nh, 6.) * 1.2;
    float sunAmt = sunPatch(p, uSun);
    vec3 sunC = vec3(1., .84, .64) * 2.1 * sunAmt;
    vec3 skyC = vec3(.66, .7, .82) * mix(.62, .3, sunAmt);
    float sky = clamp(.42 + .58 * dot(n, normalize(vec3(-.15, -.55, .82))), 0., 1.) * ao;
    // light passes under the stone a little: warm the half-lit edges
    vec3 sss = vec3(1., .78, .6) * .16 * smoothstep(-.3, .25, ndl) * (1. - smoothstep(.25, .7, ndl)) * fresh;
    dayC = base * (sunC * diff * sh * mix(.6, 1., ao) + skyC * sky + vec3(.55, .45, .35) * .06) + sunC * spec * sh + sss * sunC * .4;
  }
  if (uNight > .001){
    vec3 F = uFlame;
    vec3 toF = F - vec3(p, h0); float dist = length(toF); vec3 Lf = toF / dist;
    float att = uFlameOn / (1. + dist * dist / (340. * 340.));
    float diffF = clamp((dot(n, Lf) + wrap) / (1. + wrap), 0., 1.);
    float shF = att > .02 ? shadowPoint(p, h0 + 1.1, F) : 1.;
    vec3 Hf = normalize(Lf + V); float nh = max(dot(n, Hf), 0.);
    float spec = pow(nh, mix(10., 64., polish)) * mix(.04, .3, polish) * (1. - ink) + gild * pow(nh, 24.) * (1.6 + hov) + spark * pow(nh, 5.) * 1.4;
    vec3 flameC = vec3(1., .52, .2) * 4.2;
    vec3 Lm = normalize(vec3(.55, -.45, .7));
    vec3 moonC = vec3(.34, .44, .74) * .2;
    float moon = clamp(dot(n, Lm) * .7 + .3, 0., 1.) * ao;
    nightC = base * (flameC * att * diffF * shF * mix(.75, 1., ao) + moonC * moon) + flameC * att * spec * shF;
  }
  col = mix(dayC, nightC, uNight);
  col = mix(col, col * .3, clamp(ink + gild, 0., 1.) * .85);

  float pk = patchK(p);
  if (pk > 0.){
    float soft = pk;
    float mark = smoothstep(.008, .016, .5 - tl.g);
    vec3 L = mix(uSun, normalize(uFlame - vec3(p, 0.)), uNight);
    vec3 Hh = normalize(L + V);
    float g = pow(max(dot(normalize(mix(vec3(.6194, -.2428, .7466), vec3(.537, .143, .831), uNight)), Hh), 0.), mix(400., 200., uNight));
    float lightAmt = mix(1., uFlameOn / (1. + pow(length(p - uFlame.xy) / 380., 2.)), uNight);
    float sheen = g * soft * lightAmt * (.8 + .2 * n.z);
    vec3 sc = mix(vec3(1., .92, .78), vec3(1., .66, .34), uNight);
    col += sc * sheen * .55 * (1. - mark);
    col *= 1. - mark * sheen * .45;
  }
  col = aces(col * 1.0);
  col = pow(col, vec3(1. / 2.2));
  o = vec4(col, 1.);
}`;

// Final pass: the stone, light in the air, the flame.
K.COMP_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uStone, uNoise;
uniform vec2 uRes, uView;
uniform float uScroll, uTime, uNight, uFlicker, uFlameOn;
uniform vec2 uFlameS; // flame, screen css
uniform vec3 uSun;
${SUNP}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 col = texture(uStone, uv).rgb;
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uView;
  // morning: the air in the sun is full of fine dust
  if (uNight < .999){
    float lit = sunPatch(sp + vec2(0., uScroll), uSun);
    float n = texture(uNoise, sp / 1400. + vec2(uTime * .006, 0.)).b;
    col += vec3(1., .85, .6) * lit * (.035 + .03 * n) * (1. - uNight);
    col = mix(col, col * vec3(.97, .99, 1.04), (1. - lit) * (1. - uNight) * .6);
  }
  if (uNight > .001){
    float fd = length((sp - uFlameS) / vec2(1., 1.25));
    float glow = exp(-fd / 60.) * .35 + exp(-fd / 220.) * .12;
    col *= mix(1., uFlicker, exp(-fd / 500.) * uNight);
    col += vec3(1., .55, .2) * glow * uNight * uFlameOn;
  }
  // a quiet vignette, like an eye adjusting at close range
  vec2 q = uv - .5;
  col *= 1. - dot(q, q) * mix(.22, .5, uNight);
  o = vec4(col, 1.);
}`;

// Chips, dust and motes: instanced quads in page space.
K.PART_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aP; // x, y (page), size, rotation
layout(location=2) in vec4 aQ; // kind (0 chip, 1 dust, 2 mote, 3 flame), alpha, seed, tilt
uniform vec2 uView; uniform float uScroll;
out vec2 vQ; out vec4 vD; out vec2 vS;
void main(){
  float c = cos(aP.w), s = sin(aP.w);
  vec2 l = aCorner * aP.z;
  if (aQ.x > 2.5) l.y *= 1.6;
  vec2 w = aP.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y);
  vec2 sp = w - vec2(0., uScroll);
  gl_Position = vec4(sp.x / uView.x * 2. - 1., 1. - sp.y / uView.y * 2., 0., 1.);
  vQ = aCorner; vD = aQ; vS = sp;
}`;
K.PART_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec4 vD; in vec2 vS;
out vec4 o;
uniform float uNight, uFlameOn, uTime;
uniform vec2 uFlameS; uniform vec3 uSun; uniform vec2 uView; uniform float uScroll;
${HASH}
${SUNP}
void main(){
  float kind = vD.x;
  vec3 sunC = vec3(1., .88, .7);
  float fl = uFlameOn / (1. + pow(length(vS - uFlameS) / 300., 2.));
  vec3 lightC = mix(sunC * 1.05, vec3(1., .6, .28) * (.25 + 1.6 * fl), uNight);
  if (kind < .5){
    // a chip of marble: an irregular flake catching the light as it turns
    vec2 q = vQ;
    float a = atan(q.y, q.x); float r = length(q);
    float k = .55 + .35 * hash12(vec2(floor((a + 3.2) * 1.3), vD.z));
    if (r > k) discard;
    float facet = .5 + .5 * sin(vD.w + floor((a + 3.2) * 1.3) * 2.1);
    vec3 c = vec3(.97, .96, .94) * mix(vec3(.62, .66, .74), lightC * 1.25, facet);
    c *= 1. - .25 * smoothstep(k * .6, k, r);
    o = vec4(c, vD.y);
  } else if (kind < 1.5){
    float r = length(vQ);
    float a = (1. - smoothstep(.2, 1., r)) * vD.y;
    o = vec4(vec3(.97, .95, .92) * mix(vec3(.8), lightC, .7), a * .5);
  } else if (kind < 2.5){
    float r = length(vQ);
    float a = (1. - smoothstep(0., 1., r)) * vD.y;
    // motes show where the sun crosses the air, or near the flame
    float s = sunPatch(vS + vec2(0., uScroll), uSun);
    float vis = mix(s, fl * 1.4, uNight);
    o = vec4(lightC * 1.2, a * vis);
  } else {
    // the flame
    vec2 q = vQ;
    float y = .5 - q.y * .5;
    float w = (1. - y) * .55 + .08;
    float wob = sin(uTime * 9. + y * 5.) * .06 * (1. - y);
    float d = abs(q.x - wob) / max(w * (1. - pow(1. - y, 3.)) + .02, .01);
    float body = (1. - smoothstep(.6, 1., d)) * smoothstep(1.02, .7, y) * smoothstep(0., .18, y);
    vec3 c = mix(vec3(1., .95, .75), vec3(1., .5, .12), smoothstep(.3, 1., y));
    c = mix(c, vec3(.4, .5, 1.), (1. - smoothstep(0., .25, y)) * .6);
    o = vec4(c * 1.2, body * vD.y);
  }
}`;

})(window.StoneKit = window.StoneKit || {});
