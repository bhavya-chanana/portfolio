import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, makeNoise, clamp } from './util.js';

// Layout of the city. Ring 0 is the outermost (white), ring 6 the innermost (gold).
export const RINGS = [
  { name: 'white',  color: 0xe9e2d2, top: 0xf6f1e6 },
  { name: 'black',  color: 0x1f1c1c, top: 0x2a2626 },
  { name: 'purple', color: 0x5a2350, top: 0x6e2b62 },
  { name: 'blue',   color: 0x22508c, top: 0x2b62a8 },
  { name: 'orange', color: 0xc8662a, top: 0xdb7431 },
  { name: 'silver', color: 0x9aa3ab, top: 0xd9dee3, metal: true },
  { name: 'gold',   color: 0xa07a2e, top: 0xe2b04a, metal: true },
];
export const R = [172, 144, 117, 93, 71, 51, 33];
export const L = [3, 9.5, 16, 22.5, 29, 35.5, 42];
export const H = [10, 10.5, 11, 11.5, 12, 12.5, 13];
export const T = L.map((l, i) => l + H[i]);
export const THICK = 3.2;
export const GATE_W = 6, GATE_H = 8.5;
export const LATERAL = 30;
// Gate angles: the gates do not line up, so the way in turns along each terrace.
export const GATE_A = [0];
for (let i = 1; i < 7; i++) GATE_A.push(GATE_A[i - 1] + (i % 2 ? 1 : -1) * (LATERAL / (R[i] + 6)));
export const baseOf = (i) => (i === 0 ? -2 : L[i - 1]);

export const polar = (r, a, y = 0) => new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a));

function brickCanvas(seed, { w = 512, h = 256, bw = 52, bh = 17, contrast = 1, panels = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const r = rng(seed);
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
  for (let y = 0, row = 0; y < h; y += bh, row++) {
    const off = (row % 2) * (bw / 2);
    for (let x = -bw; x < w + bw; x += bw) {
      const v = 228 + (r() - 0.5) * 26 * contrast;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
    }
  }
  // recessed panels between flat buttresses, the old Mesopotamian way
  if (panels) {
    const pw = w / 4;
    for (let x = 0; x < w; x += pw) {
      g.fillStyle = `rgba(0,0,0,${0.07 * contrast})`;
      g.fillRect(x + pw * 0.22, 0, pw * 0.56, h);
      g.fillStyle = `rgba(0,0,0,${0.12 * contrast})`;
      g.fillRect(x + pw * 0.22, 0, 3, h);
      g.fillStyle = `rgba(255,255,255,${0.10 * contrast})`;
      g.fillRect(x + pw * 0.78 - 3, 0, 3, h);
    }
  }
  // weathering streaks
  for (let i = 0; i < 260; i++) {
    const x = r() * w, y = r() * h, l = 8 + r() * 40;
    g.fillStyle = `rgba(0,0,0,${0.015 + r() * 0.03})`;
    g.fillRect(x, y, 1 + r() * 2, l);
  }
  return c;
}

function canvasTex(c, rx, ry, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A stepped battlement, the Persian kind: three blocks, each narrower than the one below.
function merlonGeo(s = 1) {
  const a = new THREE.BoxGeometry(1.7 * s, 0.75 * s, 0.7 * s); a.translate(0, 0.375 * s, 0);
  const b = new THREE.BoxGeometry(1.15 * s, 0.55 * s, 0.7 * s); b.translate(0, 1.025 * s, 0);
  const c = new THREE.BoxGeometry(0.62 * s, 0.45 * s, 0.7 * s); c.translate(0, 1.525 * s, 0);
  return mergeGeometries([a, b, c]);
}

// darker near the foot of a wall, where dust and rain splash collect
// Bake the static meshes of a group into one mesh per material, with UVs in world units.
function mergeStatic(group, uvScale = [6, 3]) {
  const byMat = new Map();
  for (const ch of [...group.children]) {
    if (!ch.isMesh || ch.isInstancedMesh || ch.userData.keep) continue;
    ch.updateMatrix();
    let g = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone();
    g.clearGroups();
    g.applyMatrix4(ch.matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!byMat.has(ch.material)) byMat.set(ch.material, { geos: [], cast: false, recv: false });
    const e = byMat.get(ch.material); e.geos.push(g); e.cast ||= ch.castShadow; e.recv ||= ch.receiveShadow;
    group.remove(ch);
  }
  for (const [mat, e] of byMat) {
    const g = mergeGeometries(e.geos);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const ax = Math.abs(n.getX(k)), ay = Math.abs(n.getY(k)), az = Math.abs(n.getZ(k));
      if (ay > 0.6) uv.setXY(k, p.getX(k) / uvScale[0], p.getZ(k) / uvScale[0]);
      else if (ax > az) uv.setXY(k, p.getZ(k) / uvScale[0], p.getY(k) / uvScale[1]);
      else uv.setXY(k, p.getX(k) / uvScale[0], p.getY(k) / uvScale[1]);
    }
    const m = new THREE.Mesh(g, mat); m.castShadow = e.cast; m.receiveShadow = e.recv;
    group.add(m);
  }
}

const _mn = makeNoise(31);
function shadeByHeight(g, h) {
  const p = g.attributes.position; const c = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k) + h / 2;
    const a = Math.atan2(p.getX(k), p.getZ(k));
    const mott = 0.9 + 0.2 * _mn.fbm(a * 40 + 9, y * 0.15, 3);
    const v = (0.62 + 0.38 * Math.min(1, Math.pow(y / Math.min(6, h * 0.6), 0.7))) * mott;
    c[k * 3] = v; c[k * 3 + 1] = v * 0.985; c[k * 3 + 2] = v * 0.96;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

export function buildCity(scene, { phone = false } = {}) {
  const root = new THREE.Group(); scene.add(root);
  const noise = makeNoise(11);
  const brick = brickCanvas(3, { panels: true });
  const brickBump = brickCanvas(3, { contrast: 3, panels: true });
  const plainBrick = brickCanvas(4);
  const seg = phone ? 140 : 220;
  const rings = [];
  const merlon = merlonGeo(1);
  const towerMerlon = merlonGeo(0.62);
  const mats = [];

  for (let i = 0; i < 7; i++) {
    const def = RINGS[i];
    const base = baseOf(i), top = T[i], h = top - base;
    const gap = (GATE_W / 2 + 5) / R[i];
    const a0 = GATE_A[i];
    const circ = 2 * Math.PI * R[i];
    const map = canvasTex(brick, circ / 6, h / 3);
    const bump = canvasTex(brickBump, circ / 6, h / 3, false);
    const wallMat = new THREE.MeshStandardMaterial({
      color: def.metal ? (i === 5 ? 0xb9bec2 : 0xc49a52) : def.color,
      roughness: def.name === 'black' ? 0.62 : 0.88, metalness: 0,
      map, bumpMap: bump, bumpScale: 0.6, vertexColors: true,
    });
    const topMat = def.metal
      ? new THREE.MeshStandardMaterial({ color: def.top, metalness: 1, roughness: i === 5 ? 0.3 : 0.34, envMapIntensity: 2.6 })
      : new THREE.MeshStandardMaterial({ color: def.top, roughness: def.name === 'black' ? 0.5 : 0.75 });
    const solidMat = wallMat.clone(); solidMat.vertexColors = false; solidMat.color.multiplyScalar(0.92);
    solidMat.map = map.clone(); solidMat.map.repeat.set(1, 1); solidMat.map.needsUpdate = true;
    solidMat.bumpMap = bump.clone(); solidMat.bumpMap.repeat.set(1, 1); solidMat.bumpMap.needsUpdate = true;
    const towerMat = solidMat.clone();
    towerMat.map = map.clone(); towerMat.map.repeat.set(3, h / 3); towerMat.map.needsUpdate = true;
    towerMat.bumpMap = bump.clone(); towerMat.bumpMap.repeat.set(3, h / 3); towerMat.bumpMap.needsUpdate = true;
    mats.push({ wallMat, topMat, solidMat });

    const ring = new THREE.Group(); root.add(ring);
    const tStart = a0 + gap, tLen = Math.PI * 2 - gap * 2;
    // outer face
    const outerG = new THREE.CylinderGeometry(R[i], R[i], h, seg * 2, 4, true, tStart, tLen);
    shadeByHeight(outerG, h);
    const outer = new THREE.Mesh(outerG, wallMat);
    outer.position.y = base + h / 2;
    // inner face
    const ih = top - L[i];
    const innerMap = map.clone(); innerMap.repeat.set(circ / 6, ih / 3); innerMap.needsUpdate = true;
    const innerMat = wallMat.clone(); innerMat.map = innerMap; innerMat.side = THREE.BackSide;
    const innerG = new THREE.CylinderGeometry(R[i] - THICK, R[i] - THICK, ih, seg, 4, true, tStart, tLen);
    shadeByHeight(innerG, ih);
    const inner = new THREE.Mesh(innerG, innerMat);
    inner.position.y = L[i] + ih / 2;
    // walk on top
    const topG = new THREE.RingGeometry(R[i] - THICK, R[i], seg, 1, 0, Math.PI * 2);
    topG.rotateX(-Math.PI / 2);
    const walk = new THREE.Mesh(topG, new THREE.MeshStandardMaterial({ color: 0x8a7f70, roughness: 0.95 }));
    walk.position.y = top;
    // coloured cornice band on the outer face, just under the battlements
    const band = new THREE.Mesh(new THREE.CylinderGeometry(R[i] + 0.25, R[i] + 0.25, 0.9, seg, 1, true, tStart, tLen), topMat);
    band.position.y = top - 0.45;
    [outer, inner, walk, band].forEach((m) => { m.castShadow = true; m.receiveShadow = true; ring.add(m); });

    // battlements
    const spacing = 2.4;
    const count = Math.floor((tLen * (R[i] - 0.4)) / spacing);
    const mer = new THREE.InstancedMesh(merlon, topMat, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1);
    for (let k = 0; k < count; k++) {
      const a = tStart + (k + 0.5) * (tLen / count);
      const p = polar(R[i] - 0.4, a, top);
      q.setFromEuler(e.set(0, a, 0));
      mer.setMatrixAt(k, m4.compose(p, q, s1));
    }
    mer.castShadow = true; mer.receiveShadow = true;
    ring.add(mer);

    // towers along the wall
    const towerStep = 26;
    // no towers on the stretch of wall that carries the work
    const keepClear = i > 0 ? GATE_A[i - 1] : null;
    const towerList = [];
    const nT0 = Math.floor((tLen * R[i]) / towerStep);
    for (let k = 0; k < nT0; k++) {
      const a = tStart + (k + 0.5) * (tLen / nT0);
      if (keepClear !== null && Math.abs(Math.atan2(Math.sin(a - keepClear), Math.cos(a - keepClear))) * R[i] < 23) continue;
      towerList.push(a);
    }
    const nT = towerList.length;
    const tGeo = new THREE.CylinderGeometry(2.7, 2.9, h + 2.2, 20, 1, false);
    const towers = new THREE.InstancedMesh(tGeo, towerMat, nT);
    const tCap = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.0, 3.0, 0.8, 20), topMat, nT);
    const tMerCount = nT * 9;
    const tMer = new THREE.InstancedMesh(towerMerlon, topMat, tMerCount);
    let tm = 0;
    for (let k = 0; k < nT; k++) {
      const a = towerList[k];
      const p = polar(R[i] + 1.0, a, base + (h + 2.2) / 2);
      q.setFromEuler(e.set(0, a, 0));
      towers.setMatrixAt(k, m4.compose(p, q, s1));
      const pc = polar(R[i] + 1.0, a, top + 2.2 - 0.4);
      tCap.setMatrixAt(k, m4.compose(pc, q, s1));
      for (let j = 0; j < 9; j++) {
        const b = (j / 9) * Math.PI * 2;
        const c = polar(R[i] + 1.0, a, 0);
        const pp = new THREE.Vector3(c.x + Math.sin(b) * 2.6, top + 2.2, c.z + Math.cos(b) * 2.6);
        q.setFromEuler(e.set(0, b, 0));
        tMer.setMatrixAt(tm++, m4.compose(pp, q, s1));
      }
    }
    [towers, tCap, tMer].forEach((m) => { m.castShadow = true; m.receiveShadow = true; ring.add(m); });

    // the gatehouse, built facing along the gate angle
    const gate = new THREE.Group(); ring.add(gate);
    gate.rotation.y = a0;
    const gh = h + 2;
    const tw = 5, td = 7.4;
    for (const sx of [-1, 1]) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(tw, gh, td), solidMat);
      g.position.set(sx * (GATE_W / 2 + tw / 2), base + gh / 2, R[i] - THICK / 2);
      g.castShadow = g.receiveShadow = true; gate.add(g);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.5, 0.8, td + 0.5), topMat);
      cap.position.set(sx * (GATE_W / 2 + tw / 2), base + gh - 0.4, R[i] - THICK / 2);
      cap.castShadow = true; gate.add(cap);
      for (let j = 0; j < 3; j++) for (const sz of [-1, 1]) {
        const mm = new THREE.Mesh(merlon, topMat);
        mm.position.set(sx * (GATE_W / 2 + tw / 2) + (j - 1) * 1.65, base + gh, R[i] - THICK / 2 + sz * (td / 2 - 0.35));
        mm.castShadow = true; gate.add(mm);
      }
    }
    const lintelH = top + 1 - (L[i] + GATE_H);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(GATE_W + 0.02, lintelH, td), solidMat);
    lintel.position.set(0, L[i] + GATE_H + lintelH / 2, R[i] - THICK / 2);
    lintel.castShadow = lintel.receiveShadow = true; gate.add(lintel);
    // glazed band over the opening
    const glaze = new THREE.Mesh(new THREE.BoxGeometry(GATE_W + 0.6, 0.7, 0.3), topMat);
    glaze.position.set(0, L[i] + GATE_H + 0.35, R[i] + td / 2 - THICK / 2 + 0.1);
    gate.add(glaze);
    // retaining block under the opening + stairs up to it
    const rise = L[i] - base;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(GATE_W, rise, td), solidMat);
    sill.position.set(0, base + rise / 2, R[i] - THICK / 2); sill.receiveShadow = true; gate.add(sill);
    const steps = Math.max(4, Math.round(rise / 0.45));
    const run = Math.max(5, rise * 1.35);
    const stairMat = new THREE.MeshStandardMaterial({ color: 0xb8ab94, roughness: 0.95 });
    const stepG = new THREE.BoxGeometry(GATE_W + 1.2, 1, 1);
    const stair = new THREE.InstancedMesh(stepG, stairMat, steps);
    const zTop = R[i] + td / 2 - THICK / 2, zFoot = zTop + run;
    for (let k = 0; k < steps; k++) {
      const yk = base + (rise * (k + 1)) / steps;
      const zk = zFoot - (run * k) / steps;
      const depth = zk - zTop;
      stair.setMatrixAt(k, m4.compose(new THREE.Vector3(0, (base + yk) / 2, zTop + depth / 2), new THREE.Quaternion(), new THREE.Vector3(1, yk - base, depth)));
    }
    stair.castShadow = stair.receiveShadow = true; gate.add(stair);
    for (const sx of [-1, 1]) {
      // side walls of the stair
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.8, rise + 0.9, run), solidMat);
      const sh = new THREE.Shape(); // wedge
      sw.geometry.dispose();
      sh.moveTo(0, 0); sh.lineTo(run, 0); sh.lineTo(run, 0.9); sh.lineTo(0, rise + 0.9); sh.lineTo(0, 0);
      const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: false });
      wg.rotateY(-Math.PI / 2);
      sw.geometry = wg;
      sw.position.set(sx * (GATE_W / 2 + 0.6) + 0.4, base, R[i] + td / 2 - THICK / 2);
      sw.castShadow = sw.receiveShadow = true; gate.add(sw);
    }
    // doors: two leaves hinged at the sides of the passage
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 0.6, metalness: 0.15 });
    const studMat = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.35, metalness: 0.9 });
    const doors = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * GATE_W / 2, L[i], R[i] - THICK / 2 + 0.6);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(GATE_W / 2, GATE_H, 0.35), doorMat);
      leaf.position.set(-sx * GATE_W / 4, GATE_H / 2, 0);
      leaf.castShadow = leaf.receiveShadow = true;
      pivot.add(leaf);
      for (let k = 0; k < 24; k++) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), studMat);
        stud.position.set(-sx * GATE_W / 4 + ((k % 3) - 1) * 0.85, 1 + Math.floor(k / 3) * 0.95, 0.2);
        pivot.add(stud);
      }
      for (const by of [1.6, GATE_H - 1.6]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(GATE_W / 2 - 0.1, 0.22, 0.05), studMat);
        strap.position.set(-sx * GATE_W / 4, by, 0.2); pivot.add(strap);
      }
      mergeStatic(pivot, [1, 1]);
      gate.add(pivot);
      doors.push({ pivot, side: sx });
    }
    // floor of passage
    const floor = new THREE.Mesh(new THREE.BoxGeometry(GATE_W, 0.2, td), stairMat);
    floor.position.set(0, L[i] - 0.1, R[i] - THICK / 2); floor.receiveShadow = true; gate.add(floor);
    mergeStatic(gate);

    rings.push({ i, group: ring, gate, doors, wallMat, topMat, solidMat, open: 0, towerAngles: towerList });
  }

  // terraces and the hill
  const terraceMat = new THREE.MeshStandardMaterial({ color: 0xcdb995, roughness: 1 });
  const tc = brickCanvas(9, { bw: 128, bh: 64, contrast: 0.5 });
  for (let i = 0; i < 7; i++) {
    const rIn = i < 6 ? R[i + 1] : 0;
    const g = new THREE.RingGeometry(rIn, R[i] - THICK + 0.05, seg, 1);
    g.rotateX(-Math.PI / 2);
    const m = terraceMat.clone();
    m.map = canvasTex(tc, 30, 30);
    const t = new THREE.Mesh(g, m);
    t.position.y = L[i];
    t.receiveShadow = true;
    root.add(t);
  }

  // houses: flat-roofed mud-brick blocks on each terrace, kept off the way in
  const houseG = new THREE.BoxGeometry(1, 1, 1); houseG.translate(0, 0.5, 0);
  const houseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const r = rng(21);
  const houses = [];
  for (let i = 0; i < 6; i++) {
    const rIn = R[i + 1] + 2, rOut = R[i] - THICK - 1;
    const aA = GATE_A[i], aB = GATE_A[i + 1];
    const lo = Math.min(aA, aB) - 22 / R[i], hi = Math.max(aA, aB) + 22 / R[i];
    const n = Math.floor((2 * Math.PI * (rIn + rOut) / 2) / 3.2);
    for (let k = 0; k < n; k++) {
      let a = (k / n) * Math.PI * 2 + r() * 0.01;
      const aw = Math.atan2(Math.sin(a), Math.cos(a));
      if (aw > lo && aw < hi) continue;
      const rows = Math.max(1, Math.floor((rOut - rIn) / 4.5));
      for (let j = 0; j < rows; j++) {
        if (r() < 0.25) continue;
        const rr = rIn + 2 + j * 4.5 + r() * 1.2;
        if (rr > rOut - 1.5) continue;
        const w = 2.2 + r() * 1.8, d = 2.2 + r() * 1.8, hh = 2 + r() * 2.6;
        houses.push({ p: polar(rr, a, L[i]), a, s: new THREE.Vector3(w, hh, d) });
      }
    }
  }
  // a face texture: plaster with a dark doorway and a small window, so a block reads as a house
  const hc = document.createElement('canvas'); hc.width = 64; hc.height = 64;
  const hg2 = hc.getContext('2d');
  hg2.fillStyle = '#ffffff'; hg2.fillRect(0, 0, 64, 64);
  for (let k = 0; k < 400; k++) { hg2.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; hg2.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
  hg2.fillStyle = '#2a2018'; hg2.fillRect(26, 34, 12, 30); hg2.fillRect(46, 18, 7, 8);
  hg2.fillStyle = 'rgba(0,0,0,0.25)'; hg2.fillRect(0, 0, 64, 4);
  const houseTex = new THREE.CanvasTexture(hc); houseTex.colorSpace = THREE.SRGBColorSpace;
  houseMat.map = houseTex;
  const houseMesh = new THREE.InstancedMesh(houseG, houseMat, houses.length);
  const roofMesh = new THREE.InstancedMesh(houseG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), houses.length);
  const col = new THREE.Color();
  houses.forEach((hs, k) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hs.a, 0));
    houseMesh.setMatrixAt(k, new THREE.Matrix4().compose(hs.p, q, hs.s));
    const rp = hs.p.clone(); rp.y += hs.s.y;
    roofMesh.setMatrixAt(k, new THREE.Matrix4().compose(rp, q, new THREE.Vector3(hs.s.x + 0.35, 0.28, hs.s.z + 0.35)));
    col.setHSL(0.075 + r() * 0.03, 0.3 + r() * 0.12, 0.5 + r() * 0.1);
    houseMesh.setColorAt(k, col);
    col.offsetHSL(0, -0.05, -0.12);
    roofMesh.setColorAt(k, col);
  });
  houseMesh.castShadow = houseMesh.receiveShadow = true;
  roofMesh.castShadow = roofMesh.receiveShadow = true;
  root.add(houseMesh, roofMesh);

  // the palace on the top terrace
  const palace = new THREE.Group(); root.add(palace);
  palace.position.y = L[6];
  palace.rotation.y = GATE_A[6];
  const goldMat = mats[6].topMat;
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.8, map: canvasTex(brick, 4, 2) });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 26), stoneMat); plat.position.y = 1.5;
  plat.castShadow = plat.receiveShadow = true; palace.add(plat);
  const colG = new THREE.CylinderGeometry(0.55, 0.65, 12, 14);
  const cols = new THREE.InstancedMesh(colG, stoneMat, 36);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.9, 1.8), goldMat, 36);
  let ci = 0;
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) {
    const p = new THREE.Vector3(-11.25 + x * 4.5, 9, -10 + z * 4);
    cols.setMatrixAt(ci, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    caps.setMatrixAt(ci, new THREE.Matrix4().makeTranslation(p.x, 15.45, p.z));
    ci++;
  }
  cols.castShadow = caps.castShadow = true; palace.add(cols, caps);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(27, 1.6, 24), stoneMat); roof.position.y = 16.7;
  roof.castShadow = roof.receiveShadow = true; palace.add(roof);
  const roofBand = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.7, 24.6), goldMat); roofBand.position.y = 17.6; palace.add(roofBand);
  const pm = new THREE.InstancedMesh(merlon, goldMat, 4 * 15);
  let pi = 0;
  for (let k = 0; k < 15; k++) {
    const t = -12.6 + k * 1.8;
    const spots = [[t, -11.9, 0], [t, 11.9, 0], [-13.2, t * 0.84, Math.PI / 2], [13.2, t * 0.84, Math.PI / 2]];
    for (const [x, z, ry] of spots) pm.setMatrixAt(pi++, new THREE.Matrix4().compose(new THREE.Vector3(x, 17.95, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)));
  }
  pm.castShadow = true; palace.add(pm);
  // two treasuries beside it
  for (const sx of [-1, 1]) {
    const tr = new THREE.Mesh(new THREE.BoxGeometry(5, 6, 8), stoneMat);
    tr.position.set(sx * 21, 3, 6); tr.castShadow = tr.receiveShadow = true; palace.add(tr);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.5, 8.3), goldMat);
    tb.position.set(sx * 21, 6.1, 6); palace.add(tb);
  }

  // the plain and the hill under the city
  const PLAIN = 4800;
  const fc = document.createElement('canvas'); fc.width = fc.height = phone ? 1536 : 2048;
  const fg = fc.getContext('2d');
  const W = fc.width, px = W / PLAIN; // pixels per world unit
  const toPx = (x, z) => [(x + PLAIN / 2) * px, (z + PLAIN / 2) * px];
  fg.fillStyle = '#e6d7b4'; fg.fillRect(0, 0, W, W);
  const fr = rng(5);
  const pal = ['#e3d0a6', '#dcc89e', '#d4c49a', '#ccc594', '#d8c89a', '#dcc29a', '#e2d2a8', '#eadab0', '#c9c493'];
  const treeSpots = [];
  // patchwork in a few tilted blocks
  for (let b = 0; b < 14; b++) {
    const cx = (fr() - 0.5) * PLAIN * 0.9, cz = (fr() - 0.5) * PLAIN * 0.9;
    const ang = (fr() - 0.5) * 0.9;
    const cols = 4 + Math.floor(fr() * 6), rows = 3 + Math.floor(fr() * 6);
    const fw = 50 + fr() * 70, fd = 40 + fr() * 90;
    fg.save(); const [X, Z] = toPx(cx, cz); fg.translate(X, Z); fg.rotate(ang);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x0 = (i - cols / 2) * fw, z0 = (j - rows / 2) * fd;
      const wx = Math.cos(ang) * (x0 + fw / 2) - Math.sin(ang) * (z0 + fd / 2) + cx;
      const wz = Math.sin(ang) * (x0 + fw / 2) + Math.cos(ang) * (z0 + fd / 2) + cz;
      if (Math.hypot(wx, wz) < 230) continue;
      if (Math.abs(wx) < 26 && wz > 0) continue; // the road
      fg.fillStyle = pal[Math.floor(fr() * pal.length)];
      fg.fillRect(x0 * px, z0 * px, fw * px - 1, fd * px - 1);
      // furrows
      fg.globalAlpha = 0.035; fg.fillStyle = '#3a2a18';
      const step = 3 + fr() * 3;
      for (let k = 0; k < fd * px; k += step) fg.fillRect(x0 * px, z0 * px + k, fw * px - 1, 1);
      fg.globalAlpha = 1;
      if (fr() < 0.0) {
        // a row of poplars along one edge of the field
        const n = Math.floor(fw / 6);
        for (let k = 0; k < n; k++) {
          const lx = x0 + (k + 0.5) * (fw / n), lz = z0;
          treeSpots.push([Math.cos(ang) * lx - Math.sin(ang) * lz + cx, Math.sin(ang) * lx + Math.cos(ang) * lz + cz, 1]);
        }
      }
      if (fr() < 0.0) {
        // an orchard
        for (let a = 0; a < 5; a++) for (let c = 0; c < 4; c++) {
          const lx = x0 + 6 + a * (fw - 12) / 4, lz = z0 + 6 + c * (fd - 12) / 3;
          treeSpots.push([Math.cos(ang) * lx - Math.sin(ang) * lz + cx, Math.sin(ang) * lx + Math.cos(ang) * lz + cz, 0]);
        }
      }
    }
    fg.restore();
  }
  // the hill: bare, trodden ground
  const [hx, hz] = toPx(0, 0);
  const hg = fg.createRadialGradient(hx, hz, (R[0] - 10) * px, hx, hz, (R[0] + 90) * px);
  hg.addColorStop(0, '#e8d6ae'); hg.addColorStop(0.55, 'rgba(232,214,174,0.85)'); hg.addColorStop(1, 'rgba(230,215,180,0)');
  fg.fillStyle = hg; fg.beginPath(); fg.arc(hx, hz, (R[0] + 90) * px, 0, Math.PI * 2); fg.fill();
  // the road to the outer gate
  const [rx0, rz0] = toPx(-7, R[0] + 10), [rx1, rz1] = toPx(7, PLAIN / 2);
  fg.fillStyle = '#f1e4c4'; fg.fillRect(rx0, rz0, rx1 - rx0, rz1 - rz0);
  fg.fillStyle = 'rgba(90,70,40,0.10)'; fg.fillRect(rx0, rz0, 1.5, rz1 - rz0); fg.fillRect(rx1 - 1.5, rz0, 1.5, rz1 - rz0);
  
  // speckle
  const id = fg.getImageData(0, 0, W, W); const dd = id.data;
  for (let k = 0; k < dd.length; k += 4) { const v = (fr() - 0.5) * 8; dd[k] += v; dd[k + 1] += v; dd[k + 2] += v * 0.8; }
  fg.putImageData(id, 0, 0);
  const fieldTex = new THREE.CanvasTexture(fc); fieldTex.colorSpace = THREE.SRGBColorSpace; fieldTex.anisotropy = 8;

  const groundG = new THREE.PlaneGeometry(PLAIN, PLAIN, phone ? 160 : 220, phone ? 160 : 220);
  groundG.rotateX(-Math.PI / 2);
  const pos = groundG.attributes.position;
  const hAt = (x, z) => {
    const d = Math.hypot(x, z);
    if (d < R[0] + 2) return L[0] - 1;
    const hill = (L[0] - 0.5) * Math.exp(-Math.pow((d - R[0] - 2) / 46, 2));
    const roll = d > 400 ? (noise.fbm(x * 0.003, z * 0.003) - 0.5) * 26 * clamp((d - 400) / 900) : 0;
    return hill + roll;
  };
  for (let k = 0; k < pos.count; k++) pos.setY(k, hAt(pos.getX(k), pos.getZ(k)));
  groundG.computeVertexNormals();
  const ground = new THREE.Mesh(groundG, new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 1 }));
  ground.receiveShadow = true;
  root.add(ground);
  // a bigger, plainer apron so the horizon never shows an edge
  const apron = new THREE.Mesh(new THREE.RingGeometry(PLAIN / 2 - 60, 26000, 64, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6d7b4, roughness: 1 }));
  apron.position.y = -0.5; root.add(apron);

  // poplars and orchard trees
  const popG = new THREE.IcosahedronGeometry(1, 1); popG.translate(0, 1, 0);
  const trunkless = treeSpots.filter(([x, z]) => Math.abs(x) < PLAIN / 2 - 20 && Math.abs(z) < PLAIN / 2 - 20 && Math.hypot(x, z) > R[0] + 24);
  const trees = new THREE.InstancedMesh(popG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), trunkless.length);
  const tq = new THREE.Quaternion();
  trunkless.forEach(([x, z, kind], k) => {
    const hh = kind ? 5 + fr() * 4 : 2.2 + fr() * 1;
    const ww = kind ? 1.1 + fr() * 0.4 : 1.8 + fr() * 0.6;
    trees.setMatrixAt(k, new THREE.Matrix4().compose(new THREE.Vector3(x, hAt(x, z), z), tq, new THREE.Vector3(ww, hh, ww)));
    col.setHSL(kind ? 0.17 + fr() * 0.07 : 0.22 + fr() * 0.04, 0.32 + fr() * 0.1, kind ? 0.22 + fr() * 0.1 : 0.22);
    trees.setColorAt(k, col);
  });
  trees.castShadow = true; trees.receiveShadow = true;
  root.add(trees);

  // the mountain behind the city
  const mtG = new THREE.PlaneGeometry(26000, 5000, phone ? 200 : 320, phone ? 50 : 80);
  mtG.rotateX(-Math.PI / 2);
  const mp = mtG.attributes.position;
  const mcol = new Float32Array(mp.count * 3);
  const rock = new THREE.Color(0x6a6152), snow = new THREE.Color(0xf4f2ec), low = new THREE.Color(0x8d8060);
  for (let k = 0; k < mp.count; k++) {
    const x = mp.getX(k), z = mp.getZ(k);
    const depth = (z + 2500) / 5000;
    const ridge = 1 - Math.abs(noise.fbm(x * 0.00045 + 3, z * 0.0006, 6) * 2 - 1);
    const big = 0.35 + 0.65 * Math.exp(-Math.pow((x + 900) / 3800, 2));
    const fall = clamp((1 - depth) * 2.2) * clamp(depth * 4);
    let y = (ridge * ridge * 520 + noise.fbm(x * 0.002, z * 0.002) * 90) * big * fall;
    mp.setY(k, y - 30);
    const sn = clamp((y - 300 - noise.fbm(x * 0.006, z * 0.006) * 120) / 70);
    col.copy(low).lerp(rock, clamp(y / 380)).lerp(snow, sn);
    mcol[k * 3] = col.r; mcol[k * 3 + 1] = col.g; mcol[k * 3 + 2] = col.b;
  }
  mtG.setAttribute('color', new THREE.BufferAttribute(mcol, 3));
  mtG.computeVertexNormals();
  const mountain = new THREE.Mesh(mtG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mountain.position.set(0, 0, -6200);
  root.add(mountain);

  return { root, rings, palace, houses, houseMesh, mats, ground, mountain };
}

// Night lights: lamps on gates and towers, lit windows, warm pools of light on the wall faces.
const LAMP_VERT = /* glsl */`
attribute float aSize; attribute float aSeed; attribute vec3 aColor; attribute float aGroup;
uniform float uTime; uniform float uScale; uniform float uOn; uniform vec4 uLit[2];
varying vec3 vColor; varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float fl = 0.82 + 0.18 * sin(uTime * (6.0 + aSeed * 5.0) + aSeed * 40.0) * sin(uTime * 2.3 + aSeed * 13.0);
  int g = int(aGroup + 0.5);
  float lit = g < 4 ? uLit[0][g] : uLit[1][g - 4];
  if (aGroup > 7.5) lit = 1.0;
  vA = uOn * fl * lit;
  vColor = aColor;
  gl_PointSize = aSize * uScale / -mv.z * (0.6 + 0.4 * lit);
  gl_Position = projectionMatrix * mv;
}`;
const LAMP_FRAG = /* glsl */`
varying vec3 vColor; varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float core = smoothstep(0.12, 0.0, d);
  float halo = smoothstep(0.5, 0.0, d); halo *= halo;
  float a = (core * 1.2 + halo * 0.55) * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor * a, a);
}`;

export function buildLamps(scene, city) {
  const P = [], S = [], C = [], G = [], seeds = [];
  const fire = [1.0, 0.62, 0.26], win = [1.0, 0.72, 0.38], gold = [1.0, 0.8, 0.45];
  const r = rng(77);
  const push = (v, size, col, group) => { P.push(v.x, v.y, v.z); S.push(size); C.push(...col); G.push(group); seeds.push(r()); };
  const tw = 5, td = 7.4;
  for (let i = 0; i < 7; i++) {
    const a0 = GATE_A[i];
    const base = baseOf(i), gh = T[i] - base + 3;
    const rot = (x, y, z) => new THREE.Vector3(x * Math.cos(a0) + z * Math.sin(a0), y, -x * Math.sin(a0) + z * Math.cos(a0));
    for (const sx of [-1, 1]) {
      push(rot(sx * (GATE_W / 2 + tw / 2), base + gh + 0.9, R[i] - THICK / 2 + td / 2 - 0.6), 26, fire, i);
      push(rot(sx * (GATE_W / 2 + 0.5), L[i] + 3.2, R[i] - THICK / 2 + td / 2 + 0.3), 16, fire, i);
    }
    city.rings[i].towerAngles.forEach((a, k) => { if (k % 2 === 0) push(polar(R[i] + 1.0, a, T[i] + 2.2 + 1.2), 14, fire, i); });
  }
  // windows
  city.houses.forEach((h, k) => {
    if (r() < 0.45) return;
    const out = polar(1, h.a, 0);
    const side = new THREE.Vector3(out.z, 0, -out.x);
    const p = h.p.clone().addScaledVector(out, h.s.z / 2 + 0.05).addScaledVector(side, (r() - 0.5) * h.s.x * 0.6);
    p.y += 0.9 + r() * Math.max(0.3, h.s.y - 1.6);
    // which terrace is it on
    let ring = 0; for (let i = 0; i < 7; i++) if (Math.abs(h.p.y - L[i]) < 0.1) ring = i;
    push(p, 5 + r() * 3, win, 8);
  });
  // palace lamps
  for (let k = 0; k < 12; k++) {
    const t = -12 + k * (24 / 11);
    for (const z of [-13.5, 13.5]) push(new THREE.Vector3(t, L[6] + 3.8, z), 12, gold, 8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(S, 1));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aGroup', new THREE.Float32BufferAttribute(G, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uOn: { value: 0 }, uLit: { value: [new THREE.Vector4(1, 1, 1, 1), new THREE.Vector4(1, 1, 1, 1)] } },
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  scene.add(points);

  // pools of lamplight washed down the wall under each tower lamp and gate
  const poolTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d'); const id = x.createImageData(64, 128);
    for (let py = 0; py < 128; py++) for (let px = 0; px < 64; px++) {
      const dx = (px - 31.5) / 32, dy = py / 128;
      const spread = 0.25 + dy * 0.55;
      let a = Math.exp(-Math.pow(dx / spread, 2) * 2.2) * Math.pow(1 - dy, 1.6) * (0.35 + 0.65 * Math.exp(-dy * 3));
      a *= Math.min(1, (1 - Math.abs(dx)) * 4);
      const k = (py * 64 + px) * 4;
      id.data[k] = 255; id.data[k + 1] = 150 + 60 * (1 - dy); id.data[k + 2] = 80; id.data[k + 3] = Math.round(a * 255);
    }
    x.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const pools = [];
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 });
  const poolG = new THREE.PlaneGeometry(1, 1); poolG.translate(0, -0.5, 0);
  const poolSpots = [];
  for (let i = 0; i < 7; i++) {
    const h = T[i] - baseOf(i);
    city.rings[i].towerAngles.forEach((a, k) => {
      if (k % 2) return;
      // on the wall face beside the tower, both sides
      for (const da of [-3.6 / R[i], 3.6 / R[i]]) poolSpots.push({ p: polar(R[i] + 0.45, a + da, T[i] + 0.3), a: a + da, w: 6, h: h * 0.85, i });
    });
    const a0 = GATE_A[i];
    for (const sx of [-1, 1]) { const aa = a0 + sx * (GATE_W / 2 + 2.5) / R[i]; poolSpots.push({ p: polar(R[i] - THICK / 2 + 3.75, aa, T[i] + 3.3), a: a0, w: 9, h: T[i] - baseOf(i) + 2, i }); }
  }
  const poolMesh = new THREE.InstancedMesh(poolG, poolMat, poolSpots.length);
  poolSpots.forEach((ps, k) => poolMesh.setMatrixAt(k, new THREE.Matrix4().compose(ps.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ps.a, 0)), new THREE.Vector3(ps.w, ps.h, 1))));
  poolMesh.frustumCulled = false;
  scene.add(poolMesh);

  // a handful of real lights, moved to wherever the camera is
  const lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa860, 0, 60, 1.6); scene.add(l); return l; });

  return {
    points, poolMesh, mat, poolMat, lights,
    set(on) { mat.uniforms.uOn.value = on; poolMat.opacity = on * 0.75; lights.forEach((l) => (l.visible = on > 0.01)); },
    setLit(i, v) { const arr = mat.uniforms.uLit.value; arr[i >> 2].setComponent(i & 3, v); },
    update(t, h) { mat.uniforms.uTime.value = t; mat.uniforms.uScale.value = h * 0.9; },
  };
}
