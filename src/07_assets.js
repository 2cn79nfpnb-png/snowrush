/* =====================================================================
 * 07 高清贴图资源：内嵌的写实雪地 / 岩石 / 雪岩 / 原木 / 雪杉 PNG
 *   - 异步解码为 THREE.Texture（各向异性过滤）
 *   - 由反照率亮度 Sobel 派生法线贴图，供地形着色器做真实起伏与闪点
 * ===================================================================== */
const ASSETS = { ready: false };
function _assetImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('贴图解码失败'));
    im.src = src;
  });
}
function _assetTex(im) {
  const t = new THREE.Texture(im);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const capA = window.armAnisoCap ? armAnisoCap(8) : 8;
  t.anisotropy = (W.renderer && W.renderer.capabilities && W.renderer.capabilities.getMaxAnisotropy) ? Math.min(capA, W.renderer.capabilities.getMaxAnisotropy()) : Math.min(4, capA);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
function _assetNormal(im, strength) {
  const S = 512;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.drawImage(im, 0, 0, S, S);
  const d = ctx.getImageData(0, 0, S, S).data;
  const H = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) H[i] = (d[i * 4] * 0.30 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const cv2 = document.createElement('canvas'); cv2.width = S; cv2.height = S;
  const c2 = cv2.getContext('2d');
  const out = c2.createImageData(S, S);
  const o = out.data;
  for (let y = 0; y < S; y++) {
    const ym = (y - 1 + S) % S, yp = (y + 1) % S;
    for (let x = 0; x < S; x++) {
      const xm = (x - 1 + S) % S, xp = (x + 1) % S;
      const dx = (H[y * S + xp] - H[y * S + xm]) * strength;
      const dy = (H[yp * S + x] - H[ym * S + x]) * strength;
      let nx = -dx, ny = -dy, nz = 1.0;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const k = (y * S + x) * 4;
      o[k] = Math.round((nx * 0.5 + 0.5) * 255);
      o[k + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      o[k + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      o[k + 3] = 255;
    }
  }
  c2.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv2);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
async function preloadAssets() {
  const imgs = await Promise.all([
    _assetImg(TEXB64.snow), _assetImg(TEXB64.rock), _assetImg(TEXB64.cliff),
    _assetImg(TEXB64.wood), _assetImg(TEXB64.pine), _assetImg(TEXB64.grass),
  ]);
  ASSETS.grassIm = imgs[5];
  ASSETS.grass = _assetTex(imgs[5]);
  ASSETS.snowIm = imgs[0]; ASSETS.rockIm = imgs[1]; ASSETS.cliffIm = imgs[2]; ASSETS.woodIm = imgs[3]; ASSETS.pineIm = imgs[4];
  ASSETS.snow = _assetTex(imgs[0]);
  ASSETS.rock = _assetTex(imgs[1]);
  ASSETS.cliff = _assetTex(imgs[2]);
  ASSETS.wood = _assetTex(imgs[3]);
  // 雪杉透明贴图：增强 alpha 覆盖并消除黑边，避免远处 mipmap 后立牌变稀疏黑点
  {
    const im = imgs[4];
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const c = cv.getContext('2d'); c.drawImage(im, 0, 0);
    const d = c.getImageData(0, 0, cv.width, cv.height);
    const a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const al = a[i + 3];
      if (al > 6) {
        a[i + 3] = Math.min(255, Math.round(Math.pow(al / 255, 0.62) * 255));
      } else {
        // 透明背景里残留的深色像素改成中性针叶绿，防止缩小时黑边
        a[i] = 34; a[i + 1] = 56; a[i + 2] = 44; a[i + 3] = 0;
      }
    }
    c.putImageData(d, 0, 0);
    ASSETS.pine = _assetTex(cv);
    ASSETS.pine.image = cv;
  }
  // 低配档用的低分辨率贴图（约 1/3 边长，显存与采样压力大幅降低）
  const mkLow = (im, w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h); return _assetTex(cv); };
  ASSETS.snowLow = mkLow(imgs[0], 448, 448);
  ASSETS.cliffLow = mkLow(imgs[2], 448, 448);
  ASSETS.woodLow = mkLow(imgs[3], 256, 256);
  ASSETS.pineLow = mkLow(ASSETS.pine.image, 300, 450);
  ASSETS.snowN = _assetNormal(imgs[0], 1.5);
  ASSETS.cliffN = _assetNormal(imgs[2], 2.2);
  ASSETS.rockN = _assetNormal(imgs[1], 2.0);
  ASSETS.ready = true;
  return ASSETS;
}
