// Reads the laid-out page and draws what is to be cut into tile images.
// Channels of a tile: R = ink in the letters, G = height (128 = the finished face), B = gold leaf.
import { painters } from './painters.js';

const OFF = 30000;

function fontOf(cs) {
  return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
}

export class Raster {
  constructor() {
    this.items = [];
    this.blocks = [];
    this.ascCache = new Map();
    this.final = document.createElement('canvas');
    this.height = document.createElement('canvas');
    this.fctx = this.final.getContext('2d', { willReadFrequently: false });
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
    const sx = window.scrollX, sy = window.scrollY;
    const items = [];
    const blocks = [];
    const range = document.createRange();
    const cutEls = [...document.querySelectorAll('[data-cut]')];
    for (const el of cutEls) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const fin = el.closest('[data-finish]');
      const bi = blocks.length;
      blocks.push({
        el, x: r.left + sx, y: r.top + sy, w: r.width, h: r.height,
        finish: fin ? parseFloat(fin.dataset.finish) : 0.6,
        hero: !!el.closest('.hero'), panel: !!(el.dataset.paint || el.dataset.figure || el.hasAttribute('data-panel')),
      });
      // text, unless a nested cut element will take it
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
        const dEl = p.closest('[data-depth]');
        const display = size > 40;
        const depth = display ? Math.min(118, size * 0.48) : Math.max(5, Math.min(40, size * 0.36));
        const blur = display ? size * 0.012 : Math.max(0.5, size * 0.036);
        const gild = !!p.closest('a, button');
        const soft = !!p.closest('.note, .yr, .when, .role, .credit, .hint, .slot, .fig-line, .exp-intro, .sky-day');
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
          items.push({ k: 't', t: m[0], x: rr.left + sx, y: rr.top + sy, w: rr.width, h: rr.height, font, asc, depth, blur, gild, soft, b: bi, size, display });
        }
      }
      // carved frames around buttons
      for (const b of el.querySelectorAll('button')) {
        if (b.closest('[data-cut]') !== el) continue;
        if (b.closest('.windows')) continue;
        const br = b.getBoundingClientRect();
        if (!br.width) continue;
        items.push({ k: 'f', x: br.left + sx, y: br.top + sy, w: br.width, h: br.height, on: b.getAttribute('aria-pressed') === 'true', el: b, b: bi });
      }
      if (el.dataset.paint) {
        items.push({ k: 'p', name: el.dataset.paint, el, x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
      }
    }
    this.items = items;
    this.blocks = blocks;
    return { items, blocks };
  }

  // draw tile k (page y from k*tileH) at ts texels per css px
  drawTile(k, pageW, tileH, ts, ctxState) {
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
          const f = 1 - (it.depth * part) / 128;
          const g = Math.round(255 * f);
          hx.shadowColor = `rgb(${g},${g},${g})`;
          hx.shadowBlur = Math.max(0.5, it.blur * bm * ts * 2);
          hx.fillText(it.t, it.x - OFF / ts, by);
        }
        hx.globalCompositeOperation = 'source-over';
      } else if (it.k === 'f') {
        // a carved groove round the button; gold when it is pressed
        hx.shadowColor = 'rgb(116,116,116)';
        hx.shadowBlur = 1.6 * ts;
        hx.shadowOffsetX = OFF;
        hx.strokeStyle = '#000';
        hx.lineWidth = it.on ? 2.4 : 1.6;
        roundRect(hx, it.x + 1 - OFF / ts, it.y + 1, it.w - 2, it.h - 2, 8);
        hx.stroke();
        if (it.on) {
          fx.strokeStyle = '#0000ff';
          fx.lineWidth = 2;
          roundRect(fx, it.x + 1, it.y + 1, it.w - 2, it.h - 2, 8);
          fx.stroke();
        }
      } else if (it.k === 'p') {
        const fn = painters[it.name];
        if (fn) {
          hx.shadowColor = 'transparent';
          fn({ fx, hx, ts, OFF, item: it, state: ctxState });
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

export function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
