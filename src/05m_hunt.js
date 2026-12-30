/* =====================================================================
 * 极限运动模拟器 XTREME — 05m 狩猎（v3.3）
 *   草原 / 森林里生活着 梅花鹿、野猪、野兔：
 *     · 鹿、兔 警觉高：玩家慢走可以潜行靠近（冲刺/停不下脚它们老远就跑）
 *     · 逃跑一阵会累（tired），停脚喘气时是最好的下手机会
 *     · 野猪 脾气爆：靠太近或挨了一刀会低头冲撞，撞到人会被顶飞
 *     · 走近用 ✊ 挥砍（短刀 1 伤 / 长剑 2 伤）猎杀，计分 + 计入「本局狩猎」
 * ===================================================================== */

const HUNT_SPECIES = {
  deer: {
    name: '梅花鹿', icon: '🦌', hp: 2, walk: 0.9, run: 9.5, turn: 3.1, fleeT: 4.0, tiredT: 2.2,
    alertWalk: 11, alertRun: 22, score: 120, scale: 1.0, mid: 1.05, big: 0.55, weight: 0.34,
  },
  boar: {
    name: '野猪', icon: '🐗', hp: 3, walk: 0.8, run: 8.0, turn: 2.6, fleeT: 0, tiredT: 0,
    alertWalk: 6.5, alertRun: 11, score: 160, scale: 1.0, mid: 0.80, big: 0.55, weight: 0.30,
  },
  rabbit: {
    name: '野兔', icon: '🐇', hp: 1, walk: 0.5, run: 8.4, turn: 4.6, fleeT: 3.0, tiredT: 1.8,
    alertWalk: 13, alertRun: 20, score: 40, scale: 1.0, mid: 0.28, big: 0.0, weight: 0.36,
  },
};

const HUNT = {
  mat: null, herd: [], biome: '', spawnT: 0, hunted: 0, kills: { deer: 0, boar: 0, rabbit: 0 },
  knock: { x: 0, z: 0, t: 0 }, startleT: 0, tpl: {},
  maxGrass: 13, maxForest: 12,
};

/* ---------------- 动物模型（程序化低模，合并为 躯干 1 + 头 1 + 四腿 4） ---------------- */
function _hp(geo, color, tx, ty, tz, rx, ry, rz) {
  if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz);
  if (tx || ty || tz) geo.translate(tx || 0, ty || 0, tz || 0);
  return paintGeo(geo, color);
}
function _hCapsule(r, len, seg) { return new THREE.CapsuleGeometry(r, len, 4, seg || 9); }
function _hCyl(r1, r2, h, seg) { return new THREE.CylinderGeometry(r1, r2, h, seg || 7); }
function _hSph(r, w, h) { return new THREE.SphereGeometry(r, w || 9, h || 7); }
function _hCone(r, h, seg) { return new THREE.ConeGeometry(r, h, seg || 6); }
function _hBox(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function _hMirror(list, fn) { // 对 x 镜像追加一对部件
  const out = [];
  for (const s of [-1, 1]) fn(s, out);
  return out;
}

function huntTemplate(key) {
  if (HUNT.tpl[key]) return HUNT.tpl[key];
  let tpl;
  if (key === 'deer') {
    const FUR = 0xb0793f, FUR_D = 0x8e6132, LEG = 0x7a5230, HOOF = 0x2a211c, BELLY = 0xe2cba6;
    const torsoParts = [
      _hp(_hCapsule(0.30, 0.62, 10), FUR, 0, 0.98, 0, Math.PI / 2),
      _hp(_hSph(0.33, 10, 8), FUR, 0, 1.02, 0.30),
      _hp(_hSph(0.30, 10, 8), FUR_D, 0, 1.00, -0.30),
      _hp(_hCyl(0.13, 0.175, 0.62, 8), FUR, 0, 1.32, 0.47, 0.62),
      _hp(_hCone(0.07, 0.24, 6), BELLY, 0, 1.14, -0.62, 2.45),
    ];
    // 梅花斑：背上/臀部 8 个淡色小点
    const spots = [[0.11, 1.27, -0.30], [0.13, 1.28, -0.05], [0.10, 1.28, 0.18], [0.14, 1.22, -0.18], [0.12, 1.20, 0.06], [0.15, 1.14, -0.34], [0.12, 1.26, 0.34], [0.15, 1.16, 0.28]];
    for (const sp of spots) for (const sd of [-1, 1]) torsoParts.push(_hp(_hSph(0.045, 6, 5), 0xf3e4c8, sd * sp[0], sp[1], sp[2]));
    const torso = mergeGeos(torsoParts);

    const headParts = [];
    const skull = _hSph(0.165, 10, 8); skull.scale(0.95, 0.95, 1.22); skull.translate(0, 0, 0.02);
    headParts.push(paintGeo(skull, FUR));
    headParts.push(_hp(_hCyl(0.082, 0.118, 0.30, 8), FUR_D, 0, -0.05, 0.27, Math.PI / 2));
    headParts.push(_hp(_hSph(0.05, 7, 5), 0x2b211c, 0, -0.055, 0.425));
    for (const sd of [-1, 1]) {
      headParts.push(_hp(_hCone(0.07, 0.21, 6), 0x9a683a, sd * 0.155, 0.10, -0.04, -0.25, 0, -sd * 0.78));
      headParts.push(_hp(_hSph(0.026, 6, 5), 0x181310, sd * 0.128, 0.02, 0.105));
      // 鹿角（公鹿）：主干 + 前叉 + 侧叉
      headParts.push(_hp(_hCyl(0.02, 0.042, 0.52, 5), 0xdccaa4, sd * 0.165, 0.35, -0.02, 0, 0, -sd * 0.36));
      headParts.push(_hp(_hCyl(0.014, 0.028, 0.26, 5), 0xd4c096, sd * 0.265, 0.52, 0.0, 0, 0, -sd * 0.95));
      headParts.push(_hp(_hCyl(0.012, 0.024, 0.22, 5), 0xd4c096, sd * 0.215, 0.46, 0.15, -0.85, 0, -sd * 0.2));
    }
    const head = mergeGeos(headParts);
    const leg = mergeGeos([_hp(_hCyl(0.052, 0.038, 0.84, 6), LEG, 0, -0.42, 0), _hp(_hBox(0.08, 0.09, 0.11), HOOF, 0, -0.83, 0.015)]);
    tpl = { torso, head, legFront: leg, legHind: leg, headPivot: [0, 1.56, 0.60], hips: [[-0.19, 0.86, 0.40, 0], [0.19, 0.86, 0.40, 0], [-0.19, 0.86, -0.40, 1], [0.19, 0.86, -0.40, 1]] };
  } else if (key === 'boar') {
    const FUR = 0x4b3a30, FUR_D = 0x3d2f27, LEG = 0x322820, BRI = 0x261e19, SN = 0x5e4b41, NOSE = 0x221a16, TUSK = 0xf0e9d6;
    const torsoParts = [
      _hp(_hCapsule(0.40, 0.52, 10), FUR, 0, 0.80, 0, Math.PI / 2),
      _hp(_hSph(0.37, 10, 8), FUR_D, 0, 0.92, 0.30),
      _hp(_hSph(0.34, 10, 8), FUR, 0, 0.82, -0.32),
      _hp(_hCyl(0.018, 0.02, 0.20, 5), FUR_D, 0, 0.98, -0.66, 0.9),
    ];
    // 背鬃
    for (let i = 0; i < 7; i++) {
      const z = -0.48 + i * 0.155, y = 1.12 + 0.16 * Math.exp(-Math.pow((z - 0.25) / 0.28, 2)) + 0.04 * Math.cos(z * 3);
      torsoParts.push(_hp(_hCone(0.055, 0.20, 4), BRI, 0, y - 0.06, z, -0.35));
    }
    const torso = mergeGeos(torsoParts);
    const headParts = [];
    const skull = _hSph(0.23, 10, 8); skull.scale(0.86, 0.84, 1.0); skull.translate(0, 0.02, 0.05);
    headParts.push(paintGeo(skull, FUR_D));
    headParts.push(_hp(_hCyl(0.112, 0.155, 0.26, 8), SN, 0, -0.05, 0.32, Math.PI / 2));
    headParts.push(_hp(_hCyl(0.112, 0.108, 0.05, 8), NOSE, 0, -0.05, 0.455, Math.PI / 2));
    for (const sd of [-1, 1]) {
      headParts.push(_hp(_hCone(0.028, 0.17, 5), TUSK, sd * 0.10, -0.015, 0.35, -0.3, 0, sd * 0.55));
      headParts.push(_hp(_hCone(0.085, 0.16, 5), FUR, sd * 0.155, 0.20, 0.0, -0.25, 0, -sd * 0.55));
      headParts.push(_hp(_hSph(0.028, 6, 5), 0x120e0c, sd * 0.135, 0.065, 0.155));
    }
    const head = mergeGeos(headParts);
    const leg = mergeGeos([_hp(_hCyl(0.088, 0.072, 0.48, 6), LEG, 0, -0.24, 0), _hp(_hBox(0.125, 0.08, 0.15), 0x1c1613, 0, -0.48, 0.02)]);
    tpl = { torso, head, legFront: leg, legHind: leg, headPivot: [0, 0.90, 0.52], hips: [[-0.24, 0.54, 0.34, 0], [0.24, 0.54, 0.34, 0], [-0.24, 0.54, -0.34, 1], [0.24, 0.54, -0.34, 1]] };
  } else {
    const FUR = 0xb9a488, FUR_D = 0xa8947a, PINK = 0xe3b2aa, DARK = 0x181310;
    const t1 = _hSph(1, 11, 9); t1.scale(0.17, 0.16, 0.25); t1.translate(0, 0.25, 0);
    const t2 = _hSph(0.15, 10, 8); t2.scale(1, 1, 1); t2.translate(0, 0.27, 0.15);
    const t3 = _hSph(0.165, 10, 8); t3.scale(0.96, 1.02, 1.0); t3.translate(0, 0.27, -0.13);
    const torso = mergeGeos([paintGeo(t1, FUR), paintGeo(t2, 0xbfa98c), paintGeo(t3, FUR_D), _hp(_hSph(0.075, 7, 6), 0xf5efe4, 0, 0.32, -0.30)]);
    const h1 = _hSph(0.112, 10, 8); h1.scale(0.95, 0.92, 1.12); h1.translate(0, 0, 0.03);
    const headParts = [paintGeo(h1, FUR)];
    headParts.push(_hp(_hSph(0.03, 6, 5), 0x6a4a44, 0, -0.012, 0.145));
    for (const sd of [-1, 1]) {
      headParts.push(_hp(_hCapsule(0.03, 0.20, 6), FUR, sd * 0.058, 0.205, -0.02, -0.22, 0, -sd * 0.16));
      headParts.push(_hp(_hCapsule(0.017, 0.15, 5), PINK, sd * 0.058, 0.20, 0.008, -0.22, 0, -sd * 0.16));
      headParts.push(_hp(_hSph(0.026, 6, 5), DARK, sd * 0.082, 0.03, 0.075));
    }
    const head = mergeGeos(headParts);
    const legFront = mergeGeos([_hp(_hCyl(0.036, 0.03, 0.17, 5), FUR, 0, -0.085, 0), _hp(_hBox(0.055, 0.045, 0.085), 0xd8cab2, 0, -0.165, 0.02)]);
    const legHind = mergeGeos([_hp(_hCyl(0.052, 0.04, 0.21, 5), FUR_D, 0, -0.105, 0), _hp(_hBox(0.07, 0.045, 0.13), 0xd8cab2, 0, -0.205, 0.03)]);
    tpl = { torso, head, legFront, legHind, headPivot: [0, 0.385, 0.215], hips: [[-0.085, 0.24, 0.155, 0], [0.085, 0.24, 0.155, 0], [-0.10, 0.26, -0.13, 1], [0.10, 0.26, -0.13, 1]] };
  }
  HUNT.tpl[key] = tpl;
  return tpl;
}

/* ---------------- 实例创建 / 销毁 ---------------- */
function huntEnsureMat() {
  if (!HUNT.mat) HUNT.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.0 });
}
function huntMake(spKey, x, z, yaw) {
  huntEnsureMat();
  const sp = HUNT_SPECIES[spKey], tpl = huntTemplate(spKey);
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const torso = new THREE.Mesh(tpl.torso, HUNT.mat); torso.castShadow = true;
  const headG = new THREE.Group(); headG.position.set(tpl.headPivot[0], tpl.headPivot[1], tpl.headPivot[2]);
  const head = new THREE.Mesh(tpl.head, HUNT.mat); head.castShadow = true; headG.add(head);
  root.add(torso, headG);
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const h = tpl.hips[i], lp = new THREE.Group(); lp.position.set(h[0], h[1], h[2]);
    const lm = new THREE.Mesh(h[3] ? tpl.legHind : tpl.legFront, HUNT.mat); lp.add(lm);
    root.add(lp); legs.push(lp);
  }
  W.scene.add(root);
  return {
    key: spKey, sp, root, headG, legs, x, z, y: 0, yaw: yaw || 0,
    state: 'graze', t: 1 + Math.random() * 3, dirYaw: yaw || 0, wantSpd: 0, spd: 0, phase: Math.random() * 6,
    hp: sp.hp, fleeT: 0, chargeT: 0, cd: 1 + Math.random() * 3, fallDir: 1, deadT: 0, hitT: 0, headDown: 0,
    turnBias: Math.random() < 0.5 ? 1 : -1, provoke: false, stun: 0,
  };
}
function huntRemove(a, idx) {
  if (a.root.parent) a.root.parent.remove(a.root);
  const i = idx === undefined ? HUNT.herd.indexOf(a) : idx;
  if (i >= 0) HUNT.herd.splice(i, 1);
}
function huntClear() {
  for (const a of HUNT.herd) if (a.root.parent) a.root.parent.remove(a.root);
  HUNT.herd.length = 0;
}

/* ---------------- 出生点挑选 ---------------- */
function huntGroundInfo(x, z, b) {
  const tf = terrainFnOf(b), wd = waterDef(b);
  if (Math.abs(x) > WORLD - 110 || Math.abs(z) > WORLD - 110) return null;
  const h = tf(x, z);
  if (h < 22) return null;
  if (wd) {
    const dL = Math.hypot(x - wd.x, z - wd.z);
    if (dL < wd.r * 1.24 || h < wd.wy + 2.2) return null;
  }
  const e = 1.2, gx = (tf(x + e, z) - tf(x - e, z)) / (2 * e), gz = (tf(x, z + e) - tf(x, z - e)) / (2 * e);
  if (Math.hypot(gx, gz) > 0.55) return null;
  return h;
}
function huntSpawnCluster(b) {
  const px = P.x, pz = P.z, sp = terrainFnOf(b)(px, pz);
  const keys = ['deer', 'boar', 'rabbit'];
  let tot = 0; for (const k of keys) tot += HUNT_SPECIES[k].weight;
  let pick = Math.random() * tot, species = 'rabbit';
  for (const k of keys) { pick -= HUNT_SPECIES[k].weight; if (pick <= 0) { species = k; break; } }
  const baseA = Math.random() * TAU, baseR = (species === 'rabbit' ? 42 : 55) + Math.random() * 62;
  const cx = px + Math.sin(baseA) * baseR, cz = pz + Math.cos(baseA) * baseR;
  const h0 = huntGroundInfo(cx, cz, b); if (h0 === null) return false;
  const n = species === 'deer' ? 2 + Math.floor(Math.random() * 2) : species === 'rabbit' ? 2 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
  const cap = (G.quality === 'lite' || G.quality === 'ink') ? 6 : (b === 'forest' ? HUNT.maxForest : HUNT.maxGrass);
  let spawned = 0;
  for (let i = 0; i < n && HUNT.herd.length < cap; i++) {
    const ox = cx + (Math.random() - 0.5) * 18, oz = cz + (Math.random() - 0.5) * 18;
    const h = huntGroundInfo(ox, oz, b); if (h === null) continue;
    if (Math.hypot(ox - px, oz - pz) < 34) continue;
    const a = huntMake(species, ox, oz, Math.random() * TAU);
    a.y = h; a.dirYaw = a.yaw;
    a.root.position.set(ox, h, oz); a.root.rotation.y = a.yaw;
    HUNT.herd.push(a); spawned++;
  }
  return spawned > 0;
}

/* ---------------- 每帧更新 ---------------- */
function huntTurn(cur, tgt, maxStep) {
  const d = wrapA(tgt - cur);
  return cur + clamp(d, -maxStep, maxStep);
}
function huntStep(a, b, tf, wd, dt) {
  // 前进 + 避水/避陡坡/避边界；被挡则偏转绕开
  const nx = a.x + Math.sin(a.yaw) * a.spd * dt, nz = a.z + Math.cos(a.yaw) * a.spd * dt;
  let bad = Math.abs(nx) > WORLD - 100 || Math.abs(nz) > WORLD - 100;
  if (!bad) {
    const nh = tf(nx, nz);
    if (wd && (nh < wd.wy + 0.6 || (Math.hypot(nx - wd.x, nz - wd.z) < wd.r * 1.06))) bad = true;
    else {
      const e = 1.1, gx = (tf(nx + e, nz) - tf(nx - e, nz)) / (2 * e), gz = (tf(nx, nz + e) - tf(nx, nz - e)) / (2 * e);
      if (Math.hypot(gx, gz) > 1.05) bad = true;
    }
  }
  if (bad) {
    a.yaw = wrapA(a.yaw + a.turnBias * (1.1 + Math.random() * 0.7));
    a.y = tf(a.x, a.z);
    return;
  }
  a.x = nx; a.z = nz; a.y = tf(a.x, a.z);
}

function updateHunt(dt) {
  if (!G.started) return;
  const b = biomeOf(G.map);
  if (b === 'snow') { if (HUNT.biome !== 'snow') { huntClear(); HUNT.biome = 'snow'; } return; }
  if (b !== HUNT.biome) { huntClear(); HUNT.biome = b; HUNT.spawnT = 0; }
  const tf = terrainFnOf(b), wd = waterDef(b);
  const px = P.x, pz = P.z, py = P.y;
  const onFoot = G.sport === 'foot';
  const groundState = onFoot && FW.state === 'ground';
  const pSpd = onFoot ? (FW.state === 'mount' ? Math.abs(P.speed || 0) : Math.abs(FW.gSpd || 0)) : 10;
  const sprinting = pSpd > 8.2;
  HUNT.startleT = Math.max(0, HUNT.startleT - dt);

  // 被野猪顶飞的击退
  if (HUNT.knock.t > 0) {
    HUNT.knock.t -= dt;
    const nx = P.x + HUNT.knock.x * dt, nz = P.z + HUNT.knock.z * dt;
    const okW = !(wd && isWaterAt(nx, nz, b));
    if (okW) { P.x = clamp(nx, -WORLD + 80, WORLD - 80); P.z = clamp(nz, -WORLD + 80, WORLD - 80); }
  }

  // 补充 / 清理
  const cap = (G.quality === 'lite' || G.quality === 'ink') ? 6 : (b === 'forest' ? HUNT.maxForest : HUNT.maxGrass);
  HUNT.spawnT -= dt;
  if (HUNT.spawnT <= 0) {
    HUNT.spawnT = 0.7;
    for (let i = HUNT.herd.length - 1; i >= 0; i--) {
      const a = HUNT.herd[i];
      if (Math.hypot(a.x - px, a.z - pz) > 250) huntRemove(a, i);
    }
    if (HUNT.herd.length < cap) huntSpawnCluster(b);
    // 同一种群不要扎堆
  }

  for (let i = HUNT.herd.length - 1; i >= 0; i--) {
    const a = HUNT.herd[i], sp = a.sp;
    if (a.state === 'dead') {
      a.deadT += dt;
      const fp = Math.min(1, a.deadT / 0.32);
      a.root.rotation.z = fp * (Math.PI / 2) * a.fallDir;
      a.root.position.y = a.y - fp * 0.08;
      a.headG.rotation.x = fp * 0.3;
      if (a.deadT > 4.2) {
        const s = Math.max(0, 1 - (a.deadT - 4.2) / 0.55);
        a.root.scale.setScalar(Math.max(0.0001, s));
        if (a.deadT > 4.8) huntRemove(a, i);
      }
      continue;
    }
    const dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz) || 1e-3;
    a.cd = Math.max(0, a.cd - dt);
    const stunned = a.stun > 0; if (stunned) a.stun -= dt;
    // 开车撞到（v3.3 彩蛋：吉普/ATV 高速能撞倒猎物）
    if (onFoot && FW.state === 'mount' && Math.abs(P.speed || 0) > 8 && d < 1.6 + a.sp.big * 1.4) {
      if (a.cd <= 0.5) { a.cd = 0.5; huntHit(a, Math.abs(P.speed) > 15 ? 2 : 1, true); if (a.state === 'dead') continue; }
    }

    // ---- 状态机 ----
    if (a.state === 'charge') {
      a.chargeT -= dt;
      a.yaw = huntTurn(a.yaw, Math.atan2(dx, dz), sp.turn * 1.05 * dt);
      a.spd = damp(a.spd, stunned ? 0.5 : sp.run, stunned ? 9 : 6, dt);
      if (d < 2.0) {           // 撞到玩家
        HUNT.knock.x = (dx / d) * 12; HUNT.knock.z = (dz / d) * 12; HUNT.knock.t = 0.30;
        if (groundState) FW.gSpd = -3.5;
        if (window.survDamage && window.SURV && SURV.on) survDamage(2, '🐗 被野猪顶了个跟头！-1 ❤ · 快拉开距离');
        else HUD.toast('🐗 被野猪顶了个跟头！快拉开距离', '#ff8a5c');
        if (window.sfxThump) sfxThump(0.5);
        a.state = 'walk'; a.t = 1.0; a.cd = 5.5; a.spd = sp.walk; a.dirYaw = a.yaw + Math.PI + (Math.random() - 0.5);
      } else if (a.chargeT <= 0 || d > 42) {
        a.state = 'walk'; a.t = 1.2; a.cd = 4.0; a.spd = sp.walk; a.dirYaw = a.yaw + (Math.random() - 0.5) * 2;
      }
    } else if (a.state === 'flee') {
      a.fleeT -= dt;
      const away = Math.atan2(a.x - px, a.z - pz);
      a.yaw = huntTurn(a.yaw, away, sp.turn * dt);
      a.spd = damp(a.spd, stunned ? 0.6 : sp.run, stunned ? 9 : 7, dt);
      if (a.fleeT <= 0) { a.state = 'tired'; a.t = sp.tiredT; }
    } else if (a.state === 'tired') {
      a.t -= dt;
      a.spd = damp(a.spd, 0.35, 4, dt);
      a.yaw = huntTurn(a.yaw, a.dirYaw, sp.turn * 0.5 * dt);
      if (a.t <= 0) { a.state = 'graze'; a.t = 1.2 + Math.random() * 1.6; a.spd = 0; }
      else if (d < sp.alertWalk * 0.55 + 2.5) { a.state = 'flee'; a.fleeT = Math.max(1.0, sp.fleeT * 0.5); a.turnBias = Math.random() < 0.5 ? 1 : -1; }
    } else {
      // graze / walk：感知威胁
      let alert = sprinting ? sp.alertRun : sp.alertWalk;
      if (pSpd < 0.6) alert *= 0.55;
      if (!groundState) alert *= 0.8;
      if (a.key === 'boar') {
        if ((a.provoke || (d < 5.2 && a.cd <= 0 && pSpd > 1.2)) && d < 30) {
          a.provoke = false; a.state = 'charge'; a.chargeT = 3.8;
          a.turnBias = Math.random() < 0.5 ? 1 : -1;
          if (d < 16 && window.sfxThump) sfxThump(0.3);
        }
      } else if (d < alert) {
        a.state = 'flee'; a.fleeT = sp.fleeT; HUNT.startleT = 0.5;
        a.turnBias = ((dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw)) > 0 ? 1 : -1);
      }
      if (a.state !== 'charge' && a.state !== 'flee') {
        a.t -= dt;
        a.yaw = huntTurn(a.yaw, a.dirYaw, sp.turn * 0.55 * dt);
        if (a.t <= 0) {
          if (a.state === 'graze') {
            if (Math.random() < 0.55) { a.state = 'walk'; a.t = 1.6 + Math.random() * 2.2; a.dirYaw = a.yaw + (Math.random() - 0.5) * 2.4; a.wantSpd = sp.walk; }
            else { a.t = 1.5 + Math.random() * 2.8; a.wantSpd = 0; }
          } else if (a.state === 'walk') { a.state = 'graze'; a.t = 1.8 + Math.random() * 3.2; a.wantSpd = 0; }
        }
        a.spd = damp(a.spd, a.wantSpd || 0, 3.2, dt);
      }
    }

    // ---- 位移 ----
    if (a.spd > 0.04) huntStep(a, b, tf, wd, dt); else a.y = tf(a.x, a.z);

    // ---- 动画 ----
    a.phase += dt * (1.6 + a.spd * 1.35);
    const amp = clamp(a.spd * 0.085, 0, 0.92) * (a.key === 'rabbit' ? 0.9 : 1);
    const legSwing = Math.sin(a.phase) * amp;
    a.legs[0].rotation.x = legSwing; a.legs[3].rotation.x = -legSwing * 0.8 + legSwing * 0.0 + Math.sin(a.phase + 0.6) * amp * 0.9;
    a.legs[1].rotation.x = -legSwing; a.legs[2].rotation.x = Math.sin(a.phase + 0.6) * amp * 0.9;
    const headTarget = a.state === 'graze' ? 1.0 : a.state === 'walk' ? 0.22 : 0.0;
    a.headDown = damp(a.headDown, headTarget, 4.5, dt);
    a.headG.rotation.x = a.headDown * 1.05 + (a.state === 'flee' || a.state === 'charge' ? 0 : Math.sin(a.phase * 0.5) * 0.03);
    let yy = a.y;
    if (a.key === 'rabbit' && a.spd > 0.6) yy += Math.abs(Math.sin(a.phase * 1.6)) * 0.14 * clamp(a.spd / 6, 0, 1.2);
    if (a.hitT > 0) a.hitT -= dt;
    a.root.position.set(a.x, yy, a.z);
    a.root.rotation.y = a.yaw;
  }
}

/* ---------------- 挥砍命中（由 footAttack 调用） ---------------- */
function huntAttack() {
  if (!HUNT.herd.length) return false;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  let best = null, bestD = 1e9;
  for (const a of HUNT.herd) {
    if (a.state === 'dead') continue;
    const dx = a.x - P.x, dz = a.z - P.z, d = Math.hypot(dx, dz);
    const reach = 2.6 + a.sp.big;
    if (d > reach) continue;
    if (Math.abs((a.y + a.sp.mid) - (P.y + 1.0)) > 2.4) continue;
    const dot = d > 0.05 ? (dx * fx + dz * fz) / d : 1;
    if (dot < 0.15) continue;
    if (d < bestD) { bestD = d; best = a; }
  }
  if (!best) return false;
  huntHit(best, FW.weapon === 'sword' ? 2 : 1);
  return true;
}
function huntHit(a, dmg, byCar, src) {
  const b = biomeOf(G.map), tf = terrainFnOf(b);
  a.hp -= dmg; a.hitT = 0.24; a.stun = byCar ? 0.6 : (a.key === 'boar' ? 0.25 : 0.5);
  const kx = Math.sin(P.yaw), kz = Math.cos(P.yaw);
  const nx = clamp(a.x + kx * 0.55, -WORLD + 100, WORLD - 100), nz = clamp(a.z + kz * 0.55, -WORLD + 100, WORLD - 100);
  const okW = !(waterDef(b) && isWaterAt(nx, nz, b));
  if (okW) { a.x = nx; a.z = nz; }
  a.y = tf(a.x, a.z);
  // 扬尘 / 白雾
  if (W.spray && W.spray.count) {
    const S = W.spray, n = 12;
    for (let i = 0; i < n; i++) {
      const k = (S.head + i) % S.count;
      S.pos[k * 3] = a.x + (Math.random() - 0.5) * 0.6;
      S.pos[k * 3 + 1] = a.y + a.sp.mid + Math.random() * 0.4;
      S.pos[k * 3 + 2] = a.z + (Math.random() - 0.5) * 0.6;
      S.vel[k * 3] = kx * (1.2 + Math.random() * 2.6) + (Math.random() - 0.5) * 2.4;
      S.vel[k * 3 + 1] = 1.2 + Math.random() * 2.6;
      S.vel[k * 3 + 2] = kz * (1.2 + Math.random() * 2.6) + (Math.random() - 0.5) * 2.4;
      S.life[k] = 0.35 + Math.random() * 0.3;
    }
    S.head = (S.head + n) % S.count;
  }
  if (window.sfxThump) sfxThump(0.4);
  if (a.hp <= 0) {
    a.state = 'dead'; a.deadT = 0; a.spd = 0; a.fallDir = Math.random() < 0.5 ? 1 : -1;
    HUNT.hunted++; HUNT.kills[a.key] = (HUNT.kills[a.key] || 0) + 1;
    G.score = (G.score || 0) + a.sp.score;
    const meatMsg = window.survOnKill ? survOnKill(a) : '';
    HUD.toast(`${byCar ? '🚙 撞倒' : src === 'bow' ? '🏹 射中' : a.sp.icon + ' 猎到'}${a.sp.name}！+${a.sp.score} 分 · 本局已狩猎 ${HUNT.hunted} 只${meatMsg}`, '#ffd23f');
    if (window.sfxDing) sfxDing(780, 0.36);
  } else if (!byCar) {
    HUD.toast(`${src === 'bow' ? '🏹 射中' : a.sp.icon + ' 砍中'}${a.sp.name}！再补 ${a.hp} 刀`, '#ffd23f');
  }
  if (a.hp > 0) {
    if (byCar) { a.state = 'flee'; a.fleeT = 1.6; a.turnBias = Math.random() < 0.5 ? 1 : -1; }
    else if (a.key === 'boar') { a.state = 'charge'; a.chargeT = 3.8; a.provoke = false; }
    else { a.state = 'flee'; a.fleeT = a.sp.fleeT * 0.85; a.turnBias = Math.random() < 0.5 ? 1 : -1; }
  }
}
function huntNearest(maxD) {
  let best = null, bd = maxD || 12;
  for (const a of HUNT.herd) {
    if (a.state === 'dead') continue;
    const d = Math.hypot(a.x - P.x, a.z - P.z);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

window.updateHunt = updateHunt;
window.huntAttack = huntAttack;
window.huntNearest = huntNearest;
window.huntClear = huntClear;
window.HUNT = HUNT;
window.HUNT_SPECIES = HUNT_SPECIES;
window.__huntSpawnAt = function (key, x, z, yaw) {
  const h = terrainH(x, z);
  const a = huntMake(key, x, z, yaw || 0);
  a.y = h; a.dirYaw = a.yaw; a.root.position.set(x, h, z); a.root.rotation.y = a.yaw;
  HUNT.herd.push(a);
  return a;
};