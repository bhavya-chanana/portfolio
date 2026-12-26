import * as THREE from 'three';
import { brickMaterial, canvasTexture, makeMask } from './bricks.js';
import { rng, clamp } from './util.js';

const PX = 4; // canvas pixels per brick

function cv(cols, rows) {
  const c = document.createElement('canvas'); c.width = cols * PX; c.height = rows * PX;
  return [c, c.getContext('2d'), c.width, c.height];
}

function curvedPanel(geo, mat) {
  const { r, a0, a1, y0, y1 } = geo;
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, 48, 1, true, a0, a1 - a0);
  const m = new THREE.Mesh(g, mat);
  m.position.y = (y0 + y1) / 2;
  m.receiveShadow = true;
  return m;
}

function frame(g, W, H, col, col2) {
  // a border two bricks wide, alternating glaze
  const bw = PX * 2, bh = PX * 2;
  g.fillStyle = col; g.fillRect(0, 0, W, bh); g.fillRect(0, H - bh, W, bh); g.fillRect(0, 0, bw, H); g.fillRect(W - bw, 0, bw, H);
  g.fillStyle = col2;
  for (let x = 0; x < W; x += PX * 4) { g.fillRect(x, PX * 0.5, PX * 2, PX); g.fillRect(x + PX * 2, H - PX * 1.5, PX * 2, PX); }
}

// ---------------- fire: a calm picture with the heat view underneath ----------------
function drawFire(cols, rows, mode) {
  const [c, g, W, H] = cv(cols, rows);
  const r = rng(12);
  const hor = 0.56;
  const treeY = (x) => H * (0.5 + 0.035 * Math.sin(x * 0.05) + 0.025 * Math.sin(x * 0.13 + 1) + (r() - 0.5) * 0.004);
  const fx = W * 0.69, fy = H * 0.6;
  if (mode === 'rgb') {
    let gr = g.createLinearGradient(0, 0, 0, H * hor);
    gr.addColorStop(0, '#5f7391'); gr.addColorStop(0.65, '#b9a58f'); gr.addColorStop(1, '#e0b88a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H * hor);
    g.fillStyle = '#7c7d84'; g.beginPath(); g.moveTo(0, H * 0.5);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, H * (0.47 + 0.03 * Math.sin(x * 0.012 + 2)));
    g.lineTo(W, H * hor); g.lineTo(0, H * hor); g.fill();
  } else {
    let gr = g.createLinearGradient(0, 0, 0, H * hor);
    gr.addColorStop(0, '#07021a'); gr.addColorStop(1, '#1c0838');
    g.fillStyle = gr; g.fillRect(0, 0, W, H * hor);
    g.fillStyle = '#25094a'; g.beginPath(); g.moveTo(0, H * 0.5);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, H * (0.47 + 0.03 * Math.sin(x * 0.012 + 2)));
    g.lineTo(W, H * hor); g.lineTo(0, H * hor); g.fill();
  }
  // field
  const gr2 = g.createLinearGradient(0, H * hor, 0, H);
  if (mode === 'rgb') { gr2.addColorStop(0, '#a38d58'); gr2.addColorStop(1, '#7d6538'); }
  else { gr2.addColorStop(0, '#3a1158'); gr2.addColorStop(1, '#561a66'); }
  g.fillStyle = gr2; g.fillRect(0, H * hor, W, H * (1 - hor));
  // trees
  g.fillStyle = mode === 'rgb' ? '#2f3a28' : '#2c0c52';
  g.beginPath(); g.moveTo(W * 0.36, H * hor);
  for (let x = W * 0.36; x <= W; x += 3) g.lineTo(x, treeY(x));
  g.lineTo(W, H * hor); g.fill();
  // shed
  const sx = W * 0.08, sw = W * 0.24, sy = H * 0.47, sh = H * 0.2;
  g.fillStyle = mode === 'rgb' ? '#8f7f68' : '#5a1766'; g.fillRect(sx, sy, sw, sh);
  g.fillStyle = mode === 'rgb' ? '#4d3f33' : '#8f2a6a';
  g.beginPath(); g.moveTo(sx - W * 0.015, sy); g.lineTo(sx + sw / 2, sy - H * 0.09); g.lineTo(sx + sw + W * 0.015, sy); g.fill();
  g.fillStyle = mode === 'rgb' ? '#2b241f' : '#3a0f55'; g.fillRect(sx + sw * 0.4, sy + sh * 0.35, sw * 0.22, sh * 0.65);
  // fence posts
  g.fillStyle = mode === 'rgb' ? '#5b4a35' : '#4a1460';
  for (let x = W * 0.02; x < W; x += W * 0.06) g.fillRect(x, H * 0.74, W * 0.008, H * 0.06);
  g.fillRect(0, H * 0.755, W, H * 0.008);
  // grass strokes
  g.globalAlpha = 0.25;
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = H * (0.62 + r() * 0.38);
    g.fillStyle = mode === 'rgb' ? (r() < 0.5 ? '#c4ab70' : '#5f4b2a') : (r() < 0.5 ? '#6a2070' : '#2e0b4a');
    g.fillRect(x, y, 1.5, 3 + r() * 6);
  }
  g.globalAlpha = 1;
  if (mode === 'rgb') {
    // the haze you would not notice
    for (let i = 0; i < 9; i++) {
      const t = i / 8; const px = fx + Math.sin(t * 3) * W * 0.03 + t * W * 0.05, py = fy - t * H * 0.42;
      const rg = g.createRadialGradient(px, py, 0, px, py, W * (0.04 + t * 0.07));
      rg.addColorStop(0, 'rgba(176,170,165,0.16)'); rg.addColorStop(1, 'rgba(176,170,165,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const t = i / 9; const px = fx + Math.sin(t * 3) * W * 0.03 + t * W * 0.05, py = fy - t * H * 0.42;
      const rg = g.createRadialGradient(px, py, 0, px, py, W * (0.05 + t * 0.08));
      rg.addColorStop(0, `rgba(${230 - t * 90},${80 - t * 50},${40 + t * 40},${0.55 - t * 0.35})`); rg.addColorStop(1, 'rgba(120,20,80,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    }
    const hot = g.createRadialGradient(fx, fy, 0, fx, fy, W * 0.085);
    hot.addColorStop(0, '#ffffff'); hot.addColorStop(0.22, '#fff27a'); hot.addColorStop(0.5, '#ff9a1f'); hot.addColorStop(0.8, '#d22a2a'); hot.addColorStop(1, 'rgba(160,20,90,0)');
    g.fillStyle = hot; g.fillRect(0, 0, W, H);
    // the shed roof, warm from the day
  }
  frame(g, W, H, mode === 'rgb' ? '#c79a3c' : '#c79a3c', '#f1dca0');
  return c;
}

function drawCam(cols, rows) {
  const [c, g, W, H] = cv(cols, rows);
  const fx = W * 0.69, fy = H * 0.58;
  const blob = (x, y, rx, ry, a) => {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    rg.addColorStop(0, `rgba(230,30,20,${a})`); rg.addColorStop(0.3, `rgba(250,200,30,${a * 0.9})`); rg.addColorStop(0.6, `rgba(60,200,120,${a * 0.75})`); rg.addColorStop(0.85, `rgba(40,80,220,${a * 0.6})`); rg.addColorStop(1, 'rgba(40,80,220,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore();
  };
  blob(fx, fy, W * 0.16, H * 0.2, 0.95);
  blob(fx + W * 0.04, fy - H * 0.25, W * 0.12, H * 0.16, 0.6);
  return c;
}

export function firePanel(geo, slot, opts) {
  const { cols, rows } = geo;
  const A = canvasTexture(drawFire(cols, rows, 'rgb'));
  const B = canvasTexture(drawFire(cols, rows, 'heat'));
  const C = canvasTexture(drawCam(cols, rows));
  const mask = makeMask(cols, rows, 0);
  const mat = brickMaterial({ A, B, C, mask: mask.tex, cols, rows, mortar: 0x1a1614, gloss: 0.24 });
  const mesh = curvedPanel(geo, mat);
  let camOn = 0, camT = 0, revealed = 0;
  const total = mask.w * mask.h;
  function paint(u, v, rad) {
    // u,v in 0..1 panel space (v down)
    const row0 = Math.floor((1 - v) * rows);
    const rr = Math.ceil(rad * rows) + 1;
    for (let row = Math.max(0, row0 - rr); row < Math.min(rows, row0 + rr + 1); row++) {
      for (let cx = 0; cx <= cols; cx++) {
        const [cu, cvv] = mask.centre(cx, row);
        const dx = (cu - u) * (cols / rows) * (geo.aspect || 1), dy = cvv - (1 - v);
        const d = Math.hypot(dx * (rows / cols) / (geo.aspect || 1) * (cols / rows), dy);
        const dd = Math.hypot((cu - u) * geo.aspect, cvv - (1 - v));
        if (dd < rad) {
          const i = row * mask.w + cx;
          if (mask.target[i] < 1) { mask.set(i, 1, (dd / rad) * 0.08); revealed++; }
        }
      }
    }
  }
  const onMove = (e) => {
    const rect = slot.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width, v = (e.clientY - rect.top) / rect.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    if (e.pointerType === 'mouse' || e.buttons || e.type === 'pointerdown') {
      // coalesced points keep fast strokes continuous
      const pts = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const p of (pts.length ? pts : [e])) {
        const uu = (p.clientX - rect.left) / rect.width, vv = (p.clientY - rect.top) / rect.height;
        paint(uu, vv, opts.phone ? 0.1 : 0.075);
      }
      opts.onTouch && opts.onTouch();
    }
  };
  slot.addEventListener('pointermove', onMove);
  slot.addEventListener('pointerdown', onMove);
  const sweep = () => {
    // reveal everything in a sweep from the fire outward
    for (let row = 0; row < rows; row++) for (let cx = 0; cx <= cols; cx++) {
      const [cu, cvv] = mask.centre(cx, row);
      const d = Math.hypot((cu - 0.69) * geo.aspect, cvv - 0.4);
      mask.set(row * mask.w + cx, 1, opts.reduce ? 0 : d * 0.9);
    }
    if (opts.reduce) mask.snap();
  };
  return {
    meshes: [mesh], mat,
    sweep,
    toggleCam(on) { camOn = on ? 1 : 0; if (on && opts.reduce) camT = 1; },
    frac() { let s = 0; for (let i = 0; i < total; i++) s += mask.target[i]; return s / total; },
    update(dt) {
      mask.step(dt, 6);
      camT += (camOn - camT) * (opts.reduce ? 1 : 1 - Math.exp(-dt * 8));
      mat.userData.u.uCMix.value = camT * 0.85;
    },
    dispose() { slot.removeEventListener('pointermove', onMove); slot.removeEventListener('pointerdown', onMove); [A, B, C, mask.tex].forEach((t) => t.dispose()); mesh.geometry.dispose(); mat.dispose(); },
  };
}

// ---------------- roster: five players step out of the purple wall ----------------
const ROLE_COL = { Duelist: '#f0c75e', Initiator: '#9fe0d0', Controller: '#e9e2ff', Sentinel: '#ffb08a' };
function drawFigure(cols, rows, role, seed) {
  const [c, g, W, H] = cv(cols, rows);
  g.fillStyle = '#3e1236'; g.fillRect(0, 0, W, H);
  const r = rng(seed);
  // ground line of glazed blue
  g.fillStyle = '#2b62a8'; g.fillRect(0, H * 0.9, W, H * 0.1);
  const col = ROLE_COL[role] || '#f3e3b0';
  // a standing figure in profile-free silhouette: head, shoulders, robe
  g.fillStyle = '#f3e3c4';
  g.beginPath(); g.arc(W * 0.5, H * 0.17, W * 0.14, 0, Math.PI * 2); g.fill();
  g.fillStyle = col;
  g.beginPath(); g.moveTo(W * 0.24, H * 0.32); g.lineTo(W * 0.76, H * 0.32); g.lineTo(W * 0.84, H * 0.9); g.lineTo(W * 0.16, H * 0.9); g.fill();
  // role mark on the chest
  g.fillStyle = '#3e1236'; g.strokeStyle = '#3e1236'; g.lineWidth = PX * 1.1;
  const cx = W * 0.5, cy = H * 0.5, s = W * 0.17;
  g.beginPath();
  if (role === 'Duelist') { g.moveTo(cx - s, cy - s); g.lineTo(cx + s, cy + s); g.moveTo(cx + s, cy - s); g.lineTo(cx - s, cy + s); g.stroke(); }
  else if (role === 'Initiator') { g.moveTo(cx - s, cy + s * 0.6); g.lineTo(cx, cy - s * 0.6); g.lineTo(cx + s, cy + s * 0.6); g.stroke(); }
  else if (role === 'Controller') { g.arc(cx, cy, s * 0.9, 0, Math.PI * 2); g.stroke(); }
  else { g.moveTo(cx - s, cy - s * 0.8); g.lineTo(cx + s, cy - s * 0.8); g.lineTo(cx + s * 0.8, cy + s * 0.3); g.lineTo(cx, cy + s); g.lineTo(cx - s * 0.8, cy + s * 0.3); g.closePath(); g.fill(); }
  g.strokeStyle = '#c79a3c'; g.lineWidth = PX * 2; g.strokeRect(PX, PX, W - PX * 2, H - PX * 2);
  return c;
}

export const ROSTERS = {
  push: [
    ['Kestrel', 'Duelist', 'Wins the most opening duels in the pool, so goes in first.'],
    ['Mango', 'Duelist', 'Second in; trades Kestrel within two seconds most rounds.'],
    ['Sable', 'Initiator', 'Flashes for the entry: the highest assist count in the pool.'],
    ['Pilot', 'Controller', 'Smokes quickly, so the push never waits.'],
    ['Ivy', 'Sentinel', 'Holds the flank so the other four can go.'],
  ],
  even: [
    ['Kestrel', 'Duelist', 'Best aim in the pool; one duelist is enough with a steady four.'],
    ['Sable', 'Initiator', 'Scouts before every take.'],
    ['Juno', 'Initiator', 'A second set of utility that fits Sable\u2019s timings.'],
    ['Pilot', 'Controller', 'Saves smokes for retakes.'],
    ['Ivy', 'Sentinel', 'Holds a site alone, which frees one player to rotate.'],
  ],
  loose: [
    ['Kestrel', 'Duelist', 'Locked in first.'],
    ['Mango', 'Duelist', 'Also locked in first.'],
    ['Sable', 'Duelist', 'Swapped off Initiator when nobody was looking.'],
    ['Pilot', 'Duelist', 'Says smokes are for other people.'],
    ['Ivy', 'Duelist', 'Wants to entry too.'],
  ],
  slow: [
    ['Orbit', 'Controller', 'Long smokes for slow defaults.'],
    ['Juno', 'Initiator', 'Clears corners with a drone so nobody walks in blind.'],
    ['Ivy', 'Sentinel', 'Anchors a site; fewest deaths per round in the pool.'],
    ['Basil', 'Sentinel', 'A second anchor for rounds spent waiting.'],
    ['Mango', 'Duelist', 'Plays the lurk and takes late fights.'],
  ],
};

const _ax = new THREE.Vector3(), _c = new THREE.Vector3(), _rc = new THREE.Vector3();
export function rosterPanel(geo, slot, opts) {
  // five separate tiles; each can step out of the wall
  const n = 5;
  const tiles = [];
  const gap = 0.09; // of width, between tiles
  const tw = (1 - gap * (n - 1) - 0.04) / n;
  const tcols = Math.max(10, Math.round(geo.cols * tw * 1.9)), trows = Math.max(16, Math.round(geo.rows * 0.92 * 1.9));
  for (let k = 0; k < n; k++) {
    const u0 = 0.02 + k * (tw + gap);
    const a0 = geo.a0 + (geo.a1 - geo.a0) * u0, a1 = a0 + (geo.a1 - geo.a0) * tw;
    const y0 = geo.y0 + (geo.y1 - geo.y0) * 0.04, y1 = geo.y1 - (geo.y1 - geo.y0) * 0.04;
    const A = canvasTexture(drawFigure(tcols, trows, 'Duelist', k));
    const mask = makeMask(tcols, trows, 0);
    const mat = brickMaterial({ A, B: A, mask: mask.tex, cols: tcols, rows: trows, mortar: 0x2a0f26, gloss: 0.28 });
    // a slab with depth so it can step out and cast a shadow
    const depth = 0.55;
    const g = new THREE.CylinderGeometry(geo.r, geo.r, y1 - y0, 12, 1, true, a0, a1 - a0);
    const face = new THREE.Mesh(g, mat); face.castShadow = true; face.receiveShadow = true;
    const am = (a0 + a1) / 2;
    const sideG = new THREE.BoxGeometry(geo.r * (a1 - a0) * 0.98, y1 - y0, depth);
    const side = new THREE.Mesh(sideG, new THREE.MeshStandardMaterial({ color: 0x5a2350, roughness: 0.8 }));
    side.position.set(Math.sin(am) * (geo.r - depth / 2 - 0.03), 0, Math.cos(am) * (geo.r - depth / 2 - 0.03));
    side.rotation.y = am; side.castShadow = true;
    const grp = new THREE.Group(); grp.add(face, side); grp.position.y = (y0 + y1) / 2;
    const tileY = (y0 + y1) / 2;
    // the niche behind it
    const niche = new THREE.Mesh(new THREE.PlaneGeometry(geo.r * (a1 - a0) * 1.04, (y1 - y0) * 1.03), new THREE.MeshStandardMaterial({ color: 0x1e0a1a, roughness: 1 }));
    niche.position.set(Math.sin(am) * (geo.r - 0.1), (y0 + y1) / 2, Math.cos(am) * (geo.r - 0.1)); niche.rotation.y = am;
    tiles.push({ grp, niche, mat, A, mask, cols: tcols, rows: trows, am, out: 0, outV: 0, target: 0, delay: 0, role: null, y: tileY });
  }
  let style = null;
  function setStyle(s) {
    style = s;
    const list = ROSTERS[s];
    tiles.forEach((t, k) => {
      t.target = -0.06; t.delay = 0;
      t.pending = list[k];
      t.swapAt = opts.reduce ? 0 : 0.22 + k * 0.02;
      t.outDelay = opts.reduce ? 0 : 0.35 + k * 0.12;
    });
  }
  return {
    meshes: tiles.flatMap((t) => [t.grp, t.niche]),
    setStyle,
    get style() { return style; },
    update(dt) {
      tiles.forEach((t, k) => {
        if (t.pending) {
          t.swapAt -= dt;
          if (t.swapAt <= 0) {
            const [, role] = t.pending;
            if (t.role !== role) {
              const c = drawFigure(t.cols, t.rows, role, k);
              t.A.image = c; t.A.needsUpdate = true; t.role = role;
            }
            t.pending = null; t.target = style === 'loose' ? 0.35 + ((k * 7) % 5) * 0.3 : 1.1; t.delay = t.outDelay;
            t.tilt = style === 'loose' ? ((k % 2 ? 1 : -1) * (0.05 + 0.03 * k)) : 0;
          }
        }
        if (t.delay > 0) { t.delay -= dt; return; }
        if (opts.reduce) { t.out = t.target; }
        else {
          // a spring with a little bounce
          const k1 = 120, c1 = 16;
          for (let left = dt; left > 1e-6; left -= 1 / 120) {
            const h = Math.min(left, 1 / 120);
            t.outV += (k1 * (t.target - t.out) - c1 * t.outV) * h;
            t.out += t.outV * h;
          }
        }
        const o = Math.max(-0.06, t.out);
        t.lean = (t.lean || 0) + ((t.tilt || 0) - (t.lean || 0)) * (opts.reduce ? 1 : 1 - Math.exp(-dt * 6));
        // lean about the tile's own centre, along the line out of the wall
        const axis = _ax.set(Math.sin(t.am), 0, Math.cos(t.am));
        t.grp.quaternion.setFromAxisAngle(axis, t.lean);
        const c = _c.copy(axis).multiplyScalar(geo.r);
        const rc = _rc.copy(c).applyQuaternion(t.grp.quaternion);
        t.grp.position.set(axis.x * o + c.x - rc.x, t.y + c.y - rc.y, axis.z * o + c.z - rc.z);
      });
    },
    dispose() { tiles.forEach((t) => { t.A.dispose(); t.mat.dispose(); t.mask.tex.dispose(); }); },
  };
}

// ---------------- soil: drop a reading on the plot, the plot grows what to plant ----------------
export const SOILS = [
  { soil: '#5a3b26', wet: true, crop: 'Rice (paddy)', why: 'It takes acidic, waterlogged ground.', fert: 'Urea in three split doses', fertWhy: 'and a little lime to lift the pH.', next: 'Green gram', nextWhy: 'to put nitrogen back.', plant: 'rice' },
  { soil: '#b0895a', wet: false, crop: 'Pearl millet (bajra)', why: 'It copes with dry, alkaline soil.', fert: 'Single superphosphate at sowing', fertWhy: 'and gypsum for the alkalinity.', next: 'Chickpea', nextWhy: 'a pulse that fixes nitrogen.', plant: 'millet' },
  { soil: '#7a5536', wet: false, crop: 'Maize', why: 'The soil is balanced and holds water.', fert: 'NPK 10:26:26 at sowing', fertWhy: 'then urea at knee height.', next: 'Soybean', nextWhy: 'to rest the soil.', plant: 'maize' },
];
function drawPlot(cols, rows, soilIdx, withCrop) {
  const [c, g, W, H] = cv(cols, rows);
  const r = rng(40 + soilIdx * 3 + (withCrop ? 1 : 0));
  const S = soilIdx == null ? { soil: '#6b4a30' } : SOILS[soilIdx];
  g.fillStyle = S.soil; g.fillRect(0, 0, W, H);
  // furrows
  const nRows = 9;
  for (let i = 0; i < nRows; i++) {
    const y = ((i + 0.5) / nRows) * H;
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y - PX * 0.6, W, PX * 1.2);
    g.fillStyle = 'rgba(255,230,190,0.08)'; g.fillRect(0, y + PX * 1.5, W, PX * 0.8);
  }
  if (S.wet) { g.fillStyle = 'rgba(120,170,200,0.28)'; for (let i = 0; i < nRows; i++) g.fillRect(0, ((i + 0.5) / nRows) * H - PX * 0.5, W, PX); }
  if (withCrop) {
    const p = S.plant;
    for (let i = 0; i < nRows; i++) {
      const y = ((i + 0.5) / nRows) * H;
      for (let x = PX * 2; x < W - PX * 2; x += PX * (p === 'maize' ? 3 : 1.6)) {
        if (p === 'rice') { g.fillStyle = r() < 0.5 ? '#7fd35a' : '#5ab445'; g.fillRect(x, y - PX * 1.6, PX * 1.2, PX * 2.8); }
        else if (p === 'millet') { g.fillStyle = '#8a9a4a'; g.fillRect(x, y - PX * 1.4, PX, PX * 2.4); g.fillStyle = '#d8c070'; g.fillRect(x, y - PX * 1.8, PX, PX * 0.9); }
        else { g.fillStyle = r() < 0.6 ? '#2f7a34' : '#3f9a3c'; g.fillRect(x - PX * 0.6, y - PX * 2, PX * 2.2, PX * 3.6); }
      }
    }
  }
  frame(g, W, H, '#c79a3c', '#f1dca0');
  return c;
}
export function soilPanel(geo, slot, opts) {
  const { cols, rows } = geo;
  const A = canvasTexture(drawPlot(cols, rows, null, false));
  const B = canvasTexture(drawPlot(cols, rows, 0, true));
  const mask = makeMask(cols, rows, 0);
  const mat = brickMaterial({ A, B, mask: mask.tex, cols, rows, mortar: 0x1b2433, gloss: 0.32 });
  const mesh = curvedPanel(geo, mat);
  let current = null;
  function drop(i) {
    current = i;
    // bare soil of this reading first, then the crop grows in from the bottom row up
    A.image = drawPlot(cols, rows, i, false); A.needsUpdate = true;
    B.image = drawPlot(cols, rows, i, true); B.needsUpdate = true;
    for (let row = 0; row < rows; row++) for (let cx = 0; cx <= cols; cx++) {
      const idx = row * mask.w + cx;
      mask.cur[idx] = 0; mask.target[idx] = 0;
      mask.set(idx, 1, opts.reduce ? 0 : 0.2 + row * 0.016 + (cx / cols) * 0.1);
    }
    if (opts.reduce) mask.snap(); else mask.step(0);
  }
  return { meshes: [mesh], drop, get current() { return current; }, update(dt) { mask.step(dt, 4); }, dispose() { A.dispose(); B.dispose(); mask.tex.dispose(); mat.dispose(); } };
}

// ---------------- pulse: hold to trace a sample wave ----------------
export function pulseWave(t) {
  // a made-up PPG-like shape, one beat per unit
  const p = t - Math.floor(t);
  const sys = Math.exp(-Math.pow((p - 0.17) / 0.07, 2));
  const dia = 0.42 * Math.exp(-Math.pow((p - 0.43) / 0.09, 2));
  const notch = -0.08 * Math.exp(-Math.pow((p - 0.33) / 0.03, 2));
  return sys + dia + notch;
}
function drawPulse(cols, rows, lit) {
  const [c, g, W, H] = cv(cols, rows);
  g.fillStyle = lit ? '#3a1a0c' : '#2c1409'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,200,140,0.07)';
  for (let x = 0; x < W; x += PX * 6) g.fillRect(x, 0, PX * 0.5, H);
  for (let y = 0; y < H; y += PX * 5) g.fillRect(0, y, W, PX * 0.5);
  {
    g.strokeStyle = lit ? '#ffe2b0' : 'rgba(255,214,160,0.22)'; g.lineWidth = PX * 2.4; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    const beats = 3.4;
    for (let x = PX * 2; x <= W - PX * 2; x += 2) {
      const t = (x / W) * beats + 0.62;
      const y = H * 0.8 - pulseWave(t) * H * 0.56;
      if (x === PX * 2) g.moveTo(x, y); else g.lineTo(x, y);
    }
    if (!lit) g.setLineDash([PX * 1.2, PX * 2]);
    g.stroke();
    g.setLineDash([]);
  }
  frame(g, W, H, '#c79a3c', '#f1dca0');
  return c;
}
export function pulsePanel(geo, slot, opts) {
  const { cols, rows } = geo;
  const A = canvasTexture(drawPulse(cols, rows, false));
  const B = canvasTexture(drawPulse(cols, rows, true));
  const mask = makeMask(cols, rows, 0);
  const mat = brickMaterial({ A, B, mask: mask.tex, cols, rows, mortar: 0x1d0e07, gloss: 0.26 });
  const mesh = curvedPanel(geo, mat);
  let holding = false, progress = 0;
  return {
    meshes: [mesh],
    hold(on) { holding = on; },
    get progress() { return progress; },
    update(dt) {
      if (holding && progress < 1) {
        progress = Math.min(1, progress + dt / 2.6);
        const xMax = progress * (cols + 1);
        for (let row = 0; row < rows; row++) for (let cx = 0; cx <= Math.min(cols, Math.ceil(xMax)); cx++) {
          const i = row * mask.w + cx;
          if (cx <= xMax) mask.set(i, 1, 0);
        }
      }
      mask.step(dt, 9);
    },
    dispose() { A.dispose(); B.dispose(); mask.tex.dispose(); mat.dispose(); },
  };
}
