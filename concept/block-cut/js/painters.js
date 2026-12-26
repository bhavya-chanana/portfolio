// Reliefs drawn into the height channel for the working demos.
// Grey 128 is the finished face; darker is cut in, lighter stands proud.

export function pageRect(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
}

function soft(c, ts, OFF, grey, blur, path, stroke) {
  c.save();
  c.translate(-OFF / ts, 0);
  c.shadowOffsetX = OFF;
  c.shadowOffsetY = 0;
  c.shadowBlur = Math.max(0.5, blur * ts * 2);
  const g = Math.max(0, Math.min(255, Math.round(grey)));
  c.shadowColor = `rgb(${g},${g},${g})`;
  c.beginPath();
  path(c);
  if (stroke) { c.strokeStyle = '#000'; c.lineWidth = stroke; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  else { c.fillStyle = '#000'; c.fill(); }
  c.restore();
}

function rr(c, x, y, w, h, r) {
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

// a sample pulse wave (drawn for the demo, not measured)
export function pulse(t) {
  const beats = 4.4;
  const ph = (t * beats) % 1;
  const sys = Math.exp(-Math.pow((ph - 0.16) / 0.065, 2));
  const dia = 0.38 * Math.exp(-Math.pow((ph - 0.44) / 0.09, 2));
  const notch = -0.07 * Math.exp(-Math.pow((ph - 0.33) / 0.03, 2));
  const drift = 0.06 * Math.sin(t * 6.283 * 0.9);
  return sys + dia + notch + drift;
}

export function teamReliefRects() {
  const out = [];
  const lis = document.querySelectorAll('.team li');
  for (const li of lis) {
    const r = pageRect(li);
    out.push({ x: r.x, y: r.y + 2, w: 60, h: 60 });
  }
  return out;
}

export const painters = {
  fire({ hx, ts, OFF, item }) {
    const st = item.el.querySelector('[data-stage]');
    if (!st) return;
    const s = pageRect(st);
    // the sunken picture panel
    soft(hx, ts, OFF, 92, 2.2, (c) => rr(c, s.x, s.y, s.w, s.h, 6));
    const X = (u) => s.x + u * s.w, Y = (v) => s.y + v * s.h;
    // far hills
    soft(hx, ts, OFF, 101, 9, (c) => {
      c.moveTo(X(0), Y(1)); c.lineTo(X(0), Y(.58));
      for (let i = 0; i <= 20; i++) { const u = i / 20; c.lineTo(X(u), Y(.52 - .08 * Math.sin(u * 5.1 + .6) - .05 * Math.sin(u * 11.3))); }
      c.lineTo(X(1), Y(1)); c.closePath();
    });
    // near ground
    soft(hx, ts, OFF, 110, 5, (c) => {
      c.moveTo(X(0), Y(1)); c.lineTo(X(0), Y(.74));
      for (let i = 0; i <= 20; i++) { const u = i / 20; c.lineTo(X(u), Y(.72 - .03 * Math.sin(u * 7.0 + 1.1))); }
      c.lineTo(X(1), Y(1)); c.closePath();
    });
    // a sun, low
    soft(hx, ts, OFF, 104, 3, (c) => c.arc(X(.18), Y(.22), s.h * .06, 0, 6.283));
    // a row of conifers along the ridge
    const trees = [.5, .55, .59, .63, .67, .71, .75, .8, .86, .91];
    trees.forEach((u, i) => {
      const hgt = s.h * (.2 + .06 * Math.sin(i * 2.3)), w = hgt * .42, base = Y(.73 - .02 * Math.sin(i));
      soft(hx, ts, OFF, 124, 1.6, (c) => { c.moveTo(X(u), base - hgt); c.lineTo(X(u) + w / 2, base); c.lineTo(X(u) - w / 2, base); c.closePath(); });
    });
    // a shed with a pitched roof
    soft(hx, ts, OFF, 120, 1.2, (c) => { c.rect(X(.24), Y(.6), s.w * .12, s.h * .14); });
    soft(hx, ts, OFF, 126, 1.2, (c) => { c.moveTo(X(.225), Y(.605)); c.lineTo(X(.3), Y(.5)); c.lineTo(X(.375), Y(.605)); c.closePath(); });
    soft(hx, ts, OFF, 100, 1, (c) => { c.rect(X(.285), Y(.66), s.w * .025, s.h * .08); });
  },

  team({ hx, fx, ts, OFF, item }) {
    const rects = teamReliefRects();
    for (const r of rects) {
      // a sunk niche, and a bust in it
      soft(hx, ts, OFF, 104, 2, (c) => rr(c, r.x, r.y, r.w, r.h, Math.min(r.w, r.h) * .22));
      const cx = r.x + r.w / 2;
      const headR = Math.min(r.w * .2, r.h * .14);
      const top = r.y + r.h * .16;
      soft(hx, ts, OFF, 150, headR * .55, (c) => c.arc(cx, top + headR, headR, 0, 6.283));
      soft(hx, ts, OFF, 146, r.w * .12, (c) => {
        const sy = top + headR * 2.25, sw = r.w * .74;
        c.moveTo(cx - sw * .2, sy); c.quadraticCurveTo(cx - sw * .5, sy + 4, cx - sw * .5, r.y + r.h * .92);
        c.lineTo(cx + sw * .5, r.y + r.h * .92); c.quadraticCurveTo(cx + sw * .5, sy + 4, cx + sw * .2, sy); c.closePath();
      });
    }
  },

  hemo({ hx, fx, ts, OFF, item }) {
    const st = item.el.querySelector('[data-stage]');
    if (!st) return;
    const s = pageRect(st);
    soft(hx, ts, OFF, 114, 2, (c) => rr(c, s.x, s.y, s.w, s.h, 6));
    // faint ruled lines, like a strip of chart paper cut in stone
    for (let i = 1; i < 4; i++) soft(hx, ts, OFF, 110, .6, (c) => { c.moveTo(s.x + 10, s.y + s.h * i / 4); c.lineTo(s.x + s.w - 10, s.y + s.h * i / 4); }, .8);
    const path = (c) => {
      const n = 220;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = s.x + 16 + t * (s.w - 32);
        const y = s.y + s.h * .78 - pulse(t) * s.h * .5;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
    };
    soft(hx, ts, OFF, 80, 1.3, path, 3.6);
    fx.save();
    fx.strokeStyle = '#a00000';
    fx.lineWidth = 2;
    fx.lineJoin = 'round';
    fx.beginPath(); path(fx); fx.stroke();
    fx.restore();
  },
};

// The study for the figure, drawn in charcoal on the rough face before any cutting.
export const STUDY = { w: 300, h: 340, pa: [73, 142],
  // where the cutting has already begun: along the face, from the crown to the beard's point
  begun: [[150, 30], [122, 37], [108, 60], [101, 90], [100, 104], [86, 128], [74, 142], [88, 149], [86, 158], [78, 176], [76, 200], [82, 236], [96, 252], [126, 270], [154, 252]] };
const STUDY_LINES = [
  // head: brow and face
  [2.5, 'M150 30 C130 32 114 42 108 60 C104 72 101 84 98 93 C97 98 101 100 102 104 C96 116 86 128 76 137 C72 140 72 143 76 144 C80 146 85 147 88 149 C87 152 86 155 86 158'],
  // beard, front and point, then under the jaw
  [2.3, 'M86 158 C80 168 76 182 76 198 C76 216 82 236 96 252 C106 262 116 268 126 270 C138 270 148 262 154 252'],
  [1.6, 'M154 252 C160 246 166 240 170 232'],
  // back of the head, nape, shoulder
  [2.5, 'M150 30 C176 28 204 36 222 56 C236 74 240 98 234 124 C230 144 220 160 212 170 C208 190 212 214 224 240 C238 264 260 280 300 294'],
  [1.8, 'M170 232 C174 262 178 300 182 338'],
  // ear
  [1.9, 'M186 104 C198 98 207 110 205 124 C204 137 197 146 186 146'],
  [1.1, 'M191 114 C197 118 197 132 191 138'],
  // eye, brow, cheek, nostril
  [1.7, 'M100 104 C105 100 112 100 118 103'],
  [1.1, 'M102 108 C107 110 112 110 117 106'],
  [2.8, 'M96 93 C106 87 118 87 129 93'],
  [1, 'M112 128 C124 134 132 138 141 140'],
  [1.2, 'M86 140 C90 139 92 142 90 146'],
  // moustache and lower lip
  [1.8, 'M84 156 C94 164 108 166 121 160'],
  [1.2, 'M88 170 C94 171 98 170 101 168'],
  // hair, swept back
  [1.3, 'M150 32 C170 36 190 44 204 60'], [1.3, 'M140 40 C164 46 186 58 198 78'], [1.3, 'M128 50 C150 56 172 70 186 92'],
  [1.3, 'M206 46 C220 62 226 80 226 100'], [1.3, 'M196 68 C210 84 214 104 210 124'], [1.1, 'M118 60 C138 66 158 80 170 98'],
  // beard, falling in strands
  [1.3, 'M96 176 C92 200 96 226 108 248'], [1.3, 'M110 172 C108 198 112 224 122 252'], [1.3, 'M124 170 C124 194 128 216 138 240'],
  [1.3, 'M138 168 C140 188 146 206 154 224'], [1.2, 'M150 160 C154 176 160 190 166 206'], [1.1, 'M86 190 C84 210 88 230 98 246'],
  // a hand raised to the beard, holding the dividers
  [2, 'M34 236 C36 222 48 214 62 216 C74 218 80 228 78 242 C76 254 66 262 52 262 C40 262 33 252 34 240'],
  [1.3, 'M40 230 C50 226 62 228 70 232 M38 242 C48 238 62 240 72 244 M40 253 C50 250 62 252 70 256'],
  [1.7, 'M60 218 C64 209 74 210 75 219'],
  [1.9, 'M40 258 C34 284 30 312 30 340'], [1.9, 'M76 252 C84 280 88 310 90 340'],
  [1.8, 'M56 205 a6 6 0 1 0 0.1 0'], [1.4, 'M56 199 L56 192'],
  [1.6, 'M47 262 L20 336 M59 262 L66 338'],
  // construction lines left on the stone
  [0.7, 'M150 10 L150 338'], [0.7, 'M58 142 L252 142'], [0.6, 'M58 92 L252 92'],
];
const HATCH = [
  [100, 94, 28, 10, 4], [140, 118, 30, 30, 6], [206, 172, 26, 66, 6], [150, 232, 26, 26, 6], [180, 150, 22, 30, 6],
];
let studyPaths = null;
export function studyFrame(el) {
  const r = pageRect(el);
  const s = Math.min(r.w / STUDY.w, r.h / STUDY.h);
  return { x: r.x + (r.w - STUDY.w * s) / 2, y: r.y + (r.h - STUDY.h * s), s };
}
painters.study = ({ fx, hx, ts, item }) => {
  if (!studyPaths) studyPaths = STUDY_LINES.map(([w, d]) => [w, new Path2D(d)]);
  const f = studyFrame(item.el);
  fx.save();
  fx.translate(f.x, f.y);
  fx.scale(f.s, f.s);
  fx.lineCap = 'round'; fx.lineJoin = 'round';
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const [w, p] of studyPaths) {
    for (let k = 0; k < 2; k++) {
      fx.save();
      fx.translate((rnd() - .5) * 1.4, (rnd() - .5) * 1.4);
      fx.strokeStyle = k ? 'rgba(255,0,0,.4)' : 'rgba(255,0,0,.72)';
      fx.lineWidth = w * (k ? 0.7 : 1);
      fx.stroke(p);
      fx.restore();
    }
  }
  fx.strokeStyle = 'rgba(255,0,0,.5)';
  fx.lineWidth = 0.9;
  for (const [x, y, w, h, gap] of HATCH) {
    fx.beginPath();
    for (let i = -h; i < w; i += gap) { fx.moveTo(x + i, y + h); fx.lineTo(x + i + h * .8, y); }
    fx.save(); fx.beginPath(); fx.rect(x, y, w, h); fx.clip();
    fx.beginPath();
    for (let i = -h; i < w; i += gap) { fx.moveTo(x + i, y + h); fx.lineTo(x + i + h * .8, y); }
    fx.stroke();
    fx.restore();
  }
  fx.restore();
  // the same lines, cut into the stone underneath the charcoal
  const OFF = 30000;
  hx.save();
  hx.translate(-OFF / ts, 0);
  hx.translate(f.x, f.y);
  hx.scale(f.s, f.s);
  hx.shadowOffsetX = OFF; hx.shadowOffsetY = 0;
  hx.lineCap = 'round'; hx.lineJoin = 'round';
  hx.strokeStyle = '#000';
  studyPaths.forEach(([w, p], i) => {
    if (w < 1.15) return;
    const deep = w > 1.75;
    const g = deep ? 92 : 110;
    hx.shadowColor = `rgb(${g},${g},${g})`;
    hx.shadowBlur = (deep ? 1.6 : 1.1) * ts * 2;
    hx.lineWidth = w * (deep ? 1.5 : 1.1);
    hx.stroke(p);
  });
  hx.restore();
};

// A column, snapped across, its top fallen at its foot.
painters.column = ({ hx, ts, OFF, item }) => {
  const r = pageRect(item.el);
  const h = r.h, cw = Math.min(r.w * 0.2, h * 0.15), cx = r.x + r.w * 0.36;
  const top = r.y + h * 0.3, foot = r.y + h * 0.86;
  const cyl = (x0, x1, lo, hi) => {
    const g = hx.createLinearGradient(x0, 0, x1, 0);
    for (let i = 0; i <= 8; i++) { const t = i / 8; const v = Math.round(lo + (hi - lo) * Math.sqrt(Math.max(0, 1 - Math.pow(t * 2 - 1, 2)))); g.addColorStop(t, `rgb(${v},${v},${v})`); }
    return g;
  };
  hx.save();
  hx.shadowColor = 'transparent';
  // sunk field behind it
  soft(hx, ts, OFF, 92, 3, (c) => rr(c, r.x, r.y, r.w, r.h, 10));
  // base and plinth
  hx.fillStyle = cyl(cx - cw * 0.8, cx + cw * 0.8, 112, 150);
  hx.fillRect(cx - cw * 0.8, foot, cw * 1.6, cw * 0.26);
  hx.fillStyle = 'rgb(126,126,126)';
  hx.fillRect(cx - cw * 0.95, foot + cw * 0.26, cw * 1.9, cw * 0.2);
  // the standing shaft, broken off on a slant
  hx.beginPath();
  hx.moveTo(cx - cw / 2, foot);
  hx.lineTo(cx - cw / 2, top + cw * 0.5);
  const jag = [[-0.5, 0.5], [-0.3, 0.2], [-0.15, 0.42], [0.05, 0.05], [0.2, 0.3], [0.35, -0.1], [0.5, 0.0]];
  for (const [u, v] of jag) hx.lineTo(cx + u * cw, top + v * cw);
  hx.lineTo(cx + cw / 2, foot);
  hx.closePath();
  hx.fillStyle = cyl(cx - cw / 2, cx + cw / 2, 104, 178);
  hx.fill();
  // the top, lying on the ground
  hx.save();
  const lx = cx + cw * 0.9, ly = foot + cw * 0.06, len = h * 0.4;
  hx.translate(lx, ly);
  hx.rotate(-0.06);
  hx.beginPath();
  hx.moveTo(0, -cw);
  const jag2 = [[0, -1], [0.18, -0.8], [0.06, -0.55], [0.22, -0.35], [0.1, -0.1], [0.2, 0]];
  for (const [u, v] of jag2) hx.lineTo(u * cw, v * cw);
  hx.lineTo(len, 0); hx.lineTo(len, -cw); hx.closePath();
  const g2 = hx.createLinearGradient(0, -cw, 0, 0);
  for (let i = 0; i <= 8; i++) { const t = i / 8; const v = Math.round(104 + 70 * Math.sqrt(Math.max(0, 1 - Math.pow(t * 2 - 1, 2)))); g2.addColorStop(t, `rgb(${v},${v},${v})`); }
  hx.fillStyle = g2; hx.fill();
  // its capital
  hx.fillStyle = 'rgb(150,150,150)';
  hx.fillRect(len, -cw * 1.25, cw * 0.3, cw * 1.5);
  hx.fillStyle = 'rgb(140,140,140)';
  hx.fillRect(len + cw * 0.3, -cw * 1.4, cw * 0.22, cw * 1.8);
  hx.restore();
  // chips at its foot
  for (const [u, v, s] of [[1.4, 0.2, .18], [-1.3, 0.25, .14], [2.1, 0.32, .1], [-0.9, 0.34, .1]]) {
    soft(hx, ts, OFF, 146, 1.2, (c) => { c.moveTo(cx + u * cw, foot + v * cw); c.lineTo(cx + (u + s) * cw, foot + (v - s) * cw); c.lineTo(cx + (u + s * 2) * cw, foot + v * cw); c.closePath(); });
  }
  hx.restore();
};
