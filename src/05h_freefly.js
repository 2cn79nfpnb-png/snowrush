/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 05h 自由飞行大地图「云顶之上 · Free Flight」
 *   复用滑翔伞的伞翼 / 物理 / 热气流，但没有固定航线：
 *   · 13 个地标（浮空金色水晶 + 冲天光柱）：飞近即发现 +300，全部发现再 +2000
 *   · 12 根热气流柱沿山谷 / 峰顶分布，想去哪就去哪
 *   · 3 只热气球点缀天空
 * ===================================================================== */


/* 热气流抬升（滑翔伞 / 跳伞伞降共用） */
function pgLiftAt(x, z, y) {
  const pg = W.pg; let lift = 0; if (!pg) return 0;
  for (const th of pg.thermals) {
    const d = Math.hypot(x - th.x, z - th.z);
    if (d < th.r * 1.06) {
      const core = smoothstep(th.r * 1.04, th.r * 0.45, d);
      const hf = 1 - smoothstep(th.top - 28, th.top + 4, y);
      const l = th.lift * core * Math.max(0, hf);
      if (l > lift) lift = l;
    }
  }
  return lift;
}

/* 热气流：环绕起飞台 3 根 + 沿山谷 / 峰顶 / 高原 / 低地共 18 根（柱顶 1170，比北境高原还高 380 m，爬一次能横跨全图） */
const _FREE_TH = [
  { x: 352, z: -150, r: 44, lift: 4.6, top: 1170 },    // 起飞台东南（出师第一口气）
  { x: 208, z: 52, r: 46, lift: 5.2, top: 1170 },
  { x: 284, z: 300, r: 48, lift: 5.4, top: 1170 },
  { x: -150, z: -350, r: 50, lift: 5.0, top: 1170 },   // 通往云顶的阶梯
  { x: -480, z: -760, r: 52, lift: 5.2, top: 1170 },   // 北境雪原
  { x: 400, z: -880, r: 50, lift: 5.0, top: 1170 },    // 落日峰 - 东岭之间
  { x: 780, z: -40, r: 52, lift: 5.0, top: 1170 },     // 东谷索道站旁
  { x: -700, z: 150, r: 54, lift: 5.2, top: 1170 },    // 西岭索道站旁
  { x: -560, z: 760, r: 56, lift: 5.0, top: 1170 },    // 西南雪丘
  { x: 300, z: 650, r: 54, lift: 4.8, top: 1170 },     // 黑松林海 - 南坡
  { x: 820, z: 430, r: 50, lift: 5.0, top: 1170 },     // 东南松林
  { x: -100, z: 300, r: 52, lift: 4.8, top: 1170 },    // 中央谷
  { x: -250, z: 1040, r: 56, lift: 5.2, top: 1170 },   // 镜冰湖上空
  { x: 170, z: 1090, r: 56, lift: 5.2, top: 1170 },    // 小镇 - 绝壁之间
  { x: 0, z: -880, r: 50, lift: 4.8, top: 1170 },      // 落日峰南麓（高原补给）
  { x: -320, z: -760, r: 50, lift: 4.8, top: 1170 },   // 云顶 - 北境之间
  { x: -600, z: -950, r: 52, lift: 5.0, top: 1170 },   // 北境雪原东侧
  { x: 600, z: -760, r: 50, lift: 4.8, top: 1170 },    // 东岭西麓
];

/* 地标：alt = 光环离地高度；r = 发现半径（水平），vr = 垂直容差 */
const _FREE_LM = [
  { n: '云顶索道站', ic: '🚡', x: -20, z: -520, alt: 58, r: 48 },
  { n: '云顶之巅', ic: '🏔', x: -30, z: -680, alt: 62, r: 52 },
  { n: '落日峰', ic: '🦅', x: 0, z: -1050, alt: 66, r: 52 },
  { n: '北境雪原', ic: '❄', x: -900, z: -900, alt: 62, r: 56 },
  { n: '西岭索道站', ic: '🚠', x: -755, z: -105, alt: 60, r: 48 },
  { n: '西南雪丘', ic: '🌄', x: -950, z: 620, alt: 82, r: 52 },
  { n: '镜冰湖', ic: '🧊', x: -340, z: 1130, alt: 88, r: 62 },
  { n: '雪山小镇', ic: '🏘', x: 120, z: 975, alt: 78, r: 56 },
  { n: '飞檐绝壁', ic: '🧗', x: 200, z: 1215, alt: 150, r: 52 },
  { n: '黑松林海', ic: '🌲', x: 560, z: 520, alt: 78, r: 56 },
  { n: '雪上公园', ic: '🏂', x: 245, z: 185, alt: 78, r: 52 },
  { n: '东谷索道站', ic: '🚠', x: 700, z: -225, alt: 60, r: 48 },
  { n: '东岭雪峰', ic: '⛰', x: 820, z: -600, alt: 62, r: 52 },
];

/* 热气流粒子/光柱共用贴图（懒创建，草原/森林的热气流柱也用它） */
let _thDotTex = null, _thColTex = null;
function getThermalTex() {
  if (!_thDotTex) {
    const dotCv = document.createElement('canvas'); dotCv.width = dotCv.height = 32;
    const dc = dotCv.getContext('2d'); const gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(235,248,255,.75)'); gr.addColorStop(1, 'rgba(220,240,255,0)');
    dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32);
    _thDotTex = new THREE.CanvasTexture(dotCv);
    const colCv = document.createElement('canvas'); colCv.width = 4; colCv.height = 128;
    const cc = colCv.getContext('2d'); const lg = cc.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(90,190,255,0)'); lg.addColorStop(0.25, 'rgba(90,190,255,0.10)');
    lg.addColorStop(0.78, 'rgba(110,205,255,0.30)'); lg.addColorStop(1, 'rgba(150,225,255,0.58)');
    cc.clearRect(0, 0, 4, 128); cc.fillStyle = lg; cc.fillRect(0, 0, 4, 128);
    _thColTex = new THREE.CanvasTexture(colCv);
  }
  return { dotTex: _thDotTex, colTex: _thColTex };
}
window.getThermalTex = getThermalTex;

let _thBeamTex = null;
function _thermalBeamTex() {
  if (_thBeamTex) return _thBeamTex;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d'); const img = c.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const u = (x + 0.5) / 64, v = (y + 0.5) / 128;           // canvas 顶 = 光柱顶
    const hx = Math.pow(Math.max(0, 1 - Math.abs(u * 2 - 1)), 2.0);
    const vy = Math.pow(v, 1.5) * (1 - smoothstep(0.92, 1.0, v) * 0.0);
    const a = hx * vy * 0.62;
    const i = (y * 64 + x) * 4;
    img.data[i] = 150 + 70 * hx; img.data[i + 1] = 210 + 30 * hx; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
  }
  c.putImageData(img, 0, 0);
  _thBeamTex = new THREE.CanvasTexture(cv);
  return _thBeamTex;
}
function _freeThermal(def, dotTex, colTex, parent) {
  const bot = terrainH(def.x, def.z) + 10;
  const h = Math.max(70, def.top - bot), NP = 64;
  const posA = new Float32Array(NP * 3);
  const angA = new Float32Array(NP), radA = new Float32Array(NP), yA = new Float32Array(NP), spdA = new Float32Array(NP);
  const rng = mulberry32((def.x * 131 + def.z * 17 + 7) | 0);
  for (let i = 0; i < NP; i++) { angA[i] = rng() * TAU; radA[i] = Math.sqrt(rng()) * def.r * 0.86; yA[i] = rng() * h; spdA[i] = 0.8 + rng() * 0.6; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posA, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dotTex, color: 0xf0fbff, size: 3.0, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true }));
  pts.frustumCulled = false; parent.add(pts);
  // v3.10：原来是半径 30~40 m、高 150 m 的半透明蓝色圆柱——从远处看几个柱子连成一条横贯屏幕的浅蓝"墙"
  // 改成两片交叉的柔边光柱（中间亮、两侧淡出、顶部淡出），像一束上升气流的光，不再有硬边
  const colH = Math.min(h, 150);
  const beamTex = _thermalBeamTex();
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: 0xbfeaff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const bw = Math.max(14, def.r * 1.35);
  const bGeo = new THREE.PlaneGeometry(bw, colH);
  const b1 = new THREE.Mesh(bGeo, beamMat); b1.position.set(def.x, bot - 9 + colH / 2, def.z); parent.add(b1);
  const b2 = new THREE.Mesh(bGeo, beamMat); b2.position.copy(b1.position); b2.rotation.y = Math.PI / 2; parent.add(b2);
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(def.r * 0.70, 0.62, 8, 40), new THREE.MeshBasicMaterial({ color: 0xb4ecff, transparent: true, opacity: 0.6, depthWrite: false }));
  baseRing.rotation.x = Math.PI / 2; baseRing.position.set(def.x, bot - 5.5, def.z); parent.add(baseRing);
  for (const kf of [0.30, 0.55, 0.80]) {
    const hr = new THREE.Mesh(new THREE.TorusGeometry(def.r * 0.58, 0.55, 8, 40), new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0.5, depthWrite: false }));
    hr.rotation.x = Math.PI / 2; hr.position.set(def.x, bot + h * kf, def.z); parent.add(hr);
  }
  return { x: def.x, z: def.z, r: def.r, lift: def.lift, top: def.top, bot, h, pts, posA, angA, radA, yA, spdA, NP };
}

function _buildHotAirBalloon(cA, cB) {
  const parts = [];
  const env = paintGeo(new THREE.SphereGeometry(7.5, 16, 12, 0, TAU, 0, Math.PI * 0.60), cA);
  env.scale(1, 1.18, 1); parts.push(env);
  const low = paintGeo(new THREE.CylinderGeometry(7.05, 1.5, 6.2, 16, 1, true), cB);
  low.translate(0, -5.9, 0); parts.push(low);
  const basket = paintGeo(new THREE.BoxGeometry(1.9, 1.7, 1.9), 0x6b4a2f);
  basket.translate(0, -11.4, 0); parts.push(basket);
  const m = new THREE.Mesh(mergeGeos(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02, side: THREE.DoubleSide }));
  m.castShadow = true;
  return m;
}

function buildFreeflyZone(scene) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  // 贴图：软点粒子 + 光柱竖向渐变
  const dotCv = document.createElement('canvas'); dotCv.width = dotCv.height = 32;
  { const dc = dotCv.getContext('2d'); const gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(235,248,255,.75)'); gr.addColorStop(1, 'rgba(220,240,255,0)');
    dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32); }
  const dotTex = new THREE.CanvasTexture(dotCv);
  const colCv = document.createElement('canvas'); colCv.width = 4; colCv.height = 128;
  { const cc = colCv.getContext('2d'); const lg = cc.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(90,190,255,0)'); lg.addColorStop(0.25, 'rgba(90,190,255,0.10)');
    lg.addColorStop(0.78, 'rgba(110,205,255,0.30)'); lg.addColorStop(1, 'rgba(150,225,255,0.58)');
    cc.clearRect(0, 0, 4, 128); cc.fillStyle = lg; cc.fillRect(0, 0, 4, 128); }
  const colTex = new THREE.CanvasTexture(colCv);
  // 金色地标光柱渐变（顶透明 → 底亮）
  const lmCv = document.createElement('canvas'); lmCv.width = 4; lmCv.height = 128;
  { const cc = lmCv.getContext('2d'); const lg = cc.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(255,210,110,0)'); lg.addColorStop(0.35, 'rgba(255,210,110,0.10)');
    lg.addColorStop(0.86, 'rgba(255,214,120,0.30)'); lg.addColorStop(1, 'rgba(255,230,160,0.62)');
    cc.clearRect(0, 0, 4, 128); cc.fillStyle = lg; cc.fillRect(0, 0, 4, 128); }
  const lmTex = new THREE.CanvasTexture(lmCv);

  // 12 根热气流
  const thermals = [];
  for (const def of _FREE_TH) thermals.push(_freeThermal(def, dotTex, colTex, g));

  // 13 个地标：浮空金色水晶 + 冲天光柱（v3.2：不再是圆环——没有穿环玩法，地标只是探索发现点）
  const ringGeo = new THREE.OctahedronGeometry(4.2, 0);
  const landmarks = [];
  _FREE_LM.forEach((d, i) => {
    const gy = terrainH(d.x, d.z);
    const y = gy + d.alt;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.scale.set(1, 1.7, 1);
    ring.position.set(d.x, y, d.z);
    g.add(ring);
    const h = Math.max(120, (y + 150) - gy);
    const beamMat = new THREE.MeshBasicMaterial({ map: lmTex, color: 0xffc94a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(7.0, 3.2, h, 18, 1, true), beamMat);
    beam.position.set(d.x, gy + h / 2, d.z);
    g.add(beam);
    // 环心小光珠：远处也能看出在哪
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1b8, fog: false }));
    core.position.set(d.x, y, d.z); g.add(core);
    landmarks.push({ n: d.n, ic: d.ic, x: d.x, z: d.z, y, r: d.r || 44, vr: 36, got: false, ring, ringMat, beam, beamMat, core });
  });

  // 3 只热气球（新景观）
  const balloons = [];
  [[-250, 1040, 175, 0xff5a36, 0xffd23f], [335, 120, 435, 0x3fa8ff, 0xf4f7fb], [735, -540, 805, 0x8a5cf6, 0xffd23f]].forEach((b, i) => {
    const m = _buildHotAirBalloon(b[3], b[4]);
    const gg = new THREE.Group(); gg.add(m);
    gg.position.set(b[0], b[2], b[1]);
    g.add(gg);
    balloons.push({ g: gg, y: b[2], ph: i * 2.1 });
  });

  W.free = { g, landmarks, thermals, balloons, found: 0 };
}

/* 地图切换时：显示/隐藏 自由飞行 或 滑翔伞图 的物体，并切换当前生效的热气流列表 */
function syncSportMapMode() {
  const pg = W.pg; if (!pg) return;
  const snow = (typeof biomeOf === 'function') ? biomeOf(G.map) === 'snow' : true;   // v3.7：飞到草原/森林时雪域滑翔伞物件整组隐藏
  const ff = G.map === 'freefly';
  if (pg.courseG) pg.courseG.visible = snow && !ff;
  if (W.free && W.free.g) W.free.g.visible = ff;
  pg.thermals = (ff && W.free) ? W.free.thermals : (pg.courseThermals || pg.thermals);
}
window.syncSportMapMode = syncSportMapMode;

function resetFreefly() {
  const fr = W.free; if (!fr) return;
  fr.found = 0; P.pgLm = 0;
  for (const lm of fr.landmarks) {
    lm.got = false;
    lm.ringMat.color.set(0xffd23f); lm.beamMat.color.set(0xffc94a); lm.beamMat.opacity = 0.55;
    lm.core.material.color.set(0xfff1b8);
  }
}

/* 飞近地标 → 发现（在 updateParaglide 的飞行段里调用） */
function checkFreeLandmarks() {
  const fr = W.free; if (!fr || G.map !== 'freefly' || P.pgPhase !== 'fly') return;
  for (const lm of fr.landmarks) {
    if (lm.got) continue;
    if (Math.hypot(P.x - lm.x, P.z - lm.z) < lm.r && Math.abs((P.y + 2.0) - lm.y) < lm.vr) {
      lm.got = true; fr.found++;
      lm.ringMat.color.set(0x86b7e0); lm.beamMat.color.set(0x86b7e0); lm.beamMat.opacity = 0.16;
      lm.core.material.color.set(0x9fc4e6);
      P.pgLm = fr.found;
      G.score += 300;
      if (window.sfxDing) sfxDing(660 + fr.found * 28, 0.3);
      if (fr.found >= fr.landmarks.length) {
        G.score += 2000;
        if (window.HUD) HUD.toast(`🏆 ${fr.landmarks.length} 个地标全部发现！+2300 · 整片雪山被你飞遍了`, '#ffd23f');
        if (window.sfxDing) sfxDing(990, 0.45);
      } else if (window.HUD) HUD.toast(`${lm.ic} 发现地标：${lm.n}（${fr.found}/${fr.landmarks.length}）+300`, '#ffd23f');
    }
  }
}

/* 自由飞行的动态布景（热气球缓慢起伏） */
function updateFreefly(dt) {
  const fr = W.free; if (!fr || !fr.g.visible) return;
  const t = G.time || 0;
  for (const b of fr.balloons) {
    b.g.position.y = b.y + Math.sin(t * 0.45 + b.ph) * 2.6;
    b.g.rotation.y = t * 0.06 + b.ph;
  }
  // 地标水晶缓慢自转 + 上下浮动
  for (const lm of fr.landmarks) {
    if (lm.ring) { lm.ring.rotation.y = t * 0.7 + lm.x * 0.01; lm.ring.position.y = lm.y + Math.sin(t * 1.1 + lm.x * 0.02) * 1.6; }
  }
}