// The renderer: one canvas, one WebGL2 context.
import { program, texture, target, freeTarget, arrayTexture } from './gl.js';
import * as S from './shaders.js';

const MAX_STAMPS = 4096;
export const TILE_H = 1024;
const SLOTS = 5;

export class Stone {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    this.canvas = canvas;
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    // fullscreen triangle
    this.tri = gl.createVertexArray();
    gl.bindVertexArray(this.tri);
    const tb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const bind0 = (p) => { gl.bindAttribLocation(p, 0, 'aPos'); };
    this.pBake = this.prog(S.FULL_VS, S.BAKE_FS, 'bake');
    this.pCopy = this.prog(S.FULL_VS, S.COPY_FS, 'copy');
    this.pStone = this.prog(S.FULL_VS, S.STONE_FS, 'stone');
    this.pComp = this.prog(S.FULL_VS, S.COMP_FS, 'comp');
    this.pStamp = this.prog(S.STAMP_VS, S.STAMP_FS, 'stamp', ['aCorner', 'aA', 'aB']);
    this.pPart = this.prog(S.PART_VS, S.PART_FS, 'part', ['aCorner', 'aP', 'aQ']);

    // instanced quad geometry
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const mkInst = (prog, names, stride, max) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const qb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, qb);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, ib);
      gl.bufferData(gl.ARRAY_BUFFER, max * stride * 4, gl.DYNAMIC_DRAW);
      for (let i = 0; i < names.length; i++) {
        gl.enableVertexAttribArray(i + 1);
        gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, stride * 4, i * 16);
        gl.vertexAttribDivisor(i + 1, 1);
      }
      gl.bindVertexArray(null);
      return { vao, ib };
    };
    this.stampGeo = mkInst(this.pStamp, ['aA', 'aB'], 8, MAX_STAMPS);
    this.stampData = new Float32Array(MAX_STAMPS * 8);
    this.stampN = 0;
    this.partGeo = mkInst(this.pPart, ['aP', 'aQ'], 8, 1024);
    this.partData = new Float32Array(1024 * 8);

    // noise
    this.noise = target(gl, 1024, 1024, { repeat: true, mips: true });
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.noise.fb);
    gl.viewport(0, 0, 1024, 1024);
    gl.useProgram(this.pBake.p);
    gl.uniform1f(this.pBake.u.uSize, 1024);
    this.drawTri();
    gl.bindTexture(gl.TEXTURE_2D, this.noise.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    this.photos = texture(gl, 1, 1, { data: new Uint8Array([120, 110, 100, 255]) });
    this.slots = new Int32Array(64).fill(-1);
    this.slotOwner = new Int32Array(SLOTS).fill(-1);
    this.slotUsed = new Float64Array(SLOTS);
    this.tiles = null;
    this.carve = null;
    this.stoneRT = null;
    this.pageW = 0; this.pageH = 0;
  }

  prog(vs, fs, name, attribs) {
    const gl = this.gl;
    const p = program(gl, vs, fs, name);
    return p;
  }

  drawTri() {
    const gl = this.gl;
    gl.bindVertexArray(this.tri);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  resize(viewW, viewH, scale) {
    const gl = this.gl;
    const w = Math.max(1, Math.round(viewW * scale)), h = Math.max(1, Math.round(viewH * scale));
    this.viewW = viewW; this.viewH = viewH; this.scale = scale;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    if (!this.stoneRT || this.stoneRT.w !== w || this.stoneRT.h !== h) {
      freeTarget(gl, this.stoneRT);
      this.stoneRT = target(gl, w, h);
    }
  }

  setPage(pageW, pageH, tileScale) {
    const gl = this.gl;
    const k = Math.min(0.5, 4096 / pageH, 2048 / pageW, this.maxTex / pageH);
    const cw = Math.ceil(pageW * k), ch = Math.ceil(pageH * k);
    const old = this.carve;
    const fresh = target(gl, cw, ch);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fresh.fb);
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0.5, 0.5, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (old) {
      gl.useProgram(this.pCopy.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, old.tex);
      gl.uniform1i(this.pCopy.u.uSrc, 0);
      gl.uniform2f(this.pCopy.u.uDst, cw, ch);
      this.drawTri();
      freeTarget(gl, old);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.carve = fresh;
    this.carveK = k;
    const widthChanged = pageW !== this.pageW;
    this.pageW = pageW; this.pageH = pageH;
    if (widthChanged || !this.tiles || tileScale !== this.tileScale) {
      if (this.tiles) gl.deleteTexture(this.tiles);
      this.tileScale = tileScale;
      this.tileW = Math.min(this.maxTex, Math.ceil(pageW * tileScale));
      this.tileHpx = Math.min(this.maxTex, Math.ceil(TILE_H * tileScale));
      this.tiles = arrayTexture(gl, this.tileW, this.tileHpx, SLOTS);
      this.slots.fill(-1); this.slotOwner.fill(-1);
    }
  }

  dropTiles() { this.slots.fill(-1); this.slotOwner.fill(-1); }

  hasTile(k) { return this.slots[k] >= 0; }

  touchTile(k, now) { const s = this.slots[k]; if (s >= 0) this.slotUsed[s] = now; }

  uploadTile(k, canvas, now, keep) {
    const gl = this.gl;
    let s = this.slots[k];
    if (s < 0) {
      // free slot, or least recently used that isn't needed now
      let best = -1, bestT = Infinity;
      for (let i = 0; i < SLOTS; i++) {
        if (this.slotOwner[i] < 0) { best = i; break; }
        if (keep && keep.has(this.slotOwner[i])) continue;
        if (this.slotUsed[i] < bestT) { bestT = this.slotUsed[i]; best = i; }
      }
      if (best < 0) return false;
      if (this.slotOwner[best] >= 0) this.slots[this.slotOwner[best]] = -1;
      s = best;
      this.slotOwner[s] = k;
      this.slots[k] = s;
    }
    this.slotUsed[s] = now;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tiles);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, s, Math.min(canvas.width, this.tileW), Math.min(canvas.height, this.tileHpx), 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    return true;
  }

  setPhotos(canvas) {
    const gl = this.gl;
    gl.deleteTexture(this.photos);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.photos = texture(gl, canvas.width, canvas.height, { image: canvas });
  }

  stamp(x, y, ang, len, wid, str, fin, seed) {
    if (this.stampN >= MAX_STAMPS) this.flushStamps();
    const d = this.stampData, i = this.stampN * 8;
    d[i] = x; d[i + 1] = y; d[i + 2] = ang; d[i + 3] = len;
    d[i + 4] = wid; d[i + 5] = str; d[i + 6] = fin; d[i + 7] = seed;
    this.stampN++;
  }

  flushStamps() {
    if (!this.stampN || !this.carve) { this.stampN = 0; return false; }
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.carve.fb);
    gl.viewport(0, 0, this.carve.w, this.carve.h);
    gl.useProgram(this.pStamp.p);
    gl.uniform2f(this.pStamp.u.uCarveSize, this.carve.w, this.carve.h);
    gl.uniform1f(this.pStamp.u.uCarveK, this.carveK);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    gl.bindVertexArray(this.stampGeo.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stampGeo.ib);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.stampData, 0, this.stampN * 8);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.stampN);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.stampN = 0;
    return true;
  }

  renderStone(st) {
    const gl = this.gl, u = this.pStone.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.stoneRT.fb);
    gl.viewport(0, 0, this.stoneRT.w, this.stoneRT.h);
    gl.useProgram(this.pStone.p);
    gl.uniform2f(u.uRes, this.stoneRT.w, this.stoneRT.h);
    gl.uniform2f(u.uView, this.viewW, this.viewH);
    gl.uniform2f(u.uPage, this.pageW, this.pageH);
    gl.uniform1f(u.uScroll, st.scroll);
    gl.uniform1f(u.uTime, st.time);
    gl.uniform1f(u.uNight, st.night);
    gl.uniform1f(u.uFlameOn, st.flameOn);
    gl.uniform1f(u.uDust, st.dust);
    gl.uniform3fv(u.uSun, st.sun);
    gl.uniform4fv(u.uShade, st.shade);
    gl.uniform3fv(u.uFlame, st.flame);
    gl.uniform4fv(u.uDamage, st.damage);
    gl.uniform4fv(u.uPatch, st.patch);
    gl.uniform4fv(u.uHover, st.hover);
    gl.uniform1f(u.uEdgeTop, st.edgeTop);
    gl.uniform1f(u.uGround, st.ground);
    gl.uniform1i(u.uSteps, st.steps);
    gl.uniform1i(u.uDebug, st.debug || 0);
    gl.uniform2f(u.uCarveSize, this.carve.w, this.carve.h);
    gl.uniform1f(u.uCarveK, this.carveK);
    gl.uniform1f(u.uTileH, TILE_H);
    gl.uniform4iv(u.uSlot, this.slots);
    gl.uniform1i(u.uRegN, st.regN);
    if (st.regN) { gl.uniform4fv(u.uReg, st.reg); gl.uniform4fv(u.uRegP, st.regP); }
    const bindT = (unit, target, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, tex); gl.uniform1i(loc, unit); };
    bindT(0, gl.TEXTURE_2D, this.noise.tex, u.uNoise);
    bindT(1, gl.TEXTURE_2D, this.carve.tex, u.uCarve);
    bindT(2, gl.TEXTURE_2D_ARRAY, this.tiles, u.uTiles);
    bindT(4, gl.TEXTURE_2D, this.photos, u.uPhotos);
    this.drawTri();
  }

  composite(st, parts, nParts) {
    const gl = this.gl, u = this.pComp.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.pComp.p);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.uView, this.viewW, this.viewH);
    gl.uniform1f(u.uScroll, st.scroll);
    gl.uniform1f(u.uTime, st.time);
    gl.uniform1f(u.uNight, st.night);
    gl.uniform1f(u.uFlicker, st.flicker);
    gl.uniform1f(u.uFlameOn, st.flameOn);
    gl.uniform2f(u.uFlameS, st.flameS[0], st.flameS[1]);
    gl.uniform3fv(u.uSun, st.sun);
    gl.uniform4fv(u.uShade, st.shade);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.stoneRT.tex); gl.uniform1i(u.uStone, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise.tex); gl.uniform1i(u.uNoise, 1);
    this.drawTri();
    if (nParts) {
      const p = this.pPart.u;
      gl.useProgram(this.pPart.p);
      gl.uniform2f(p.uView, this.viewW, this.viewH);
      gl.uniform1f(p.uScroll, st.scroll);
      gl.uniform1f(p.uNight, st.night);
      gl.uniform1f(p.uFlameOn, st.flameOn);
      gl.uniform1f(p.uTime, st.time);
      gl.uniform2f(p.uFlameS, st.flameS[0], st.flameS[1]);
      gl.uniform3fv(p.uSun, st.sun);
      gl.uniform4fv(p.uShade, st.shade);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.partGeo.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partGeo.ib);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, parts, 0, nParts * 8);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nParts);
      gl.disable(gl.BLEND);
    }
  }
}
