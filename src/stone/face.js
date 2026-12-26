/* Small details of the face. */
(function (K) {
  const KEY = 'bc-marks';
  const T = (() => {
    try {
      const s = atob('DUcPQ0xHLQkXCw8PF0tMTVQHTFtUNgEHAhIPExNFCw8RDAAEExdOFh8RBkEXRR0OEBFOEgYKGkEQChxBBQ0HEQYMAAZYRxM=');
      const k = 'vena';
      const b = new Uint8Array([...s].map((c, i) => c.charCodeAt(0) ^ k.charCodeAt(i % k.length)));
      return JSON.parse(new TextDecoder().decode(b));
    } catch (e) { return { a: '', b: '' }; }
  })();

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(m) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function count() { return Object.keys(load()).length; }
  function mark(id) {
    const m = load();
    if (m[id]) return false;
    m[id] = Date.now();
    save(m);
    return true;
  }
  K.faceDust = () => Math.min(1, count() * 0.3);

  K.initFace = function (api) {
    const { S, root } = api;
    const lost = root.hasAttribute('data-lost');
    if (lost) mark('r');
    S.dust = K.faceDust();

    K.painters.mark = ({ hx, item }) => {
      const r = item;
      hx.save();
      hx.fillStyle = 'rgb(123,123,123)';
      hx.textBaseline = 'alphabetic';
      hx.textAlign = 'center';
      hx.font = `600 ${Math.round(r.h * 0.4)}px "Inter Tight", Inter, system-ui, sans-serif`;
      hx.fillText(T.a, r.x + r.w * 0.5, r.y + r.h * 0.5);
      hx.font = `400 ${Math.max(10, Math.round(r.h * 0.125))}px Inter, system-ui, sans-serif`;
      hx.fillText(T.b, r.x + r.w * 0.5, r.y + r.h * 0.72, r.w * 0.74);
      hx.restore();
    };

    function layout() {
      if (lost) { S.patch = [0, 0, 0, 0]; return; }
      const phone = S.viewW < 700;
      const top = S.edgeTop;
      S.patch = phone ? [S.pageW * 0.26, top + 16, S.pageW * 0.72, 62] : [S.pageW * 0.64, top + 30, S.pageW * 0.3, 112];
    }

    function addItems(raster) {
      const [x, y, w, h] = S.patch;
      if (w > 0) raster.items.push({ k: 'p', name: 'mark', x, y, w, h });
    }

    let held = 0;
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
      const night = S.night > 0.5;
      const n = night ? [0.537, 0.143, 0.831] : [0.6194, -0.2428, 0.7466];
      const nl = Math.hypot(n[0], n[1], n[2]);
      const d = (hx * n[0] + hy * n[1] + hz * n[2]) / (hl * nl);
      return Math.pow(Math.max(0, d), night ? 200 : 400);
    }

    function step(dt) {
      if (!S.patch[2] || !S.onScreen) return false;
      const g = lightAt();
      held = g > 0.45 ? held + dt : Math.max(0, held - dt);
      if (held > 0.5 && mark('o')) { S.dust = K.faceDust(); return true; }
      return false;
    }

    // still deciding: keeps the frame loop going even when nothing else moves
    const busy = () => held > 0;

    return { layout, addItems, step, busy };
  };
})(window.StoneKit = window.StoneKit || {});
