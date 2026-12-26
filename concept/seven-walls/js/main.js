import * as THREE from 'three';
import { buildCity, buildLamps, R, L, T, GATE_A, THICK, polar } from './city.js';
import { buildEnv } from './env.js';
import { buildPath, makeSampler, STOPS, HOLD, REST, stopFacing } from './path.js';
import { firePanel, rosterPanel, soilPanel, pulsePanel, ROSTERS, SOILS } from './panels.js';
import { clamp, damp, smooth } from './util.js';
import * as extra from './extra.js';

const doc = document.documentElement;
const mqPhone = matchMedia('(max-aspect-ratio: 4/5), (max-width: 700px)');
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
let phone = mqPhone.matches;
let reduce = mqReduce.matches || /[?&]reduce=1/.test(location.search);
const SNAP = /[?&]snap=1/.test(location.search);
let uTarget = 0, uNow = 0, uShown = 0, lastStop = -1;
let t = 0;

const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  doc.classList.remove('js'); doc.classList.add('no-js');
  throw e;
}
const DPR = () => Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.75);
renderer.setPixelRatio(DPR());
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 40000);
const city = buildCity(scene, { phone });
const env = buildEnv(renderer, scene, { phone });
const lamps = buildLamps(scene, city);

// ---------------- theme ----------------
const themeBtn = document.querySelector('.theme');
function applyTheme(t, animate) {
  const go = () => {
    doc.dataset.theme = t;
    env.apply(t === 'night' ? 'night' : 'day');
    lamps.set(t === 'night' ? 1 : 0);
    themeBtn.setAttribute('aria-pressed', t === 'night' ? 'true' : 'false');
    themeBtn.querySelector('.theme-lbl').textContent = t === 'night' ? 'Day' : 'Night';
    themeBtn.setAttribute('aria-label', t === 'night' ? 'Switch to day' : 'Switch to night');
    extra.onTheme && extra.onTheme(t, uNow);
  };
  if (!animate) return go();
  doc.classList.add('cut');
  setTimeout(() => { go(); requestAnimationFrame(() => requestAnimationFrame(() => doc.classList.remove('cut'))); }, reduce ? 120 : 200);
}
themeBtn.addEventListener('click', () => {
  const t = doc.dataset.theme === 'night' ? 'day' : 'night';
  try { localStorage.setItem('sw-theme', t); } catch (e) {}
  applyTheme(t, true);
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  let saved = null; try { saved = localStorage.getItem('sw-theme'); } catch (_) {}
  if (!saved) applyTheme(e.matches ? 'night' : 'day', true);
});
applyTheme(doc.dataset.theme || 'day', false);

// ---------------- sections and pins ----------------
const sections = [...document.querySelectorAll('.stop')];
const layers = sections.map((s) => s.querySelector('.layer'));
let keys = buildPath(phone), sample = makeSampler(keys);
const restCam = new THREE.PerspectiveCamera();
const pins = []; // {el, k, anchor, restX, restY, dStop, fStop}
const v3 = new THREE.Vector3(), dir = new THREE.Vector3();
let W = innerWidth, H = innerHeight, stopH = 1;

function setCam(cam, s, w, h) {
  cam.fov = s.fov; cam.aspect = w / h; cam.near = 0.5; cam.far = 40000;
  cam.position.copy(s.pos); cam.lookAt(s.tgt); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}
function rayAt(cam, x, y) {
  v3.set((x / W) * 2 - 1, -(y / H) * 2 + 1, 0.5).unproject(cam);
  return dir.copy(v3).sub(cam.position).normalize();
}
function hitCylinder(o, d, r) {
  const a = d.x * d.x + d.z * d.z, b = 2 * (o.x * d.x + o.z * d.z), c = o.x * o.x + o.z * o.z - r * r;
  const disc = b * b - 4 * a * c; if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 ? t : (-b + Math.sqrt(disc)) / (2 * a);
}
function restU(k) { return REST[k]; }

function pinTo(cam, k, kind, x, y) {
  const d = rayAt(cam, x, y).clone();
  const o = cam.position;
  let t;
  if (kind === 'wall' && k > 0 && k < 7) t = hitCylinder(o, d, R[k] + 0.06);
  else if (kind === 'ground') { t = (0 - o.y) / d.y; if (!(t > 0) || t > 900) t = 420; }
  else if (kind === 'sky') t = 700;
  else if (kind === 'palace') t = o.distanceTo(new THREE.Vector3(0, o.y, 0)) - 9;
  else t = 30;
  if (!(t > 0)) t = 30;
  return o.clone().addScaledVector(d, t);
}

const panels = {};
function buildPanels() {
  Object.values(panels).forEach((p) => { p.meshes.forEach((m) => scene.remove(m)); p.dispose(); });
  for (const k in panels) delete panels[k];
  document.querySelectorAll('[data-panel]').forEach((slot) => {
    const sec = slot.closest('.stop'); const k = +sec.dataset.stop;
    setCam(restCam, sample(restU(k)), W, H);
    const x0 = slot.offsetLeft, y0 = slot.offsetTop, w = slot.offsetWidth, h = slot.offsetHeight;
    const o = restCam.position.clone();
    const rad = R[k] + 0.12;
    const pL = o.clone().addScaledVector(rayAt(restCam, x0, y0 + h / 2).clone(), hitCylinder(o, rayAt(restCam, x0, y0 + h / 2).clone(), rad));
    const pR = o.clone().addScaledVector(rayAt(restCam, x0 + w, y0 + h / 2).clone(), hitCylinder(o, rayAt(restCam, x0 + w, y0 + h / 2).clone(), rad));
    const pT = o.clone().addScaledVector(rayAt(restCam, x0 + w / 2, y0).clone(), hitCylinder(o, rayAt(restCam, x0 + w / 2, y0).clone(), rad));
    const pB = o.clone().addScaledVector(rayAt(restCam, x0 + w / 2, y0 + h).clone(), hitCylinder(o, rayAt(restCam, x0 + w / 2, y0 + h).clone(), rad));
    const a0 = Math.atan2(pL.x, pL.z), a1 = Math.atan2(pR.x, pR.z);
    const brickPx = phone ? 9 : 13;
    const cols = Math.max(12, Math.round(w / brickPx));
    const rows = Math.max(8, Math.round(h / (brickPx * 0.62)));
    const geo = { r: rad, a0, a1, y0: pB.y, y1: pT.y, cols, rows, aspect: w / h };
    const opts = { phone, reduce, onTouch: () => { const h = slot.parentElement.querySelector('.ctl-fire .hint'); if (h) h.classList.add('used'); extra.touch && extra.touch(slot.dataset.panel); } };
    const kind = slot.dataset.panel;
    const p = kind === 'fire' ? firePanel(geo, slot, opts) : kind === 'roster' ? rosterPanel(geo, slot, opts) : kind === 'soil' ? soilPanel(geo, slot, opts) : pulsePanel(geo, slot, opts);
    p.meshes.forEach((m) => scene.add(m));
    panels[kind] = p;
  });
  // put back whatever the visitor had done
  if (state.style) panels.roster.setStyle(state.style);
  if (state.soil != null) panels.soil.drop(state.soil);
  if (state.fireAll) { panels.fire.sweep(); }
  if (state.cam) panels.fire.toggleCam(true);
}
const state = { style: null, soil: null, fireAll: false, cam: false };

function layout() {
  W = innerWidth; H = innerHeight;
  phone = mqPhone.matches;
  renderer.setPixelRatio(DPR());
  renderer.setSize(W, H, false);
  keys = buildPath(phone); sample = makeSampler(keys);
  stopH = sections[0].offsetHeight || H * 1.5;
  pins.length = 0;
  sections.forEach((sec, k) => {
    const s = sample(restU(k));
    setCam(restCam, s, W, H);
    const fStop = H / (2 * Math.tan(THREE.MathUtils.degToRad(s.fov) / 2));
    sec.querySelectorAll('.pl').forEach((el) => {
      let anchor = null;
      if (el.dataset.world && extra.point) {
        anchor = extra.point(el.dataset.world);
        if (anchor) {
          v3.copy(anchor).project(restCam);
          el.style.left = ((v3.x * 0.5 + 0.5) * W - el.offsetWidth / 2).toFixed(1) + 'px';
          el.style.top = ((-v3.y * 0.5 + 0.5) * H - el.offsetHeight / 2).toFixed(1) + 'px';
        }
      }
      const x = el.offsetLeft + el.offsetWidth / 2, y = el.offsetTop + el.offsetHeight / 2;
      const kind = el.dataset.pin || 'wall';
      if (!anchor) anchor = pinTo(restCam, k, kind, x, y);
      const dStop = v3.copy(anchor).applyMatrix4(restCam.matrixWorldInverse).z * -1;
      pins.push({ el, k, anchor, restX: x, restY: y, dStop, fStop, kind });
    });
  });
  buildPanels();
  drawPlan();
}

// ---------------- the plan of the city (nav) ----------------
const planRings = document.querySelector('.plan-rings');
const planYou = document.querySelector('.plan-you');
const planLinks = [...document.querySelectorAll('.plan-list a')];
const planEl = document.querySelector('.plan');
planEl.querySelector('svg').addEventListener('click', (e) => { e.stopPropagation(); planEl.classList.toggle('open'); });
document.addEventListener('click', (e) => { if (!planEl.contains(e.target)) planEl.classList.remove('open'); });
planLinks.forEach((a) => a.addEventListener('click', () => planEl.classList.remove('open')));
const ringCols = ['#ece6d8', '#2a2626', '#7a2e6c', '#2f6ab6', '#e07a35', '#d9dee3', '#e8b84e'];
function drawPlan() {
  planRings.innerHTML = '';
  const NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 7; i++) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', 50); c.setAttribute('cy', 50); c.setAttribute('r', 46 - i * 6.2);
    c.setAttribute('stroke', ringCols[i]);
    planRings.appendChild(c);
  }
  const hub = document.createElementNS(NS, 'circle');
  hub.setAttribute('cx', 50); hub.setAttribute('cy', 50); hub.setAttribute('r', 4); hub.setAttribute('fill', '#f3d488');
  planRings.appendChild(hub);
}
function planPos(u) {
  // where the camera is, drawn on the plan (north up = into the city)
  const p = sample(u).pos;
  const rr = Math.hypot(p.x, p.z);
  const a = Math.atan2(p.x, p.z);
  const rad = clamp(rr / R[0], 0, 1.12) * 46;
  return [50 + Math.sin(a) * rad, 50 + Math.cos(a) * rad];
}

// ---------------- scrolling ----------------

function readScroll() { uTarget = clamp(window.scrollY / stopH, 0, STOPS); }
addEventListener('scroll', readScroll, { passive: true });
function goTo(k) {
  const top = sections[k].offsetTop + stopH * (restU(k) - k);
  window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
}
document.querySelectorAll('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); goTo(+a.dataset.go); }));
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); goTo(7); setTimeout(() => document.querySelector('.ways a').focus({ preventScroll: true }), reduce ? 50 : 900); });
// keyboard focus inside a wall brings you to that wall
document.addEventListener('focusin', (e) => {
  const sec = e.target.closest && e.target.closest('.stop');
  if (!sec) return;
  const k = +sec.dataset.stop;
  if (Math.abs(uTarget - restU(k)) > 0.2) goTo(k);
});

// ---------------- interactions ----------------
document.querySelector('[data-act="fire-reveal"]').addEventListener('click', () => { state.fireAll = true; panels.fire.sweep(); });
const camBtn = document.querySelector('[data-act="fire-cam"]');
camBtn.addEventListener('click', () => {
  state.cam = !state.cam; camBtn.setAttribute('aria-pressed', String(state.cam)); panels.fire.toggleCam(state.cam);
  if (state.cam && panels.fire.frac() < 0.3) { state.fireAll = true; panels.fire.sweep(); }
});
const picks = document.querySelector('.picks');
function showPicks(list, note) {
  picks.innerHTML = '';
  list.forEach(([name, role, why], i) => {
    const li = document.createElement('li');
    li.innerHTML = `<b>${name}</b><span class="r">${role}</span>${why}`;
    picks.appendChild(li);
    setTimeout(() => li.classList.add('in'), reduce ? 0 : 380 + i * 120);
  });
}
document.querySelectorAll('[data-style]').forEach((b) => b.addEventListener('click', () => {
  if (b.getAttribute('aria-pressed') === 'true') {
    b.setAttribute('aria-pressed', 'false'); state.style = 'loose';
    panels.roster.setStyle('loose'); showPicks(ROSTERS.loose);
    extra.touch && extra.touch('roster:loose');
    return;
  }
  const s = b.dataset.style; state.style = s;
  document.querySelectorAll('[data-style]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  panels.roster.setStyle(s);
  showPicks(ROSTERS[s]);
  extra.touch && extra.touch('roster:' + s);
}));
const advice = document.querySelector('.advice');
function showAdvice(i) {
  const s = SOILS[i];
  advice.innerHTML = `<dl><dt>Plant</dt><dd>${s.crop}<small>${s.why}</small></dd><dt>Fertiliser</dt><dd>${s.fert}<small>${s.fertWhy}</small></dd><dt>Next season</dt><dd>${s.next}<small>${s.nextWhy}</small></dd></dl>`;
}
document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => {
  const i = +b.dataset.sample; state.soil = i;
  document.querySelectorAll('[data-sample]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  flyChip(b, document.querySelector('.slot-soil'), () => { panels.soil.drop(i); showAdvice(i); });
  extra.touch && extra.touch('soil:' + i);
}));
function flyChip(from, to, done) {
  if (reduce) return done();
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const chip = document.createElement('div');
  chip.className = 'chip-fly'; chip.textContent = from.querySelector('b').textContent;
  chip.style.cssText = `position:fixed;z-index:30;left:${a.left + 10}px;top:${a.top + a.height / 2 - 14}px;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:700 13px var(--sans);background:#f1dca0;color:#1d1813;box-shadow:0 6px 18px rgba(0,0,0,.3);pointer-events:none;`;
  document.body.appendChild(chip);
  const dx = b.left + b.width / 2 - (a.left + 24), dy = b.top + b.height * 0.45 - (a.top + a.height / 2);
  chip.animate([
    { transform: 'translate(0,0) scale(1)' },
    { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 70}px) scale(1.15)`, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0.2 },
  ], { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }).onfinish = () => { chip.remove(); done(); };
}
const holdBtn = document.querySelector('[data-act="pulse-hold"]');
const setHold = (on) => { panels.pulse.hold(on); holdBtn.classList.toggle('on', on); if (on) extra.touch && extra.touch('pulse'); };
holdBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); holdBtn.setPointerCapture(e.pointerId); setHold(true); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => holdBtn.addEventListener(ev, () => setHold(false)));
holdBtn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); setHold(true); } });
holdBtn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') setHold(false); });
holdBtn.addEventListener('blur', () => setHold(false));
holdBtn.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------- today's letters ----------------
(function landsat() {
  const row = document.querySelector('.tile-row'), day = document.querySelector('.tile-day');
  if (!window.LandsatDay) return;
  const pick = window.LandsatDay.pick(new Date());
  row.innerHTML = pick.letters.map((l) => `<li><figure><img src="${l.src}" alt="Letter ${l.ch}: ${l.place}, seen by Landsat${l.note ? ' (' + l.note + ')' : ''}" width="200" height="200" decoding="async"><figcaption><b>${l.ch}</b>${l.place.split(',')[0]}</figcaption></figure></li>`).join('');
  const d = new Date(pick.istDate + 'T00:00:00Z');
  const fmt = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  day.textContent = `Set ${pick.combo + 1} of ${window.LandsatDay.TOTAL}, laid on ${fmt}. Tomorrow's is different.`;
})();

// ---------------- frame ----------------
const clock = new THREE.Clock();
const hdrDark = [false, true, true, true, false, false, false, false];
let opened = new Array(7).fill(0);
let cutTimer = 0;
function frame() {
  const dt = Math.min(SNAP ? 0.5 : 0.05, clock.getDelta());
  t = clock.elapsedTime;
  // follow the hand: a short critically-damped catch-up, never a delay
  if (reduce) {
    // calm version: hold the nearest wall; cut through the veil between walls
    let k = 0; for (let i = 0; i < 8; i++) if (uTarget >= i - 0.15) k = i;
    const want = restU(k);
    if (Math.abs(want - uShown) > 1e-3) {
      if (!cutTimer) { doc.classList.add('cut'); cutTimer = 1; setTimeout(() => { uShown = want; uNow = want; cutTimer = 2; requestAnimationFrame(() => { doc.classList.remove('cut'); cutTimer = 0; }); }, 190); }
    }
    uNow = uShown;
  } else {
    uNow = SNAP ? uTarget : damp(uNow, uTarget, 14, dt);
    if (Math.abs(uNow - uTarget) < 1e-4) uNow = uTarget;
  }
  const s = sample(uNow);
  setCam(camera, s, W, H);
  // by day the sun climbs as you walk in, so the inner walls are not left in the outer walls' shadow
  if (env.state.theme === 'day') env.setDayHour(smooth(clamp((uNow - 0.15) / 0.8)) * 0.62 + clamp((uNow - 1.4) / 4.6) * 0.38);

  // doors swing open as you reach each gate and stay open
  city.rings.forEach((rg, i) => {
    const near = i === 0 ? clamp((uNow - 0.58) / 0.28) : clamp((uNow - (i + 0.58)) / 0.26);
    opened[i] = Math.max(opened[i], near);
    const o = reduce ? (opened[i] > 0.01 ? 1 : 0) : smooth(opened[i]);
    rg.doors.forEach((d) => { d.pivot.rotation.y = d.side * o * 1.75; });
  });

  // shadows: wide over the whole city at the start, tight around the camera inside
  const inside = clamp((uNow - 0.6) / 0.4);
  const sc = env.state.sun.shadow.camera;
  const ext = 190 - inside * 135;
  if (Math.abs(sc.right - ext) > 0.5) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
  const focus = inside > 0 ? s.tgt.clone().lerp(s.pos, 0.3) : new THREE.Vector3();
  const lightDir = env.state.theme === 'day' ? env.state.sunDir : env.state.sun.position.clone().normalize();
  env.state.sun.target.position.copy(focus); env.state.sun.position.copy(focus).addScaledVector(lightDir, 700);
  env.state.sun.target.updateMatrixWorld();

  // lamps near the camera become real lights at night
  if (doc.dataset.theme === 'night') {
    const k = clamp(Math.floor(uNow + 0.05), 0, 6);
    const ring = Math.min(k, 6);
    const a = GATE_A[ring];
    lamps.lights[0].position.copy(polar(R[ring] + 4.5, a + 4.5 / R[ring], L[ring] + GATE_H_2));
    lamps.lights[1].position.copy(polar(R[ring] + 4.5, a - 4.5 / R[ring], L[ring] + GATE_H_2));
    const fa = stopFacing(Math.max(1, k)).a;
    lamps.lights[2].position.copy(polar(R[Math.min(6, Math.max(1, k))] + 7, fa, (k ? L[k - 1] : L[0]) + 9));
    lamps.lights.forEach((l, i) => { l.intensity = (i === 2 ? 70 : 160) * (0.9 + 0.1 * Math.sin(t * 7 + i * 2)); l.distance = i === 2 ? 30 : 34; if (i === 2) l.color.set(0xffc58f); });
  }
  lamps.update(t, H * renderer.getPixelRatio());

  // pins: each inscription rides on its wall
  const fNow = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const camInv = camera.matrixWorldInverse;
  let cur = 0;
  layers.forEach((layer, k) => {
    const d = uNow - restU(k);
    const vis = k === 7 ? clamp(1 - Math.max(0, -d - 0.12) / 0.15)
      : k === 0 ? clamp(1 - Math.max(0, d - 0.1) / 0.16)
      : clamp(1 - Math.max(0, -d - 0.12) / 0.14) * clamp(1 - Math.max(0, d - 0.22) / 0.2);
    layer.classList.toggle('on', vis > 0.002);
    layer.classList.toggle('live', vis > 0.6);
    layer._vis = vis;
    if (Math.abs(d) < Math.abs(uNow - restU(cur))) cur = k;
  });
  for (const p of pins) {
    const vis = layers[p.k]._vis;
    if (vis <= 0.002) { if (p.el.style.opacity !== '0') p.el.style.opacity = '0'; continue; }
    v3.copy(p.anchor).applyMatrix4(camInv);
    const depth = -v3.z;
    if (depth < 0.8) { p.el.style.opacity = '0'; continue; }
    v3.copy(p.anchor).project(camera);
    const x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
    let sc2 = (p.dStop / depth) * (fNow / p.fStop);
    if (p.kind === 'sky') sc2 = 1 + (sc2 - 1) * 0.6;
    sc2 = Math.min(sc2, 6);
    const tx = x - p.restX, ty = y - p.restY;
    p.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc2.toFixed(4)})`;
    p.el.style.opacity = vis.toFixed(3);
  }

  // header follows the wall it is over
  const dark = (hdrDark[cur] && Math.abs(uNow - restU(cur)) < 0.45) || doc.dataset.theme === 'night';
  doc.style.setProperty('--hdr', dark ? '#f3ead8' : '#1d1813');
  doc.style.setProperty('--hdr-bg', dark ? '#14110e' : '#efe7d6');
  doc.classList.toggle('past-hero', uNow > 0.5);
  doc.classList.toggle('at-end', uNow > STOPS - 0.4);
  if (cur !== lastStop) {
    lastStop = cur;
    planLinks.forEach((a, i) => a.setAttribute('aria-current', i === cur ? 'true' : 'false'));
  }
  const [px, py] = planPos(uNow);
  planYou.setAttribute('cx', px.toFixed(2)); planYou.setAttribute('cy', py.toFixed(2));

  Object.values(panels).forEach((p) => p.update(dt));
  extra.frame && extra.frame(dt, uNow, t);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
const GATE_H_2 = 9.5;

addEventListener('resize', () => { clearTimeout(layout._t); layout._t = setTimeout(() => { layout(); readScroll(); }, 120); });
mqReduce.addEventListener('change', (e) => { reduce = e.matches; layout(); });

function start() {
  extra.init && extra.init({ scene, camera, city, lamps, env, doc, panels, get reduce() { return reduce; }, get phone() { return phone; }, REST, get W() { return W; }, get H() { return H; } });
  layout();
  readScroll();
  uNow = uTarget; uShown = uTarget;
  
  requestAnimationFrame(() => { doc.classList.add('ready'); });
  requestAnimationFrame(frame);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start();
window.__sw = { scene, camera, renderer, get u() { return uNow; }, panels, state, goTo, layout };
