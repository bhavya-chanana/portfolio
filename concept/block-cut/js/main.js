import { Stone, TILE_H } from './stone.js';
import { Raster } from './raster.js';
import { pageRect, teamReliefRects, STUDY, studyFrame } from './painters.js';
import { initDemos } from './demos.js';
import { initExtras } from './extras.js';

const root = document.documentElement;
const canvas = document.getElementById('stone');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const params = new URLSearchParams(location.search);

let stone;
try { stone = new Stone(canvas); } catch (e) { console.warn('stone off:', e.message); }

// a seeded random so the auto-carve looks the same on every visit
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

const S = {
  viewW: 0, viewH: 0, pageW: 0, pageH: 0, scale: 1, dpr: 1,
  scroll: 0, lastScroll: -1, time: 0,
  night: root.dataset.light === 'night' ? 1 : 0, nightTarget: root.dataset.light === 'night' ? 1 : 0,
  px: 0.12, py: 0.3, spx: 0.12, spy: 0.3, sun: [-0.7, -0.45, 0.55], flame: [300, 400, 64], flameS: [300, 400],
  pointerSeen: false, dirty: true, blocks: [], jobs: [], regions: [], hover: [0, 0, 0, 0],
  damage: [0, 0, 0, 0], patch: [0, 0, 0, 0], shade: [-1e5, -1e5 + 1, -1e5, -1e5 + 1], edgeTop: 30, ground: 1e9,
  figRect: new Float32Array(8), figUV: new Float32Array([0, 0, .5, 1, .5, 0, .5, 1]), figAmt: new Float32Array([1, 1]),
  reg: new Float32Array(80), regP: new Float32Array(80), regN: 0,
  dust: 0, flicker: 1, steps: 10, quality: 1,
  tileDirty: new Set(), needMeasure: false,
};
window.__S = S;

const raster = new Raster();
window.__raster = raster;
const parts = { chips: [], dust: [], motes: [], buf: new Float32Array(1024 * 8) };

function setLightLabel() {
  const b = document.getElementById('light');
  const night = root.dataset.light === 'night';
  b.querySelector('.light-text').textContent = night ? 'Morning' : 'Night';
  b.setAttribute('aria-label', night ? 'Switch to morning light' : 'Switch to night light');
}

if (!stone) {
  setLightLabel();
  document.getElementById('light').addEventListener('click', () => {
    root.dataset.light = root.dataset.light === 'night' ? 'day' : 'night';
    try { localStorage.setItem('bc-light', root.dataset.light); } catch (e) {}
    setLightLabel();
  });
  initDemos({ invalidate() {}, reduce, S });
  initExtras({ S, stone: null, reduce, spawnDust() {} });
} else {
  boot();
}

async function boot() {
  root.classList.add('gl');
  try { if (localStorage.getItem('bc-cut')) document.querySelector('.hint')?.remove(); } catch (e) {}
  setLightLabel();
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('600 100px "Inter Tight"'), document.fonts.load('500 30px "Inter Tight"'),
        document.fonts.load('400 16px "Inter"'), document.fonts.load('500 16px "Inter"'), document.fonts.load('600 16px "Inter"'),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (e) {}
  const api = { invalidate, reduce, S, raster, spawnBurst, spawnDust, setPhotos: (c) => stone.setPhotos(c) };
  S.demos = initDemos(api);
  S.extras = initExtras({ ...api, stone });
  await Promise.race([Promise.all([S.extras.ready, S.demos.ready]), new Promise((r) => setTimeout(r, 3000))]);
  layout(true);
  addInput();
  requestAnimationFrame(frame);
  document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { S.needMeasure = true; S.tileDirty.add('all'); });
}

function invalidate(el) {
  // a part of the page changed its text: cut it again
  S.needMeasure = true;
  if (!el) { S.tileDirty.add('all'); return; }
  const r = pageRect(el);
  for (let k = Math.floor((r.y - 80) / TILE_H); k <= Math.floor((r.y + r.h + 80) / TILE_H); k++) S.tileDirty.add(k);
  S.dirty = true;
}

function viewSize() {
  return { w: canvas.clientWidth || innerWidth, h: canvas.clientHeight || innerHeight };
}

function layout(first) {
  const v = viewSize();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  const phone = v.w < 700;
  S.dpr = dpr;
  S.steps = phone ? 10 : 13;
  const widthChanged = v.w !== S.viewW;
  S.viewW = v.w; S.viewH = v.h;
  S.scale = dpr * (phone ? 0.86 : 1) * S.quality;
  if (params.has('scale')) S.scale = parseFloat(params.get('scale'));
  stone.resize(v.w, v.h, S.scale);
  if (!first && !widthChanged && Math.abs(document.documentElement.scrollHeight - S.pageH) < 2) { S.dirty = true; return; }
  S.pageW = document.documentElement.clientWidth;
  S.pageH = document.documentElement.scrollHeight;
  const ts = Math.min(phone ? 2 : 1.5, Math.max(1.25, dpr));
  stone.setPage(S.pageW, S.pageH, ts);
  S.tileScale = ts;
  measure();
  if (first || widthChanged) planCarve(first);
  S.dirty = true;
}

function measure() {
  raster.measure();
  S.edgeTop = S.viewW < 700 ? 22 : 30;
  S.extras && S.extras.layout();
  S.extras && S.extras.addItems(raster);
  S.blocks = raster.blocks;
  const hero = document.querySelector('.hero');
  const hr = pageRect(hero);
  const phone = S.viewW < 700;
  S.edgeTop = phone ? 22 : 30;
  S.damage = phone ? [S.pageW * 0.5, hr.y + S.viewH * 0.5, S.pageW * 0.56, S.viewH * 0.22] : [S.pageW * 0.66, hr.y + S.viewH * 0.5, S.pageW * 0.3, S.viewH * 0.34];
  if (document.body.classList.contains('broken')) S.damage = [0, 0, 0, 0];
  S.ground = S.pageH - (phone ? 120 : 132);
  // one long shadow across the opening, from a wall out of sight; the rest of the face is in the sun
  const dn = [0.502, 0.865];
  const uA = dn[0] * S.pageW * 0.52 + dn[1] * S.viewH * 0.36;
  S.shade = phone ? [uA + 160, uA + 160 + Math.max(420, S.viewH * 0.5), -1e5, -1e5 + 1] : [uA, uA + Math.max(700, S.viewH * 0.85), -1e5, -1e5 + 1];
  S.extras && S.extras.layout();
  S.demos && S.demos.layout();
  stone.dropTiles();
  S.tileDirty.clear();
  S.needMeasure = false;
}

// ---------- carving by itself, as the page scrolls ----------
function planCarve(first) {
  const R = rng(1501);
  const jobs = [];
  const all = reduce.matches || params.has('carved');
  // what each block asks to have cut: the lines of its text, or the whole panel
  const areas = S.blocks.map(() => []);
  for (const it of raster.items) {
    if (it.b === undefined || S.blocks[it.b].panel) continue;
    const list = areas[it.b];
    const h = it.k === 't' ? it.size * 1.25 : it.h;
    const cy = it.y + it.h / 2;
    let line = list.find((l) => Math.abs(l.cy - cy) < h * 0.45);
    if (!line) { line = { cy, x0: it.x, x1: it.x + it.w, y0: it.y, y1: it.y + it.h, s: h }; list.push(line); }
    line.x0 = Math.min(line.x0, it.x); line.x1 = Math.max(line.x1, it.x + it.w);
    line.y0 = Math.min(line.y0, it.y); line.y1 = Math.max(line.y1, it.y + it.h);
  }
  S.blocks.forEach((b, bi) => {
    if (b.el.dataset.chalk !== undefined) {
      const rows = [];
      if (b.el.dataset.figure) {
        // the face is already being freed from the stone
        const f = studyFrame(b.el), pts = STUDY.begun;
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = f.x + pts[i][0] * f.s, ay = f.y + pts[i][1] * f.s, bx = f.x + pts[i + 1][0] * f.s, by = f.y + pts[i + 1][1] * f.s;
          const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax), n = Math.max(1, Math.round(len / 9));
          const st = [];
          for (let k = 0; k < n; k++) {
            const t = k / n;
            st.push(ax + (bx - ax) * t + (R() - .5) * 3, ay + (by - ay) * t + (R() - .5) * 3, ang + (R() - .5) * .3, 20 + R() * 8, 11 + R() * 5, 0.55 + R() * 0.2, 0.42 + R() * 0.12, R());
          }
          rows.push({ y: Math.min(ay, by), st });
        }
        rows.sort((p, q) => p.y - q.y);
      }
      jobs.push({ rows, next: 0, hero: false });
      return;
    }
    const isFig = !!b.el.dataset.figure;
    let rects;
    if (b.panel || !areas[bi].length) rects = [{ x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h, px: isFig ? 0 : 14, py: isFig ? 0 : 14 }];
    else rects = areas[bi].map((l) => ({ x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, px: Math.max(14, l.s * 0.5), py: Math.max(8, l.s * 0.22) }));
    const base = (R() - 0.5) * 0.3 + (bi % 2 ? 0.55 : -0.55);
    const rows = [];
    const gap = isFig ? 12 : 8;
    for (const a of rects) {
      // the worked zone: finished at the words, rougher and shallower toward the untouched stone
      const M = isFig ? 0 : (S.viewW < 700 ? 16 : 30);
      const x0 = a.x0 - a.px - M, x1 = a.x1 + a.px + M, y0 = a.y0 - a.py - M * 0.7, y1 = a.y1 + a.py + M * 0.7;
      const ix0 = a.x0 - a.px * 0.8, ix1 = a.x1 + a.px * 0.8, iy0 = a.y0 - a.py * 0.8, iy1 = a.y1 + a.py * 0.8;
      const span = Math.max(12, a.px * 0.3 + M);
      for (let y = y0; y <= y1; y += gap) {
        const ang = base + (R() - 0.5) * 0.25;
        const st = [];
        for (let x = x0 + R() * 8; x <= x1; x += 12) {
          const dx = Math.max(ix0 - x, 0, x - ix1), dy = Math.max(iy0 - y, 0, y - iy1);
          const t = Math.min(1, Math.hypot(dx, dy * 1.4) / span);
          if (t > 0 && R() < t * t * 0.75) continue;
          const k = t * t * (3 - 2 * t), kf = Math.max(0, (t - 0.45) / 0.55);
          const str0 = (isFig ? 0.2 : b.panel ? 0.68 : 0.66) + R() * 0.12;
          const fin = Math.min(1, Math.max(0, b.finish + (R() - 0.5) * 0.06));
          st.push(x + (R() - .5) * 5, y + (R() - .5) * 4, ang + (R() - .5) * (.16 + k * .5), 32 + R() * 14 - k * 10, 19 + R() * 6 - k * 6,
            str0 * (1 - k * 0.62), fin + (0.05 - fin) * kf, R());
        }
        rows.push({ y, st });
      }
    }
    rows.sort((p, q) => p.y - q.y);
    jobs.push({ rows, next: 0, hero: b.hero });
  });
  S.jobs = jobs;
  // the opening is already roughed out round the name
  for (const j of jobs) if (j.hero || all) emitRows(j, Infinity, false);
  stone.flushStamps();
}

function emitRows(job, lineY, chips) {
  let n = 0;
  while (job.next < job.rows.length && job.rows[job.next].y < lineY) {
    const row = job.rows[job.next++];
    const st = row.st;
    for (let i = 0; i < st.length; i += 8) stone.stamp(st[i], st[i + 1], st[i + 2], st[i + 3], st[i + 4], st[i + 5], st[i + 6], st[i + 7]);
    n += st.length / 8;
    if (chips && st.length) {
      const i = Math.floor(Math.random() * (st.length / 8)) * 8;
      const sy = st[i + 1] - S.scroll;
      if (sy > -20 && sy < S.viewH + 20) {
        if (Math.random() < 0.55) spawnChip(st[i], st[i + 1], st[i + 2], 0.7);
        if (Math.random() < 0.3) spawnDust(st[i], st[i + 1], 0.6);
      }
    }
    if (n > 2400) break;
  }
  return n;
}

function autoCarve() {
  const lineY = S.scroll + S.viewH * 0.92;
  let any = false;
  for (const j of S.jobs) if (j.next < j.rows.length && j.rows[j.next].y < lineY) { emitRows(j, lineY, !reduce.matches); any = true; }
  return any;
}

// ---------- the hand ----------
const P = { x: 0, y: 0, lx: 0, ly: 0, down: false, type: 'mouse', queue: [], has: false, lastT: 0, downX: 0, downY: 0, moved: 0 };

function addInput() {
  addEventListener('pointermove', (e) => {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) P.queue.push(ev.clientX, ev.clientY);
    P.type = e.pointerType; P.x = e.clientX; P.y = e.clientY;
    if (!S.pointerSeen) { S.pointerSeen = true; P.lx = P.x; P.ly = P.y; P.queue.length = 0; }
    P.lastT = performance.now();
    if (P.down) P.moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
  }, { passive: true });
  addEventListener('pointerdown', (e) => {
    P.down = true; P.type = e.pointerType; P.x = P.lx = e.clientX; P.y = P.ly = e.clientY; P.downX = e.clientX; P.downY = e.clientY; P.moved = 0; P.queue.length = 0;
    S.pointerSeen = true; P.lastT = performance.now();
    if (e.pointerType !== 'mouse') { S.px = e.clientX / S.viewW; S.py = e.clientY / S.viewH; }
  }, { passive: true });
  const up = (e) => {
    if (P.down && e.type === 'pointerup' && Math.hypot(e.clientX - P.downX, e.clientY - P.downY) < 6) strike(e.clientX, e.clientY + S.scroll, e.target);
    P.down = false;
  };
  addEventListener('pointerup', up, { passive: true });
  addEventListener('pointercancel', up, { passive: true });
  addEventListener('resize', () => { clearTimeout(S.rt); S.rt = setTimeout(() => layout(false), 120); });
  document.getElementById('light').addEventListener('click', toggleLight);
  document.getElementById('light').addEventListener('keydown', (e) => {
    const step = 0.08;
    if (e.key === 'ArrowLeft') S.px = Math.max(0, S.px - step);
    else if (e.key === 'ArrowRight') S.px = Math.min(1, S.px + step);
    else if (e.key === 'ArrowUp') S.py = Math.max(0, S.py - step);
    else if (e.key === 'ArrowDown') S.py = Math.min(1, S.py + step);
    else return;
    e.preventDefault();
    S.keyLight = performance.now();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null; try { saved = localStorage.getItem('bc-light'); } catch (er) {}
    if (!saved) setTheme(e.matches ? 'night' : 'day', false);
  });
}

function toggleLight() { setTheme(root.dataset.light === 'night' ? 'day' : 'night', true); }
function setTheme(t, save) {
  root.dataset.light = t;
  S.nightTarget = t === 'night' ? 1 : 0;
  if (save) try { localStorage.setItem('bc-light', t); } catch (e) {}
  setLightLabel();
  if (reduce.matches) S.night = S.nightTarget;
  S.dirty = true;
}

function isUI(t) { return t && t.closest && t.closest('a, button, input, textarea, label'); }

function strike(x, py, target) {
  if (isUI(target)) return;
  if (S.extras && S.extras.onStrike && S.extras.onStrike(x, py, target)) return;
  const a = Math.random() * 6.28;
  stone.stamp(x, py, a, 30, 26, 0.6, 0.82, Math.random());
  stone.stamp(x + 6, py + 3, a + 1.2, 24, 20, 0.45, 0.82, Math.random());
  if (!reduce.matches) { for (let i = 0; i < 6; i++) spawnChip(x, py, a, 1); spawnDust(x, py, 1); }
  S.dirty = true;
}

function pointerCarve() {
  if (!S.pointerSeen) return false;
  const q = P.queue;
  if (!q.length) return false;
  let any = false;
  const mouse = P.type === 'mouse';
  const hover = mouse && !P.down;
  const str = hover ? 0.16 : (mouse ? 0.5 : 0.42);
  const len = hover ? 34 : 46, wid = hover ? 24 : 34;
  for (let i = 0; i < q.length; i += 2) {
    const x = q[i], y = q[i + 1];
    const dx = x - P.lx, dy = y - P.ly;
    const d = Math.hypot(dx, dy);
    if (d < 4) continue;
    if (d > 90) { P.lx = x; P.ly = y; continue; }
    if (!mouse && !P.down) { P.lx = x; P.ly = y; continue; }
    const ang = Math.atan2(dy, dx);
    const steps = Math.ceil(d / 7);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sx = P.lx + dx * t, sy = P.ly + dy * t + S.scroll;
      stone.stamp(sx, sy, ang + (Math.random() - .5) * .2, len, wid, str, 0.86, Math.random());
      if (!reduce.matches) {
        const chipP = hover ? 0.05 : 0.5;
        if (Math.random() < chipP * Math.min(2, d / 10)) spawnChip(sx, sy, ang, hover ? 0.55 : 1);
        if (Math.random() < (hover ? 0.06 : 0.22)) spawnDust(sx, sy, hover ? 0.5 : 1);
      }
    }
    P.lx = x; P.ly = y;
    any = true;
    if (!S.cutOnce && (S.cutCount = (S.cutCount || 0) + steps) > 60) { S.cutOnce = true; try { localStorage.setItem('bc-cut', '1'); } catch (e) {} }
  }
  q.length = 0;
  return any;
}

// ---------- chips, dust and motes ----------
const CHIP_MAX = 220, DUST_MAX = 160, MOTE_N = 110;
function spawnChip(x, y, ang, power) {
  const c = parts.chips;
  if (c.length >= CHIP_MAX) c.shift();
  const side = Math.random() < 0.5 ? -1 : 1;
  const a = ang + side * (1.2 + Math.random() * 0.9);
  const sp = (120 + Math.random() * 300) * power;
  c.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (160 + Math.random() * 200) * power, r: Math.random() * 6.28, vr: (Math.random() - .5) * 18,
    s: 1.8 + Math.random() * Math.random() * 7 * power + 1, seed: Math.random() * 100, tilt: Math.random() * 6.28, vt: (Math.random() - .5) * 20, life: 0 });
}
function spawnDust(x, y, power) {
  const d = parts.dust;
  if (d.length >= DUST_MAX) d.shift();
  d.push({ x: x + (Math.random() - .5) * 10, y: y + (Math.random() - .5) * 10, vx: (Math.random() - .5) * 40, vy: -14 - Math.random() * 30, s: 8 + Math.random() * 10, a: 0.75 * power, life: 0, max: 1.4 + Math.random() * 1.4 });
}
function spawnBurst(x, y, n) {
  if (reduce.matches) return;
  for (let i = 0; i < n; i++) spawnDust(x + (Math.random() - .5) * 30, y + (Math.random() - .5) * 20, 1);
}
function initMotes() {
  parts.motes = [];
  for (let i = 0; i < MOTE_N; i++) parts.motes.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, s: 0.8 + Math.random() * 1.8, ph: Math.random() * 100, vx: 0, vy: 0 });
}

function stepParticles(dt, scrollDelta) {
  const buf = parts.buf;
  let n = 0;
  const g = 1500;
  const bottom = S.scroll + S.viewH + 40;
  const chips = parts.chips;
  for (let i = chips.length - 1; i >= 0; i--) {
    const c = chips[i];
    c.vy += g * dt; c.vx *= Math.exp(-0.6 * dt);
    c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.vr * dt; c.tilt += c.vt * dt; c.life += dt;
    if (c.y > bottom || c.life > 4) { chips.splice(i, 1); continue; }
  }
  const dust = parts.dust;
  for (let i = dust.length - 1; i >= 0; i--) {
    const d = dust[i];
    d.life += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= Math.exp(-1.5 * dt); d.vy = d.vy * Math.exp(-1.2 * dt) + 6 * dt; d.s += 14 * dt;
    if (d.life > d.max) dust.splice(i, 1);
  }
  if (!reduce.matches) {
    // motes: air between you and the stone, moving slower than the stone
    const pv = P.has ? 1 : 0;
    for (const m of parts.motes) {
      m.ph += dt;
      m.x += (Math.sin(m.ph * 0.31 + m.z * 7) * 0.004 + m.vx) * dt;
      m.y += (Math.cos(m.ph * 0.23 + m.z * 3) * 0.003 - 0.002 + m.vy) * dt - scrollDelta * 0.32 * m.z / S.viewH;
      m.vx *= Math.exp(-1.2 * dt); m.vy *= Math.exp(-1.2 * dt);
      if (S.pointerSeen && P.lastT > performance.now() - 120) {
        const dx = m.x * S.viewW - P.x, dy = m.y * S.viewH - P.y, d2 = dx * dx + dy * dy;
        if (d2 < 120 * 120) { const f = (1 - Math.sqrt(d2) / 120) * 0.25 * dt * 60; m.vx += dx / 120 * f * 0.02; m.vy += dy / 120 * f * 0.02; }
      }
      m.x = ((m.x % 1) + 1) % 1; m.y = ((m.y % 1) + 1) % 1;
    }
  }
  const put = (x, y, s, r, kind, a, seed, tilt) => {
    if (n >= 1024) return;
    const i = n * 8;
    buf[i] = x; buf[i + 1] = y; buf[i + 2] = s; buf[i + 3] = r; buf[i + 4] = kind; buf[i + 5] = a; buf[i + 6] = seed; buf[i + 7] = tilt; n++;
  };
  if (!reduce.matches) for (const m of parts.motes) put(m.x * S.viewW, m.y * S.viewH + S.scroll, m.s * (S.night > .5 ? 1.2 : 1), 0, 2, 0.55 * m.z, m.ph, 0);
  for (const d of dust) put(d.x, d.y, d.s, 0, 1, d.a * (1 - d.life / d.max), 0, 0);
  for (const c of chips) put(c.x, c.y, c.s, c.r, 0, 1, c.seed, c.tilt);
  if (S.night > 0.02 && S.flameOn > 0.01) put(S.flameS[0], S.flameS[1] + S.scroll, 13, 0, 3, Math.min(1, S.night * 1.4) * S.flameOn, 0, 0);
  return n;
}

// ---------- tiles ----------
function ensureTiles(now) {
  if (S.needMeasure) {
    raster.measure();
    S.extras && S.extras.addItems(raster);
    S.needMeasure = false;
  }
  if (S.tileDirty.size) {
    if (S.tileDirty.has('all')) stone.dropTiles();
    else for (const k of S.tileDirty) if (stone.hasTile(k)) { stone.slotOwner[stone.slots[k]] = -1; stone.slots[k] = -1; }
    S.tileDirty.clear();
    S.dirty = true;
  }
  const k0 = Math.max(0, Math.floor((S.scroll - 80) / TILE_H));
  const k1 = Math.min(63, Math.floor((S.scroll + S.viewH + 80) / TILE_H));
  const keep = new Set();
  for (let k = k0; k <= k1; k++) keep.add(k);
  let uploaded = false;
  for (let k = k0; k <= k1; k++) {
    if (!stone.hasTile(k)) { stone.uploadTile(k, raster.drawTile(k, S.pageW, TILE_H, S.tileScale, S), now, keep); uploaded = true; }
    else stone.touchTile(k, now);
  }
  // look ahead one tile in the direction of travel when nothing else was drawn this frame
  if (!uploaded) {
    const dir = S.scroll >= S.lastScrollForTiles ? 1 : -1;
    const k = dir > 0 ? k1 + 1 : k0 - 1;
    if (k >= 0 && k * TILE_H < S.pageH && !stone.hasTile(k)) { stone.uploadTile(k, raster.drawTile(k, S.pageW, TILE_H, S.tileScale, S), now, keep); uploaded = true; }
  }
  S.lastScrollForTiles = S.scroll;
  return uploaded;
}

// ---------- the loop ----------
let last = performance.now();
let ft = 16, slow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  ft = ft * 0.95 + (now - last) * 0.05;
  last = now;
  S.time += dt;
  const scroll = window.scrollY;
  const scrollDelta = S.lastScroll < 0 ? 0 : scroll - S.lastScroll;
  S.scroll = scroll;
  let dirty = S.dirty || scroll !== S.lastScroll;
  S.lastScroll = scroll;

  // theme
  if (S.night !== S.nightTarget) {
    const k = 1 - Math.exp(-dt * 5);
    S.night += (S.nightTarget - S.night) * k;
    if (Math.abs(S.night - S.nightTarget) < 0.002) S.night = S.nightTarget;
    dirty = true;
  }
  // light follows the hand
  if (S.pointerSeen && fine.matches && P.type === 'mouse' && (!S.keyLight || now - S.keyLight > 2500)) { S.px = P.x / S.viewW; S.py = P.y / S.viewH; }
  const kL = reduce.matches ? 1 : 1 - Math.exp(-dt * 5);
  const ox = S.spx, oy = S.spy;
  S.spx += (S.px - S.spx) * kL; S.spy += (S.py - S.spy) * kL;
  if (Math.abs(S.spx - ox) + Math.abs(S.spy - oy) > 1e-4) dirty = true;
  const az = -2.75 + 2.45 * S.spx;
  const el = 0.36 - 0.18 * S.spy;
  S.sun = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
  // the flame goes where the hand is
  let fx, fy;
  if (S.pointerSeen) { fx = P.x - (P.type === 'mouse' ? 26 : 0); fy = P.y - (P.type === 'mouse' ? 38 : 70); }
  else { fx = S.viewW * (S.viewW < 700 ? 0.78 : 0.2); fy = S.viewH * 0.6; }
  const kf = reduce.matches ? 1 : 1 - Math.exp(-dt * 28);
  const nfx = S.flameS[0] + (fx - S.flameS[0]) * kf, nfy = S.flameS[1] + (fy - S.flameS[1]) * kf;
  if (S.night > 0.001 && (Math.abs(nfx - S.flameS[0]) + Math.abs(nfy - S.flameS[1]) > 0.05 || scrollDelta)) dirty = true;
  S.flameS = [nfx, nfy];
  S.flame = [nfx, nfy + scroll, 64];
  S.flameOn = 1;
  S.flicker = reduce.matches ? 1 : 1 + 0.05 * Math.sin(S.time * 11.3) + 0.035 * Math.sin(S.time * 23.7 + 1.3) + 0.02 * Math.sin(S.time * 41.1);

  // carving
  let carved = autoCarve();
  carved = pointerCarve() || carved;
  if (S.demos && S.demos.step(dt, P, now)) dirty = true;
  if (S.extras && S.extras.step(dt, P, now)) dirty = true;
  if (stone.flushStamps() || carved) dirty = true;
  if (ensureTiles(now)) dirty = true;

  let rn = 0;
  for (const b of S.blocks) if (b.el.dataset.chalk !== undefined && rn < 20) {
    S.reg.set([b.x - 6, b.y - 6, b.w + 12, b.h + 12], rn * 4); S.regP.set([5, 0, 0, 0], rn * 4); rn++;
  }
  S.regN = S.demos ? S.demos.regions(S.reg, S.regP, P, rn) : rn;
  if (S.regDirty) { dirty = true; S.regDirty = false; }

  if (dirty) {
    stone.renderStone({
      scroll, time: S.time, night: S.night, flameOn: S.flameOn, dust: S.dust, sun: S.sun, flame: S.flame,
      damage: S.damage, patch: S.patch, shade: S.shade, hover: S.hover, edgeTop: S.edgeTop, ground: S.ground, steps: S.steps,
      regN: S.regN, reg: S.reg, regP: S.regP, debug: +(params.get('debug') || 0),
    });
    S.dirty = false;
  }
  const n = stepParticles(dt, scrollDelta);
  stone.composite({ shade: S.shade, scroll, time: S.time, night: S.night, flicker: S.flicker, flameOn: S.flameOn, flameS: S.flameS, sun: S.sun }, parts.buf, n);

  // if this device can't keep up, draw the stone with fewer pixels
  if (dirty && ft > 26 && !params.has('scale')) { slow++; if (slow > 40 && S.quality > 0.6) { S.quality *= 0.85; slow = 0; layout(false); } } else slow = Math.max(0, slow - 1);
}
initMotes();
