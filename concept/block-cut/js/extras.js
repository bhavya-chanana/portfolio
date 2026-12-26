// Small details of the face. Reading this file spoils some of the page.
import { pageRect, STUDY, studyFrame, painters } from './painters.js';

const K = 'bc-marks';
const T = (() => {
  try {
    const s = atob('FkMTT1VNQzEFDgMAHAxBT01STw1PW1JPPAIHBhoOHwRSCAEKCBwICh9BBQQbBUETTRwCBwZNHB0OBk0JAhNSHgcEEQIEAQpPUEFPTwJQV09PIxcZGwgTUgMAGk9SJBtNDR0CBB5BEwEGGwRcTxI=');
    const k = 'marmo';
    const b = new Uint8Array([...s].map((c, i) => c.charCodeAt(0) ^ k.charCodeAt(i % k.length)));
    return JSON.parse(new TextDecoder().decode(b));
  } catch (e) { return { a: '', b: '', c: '' }; }
})();

function load() { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } }
function save(m) { try { localStorage.setItem(K, JSON.stringify(m)); } catch (e) {} }

export function markFound(id) {
  const m = load();
  if (m[id]) return false;
  m[id] = Date.now();
  save(m);
  return true;
}

export function initExtras(api) {
  const { S, reduce } = api;
  if (document.body.classList.contains('broken')) markFound('r');
  const marks = load();
  const count = () => Object.keys(load()).length;
  S.dust = Math.min(1, count() * 0.22);

  const fig = document.querySelector('[data-figure="end"]');
  const line = document.querySelector('.fig-line');
  if (marks.n && line) line.textContent = line.textContent + ' ' + T.c;

  painters.mark = ({ hx, ts, item }) => {
    const r = item;
    hx.save();
    hx.fillStyle = 'rgb(123,123,123)';
    hx.textBaseline = 'alphabetic';
    hx.font = `600 ${Math.round(r.h * 0.4)}px "Inter Tight", Inter, sans-serif`;
    hx.fillText(T.a, r.x + r.w * 0.16, r.y + r.h * 0.52);
    hx.font = `400 ${Math.max(10, Math.round(r.h * 0.13))}px Inter, sans-serif`;
    hx.fillText(T.b, r.x + r.w * 0.16, r.y + r.h * 0.74, r.w * 0.7);
    hx.restore();
  };

  function layout() {
    const phone = S.viewW < 700;
    const top = S.edgeTop;
    if (document.body.classList.contains('broken')) { S.patch = [0, 0, 0, 0]; return; }
    S.patch = phone ? [S.pageW * 0.04, top + 16, S.pageW * 0.64, 72] : [S.pageW * 0.635, top + 40, S.pageW * 0.27, 104];
  }

  function addItems(raster) {
    const [x, y, w, h] = S.patch;
    if (w > 0) raster.items.push({ k: 'p', name: 'mark', x, y, w, h });
  }

  let hT = 0;
  function lightAt() {
    const [x, y, w, h] = S.patch;
    if (!w) return 0;
    let L;
    if (S.night > 0.5) {
      const cx = x + w * 0.5, cy = y + h * 0.5;
      const dx = S.flame[0] - cx, dy = S.flame[1] - cy, dz = S.flame[2];
      const l = Math.hypot(dx, dy, dz); L = [dx / l, dy / l, dz / l];
      if (Math.hypot(dx, dy) > 420) return 0;
    } else L = S.sun;
    const hx = L[0], hy = L[1], hz = L[2] + 1, hl = Math.hypot(hx, hy, hz);
    const n = [0.51, -0.23, 0.82];
    const d = (hx * n[0] + hy * n[1] + hz * n[2]) / hl;
    return Math.pow(Math.max(0, d), 40);
  }

  let busy = null;
  function atBottom() { return window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 4; }
  function pointA() {
    if (!fig) return null;
    const f = studyFrame(fig);
    return { x: f.x + STUDY.pa[0] * f.s, y: f.y + STUDY.pa[1] * f.s, r: Math.max(18, 22 * f.s) };
  }
  function act() {
    if (busy) return;
    const n = pointA();
    if (!n) return;
    busy = { t: 0, n, k: 0 };
    if (reduce.matches) { busy.t = 2; }
  }
  function finish() {
    if (markFound('n')) { S.dust = Math.min(1, count() * 0.22); S.dirty = true; }
    if (line && !line.textContent.includes(T.c)) { line.textContent = line.textContent + ' ' + T.c; api.invalidate(line); }
  }
  if (fig) {
    fig.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && atBottom()) { e.preventDefault(); act(); }
    });
  }
  function onStrike(x, py) {
    if (!atBottom()) return false;
    const n = pointA();
    if (!n) return false;
    if (Math.hypot(x - n.x, py - n.y) < n.r) { act(); return true; }
    return false;
  }

  function step(dt) {
    let changed = false;
    if (S.patch[2] && window.scrollY < S.viewH) {
      const g = lightAt();
      hT = g > 0.45 ? hT + dt : Math.max(0, hT - dt);
      if (hT > 0.5 && markFound('o')) { S.dust = Math.min(1, count() * 0.22); changed = true; }
    }
    if (busy) {
      const prev = busy.t;
      busy.t += dt;
      for (const at of [0.05, 0.45, 0.85]) {
        if (prev < at && busy.t >= at && !reduce.matches) {
          api.spawnBurst(busy.n.x, busy.n.y, 5);
          for (let i = 0; i < 4; i++) api.spawnDust(busy.n.x + (Math.random() - .5) * 10, busy.n.y + 6, 0.9);
        }
      }
      if (busy.t > 1.2) { busy = null; finish(); changed = true; }
    }
    return changed;
  }

  return { ready: Promise.resolve(), layout, addItems, step, onStrike };
}
