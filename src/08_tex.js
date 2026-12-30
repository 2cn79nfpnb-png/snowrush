/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 08 程序化细节纹理（可平铺）
 *   雪面：风蚀雪波(sastrugi) + 雪粒起伏  →  法线扰动 / 反照率变化 / 闪光
 *   岩石：层理 + 裂隙 + 粗糙颗粒
 * ===================================================================== */
function _thash(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 974711)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function _tvnoise(x, y, per, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % per) + per) % per, x1 = (x0 + 1) % per;
  const y0 = ((iy % per) + per) % per, y1 = (y0 + 1) % per;
  const a = _thash(x0, y0, seed), b = _thash(x1, y0, seed), c = _thash(x0, y1, seed), d = _thash(x1, y1, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}
function _tfbm(u, v, per, oct, seed, stretchU, stretchV) {
  let s = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++) {
    const p = per << o;
    const su = Math.max(1, Math.round(p * (stretchU || 1))), sv = Math.max(1, Math.round(p * (stretchV || 1)));
    s += amp * _tvnoise(u * su, v * sv, Math.max(su, sv) === su ? sv : su, seed + o * 131);
    norm += amp; amp *= 0.5;
  }
  return s / norm;
}
/* 为了在各向异性拉伸时仍严格可平铺：上面把 x/y 用同一个 per 取模；
   因此拉伸时使用统一的 per，u 周期=sv 以便栅格对齐 */
function _tfbm2(u, v, per, oct, seed) {
  let s = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++) {
    const p = per << o;
    s += amp * _tvnoise(u * p, v * p, p, seed + o * 131);
    norm += amp; amp *= 0.5;
  }
  return s / norm;
}

function _makeDataTex(size, heightFn, strength, detailGain) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = heightFn(x / size, y / size);
  const data = new Uint8Array(size * size * 4);
  const wrap = (i) => ((i % size) + size) % size;
  let hmin = 1e9, hmax = -1e9;
  for (let i = 0; i < H.length; i++) { if (H[i] < hmin) hmin = H[i]; if (H[i] > hmax) hmax = H[i]; }
  const inv = 1 / (hmax - hmin || 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = H[y * size + x];
      const hl = H[y * size + wrap(x - 1)], hr = H[y * size + wrap(x + 1)];
      const hd = H[wrap(y - 1) * size + x], hu = H[wrap(y + 1) * size + x];
      let nx = (hl - hr) * strength, nz = (hd - hu) * strength;
      const len = Math.hypot(nx, 1, nz);
      nx /= len; nz /= len;
      const k = (y * size + x) * 4;
      data[k] = Math.round((nx * 0.5 + 0.5) * 255);
      data[k + 1] = Math.round((nz * 0.5 + 0.5) * 255);
      data[k + 2] = Math.round(Math.max(0, Math.min(1, (h - hmin) * inv)) * 255);
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = window.armAnisoCap ? armAnisoCap(4) : 4;
  t.needsUpdate = true;
  return t;
}

function buildDetailTextures() {
  const T = {};
  // 雪：大尺度雪包 + 风蚀雪脊（沿 v 方向拉长，近似风吹纹）+ 细雪粒
  T.snow = _makeDataTex(256, (u, v) => {
    const dune = _tfbm2(u, v, 4, 4, 7);
    const wind = _tvnoise(u * 10, v * 30, 30, 55) * 0.6 + _tvnoise(u * 20, v * 60, 60, 91) * 0.4;
    const ridge = Math.pow(Math.abs(wind * 2 - 1), 0.6);
    const grain = _tfbm2(u, v, 64, 2, 3);
    return dune * 0.55 + ridge * 0.30 + grain * 0.15;
  }, 26.0);

  // 岩石：层理 + 裂隙 + 颗粒
  T.rock = _makeDataTex(256, (u, v) => {
    const base = _tfbm2(u, v, 4, 5, 23);
    const strata = _tvnoise(u * 6, v * 18, 18, 77);
    const crack = 1 - Math.min(1, Math.abs(_tfbm2(u, v, 6, 3, 41) - 0.5) * 6.0);
    const grain = _tfbm2(u, v, 48, 2, 5);
    return base * 0.45 + strata * 0.25 + Math.pow(crack, 3) * 0.15 + grain * 0.15;
  }, 34.0);

  // 树皮（细长条纹）
  T.bark = _makeDataTex(128, (u, v) => {
    const s = _tvnoise(u * 16, v * 4, 16, 13) * 0.7 + _tfbm2(u, v, 32, 2, 9) * 0.3;
    return s;
  }, 20.0);
  return T;
}

/* 供天空/太阳炫光使用的径向渐变纹理 */
function buildGlowTexture() {
  const s = 128;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,250,235,0.95)');
  g.addColorStop(0.30, 'rgba(255,235,200,0.45)');
  g.addColorStop(0.60, 'rgba(255,220,180,0.12)');
  g.addColorStop(1.0, 'rgba(255,220,180,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.LinearEncoding;
  return t;
}