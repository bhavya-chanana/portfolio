/* Reliefs drawn into the height channel. Grey 128 is the finished face; darker is cut in, lighter stands proud. */
(function (K) {
K.painters = K.painters || {};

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

K.soft = soft;
K.rr = rr;

// A column, snapped across, its top fallen at its foot.
K.painters.column = ({ hx, ts, OFF, item }) => {
  const r = item;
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
})(window.StoneKit = window.StoneKit || {});
