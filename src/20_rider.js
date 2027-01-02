/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 20 滑手物理 / 花式动作 / 模型 / 轨迹 / 缆车 / NPC / 音效
 * ===================================================================== */

const P = {
  x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, vy: 0, speed: 0,
  grounded: true, airTime: 0, vyGround: 0, prevGY: 0,
  steer: 0, lean: 0, charging: false, charge: 0, grab: false, grabTime: 0,
  spinAngle: 0, spinTarget: 0, flipAngle: 0, flipTarget: 0, boardFlipT: 0, boardFlipAngle: 0,
  crashT: 0, invuln: 0, lift: null, liftT: 0, boostT: 0, boostE: 1,
  dist: 0, topSpeed: 0, airMax: 0, tuckVis: 0,
  lastTrick: '', lastTrickT: 0,
  model: null, modelRide: null, modelOutfit: -1,
  climbE: 1, climbCd: 0, climbT: 0, climbPhase: 0, climbDone: false, vyJump: 0,
  wsFly: false, wsPitch: 0, wsRoll: 0, wsT: 0, wsLanded: false,
  pgPhase: 'ground', pgSpeed: 0, pgRoll: 0, pgPitch: 0, pgClimb: 0, pgT: 0, pgSeat: 0,
};

/* ---------------- 材质与基础几何缓存 ---------------- */
const _matCache = new Map();
const _TUBE_GEO = new THREE.TorusGeometry(0.50, 0.205, 16, 34);
function lam(color) {
  let m = _matCache.get(color);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.74, metalness: 0.04 }); _matCache.set(color, m); }
  return m;
}
function bx(w, h, d, color, x, y, z, rx, ry, rz) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
  m.position.set(x || 0, y || 0, z || 0);
  if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
  return m;
}
function sph(r, color, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), lam(color));
  m.position.set(x || 0, y || 0, z || 0);
  if (sx) m.scale.set(sx, sy || sx, sz || sx);
  return m;
}
function cyl(rt, rb, h, color, x, y, z, rx, ry, rz) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 6), lam(color));
  m.position.set(x || 0, y || 0, z || 0);
  if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
  return m;
}

/* ---------------- 角色模型（带关节骨架：骨盆/躯干/头/双臂肘腕/双腿膝踝；5 种雪具载具细模） ---------------- */
function buildRiderModel(ride, outfitIdx) {
  const o = OUTFITS[((outfitIdx % OUTFITS.length) + OUTFITS.length) % OUTFITS.length];
  const J = o.jacket, PA = o.pants, HE = o.helmet, BO = o.board;
  const mJacket = stdMat(J, 0.86, 0.02), mPants = stdMat(PA, 0.88, 0.02), mHelm = stdMat(HE, 0.20, 0.18);
  const mDark = stdMat(0x1b2029, 0.72, 0.10), mBlack = stdMat(0x0c0f13, 0.9, 0.05);
  const mBoot = stdMat(0x232a35, 0.55, 0.10), mGlove = stdMat(0x23262e, 0.80, 0.05);
  const mLens = stdMat(0x3a8fd0, 0.06, 0.95), mAcc = stdMat(0xf1f4f8, 0.50, 0.10);
  const mGear = stdMat(BO, 0.36, 0.22);
  const B = G_UNIT.box, SP = G_UNIT.sph, CY = G_UNIT.cyl, CO = G_UNIT.cone;

  const root = new THREE.Group();
  const lean = new THREE.Group(); root.add(lean);
  const body = new THREE.Group(); lean.add(body);
  const gear = new THREE.Group(); body.add(gear);         // 雪具/载具（不随站姿旋转）
  const stance = new THREE.Group(); body.add(stance);     // 人（单板/滑板侧身站姿）
  const add = (parent, geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) => {
    const m = mkPart(geo, mat, sx, sy, sz, x, y, z, rx, ry, rz); parent.add(m); return m;
  };

  /* ---- 人形骨架（v5：写实比例 · 分格羽绒服 · 雪镜系统 · 手套雪靴细节） ---- */
  const mSkin = stdMat(0xc99578, 0.74, 0.02), mFleece = stdMat(0xe6ecf4, 0.92, 0.0);
  const mStrap = stdMat(0x141920, 0.62, 0.12), mMetal = stdMat(0xc9d3df, 0.26, 0.92);
  const mGogF = stdMat(0x0d1117, 0.5, 0.25);

  /* 骨盆 / 腰带 */
  const pelvis = new THREE.Group(); pelvis.position.y = 0.98; stance.add(pelvis);
  add(pelvis, SP, mPants, 0.175, 0.125, 0.128, 0, 0.03, 0);
  add(pelvis, B, mPants, 0.325, 0.11, 0.23, 0, -0.03, 0);
  add(pelvis, B, mStrap, 0.345, 0.052, 0.248, 0, 0.075, 0);
  add(pelvis, B, mMetal, 0.052, 0.046, 0.016, 0, 0.075, 0.128);
  add(pelvis, B, mStrap, 0.028, 0.15, 0.065, -0.17, 0.0, 0.095);
  add(pelvis, B, mStrap, 0.028, 0.15, 0.065, 0.17, 0.0, 0.095);

  /* 躯干：分格充绒羽绒服 */
  const torso = new THREE.Group(); torso.position.y = 0.10; pelvis.add(torso);
  const PUFF = [[0.425, 0.115, 0.30, 0.145], [0.455, 0.118, 0.318, 0.258], [0.47, 0.12, 0.326, 0.375], [0.445, 0.115, 0.312, 0.492]];
  for (const q of PUFF) add(torso, B, mJacket, q[0], q[1], q[2], 0, q[3], 0);
  add(torso, SP, mJacket, 0.235, 0.112, 0.165, 0, 0.548, 0);              // 肩背圆弧
  add(torso, B, mJacket, 0.485, 0.11, 0.335, 0, 0.036, 0);               // 下摆
  add(torso, B, mStrap, 0.492, 0.062, 0.342, 0, 0.058, 0);               // 下摆防风束带
  add(torso, B, mAcc, 0.03, 0.49, 0.02, 0, 0.32, 0.171);                 // 防水拉链
  add(torso, B, mMetal, 0.05, 0.052, 0.024, 0, 0.575, 0.172);            // 拉链头
  add(torso, B, mStrap, 0.215, 0.115, 0.022, -0.095, 0.405, 0.172);      // 胸袋底
  add(torso, B, mAcc, 0.19, 0.058, 0.024, -0.095, 0.42, 0.176);          // 胸口反光标
  add(torso, B, mJacket, 0.17, 0.034, 0.026, -0.095, 0.42, 0.18);
  add(torso, B, mStrap, 0.078, 0.50, 0.032, -0.128, 0.30, 0.170, -0.06, 0, 0);   // 背包肩带
  add(torso, B, mStrap, 0.078, 0.50, 0.032, 0.128, 0.30, 0.170, -0.06, 0, 0);
  add(torso, B, mAcc, 0.048, 0.05, 0.036, -0.128, 0.405, 0.186);         // 肩带调节扣
  add(torso, B, mAcc, 0.048, 0.05, 0.036, 0.128, 0.405, 0.186);
  add(torso, B, mStrap, 0.465, 0.035, 0.02, 0, 0.22, 0.166);              // 胸扣带
  /* 背包 */
  add(torso, B, mDark, 0.295, 0.38, 0.15, 0, 0.33, -0.235);
  add(torso, SP, mDark, 0.155, 0.08, 0.09, 0, 0.505, -0.24);
  add(torso, B, mAcc, 0.302, 0.032, 0.04, 0, 0.415, -0.315);             // 反光条
  add(torso, B, mStrap, 0.205, 0.15, 0.05, 0, 0.265, -0.33);             // 前袋
  add(torso, B, mAcc, 0.032, 0.075, 0.02, -0.275, 0.36, -0.195);         // 侧挂扣件
  add(torso, CY, mAcc, 0.035, 0.20, 0.035, 0.14, 0.50, -0.16, 0, 0, 0.28); // 外挂水壶/折杖
  /* 领口 / 抓绒 / 兜帽 */
  add(torso, CY, mJacket, 0.128, 0.115, 0.128, 0, 0.585, 0);
  add(torso, CY, mFleece, 0.112, 0.05, 0.112, 0, 0.638, 0);
  add(torso, SP, mJacket, 0.198, 0.158, 0.156, 0, 0.588, -0.175);
  add(torso, SP, mFleece, 0.165, 0.116, 0.10, 0, 0.618, -0.205);
  add(torso, B, mAcc, 0.035, 0.26, 0.03, 0.155, 0.44, -0.225, 0.12, 0, 0.10); // 帽绳飘带

  /* 头部：头盔 / 雪镜 / 护脸 */
  const head = new THREE.Group(); head.position.set(0, 0.70, 0.01); torso.add(head);
  add(head, CY, mSkin, 0.078, 0.10, 0.078, 0, -0.06, -0.005);            // 脖子
  add(head, SP, mDark, 0.152, 0.102, 0.142, 0, -0.078, 0.03);            // 护脸面罩
  add(head, B, mAcc, 0.10, 0.012, 0.02, 0, -0.082, 0.152);               // 透气条
  add(head, B, mAcc, 0.10, 0.012, 0.02, 0, -0.104, 0.149);
  add(head, SP, mHelm, 0.182, 0.186, 0.196, 0, 0.06, -0.005);            // 头盔球面
  add(head, SP, mHelm, 0.165, 0.10, 0.185, 0, 0.002, 0.0);               // 头盔下沿包边
  add(head, B, mDark, 0.28, 0.03, 0.24, 0, -0.028, -0.055, 0.16, 0, 0);  // 后檐
  add(head, B, mDark, 0.105, 0.03, 0.17, 0, 0.212, -0.03);               // 顶部风道
  add(head, B, mAcc, 0.03, 0.014, 0.145, -0.045, 0.222, -0.02);
  add(head, B, mAcc, 0.03, 0.014, 0.145, 0.045, 0.222, -0.02);
  add(head, SP, mHelm, 0.05, 0.055, 0.05, 0, 0.228, -0.02);              // 帽顶扣
  add(head, B, mGogF, 0.335, 0.13, 0.055, 0, 0.048, 0.162);              // 雪镜框
  add(head, B, mLens, 0.30, 0.092, 0.046, 0, 0.048, 0.188);              // 雪镜片
  add(head, B, mAcc, 0.25, 0.016, 0.012, 0, 0.084, 0.211);               // 镜片高光
  add(head, B, mStrap, 0.036, 0.082, 0.345, -0.176, 0.048, -0.01);       // 雪镜带
  add(head, B, mStrap, 0.036, 0.082, 0.345, 0.176, 0.048, -0.01);
  add(head, B, mStrap, 0.33, 0.082, 0.03, 0, 0.048, -0.185);

  /* 手臂：肩球 + 充绒上臂 + 肘 + 前臂 + 袖口 + 手套（含拇指/腕带） */
  const mkArm = (side) => {
    const sh = new THREE.Group(); sh.position.set(side * 0.275, 0.52, 0); torso.add(sh);
    add(sh, SP, mJacket, 0.108, 0.108, 0.108, 0, 0, 0);
    add(sh, B, mAcc, 0.085, 0.022, 0.16, side * 0.058, 0.068, 0, 0, 0, side * -0.42);
    add(sh, CY, mJacket, 0.08, 0.30, 0.08, 0, -0.16, 0);
    add(sh, B, mJacket, 0.15, 0.088, 0.155, 0, -0.075, 0);
    add(sh, B, mJacket, 0.14, 0.088, 0.145, 0, -0.185, 0);
    add(sh, B, mStrap, 0.158, 0.036, 0.162, 0, -0.13, 0);
    const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
    add(el, SP, mJacket, 0.076, 0.076, 0.076, 0, 0, 0);
    add(el, CY, mJacket, 0.068, 0.27, 0.068, 0, -0.14, 0);
    add(el, B, mJacket, 0.13, 0.082, 0.132, 0, -0.115, 0);
    add(el, B, mStrap, 0.138, 0.056, 0.138, 0, -0.262, 0);
    add(el, B, mAcc, 0.052, 0.022, 0.022, side * 0.035, -0.262, 0.07);
    const hand = new THREE.Group(); hand.position.y = -0.33; el.add(hand);
    add(hand, SP, mGlove, 0.07, 0.08, 0.073, 0, -0.025, 0);
    add(hand, SP, mGlove, 0.032, 0.052, 0.042, side * -0.06, -0.012, 0.022, 0, 0, side * 0.55);
    add(hand, B, mGlove, 0.098, 0.048, 0.078, 0, -0.068, 0.014);
    add(hand, B, mStrap, 0.112, 0.032, 0.092, 0, 0.026, 0);
    return { sh, el, hand };
  };
  const armL = mkArm(-1), armR = mkArm(1);

  /* 腿：髋 + 充绒大腿 + 护膝 + 小腿 + 雪裙 + 雪靴 */
  const mkLeg = (side) => {
    const hip = new THREE.Group(); hip.position.set(side * 0.115, -0.02, 0); pelvis.add(hip);
    add(hip, SP, mPants, 0.10, 0.10, 0.10, 0, 0, 0);
    add(hip, CY, mPants, 0.098, 0.44, 0.098, 0, -0.22, 0);
    add(hip, B, mPants, 0.165, 0.14, 0.172, 0, -0.10, 0);
    add(hip, B, mPants, 0.155, 0.14, 0.16, 0, -0.255, 0);
    add(hip, B, mStrap, 0.03, 0.2, 0.08, side * 0.086, -0.17, 0);
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    add(knee, SP, mPants, 0.083, 0.083, 0.083, 0, 0, 0);
    add(knee, B, mDark, 0.135, 0.13, 0.07, 0, 0.0, 0.072);
    add(knee, CY, mPants, 0.077, 0.42, 0.077, 0, -0.21, 0);
    add(knee, B, mPants, 0.125, 0.11, 0.132, 0, -0.285, 0);
    add(knee, B, mStrap, 0.142, 0.056, 0.148, 0, -0.325, 0.018);
    add(knee, B, mBoot, 0.15, 0.19, 0.25, 0, -0.40, 0.035);
    add(knee, SP, mBoot, 0.084, 0.064, 0.098, 0, -0.452, 0.165);
    add(knee, B, mBoot, 0.155, 0.10, 0.14, 0, -0.415, 0.145);
    add(knee, B, mDark, 0.168, 0.05, 0.345, 0, -0.495, 0.055);
    add(knee, B, mBoot, 0.16, 0.04, 0.07, 0, -0.468, -0.10);
    add(knee, B, mAcc, 0.158, 0.03, 0.052, 0, -0.352, 0.065);
    add(knee, B, mAcc, 0.158, 0.03, 0.052, 0, -0.412, 0.088);
    add(knee, B, mStrap, 0.062, 0.078, 0.026, side * -0.02, -0.42, 0.138);
    return { hip, knee };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  let boardMesh = null, poles = null, baseY = 0, baseZ = 0;
  if (ride === 'ski') {
    for (const sgn of [-1, 1]) {
      const x = sgn * 0.185;
      add(gear, B, mGear, 0.095, 0.026, 1.58, x, 0.038, 0.02);
      add(gear, B, mGear, 0.095, 0.026, 0.34, x, 0.095, 0.93, -0.52, 0, 0);   // 翘头
      add(gear, B, mGear, 0.095, 0.026, 0.22, x, 0.07, -0.86, 0.22, 0, 0);    // 板尾
      add(gear, B, mAcc, 0.03, 0.012, 1.2, x + sgn * 0.02, 0.055, 0.02);
      add(gear, B, mDark, 0.11, 0.075, 0.30, x, 0.09, 0.06);                   // 固定器
      add(gear, B, mDark, 0.125, 0.11, 0.08, x, 0.12, -0.14);                  // 后跟
      add(gear, B, mAcc, 0.115, 0.035, 0.06, x, 0.10, 0.26);
    }
    const mkPole = (hand) => {
      const pg = new THREE.Group(); hand.add(pg);
      add(pg, CY, stdMat(0xd5dbe4, 0.3, 0.85), 0.014, 1.12, 0.014, 0, -0.50, 0);
      add(pg, B, mDark, 0.06, 0.06, 0.06, 0, -0.09, 0);
      add(pg, B, stdMat(0xff7a3d, 0.5, 0.1), 0.14, 0.02, 0.14, 0, -0.93, 0);
      add(pg, CY, mDark, 0.012, 0.05, 0.012, 0, -1.08, 0);
      return pg;
    };
    poles = { l: mkPole(armL.hand), r: mkPole(armR.hand) };
  } else if (ride === 'board') {
    const deck = new THREE.Group(); gear.add(deck);
    add(deck, B, mGear, 0.30, 0.022, 1.20, 0, 0.075, 0);
    add(deck, B, mGear, 0.295, 0.022, 0.36, 0, 0.135, 0.74, -0.40, 0, 0);
    add(deck, B, mGear, 0.295, 0.022, 0.32, 0, 0.125, -0.72, 0.40, 0, 0);
    add(deck, B, mAcc, 0.07, 0.012, 1.05, 0, 0.09, 0);
    add(deck, B, mDark, 0.11, 0.012, 0.88, 0, 0.089, 0);
    for (const sgn of [-1, 1]) {
      add(deck, B, mDark, 0.23, 0.055, 0.24, 0, 0.115, sgn * 0.30);
      add(deck, B, mDark, 0.22, 0.22, 0.05, 0, 0.20, sgn * 0.30 - 0.13, -0.22, 0, 0);
    }
    boardMesh = deck; stance.rotation.y = 1.02;
  } else if (ride === 'skate') {
    const deck = new THREE.Group(); gear.add(deck);
    add(deck, B, mGear, 0.215, 0.020, 0.56, 0, 0.118, 0);
    add(deck, B, mGear, 0.215, 0.020, 0.21, 0, 0.140, 0.365, -0.36, 0, 0);
    add(deck, B, mGear, 0.215, 0.020, 0.21, 0, 0.140, -0.365, 0.36, 0, 0);
    add(deck, B, mBlack, 0.195, 0.006, 0.66, 0, 0.132, 0);
    for (const sgn of [-1, 1]) {
      add(deck, B, stdMat(0xb8c0cc, 0.35, 0.85), 0.10, 0.035, 0.10, 0, 0.096, sgn * 0.215);
      add(deck, CY, stdMat(0xb8c0cc, 0.35, 0.85), 0.020, 0.23, 0.020, 0, 0.062, sgn * 0.215, 0, 0, Math.PI / 2);
      for (const w of [-1, 1]) add(deck, CY, stdMat(0xfff1d6, 0.6, 0.0), 0.042, 0.048, 0.042, w * 0.115, 0.045, sgn * 0.215, 0, 0, Math.PI / 2);
    }
    boardMesh = deck; stance.rotation.y = 0.78;
  } else if (ride === 'sled') {
    const wood1 = stdMat(0xb27c4b, 0.8, 0.02), wood2 = stdMat(0x9c683c, 0.82, 0.02), mMet = stdMat(0x2a303a, 0.4, 0.8);
    for (let i = -2; i <= 2; i++) add(gear, B, (i & 1) ? wood1 : wood2, 0.115, 0.038, 1.28, i * 0.165, 0.415, 0.08);
    for (const z of [-0.42, 0.08, 0.56]) add(gear, B, stdMat(0x3b2a1d, 0.85, 0), 0.84, 0.05, 0.085, 0, 0.452, z);
    add(gear, B, stdMat(0x9c2f28, 0.85, 0), 0.60, 0.075, 0.46, 0, 0.485, -0.14);   // 坐垫
    for (const sgn of [-1, 1]) {
      const x = sgn * 0.36;
      add(gear, B, mMet, 0.055, 0.06, 1.5, x, 0.085, 0.12);
      add(gear, B, mMet, 0.055, 0.06, 0.34, x, 0.17, 0.95, -0.85, 0, 0);
      add(gear, B, mMet, 0.055, 0.06, 0.28, x, 0.345, 1.10, -1.45, 0, 0);
      add(gear, B, mMet, 0.055, 0.30, 0.055, x, 0.26, 0.55);
      add(gear, B, mMet, 0.055, 0.30, 0.055, x, 0.26, -0.35);
    }
    baseY = -0.44; baseZ = -0.16;
  } else if (ride === 'tube') {
    const tc = stdMat(BO, 0.42, 0.06), tc2 = stdMat(J, 0.46, 0.06), tcW = stdMat(0xf3f6fa, 0.55, 0.02);
    add(gear, _TUBE_GEO, tc, 1, 1, 1, 0, 0.36, 0, Math.PI / 2, 0, 0);           // 外圈充气环
    add(gear, _TUBE_GEO, tc2, 0.87, 0.87, 0.87, 0, 0.39, 0, Math.PI / 2, 0, 0); // 彩色滚边环
    add(gear, CY, tcW, 0.50, 0.10, 0.50, 0, 0.205, 0);                          // 底垫
    add(gear, CY, mDark, 0.53, 0.05, 0.53, 0, 0.155, 0);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      add(gear, B, mStrap, 0.07, 0.055, 0.17, Math.sin(a) * 0.58, 0.565, Math.cos(a) * 0.58, 0, a, 0); // 把手
      add(gear, B, mAcc, 0.085, 0.025, 0.05, Math.sin(a) * 0.66, 0.565, Math.cos(a) * 0.66, 0, a, 0);
    }
    add(gear, B, mStrap, 0.10, 0.04, 0.36, 0, 0.24, 0.55, 0.6, 0, 0);           // 牵引绳
    baseY = -0.76; baseZ = 0.02;
  } else if (ride === 'moto') {
    gear.add(buildSnowmobileModel(0xd8362a));
    baseY = -0.02; baseZ = -0.30;
  }
  stance.position.y = baseY; stance.position.z = baseZ;
  if (boardMesh) root.userData.boardMesh = boardMesh;
  return { root, lean, body, gear, stance, rig: { pelvis, torso, head, armL, armR, legL, legR, poles } };
}

/* ---------------- 姿态驱动：按载具与状态平滑摆姿势（蹲/抓板/压刃/腾空/刹车/坐姿） ---------------- */
const _poseCur = new WeakMap();
function poseRider(m, dt, st) {
  if (!m || !m.rig) return;
  const r = m.rig;
  let cur = _poseCur.get(m);
  if (!cur) { cur = { crouch: 0, grab: 0, air: 0, brake: 0 }; _poseCur.set(m, cur); }
  const tuck = st.tuckVis || 0;
  cur.crouch = damp(cur.crouch, clamp(tuck + (st.charging ? 0.45 : 0) + (st.grab ? 0.35 : 0), 0, 1.15), 10, dt);
  cur.grab = damp(cur.grab, st.grab ? 1 : 0, 12, dt);
  cur.air = damp(cur.air, st.air ? 1 : 0, 8, dt);
  cur.brake = damp(cur.brake, st.braking && st.grounded ? 1 : 0, 9, dt);
  const c = cur.crouch, g = cur.grab, a = cur.air, b = cur.brake;
  const steer = st.steer || 0;
  if (st.ride === 'ski') {
    const hipX = -0.52 * c - 0.35 * b - 0.25 * g;
    const kneeX = 1.02 * c + 0.55 * b + 0.45 * g;
    r.legL.hip.rotation.set(hipX, 0, 0.06 + 0.10 * b);
    r.legR.hip.rotation.set(hipX - 0.12 * b, 0, -0.06 - 0.10 * b);
    r.legL.knee.rotation.x = kneeX + 0.25 * b; r.legR.knee.rotation.x = kneeX;
    r.torso.rotation.set(0.30 * c + 0.18 * g + 0.10 * b, -steer * 0.16, 0);
    r.head.rotation.set(-0.22 * c - 0.10 * g, steer * 0.25, 0);
    const shX = -0.22 - 0.85 * c - 0.35 * g + 0.55 * a;
    const elX = -0.95 + 0.55 * c;
    const shZ = 0.28 + 0.10 * c + 0.25 * a;
    r.armL.sh.rotation.set(shX, 0, -shZ); r.armR.sh.rotation.set(shX, 0, shZ);
    r.armL.el.rotation.set(elX, 0, 0); r.armR.el.rotation.set(elX, 0, 0);
    if (r.poles) {
      r.poles.l.rotation.set(0.62 - 0.35 * c, 0, -0.18);
      r.poles.r.rotation.set(0.62 - 0.35 * c, 0, 0.18);
    }
  } else if (st.ride === 'board' || st.ride === 'skate') {
    const hipX = -0.40 * c - 0.45 * g;
    const kneeX = 0.80 * c + 0.85 * g;
    r.legL.hip.rotation.set(hipX, 0, 0.05); r.legR.hip.rotation.set(hipX, 0, -0.05);
    r.legL.knee.rotation.x = kneeX; r.legR.knee.rotation.x = kneeX;
    r.torso.rotation.set(0.22 * c + 0.42 * g, -steer * 0.22, 0.10 * g);
    r.head.rotation.set(-0.18 * c - 0.25 * g, steer * 0.30, 0);
    const shX = -0.10 + 0.55 * c + 0.70 * a - 0.85 * g;
    const shZ = 0.62 + 0.30 * a + 0.15 * c - 0.85 * g;
    const elZ = -0.35 - 0.25 * a;
    r.armL.sh.rotation.set(shX, 0, -shZ); r.armR.sh.rotation.set(shX + 0.15, 0, shZ + 0.15 * c);
    r.armL.el.rotation.set(-0.25, 0, elZ); r.armR.el.rotation.set(-0.25, 0, -elZ);
  } else if (st.ride === 'sled') {
    r.legL.hip.rotation.set(-1.50, 0, 0.04); r.legR.hip.rotation.set(-1.50, 0, -0.04);
    r.legL.knee.rotation.set(0.35, 0, 0); r.legR.knee.rotation.set(0.35, 0, 0);
    r.torso.rotation.set(0.12 + 0.15 * b - 0.10 * c, -steer * 0.28, steer * 0.25);
    r.head.rotation.set(-0.08, steer * 0.35, 0);
    r.armL.sh.rotation.set(-0.98, 0, -0.16); r.armR.sh.rotation.set(-0.98, 0, 0.16);
    r.armL.el.rotation.set(0.25, 0, 0); r.armR.el.rotation.set(0.25, 0, 0);
  } else if (st.ride === 'tube') {
    const wob = Math.sin((st.t || 0) * 5.2) * 0.07 * clamp((st.speed || 0) / 12, 0, 1);
    r.legL.hip.rotation.set(-1.40, 0, 0.22); r.legR.hip.rotation.set(-1.40, 0, -0.22);
    r.legL.knee.rotation.set(0.58, 0, 0); r.legR.knee.rotation.set(0.58, 0, 0);
    r.torso.rotation.set(0.14 + 0.14 * b - 0.08 * c, -steer * 0.30, steer * 0.40 + wob);
    r.head.rotation.set(-0.08, steer * 0.35, -steer * 0.16);
    r.armL.sh.rotation.set(-0.72, 0, -0.64); r.armR.sh.rotation.set(-0.72, 0, 0.64);
    r.armL.el.rotation.set(0.44, 0, 0); r.armR.el.rotation.set(0.44, 0, 0);
  } else if (st.ride === 'moto') {
    r.legL.hip.rotation.set(-0.95, 0, 0.12); r.legR.hip.rotation.set(-0.95, 0, -0.12);
    r.legL.knee.rotation.set(1.05, 0, 0); r.legR.knee.rotation.set(1.05, 0, 0);
    r.torso.rotation.set(0.28 + 0.30 * c + 0.08 * a, -steer * 0.15, steer * 0.30);
    r.head.rotation.set(-0.20 - 0.15 * c, steer * 0.20, 0);
    r.armL.sh.rotation.set(-1.02 + 0.10 * c, 0, -0.18); r.armR.sh.rotation.set(-1.02 + 0.10 * c, 0, 0.18);
    r.armL.el.rotation.set(0.24, 0, 0); r.armR.el.rotation.set(0.24, 0, 0);
  }
}

/* v3.9 动漫渲染：给主角模型套一层“反壳描边”（BackSide + 沿法线外扩，屏幕空间等宽墨线） */
let _outlineMat = null;
function addHullOutline(root, thick) {
  if (!_outlineMat) {
    _outlineMat = new THREE.ShaderMaterial({
      uniforms: { uThick: { value: 0.0022 }, uColor: { value: new THREE.Color(0x15101e) } },
      vertexShader: `uniform float uThick; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); mv.xyz += n * uThick * max(-mv.z, 0.5); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
      side: THREE.BackSide, depthWrite: true, fog: false,
    });
  }
  const list = [];
  root.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.normal) list.push(o); });
  for (const m of list) {
    const sm = new THREE.Mesh(m.geometry, _outlineMat);
    sm.frustumCulled = false; sm.castShadow = false; sm.receiveShadow = false; sm.userData.isOutline = true;
    if (thick) { /* 按部件尺寸略调：太大件的墨线略细一点 */ }
    m.add(sm);
  }
}
function rebuildRiderModel(force) {
  if (!W.scene) return;
  if (!force && P.model && P.modelRide === G.ride && P.modelOutfit === G.outfit) return;
  if (P.model) W.scene.remove(P.model.root);
  const m = buildRiderModel(G.ride, G.outfit);
  if (window.G && G.anime !== false && G.quality !== 'lite' && G.quality !== 'ink') { try { addHullOutline(m.root); } catch (e) { } }   // 低配/墨水屏不加壳，省绘制调用
  m.root.position.set(P.x, P.y, P.z);
  m.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  W.scene.add(m.root);
  P.model = m; P.modelRide = G.ride; P.modelOutfit = G.outfit;
  if (W.shadow) W.shadow.scale.setScalar(RIDES[G.ride].radius * 1.5);
}

/* ---------------- 雪痕丝带 ---------------- */
const TRACK = { max: 900, n: 0, pos: null, mesh: null, lastX: 0, lastZ: 0, geo: null, idx: null };
function initTrack(scene) {
  const max = TRACK.max;
  const pos = new Float32Array(max * 2 * 3);
  const idx = new Uint16Array((max - 1) * 6);
  for (let i = 0; i < max - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx[i * 6] = a; idx[i * 6 + 1] = c; idx[i * 6 + 2] = b;
    idx[i * 6 + 3] = b; idx[i * 6 + 4] = c; idx[i * 6 + 5] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0x9db4d6, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  TRACK.pos = pos; TRACK.idx = idx; TRACK.geo = geo; TRACK.mesh = mesh; TRACK.n = 0;
}
function resetTrack() { TRACK.n = 0; TRACK.geo.setDrawRange(0, 0); TRACK.lastX = 1e9; TRACK.lastZ = 1e9; }
function pushTrack() {
  if (P.crashT > 0 || P.lift) return;
  const dxl = P.x - TRACK.lastX, dzl = P.z - TRACK.lastZ;
  if (dxl * dxl + dzl * dzl < 0.36) return;
  if (TRACK.n >= TRACK.max) { resetTrack(); }
  const i = TRACK.n;
  const w = G.ride === 'moto' ? 0.55 : G.ride === 'sled' ? 0.5 : 0.34;
  const dirx = Math.sin(P.yaw), dirz = Math.cos(P.yaw);
  const nx = -dirz * w, nz = dirx * w;
  const gy = terrainH(P.x, P.z) + 0.07 + (P.grounded ? 0 : 0);
  const o = i * 6;
  TRACK.pos[o] = P.x + nx; TRACK.pos[o + 1] = gy; TRACK.pos[o + 2] = P.z + nz;
  TRACK.pos[o + 3] = P.x - nx; TRACK.pos[o + 4] = gy; TRACK.pos[o + 5] = P.z - nz;
  TRACK.n++;
  TRACK.geo.setDrawRange(0, Math.max(0, (TRACK.n - 1) * 6));
  TRACK.geo.attributes.position.needsUpdate = true;
  TRACK.lastX = P.x; TRACK.lastZ = P.z;
}

/* ---------------- 音效（WebAudio 程序合成） ---------------- */
const AUD = { ctx: null, master: null, wind: null, windF: null, carve: null, carveF: null, ready: false };
function initAudio() {
  if (AUD.ready) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const mkNoise = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.8;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start();
      return { g, f };
    };
    const wind = mkNoise('lowpass', 420, 0.6);
    const carve = mkNoise('bandpass', 2300, 1.1);
    AUD.ctx = ctx; AUD.master = master; AUD.wind = wind.g; AUD.windF = wind.f; AUD.carve = carve.g; AUD.carveF = carve.f; AUD.ready = true;
  } catch (e) { /* ignore */ }
}
function audioResume() { if (AUD.ctx && AUD.ctx.state === 'suspended') AUD.ctx.resume(); }
function audioUpdate(dt) {
  if (!AUD.ready) return;
  const on = G.soundOn && G.started && !G.paused;
  const sp = P.speed / 50;
  const t = AUD.ctx.currentTime;
  AUD.wind.gain.setTargetAtTime(on ? clamp(sp * 0.32, 0, 0.3) : 0, t, 0.12);
  AUD.windF.frequency.setTargetAtTime(300 + P.speed * 22, t, 0.15);
  const carving = on && P.grounded && (Math.abs(P.steer) > 0.35 || KEYS.brake) && P.speed > 5 ? clamp(P.speed / 30, 0, 1) * 0.26 : 0;
  AUD.carve.gain.setTargetAtTime(carving, t, 0.06);
  AUD.carveF.frequency.setTargetAtTime(1600 + P.speed * 34, t, 0.1);
}
function sfxThump(v) {
  if (!AUD.ready || !G.soundOn) return;
  const c = AUD.ctx, t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  g.gain.setValueAtTime(clamp(v || 0.5, 0, 1) * 0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  o.connect(g); g.connect(AUD.master); o.start(t); o.stop(t + 0.28);
}
function sfxDing(freq, vol) {
  if (!AUD.ready || !G.soundOn) return;
  const c = AUD.ctx, t = c.currentTime;
  for (let k = 0; k < 2; k++) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime((freq || 880) * (k ? 1.5 : 1), t + k * 0.07);
    g.gain.setValueAtTime(0.0001, t + k * 0.07); g.gain.exponentialRampToValueAtTime((vol || 0.3) * 0.6, t + k * 0.07 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + k * 0.07 + 0.35);
    o.connect(g); g.connect(AUD.master); o.start(t + k * 0.07); o.stop(t + k * 0.07 + 0.36);
  }
}
function sfxWhoosh() {
  if (!AUD.ready || !G.soundOn) return;
  const c = AUD.ctx, t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.18);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  o.connect(g); g.connect(AUD.master); o.start(t); o.stop(t + 0.26);
}

/* ---------------- 放置玩家 ---------------- */
function placePlayer(where) {
  let x = -30, z = -600, yaw = 0;
  if (where === 1) { x = 237; z = 112; yaw = 0.04; }
  else if (where === 2) { x = 120; z = 900; yaw = Math.PI; }
  else if (where === 3) { x = VILLAGE.x - 60; z = VILLAGE.z - 40; yaw = Math.PI * 0.85; }
  else if (where === 4) { x = LAKE.x; z = LAKE.z - LAKE.r - 16; yaw = 0; }
  else if (where >= 5 && where <= 7 && typeof SNOW_PEAKS !== 'undefined') {   // v3.10：三座新雪峰峰顶出生，正对下坡
    const pk = SNOW_PEAKS[where - 5]; x = pk.x; z = pk.z; yaw = pk.yaw;
  }
  P.x = x; P.z = z; P.y = terrainH(x, z) + rampExtra(x, z);
  P.yaw = yaw; P.vx = P.vz = P.vy = 0; P.speed = 0; P.grounded = true;
  if (where === 4) { P.vz = 11; P.speed = 11; }   // 冰湖出生：给一点初速度滑上冰面
  P.airTime = 0; P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
  P.crashT = 0; P.invuln = 0; P.lift = null; P.charging = false; P.charge = 0; P.grab = false; P.grabTime = 0;
  P.prevGY = P.y; P.vyGround = 0; P.boostT = 0; P.boostE = 1;
  G.combo = 0; G.comboTimer = 0;
  resetTrack();
  if (W.snowmobile) { W.snowmobile.g.visible = true; }
  if (P.model) { P.model.root.position.set(P.x, P.y, P.z); P.model.root.rotation.set(0, P.yaw, 0); P.model.body.rotation.set(0, 0, 0); P.model.body.position.set(0, 0, 0); }
}

/* ---------------- 动作输入 ---------------- */
function doSpin(dir) {
  if (P.crashT > 0 || P.lift || P.grounded) return;
  if (G.ride === 'moto') return; // 摩托不能转体
  if (Math.abs(P.spinTarget - P.spinAngle) > TAU * 2.1) return;
  P.spinTarget += dir * TAU;
  sfxWhoosh();
}
function doFlip(dir) {
  if (P.crashT > 0 || P.lift || P.grounded) return;
  if (G.ride === 'moto' || G.ride === 'sled') return; // 雪橇/摩托不做空翻
  if (Math.abs(P.flipTarget - P.flipAngle) > TAU * 1.1) return;
  P.flipTarget += dir * TAU;
  sfxWhoosh();
}
function doBoardFlip() {
  if (P.crashT > 0 || P.lift || P.grounded) return;
  if (G.ride !== 'skate') return;
  if (P.boardFlipT > 0) return;
  P.boardFlipT = 0.42;
  sfxWhoosh();
}
function tryJumpRelease() {
  if (P.crashT > 0) return;
  if (P.lift) { // 从缆车上跳下
    const l = P.lift; const dirx = Math.sin(P.yaw), dirz = Math.cos(P.yaw);
    P.lift = null; P.grounded = false; P.vy = 2.0; P.vx = dirx * 6; P.vz = dirz * 6; P.airTime = 0; P.spinTarget = P.spinAngle = P.flipTarget = P.flipAngle = 0;
    return;
  }
  if (P.charging && P.grounded) {
    const R = RIDES[G.ride];
    P.vy = (R.jumpV + P.charge * R.chargeV) * (G.ride === 'moto' ? 0.8 : 1);
    P.grounded = false; P.airTime = 0.0001; P.y += 0.08;
    P.vyGround = P.vy;
    P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
    P.charging = false; P.charge = 0; P.grabTime = 0;
    sfxWhoosh();
    spawnSpray(P.x, P.y + 0.1, P.z, -Math.sin(P.yaw) * 2, 1.5, -Math.cos(P.yaw) * 2, 10);
  }
  P.charging = false; P.charge = 0;
}

/* ---------------- 摔倒 ---------------- */
function crashPlayer(reason) {
  if (P.invuln > 0 || P.crashT > 0) return;
  P.crashT = 1.55; P.invuln = 2.2;
  P.charging = false; P.charge = 0; P.grab = false; P.grabTime = 0;
  P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0; P.boardFlipAngle = 0; P.boardFlipDone = false;
  G.combo = 0; G.comboTimer = 0;
  sfxThump(0.8);
  spawnSpray(P.x, P.y + 0.3, P.z, P.vx * 0.3, 3.2, P.vz * 0.3, 26);
  if (window.HUD) HUD.toast(reason || '摔倒！', '#ff6b5e');
}

/* ---------------- 落地结算 ---------------- */
function landing(groundY, gx, gz) {
  const R = RIDES[G.ride];
  P.y = groundY; P.grounded = true;
  // 落地后贴地速度直接取当前坡度 × 水平速度（以前留着落地冲击速度做初值，要过一会儿才收敛，期间会误判腾空）
  P.vyGround = (gx || 0) * (P.vx || 0) + (gz || 0) * (P.vz || 0);
  const gs = Math.hypot(gx, gz);
  const nY = 1 / Math.sqrt(1 + gs * gs);
  const pendSpin = Math.abs(P.spinTarget - P.spinAngle);
  const pendFlip = Math.abs(P.flipTarget - P.flipAngle);
  const air = P.airTime;
  const gTime = P.grabTime;
  // 判定
  let ok = pendSpin < 0.42 && pendFlip < 0.5 && nY > 0.60;
  if (ok && P.boardFlipT > 0.12) ok = false; // 翻板没做完摔
  if (!ok) {
    const why = nY <= 0.60 ? '坡太陡，落地摔了！' : '动作没做完，摔了！';
    P.boardFlipDone = false;
    crashPlayer(why);
    return;
  }
  // 计分
  const nSpin = Math.round(Math.abs(P.spinTarget) / TAU);
  const nFlip = Math.round(Math.abs(P.flipTarget) / TAU);
  let pts = 0; const names = [];
  if (nSpin > 0) {
    const p = nSpin === 1 ? 150 : nSpin === 2 ? 420 : nSpin === 3 ? 900 : 1500 + (nSpin - 4) * 500;
    pts += p; names.push(`${nSpin > 1 ? nSpin * 360 + '° ' : ''}转体${nSpin >= 2 ? '连击' : ''}`);
  }
  if (nFlip > 0) {
    const p = nFlip === 1 ? 420 : nFlip === 2 ? 1100 : 2200;
    pts += p; names.push(nFlip === 1 ? '空翻' : nFlip === 2 ? '双空翻' : nFlip + ' 连空翻');
  }
  if (gTime > 0.22) { pts += Math.round(gTime * 260); names.push('抓板'); }
  if (P.boardFlipDone) { pts += 180; names.push('翻板'); }
  P.boardFlipDone = false;
  if (air > 0.55) { pts += Math.round(Math.min(air - 0.45, 2.5) * 150); if (!names.length) names.push('腾空'); }
  if (pts > 0) {
    G.combo++; G.comboTimer = 4.0;
    const mult = 1 + 0.5 * Math.min(G.combo - 1, 12);
    const total = Math.round(pts * mult);
    G.score += total;
    P.lastTrick = `${names.join(' + ')}  +${total}`; P.lastTrickT = 2.4;
    if (window.HUD) HUD.trickPop(names.join(' + '), total, mult, air);
    sfxDing(660 + Math.min(G.combo, 8) * 90, 0.3);
  }
  // 落地反馈
  P.vx *= 0.955; P.vz *= 0.955;
  spawnSpray(P.x, P.y + 0.1, P.z, P.vx * 0.35, 2.0, P.vz * 0.35, 14 + Math.min(20, Math.floor(air * 14)));
  sfxThump(clamp(0.25 + air * 0.3, 0, 0.9));
  if (window.HUD) HUD.shake(clamp(0.12 + air * 0.12, 0, 0.5));
  P.airTime = 0; P.grabTime = 0;
  P.spinAngle = P.spinTarget = 0; P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
}

/* ---------------- 主物理更新 ---------------- */
function updatePlayer(dt) {
  const R = RIDES[G.ride];
  if (P.invuln > 0) P.invuln -= dt;
  if (G.comboTimer > 0) { G.comboTimer -= dt; if (G.comboTimer <= 0) G.combo = 0; }
  // 氮气加速：按住 Shift / 右侧⚡加速键，消耗能量条，松开自动回充
  const wantBoost = !!(KEYS.boost || TOUCH.boost);
  if (wantBoost && P.boostE > 0.03 && P.crashT <= 0 && !P.lift) {
    P.boostT = 0.12; P.boostE = Math.max(0, P.boostE - dt * 0.40);
    if (P.grounded) { const bx = Math.sin(P.yaw), bz = Math.cos(P.yaw); P.vx += bx * 11.5 * dt; P.vz += bz * 11.5 * dt; }
  } else {
    if (P.boostT > 0) P.boostT -= dt;
    if (!wantBoost) P.boostE = Math.min(1, P.boostE + dt * 0.17);
  }

  /* --- 摔倒状态 --- */
  if (P.crashT > 0) {
    P.crashT -= dt;
    P.vx *= Math.exp(-3.4 * dt); P.vz *= Math.exp(-3.4 * dt);
    P.x += P.vx * dt; P.z += P.vz * dt;
    const gy = terrainH(P.x, P.z) + rampExtra(P.x, P.z);
    P.y = damp(P.y, gy, 10, dt);
    if (P.model) {
      P.model.root.position.set(P.x, P.y, P.z);
      P.model.body.rotation.z += dt * 8.5; P.model.body.rotation.x += dt * 5.2; P.model.body.position.y = Math.abs(Math.sin(P.time * 6)) * 0.2;
      P.model.lean.rotation.z = 0;
    }
    if (P.crashT <= 0) {
      P.grounded = true; P.crashT = 0; P.vx = P.vz = 0; P.speed = 0; P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0;
      if (P.model) { P.model.body.rotation.set(0, 0, 0); P.model.body.position.set(0, 0, 0); }
    }
    return;
  }

  /* --- 缆车状态 --- */
  if (P.lift) {
    const l = P.lift;
    P.liftT += dt * 17 / Math.max(120, l.len);
    const t = clamp(P.liftT, 0, 1);
    const pt = cablePoint(l, t);
    P.x = pt.x; P.z = pt.z; P.y = pt.y - 2.9;
    P.yaw = Math.atan2(l.b3.x - l.a3.x, l.b3.z - l.a3.z);
    P.vx = P.vz = 0; P.speed = 0; P.vy = 0;
    if (P.model) {
      P.model.root.position.set(P.x, P.y, P.z);
      P.model.root.rotation.y = P.yaw;
      P.model.lean.rotation.z = Math.sin(G.time * 1.7) * 0.06;
    }
    if (P.liftT >= 1) {
      // 到站下车
      const dirx = Math.sin(P.yaw), dirz = Math.cos(P.yaw);
      P.x = l.b.x + dirx * 6; P.z = l.b.z + dirz * 6;
      P.y = terrainH(P.x, P.z) + rampExtra(P.x, P.z);
      P.vx = dirx * 3; P.vz = dirz * 3; P.grounded = true; P.lift = null;
      resetTrack();
      if (window.HUD) HUD.toast('到站！', '#7dffb0');
    }
    return;
  }

  /* --- 输入 --- */
  let steer = 0;
  // 注意：本作 yaw 增大在屏幕上表现为向左转，因此左推 = steer +1，右推 = steer -1
  if (KEYS.left || TOUCH.left) steer += 1;
  if (KEYS.right || TOUCH.right) steer -= 1;
  if (TOUCH.steerAnalog) steer -= TOUCH.steerAnalog;
  steer = clamp(steer, -1, 1);
  const tuck = !!(KEYS.tuck || TOUCH.tuck);
  const braking = !!(KEYS.brake || TOUCH.brake);
  const grabHeld = !!(KEYS.grab || TOUCH.grab);
  P.steer = steer;

  /* --- 跳跃蓄力 --- */
  const jumpHeld = !!(KEYS.jump || TOUCH.jump);
  if (jumpHeld && P.grounded) { P.charging = true; P.charge = Math.min(1, P.charge + dt / 0.7); }
  if (!jumpHeld && P.charging) tryJumpRelease();
  if (P.charging && !P.grounded) { P.charging = false; P.charge = 0; }

  /* --- 地面 / 空中 --- */
  const groundY = terrainH(P.x, P.z) + rampExtra(P.x, P.z);
  const lkF = lakeF(P.x, P.z);
  const [gx, gz] = terrainGrad(P.x, P.z);

  if (P.grounded) {
    // 速度
    let vx = P.vx, vz = P.vz;
    let speed = Math.hypot(vx, vz);
    // 转向
    const tf = clamp(speed / 7, 0.32, 1) * (1 / (1 + speed * 0.021));
    const turnRate = R.turnRate * tf * (braking ? 1.35 : 1) * (tuck ? 0.82 : 1);
    P.yaw += steer * turnRate * dt;
    if (braking && speed > 4) P.yaw += steer * 0.9 * dt;
    P.yaw = wrapA(P.yaw);
    const dirx = Math.sin(P.yaw), dirz = Math.cos(P.yaw);
    // 重力沿坡
    const gs = R.gravityScale;
    vx -= gx * GRAV * gs * dt;
    vz -= gz * GRAV * gs * dt;
    // 抓地与漂移
    speed = Math.hypot(vx, vz);
    if (speed > 0.01) {
      const ux = vx / speed, uz = vz / speed;
      const fwd = ux * dirx + uz * dirz;
      const latx = vx - dirx * fwd * speed, latz = vz - dirz * fwd * speed;
      const grip = R.grip * (braking ? 0.45 : 1) * (P.grounded ? 1 : 0) * (1 - 0.80 * lkF);
      const decay = Math.exp(-grip * dt);
      vx = dirx * fwd * speed + latx * decay;
      vz = dirz * fwd * speed + latz * decay;
    }
    // 动力（摩托油门 / 滑板蹬雪 / 双板撑杖）
    if (R.engine) {
      if (tuck) { vx += dirx * R.accel * dt; vz += dirz * R.accel * dt; }
      else { vx += dirx * R.accel * 0.25 * dt; vz += dirz * R.accel * 0.25 * dt; }
    } else if (tuck && speed < 20) {
      vx += dirx * R.accel * dt; vz += dirz * R.accel * dt;
    } else if (speed < 4) {
      vx += dirx * R.accel * 0.5 * dt; vz += dirz * R.accel * 0.5 * dt;
    }
    // 阻力
    speed = Math.hypot(vx, vz);
    let drag = (R.drag0 * 3 + R.drag1 * speed * speed) * (tuck ? 0.66 : 1);
    if (P.boostT > 0) drag *= 0.5;
    if (lkF > 0.4) drag *= 0.55;   // 冰面低阻力，滑得更远
    if (speed > 0.01) {
      const ns = Math.max(0, speed - drag * dt);
      vx *= ns / speed; vz *= ns / speed;
    }
    // 转弯减速
    if (Math.abs(steer) > 0.25 && speed > 8) {
      const k = 1 - R.carveSlow * Math.abs(steer) * dt * 9;
      vx *= k; vz *= k;
    }
    // 刹车
    if (braking && speed > 0.2) {
      const ns = Math.max(0, speed - R.brake * dt);
      vx *= ns / speed; vz *= ns / speed;
    }
    // 限速（v3.7：雪地摩托硬顶 250 km/h = 69.5 m/s，氮气 / 俯身也不突破）
    speed = Math.hypot(vx, vz);
    const vmax = G.ride === 'moto' ? R.maxSpeed : R.maxSpeed * (tuck ? 1.06 : 1) * (P.boostT > 0 ? 1.24 : 1);
    if (speed > vmax) { vx *= vmax / speed; vz *= vmax / speed; speed = vmax; }
    P.vx = vx; P.vz = vz;

    // 位移
    P.x += vx * dt; P.z += vz * dt;
    // v3.7：骑雪地摩托冲过地图边界 → 直接跨进相邻生态（草原 / 森林），换越野摩托继续骑，速度保留
    if (G.ride === 'moto' && (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) && window.crossToFootMoto) {
      if (crossToFootMoto()) return;
    }
    // 边界
    const wLim = G.ride === 'moto' ? CROSS_LIM : WORLD - 30;   // v3.7：雪地摩托一直开到衔接带边沿（-2 m）再跨进草原/森林
    if (Math.abs(P.x) > wLim || Math.abs(P.z) > wLim) {
      P.x = clamp(P.x, -wLim, wLim); P.z = clamp(P.z, -wLim, wLim);
      P.vx *= -0.3; P.vz *= -0.3;
      if (window.HUD) HUD.toast('已到雪场边界', '#ffd23f');
    }
    // 新地面
    const ny = terrainH(P.x, P.z) + rampExtra(P.x, P.z);
    // v3.6.0 build24：沿坡垂直速度改用「(地形坡度 + 跳台坡度) × 水平速度」解析求解，不再用 (ny - P.y)/dt 硬除——
    // 跳台边沿高度是断崖式截断的，硬除会得到 -150 m/s 的假速度，把车弹起来一路“连跳”飘在空中
    const [ngx, ngz] = terrainGrad(P.x, P.z);
    const [rgx, rgz] = W.ramps && W.ramps.length ? rampGrad(P.x, P.z) : [0, 0];
    const climbVy = (ngx + rgx) * P.vx + (ngz + rgz) * P.vz;
    P.vyGround = damp(P.vyGround, climbVy, 22, dt);
    const speedNow = Math.hypot(P.vx, P.vz);
    /* ---- 腾空判定：用弹道和地面比，而不是拍一个固定阈值 ----
       贴地时垂直速度 = 沿坡速度 vyGround；把下一帧的“自由落体位置”和地面比：
       地面掉得比弹道还快 → 脚下空了 → 起跳腾空（凸坡口 / 断崖 / 跳台口都会触发）。
       反过来地面在弹道之上 → 被压回地面（凹坑 / 落地坡）。
       v3.6.0 build24 物理修复（雪地摩托“一路连跳、飘在空中不落地”）：
         · 删掉了「大落差就把垂直速度硬抬到 -3.5」的假腾空——以前下坡过个坎就被托起来飘 1~3 秒，
           连着好几个坡就是“连跳”；现在起跳初速老老实实取当前坡面垂直速度（下坡 = 继续往下坠，落地就贴住）；
         · 陡下坡（垂直速度已经明显向下）直接贴地走，不判腾空；
         · RIDES 里新增 stick（贴地系数，雪地摩托 1.75 / 雪橇 1.45，其它 1.0）：重型载具要更大的坡度断口才离地。 */
    const stick = R.stick || 1;
    const vyBall = clamp(P.vyGround, -34, 18);
    const ballY = P.y + vyBall * dt - 0.5 * GRAV * dt * dt;
    const gap = ballY - ny;                       // >0 地面低于弹道
    const cliff = ny < P.y - (0.30 + speedNow * dt * 0.55 + 0.12) * stick;
    const downHill = vyBall < -(speedNow * 0.42 + 2.5) * stick;   // 陡下坡：贴地，不腾空
    if ((gap > (0.055 + speedNow * dt * 0.06) * stick && speedNow > 5.5 && !downHill) || (cliff && speedNow > 3.0)) {
      P.grounded = false; P.airTime = 0.0001;
      // 起跳初速 = 当前坡面垂直速度（上坡口 = 被抛起，下坡口 = 顺着下坠），保持真实抛物线
      P.vy = clamp(vyBall, -34, 15);
      P.y = Math.max(ballY, ny + 0.02);
      P.vyGround = 0;
      P.spinAngle = P.spinTarget = 0; P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
      P.grabTime = 0;
      if (gap > 1.6 && speedNow > 9 && window.HUD) HUD.toast('🪂 冲出落差！', '#9be6ff');
    } else {
      P.y = ny;
    }
    // 障碍物碰撞
    if (speedNow > 4) {
      const hit = collideStatic(P.x, P.z);
      if (hit) crashPlayer('撞上树了！');
    }
  } else {
    // ===== 空中 =====
    P.airTime += dt;
    P.vy -= GRAV * dt;
    P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt;
    // 空中可微调：阻力
    const airDrag = Math.exp(-0.05 * dt);
    P.vx *= airDrag; P.vz *= airDrag;
    // 转体 / 空翻补间
    const spinSpd = 7.2, flipSpd = 7.8;
    if (P.spinAngle !== P.spinTarget) P.spinAngle = approach(P.spinAngle, P.spinTarget, spinSpd * dt);
    if (P.flipAngle !== P.flipTarget) P.flipAngle = approach(P.flipAngle, P.flipTarget, flipSpd * dt);
    if (P.boardFlipT > 0) {
      P.boardFlipT -= dt;
      P.boardFlipAngle += dt * TAU / 0.42;
      if (P.boardFlipT <= 0) { P.boardFlipT = 0; P.boardFlipAngle = 0; P.boardFlipDone = true; }
    }
    if (grabHeld) { P.grabTime += dt; P.grab = true; } else P.grab = false;
    // 落地检测
    const gy = terrainH(P.x, P.z) + rampExtra(P.x, P.z);
    if (P.y <= gy && P.vy <= 0.5) {
      const [ngx, ngz] = terrainGrad(P.x, P.z);
      P.airMax = Math.max(P.airMax, 0);
      landing(gy, ngx, ngz);
    }
    // 飞出世界保护
    if (P.y < -50) { placePlayer(G.spawnAt); }
  }

  P.speed = Math.hypot(P.vx, P.vz);
  P.topSpeed = Math.max(P.topSpeed, P.speed);
  if (P.grounded) P.dist += P.speed * dt;
  P.tuckVis = damp(P.tuckVis, (tuck && P.grounded) ? 1 : 0, 8, dt);

  /* --- 雪雾 --- */
  if (P.grounded && !P.crashT) {
    const carving = Math.abs(P.steer) > 0.4 || (braking && P.speed > 5);
    if (carving && P.speed > 7) {
      const n = Math.random() < 0.75 ? 2 : 1;
      const side = -Math.sign(P.steer) || 1;
      const bx2 = P.x - Math.cos(P.yaw) * side * 0.5, bz2 = P.z + Math.sin(P.yaw) * side * 0.5;
      spawnSpray(bx2, P.y + 0.05, bz2, -Math.cos(P.yaw) * side * 2.5 + P.vx * 0.15, 1.6, Math.sin(P.yaw) * side * 2.5 + P.vz * 0.15, n);
    } else if (P.speed > 20 && Math.random() < 0.3) {
      spawnSpray(P.x, P.y + 0.05, P.z, P.vx * 0.05, 0.8, P.vz * 0.05, 1);
    }
    pushTrack();
  }

  /* --- 模型姿态 --- */
  if (P.model) {
    const m = P.model;
    m.root.position.set(P.x, P.y, P.z);
    m.root.rotation.y = P.yaw;
    // 倾斜：转弯压刃
    const targetLean = clamp(-steer * (P.speed / 34), -0.75, 0.75) * (P.grounded ? 1 : 0.3);
    P.lean = damp(P.lean, targetLean, 9, dt);
    m.lean.rotation.z = P.lean;
    // 贴合坡度
    if (P.grounded) {
      const fwdSlope = gx * Math.sin(P.yaw) + gz * Math.cos(P.yaw);
      m.lean.rotation.x = damp(m.lean.rotation.x, -Math.atan(fwdSlope) * 0.7, 10, dt);
    } else {
      m.lean.rotation.x = damp(m.lean.rotation.x, 0, 6, dt);
    }
    // 蹲姿
    m.lean.position.y = -0.07 * P.tuckVis + (P.grounded ? Math.sin(P.dist * 2.2) * 0.02 * clamp(P.speed / 20, 0, 1) : 0);
    // 动作旋转
    m.body.rotation.y = P.spinAngle;
    m.body.rotation.x = P.flipAngle + (P.grab ? 0.25 : 0);
    // 滑板翻板：板面绕长轴翻转
    if (m.root.userData.boardMesh) m.root.userData.boardMesh.rotation.z = P.boardFlipAngle;
    // 腾空时正常站立
    if (!P.grounded && P.crashT <= 0) m.body.position.y = 0;
    // 关节姿态（蹲/抓板/压刃/腾空/刹车/坐姿）
    poseRider(m, dt, { ride: G.ride, steer, tuckVis: P.tuckVis, grab: !!P.grab, charging: !!P.charging, grounded: P.grounded, braking: !!braking, air: !P.grounded, t: G.time, speed: P.speed });
  }
}

/* ---------------- 缆车交互 ---------------- */
function tryBoardLift() {
  if (P.lift || P.crashT > 0) return false;
  if (G.ride === 'moto') return false;   // v3.8.1：雪地摩托不再“骑上缆车”——按 F 是下车，不是被缆车吊走
  const l = nearestLiftBase(P.x, P.z);
  if (!l) return false;
  P.lift = l; P.liftT = 0; P.grounded = false; P.charging = false; P.charge = 0;
  P.vx = P.vz = P.vy = 0; P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0;
  resetTrack();
  if (window.HUD) HUD.toast(`${l.name} · 出发`, '#8fd3ff');
  return true;
}
function nearLiftBase() { return P.lift ? null : nearestLiftBase(P.x, P.z); }

/* ---------------- 雪地摩托上下车 ---------------- */
function nearSnowmobile() {
  if (!W.snowmobile || G.ride === 'moto') return false;
  return Math.hypot(P.x - W.snowmobile.x, P.z - W.snowmobile.z) < 5;
}
function mountSnowmobile() {
  if (!nearSnowmobile()) return false;
  setRide('moto');
  P.x = W.snowmobile.x; P.z = W.snowmobile.z; P.y = terrainH(P.x, P.z);
  P.yaw = W.snowmobile.yaw; P.vx = P.vz = 0;
  W.snowmobile.g.visible = false;
  if (window.HUD) HUD.toast('骑上雪地摩托！按住加速轰油门', '#ffb35e');
  return true;
}

/* v3.8.1：雪山徒步时，走近停着的雪地摩托可以再骑上去 */
function nearSnowmobileFoot() {
  if (!W.snowmobile || G.sport !== 'foot' || !FW || FW.state !== 'ground') return false;
  if (biomeOf(G.map) !== 'snow' || !W.snowmobile.g.visible) return false;
  return Math.hypot(P.x - W.snowmobile.x, P.z - W.snowmobile.z) < 5;
}
function mountSnowmobileFromFoot() {
  if (!nearSnowmobileFoot()) return false;
  const sm = W.snowmobile;
  if (!enterSnowRide('moto', sm.x, sm.z, sm.yaw)) return false;
  if (window.HUD) HUD.toast('🏍 骑上雪地摩托！按住加速轰油门 · F 下车（车留在原地）', '#ffb35e');
  return true;
}
window.nearSnowmobileFoot = nearSnowmobileFoot;
window.mountSnowmobileFromFoot = mountSnowmobileFromFoot;

/* =====================================================================
 * v3.8.1：雪域所有雪具 / 载具都能随时下车（脱板）改走徒步
 *   · 雪地摩托：车留在原地，切到雪山徒步；回到车旁按 F 再骑上
 *   · 双板 / 单板 / 雪橇 / 滑板 / 雪圈：脱下来放在脚边，切到雪山徒步；走到旁边按 F 再穿上
 *   · 下车时把雪具留在原地 → 不会丢，也不能带着走（与徒步模式的载具规则一致）
 * ===================================================================== */
function snowGearMesh(ride) {
  const g = new THREE.Group();
  const M = (hex, rough) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough === undefined ? 0.55 : rough, metalness: 0.08 });
  if (ride === 'board') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 1.72), M(0xffd23f)); deck.position.y = 0.05; g.add(deck);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 0.34), M(0xff5a36)); tip.position.set(0, 0.12, -0.86); tip.rotation.x = -0.36; g.add(tip);
    const bind = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.5), M(0x1c2230, 0.8)); bind.position.set(0, 0.1, 0.05); g.add(bind);
  } else if (ride === 'ski') {
    for (const sx of [-1, 1]) {
      const sk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.96), M(0xff5a36)); sk.position.set(sx * 0.21, 0.05, 0); g.add(sk);
      const tp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.3), M(0xffd23f)); tp.position.set(sx * 0.21, 0.11, -1.0); tp.rotation.x = -0.4; g.add(tp);
      const bd = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.34), M(0x1c2230, 0.8)); bd.position.set(sx * 0.21, 0.11, 0.05); g.add(bd);
    }
  } else if (ride === 'sled') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 1.45), M(0xff5a36)); seat.position.y = 0.42; g.add(seat);
    for (const sx of [-1, 1]) {
      const run = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.95), M(0x2c3440, 0.4)); run.position.set(sx * 0.4, 0.08, 0); g.add(run);
      for (const zz of [-0.55, 0.55]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), M(0x2c3440, 0.4)); post.position.set(sx * 0.4, 0.26, zz); g.add(post); }
    }
  } else if (ride === 'skate') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.96), M(0x8a5a2b, 0.75)); deck.position.y = 0.13; g.add(deck);
    for (const sx of [-1, 1]) for (const zz of [-0.32, 0.32]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 10), M(0x33d1ff, 0.4)); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.17, 0.085, zz); g.add(wh);
    }
  } else if (ride === 'tube') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.24, 10, 20), M(0x33d1ff, 0.5)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; g.add(ring);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16), M(0x1c2230, 0.8)); seat.position.y = 0.12; g.add(seat);
  } else {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 1.2), M(0x8a5a2b, 0.8)); b.position.y = 0.12; g.add(b);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return g;
}
/* 把脱下来的雪具作为「可再次穿上的拾取物」放进雪域的拾取物组 */
function snowGearDrop(ride, x, z, yaw) {
  let list = BIOME.items.snow;
  if (!list) { if (window.buildBiomeItems) list = buildBiomeItems('snow'); else list = BIOME.items.snow = []; }
  const grp = BIOME.objs.snow_items;
  const def = RIDES[ride] || { emoji: '⛷', name: '雪具' };
  const mesh = snowGearMesh(ride);
  const y = terrainH(x, z);
  mesh.position.set(x, y, z); mesh.rotation.set(0, yaw, 0);
  if (grp) grp.add(mesh);
  const it = { type: 'snow_' + ride, ic: def.emoji, name: def.name, kind: 'snowride', ride, snowRide: true, x, y, z, yaw, mesh, taken: false };
  list.push(it);
  return it;
}
/* 从徒步重新回到雪上（穿上雪具 / 骑上雪地摩托 / 坐上雪橇…） */
function enterSnowRide(ride, x, z, yaw) {
  if (!RIDES[ride]) return false;
  if (window.closeBag) { try { closeBag(); } catch (e) { } }
  if (ride === 'moto' && W.snowmobile) {
    W.snowmobile.x = x; W.snowmobile.z = z; W.snowmobile.yaw = yaw; W.snowmobile.g.visible = false;
  }
  G.sport = 'snow'; G.map = mapIdForBiome(biomeOf(G.map)); G.ride = ride;   // v3.10：雪岭原野 / 雪境松林里穿雪具也留在当地（不跳回雪原）
  if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { } }
  if (ride === 'moto' && W.snowmobile) W.snowmobile.g.visible = false;   // applyBiomeScene 会把雪地物件全显示出来，再隐藏一次摩托
  P.x = x; P.z = z; P.yaw = yaw; P.y = terrainH(x, z);
  P.vx = P.vz = P.vy = 0; P.speed = 0; P.grounded = true; P.airTime = 0; P.lift = null; P.crashT = 0; P.invuln = 1.2;
  P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
  P.charging = false; P.charge = 0; P.grab = false; P.grabTime = 0; P.vyGround = 0; P.prevGY = P.y; P.boostT = 0; P.boostE = 1;
  G.combo = 0; G.comboTimer = 0;
  P.modelRide = null; rebuildRiderModel(true);
  if (P.model) { P.model.root.visible = true; P.model.root.position.set(P.x, P.y, P.z); P.model.root.rotation.order = 'YXZ'; P.model.root.rotation.set(0, P.yaw, 0); }
  if (window.applySportVisual) { try { applySportVisual(); } catch (e) { } }
  if (window.resetTrack) { try { resetTrack(); } catch (e) { } }
  CAM.lookYaw = 0; CAM.lookPitch = 0;
  if (window.HUD) { try { HUD.onRideChanged(); } catch (e) { } try { HUD.syncSportUI(); } catch (e) { } try { HUD.refreshPause(); } catch (e) { } }
  if (window.refreshMapButtons) refreshMapButtons();
  if (window.sfxDing) sfxDing(720, 0.25);
  return true;
}
/* 雪域当前正在骑的雪具 / 载具 → 立即下车，切到雪山徒步（foot） */
function snowDismount() {
  if (G.sport !== 'snow' || P.lift) return false;
  const ride = G.ride;
  if (ride === 'moto') {
    if (W.snowmobile) {
      W.snowmobile.x = P.x; W.snowmobile.z = P.z; W.snowmobile.yaw = P.yaw; W.snowmobile.g.visible = true;
      W.snowmobile.g.position.set(P.x, terrainH(P.x, P.z), P.z); W.snowmobile.g.rotation.y = P.yaw;
    }
  }
  const px = P.x, pz = P.z, pyaw = P.yaw;
  // 清掉雪上状态
  P.vx = P.vz = P.vy = 0; P.speed = 0; P.crashT = 0; P.lift = null; P.charging = false; P.charge = 0;
  P.grab = false; P.grabTime = 0; P.boostT = 0; P.boostE = 1; P.airTime = 0; P.invuln = 1.0;
  P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
  G.combo = 0; G.comboTimer = 0;
  G.sport = 'foot'; G.map = (biomeOf(G.map) === 'snow') ? 'snowfoot' : mapIdForBiome(biomeOf(G.map));   // v3.10：在哪张雪图滑雪，下车就在哪张图徒步
  if (ride === 'moto') G.ride = 'ski';               // 下车后不再处于“骑摩托”状态
  if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { } }
  if (window.footPlaceAt) footPlaceAt(px, pz, pyaw);
  // 脱下来的雪具放在脚边（滑板 / 双板 / 单板 / 雪橇 / 雪圈），之后按 F 可以再穿上
  if (ride !== 'moto' && RIDES[ride]) {
    const it = snowGearDrop(ride, px, pz, pyaw);
    // 往后退半步，避免一落地就踩着雪具
    P.x = clamp(px - Math.sin(pyaw) * 1.3, -CROSS_LIM, CROSS_LIM); P.z = clamp(pz - Math.cos(pyaw) * 1.3, -CROSS_LIM, CROSS_LIM);
    P.y = terrainH(P.x, P.z) + 0.05;
  }
  if (window.applySportVisual) { try { applySportVisual(); } catch (e) { } }
  if (FW && window.FW) { FW.state = 'ground'; FW.mount = null; FW.vy = 0; FW.gSpd = 0; FW.airT = 0; FW.tree = null; FW.lastSafe.x = P.x; FW.lastSafe.z = P.z; }
  if (P.model) { P.model.root.visible = true; P.model.root.position.set(P.x, P.y, P.z); P.model.root.rotation.order = 'YXZ'; P.model.root.rotation.set(0, P.yaw, 0); }
  CAM.lookYaw = 0; CAM.lookPitch = 0;
  if (window.resetTrack) { try { resetTrack(); } catch (e) { } }
  if (window.HUD) {
    try { HUD.onRideChanged(); } catch (e) { }
    try { HUD.syncSportUI(); } catch (e) { }
    try { HUD.refreshPause(); } catch (e) { }
    if (ride === 'moto') HUD.toast('⤵ 已下雪地摩托 → 雪山徒步 · 车留在原地，走近按 F 再骑上', '#ffd23f');
    else HUD.toast(`⤵ 已脱下${(RIDES[ride] || {}).emoji || ''}${(RIDES[ride] || {}).name || '雪具'} → 雪山徒步 · 雪具留在脚边，走近按 F 再穿上`, '#ffd23f');
  }
  if (window.refreshMapButtons) refreshMapButtons();
  if (window.sfxDing) sfxDing(560, 0.2);
  return true;
}
window.snowDismount = snowDismount;
window.enterSnowRide = enterSnowRide;
window.snowGearDrop = snowGearDrop;
window.snowGearMesh = snowGearMesh;

/* ---------------- 切换雪具 ---------------- */
function setRide(id) {
  if (!RIDES[id]) return;
  if (G.ride === 'moto' && W.snowmobile) {
    W.snowmobile.x = P.x; W.snowmobile.z = P.z; W.snowmobile.yaw = P.yaw; W.snowmobile.g.visible = true;
    W.snowmobile.g.position.set(P.x, terrainH(P.x, P.z), P.z); W.snowmobile.g.rotation.y = P.yaw;
  }
  G.ride = id;
  P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0;
  rebuildRiderModel(true);
  if (window.HUD) HUD.onRideChanged();
}

/* ---------------- NPC 滑雪者（单网格合并，省 draw call） ---------------- */
function buildNpcMesh(ride, outfitIdx) {
  const o = OUTFITS[((outfitIdx % OUTFITS.length) + OUTFITS.length) % OUTFITS.length];
  const J = o.jacket, PA = o.pants, HE = o.helmet, BO = o.board, DK = 0x1c222c;
  const G2 = THREE;
  const parts = [];
  const add = (geo, color, x, y, z, rx, ry, rz) => {
    const g = paintGeo(geo, color);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    parts.push(g);
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  if (ride === 'board' || ride === 'skate') {
    const st = new THREE.Group();
    // 站姿侧身：先构建在局部，再旋转
    const loc = [];
    const push = (geo, color, x, y, z, rx, ry, rz) => {
      const g = paintGeo(geo, color);
      if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      loc.push(g);
    };
    const ry = ride === 'board' ? 1.02 : 0.78;
    push(B(0.24, 0.62, 0.28), PA, -0.28, 0.44, 0);
    push(B(0.24, 0.62, 0.28), PA, 0.28, 0.44, 0);
    push(B(0.62, 0.72, 0.38), J, 0, 1.05, 0);
    push(new THREE.SphereGeometry(0.25, 8, 6), HE, 0, 1.6, 0);
    push(B(0.16, 0.58, 0.2), J, -0.44, 1.1, 0, 0, 0, -0.9);
    push(B(0.16, 0.58, 0.2), J, 0.44, 1.1, 0, 0, 0, 0.9);
    for (const g of loc) { g.rotateY(ry); parts.push(g); }
    if (ride === 'board') add(B(0.4, 0.06, 1.74), BO, 0, 0.06, 0);
    else add(B(0.32, 0.05, 0.98), BO, 0, 0.07, 0);
  } else {
    add(B(0.14, 0.05, 2.0), BO, -0.2, 0.06, 0.08);
    add(B(0.14, 0.05, 2.0), BO, 0.2, 0.06, 0.08);
    add(B(0.2, 0.68, 0.26), PA, -0.2, 0.5, 0);
    add(B(0.2, 0.68, 0.26), PA, 0.2, 0.5, 0);
    add(B(0.64, 0.78, 0.38), J, 0, 1.22, 0);
    add(new THREE.SphereGeometry(0.25, 8, 6), HE, 0, 1.84, 0);
    add(B(0.16, 0.62, 0.2), J, -0.44, 1.26, 0.04, 0, 0, -0.36);
    add(B(0.16, 0.62, 0.2), J, 0.44, 1.26, 0.04, 0, 0, 0.36);
  }
  const mesh = new THREE.Mesh(mergeGeos(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.03 }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
const NPCS = [];
function initNPCs(scene) {
  const rng = mulberry32(555);
  const rides = ['ski', 'board', 'ski', 'board', 'ski', 'board', 'ski', 'board'];
  const trailPick = [0, 1, 2, 3, 4, 5, 1, 2];
  for (let i = 0; i < 8; i++) {
    const ride = rides[i];
    const mesh = buildNpcMesh(ride, (i * 2 + 1) % OUTFITS.length);
    const root = new THREE.Group();
    root.add(mesh);
    scene.add(root);
    const pts = TRAILS[trailPick[i]].pts;
    let tot = 0; const lens = [];
    for (let j = 0; j < pts.length - 1; j++) { const l = Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]); lens.push(l); tot += l; }
    NPCS.push({ m: { root, lean: mesh }, pts, lens, tot, s: rng() * tot, v: 9 + rng() * 7, ride, phase: rng() * 6, lane: (rng() - 0.5) * 10 });
  }
}
function updateNPCs(dt) {
  for (const n of NPCS) {
    n.s += n.v * dt;
    if (n.s > n.tot) n.s -= n.tot;
    let acc = 0, si = 0;
    while (si < n.lens.length - 1 && acc + n.lens[si] < n.s) { acc += n.lens[si]; si++; }
    const t = clamp((n.s - acc) / n.lens[si], 0, 1);
    const a = n.pts[si], b = n.pts[si + 1];
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const lat = [Math.cos(yaw), -Math.sin(yaw)];
    const wob = Math.sin(n.phase + G.time * 0.54) * n.lane;
    const x = lerp(a[0], b[0], t) + lat[0] * wob, z = lerp(a[1], b[1], t) + lat[1] * wob;
    const y = terrainH(x, z);
    const yaw2 = yaw + Math.cos(n.phase + G.time * 0.54) * 0.22;
    n.m.root.position.set(x, y, z);
    n.m.root.rotation.y = yaw2;
    n.m.root.rotation.z = Math.sin(n.phase + G.time * 0.9) * 0.18;
    n.m.root.position.y = y - 0.02 + Math.sin(G.time * 2 + n.phase) * 0.02;
  }
}
