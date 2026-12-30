/* =====================================================================
 * 极限运动模拟器 XTREME — 05j 高空跳伞（skydive）
 *   · 从 820 m 高空自由落体：上推 = 俯冲加速，下拉 = 展体减速，左右转向
 *   · 空中按 ⬆/空格 / F 开伞（离地 220 m 自动开伞）
 *   · 开伞后转伞降：上推加速 / 下拉减速 / 下拉+转向 = 螺旋下降
 *   · v3.7：伞降中再按 空格/F 收伞 → 高速俯冲下降 → 再按开伞；平稳落到雪地 = 直接转滑雪
 *   · v3.7：飞出边界自动切到相邻生态（草原 / 森林）继续飞；落地自动转徒步 / 游泳
 * ===================================================================== */
const SKY = { phase: 'free', t: 0, pitch: 0.88, spd: 34, roll: 0, vy: -30, x: 60, z: 700 };
const SKY_DROP = { x: 60, z: 700, alt: 820 };
const SKY_TRIM = 14.2, SKY_FAST = 20.0, SKY_SLOW = 8.5;

function skydivePlace() {
  if (typeof biomeOf === 'function' && biomeOf(G.map) !== 'snow') {
    G.map = 'skydive';
    if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { } }
  }
  const g = terrainH(SKY_DROP.x, SKY_DROP.z);
  SKY.phase = 'free'; SKY.t = 0; SKY.pitch = 0.88; SKY.spd = 34; SKY.roll = 0; SKY.vy = -30;
  P.x = SKY_DROP.x; P.z = SKY_DROP.z; P.y = g + SKY_DROP.alt; P.yaw = Math.PI * 0.86;
  P.vx = 0; P.vz = 0; P.vy = -30; P.speed = 34; P.grounded = false; P.jumpBufT = 0;
  P._skyCutT = 0; P._skyJumpPrev = false;
  P.pgCut = false; P.pgOpenT = 0;
  if (W.pg && W.pg.wing) W.pg.wing.visible = false;
  if (P.model) { P.model.root.visible = true; P.model.root.position.set(P.x, P.y, P.z); }
  CAM.lookYaw = 0; CAM.lookPitch = 0;
  const a = P.yaw + Math.PI;
  CAM.pos.set(P.x + Math.sin(a) * 9, P.y + 3.5, P.z + Math.cos(a) * 9);
  CAM.look.set(P.x, P.y, P.z);
}

function skydiveOpen() {
  SKY.phase = 'canopy';
  SKY.spd = SKY_TRIM;
  SKY.roll = 0; SKY.pitch = 0;
  P._skyCutT = 0.2;
  HUD.toast('🪂 开伞成功！滑翔找块空地降落 · 上推加速 / 下拉减速 · 再按 空格/F 收伞俯冲 · 雪地落地直接滑雪', '#9be6ff');
  if (window.sfxWhoosh) sfxWhoosh();
}

/* v3.7 手动收伞 / 开伞：伞降 → 收伞高速俯冲 → 再按开伞 */
function skyToggleCanopy() {
  if (SKY.phase === 'canopy') {
    if ((P._skyCutT || 0) > 0) return;
    SKY.phase = 'free'; SKY.pitch = 1.08; SKY.spd = Math.max(30, (SKY.spd || SKY_TRIM) + 12); SKY.roll = 0;
    SKY.vy = -SKY.spd * Math.sin(SKY.pitch);
    P._skyCutT = 0.5;
    if (W.pg && W.pg.wing) W.pg.wing.visible = false;
    if (window.HUD) HUD.toast('🪂 收伞！高速俯冲下降 · 再按 空格 / F 开伞', '#ffb35e');
    if (window.sfxWhoosh) sfxWhoosh();
  } else if (SKY.phase === 'free') {
    if ((P._skyCutT || 0) > 0) return;
    skydiveOpen();
  }
}
window.skyToggleCanopy = skyToggleCanopy;

function updateSkydive(dt) {
  const steer = clamp((KEYS.left || TOUCH.left ? 1 : 0) - (KEYS.right || TOUCH.right ? 1 : 0) - (TOUCH.steerAnalog || 0), -1, 1);
  const fwdIn = !!(KEYS.tuck || TOUCH.tuck), backIn = !!(KEYS.brake || TOUCH.brake), sprint = !!(KEYS.boost || TOUCH.boost);
  P.jumpBufT = Math.max(0, (P.jumpBufT || 0) - dt);
  const jumpIn = !!(KEYS.jump || TOUCH.jump) || P.jumpBufT > 0;
  const jumpEdge = jumpIn && !P._skyJumpPrev; P._skyJumpPrev = jumpIn;
  if ((P._skyCutT || 0) > 0) P._skyCutT = Math.max(0, P._skyCutT - dt);

  if (SKY.phase === 'free') {
    SKY.t += dt;
    const tgt = fwdIn ? 1.30 : backIn ? 0.22 : 0.88;
    SKY.pitch = damp(SKY.pitch, tgt, 2.5, dt);
    const tgtSpd = 40 + 24 * smoothstep(0.15, 1.2, SKY.pitch) + (sprint ? 6 : 0);
    SKY.spd = damp(SKY.spd, tgtSpd, 1.6, dt);
    P.yaw = wrapA(P.yaw + steer * 0.72 * dt);
    SKY.roll = damp(SKY.roll, steer * 0.55, 4, dt);
    SKY.vy = -SKY.spd * Math.sin(SKY.pitch);
    const hsp = SKY.spd * Math.cos(SKY.pitch);
    P.x += Math.sin(P.yaw) * hsp * dt;
    P.z += Math.cos(P.yaw) * hsp * dt;
    if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge) crossBiomeByEdge(); }
    P.y += SKY.vy * dt;
    P.speed = SKY.spd; P.vy = SKY.vy; P.vx = Math.sin(P.yaw) * hsp; P.vz = Math.cos(P.yaw) * hsp;
    const gy = terrainH(P.x, P.z), agl = P.y - gy;
    if (P.y > gy + 900) { P.y = gy + 900; }
    if ((jumpIn && !((P._skyCutT || 0) > 0)) || agl < 220) { skydiveOpen(); syncSkydiveModel(dt, steer); return; }
    if (agl < 5) {
      HUD.toast('💥 没来得及开伞！重新空降', '#ff8f6b'); if (window.sfxThump) sfxThump(1);
      skydivePlace(); return;
    }
    syncSkydiveModel(dt, steer);
    return;
  }

  // —— 开伞滑翔 ——
  if (jumpEdge && !((P._skyCutT || 0) > 0)) { skyToggleCanopy(); syncSkydiveModel(dt, steer); return; }
  const tgt = fwdIn ? SKY_FAST : (backIn ? SKY_SLOW : SKY_TRIM);
  SKY.spd = damp(SKY.spd, tgt, 1.15, dt);
  const sp = SKY.spd;
  const spiral = backIn && Math.abs(steer) > 0.62;
  P.yaw = wrapA(P.yaw + steer * (spiral ? 1.75 : 0.46) * dt);
  const sink = 0.48 + sp * sp * 0.0084 + Math.abs(steer) * 0.35 + (spiral ? 11.0 : 0);
  const bm = biomeOf(G.map);
  const lift = bm === 'snow' ? ((typeof pgLiftAt === 'function') ? pgLiftAt(P.x, P.z, P.y) : 0)
    : ((typeof biomeLiftAt === 'function') ? biomeLiftAt(bm, P.x, P.z, P.y) : 0);
  SKY.vy = lift - sink;
  P.x += Math.sin(P.yaw) * sp * dt;
  P.z += Math.cos(P.yaw) * sp * dt;
  if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge) crossBiomeByEdge(); }
  P.y += SKY.vy * dt;
  P.speed = sp; P.vy = SKY.vy; P.vx = Math.sin(P.yaw) * sp; P.vz = Math.cos(P.yaw) * sp;
  SKY.roll = damp(SKY.roll, steer * 0.46, 4.5, dt);
  SKY.pitch = damp(SKY.pitch, clamp(Math.atan2(-SKY.vy, Math.max(2.5, sp)), -0.42, 0.62), 4.5, dt);
  const gy = terrainH(P.x, P.z);
  if (P.y <= gy + 1.05) {
    if (-SKY.vy < 5.0 && sp < 19.5) {
      G.score = (G.score || 0) + 500;
      if (window.sfxThump) sfxThump(0.35);
      if (window.sfxDing) sfxDing(880, 0.3);
      if (window.landConvert) {
        HUD.toast('🪂 平稳着陆！+500', '#9be6ff');
        landConvert('skydive', gy);
      } else {
        P.y = gy;
        HUD.toast('🪂 平稳着陆！空降成功 +500 分 · 准备再次空降…', '#9be6ff');
        skydivePlace();
      }
    } else {
      HUD.toast('💥 落地太重了！重新空降', '#ff8f6b'); if (window.sfxThump) sfxThump(1);
      skydivePlace();
    }
    return;
  }
  syncSkydiveModel(dt, steer);
}

function syncSkydiveModel(dt, steer) {
  const m = P.model; if (!m) return;
  const r = m.rig;
  m.root.rotation.order = 'YXZ';
  m.lean.rotation.set(0, 0, 0);
  m.body.rotation.set(0, 0, 0); m.body.position.set(0, 0, 0);
  m.stance.rotation.set(0, 0, 0); m.stance.position.set(0, 0, 0);
  if (SKY.phase === 'canopy') {
    if (W.pg && W.pg.wing) {
      if (W.pg.wing.parent !== m.root) { if (W.pg.wing.parent) W.pg.wing.parent.remove(W.pg.wing); m.root.add(W.pg.wing); }
      W.pg.wing.visible = true;
    }
    P.pgPhase = 'fly'; P.pgRoll = SKY.roll; P.pgPitch = SKY.pitch; P.pgT = 1; P.pgCut = false; P.pgOpenT = 0;
    if (typeof syncParaglideModel === 'function') syncParaglideModel(dt, false);
    return;
  }
  if (W.pg && W.pg.wing) W.pg.wing.visible = false;
  if (!r) return;
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.set(-(1.55 - SKY.pitch * 0.85), P.yaw, -(SKY.roll || 0) * 1.2);
  const w = Math.sin(G.time * 3.1) * 0.045;
  r.legL.hip.rotation.set(-0.28 + w, 0, 0.24); r.legR.hip.rotation.set(-0.28 - w, 0, -0.24);
  r.legL.knee.rotation.set(0.55, 0, 0); r.legR.knee.rotation.set(0.55, 0, 0);
  r.pelvis.rotation.set(0, 0, 0);
  r.torso.rotation.set(0.24, 0, 0); r.head.rotation.set(-0.62, 0, 0);
  r.armL.sh.rotation.set(-0.35, 0, -1.05 + w); r.armR.sh.rotation.set(-0.35, 0, 1.05 - w);
  r.armL.el.rotation.set(-0.55, 0, 0); r.armR.el.rotation.set(-0.55, 0, 0);
}

function skydiveCamera(dt) {
  if (CAM.lookHold > 0) CAM.lookHold -= dt; else { CAM.lookYaw = damp(CAM.lookYaw, 0, 2.0, dt); CAM.lookPitch = damp(CAM.lookPitch, 0, 2.0, dt); }
  CAM.lookYaw = clamp(CAM.lookYaw, -3.0, 3.0); CAM.lookPitch = clamp(CAM.lookPitch, -0.38, 0.92);
  const a = P.yaw + CAM.lookYaw;
  const dx = Math.sin(a), dz = Math.cos(a);
  const sp = SKY.spd || 0, canopy = SKY.phase === 'canopy';
  const dist = canopy ? 13.0 + sp * 0.22 : 8.2 + sp * 0.05;
  const tx = P.x - dx * dist, tz = P.z - dz * dist;
  const ty = Math.max(P.y + (canopy ? 5.0 + Math.sin(CAM.lookPitch) * 9.0 : 2.8 + Math.sin(CAM.lookPitch) * 8.0), terrainH(tx, tz) + 2.0);
  CAM.pos.x = damp(CAM.pos.x, tx, 5.5, dt); CAM.pos.y = damp(CAM.pos.y, ty, 5.5, dt); CAM.pos.z = damp(CAM.pos.z, tz, 5.5, dt);
  const lx = Math.sin(P.yaw), lz = Math.cos(P.yaw);
  CAM.look.x = damp(CAM.look.x, P.x + lx * 10, 8, dt);
  CAM.look.y = damp(CAM.look.y, P.y + (canopy ? 2.4 : 0.6), 8, dt);
  CAM.look.z = damp(CAM.look.z, P.z + lz * 10, 8, dt);
  CAM.fov = damp(CAM.fov, canopy ? 62 : 68 + sp * 0.28, 4, dt);
}

window.SKY = SKY;
window.skydivePlace = skydivePlace;
window.updateSkydive = updateSkydive;
window.skydiveCamera = skydiveCamera;
