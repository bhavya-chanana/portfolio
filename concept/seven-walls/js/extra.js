import * as THREE from 'three';
import { R, T, L, GATE_A, GATE_W, polar } from './city.js';
import { makeNoise } from './util.js';

let C = null;
let marks = 0;
const KEY = 'sw-m';
const lights = [];
let fig = null, fA = null, fB = null, fT = -1, fAt = 0;
let disc = null;
const st = { a: false, b: false, aw: 0, bw: 0 };
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

function save() { try { localStorage.setItem(KEY, String(marks)); } catch (e) {} }
function mark(i) {
  if (marks & (1 << i)) return;
  marks |= 1 << i; save(); showMarks(true);
}
function showMarks(fresh) {
  lights.forEach((s, i) => { const on = !!(marks & (1 << i)); s.visible = on; if (on && fresh && !C.reduce) s.userData.pop = 1; });
}

function stoneGeo(geo, seed, amt) {
  const n = makeNoise(seed); const p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const f = 1 + (n.fbm(x * 1.7 + 3, z * 1.7 + y * 1.3, 3) - 0.5) * amt;
    p.setXYZ(k, x * f, y * f, z * f);
  }
  geo.computeVertexNormals();
  return geo;
}
function buildFig() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xb3a58c, roughness: 0.95, flatShading: true });
  const g = new THREE.Group();
  const body = new THREE.Mesh(stoneGeo(new THREE.SphereGeometry(1, 14, 10), 3, 0.35), mat); body.scale.set(3.6, 1.45, 1.55); body.position.set(0, 1.45, 0);
  const mane = new THREE.Mesh(stoneGeo(new THREE.SphereGeometry(1.45, 12, 9), 5, 0.4), mat); mane.position.set(2.7, 2.3, 0);
  const head = new THREE.Mesh(stoneGeo(new THREE.SphereGeometry(1.0, 12, 9), 7, 0.3), mat); head.position.set(3.75, 2.25, 0); head.scale.set(1.15, 0.95, 0.9);
  const legs = [];
  for (const [x, z] of [[2.4, 0.9], [2.4, -0.9], [-2.4, 0.95], [-2.4, -0.95]]) {
    const l = new THREE.Mesh(stoneGeo(new THREE.BoxGeometry(1.0, 1.2, 0.7, 2, 2, 2), 9 + x, 0.3), mat);
    l.position.set(x + (x > 0 ? 0.9 : 0), 0.45, z); legs.push(l); g.add(l);
  }
  const tail = new THREE.Mesh(stoneGeo(new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6), 11, 0.3), mat);
  tail.position.set(-3.7, 0.7, 0.6); tail.rotation.set(0.3, 0, 1.25);
  const base = new THREE.Mesh(stoneGeo(new THREE.BoxGeometry(9.6, 0.8, 3.8, 3, 1, 2), 13, 0.12), new THREE.MeshStandardMaterial({ color: 0x9d917c, roughness: 1, flatShading: true }));
  base.position.y = -0.2;
  g.add(body, mane, head, tail);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const holder = new THREE.Group(); holder.add(g, base);
  holder.userData = { inner: g, head, base, legs };
  return holder;
}

const P0 = () => new THREE.Vector3(19, 0.5, R[0] + 68);
const P1 = () => new THREE.Vector3(GATE_W / 2 + 6.5, 0.2, R[0] + 9.5);

export function init(ctx) {
  C = ctx;
  try { marks = +localStorage.getItem(KEY) || 0; } catch (e) { marks = 0; }
    const fc = document.createElement('canvas'); fc.width = fc.height = 64;
  const fg = fc.getContext('2d');
  const gr = fg.createRadialGradient(32, 36, 0, 32, 36, 30);
  gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,190,90,0.9)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
  fg.fillStyle = gr; fg.fillRect(0, 0, 64, 64);
  const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace;
  const palace = C.city.palace;
  [[12.9, 11.8], [-12.9, 11.8], [12.9, -11.8], [-12.9, -11.8]].forEach(([x, z], i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ftex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sp.position.set(x, 19.8, z); sp.scale.set(3.4, 4.2, 1); sp.userData.seed = i * 1.7;
    palace.add(sp); lights.push(sp);
  });
  showMarks(false);

  fig = buildFig();
  const p0 = P0(), p1 = P1();
  if (marks & 4) { fig.position.copy(p1); fig.rotation.y = -Math.PI / 2; }
  else { fig.position.copy(p0); fig.rotation.y = Math.PI; }
  C.scene.add(fig);

    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sg = sc.getContext('2d');
  const sgr = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  sgr.addColorStop(0, 'rgba(255,255,245,1)'); sgr.addColorStop(0.22, 'rgba(255,248,220,1)'); sgr.addColorStop(0.3, 'rgba(255,225,150,0.55)'); sgr.addColorStop(1, 'rgba(255,200,120,0)');
  sg.fillStyle = sgr; sg.fillRect(0, 0, 128, 128);
  const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace;
  disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: stex, transparent: true, depthWrite: false, fog: false, opacity: 0, blending: THREE.AdditiveBlending }));
  disc.renderOrder = -1; disc.visible = false;
  C.scene.add(disc);

    let down = null;
  addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }, { passive: true });
  addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    if (e.target.closest && e.target.closest('a, button, .slot, input, .plan')) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), C.camera);
    if (ray.intersectObject(fig, true).length) go1();
  }, { passive: true });
  document.querySelectorAll('[data-world]').forEach((b) => b.addEventListener('click', () => go1()));
}

function go1() {
  if (fT >= 0 || (marks & 4)) return;
  fA = fig.position.clone(); fB = P1();
  if (C.reduce) { fig.position.copy(fB); fig.rotation.y = -Math.PI / 2; mark(2); return; }
  fT = 0;
}

export function point(name) {
  if (name === 'w1' && fig) return fig.position.clone().add(new THREE.Vector3(0, 1.8, 0));
  return null;
}

export function touch(kind) {
  if (kind === 'roster:loose') mark(0);
}

export function onTheme(theme, u) {
  if (!C) return;
  if (theme === 'night' && Math.abs(u - C.REST[5]) < 0.3) { st.a = true; mark(1); }
  if (theme === 'day' && Math.abs(u - C.REST[6]) < 0.3) { st.b = true; mark(1); }
}

export function frame(dt, u, t) {
  if (!C) return;
    lights.forEach((s) => {
    if (!s.visible) return;
    const f = 1 + 0.12 * Math.sin(t * 9 + s.userData.seed) + 0.08 * Math.sin(t * 23 + s.userData.seed * 3);
    const pop = s.userData.pop || 0; if (pop) s.userData.pop = Math.max(0, pop - dt * 0.7);
    s.scale.set(3.4 * f * (1 + pop * 2), 4.2 * f * (1 + pop * 2.4), 1);
  });
    if (fT >= 0) {
    fT += dt / 3.4;
    const k = Math.min(1, fT);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    fig.position.lerpVectors(fA, fB, e);
    const inner = fig.userData.inner;
    const walking = k > 0.06 && k < 0.92;
    inner.position.y = walking ? 0.9 + Math.abs(Math.sin(fT * 28)) * 0.25 : (k <= 0.06 ? k / 0.06 * 0.9 : (1 - (k - 0.92) / 0.08) * 0.9);
    fig.userData.legs.forEach((l, i) => { l.position.y = 0.45 - (walking ? 0 : 0) ; l.rotation.z = walking ? Math.sin(fT * 28 + (i % 2) * Math.PI) * 0.4 : 0; });
    tmp.subVectors(fB, fA);
    const face = Math.atan2(-tmp.z, tmp.x);
    fig.rotation.y = k < 0.85 ? face : face + (-Math.PI / 2 - face) * ((k - 0.85) / 0.15);
    fig.userData.base.visible = k < 0.03;
    if (k >= 1) { fT = -1; inner.position.y = 0; fig.rotation.y = -Math.PI / 2; mark(2); }
  } else if (marks & 4) fig.userData.base.visible = false;

    const nm = C.env.state.nightMat.uniforms;
  const night = C.doc.dataset.theme === 'night';
  const s5 = Math.abs(u - C.REST[5]) < 0.4, s6 = Math.abs(u - C.REST[6]) < 0.4;
  const wa = night && s5 && (st.a || (marks & 2)) ? 1 : 0;
  st.aw += (wa - st.aw) * (C.reduce ? 1 : 1 - Math.exp(-dt * 1.6));
  const a5 = GATE_A[4];
  tmp.set(C.phone ? 0.3 : 0.46, C.phone ? 0.9 : 0.86, 0.5).unproject(C.camera).sub(C.camera.position).normalize();
  tmp2.copy(C.env.state.moonHome).lerp(tmp, st.aw).normalize();
  nm.uMoon.value.copy(tmp2);
  nm.uMoonR.value = 0.0265 + st.aw * 0.05;
  const wb = !night && s6 && (st.b || (marks & 2)) ? 1 : 0;
  st.bw += (wb - st.bw) * (C.reduce ? 1 : 1 - Math.exp(-dt * 1.6));
  disc.visible = st.bw > 0.01;
  if (disc.visible) {
    const a6 = GATE_A[5];
    const lift = (1 - st.bw) * -0.25;
    tmp.set(C.phone ? 0.3 : 0.5, (C.phone ? 0.9 : 0.86) + lift, 0.5).unproject(C.camera).sub(C.camera.position).normalize();
    disc.position.copy(C.camera.position).addScaledVector(tmp, 3000);
    disc.scale.setScalar(3000 * 0.22);
    disc.material.opacity = st.bw;
  }
}
