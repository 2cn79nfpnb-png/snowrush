/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 35 极限运动地图（攀岩绝壁 / 翼装峡谷）
 *   多地图系统：G.sport = 'snow' | 'climb' | 'wingsuit'
 *   独立于滑雪物理，按模式切换更新函数与相机
 * ===================================================================== */

const SPORTS = [
  { id: 'snow', sport: 'snow', icon: '🏔', name: '雪山滑雪场', desc: '6 种雪具 · 开放雪山' },
  { id: 'climb', sport: 'climb', icon: '🧗', name: '绝壁攀岩', desc: '110 米岩壁 · 体力与锚点' },
  { id: 'wingsuit', sport: 'wingsuit', icon: '🪂', name: '翼装峡谷', desc: '高空俯冲 · 穿环飞行' },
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
  for (let y = 2.0; y < _CLIMB.h - 1.5; y += 2.1) {
    const cols = 6 + Math.floor(rng() * 3);
    for (let i = 0; i < cols; i++) {
      const hx = _CLIMB.cx + ((i + 0.5) / cols - 0.5) * _CLIMB.w * 0.86 + (rng() - 0.5) * 3.2;
      const hy = baseY + y + (rng() - 0.5) * 1.6;
      const hs = 0.15 + rng() * 0.16;
      const m = new THREE.Mesh(holdGeo, holdMats[Math.floor(rng() * holdMats.length)]);
      m.position.set(hx, hy, frontZ - 0.12 + rng() * 0.08);
      m.scale.set(hs * 1.35, hs * 0.95, 0.62); m.rotation.set((rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 1.6); m.castShadow = false;
      g.add(m);
    }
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
  // 发光穿环航线（沿下坡方向蜿蜒而下）
  const ringGeo = new THREE.TorusGeometry(5.6, 0.42, 10, 30);
  const rings = [];
  for (let i = 0; i < 14; i++) {
    const rz = _WING.z + 56 + i * 82;
    const rx = _WING.x + Math.sin(i * 0.85) * 22;
    let ry = py - (i === 0 ? 11.0 : 27.9 + (i - 1) * 16.86);   // 沿中性滑翔轨迹布环
    const gy = terrainH(rx, rz);
    if (ry < gy + 20) ry = gy + 20;
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    mesh.position.set(rx, ry, rz);
    g.add(mesh);
    rings.push({ x: rx, y: ry, z: rz, mesh, got: false });
  }
  scene.add(g);
  W.wing = { x: _WING.x, z: _WING.z, y: py, yaw: 0, baseY, deckY, g };
  W.wsRings = rings;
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
    P.wsFly = false; P.wsPitch = 0; P.wsRoll = 0; P.wsT = 0; P.wsLanded = false; P.wsRing = 0;
    P.boostT = 0; P.boostE = 1;
    for (const r of W.wsRings) { r.got = false; r.mesh.material.color.set(0xffd23f); }
    if (window.resetTrack) resetTrack();
    return;
  }
  placePlayer(G.spawnAt);
}

function applySportVisual() {
  if (G.sport === 'snow') return;
  P.modelRide = null; rebuildRiderModel(true);
  if (!P.model) return;
  P.model.root.visible = true;
  if (P.model.gear) P.model.gear.visible = false;
  if (P.model.rig && P.model.rig.poles) { P.model.rig.poles.l.visible = false; P.model.rig.poles.r.visible = false; }
  P.model.stance.rotation.y = 0;
  P.model.stance.position.set(0, 0, 0);
}

function chooseMap(id) {
  const m = SPORTS.find(s => s.id === id) || SPORTS[0];
  G.map = m.id; G.sport = m.sport;
  if (window.MIS && HUD && HUD.endMission) HUD.endMission(null);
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
      if (window.HUD) HUD.toast('🪂 起飞！左右转向 · 上推拉起 / 下拉俯冲 · 穿过金环加分', '#9be6ff');
      if (window.sfxWhoosh) sfxWhoosh();
    }
    syncWingModel(dt, steer);
    return;
  }
  P.wsT = (P.wsT || 0) + dt;
  const upIn = !!(KEYS.tuck || TOUCH.tuck), dnIn = !!(KEYS.brake || TOUCH.brake);
  const pt = -0.10 - (upIn ? 0.40 : 0) + (dnIn ? 0.46 : 0) + steer * 0.14;
  P.wsPitch = damp(P.wsPitch, clamp(pt, -0.62, 0.34), 3.0, dt);
  const boost = !!(KEYS.boost || TOUCH.boost);
  let sp = P.speed;
  // 俯冲加速 / 拉起减速（失速下限 13 m/s），加速键直接给高速档
  const tgt = clamp(26 + 42 * Math.sin(P.wsPitch) + (boost ? 24 : 0), 13, 70);
  sp = clamp(sp + (tgt - sp) * 1.35 * dt, 13, 70);
  P.speed = sp;
  // 左推（steer>0）= 向左转 = yaw 增大
  P.yaw = wrapA(P.yaw + steer * (1.12 + sp * 0.0045) * dt);
  const sink = 2.0 * Math.pow(28 / sp, 0.55);
  P.vy = sp * Math.sin(P.wsPitch) - sink;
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
  // 穿环
  for (const r of W.wsRings) {
    if (r.got) continue;
    if (Math.hypot(P.x - r.x, P.z - r.z) < 7.6 && Math.abs(P.y - r.y) < 7.6) {
      r.got = true; r.mesh.material.color.set(0x8a9bb0);
      G.score += 200; P.wsRing = (P.wsRing || 0) + 1;
      if (window.sfxDing) sfxDing(760 + P.wsRing * 30, 0.28);
      if (window.HUD) HUD.toast(`🪂 穿环 ${P.wsRing}/${W.wsRings.length} +200`, '#9be6ff');
    }
  }
  // 落地
  const gy = terrainH(P.x, P.z);
  if (P.y <= gy + 1.35) {
    if (P.speed < 25 && P.wsPitch > -0.45) {
      P.y = gy; P.wsFly = false; P.wsLanded = true; P.speed = 0;
      G.score += 1200;
      if (window.HUD) HUD.toast(`🪂 安全着陆！穿环 ${P.wsRing || 0}/${W.wsRings.length} · 用时 ${(P.wsT || 0).toFixed(1)} 秒 +1200`, '#7dffb0');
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

/* ---------------- 统一运动更新 / 相机 ---------------- */
function updateSport(dt) {
  if (G.sport === 'climb') updateClimb(dt);
  else if (G.sport === 'wingsuit') updateWingsuit(dt);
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
    const dx = Math.sin(P.yaw), dz = Math.cos(P.yaw);
    const sp = P.speed || 0;
    const dist = 8.4 + sp * 0.055;
    const tx = P.x - dx * dist, tz = P.z - dz * dist;
    const ty = Math.max(P.y + 2.7 - (P.wsFly ? P.vy * 0.16 : -2.0), terrainH(tx, tz) + 2.0);
    CAM.pos.x = damp(CAM.pos.x, tx, 5.5, dt); CAM.pos.y = damp(CAM.pos.y, ty, 5.5, dt); CAM.pos.z = damp(CAM.pos.z, tz, 5.5, dt);
    CAM.look.x = damp(CAM.look.x, P.x + dx * 10, 8, dt);
    CAM.look.y = damp(CAM.look.y, P.y + 1.0, 8, dt);
    CAM.look.z = damp(CAM.look.z, P.z + dz * 10, 8, dt);
    CAM.fov = damp(CAM.fov, 66 + sp * 0.42, 4, dt);
  }
}