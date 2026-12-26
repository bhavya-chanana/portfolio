/* Reads the laid-out face and draws what is to be cut into tile images.
   Channels of a tile: R = ink in the letters, G = height (128 = the finished face), B = gold leaf. */
(function (K) {
  const OFF = 30000;
  K.OFF = OFF;

  function fontOf(cs) {
    return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  }

  // a rectangle in the face's own coordinates (relative to its root element)
  K.localRect = function (el, root) {
    const r = el.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  };

  class Raster {
    constructor(root) {
      this.root = root;
      this.items = [];
      this.blocks = [];
      this.ascCache = new Map();
      this.final = document.createElement('canvas');
      this.height = document.createElement('canvas');
      this.fctx = this.final.getContext('2d');
      this.hctx = this.height.getContext('2d');
      this.measureCtx = document.createElement('canvas').getContext('2d');
    }

    ascent(font) {
      let a = this.ascCache.get(font);
      if (a === undefined) {
        const c = this.measureCtx;
        c.font = font;
        const m = c.measureText('Hg');
        a = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent * 1.1 || parseFloat(font) * 0.8;
        this.ascCache.set(font, a);
      }
      return a;
    }

    measure() {
      const o = this.root.getBoundingClientRect();
      const ox = o.left, oy = o.top;
      const items = [];
      const blocks = [];
      const range = document.createRange();
      for (const el of this.root.querySelectorAll('[data-cut]')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const fin = el.closest('[data-finish]');
        const bi = blocks.length;
        blocks.push({
          el, x: r.left - ox, y: r.top - oy, w: r.width, h: r.height,
          finish: fin ? parseFloat(fin.dataset.finish) : 0.6,
          panel: !!(el.dataset.paint || el.hasAttribute('data-panel')),
          chalk: el.hasAttribute('data-chalk'),
        });
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
          acceptNode: (n) => {
            const p = n.parentElement;
            if (!p || !n.data.trim()) return NodeFilter.FILTER_REJECT;
            if (p.closest('[data-cut]') !== el) return NodeFilter.FILTER_REJECT;
            if (p.closest('.sr, [data-nocut]')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          },
        });
        let node;
        while ((node = walker.nextNode())) {
          const p = node.parentElement;
          const cs = getComputedStyle(p);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          const font = fontOf(cs);
          const size = parseFloat(cs.fontSize);
          const display = size > 40;
          const depth = display ? Math.min(118, size * 0.48) : Math.max(5, Math.min(40, size * 0.36));
          const blur = display ? size * 0.012 : Math.max(0.5, size * 0.036);
          const gild = !!p.closest('a, button');
          const soft = !!p.closest('[data-soft]');
          const ls = cs.letterSpacing;
          const perChar = ls && ls !== 'normal' && parseFloat(ls) !== 0;
          const asc = this.ascent(font);
          const text = node.data;
          const re = perChar ? /\S/g : /\S+/g;
          let m;
          while ((m = re.exec(text))) {
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            const rects = range.getClientRects();
            if (!rects.length) continue;
            const rr = rects[0];
            if (!rr.width) continue;
            items.push({ k: 't', t: m[0], x: rr.left - ox, y: rr.top - oy, w: rr.width, h: rr.height, font, asc, depth, blur, gild, soft, b: bi, size, display });
          }
        }
        if (el.dataset.paint) {
          items.push({ k: 'p', name: el.dataset.paint, el, x: r.left - ox, y: r.top - oy, w: r.width, h: r.height });
        }
      }
      this.items = items;
      this.blocks = blocks;
      return { items, blocks };
    }

    // draw tile k (face y from k*tileH) at ts texels per css px
    drawTile(k, pageW, tileH, ts, state) {
      const W = Math.ceil(pageW * ts), H = Math.ceil(tileH * ts);
      const f = this.final, hc = this.height;
      if (f.width !== W || f.height !== H) { f.width = W; f.height = H; hc.width = W; hc.height = H; }
      const fx = this.fctx, hx = this.hctx;
      const top = k * tileH, bot = top + tileH;
      fx.setTransform(1, 0, 0, 1, 0, 0);
      fx.globalCompositeOperation = 'source-over';
      fx.fillStyle = '#000';
      fx.fillRect(0, 0, W, H);
      hx.setTransform(1, 0, 0, 1, 0, 0);
      hx.globalCompositeOperation = 'source-over';
      hx.shadowColor = 'transparent';
      hx.fillStyle = 'rgb(128,128,128)';
      hx.fillRect(0, 0, W, H);
      fx.setTransform(ts, 0, 0, ts, 0, -top * ts);
      hx.setTransform(ts, 0, 0, ts, 0, -top * ts);
      fx.globalCompositeOperation = 'lighter';
      fx.textBaseline = 'alphabetic';
      hx.textBaseline = 'alphabetic';

      const pad = 60;
      for (const it of this.items) {
        if (it.y + it.h + pad < top || it.y - pad > bot) continue;
        if (it.k === 't') {
          const by = it.y + it.asc;
          fx.font = it.font;
          fx.fillStyle = it.gild ? '#0000ff' : (it.display ? '#000000' : it.soft ? '#a80000' : '#ff0000');
          fx.fillText(it.t, it.x, by);
          hx.font = it.font;
          // a V-shaped cut: a crisp rim and a deeper middle, from layered blurs multiplied together
          hx.globalCompositeOperation = 'multiply';
          hx.shadowOffsetX = OFF;
          hx.shadowOffsetY = 0;
          hx.fillStyle = '#000';
          const layers = it.display ? [[0.5, 0.3], [0.3, 1.4], [0.2, 3.0]] : [[1, 1]];
          for (const [part, bm] of layers) {
            const g = Math.round(255 * (1 - (it.depth * part) / 128));
            hx.shadowColor = `rgb(${g},${g},${g})`;
            hx.shadowBlur = Math.max(0.5, it.blur * bm * ts * 2);
            hx.fillText(it.t, it.x - OFF / ts, by);
          }
          hx.globalCompositeOperation = 'source-over';
        } else if (it.k === 'p') {
          const fn = K.painters[it.name];
          if (fn) {
            hx.shadowColor = 'transparent';
            fn({ fx, hx, ts, OFF, item: it, state });
          }
        }
      }
      hx.shadowColor = 'transparent';
      hx.setTransform(1, 0, 0, 1, 0, 0);
      hx.globalCompositeOperation = 'multiply';
      hx.fillStyle = '#00ff00';
      hx.fillRect(0, 0, W, H);
      hx.globalCompositeOperation = 'source-over';
      fx.setTransform(1, 0, 0, 1, 0, 0);
      fx.globalCompositeOperation = 'lighter';
      fx.drawImage(hc, 0, 0);
      fx.globalCompositeOperation = 'source-over';
      return f;
    }
  }

  K.Raster = Raster;
})(window.StoneKit = window.StoneKit || {});
