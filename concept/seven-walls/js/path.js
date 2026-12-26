import * as THREE from 'three';
import { R, L, T, GATE_A, THICK, polar } from './city.js';

// The way in. Stop k faces wall k; between stops the camera walks along the terrace,
// climbs the stair and goes through gate k.
export const STOPS = 8;
export const HOLD = [0.04, 0.36]; // part of each section where the camera rests at its wall
// where each stop is seen at rest (the last one is the view over the whole city)
export const REST = [0.2, 1.2, 2.2, 3.2, 4.2, 5.2, 6.2, 7.55];

export function stopFacing(k) {
  // angle and terrace level of the spot in front of wall k
  if (k === 0) return { a: 0, y: 0 };
  return { a: GATE_A[k - 1], y: L[k - 1] };
}

export function buildPath(phone) {
  const eye = phone ? 3.0 : 3.4;
  const keys = []; // {u, pos, tgt, fov}
  const add = (u, pos, tgt, fov, hold = false) => keys.push({ u, pos, tgt, fov, hold });
  const fovStop = phone ? 56 : 52;

  // stop 0: the city from the plain
  if (phone) {
    add(0, new THREE.Vector3(140, 170, 1700), new THREE.Vector3(0, 30, 0), 22, true);
    add(HOLD[1], new THREE.Vector3(128, 156, 1590), new THREE.Vector3(0, 29, 0), 22);
    add(0.62, new THREE.Vector3(30, 40, 600), new THREE.Vector3(0, 16, 172), 34);
  } else {
    add(0, new THREE.Vector3(108, 70, 640), new THREE.Vector3(0, 30, 0), 21, true);
    add(HOLD[1], new THREE.Vector3(100, 64, 596), new THREE.Vector3(0, 29, 0), 21.5);
    add(0.62, new THREE.Vector3(24, 22, 380), new THREE.Vector3(0, 13, 172), 34);
  }
  add(0.82, new THREE.Vector3(0, 6.5, 199), new THREE.Vector3(0, 8, 172), 46);
  add(0.94, polar(R[0] - 1.2, 0, L[0] + eye), polar(R[0] - 12, 0, L[0] + eye + 1.2), fovStop);

  for (let k = 1; k < STOPS; k++) {
    const { a, y } = stopFacing(k);
    const ring = Math.min(k, 6);
    const back = THICK + (phone ? 1.2 : 1.6);
    if (k < 7) {
      // aim so the top of the battlements sits just under the top edge of the screen
      const dist = R[k - 1] - back - R[k];
      const topRel = T[k] + 1.7 - (y + eye);
      const half = THREE.MathUtils.degToRad(fovStop / 2);
      const fTop = k >= 4 ? (phone ? 0.03 : 0.02) : (phone ? 0.06 : 0.05);
      const pitch = Math.atan(topRel / dist) - Math.atan((1 - 2 * fTop) * Math.tan(half));
      const look = y + eye + dist * Math.tan(pitch);
      // stand a little off-centre and look slightly toward the next gate, so the wall runs on
      const gs = Math.sign(GATE_A[k] - a);
      const tan = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
      const sOff = phone ? 0.8 : 1.6, tOff = phone ? 2.0 : (k >= 4 ? 2.4 : 4.2);
      const p0 = polar(R[k - 1] - back, a, y + eye).addScaledVector(tan, -gs * sOff);
      const t0 = polar(R[k], a, look).addScaledVector(tan, gs * tOff);
      const p1 = polar(R[k - 1] - back - 1.1, a, y + eye).addScaledVector(tan, -gs * sOff);
      const t1 = polar(R[k], a, look - 0.1).addScaledVector(tan, gs * tOff);
      add(k + HOLD[0], p0, t0, fovStop, true);
      add(k + HOLD[1], p1, t1, fovStop);
      // walk along the terrace toward gate k
      const g = GATE_A[k];
      const mid = R[k] + (R[k - 1] - THICK - R[k]) * 0.55;
      add(k + 0.55, polar(mid, a + (g - a) * 0.45, y + eye + 0.6), polar(R[k] + 6, g + (g - a) * 0.15, y + eye + 3), fovStop);
      const foot = R[k] + 2.1 + (L[k] - y) * 1.35 + 7.5;
      add(k + 0.72, polar(foot, g, y + eye + 1.2), polar(R[k] - 4, g, L[k] + eye + 1.5), fovStop - 4);
      add(k + 0.9, polar(R[k] - 1.2, g, L[k] + eye), polar(R[k] - 14, g, L[k] + eye + 1.0), fovStop);
    } else {
      // a glimpse of the palace, then up over the whole city
      const ctr = new THREE.Vector3(0, L[6] + 9, 0);
      add(7.08, polar(R[6] - THICK - 3, a, L[6] + eye + 0.6), ctr, fovStop);
      const up = phone ? [430, 330, 46] : [400, 215, 38];
      // look a little to one side of the centre so the city sits right of the words (below them on a phone)
      const side = (aa, d) => new THREE.Vector3(Math.cos(aa) * d, 0, -Math.sin(aa) * d);
      const t1 = phone ? new THREE.Vector3(0, 138, 0) : new THREE.Vector3(0, 10, 0).add(side(a + 0.18, -95));
      const t2 = phone ? new THREE.Vector3(0, 142, 0) : new THREE.Vector3(0, 10, 0).add(side(a + 0.42, -95));
      add(7.32, polar(up[0], a + 0.18, up[1]), t1, up[2], true);
      add(8.0, polar(up[0] * 1.03, a + 0.42, up[1] * 1.05), t2, up[2]);
    }
  }
  return keys;
}

// Sample the path at scroll position u (sections). Catmull-Rom between keys, eased so the
// camera slows into each stop but never stops answering the wheel.
export function makeSampler(keys) {
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
  const cr = (p0, p1, p2, p3, t, out) => {
    const t2 = t * t, t3 = t2 * t;
    return out.set(
      0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
    );
  };
  const tmp = new THREE.Vector3();
  return function sample(u) {
    u = Math.max(keys[0].u, Math.min(keys[keys.length - 1].u, u));
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1].u <= u) i++;
    const k1 = keys[i], k2 = keys[i + 1];
    const k0 = keys[Math.max(0, i - 1)], k3 = keys[Math.min(keys.length - 1, i + 2)];
    let t = (u - k1.u) / (k2.u - k1.u);
    if (k1.hold) {
      // resting at a wall: a slow straight dolly, no swing toward the next key
      pos.lerpVectors(k1.pos, k2.pos, t); tgt.lerpVectors(k1.tgt, k2.tgt, t);
      return { pos, tgt, fov: k1.fov + (k2.fov - k1.fov) * t };
    }
    // ease in and out of keys, keeping a little slope so nothing feels dead
    t = 0.18 * t + 0.82 * (t * t * (3 - 2 * t));
    // segments next to a rest use the rest's own direction as their tangent
    const q0 = k1.hold ? k1 : k0, q3 = k2.hold ? keys[Math.min(keys.length - 1, i + 2)] : k3;
    cr(q0 === k1 ? k1.pos.clone().multiplyScalar(2).sub(k2.pos) : k0.pos, k1.pos, k2.pos, k3.pos, t, pos);
    cr(q0 === k1 ? k1.tgt.clone().multiplyScalar(2).sub(k2.tgt) : k0.tgt, k1.tgt, k2.tgt, k3.tgt, t, tgt);
    const fov = k1.fov + (k2.fov - k1.fov) * t;
    return { pos, tgt, fov };
  };
}
