import * as THREE from 'three';

// Glazed-brick panels set into the walls: each brick shows one sample of an image,
// so a picture becomes a mosaic the way the old glazed gates were made.
export function brickMaterial({ A, B, C = null, mask, cols, rows, mortar = 0x2a241e, gloss = 0.3 }) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.0 });
  mat.defines = Object.assign({}, mat.defines, { USE_UV: '' });
  const u = {
    uA: { value: A }, uB: { value: B }, uC: { value: C || A }, uMask: { value: mask },
    uGrid: { value: new THREE.Vector2(cols, rows) }, uCMix: { value: 0 }, uMortar: { value: new THREE.Color(mortar) },
    uGloss: { value: gloss }, uLift: { value: 0 },
  };
  mat.userData.u = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uC; uniform sampler2D uMask;
        uniform vec2 uGrid; uniform float uCMix; uniform vec3 uMortar; uniform float uGloss; uniform float uLift;
        float bHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec3 gBrick; float gIsBrick; vec2 gBev;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 g = vUv * uGrid;
          float row = floor(g.y);
          float off = mod(row, 2.0) * 0.5;
          float cx = floor(g.x + off);
          vec2 l = vec2(g.x + off - cx, g.y - row);
          vec2 cuv = vec2((cx + 0.5 - off) / uGrid.x, (row + 0.5) / uGrid.y);
          cuv = clamp(cuv, vec2(0.0), vec2(1.0));
          float m = texture2D(uMask, vec2((cx + 0.5) / (uGrid.x + 1.0), (row + 0.5) / uGrid.y)).r;
          vec3 ca = texture2D(uA, cuv).rgb;
          vec3 cb = texture2D(uB, cuv).rgb;
          vec4 cc = texture2D(uC, cuv);
          float side = step(0.5, m);
          vec3 col = mix(ca, cb, side);
          col = mix(col, cc.rgb, cc.a * uCMix);
          float h = bHash(vec2(cx, row));
          col *= 0.93 + 0.12 * h;
          // turning bricks: narrow as they flip edge-on
          float w = abs(cos(m * 3.14159265));
          float halfW = 0.5 * max(w, 0.04);
          float mx = 0.07, my = 0.11;
          float inX = step(0.5 - halfW + mx * w, l.x) * step(l.x, 0.5 + halfW - mx * w);
          float inY = step(my, l.y) * step(l.y, 1.0 - my);
          gIsBrick = inX * inY;
          // glaze pools thicker in the middle of a brick
          vec2 d = abs(l - 0.5) * 2.0;
          float pool = 1.0 - 0.16 * pow(max(d.x, d.y * 0.8), 3.0);
          col *= pool * (0.75 + 0.25 * w);
          col += uLift * 0.08;
          vec3 mort = uMortar * (0.85 + 0.3 * bHash(vec2(row, cx * 1.7)));
          gBrick = mix(mort, col, gIsBrick);
          float bx = (1.0 - smoothstep(0.0, 0.16, l.x - (0.5 - halfW))) - (1.0 - smoothstep(0.0, 0.16, (0.5 + halfW) - l.x));
          float by = (1.0 - smoothstep(0.0, 0.2, l.y - my)) - (1.0 - smoothstep(0.0, 0.2, (1.0 - my) - l.y));
          gBev = vec2(-bx, -by) * gIsBrick;
          diffuseColor.rgb = gBrick;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.95, uGloss, gIsBrick);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vUv), st1 = dFdy(vUv);
          vec3 N = normal;
          vec3 q1p = cross(q1, N), q0p = cross(N, q0);
          vec3 Tn = q1p * st0.x + q0p * st1.x;
          vec3 Bn = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tn, Tn), dot(Bn, Bn));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(N + (Tn * sc) * gBev.x * 0.55 + (Bn * sc) * gBev.y * 0.55);
        }`);
  };
  mat.customProgramCacheKey = () => 'bricks1';
  return mat;
}

export function canvasTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}

export function makeMask(cols, rows, fill = 0) {
  const w = cols + 1, h = rows;
  const data = new Uint8Array(w * h).fill(fill);
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  const cur = new Float32Array(w * h).fill(fill / 255);
  const target = new Float32Array(w * h).fill(fill / 255);
  const delay = new Float32Array(w * h);
  return {
    tex, w, h, cur, target, delay,
    // brick centre in panel uv for (cx, row)
    centre(cx, row) { const off = (row % 2) * 0.5; return [(cx + 0.5 - off) / cols, (row + 0.5) / rows]; },
    set(i, v, d = 0) { if (target[i] !== v) { target[i] = v; delay[i] = d; } },
    step(dt, speed = 5) {
      let moving = false;
      for (let i = 0; i < cur.length; i++) {
        if (cur[i] === target[i]) continue;
        if (delay[i] > 0) { delay[i] -= dt; moving = true; continue; }
        const dir = Math.sign(target[i] - cur[i]);
        cur[i] += dir * dt * speed;
        if ((dir > 0 && cur[i] >= target[i]) || (dir < 0 && cur[i] <= target[i])) cur[i] = target[i];
        data[i] = Math.round(cur[i] * 255);
        moving = true;
      }
      if (moving) tex.needsUpdate = true;
      return moving;
    },
    snap() { for (let i = 0; i < cur.length; i++) { cur[i] = target[i]; data[i] = Math.round(cur[i] * 255); } tex.needsUpdate = true; },
  };
}
