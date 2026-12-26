// The four small working things, and today's letters, all in the stone.
import { pageRect, teamReliefRects, pulse } from './painters.js';

const TEAM = [
  { style: 'Fast entry', picks: [
    ['Duelist', 'Takes first contact on every entry.'],
    ['Duelist', 'Second in, to trade the first.'],
    ['Initiator', 'Flashes the site open before the push.'],
    ['Controller', 'Smokes two angles so the rush lands.'],
    ['Sentinel', 'Watches the flank while everyone goes.'],
  ] },
  { style: 'Information first', picks: [
    ['Initiator', 'Scouts the site before anyone commits.'],
    ['Initiator', 'A second scan to confirm the read.'],
    ['Controller', 'Cuts their vision once the read is in.'],
    ['Duelist', 'Turns the information into an early pick.'],
    ['Sentinel', 'Holds the other site alone with traps.'],
  ] },
  { style: 'Hold and retake', picks: [
    ['Sentinel', 'Anchors one site with traps and holds.'],
    ['Sentinel', 'Locks the second site down.'],
    ['Controller', 'Smokes the retake from range.'],
    ['Initiator', 'Clears corners ahead of the retake.'],
    ['Duelist', 'Lurks for the late flank.'],
  ] },
];

const SOIL = [
  { plant: 'Pearl millet, groundnut', feed: 'Urea in two split doses; little else needed at this pH.', next: 'Chickpea, to put nitrogen back.' },
  { plant: 'Barley, mustard', feed: 'Gypsum and compost to bring the pH down; water little and often.', next: 'Cluster bean, which copes with alkaline soil.' },
  { plant: 'Rice, finger millet', feed: 'Lime to lift the pH; hold back on nitrogen.', next: 'Green gram, before the next rice.' },
];

const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export function initDemos(api) {
  const { invalidate, reduce, S } = api;
  if (!document.querySelector('.demo-fire')) return { layout() {}, step() { return false; }, regions(a, b, P, n) { return n; }, ready: Promise.resolve(), st: {} };
  const st = {
    fire: { el: document.querySelector('.demo-fire'), full: false, lensR: 0, lx: 0, ly: 0, found: false, lastIn: 0 },
    team: { el: document.querySelector('.demo-team'), style: -1, rise: [0, 0, 0, 0, 0], t0: 0, wipe: 1 },
    soil: { el: document.querySelector('.demo-soil'), pick: -1, wipe: 1 },
    hemo: { el: document.querySelector('.demo-hemo'), prog: 0, holding: false, done: false },
    win: { hover: -1, letters: [] },
    rects: {},
  };

  // ---- fire: show the heat underneath ----
  const fireBtn = document.getElementById('fire-toggle');
  const fireStatus = document.getElementById('fire-status');
  fireBtn.addEventListener('click', () => {
    st.fire.full = !st.fire.full;
    fireBtn.setAttribute('aria-pressed', String(st.fire.full));
    fireBtn.textContent = st.fire.full ? 'Show the normal picture' : 'Show the heat view';
    if (st.fire.full) foundFire();
    invalidate(st.fire.el);
  });
  function foundFire() {
    if (st.fire.found) return;
    st.fire.found = true;
    fireStatus.textContent = 'Heat view: a hot spot behind the trees, marked with a box. The normal picture shows no smoke yet.';
  }

  // ---- team: five players step out ----
  const ol = document.querySelector('.team');
  ol.innerHTML = '<li><b>Pick a play style above.</b>Five players step out of the stone.</li><li></li><li></li><li></li><li></li>';
  const styleBtns = [...document.querySelectorAll('[data-style]')];
  styleBtns.forEach((b) => b.addEventListener('click', () => pickStyle(+b.dataset.style)));
  function pickStyle(i) {
    st.team.style = i;
    styleBtns.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    [...ol.children].forEach((li, k) => { const [role, why] = TEAM[i].picks[k]; li.innerHTML = `<b>${role}</b>${why}`; });
    st.team.t0 = performance.now();
    st.team.rise = [0, 0, 0, 0, 0];
    st.team.wipe = reduce.matches ? 1 : 0;
    st.team.w0 = performance.now();
    invalidate(st.team.el);
  }

  // ---- soil: pick a reading ----
  const dl = document.querySelector('.soil-out');
  dl.innerHTML = '<dd class="empty">Pick a reading above to see what it would say.</dd>';
  const soilBtns = [...document.querySelectorAll('[data-sample]')];
  soilBtns.forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.sample;
    st.soil.pick = i;
    soilBtns.forEach((x, j) => x.setAttribute('aria-pressed', String(i === j)));
    const r = SOIL[i];
    dl.innerHTML = `<dt>Plant</dt><dd>${r.plant}</dd><dt>Feed</dt><dd>${r.feed}</dd><dt>Next season</dt><dd>${r.next}</dd>`;
    st.soil.wipe = reduce.matches ? 1 : 0;
    st.soil.w0 = performance.now();
    invalidate(st.soil.el);
  }));

  // ---- hemo: hold to trace ----
  const hold = document.getElementById('hemo-hold');
  const startHold = () => {
    if (st.hemo.done || st.hemo.prog >= 1) { st.hemo.prog = 0; st.hemo.done = false; }
    st.hemo.holding = true;
  };
  const endHold = () => { st.hemo.holding = false; };
  hold.addEventListener('pointerdown', (e) => { e.preventDefault(); startHold(); hold.setPointerCapture && hold.setPointerCapture(e.pointerId); });
  hold.addEventListener('pointerup', endHold);
  hold.addEventListener('pointercancel', endHold);
  hold.addEventListener('lostpointercapture', endHold);
  hold.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); } });
  hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });
  hold.addEventListener('click', (e) => { if (reduce.matches) { st.hemo.prog = 1; st.hemo.done = true; } });
  hold.addEventListener('contextmenu', (e) => e.preventDefault());
  const hemoStage = st.hemo.el.querySelector('[data-stage]');

  // ---- today's letters ----
  const pick = window.LandsatDay ? window.LandsatDay.pick(new Date()) : null;
  const winUl = document.querySelector('.windows');
  const cap = document.querySelector('.window-caption');
  const dayEl = document.querySelector('.sky-day');
  const defaultCap = 'Point at a letter, or tab to it, to see where on Earth it is.';
  let ready = Promise.resolve();
  if (pick) {
    const d = new Date(pick.istDate + 'T00:00:00Z');
    const nice = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    dayEl.textContent = `Today’s set, for ${nice} in India, is number ${(pick.day % window.LandsatDay.TOTAL) + 1} of ${window.LandsatDay.TOTAL.toLocaleString('en-GB')}.`;
    winUl.setAttribute('data-cut', ''); winUl.setAttribute('data-panel', ''); winUl.setAttribute('data-finish', '0.9');
    winUl.innerHTML = pick.letters.map((l, i) => `<li><button type="button" data-win="${i}" aria-label="${l.ch}: ${l.place}"><img src="${l.src}" alt="" width="320" height="768" decoding="async"></button></li>`).join('');
    cap.textContent = defaultCap;
    const btns = [...winUl.querySelectorAll('button')];
    const show = (i) => {
      if (st.win.hover === i) return;
      st.win.hover = i;
      if (i < 0) cap.textContent = defaultCap;
      else { const l = pick.letters[i]; cap.textContent = `${l.ch}: ${l.place}. ${l.coords}${l.note ? ', ' + l.note : ''}.`; }
      invalidate(cap);
    };
    btns.forEach((b, i) => {
      b.addEventListener('pointerenter', () => show(i));
      b.addEventListener('focus', () => show(i));
      b.addEventListener('click', () => show(i));
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(-1); });
      b.addEventListener('blur', () => show(-1));
    });
    // the photos, side by side in one image for the stone to look through
    ready = Promise.all(pick.letters.map((l) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = l.src; })))
      .then((ims) => {
        const c = document.createElement('canvas'); c.width = 320 * 6; c.height = 768;
        const x = c.getContext('2d');
        ims.forEach((im, i) => { if (im) x.drawImage(im, i * 320, 0, 320, 768); });
        st.photos = c;
      });
  }

  function layout() {
    const r = st.rects;
    r.fireStage = pageRect(st.fire.el.querySelector('[data-stage]'));
    r.team = teamReliefRects();
    r.teamList = pageRect(ol);
    r.soil = pageRect(dl);
    r.hemo = pageRect(hemoStage);
    r.win = [...winUl.querySelectorAll('button')].map(pageRect);
  }

  function step(dt, P, now) {
    let moved = false;
    const r = st.rects;
    if (!r.fireStage) return false;
    // fire lens follows the hand over the picture
    const fs = r.fireStage;
    const px = P.x, py = P.y + S.scroll;
    const inside = S.pointerSeen && px > fs.x && px < fs.x + fs.w && py > fs.y && py < fs.y + fs.h;
    if (inside && (P.type === 'mouse' || P.down)) st.fire.lastIn = now;
    const want = (now - st.fire.lastIn < (P.type === 'mouse' ? 60 : 1600)) ? fs.w * 0.22 : 0;
    const k = reduce.matches ? 1 : 1 - Math.exp(-dt * 12);
    const nr = st.fire.lensR + (want - st.fire.lensR) * k;
    if (Math.abs(nr - st.fire.lensR) > 0.05) moved = true;
    st.fire.lensR = nr;
    if (inside && (st.fire.lx !== px || st.fire.ly !== py)) { st.fire.lx = px; st.fire.ly = py; moved = true; }
    if (st.fire.lensR > fs.w * 0.15) {
      const hx = fs.x + fs.w * 0.69, hy = fs.y + fs.h * 0.6;
      if (Math.hypot(st.fire.lx - hx, st.fire.ly - hy) < st.fire.lensR * 0.7) foundFire();
    }
    // team rising one after another
    if (st.team.style >= 0) {
      const t = (now - st.team.t0) / 1000;
      for (let i = 0; i < 5; i++) {
        const target = reduce.matches ? 1 : ease((t - i * 0.12) / 0.55);
        if (Math.abs(target - st.team.rise[i]) > 1e-3) { st.team.rise[i] = target; moved = true; }
      }
      if (st.team.wipe < 1) { st.team.wipe = ease((now - st.team.w0) / 650); if ((now - st.team.w0) >= 650) st.team.wipe = 1; moved = true; }
    }
    if (st.soil.wipe < 1) { st.soil.wipe = ease((now - st.soil.w0) / 750); if ((now - st.soil.w0) >= 750) st.soil.wipe = 1; moved = true; }
    // tracing the sample wave
    if (st.hemo.holding && st.hemo.prog < 1) {
      st.hemo.prog = Math.min(1, st.hemo.prog + dt * (reduce.matches ? 10 : 0.32));
      moved = true;
      if (st.hemo.prog >= 1) st.hemo.done = true;
      if (!reduce.matches && Math.random() < 0.5) {
        const h = r.hemo;
        const x = h.x + 16 + st.hemo.prog * (h.w - 32);
        const y = h.y + h.h * 0.78 - pulse(st.hemo.prog) * h.h * 0.5;
        api.spawnDust && api.spawnDust(x, y, 0.6);
      }
    }
    if (st.photos && !st.photosSent) { st.photosSent = true; api.setPhotos && api.setPhotos(st.photos); moved = true; }
    return moved;
  }

  function regions(reg, regP, P, n) {
    const r = st.rects;
    if (!r.fireStage) return n;
    const put = (rc, a, b, c, d) => { if (n >= 20 || !rc) return; reg.set([rc.x, rc.y, rc.w, rc.h], n * 4); regP.set([a, b, c, d], n * 4); n++; };
    const fs = r.fireStage;
    put(fs, 1, st.fire.lx, st.fire.ly, st.fire.full ? -1 : st.fire.lensR);
    r.team.forEach((rc, i) => put(rc, 3, st.team.style >= 0 ? st.team.rise[i] : 0, 0, 0));
    put(r.teamList && { x: r.teamList.x + 68, y: r.teamList.y, w: r.teamList.w - 68, h: r.teamList.h }, 2, st.team.wipe, 0, 0);
    put(r.soil, 2, st.soil.wipe, 0, 0);
    put(r.hemo, 2, st.hemo.prog, -2.3, 0);
    (r.win || []).forEach((rc, i) => put(rc, 4, i, 1, st.win.hover === i ? 1 : 0));
    return n;
  }

  return { layout, step, regions, ready, st };
}
