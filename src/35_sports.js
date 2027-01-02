/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 35 极限运动地图（攀岩绝壁 / 翼装峡谷）
 *   多地图系统：G.sport = 'snow' | 'climb' | 'wingsuit'
 *   独立于滑雪物理，按模式切换更新函数与相机
 * ===================================================================== */

const SPORTS = [
  { id: 'snow', sport: 'snow', icon: '🏔', name: '雪山滑雪场', desc: '6 种雪具 · 6 座雪峰（新增落星峰 / 白鹿峰 / 望北峰）' },
  { id: 'climb', sport: 'climb', icon: '🧗', name: '绝壁攀岩', desc: '110 米岩壁 · 体力与锚点' },
  { id: 'wingsuit', sport: 'wingsuit', icon: '🪽', name: '翼装峡谷', desc: '高空俯冲 · 峡谷自由飞' },
  { id: 'paraglide', sport: 'paraglide', icon: '🪂', name: '滑翔伞', desc: '热气流盘升 · 伞翼与吊带' },
  { id: 'freefly', sport: 'paraglide', icon: '🕊', name: '自由飞行', desc: '3072m 开放雪山 · 13 地标 · 18 热气流' },
  { id: 'skydive', sport: 'skydive', icon: '🪂', name: '高空跳伞', desc: '820m 自由落体 · 开伞滑翔' },
  { id: 'grass', sport: 'foot', icon: '❄️', name: '雪岭原野', desc: '3000m 连续雪原 · 冰湖 · 越野车 · 可爬可砍大树 · 3 座新雪峰' },
  { id: 'forest', sport: 'foot', icon: '🌲', name: '雪境松林', desc: '3000m 松林雪原 · 古树王 · 越野车 · 冰湖 · 3 座新雪峰' },
  { id: 'snowfoot', sport: 'foot', icon: '🥾', name: '雪山徒步', desc: '下地走路 · 爬树 · 捡载具 · 滑翔' },
];

const _CLIMB = { cx: 200, cz: 1215, w: 46, h: 110, d: 20 };
const _WING = { x: -40, z: -600 };

/* ---------------- 建图：攀岩绝壁 ---------------- */
function buildClimbZone(scene) {
  const baseY = terrainH(_CLIMB.cx, _CLIMB.cz) - 0.5;
  const topY = baseY + _CLIMB.h;
  const frontZ = _CLIMB.cz - _CLIMB.d / 2;
  const g = new THREE.Group();
  const rockTex = ASSETS.cliff ? ASSETS.cliff.clone() : null;
  if (rockTex) { rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping; rockTex.repeat.set(4, 10); rockTex.needsUpdate = true; }
  const wallMat = new THREE.MeshStandardMaterial({ color: rockTex ? 0xcfd6df : 0x707b88, map: rockTex, roughness: 0.92, metalness: 0.02 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(_CLIMB.w, _CLIMB.h + 8, _CLIMB.d), wallMat);
  wall.position.set(_CLIMB.cx, baseY + (_CLIMB.h + 8) / 2 - 4, _CLIMB.cz);
  wall.castShadow = true; wall.receiveShadow = true; g.add(wall);
  // 两侧扶壁，让岩壁不那么“方”
  const buttMat = new THREE.MeshStandardMaterial({ color: 0x8f9aa8, roughness: 0.95 });
  for (const sgn of [-1, 1]) {
    const bt = new THREE.Mesh(new THREE.BoxGeometry(9, _CLIMB.h * 0.72, _CLIMB.d + 9), buttMat);
    bt.position.set(_CLIMB.cx + sgn * (_CLIMB.w / 2 + 2.5), baseY + _CLIMB.h * 0.36, _CLIMB.cz);
    bt.rotation.z = sgn * 0.04; bt.castShadow = true; g.add(bt);
  }
  // 雪檐（每 22 米一个休息平台/锚点）
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.86 });
  const ledges = [];
  for (let k = 1; k <= 4; k++) {
    const ly = baseY + k * 22;
    const side = k % 2 ? 1 : -1;
    const lx = _CLIMB.cx + side * (_CLIMB.w * 0.16);
    const ld = new THREE.Mesh(new THREE.BoxGeometry(_CLIMB.w * 0.42, 0.9, 2.2), snowMat);
    ld.position.set(lx, ly, frontZ - 1.25); ld.castShadow = true; ld.receiveShadow = true; g.add(ld); ledges.push({ x: lx, y: ly });
    // 金属锚点
    const anc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 6, 12), new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.35, metalness: 0.9 }));
    anc.position.set(_CLIMB.cx, ly + 1.4, frontZ - 0.25); g.add(anc);
  }
  // 攀岩支点（彩色岩点）
  const HOLD_COL = [0xffd23f, 0xff5a36, 0x6fe3ff, 0x7dffb0, 0xffffff, 0xb98cff];
  const holdGeo = new THREE.OctahedronGeometry(0.5, 0);
  const rng = mulberry32(777);
  const holdMats = HOLD_COL.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.05 }));
  // v3.1：约 350 个岩点原本是 350 个独立 Mesh（350 次 draw call / 帧）→ 按颜色分 6 组 InstancedMesh
  const holdList = [];
  for (let y = 2.0; y < _CLIMB.h - 1.5; y += 2.1) {
    const cols = 6 + Math.floor(rng() * 3);
    for (let i = 0; i < cols; i++) {
      const hx = _CLIMB.cx + ((i + 0.5) / cols - 0.5) * _CLIMB.w * 0.86 + (rng() - 0.5) * 3.2;
      const hy = baseY + y + (rng() - 0.5) * 1.6;
      const hs = 0.15 + rng() * 0.16;
      holdList.push({
        ci: Math.floor(rng() * holdMats.length),
        x: hx, y: hy, z: frontZ - 0.12 + rng() * 0.08,
        rx: (rng() - 0.5) * 0.5, rz: (rng() - 0.5) * 1.6,
        sx: hs * 1.35, sy: hs * 0.95,
      });
    }
  }
  const _hd = new THREE.Object3D();
  for (let ci = 0; ci < holdMats.length; ci++) {
    const mine = holdList.filter(h => h.ci === ci);
    if (!mine.length) continue;
    const im = new THREE.InstancedMesh(holdGeo, holdMats[ci], mine.length);
    for (let k = 0; k < mine.length; k++) {
      const h = mine[k];
      _hd.position.set(h.x, h.y, h.z); _hd.rotation.set(h.rx, 0, h.rz); _hd.scale.set(h.sx, h.sy, 0.62);
      _hd.updateMatrix(); im.setMatrixAt(k, _hd.matrix);
    }
    im.instanceMatrix.needsUpdate = true; im.castShadow = false; im.frustumCulled = false;
    g.add(im);
  }
  // 顶部平台 + 旗帜 + 奖杯
  const deck = new THREE.Mesh(new THREE.BoxGeometry(_CLIMB.w + 2, 1.3, 10), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 }));
  deck.position.set(_CLIMB.cx, topY + 0.2, frontZ - 3.2); deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
  const deckSnow = new THREE.Mesh(new THREE.BoxGeometry(_CLIMB.w + 2, 0.22, 10), snowMat);
  deckSnow.position.set(_CLIMB.cx, topY + 0.92, frontZ - 3.2); g.add(deckSnow);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 9, 6), new THREE.MeshStandardMaterial({ color: 0xcfd6df, roughness: 0.4, metalness: 0.7 }));
  pole.position.set(_CLIMB.cx + _CLIMB.w / 2 - 3, topY + 5.6, frontZ - 3.2); g.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.0, 0.08), new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: 0.7 }));
  flag.position.set(_CLIMB.cx + _CLIMB.w / 2 - 4.9, topY + 9.2, frontZ - 3.2); g.add(flag);
  const cup = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.25, metalness: 0.9 }));
  cup.position.set(_CLIMB.cx + 15.5, topY + 1.35, frontZ - 7.6); g.add(cup);
  const cupBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.9), new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.8 }));
  cupBase.position.set(_CLIMB.cx + 15.5, topY + 0.95, frontZ - 7.6); g.add(cupBase);
  // 底部出发垫
  const mat0 = new THREE.Mesh(new THREE.BoxGeometry(12, 0.28, 6), new THREE.MeshStandardMaterial({ color: 0x3a78c2, roughness: 0.8 }));
  mat0.position.set(_CLIMB.cx, baseY + 0.18, frontZ - 3.0); mat0.receiveShadow = true; g.add(mat0);
  scene.add(g);
  W.climb = { cx: _CLIMB.cx, cz: _CLIMB.cz, w: _CLIMB.w, h: _CLIMB.h, frontZ, baseY, topY, g, ledges };
}

/* ---------------- 建图：翼装峡谷 ---------------- */
function buildWingZone(scene) {
  const baseY = terrainH(_WING.x, _WING.z);
  const TH = 22.0, deckY = baseY + TH;
  const py = deckY + 1.0;
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8aa0b8, roughness: 0.35, metalness: 0.8 });
  // 出发小屋（塔基）
  const hut = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 11), new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.9 }));
  hut.position.set(_WING.x, baseY + 2.6, _WING.z); hut.castShadow = true; hut.receiveShadow = true; g.add(hut);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 3.4, 4), new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.85 }));
  roof.position.set(_WING.x, baseY + 6.6, _WING.z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
  // 高塔钢腿 + 交叉斜撑
  const legH = TH - 4.0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, legH + 6, 8), steel);
    leg.position.set(_WING.x + sx * 4.6, baseY + 4.0 + legH / 2 - 3, _WING.z + sz * 4.6);
    leg.rotation.z = -sx * 0.035; leg.rotation.x = sz * 0.035; leg.castShadow = true; g.add(leg);
  }
  for (const yy of [0.35, 0.72]) {
    const lv = baseY + 4 + legH * yy;
    for (const sz of [-1, 1]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.24, 0.24), steel);
      br.position.set(_WING.x, lv, _WING.z + sz * 4.3); g.add(br);
      const br2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 10.5), steel);
      br2.position.set(_WING.x + sz * 4.3, lv, _WING.z); g.add(br2);
    }
    for (const s2 of [-1, 1]) {
      const dg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 13.5, 0.2), steel);
      dg.position.set(_WING.x + s2 * 4.5, lv + 3.3, _WING.z - 4.4); dg.rotation.x = s2 * 0.62; g.add(dg);
      const dg2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 13.5, 0.2), steel);
      dg2.position.set(_WING.x + s2 * 4.5, lv + 3.3, _WING.z + 4.4); dg2.rotation.x = -s2 * 0.62; g.add(dg2);
    }
  }
  // 起飞台甲板（塔顶）
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.8, 12), woodMat);
  deck.position.set(_WING.x, deckY, _WING.z); deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
  const deckSnow = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 12.2), new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.86 }));
  deckSnow.position.set(_WING.x, deckY + 0.46, _WING.z); g.add(deckSnow);
  // 前伸跳台坡道（朝 +z 下坡方向，下倾）
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.38, 15), woodMat);
  ramp.position.set(_WING.x, deckY - 1.2, _WING.z + 13.0); ramp.rotation.x = 0.17; ramp.castShadow = true; g.add(ramp);
  // 栏杆 + 顶旗
  for (let i = -1; i <= 1; i += 2) {
    for (const zz of [-5.4, -1.8, 1.8, 5.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 6), steel);
      post.position.set(_WING.x + i * 5.6, deckY + 1.2, _WING.z + zz); g.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 11), steel);
    rail.position.set(_WING.x + i * 5.6, deckY + 1.92, _WING.z); g.add(rail);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 8, 6), steel);
  pole.position.set(_WING.x + 5.1, deckY + 4.4, _WING.z - 5.0); g.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.9, 0.08), new THREE.MeshStandardMaterial({ color: 0x6fe3ff, roughness: 0.6 }));
  flag.position.set(_WING.x + 3.4, deckY + 7.6, _WING.z - 5.0); g.add(flag);
  scene.add(g);
  W.wing = { x: _WING.x, z: _WING.z, y: py, yaw: 0, baseY, deckY, g };
}

/* ---------------- 建图：滑翔伞起飞场（热气流光柱 + 落地靶圈） ---------------- */
const _PG = { x: 260, z: -330, yaw: 0, landX: 250, landZ: 610, landR: 30 };
// 热气流柱分布在雪坡上空，想爬升就主动拐进去盘旋
const _PG_TH = [
  { x: 352, z: -150, r: 42, lift: 4.4, top: 614 },
  { x: 208, z: 52, r: 46, lift: 5.2, top: 590 },
  { x: 284, z: 300, r: 48, lift: 5.4, top: 554 },
];

function buildParaglideZone(scene) {
  const g = new THREE.Group();
  const courseG = new THREE.Group(); g.add(courseG);   // 滑翔伞图热气流（3 根）；自由飞行图会整组隐藏
  const baseY = terrainH(_PG.x, _PG.z);
  const deckY = baseY + 0.62;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 });
  const woodMat2 = new THREE.MeshStandardMaterial({ color: 0x6f5338, roughness: 0.88 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.86 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8aa0b8, roughness: 0.4, metalness: 0.78 });
  const orangeM = new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: 0.7, side: THREE.DoubleSide });
  const whiteM = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.7, side: THREE.DoubleSide });

  // 起飞木平台（4 立柱 + 前伸下坡跑道）
  const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.65, 10.5), woodMat);
  deck.position.set(_PG.x, deckY - 0.325, _PG.z); deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
  const snowTop = new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.10, 10.7), snowMat);
  snowTop.position.set(_PG.x, deckY + 0.05, _PG.z); snowTop.receiveShadow = true; g.add(snowTop);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.4, 0.34), woodMat2);
    leg.position.set(_PG.x + sx * 4.7, deckY - 2.0, _PG.z + sz * 4.7); g.add(leg);
  }
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 8.4), woodMat);
  ramp.position.set(_PG.x, deckY - 0.48, _PG.z + 9.3); ramp.rotation.x = 0.15; ramp.castShadow = true; g.add(ramp);
  // 风向袋（橙白两段锥筒）
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 9, 6), steel);
  pole.position.set(_PG.x + 4.8, deckY + 4.5, _PG.z - 4.6); g.add(pole);
  const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.40, 1.0, 12, 1, true), orangeM);
  c1.rotation.x = Math.PI / 2; c1.position.set(_PG.x + 4.8, deckY + 8.2, _PG.z - 4.6 + 0.62); g.add(c1);
  const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.95, 12, 1, true), whiteM);
  c2.rotation.x = Math.PI / 2; c2.position.set(_PG.x + 4.8, deckY + 8.2, _PG.z - 4.6 + 1.60); g.add(c2);
  // 营地帐篷
  const tx = _PG.x - 13.0, tz = _PG.z - 6.0, ty = terrainH(tx, tz);
  const tent = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 3.8), whiteM);
  tent.position.set(tx, ty + 1.2, tz); tent.castShadow = true; g.add(tent);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.0, 2.0, 4), orangeM);
  roof.position.set(tx, ty + 3.4, tz); roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
  // 平台两侧旗杆
  for (const sgn of [-1, 1]) {
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.2, 6), steel);
    fp.position.set(_PG.x + sgn * 4.2, deckY + 2.6, _PG.z + 5.3); g.add(fp);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.06), orangeM);
    fl.position.set(_PG.x + sgn * 4.2 + 0.72, deckY + 4.3, _PG.z + 5.3); g.add(fl);
  }

  // 落地靶圈：贴合地形的双圈栅格（外圈橙 / 内圈白）+ 靶心
  const qTilt = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), upV = new THREE.Vector3(0, 1, 0), nV = new THREE.Vector3();
  for (const [rr, hex] of [[_PG.landR, 0xff5a36], [16, 0xf4f7fb]]) {
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    const n = Math.round(rr * 1.15), len = TAU * rr / n + 0.45;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const x = _PG.landX + Math.cos(a) * rr, z = _PG.landZ + Math.sin(a) * rr;
      const gr = terrainGrad(x, z);
      nV.set(-gr[0], 1, -gr[1]).normalize(); qTilt.setFromUnitVectors(upV, nV);
      qYaw.setFromAxisAngle(upV, a + Math.PI / 2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.10, 1.25), mat);
      b.position.set(x, terrainH(x, z) + 0.30, z);
      b.quaternion.copy(qTilt).multiply(qYaw);
      g.add(b);
    }
  }
  {
    const gr = terrainGrad(_PG.landX, _PG.landZ); nV.set(-gr[0], 1, -gr[1]).normalize();
    const bull = new THREE.Mesh(new THREE.CircleGeometry(4.2, 20), new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide }));
    bull.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nV);
    bull.position.set(_PG.landX, terrainH(_PG.landX, _PG.landZ) + 0.35, _PG.landZ);
    g.add(bull);
  }

  // 热气流：半透明光柱 + 上升雪粒（圆形软点贴图）
  const dotCv = document.createElement('canvas'); dotCv.width = dotCv.height = 32;
  { const dc = dotCv.getContext('2d'); const gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(235,248,255,.75)'); gr.addColorStop(1, 'rgba(220,240,255,0)');
    dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32); }
  const dotTex = new THREE.CanvasTexture(dotCv);
  // 热气流光柱的竖向渐变（底亮顶淡）
  const colCv = document.createElement('canvas'); colCv.width = 4; colCv.height = 128;
  { const cc = colCv.getContext('2d'); const lg = cc.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(90,190,255,0)'); lg.addColorStop(0.25, 'rgba(90,190,255,0.10)');
    lg.addColorStop(0.78, 'rgba(110,205,255,0.30)'); lg.addColorStop(1, 'rgba(150,225,255,0.58)');
    cc.clearRect(0, 0, 4, 128); cc.fillStyle = lg; cc.fillRect(0, 0, 4, 128); }
  const colTex = new THREE.CanvasTexture(colCv);
  const thermals = [];
  for (const def of _PG_TH) {
    const bot = terrainH(def.x, def.z) + 10;
    const h = def.top - bot, NP = 96;
    const posA = new Float32Array(NP * 3);
    const angA = new Float32Array(NP), radA = new Float32Array(NP), yA = new Float32Array(NP), spdA = new Float32Array(NP);
    const rng = mulberry32((def.x * 131 + def.z * 17 + 99) | 0);
    for (let i = 0; i < NP; i++) { angA[i] = rng() * TAU; radA[i] = Math.sqrt(rng()) * def.r * 0.86; yA[i] = rng() * h; spdA[i] = 0.8 + rng() * 0.6; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posA, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dotTex, color: 0xf0fbff, size: 3.0, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true }));
    pts.frustumCulled = false; courseG.add(pts);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(def.r * 0.95, def.r * 0.68, h, 26, 1, true),
      new THREE.MeshBasicMaterial({ map: colTex, color: 0x6cc6ff, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    col.position.set(def.x, bot + h / 2, def.z); courseG.add(col);
    // 柱脚光环：远处一眼就能找到热气流
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(def.r * 0.70, 0.62, 8, 44),
      new THREE.MeshBasicMaterial({ color: 0xb4ecff, transparent: true, opacity: 0.6, depthWrite: false }));
    baseRing.rotation.x = Math.PI / 2; baseRing.position.set(def.x, bot - 5.5, def.z); courseG.add(baseRing);
    // 柱身三层青色光环：飞行高度上也能一眼认出热气流位置
    for (const kf of [0.30, 0.55, 0.80]) {
      const hr = new THREE.Mesh(new THREE.TorusGeometry(def.r * 0.58, 0.55, 8, 44),
        new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0.5, depthWrite: false }));
      hr.rotation.x = Math.PI / 2; hr.position.set(def.x, bot + h * kf, def.z); courseG.add(hr);
    }
    thermals.push({ x: def.x, z: def.z, r: def.r, lift: def.lift, top: def.top, bot, h, pts, posA, angA, radA, yA, spdA, NP });
  }

  scene.add(g);
  const pgm = buildParagliderMesh();
  W.pg = { x: _PG.x, z: _PG.z, y: deckY, yaw: _PG.yaw, baseY, deckY, landX: _PG.landX, landZ: _PG.landZ, landR: _PG.landR, g, courseG, courseThermals: thermals, thermals, wing: pgm.wing };
}

/* ---------------- 滑翔伞模型：冲压空气翼（22 气囊格）+ 伞绳 + 组带 + 座袋 ---------------- */
function buildParagliderMesh(pal) {
  const HALF = 5.8, CH = 2.75, CELLN = 22, SUB = 4;
  const NS = CELLN * SUB + 1;
  const SEC = [0, 0.055, 0.14, 0.27, 0.43, 0.61, 0.79, 0.92, 1.0];
  const M = SEC.length, PTS = 2 * M - 2;
  const pos = new Float32Array(NS * PTS * 3), col = new Float32Array(NS * PTS * 3);
  const PAL = pal || [0xff5a36, 0xff8a3a, 0xffd23f, 0xf4f7fb, 0x3fa8ff, 0x2f6fe0];   // 可换配色（AI 伞友）
  const tmpC = new THREE.Color();
  const arc = u => -1.30 * u * u, sweep = u => -0.95 * u * u, chord = u => CH * (1 - 0.34 * u * u);
  const foil = (s, c) => {
    const st = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, 0.72))), 0.86);
    const yc = 0.075 * c * Math.sin(Math.PI * s), yt = 0.108 * c * st;
    return [yc + yt, yc - yt];
  };
  const surf = (u, s, top) => {
    const c = chord(u), f = foil(s, c);
    return [u * HALF, arc(u) + (top ? f[0] : f[1]), (0.5 - s) * c + sweep(u)];
  };
  for (let k = 0; k < NS; k++) {
    const u = (k / (NS - 1)) * 2 - 1, c = chord(u);
    const cell = Math.min(CELLN - 1, Math.floor(k / SUB));
    const isRib = (k % SUB) === 0;
    tmpC.setHex(PAL[cell % PAL.length]);
    let vi = 0;
    const put = (s, top) => {
      const f = foil(s, c);
      const o = (k * PTS + vi) * 3;
      pos[o] = u * HALF; pos[o + 1] = arc(u) + (top ? f[0] : f[1]); pos[o + 2] = (0.5 - s) * c + sweep(u);
      let ff = top ? 1.0 : 0.70;
      if (isRib) ff *= 0.30;          // 气囊隔肋（暗线）
      if (s < 0.07) ff *= 0.38;        // 前缘进气口
      col[o] = tmpC.r * ff; col[o + 1] = tmpC.g * ff; col[o + 2] = tmpC.b * ff;
      vi++;
    };
    for (let j = 0; j < M; j++) put(SEC[j], true);
    for (let j = M - 2; j >= 1; j--) put(SEC[j], false);
  }
  const idx = [];
  for (let k = 0; k < NS - 1; k++) for (let j = 0; j < PTS; j++) {
    const a = k * PTS + j, b = k * PTS + ((j + 1) % PTS), c2 = (k + 1) * PTS + ((j + 1) % PTS), d = (k + 1) * PTS + j;
    idx.push(a, b, c2, a, c2, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const canopy = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.03, side: THREE.DoubleSide }));
  canopy.castShadow = true;

  const wing = new THREE.Group();
  wing.add(canopy);

  // 伞绳（细圆柱）+ 组带 + 刹车绳 + 座袋吊带
  const lines = new THREE.Group(); wing.add(lines);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x232c3a });
  const up = new THREE.Vector3(0, 1, 0), dv = new THREE.Vector3();
  const strut = (ax, ay, az, bx, by, bz, r) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 5), lineMat);
    dv.set(bx - ax, by - ay, bz - az);
    const len = dv.length();
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    m.quaternion.setFromUnitVectors(up, dv.normalize());
    m.scale.y = len;
    lines.add(m);
  };
  for (const sgn of [-1, 1]) {
    const jx = sgn * 0.52, jy = -2.30, jz = 0.06;
    for (const uu of [0.10, 0.34, 0.60, 0.82, 0.97]) {
      const p = surf(sgn * uu, 0.42, false);
      strut(p[0], p[1] - 0.03, p[2], jx, jy, jz, 0.021);
    }
    strut(jx, jy, jz, sgn * 0.31, -3.42, 0.26, 0.030);
    strut(jx, jy, jz, sgn * 0.15, -3.44, 0.20, 0.030);
    strut(jx, jy, jz, sgn * 0.20, -4.50, -0.02, 0.034);
    const pb = surf(sgn * 0.28, 0.93, false);
    strut(pb[0], pb[1] - 0.02, pb[2], sgn * 0.28, -3.38, 0.34, 0.020);
  }

  // 座袋（坐板 + 靠背 + 橙色储物包）
  const seatMat = stdMat(0x1c2230, 0.82, 0.05), accM = stdMat(0xff9a3a, 0.5, 0.08);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.54), seatMat); seat.position.set(0, -4.56, 0.02); wing.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.10), seatMat); back.position.set(0, -4.30, -0.30); back.rotation.x = -0.14; wing.add(back);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.30), accM); bag.position.set(0, -4.72, -0.34); wing.add(bag);
  wing.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { wing, canopy, lines };
}

/* 坡面升力（v3.2）：朝着上坡方向飞 = 迎面撞上抬升的气流（滑翔伞的「动力气流」），飞得越快升力越大 */
function pgRidgeLift(x, z, yaw, sp) {
  const e = 8, dx = Math.sin(yaw), dz = Math.cos(yaw);
  const slope = (terrainH(x + dx * e, z + dz * e) - terrainH(x, z)) / e;
  return Math.min(6.0, clamp(slope - 0.05, 0, 1.0) * sp * 0.62);
}

/* ---------------- 热气流粒子 ---------------- */
function updatePgThermals(dt) {
  const pg = W.pg; if (!pg) return;
  const t = G.time || 0;
  for (const th of pg.thermals) {
    for (let i = 0; i < th.NP; i++) {
      th.yA[i] += dt * (th.lift * 0.75 + 2.2) * th.spdA[i];
      if (th.yA[i] > th.h) th.yA[i] -= th.h;
      const a = th.angA[i] + t * (0.14 + 0.20 * (1 - th.radA[i] / th.r)) + th.yA[i] * 0.008;
      th.posA[i * 3] = th.x + Math.cos(a) * th.radA[i];
      th.posA[i * 3 + 1] = th.bot + th.yA[i];
      th.posA[i * 3 + 2] = th.z + Math.sin(a) * th.radA[i];
    }
    th.pts.geometry.attributes.position.needsUpdate = true;
  }
}

/* ---------------- 地图切换 ---------------- */
function placeForSport() {
  if (G.sport === 'climb' && W.climb) {
    const c = W.climb;
    P.x = c.cx; P.z = c.frontZ - 0.82; P.y = c.baseY + 1.2; P.yaw = 0;
    P.vx = P.vz = P.vy = 0; P.speed = 0; P.grounded = true; P.lift = null;
    P.climbE = 1; P.climbT = 0; P.climbDone = false; P.climbCd = 0; P.vyJump = 0;
    P.boostT = 0; P.boostE = 1; P.grab = false; P.charging = false;
    if (window.resetTrack) resetTrack();
    return;
  }
  if (G.sport === 'wingsuit' && W.wing) {
    const w = W.wing;
    P.x = w.x; P.z = w.z; P.y = w.y; P.yaw = w.yaw;
    P.vx = P.vz = P.vy = 0; P.speed = 0; P.grounded = true; P.lift = null;
    P.wsFly = false; P.wsPitch = 0; P.wsRoll = 0; P.wsT = 0; P.wsLanded = false;
    P.boostT = 0; P.boostE = 1;
    if (window.resetTrack) resetTrack();
    return;
  }
  if (G.sport === 'paraglide' && W.pg) {
    const pg = W.pg;
    syncSportMapMode();
    P.x = pg.x; P.z = pg.z; P.y = pg.y; P.yaw = pg.yaw;
    P.vx = P.vz = P.vy = 0; P.speed = 0; P.grounded = true; P.lift = null;
    P.pgPhase = 'ground'; P.pgT = 0; P.pgSpeed = 0; P.pgRoll = 0; P.pgPitch = 0; P.pgClimb = 0; P.pgSeat = 0; P.pgLanded = false;
    P.pgSpiralT = 0; P.pgSpiralOn = false; P.pgFlyT = 0;
    P.pgCut = false; P.pgOpenT = 0; P._pgJmpEdge = false;
    if (pg.wing) pg.wing.visible = true;
    P.boostT = 0; P.boostE = 1;
    if (window.resetTrack) resetTrack();
    return;
  }
  if (G.sport === 'foot' && window.footPlaceAt) {
    footPlaceAt();
    return;
  }
  if (G.sport === 'skydive' && window.skydivePlace) {
    skydivePlace();
    return;
  }
  placePlayer(G.spawnAt);
}

function applySportVisual() {
  // 滑翔伞伞翼挂在人物 root 下：换图/重建模型前先摘下来，避免残留在旧模型上
  if (W.pg && W.pg.wing && W.pg.wing.parent) W.pg.wing.parent.remove(W.pg.wing);
  if (G.sport === 'snow') return;
  P.modelRide = null; rebuildRiderModel(true);
  if (!P.model) return;
  P.model.root.visible = true;
  if (P.model.gear) P.model.gear.visible = false;
  if (P.model.rig && P.model.rig.poles) { P.model.rig.poles.l.visible = false; P.model.rig.poles.r.visible = false; }
  P.model.stance.rotation.y = 0;
  P.model.stance.position.set(0, 0, 0);
  if (G.sport === 'paraglide' && W.pg && W.pg.wing) {
    P.model.root.add(W.pg.wing);
    W.pg.wing.visible = true;
    W.pg.wing.position.set(0, 5.53, 0);
    W.pg.wing.traverse(o => { if (o.isMesh) { o.frustumCulled = false; } });
  }
  if (G.sport === 'skydive' && W.pg && W.pg.wing) {
    P.model.root.add(W.pg.wing);
    W.pg.wing.visible = false;
    W.pg.wing.position.set(0, 5.53, 0);
    W.pg.wing.traverse(o => { if (o.isMesh) { o.frustumCulled = false; } });
  }
  if (G.sport === 'foot' && window.applyFootVisual) applyFootVisual();
}

function chooseMap(id) {
  const m = SPORTS.find(s => s.id === id) || SPORTS[0];
  const prevMap = G.map;
  if (m.id === 'paraglide' || m.id === 'freefly') G._pgMap = m.id;   // v3.7：飞出雪域再飞回来时回到这张图
  G.map = m.id; G.sport = m.sport;
  if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { console.warn('applyBiomeScene', e); } }
  if (G.sport === 'foot' && window.closeBag) { try { closeBag(); } catch (e) { } }
  if (window.MIS && HUD && HUD.endMission) HUD.endMission(null);
  if (m.id === 'freefly' && prevMap !== 'freefly' && window.resetFreefly) resetFreefly();
  placeForSport();
  applySportVisual();
  if (HUD) {
    try { HUD.onRideChanged(); } catch (e) { }
    try { HUD.refreshPause(); } catch (e) { }
    try { HUD.buildOptRow(); } catch (e) { }
  }
  if (HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
  document.querySelectorAll('#mapRow .mapBtn').forEach(b => b.classList.toggle('on', b.dataset.map === G.map));
  document.querySelectorAll('#pMapRow .pBtn').forEach(b => b.classList.toggle('on', b.dataset.map === G.map));
  if (!G.started) {
    if (window.syncSportTitle) syncSportTitle();
    HUD.toast(`${m.icon} 已选地图：${m.name}`, '#9be6ff');
  } else {
    HUD.toast(`${m.icon} 进入 ${m.name}`, '#9be6ff');
  }
}
window.chooseMap = chooseMap;

/* 标题画面切换地图后：重摆英雄机位 */
window.syncSportTitle = function () {
  if (P.model) {
    P.model.root.visible = true;
    P.model.root.position.set(P.x, P.y, P.z);
    P.model.root.rotation.set(0, P.yaw, 0);
    P.model.root.rotation.order = 'YXZ';
  }
  const a = P.yaw + Math.PI + 0.60;
  CAM.pos.set(P.x + Math.sin(a) * 7.4, P.y + 2.5, P.z + Math.cos(a) * 7.4);
  CAM.look.set(P.x + Math.sin(P.yaw) * 5.0, P.y + 1.5, P.z + Math.cos(P.yaw) * 5.0);
};

/* ---------------- 攀岩更新 ---------------- */
function updateClimb(dt) {
  const c = W.climb; if (!c) return;
  const steer = clamp((KEYS.left || TOUCH.left ? 1 : 0) - (KEYS.right || TOUCH.right ? 1 : 0) - (TOUCH.steerAnalog || 0), -1, 1);
  let up = 0;
  if (KEYS.tuck || TOUCH.tuck) up += 1;
  if (KEYS.brake || TOUCH.brake) up -= 1;
  const sprint = !!(KEYS.boost || TOUCH.boost) && P.climbE > 0.04;
  const moving = Math.abs(steer) > 0.06 || up !== 0;
  P.climbCd = Math.max(0, (P.climbCd || 0) - dt);
  P.jumpBufT = Math.max(0, (P.jumpBufT || 0) - dt);
  const jmp = !!(KEYS.jump || TOUCH.jump || P.jumpBufT > 0);
  if (!P.climbDone) {
    P.climbT += dt;
    // 抓跳（向上扑）
    if (jmp && P.climbCd <= 0 && P.climbE > 0.15) {
      P.climbCd = 0.6; P.climbE = Math.max(0, P.climbE - 0.15); P.vyJump = 1.0; P.jumpBufT = 0;
      if (window.sfxWhoosh) sfxWhoosh();
    }
    if (P.vyJump > 0) {
      P.y += Math.min(P.vyJump * dt * 5.0, 0.5);
      P.vyJump = Math.max(0, P.vyJump - dt * 3.4);
    }
    const sp = 3.3 * (sprint ? 1.75 : 1);
    P.x += steer * sp * 1.15 * dt;          // 屏幕左 = 世界 +x（角色面朝 +z 墙）
    P.y += up * sp * dt;
    if (up > 0) P.climbE -= dt * (sprint ? 0.085 : 0.045);
    else if (up < 0) P.climbE -= dt * 0.012;
    else if (Math.abs(steer) > 0.1) P.climbE -= dt * 0.022;
    if (!moving) P.climbE += dt * 0.17;
    P.climbE = clamp(P.climbE, 0, 1);
    if (P.climbE <= 0.002 && up > 0) {
      const anchor = c.baseY + Math.max(0, Math.floor((P.y - c.baseY) / 22)) * 22;
      P.y = anchor; P.climbE = 0.38;
      if (window.HUD) HUD.toast('💧 体力耗尽，退回上一个锚点', '#ffb35e');
    }
    P.x = clamp(P.x, c.cx - c.w / 2 + 1.0, c.cx + c.w / 2 - 1.0);
    P.y = Math.max(c.baseY, P.y);
    if (P.y >= c.topY - 0.05) {
      P.y = c.topY + 0.25; P.climbDone = true; P.climbE = 1;
      G.score += 2500;
      if (!G.best.climb || P.climbT < G.best.climb) { G.best.climb = +P.climbT.toFixed(2); if (HUD && HUD.saveBest) HUD.saveBest(); }
      if (window.HUD) HUD.toast(`🧗 登顶成功！用时 ${P.climbT.toFixed(1)} 秒 +2500`, '#ffd23f');
      if (window.sfxDing) sfxDing(990, 0.4);
    }
  } else {
    P.y = damp(P.y, c.topY + 0.35, 5, dt);
  }
  P.yaw = 0; P.speed = 0; P.vx = P.vz = 0;
  P.z = c.frontZ - 0.82;
  P.climbPhase = (P.climbPhase || 0) + dt * (moving ? 7.0 : 1.4);
  syncClimbModel(dt, steer, up, moving, sprint, jmp);
}

function syncClimbModel(dt, steer, up, moving, sprint, jmp) {
  const m = P.model; if (!m) return;
  const ph = P.climbPhase || 0;
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.order = 'YXZ';
  m.root.rotation.set(0, 0, 0);
  m.lean.rotation.set(0, 0, 0);
  m.body.rotation.set(0, 0, 0); m.body.position.set(0, 0, 0);
  const r = m.rig;
  if (P.climbDone) {
    r.armL.sh.rotation.set(-0.1, 0, -0.35 + Math.sin(ph) * 0.06); r.armR.sh.rotation.set(-0.1, 0, 0.35 - Math.sin(ph) * 0.06);
    r.armL.el.rotation.set(-0.3, 0, 0); r.armR.el.rotation.set(-0.3, 0, 0);
    r.legL.hip.rotation.set(0.02, 0, 0.06); r.legR.hip.rotation.set(0.02, 0, -0.06);
    r.legL.knee.rotation.set(0.06, 0, 0); r.legR.knee.rotation.set(0.06, 0, 0);
    r.torso.rotation.set(-0.04, 0, 0); r.head.rotation.set(-0.18, 0, 0);
    return;
  }
  const a = Math.sin(ph), b = Math.sin(ph + Math.PI);
  const reach = jmp ? 0.35 : 0;
  r.armL.sh.rotation.set(-2.25 + a * 0.55 - reach, 0, -0.38); r.armR.sh.rotation.set(-2.25 + b * 0.55 - reach, 0, 0.38);
  r.armL.el.rotation.set(-0.55 - Math.max(0, a) * 0.4, 0, 0); r.armR.el.rotation.set(-0.55 - Math.max(0, b) * 0.4, 0, 0);
  r.legL.hip.rotation.set(-0.55 - b * 0.45, 0, 0.16); r.legR.hip.rotation.set(-0.55 - a * 0.45, 0, -0.16);
  r.legL.knee.rotation.set(0.85 + Math.max(0, b) * 0.5, 0, 0); r.legR.knee.rotation.set(0.85 + Math.max(0, a) * 0.5, 0, 0);
  r.torso.rotation.set(-0.02, -steer * 0.22, steer * 0.10);
  r.head.rotation.set(-0.42 - up * 0.15, 0, 0);
}

/* ---------------- 翼装飞行更新 ---------------- */
function updateWingsuit(dt) {
  const w = W.wing; if (!w) return;
  const steer = clamp((KEYS.left || TOUCH.left ? 1 : 0) - (KEYS.right || TOUCH.right ? 1 : 0) - (TOUCH.steerAnalog || 0), -1, 1);
  P.jumpBufT = Math.max(0, (P.jumpBufT || 0) - dt);
  if (!P.wsFly) {
    P.x = w.x; P.z = w.z; P.y = w.y; P.yaw = w.yaw; P.speed = 0; P.vx = P.vz = 0;
    P.wsPitch = damp(P.wsPitch || 0, 0, 6, dt); P.wsRoll = damp(P.wsRoll || 0, 0, 6, dt);
    if (KEYS.jump || TOUCH.jump || P.jumpBufT > 0) {
      P.jumpBufT = 0;
      P.wsFly = true; P.speed = 27; P.vy = 3.2; P.wsPitch = -0.10; P.wsT = 0;
      if (window.HUD) HUD.toast('🪽 起飞！左右转向 · 上推俯冲加速 / 下拉拉起', '#9be6ff');
      if (window.sfxWhoosh) sfxWhoosh();
    }
    syncWingModel(dt, steer);
    return;
  }
  P.wsT = (P.wsT || 0) + dt;
  const upIn = !!(KEYS.tuck || TOUCH.tuck), dnIn = !!(KEYS.brake || TOUCH.brake);
  // v3.2 气动重做：上推=机头下压俯冲（高度换速度），下拉=拉起（速度换高度，俯冲攒速后拉能窜起来）
  const pt = -0.06 - (upIn ? 0.52 : 0) + (dnIn ? 0.36 : 0) + steer * 0.10;
  P.wsPitch = damp(P.wsPitch, clamp(pt, -0.64, 0.32), 4.6, dt);
  const boost = !!(KEYS.boost || TOUCH.boost);
  let sp = P.speed;
  // v3.10：翼装限速——俯冲极速 50 m/s（180 km/h，原 78 m/s≈280 km/h 太离谱），巡航 ~85 km/h、俯冲 ~160 km/h
  const tgt = clamp(22 - 44 * Math.sin(P.wsPitch) + (boost ? 14 : 0), 14, 50);
  sp = clamp(sp + (tgt - sp) * (tgt > sp ? 1.9 : 1.25) * dt, 13, 52);
  P.speed = sp;
  // 左推（steer>0）= 向左转 = yaw 增大
  P.yaw = wrapA(P.yaw + steer * (1.12 + sp * 0.0045) * dt);
  const sink = 1.45 * Math.pow(26 / sp, 0.5);
  const kL = clamp(sp / 26, 0.35, 1.05);   // 速度不够时拉杆没升力（失速感）
  P.vy = clamp(sp * Math.sin(P.wsPitch) * 0.82 * (P.wsPitch > 0 ? kL : 1) - sink, -34, 14);
  const hsp = sp * Math.cos(P.wsPitch);
  P.x += Math.sin(P.yaw) * hsp * dt;
  P.z += Math.cos(P.yaw) * hsp * dt;
  P.y += P.vy * dt;
  P.vx = Math.sin(P.yaw) * hsp; P.vz = Math.cos(P.yaw) * hsp;
  P.wsRoll = damp(P.wsRoll || 0, steer * 0.9, 5, dt);
  const lim = WORLD - 70;
  if (Math.abs(P.x) > lim || Math.abs(P.z) > lim) {
    P.x = clamp(P.x, -lim, lim); P.z = clamp(P.z, -lim, lim); P.yaw += dt * 1.3;
  }
  // 落地
  const gy = terrainH(P.x, P.z);
  if (P.y <= gy + 1.35) {
    if (P.speed < 34 && P.wsPitch > -0.36) {
      P.y = gy; P.wsFly = false; P.wsLanded = true; P.speed = 0;
      G.score += 1200;
      if (window.HUD) HUD.toast(`🪂 安全着陆！用时 ${(P.wsT || 0).toFixed(1)} 秒 +1200`, '#7dffb0');
      if (window.sfxDing) sfxDing(900, 0.35);
      P.wsPitch = 0;
    } else {
      if (window.HUD) HUD.toast('💥 落地速度太快，摔进雪堆了！回到起飞台', '#ff8f6b');
      if (window.sfxThump) sfxThump(1);
      placeForSport(); applySportVisual();
    }
  }
  syncWingModel(dt, steer);
}

function syncWingModel(dt, steer) {
  const m = P.model; if (!m) return;
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.order = 'YXZ';
  m.root.rotation.set(-(P.wsPitch || 0) - 0.06, P.yaw, -(P.wsRoll || 0));
  m.lean.rotation.set(0, 0, 0);
  m.body.rotation.set(0, 0, 0); m.body.position.set(0, 0, 0);
  const r = m.rig;
  const wv = Math.sin((G.time || 0) * 7) * 0.03;
  if (!P.wsFly) { // 起飞台站姿
    r.armL.sh.rotation.set(-0.1, 0, -0.42); r.armR.sh.rotation.set(-0.1, 0, 0.42);
    r.armL.el.rotation.set(-0.25, 0, 0); r.armR.el.rotation.set(-0.25, 0, 0);
    r.legL.hip.rotation.set(0.02, 0, 0.08); r.legR.hip.rotation.set(0.02, 0, -0.08);
    r.legL.knee.rotation.set(0.06, 0, 0); r.legR.knee.rotation.set(0.06, 0, 0);
    r.torso.rotation.set(0.05, 0, 0); r.head.rotation.set(-0.1, 0, 0);
    return;
  }
  // 翼装飞行姿势：双臂张开成翼，双腿并拢微开，身体前倾
  r.armL.sh.rotation.set(-0.12 + wv, 0, -1.48); r.armR.sh.rotation.set(-0.12 - wv, 0, 1.48);
  r.armL.el.rotation.set(-0.08, 0, 0); r.armR.el.rotation.set(-0.08, 0, 0);
  r.legL.hip.rotation.set(0.12, 0, 0.20); r.legR.hip.rotation.set(0.12, 0, -0.20);
  r.legL.knee.rotation.set(0.08, 0, 0); r.legR.knee.rotation.set(0.08, 0, 0);
  r.torso.rotation.set(0.08, 0, 0);
  r.head.rotation.set(-0.55, 0, 0);
}

/* ---------------- 滑翔伞：助跑起飞 → 伞翼滑翔 / 热气流盘升 / 螺旋下降 → 着陆 ---------------- */
/* v3.7 手动收伞 / 开伞：飞行中按 空格 或 F 收伞 → 重力俯冲快速下降 → 再按开伞（伞翼充气期间还在掉高，开太低会摔） */
function pgToggleCanopy() {
  const pg = W.pg; if (!pg || G.sport !== 'paraglide') return false;
  if (P.pgPhase !== 'fly') return false;
  if (!P.pgCut) {
    P.pgCut = true; P.pgOpenT = 0;
    P.pgSpiralT = 0; P.pgSpiralOn = false;
    P.vy = clamp(P.vy || -1.5, -26, -1.5);
    if (pg.wing) pg.wing.visible = false;
    if (window.HUD) HUD.toast('🪂 收伞！重力俯冲快速下降 · 再按 空格 / F 开伞', '#ffb35e');
    if (window.sfxWhoosh) sfxWhoosh();
  } else {
    P.pgCut = false; P.pgOpenT = 0.95;
    P.pgSpeed = clamp(P.pgSpeed || 12, 10.5, 18);
    if (pg.wing) pg.wing.visible = true;
    if (window.HUD) HUD.toast('🪂 开伞！伞翼充气中，离地太低会来不及', '#9be6ff');
    if (window.sfxThump) sfxThump(0.35);
  }
  return true;
}
window.pgToggleCanopy = pgToggleCanopy;

function updateParaglide(dt) {
  const pg = W.pg; if (!pg) return;
  updatePgThermals(dt);
  if (window.updateFreefly) updateFreefly(dt);
  const steer = clamp((KEYS.left || TOUCH.left ? 1 : 0) - (KEYS.right || TOUCH.right ? 1 : 0) - (TOUCH.steerAnalog || 0), -1, 1);
  P.jumpBufT = Math.max(0, (P.jumpBufT || 0) - dt);
  const jmp = !!(KEYS.jump || TOUCH.jump || P.jumpBufT > 0);
  const upIn = !!(KEYS.tuck || TOUCH.tuck || KEYS.boost || TOUCH.boost);        // 速度杆
  const dnIn = !!(KEYS.brake || TOUCH.brake || TOUCH.grab);                      // 双刹
  const ph = P.pgPhase || 'ground';

  if (ph === 'ground' || ph === 'landed') {
    if (ph === 'ground') { P.x = pg.x; P.z = pg.z; P.y = pg.y; P.yaw = pg.yaw; }
    else { P.y = terrainH(P.x, P.z); }
    P.speed = 0; P.vx = P.vz = P.vy = 0; P.pgSpeed = 0; P.pgClimb = 0; P.grounded = true;
    P.pgRoll = damp(P.pgRoll || 0, 0, 5, dt);
    P.pgPitch = damp(P.pgPitch || 0, 0, 5, dt);
    if (jmp) {
      P.jumpBufT = 0;
      if (ph === 'landed') { placeForSport(); applySportVisual(); }
      P.pgPhase = 'run'; P.pgT = 0; P.pgSpeed = 2.6;
      if (window.sfxWhoosh) sfxWhoosh();
      if (window.HUD) HUD.toast('🏃 助跑拉伞…', '#9be6ff');
    }
    syncParaglideModel(dt);
    return;
  }
  if (ph === 'run') {
    P.pgT = (P.pgT || 0) + dt;
    const sp = Math.min(8.4, 2.6 + P.pgT * 10.0);
    P.yaw = wrapA(P.yaw + steer * 0.22 * dt);
    P.x += Math.sin(P.yaw) * sp * dt; P.z += Math.cos(P.yaw) * sp * dt;
    const onDeck = (P.z < pg.z + 5.3 && Math.abs(P.x - pg.x) < 5.4);
    const gy = onDeck ? pg.y : terrainH(P.x, P.z);
    P.y = Math.max(gy, P.y - 6.5 * dt);
    P.speed = sp; P.pgSpeed = sp; P.grounded = true;
    P.vx = Math.sin(P.yaw) * sp; P.vz = Math.cos(P.yaw) * sp;
    P.pgRoll = damp(P.pgRoll || 0, steer * 0.12, 5, dt);
    if (P.pgT > 0.62) {
      P.pgPhase = 'fly'; P.pgFlyT = 0;
      P.pgSpeed = Math.max(10.5, sp); P.vy = 2.0; P.pgCut = false; P.pgOpenT = 0;
      P.y = Math.max(P.y + 0.5, terrainH(P.x, P.z) + 4.2); P.grounded = false;
      if (window.HUD) HUD.toast('🪂 起飞成功！左右转向 · 上推俯冲 / 下拉拉伞（可荡起来）· 朝上坡飞有坡面升力 · 蓝柱热气流盘旋爬升', '#9be6ff');
      if (window.sfxWhoosh) sfxWhoosh();
    }
    syncParaglideModel(dt);
    return;
  }

  /* ———— 飞行中 ———— */
  P.pgT = (P.pgT || 0) + dt;
  P.pgFlyT = (P.pgFlyT || 0) + dt;
  // v3.7 手动收伞 / 开伞：飞行中按 空格 或 F 收伞 → 俯冲快速下降 → 再按开伞
  const jumpEdge = jmp && !P._pgJmpEdge; P._pgJmpEdge = jmp;
  if (jumpEdge) pgToggleCanopy();
  if (P.pgOpenT > 0) P.pgOpenT = Math.max(0, P.pgOpenT - dt);
  const bm = biomeOf(G.map);

  if (P.pgCut) {
    /* —— 收伞俯冲（v3.7）：重力加速下坠，水平惯性滑行；再按 空格/F 开伞 —— */
    const diveTgt = (upIn && !dnIn) ? 19 : (dnIn ? 10.5 : 14.5);
    P.pgSpeed = damp(P.pgSpeed || 13, diveTgt, 1.4, dt);
    const spD = P.pgSpeed;
    P.yaw = wrapA(P.yaw + steer * 1.05 * dt);
    const gDive = 24 + ((upIn && !dnIn) ? 4 : 0) - (dnIn ? 9 : 0);
    P.vy = Math.max(-46, (P.vy || -2) - gDive * dt);
    P.x += Math.sin(P.yaw) * spD * dt;
    P.z += Math.cos(P.yaw) * spD * dt;
    if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge) crossBiomeByEdge(); }
    P.y += P.vy * dt;
    P.vx = Math.sin(P.yaw) * spD; P.vz = Math.cos(P.yaw) * spD;
    P.speed = Math.hypot(spD, P.vy); P.grounded = false; P.pgClimb = 0; P.pgFlare = 0;
    const ceilD = (biomeOf(G.map) === 'snow' && G.map === 'freefly') ? pg.baseY + 570 : terrainH(P.x, P.z) + 420;
    if (P.y > ceilD) { P.y = ceilD; if (P.vy > 0) P.vy = 0; }
    P.pgPitch = damp(P.pgPitch || 0, clamp(Math.atan2(-P.vy, Math.max(3, spD)), -0.95, 0.75), 5, dt);
    P.pgRoll = damp(P.pgRoll || 0, steer * 0.30, 4.5, dt);
    const gy3 = terrainH(P.x, P.z);
    if (P.pgFlyT > 0.3 && P.y <= gy3 + 1.05) {
      if (window.HUD) HUD.toast('💥 没开伞直接砸地！回到起飞台', '#ff8f6b');
      if (window.sfxThump) sfxThump(1);
      if (window.restoreSnowMapForSport) restoreSnowMapForSport();
      placeForSport(); applySportVisual();
      if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
      return;
    }
    syncParaglideModel(dt);
    return;
  }

  const trim = 14.2;
  let tgt = trim;
  if (upIn && !dnIn) tgt = 21.5; else if (dnIn && !upIn) tgt = 8.2;
  P.pgSpeed = damp(P.pgSpeed, tgt, upIn ? 1.55 : 1.25, dt);
  const sp = P.pgSpeed;
  // 螺旋下降：双刹 + 同侧压杆 持续 0.45 秒才触发（避免刹车转向时误入）
  const wantSpiral = dnIn && Math.abs(steer) > 0.65;
  P.pgSpiralT = wantSpiral ? Math.min(1.5, (P.pgSpiralT || 0) + dt) : Math.max(0, (P.pgSpiralT || 0) - dt * 2.6);
  const spiral = P.pgSpiralT > 0.45;
  if (spiral && !P.pgSpiralOn) { P.pgSpiralOn = true; if (window.HUD) HUD.toast('🌀 螺旋下降！松开转向或双刹即可改出', '#ffb35e'); }
  else if (!spiral && P.pgSpiralOn) { P.pgSpiralOn = false; }
  const turnRate = 0.52 + (dnIn ? 0.30 : 0) + (spiral ? 0.75 : 0);
  P.yaw = wrapA(P.yaw + steer * turnRate * dt);
  // 下沉率：配平 ~1.6 m/s（v3.7 提速后滑翔比仍约 8:1）；速度杆俯冲掉高快；双刹拉伞减速
  let sink = 0.42 + sp * sp * 0.0060 + Math.abs(steer) * 0.30;
  if (upIn && !dnIn) sink += 1.1;
  if (spiral) sink += 11.2;
  // 拉伞升力（v3.2）：双刹把速度换成升力——俯冲攒到 21 m/s 再拉伞能「荡」起来，速度太低就换不到
  const flare = (dnIn && !spiral) ? clamp(0.30 * (sp - 8.6), 0, 4.6) : 0;
  // 上升力量：热气流 / 本地图气流柱 + 坡面升力（朝着上坡飞）
  const lift = bm === 'snow' ? pgLiftAt(P.x, P.z, P.y) : (typeof biomeLiftAt === 'function' ? biomeLiftAt(bm, P.x, P.z, P.y) : 0);
  const ridge = pgRidgeLift(P.x, P.z, P.yaw, sp);
  P.pgClimb = lift + ridge;
  P.pgFlare = flare;
  P.vy = lift + ridge + flare - sink;
  // 开伞充气期（v3.7）：伞翼刚展开还没吃满风，仍会快速掉高——开得太低会摔
  if (P.pgOpenT > 0) { const k = P.pgOpenT / 0.95; P.vy -= 13.5 * k * k; }
  P.x += Math.sin(P.yaw) * sp * dt;
  P.z += Math.cos(P.yaw) * sp * dt;
  if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge) crossBiomeByEdge(); }
  P.y += P.vy * dt;
  P.vx = Math.sin(P.yaw) * sp; P.vz = Math.cos(P.yaw) * sp;
  P.speed = sp; P.grounded = false;
  const ceil = (biomeOf(G.map) === 'snow') ? pg.baseY + (G.map === 'freefly' ? 570 : 240) : terrainH(P.x, P.z) + 340;
  if (P.y > ceil) { P.y = ceil; if (P.vy > 0) P.vy = 0; }
  const pitchT = clamp(Math.atan2(-P.vy, Math.max(2.5, sp)), -0.42, 0.62);
  P.pgPitch = damp(P.pgPitch || 0, spiral ? 0.5 : pitchT, 4.5, dt);
  P.pgRoll = damp(P.pgRoll || 0, steer * (spiral ? 0.85 : 0.42 + (dnIn ? 0.15 : 0)), 4.5, dt);
  // 自由飞行图：飞近发现地标（纯探索加分，没有穿环）
  if (G.map === 'freefly') checkFreeLandmarks();
  // 着陆（v3.7）：下降率 < 4.6 m/s 且速度 < 19.5 m/s 且伞已充好为安全 → 雪原直接转滑雪 / 草原森林转徒步 / 湖里转游泳
  const gyL = terrainH(P.x, P.z);
  if (P.pgFlyT > 0.5 && P.y <= gyL + 1.15) {
    if (-P.vy < 4.6 && sp < 19.5 && P.pgOpenT <= 0.02) {
      const wasFree = G.map === 'freefly';
      G.score += 600;
      let ring = false;
      if (!wasFree && biomeOf(G.map) === 'snow') {
        ring = Math.hypot(P.x - pg.landX, P.z - pg.landZ) < pg.landR;
        if (ring) G.score += 1500;
      }
      if (window.sfxThump) sfxThump(0.45);
      if (window.sfxDing && ring) sfxDing(990, 0.4);
      if (window.HUD) HUD.toast(ring ? `🎯 正中靶圈！+2100 · 用时 ${(P.pgT || 0).toFixed(0)} 秒` : (wasFree ? `🪂 平稳着陆 +600 · 地标 ${P.pgLm || 0}/${W.free.landmarks.length} · 用时 ${(P.pgT || 0).toFixed(0)} 秒` : '🪂 安全着陆 +600'), '#7dffb0');
      if (window.landConvert) landConvert('paraglide', gyL);
    } else {
      if (window.HUD) HUD.toast('💥 落地太重（螺旋没改出 / 速度太快 / 开伞太晚）！回到起飞台', '#ff8f6b');
      if (window.sfxThump) sfxThump(1);
      if (window.restoreSnowMapForSport) restoreSnowMapForSport();
      placeForSport(); applySportVisual();
      if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
      return;
    }
  }
  syncParaglideModel(dt);
}

function syncParaglideModel(dt, titleMode) {
  const m = P.model; const pg = W.pg; if (!m) return;
  const ph = titleMode ? 'ground' : (P.pgPhase || 'ground');
  const flying = ph === 'fly';
  const cut = flying && !!P.pgCut;   // v3.7 收伞俯冲：伞翼隐藏、人物改成自由落体展臂姿态
  const t = G.time || 0;
  if (pg && pg.wing) pg.wing.visible = !cut;
  P.pgSeat = damp(P.pgSeat || 0, flying && !cut ? 1 : 0, 7, dt || 0.016);
  const seat = P.pgSeat;
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.order = 'YXZ';
  if (flying) m.root.rotation.set((P.pgPitch || 0) * 0.62, P.yaw, (P.pgRoll || 0) * 0.85);
  else m.root.rotation.set(0, P.yaw, 0);
  m.lean.rotation.set(0, 0, 0);
  m.body.rotation.set(0, 0, 0); m.body.position.set(0, 0, 0);
  m.stance.rotation.set(0, 0, 0);
  m.stance.position.set(0, -0.98 * seat, 0.04 + 0.02 * seat);
  if (pg && pg.wing) {
    pg.wing.position.set(0, 4.55 + 0.98 * (1 - seat) + Math.sin(t * 2.0) * 0.05 * seat, 0);
    pg.wing.rotation.set(flying ? -(P.pgPitch || 0) * 0.14 + Math.sin(t * 1.7) * 0.012 : 0, 0,
      flying ? -(P.pgRoll || 0) * 0.28 : Math.sin(t * 1.1) * 0.025);
    if (pg.wing.children[0]) pg.wing.children[0].rotation.x = flying ? Math.sin(t * 2.3) * 0.012 : 0;
  }
  const r = m.rig; if (!r) return;
  const steer = flying ? clamp((P.pgRoll || 0) / 0.45, -1, 1) : 0;
  if (cut) {
    r.armL.sh.rotation.set(-0.35, 0, -1.05); r.armR.sh.rotation.set(-0.35, 0, 1.05);
    r.armL.el.rotation.set(-0.55, 0, 0); r.armR.el.rotation.set(-0.55, 0, 0);
    r.legL.hip.rotation.set(0.12, 0, 0.22); r.legR.hip.rotation.set(0.12, 0, -0.22);
    r.legL.knee.rotation.set(0.35, 0, 0); r.legR.knee.rotation.set(0.35, 0, 0);
    r.pelvis.rotation.set(0, 0, 0);
    r.torso.rotation.set(0.10, steer * 0.05, 0); r.head.rotation.set(-0.5, steer * 0.2, 0);
    return;
  }
  const legPh = ph === 'run' ? Math.sin((P.pgT || 0) * 15) * 0.7 : 0;
  const sw = Math.sin(t * 1.9 + 0.6) * 0.05 * seat;
  const hipL = lerp(0.03, -1.22, seat) + legPh, hipR = lerp(0.03, -1.22, seat) - legPh;
  const kneeL = lerp(0.10, 0.94, seat) + Math.max(0, legPh) * 0.6 + Math.sin(t * 1.7 + 0.5) * 0.05 * seat;
  const kneeR = lerp(0.10, 0.94, seat) + Math.max(0, -legPh) * 0.6 - Math.sin(t * 1.7 + 0.5) * 0.05 * seat;
  r.legL.hip.rotation.set(hipL + sw * 0.4, 0, 0.10 + 0.03 * seat);
  r.legR.hip.rotation.set(hipR + sw * 0.4, 0, -0.10 - 0.03 * seat);
  r.legL.knee.rotation.set(kneeL, 0, 0); r.legR.knee.rotation.set(kneeR, 0, 0);
  r.pelvis.rotation.set(lerp(0.0, -0.16, seat), 0, sw * 0.25);
  r.torso.rotation.set(lerp(0.04 + (ph === 'run' ? 0.16 : 0), -0.05, seat), steer * 0.05, 0);
  r.head.rotation.set(lerp(-0.10, 0.14, seat), steer * 0.18, -steer * 0.06);
  // 双手举高抓组带；转向时低位那只手往下拉刹车
  const pullL = Math.max(0, steer) * 0.34, pullR = Math.max(0, -steer) * 0.34;
  r.armL.sh.rotation.set(lerp(-2.46, -2.50, seat) + pullL, 0, -0.24 - 0.04 * seat);
  r.armR.sh.rotation.set(lerp(-2.46, -2.50, seat) + pullR, 0, 0.24 + 0.04 * seat);
  r.armL.el.rotation.set(-0.26 - pullL * 0.5, 0, 0); r.armR.el.rotation.set(-0.26 - pullR * 0.5, 0, 0);
}

/* ---------------- 统一运动更新 / 相机 ---------------- */
function updateSport(dt) {
  if (G.sport === 'climb') updateClimb(dt);
  else if (G.sport === 'wingsuit') updateWingsuit(dt);
  else if (G.sport === 'paraglide') updateParaglide(dt);
  else if (G.sport === 'foot') { if (window.updateFoot) updateFoot(dt); }
  else if (G.sport === 'skydive') { if (window.updateSkydive) updateSkydive(dt); }
  else updatePlayer(dt);
}

function updateSportCamera(dt) {
  if (G.sport === 'climb' && W.climb) {
    const c = W.climb;
    const tx = c.cx * 0.25 + P.x * 0.75, tz = c.frontZ - 9.8;
    const ty = Math.max(P.y + 1.7, terrainH(tx, tz) + 1.5);
    CAM.pos.x = damp(CAM.pos.x, tx, 5, dt); CAM.pos.y = damp(CAM.pos.y, ty, 5, dt); CAM.pos.z = damp(CAM.pos.z, tz, 5, dt);
    CAM.look.x = damp(CAM.look.x, P.x * 0.85 + c.cx * 0.15, 7, dt);
    CAM.look.y = damp(CAM.look.y, P.y + 0.9, 7, dt);
    CAM.look.z = damp(CAM.look.z, c.frontZ, 7, dt);
    CAM.fov = damp(CAM.fov, 62, 4, dt);
  } else if (G.sport === 'wingsuit') {
    if (CAM.lookHold > 0) CAM.lookHold -= dt; else { CAM.lookYaw = damp(CAM.lookYaw, 0, 2.0, dt); CAM.lookPitch = damp(CAM.lookPitch, 0, 2.0, dt); }
    CAM.lookYaw = clamp(CAM.lookYaw, -3.0, 3.0); CAM.lookPitch = clamp(CAM.lookPitch, -0.38, 0.92);
    const dx = Math.sin(P.yaw + CAM.lookYaw), dz = Math.cos(P.yaw + CAM.lookYaw);
    const sp = P.speed || 0;
    const dist = 8.4 + sp * 0.055;
    const tx = P.x - dx * dist, tz = P.z - dz * dist;
    const ty = Math.max(P.y + 2.7 - (P.wsFly ? P.vy * 0.16 : -2.0) + Math.sin(CAM.lookPitch) * 8.0, terrainH(tx, tz) + 2.0);
    CAM.pos.x = damp(CAM.pos.x, tx, 5.5, dt); CAM.pos.y = damp(CAM.pos.y, ty, 5.5, dt); CAM.pos.z = damp(CAM.pos.z, tz, 5.5, dt);
    const lx = Math.sin(P.yaw), lz = Math.cos(P.yaw);
    CAM.look.x = damp(CAM.look.x, P.x + lx * 10, 8, dt);
    CAM.look.y = damp(CAM.look.y, P.y + 1.0, 8, dt);
    CAM.look.z = damp(CAM.look.z, P.z + lz * 10, 8, dt);
    CAM.fov = damp(CAM.fov, 66 + sp * 0.42, 4, dt);
  } else if (G.sport === 'paraglide') {
    // 第二摇杆（右半屏拖动）转视角：松手 1.4 秒后缓慢回正
    if (CAM.lookHold > 0) CAM.lookHold -= dt; else { CAM.lookYaw = damp(CAM.lookYaw, 0, 2.0, dt); CAM.lookPitch = damp(CAM.lookPitch, 0, 2.0, dt); }
    CAM.lookYaw = clamp(CAM.lookYaw, -3.0, 3.0); CAM.lookPitch = clamp(CAM.lookPitch, -0.38, 0.92);
    const sp = P.pgSpeed || 0, fly = P.pgPhase === 'fly';
    const a = P.yaw + CAM.lookYaw;
    // 站在起飞台上 / 落地后：机位拉远抬高，能看到整张伞翼；飞行中跟飞
    const dist = fly ? 14.5 + sp * 0.24 : 20.5;
    const tx = P.x - Math.sin(a) * dist, tz = P.z - Math.cos(a) * dist;
    const ty = Math.max(P.y + (fly ? 5.4 + Math.sin(CAM.lookPitch) * 9.0 - clamp(P.vy || 0, -8, 6) * 0.35 : 6.6 + Math.sin(CAM.lookPitch) * 9.0), terrainH(tx, tz) + 2.2);
    CAM.pos.x = damp(CAM.pos.x, tx, 4.5, dt); CAM.pos.y = damp(CAM.pos.y, ty, 4.5, dt); CAM.pos.z = damp(CAM.pos.z, tz, 4.5, dt);
    const dx = Math.sin(P.yaw), dz = Math.cos(P.yaw);
    CAM.look.x = damp(CAM.look.x, P.x + dx * 9, 8, dt);
    CAM.look.y = damp(CAM.look.y, P.y + 2.6, 8, dt);
    CAM.look.z = damp(CAM.look.z, P.z + dz * 9, 8, dt);
    CAM.fov = damp(CAM.fov, fly ? 64 + sp * 0.5 : 70, 4, dt);
  } else if (G.sport === 'foot') {
    if (window.footCamera) footCamera(dt);
  } else if (G.sport === 'skydive') {
    if (window.skydiveCamera) skydiveCamera(dt);
  }
}