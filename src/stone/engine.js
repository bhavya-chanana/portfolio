/* The carved stone: input, carving, light, chips and the frame loop.
   CarvedStone.mount(root, { noDamage }) cuts every [data-cut] element inside root into a stone face
   drawn on root's canvas.stone. Returns null when WebGL2 isn't available (the plain text stays). */
(function (K) {
  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const html = document.documentElement;
  const isNight = () => html.dataset.theme === 'dark';
  const TILE_H = K.TILE_H;

  // a seeded random so the face looks the same on every visit
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  let active = null;

  function mount(root, opts) {
    opts = opts || {};
    const canvas = root.querySelector('canvas.stone');
    if (!canvas) return null;
    let stone;
    try { stone = new K.Stone(canvas); } catch (e) { return null; }
    const reduce = () => reduceMQ.matches;

    const S = {
      viewW: 0, viewH: 0, pageW: 0, pageH: 0, scale: 1, dpr: 1, time: 0, quality: 1,
      night: isNight() ? 1 : 0, nightTarget: isNight() ? 1 : 0,
      px: 0.12, py: 0.3, spx: 0.12, spy: 0.3, sun: [-0.7, -0.45, 0.55], flame: [300, 400, 64], flameS: [300, 400], flameOn: 1, flicker: 1,
      pointerSeen: false, dirty: true, blocks: [], jobs: [],
      damage: [0, 0, 0, 0], patch: [0, 0, 0, 0], shade: [-1e5, -1e5 + 1, -1e5, -1e5 + 1], edgeTop: 30, ground: 1e9,
      reg: new Float32Array(32), regP: new Float32Array(32), regN: 0,
      dust: 0, steps: 10, tileDirty: new Set(), needMeasure: false, onScreen: true, rect: null,
    };
    const raster = new K.Raster(root);
    const parts = { chips: [], dust: [], motes: [], buf: new Float32Array(1024 * 8) };
    const face = K.initFace({ S, root });
    const P = { x: -1, y: -1, lx: 0, ly: 0, down: false, type: 'mouse', queue: [], lastT: 0, downX: 0, downY: 0, fresh: true };
    let raf = 0, last = performance.now(), ft = 16, slow = 0, alive = true, started = false;

    if (storeGet('bc-cut')) { const h = root.querySelector('[data-hint]'); if (h) h.remove(); }

    // ---------- size and layout ----------
    function layout(first) {
      const w = root.clientWidth, h = root.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const phone = w < 700;
      S.dpr = dpr;
      S.steps = phone ? 10 : 13;
      const sizeChanged = w !== S.viewW || h !== S.viewH;
      const widthChanged = w !== S.viewW;
      S.viewW = w; S.viewH = h;
      S.scale = dpr * (phone ? 0.86 : 1) * S.quality;
      stone.resize(w, h, S.scale);
      if (!first && !sizeChanged) { S.dirty = true; return; }
      S.pageW = w; S.pageH = h;
      const ts = Math.min(phone ? 2 : 1.5, Math.max(1.25, dpr));
      stone.setPage(w, h, ts);
      S.tileScale = ts;
      measure();
      if (first || widthChanged) planCarve();
      S.dirty = true;
    }

    function measure() {
      const phone = S.viewW < 700;
      // the block's rough top edge sits below the strip of air that holds the nav
      S.edgeTop = phone ? 60 : 70;
      face.layout();
      raster.measure();
      face.addItems(raster);
      S.blocks = raster.blocks;
      const W = S.pageW, H = S.pageH;
      S.ground = H; // the foot of the stone
      S.damage = opts.noDamage ? [0, 0, 0, 0] : phone ? [W * 0.42, H * 0.56, W * 0.56, H * 0.2] : [W * 0.64, H * 0.5, W * 0.3, H * 0.34];
      // one long shadow across the face from a window out of sight; the rest is in the sun
      const uA = 0.502 * W * 0.52 + 0.865 * H * 0.36;
      S.shade = phone ? [uA + 160, uA + 160 + Math.max(420, H * 0.5), -1e5, -1e5 + 1] : [uA, uA + Math.max(700, H * 0.85), -1e5, -1e5 + 1];
      stone.dropTiles();
      S.tileDirty.clear();
      S.needMeasure = false;
    }

    // ---------- the face is roughed out round the words ----------
    function planCarve() {
      const R = rng(1501);
      const jobs = [];
      const areas = S.blocks.map(() => []);
      for (const it of raster.items) {
        if (it.b === undefined || S.blocks[it.b].panel) continue;
        const list = areas[it.b];
        const h = it.size * 1.25;
        const cy = it.y + it.h / 2;
        let line = list.find((l) => Math.abs(l.cy - cy) < h * 0.45);
        if (!line) { line = { cy, x0: it.x, x1: it.x + it.w, y0: it.y, y1: it.y + it.h, s: h }; list.push(line); }
        line.x0 = Math.min(line.x0, it.x); line.x1 = Math.max(line.x1, it.x + it.w);
        line.y0 = Math.min(line.y0, it.y); line.y1 = Math.max(line.y1, it.y + it.h);
      }
      S.blocks.forEach((b, bi) => {
        if (b.chalk) return;
        let rects;
        if (b.panel || !areas[bi].length) rects = [{ x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h, px: 14, py: 14 }];
        else rects = areas[bi].map((l) => ({ x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, px: Math.max(14, l.s * 0.5), py: Math.max(8, l.s * 0.22) }));
        const base = (R() - 0.5) * 0.3 + (bi % 2 ? 0.55 : -0.55);
        const rows = [];
        for (const a of rects) {
          // the worked zone: finished at the words, rougher and shallower toward the untouched stone
          const M = S.viewW < 700 ? 16 : 30;
          const x0 = a.x0 - a.px - M, x1 = a.x1 + a.px + M, y0 = a.y0 - a.py - M * 0.7, y1 = a.y1 + a.py + M * 0.7;
          const ix0 = a.x0 - a.px * 0.8, ix1 = a.x1 + a.px * 0.8, iy0 = a.y0 - a.py * 0.8, iy1 = a.y1 + a.py * 0.8;
          const span = Math.max(12, a.px * 0.3 + M);
          for (let y = y0; y <= y1; y += 8) {
            const ang = base + (R() - 0.5) * 0.25;
            const st = [];
            for (let x = x0 + R() * 8; x <= x1; x += 12) {
              const dx = Math.max(ix0 - x, 0, x - ix1), dy = Math.max(iy0 - y, 0, y - iy1);
              const t = Math.min(1, Math.hypot(dx, dy * 1.4) / span);
              if (t > 0 && R() < t * t * 0.75) continue;
              const k = t * t * (3 - 2 * t), kf = Math.max(0, (t - 0.45) / 0.55);
              const str0 = (b.panel ? 0.68 : 0.66) + R() * 0.12;
              const fin = Math.min(1, Math.max(0, b.finish + (R() - 0.5) * 0.06));
              st.push(x + (R() - .5) * 5, y + (R() - .5) * 4, ang + (R() - .5) * (.16 + k * .5), 32 + R() * 14 - k * 10, 19 + R() * 6 - k * 6,
                str0 * (1 - k * 0.62), fin + (0.05 - fin) * kf, R());
            }
            rows.push({ y, st });
          }
        }
        rows.sort((p, q) => p.y - q.y);
        jobs.push({ rows, next: 0 });
      });
      S.jobs = jobs;
      for (const j of jobs) {
        for (const row of j.rows) {
          const st = row.st;
          for (let i = 0; i < st.length; i += 8) stone.stamp(st[i], st[i + 1], st[i + 2], st[i + 3], st[i + 4], st[i + 5], st[i + 6], st[i + 7]);
        }
      }
      stone.flushStamps();
    }

    // ---------- the hand ----------
    function local(cx, cy) { const r = S.rect; return [cx - r.left, cy - r.top]; }
    function isUI(t) { return t && t.closest && t.closest('a, button, input, textarea, label'); }

    function onMove(e) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      const list = evs && evs.length ? evs : [e];
      for (const ev of list) P.queue.push(ev.clientX, ev.clientY);
      P.type = e.pointerType; P.x = e.clientX; P.y = e.clientY; P.lastT = performance.now();
      if (!S.pointerSeen) { S.pointerSeen = true; P.fresh = true; }
      kick();
    }
    function onDown(e) {
      P.down = true; P.type = e.pointerType; P.x = e.clientX; P.y = e.clientY; P.downX = e.clientX; P.downY = e.clientY;
      P.queue.length = 0; P.fresh = true; S.pointerSeen = true; P.lastT = performance.now();
      if (e.pointerType !== 'mouse') { S.rect = root.getBoundingClientRect(); const [x, y] = local(e.clientX, e.clientY); S.px = x / S.viewW; S.py = y / S.viewH; }
      kick();
    }
    function onUp(e) {
      if (P.down && e.type === 'pointerup' && Math.hypot(e.clientX - P.downX, e.clientY - P.downY) < 6 && !isUI(e.target)) {
        S.rect = root.getBoundingClientRect();
        const [x, y] = local(e.clientX, e.clientY);
        strike(x, y);
      }
      P.down = false;
      kick();
    }
    function onLeave(e) {
      P.fresh = true; P.queue.length = 0;
      if (S.rect && P.x >= 0) { const [x, y] = local(P.x, P.y); S.parked = [x, y, P.type]; P.x = -1; }
    }

    function strike(x, y) {
      const a = Math.random() * 6.28;
      stone.stamp(x, y, a, 30, 26, 0.6, 0.82, Math.random());
      stone.stamp(x + 6, y + 3, a + 1.2, 24, 20, 0.45, 0.82, Math.random());
      if (!reduce()) { for (let i = 0; i < 6; i++) spawnChip(x, y, a, 1); spawnDust(x, y, 1); }
      noteCut(8);
      S.dirty = true;
    }

    let cutCount = 0, cutOnce = !!storeGet('bc-cut');
    function noteCut(n) {
      if (cutOnce) return;
      cutCount += n;
      if (cutCount > 60) { cutOnce = true; storeSet('bc-cut', '1'); }
    }

    function pointerCarve() {
      if (!S.pointerSeen) return false;
      const q = P.queue;
      if (!q.length) return false;
      const mouse = P.type === 'mouse';
      const hover = mouse && !P.down;
      const str = hover ? 0.16 : (mouse ? 0.5 : 0.42);
      const len = hover ? 34 : 46, wid = hover ? 24 : 34;
      let any = false;
      for (let i = 0; i < q.length; i += 2) {
        const [x, y] = local(q[i], q[i + 1]);
        if (P.fresh) { P.lx = x; P.ly = y; P.fresh = false; continue; }
        const dx = x - P.lx, dy = y - P.ly;
        const d = Math.hypot(dx, dy);
        if (d < 4) continue;
        if (d > 90 || (!mouse && !P.down)) { P.lx = x; P.ly = y; continue; }
        const ang = Math.atan2(dy, dx);
        const steps = Math.ceil(d / 7);
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const sx = P.lx + dx * t, sy = P.ly + dy * t;
          stone.stamp(sx, sy, ang + (Math.random() - .5) * .2, len, wid, str, 0.86, Math.random());
          if (!reduce()) {
            const chipP = hover ? 0.05 : 0.5;
            if (Math.random() < chipP * Math.min(2, d / 10)) spawnChip(sx, sy, ang, hover ? 0.55 : 1);
            if (Math.random() < (hover ? 0.06 : 0.22)) spawnDust(sx, sy, hover ? 0.5 : 1);
          }
        }
        P.lx = x; P.ly = y;
        any = true;
        noteCut(steps);
      }
      q.length = 0;
      return any;
    }

    // ---------- chips, dust and motes ----------
    const CHIP_MAX = 220, DUST_MAX = 160, MOTE_N = 90;
    function spawnChip(x, y, ang, power) {
      const c = parts.chips;
      if (c.length >= CHIP_MAX) c.shift();
      const side = Math.random() < 0.5 ? -1 : 1;
      const a = ang + side * (1.2 + Math.random() * 0.9);
      const sp = (120 + Math.random() * 300) * power;
      c.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (160 + Math.random() * 200) * power, r: Math.random() * 6.28, vr: (Math.random() - .5) * 18,
        s: 1.8 + Math.random() * Math.random() * 7 * power + 1, seed: Math.random() * 100, tilt: Math.random() * 6.28, vt: (Math.random() - .5) * 20, life: 0, rest: 0 });
    }
    function spawnDust(x, y, power) {
      const d = parts.dust;
      if (d.length >= DUST_MAX) d.shift();
      d.push({ x: x + (Math.random() - .5) * 10, y: y + (Math.random() - .5) * 10, vx: (Math.random() - .5) * 40, vy: -14 - Math.random() * 30, s: 8 + Math.random() * 10, a: 0.75 * power, life: 0, max: 1.4 + Math.random() * 1.4 });
    }
    function initMotes() {
      parts.motes = [];
      for (let i = 0; i < MOTE_N; i++) parts.motes.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, s: 0.8 + Math.random() * 1.8, ph: Math.random() * 100, vx: 0, vy: 0 });
    }

    function stepParticles(dt) {
      const buf = parts.buf;
      let n = 0;
      const bottom = S.pageH + 40;
      const chips = parts.chips;
      for (let i = chips.length - 1; i >= 0; i--) {
        const c = chips[i];
        c.life += dt;
        // it comes to rest at the foot of the stone, on the page
        const floor = S.ground - c.s * 0.5;
        if (c.rest) {
          c.y = floor; c.vx *= Math.exp(-6 * dt); c.x += c.vx * dt;
          c.rest += dt;
          if (c.rest > 5) { chips.splice(i, 1); }
          continue;
        }
        c.vy += 1500 * dt; c.vx *= Math.exp(-0.6 * dt);
        c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.vr * dt; c.tilt += c.vt * dt;
        if (c.y >= floor && c.vy > 0) {
          c.y = floor;
          if (c.vy < 160) { c.rest = 0.001; c.vy = 0; c.vr = 0; c.vt = 0; }
          else { c.vy *= -0.28; c.vx *= 0.55; c.vr *= 0.5; c.vt *= 0.5; }
        }
        if (c.y > bottom || c.life > 9) chips.splice(i, 1);
      }
      const dust = parts.dust;
      for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i];
        d.life += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= Math.exp(-1.5 * dt); d.vy = d.vy * Math.exp(-1.2 * dt) + 6 * dt; d.s += 14 * dt;
        if (d.life > d.max) dust.splice(i, 1);
      }
      const still = reduce();
      if (!still) {
        // motes: air between you and the stone
        const near = S.pointerSeen && P.lastT > performance.now() - 120;
        const [hx, hy] = near ? local(P.x, P.y) : [0, 0];
        for (const m of parts.motes) {
          m.ph += dt;
          m.x += (Math.sin(m.ph * 0.31 + m.z * 7) * 0.004 + m.vx) * dt;
          m.y += (Math.cos(m.ph * 0.23 + m.z * 3) * 0.003 - 0.002 + m.vy) * dt;
          m.vx *= Math.exp(-1.2 * dt); m.vy *= Math.exp(-1.2 * dt);
          if (near) {
            const dx = m.x * S.viewW - hx, dy = m.y * S.viewH - hy, d2 = dx * dx + dy * dy;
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
      if (!still) for (const m of parts.motes) put(m.x * S.viewW, m.y * S.viewH, m.s * (S.night > .5 ? 1.2 : 1), 0, 2, 0.55 * m.z, m.ph, 0);
      for (const d of dust) put(d.x, d.y, d.s, 0, 1, d.a * (1 - d.life / d.max), 0, 0);
      for (const c of chips) put(c.x, c.y, c.s, c.r, 0, c.rest > 3.5 ? Math.max(0, (5 - c.rest) / 1.5) : 1, c.seed, c.tilt);
      if (S.night > 0.02 && S.flameOn > 0.01) put(S.flameS[0], S.flameS[1], 13, 0, 3, Math.min(1, S.night * 1.4) * S.flameOn, 0, 0);
      return n;
    }

    // ---------- tiles ----------
    function ensureTiles(now) {
      if (S.needMeasure) { measure(); }
      if (S.tileDirty.size) { stone.dropTiles(); S.tileDirty.clear(); S.dirty = true; }
      const k1 = Math.min(63, Math.floor((S.pageH + 80) / TILE_H));
      const keep = new Set();
      for (let k = 0; k <= k1; k++) keep.add(k);
      let uploaded = false;
      for (let k = 0; k <= k1; k++) {
        if (k * TILE_H >= S.pageH + 80) break;
        if (!stone.hasTile(k)) { stone.uploadTile(k, raster.drawTile(k, S.pageW, TILE_H, S.tileScale, S), now, keep); uploaded = true; }
        else stone.touchTile(k, now);
      }
      return uploaded;
    }

    // ---------- the loop ----------
    function kick() {
      if (!raf && alive && started && S.onScreen) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    function frame(now) {
      raf = 0;
      window.CarvedStone.frames++;
      if (!alive || !S.onScreen) return;
      const still = reduce();
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      ft = ft * 0.95 + (now - last) * 0.05;
      last = now;
      S.time += dt;
      S.rect = root.getBoundingClientRect();
      let dirty = S.dirty;

      // theme
      if (S.night !== S.nightTarget) {
        if (still) S.night = S.nightTarget;
        else {
          S.night += (S.nightTarget - S.night) * (1 - Math.exp(-dt * 5));
          if (Math.abs(S.night - S.nightTarget) < 0.002) S.night = S.nightTarget;
        }
        dirty = true;
      }
      // the light follows the hand
      if (S.pointerSeen && P.type === 'mouse' && P.x >= 0 && (!S.keyLight || now - S.keyLight > 2500)) {
        const [x, y] = local(P.x, P.y);
        S.px = Math.min(1, Math.max(0, x / S.viewW)); S.py = Math.min(1, Math.max(0, y / S.viewH));
      }
      const kL = still ? 1 : 1 - Math.exp(-dt * 5);
      const ox = S.spx, oy = S.spy;
      S.spx += (S.px - S.spx) * kL; S.spy += (S.py - S.spy) * kL;
      if (Math.abs(S.spx - ox) + Math.abs(S.spy - oy) > 1e-4) dirty = true;
      const az = -2.75 + 2.45 * S.spx;
      const el = 0.40 - 0.30 * S.spy;
      S.sun = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
      // the flame goes where the hand is
      let fx, fy;
      if (S.pointerSeen && P.x >= 0) {
        const [x, y] = local(P.x, P.y);
        fx = x - (P.type === 'mouse' ? 26 : 0); fy = y - (P.type === 'mouse' ? 38 : 70);
        S.parked = null;
      } else if (S.parked) { fx = S.parked[0] - (S.parked[2] === 'mouse' ? 26 : 0); fy = S.parked[1] - (S.parked[2] === 'mouse' ? 38 : 70); }
      else if (S.keyFlame) { fx = S.px * S.viewW; fy = S.py * S.viewH; }
      else { fx = S.viewW * (S.viewW < 700 ? 0.74 : 0.2); fy = S.viewH * (S.viewW < 700 ? 0.5 : 0.6); }
      const kf = still ? 1 : 1 - Math.exp(-dt * 28);
      const nfx = S.flameS[0] + (fx - S.flameS[0]) * kf, nfy = S.flameS[1] + (fy - S.flameS[1]) * kf;
      if (S.night > 0.001 && Math.abs(nfx - S.flameS[0]) + Math.abs(nfy - S.flameS[1]) > 0.05) dirty = true;
      S.flameS = [nfx, nfy];
      S.flame = [nfx, nfy, 64];
      S.flicker = still ? 1 : 1 + 0.05 * Math.sin(S.time * 11.3) + 0.035 * Math.sin(S.time * 23.7 + 1.3) + 0.02 * Math.sin(S.time * 41.1);

      // carving
      let carved = pointerCarve();
      if (face.step(dt)) dirty = true;
      if (stone.flushStamps() || carved) dirty = true;
      if (ensureTiles(now)) dirty = true;

      let rn = 0;
      for (const b of S.blocks) if (b.chalk && rn < 8) { S.reg.set([b.x - 6, b.y - 6, b.w + 12, b.h + 12], rn * 4); S.regP.set([5, 0, 0, 0], rn * 4); rn++; }
      S.regN = rn;

      if (dirty) {
        stone.renderStone({
          scroll: 0, time: S.time, night: S.night, flameOn: S.flameOn, dust: S.dust, sun: S.sun, flame: S.flame,
          damage: S.damage, patch: S.patch, shade: S.shade, edgeTop: S.edgeTop, ground: S.ground, steps: S.steps,
          regN: S.regN, reg: S.reg, regP: S.regP,
        });
        S.dirty = false;
      }
      const n = stepParticles(dt);
      stone.composite({ shade: S.shade, scroll: 0, time: S.time, night: S.night, flicker: S.flicker, flameOn: S.flameOn, flameS: S.flameS, sun: S.sun }, parts.buf, n);
      if (!root.classList.contains('is-cut')) requestAnimationFrame(() => root.classList.add('is-cut'));

      // if this device can't keep up, draw the stone with fewer pixels
      if (dirty && ft > 26) { slow++; if (slow > 40 && S.quality > 0.6) { S.quality *= 0.85; slow = 0; layout(false); } } else slow = Math.max(0, slow - 1);

      const busy = !still || dirty || S.night !== S.nightTarget || parts.chips.length || parts.dust.length || P.queue.length || S.dirty || face.busy();
      if (busy) raf = requestAnimationFrame(frame);
    }

    // ---------- light from the keyboard ----------
    function nudge(dx, dy) {
      if (!S.onScreen || !started) return false;
      S.px = Math.min(1, Math.max(0, S.px + dx));
      S.py = Math.min(1, Math.max(0, S.py + dy));
      S.keyLight = performance.now();
      if (!S.pointerSeen || P.type !== 'mouse') { S.keyFlame = true; P.x = -1; S.pointerSeen = false; }
      S.dirty = true;
      kick();
      return true;
    }

    // ---------- watching ----------
    const mo = new MutationObserver(() => { const t = isNight() ? 1 : 0; if (t !== S.nightTarget) { S.nightTarget = t; S.dirty = true; kick(); } });
    mo.observe(html, { attributes: true, attributeFilter: ['data-theme'] });

    let io = null;
    function setOnScreen(v) {
      if (v === S.onScreen) return;
      S.onScreen = v;
      if (v) kick();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    if ('IntersectionObserver' in window) {
      // the stone stops drawing while it is scrolled out of view
      io = new IntersectionObserver((entries) => {
        setOnScreen(entries[entries.length - 1].isIntersecting);
      }, { threshold: 0 });
      io.observe(root);
    }

    let rt = 0;
    const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { layout(false); kick(); }, 120); };
    const onFonts = () => { S.needMeasure = true; S.tileDirty.add('all'); kick(); };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); destroy(); root.classList.remove('is-cut'); html.classList.remove('stone-on'); });

    function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      mo.disconnect();
      io && io.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('pointerleave', onLeave);
      removeEventListener('resize', onResize);
      if (active === api) active = null;
    }

    async function boot() {
      try {
        await Promise.race([
          Promise.all([
            document.fonts.load('600 100px "Inter Tight"'), document.fonts.load('500 30px "Inter Tight"'),
            document.fonts.load('400 16px "Inter"'), document.fonts.load('500 16px "Inter"'),
          ]),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
      } catch (e) {}
      if (!alive) return;
      html.classList.add('stone-on');
      S.rect = root.getBoundingClientRect();
      layout(true);
      root.addEventListener('pointermove', onMove, { passive: true });
      root.addEventListener('pointerdown', onDown, { passive: true });
      root.addEventListener('pointerup', onUp, { passive: true });
      root.addEventListener('pointercancel', onUp, { passive: true });
      root.addEventListener('pointerleave', onLeave, { passive: true });
      addEventListener('resize', onResize);
      if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', onFonts);
      initMotes();
      started = true;
      S.dirty = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    const api = { destroy, nudge, state: S };
    active = api;
    boot();
    return api;
  }

  window.CarvedStone = {
    mount,
    frames: 0,
    nudge(dx, dy) { return active ? active.nudge(dx, dy) : false; },
  };
})(window.StoneKit = window.StoneKit || {});
