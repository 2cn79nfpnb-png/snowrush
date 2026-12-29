/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 05g AI 同伴
 *   1) 滑翔伞伞友（PALS）：自由飞行 4 位 / 穿环航线 2 位
 *      · 与玩家共用同一套滑翔物理（配平 / 速度杆 / 双刹 / 热气流 / 螺旋下降）
 *      · 自主巡游：纯追踪下一个地标（或穿环），高度不够找最近的蓝柱盘旋爬升，
 *        高度富余就螺旋下降烧高度；落地后自动回起飞台重新排队起飞
 *   2) 雪场陪滑小队（BUDDIES）：10 位单板 / 双板雪友
 *      · 在玩家前方 / 两侧排成队形，跟着一起冲坡、一起转向、一起停
 * ===================================================================== */

/* 热气流抬升（玩家与 AI 共用） */
function pgLiftAt(x, z, y) {
  const pg = W.pg; let lift = 0; if (!pg) return 0;
  for (const th of pg.thermals) {
    const d = Math.hypot(x - th.x, z - th.z);
    if (d < th.r * 1.06) {
      const core = smoothstep(th.r * 1.04, th.r * 0.45, d);   // 柱身大部分都是满升力，边缘才线性衰减（新手/伞友都更好抓）
      const hf = 1 - smoothstep(th.top - 28, th.top + 4, y);
      const l = th.lift * core * Math.max(0, hf);
      if (l > lift) lift = l;
    }
  }
  return lift;
}

/* ==================== 一、滑翔伞伞友 ==================== */
const PALS = { list: [], g: null, built: false, flying: 0, chatT: 14, _ringRoute: null };
const _PAL_DEF = [
  { name: '阿雪', ic: '🦅', spOff: 0.0, pal: [0xff5a36, 0xff8a3a, 0xffd23f, 0xf4f7fb, 0x3fa8ff, 0x2f6fe0], out: { j: 0xff5a36, p: 0x1c2a4a, h: 0xf2f4f8 } },
  { name: '小北', ic: '🐧', spOff: 0.5, pal: [0x3fa8ff, 0x2f6fe0, 0xf4f7fb, 0x3fa8ff, 0x8fe0ff, 0x1e4fb8], out: { j: 0x2f7df6, p: 0xe9edf5, h: 0x1b1f27 } },
  { name: '小满', ic: '🦊', spOff: -0.5, pal: [0x8a5cf6, 0xb388ff, 0xffd23f, 0xf4f7fb, 0xff7b54, 0x6a3fd0], out: { j: 0x8a5cf6, p: 0x2b2140, h: 0xffe066 } },
  { name: '大壮', ic: '🐻', spOff: 0.2, pal: [0xffd23f, 0x22c3a6, 0xff5a36, 0xf4f7fb, 0x22c3a6, 0x1a8f7c], out: { j: 0x22c3a6, p: 0x22262e, h: 0xf6f6f6 } },
];
const _PAL_SPOTS = [[-3.5, -3.0], [3.5, -3.0], [-4.4, 1.2], [4.4, 1.2]];

/* 坐姿飞行员（坐标与伞翼本地系一致：座袋在 y≈-4.56） */
function _buildPalBody(o) {
  const parts = [];
  const add = (geo, color, x, y, z, rx, ry, rz) => {
    const g = paintGeo(geo, color);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    parts.push(g);
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // 大腿前伸、小腿下垂
  add(B(0.20, 0.52, 0.22), o.p, -0.14, -4.36, 0.22, -1.15, 0, 0);
  add(B(0.20, 0.52, 0.22), o.p, 0.14, -4.36, 0.22, -1.15, 0, 0);
  add(B(0.17, 0.55, 0.18), o.p, -0.16, -4.62, 0.50, 0.25, 0, 0);
  add(B(0.17, 0.55, 0.18), o.p, 0.16, -4.62, 0.50, 0.25, 0, 0);
  // 躯干 + 肩 + 头盔
  add(B(0.50, 0.58, 0.30), o.j, 0, -3.92, -0.04, 0.12, 0, 0);
  add(B(0.58, 0.16, 0.24), o.j, 0, -3.68, -0.08, 0.12, 0, 0);
  add(new THREE.SphereGeometry(0.19, 10, 8), o.h, 0, -3.52, -0.10);
  // 双臂上举抓组带
  add(B(0.13, 0.62, 0.14), o.j, -0.28, -3.62, 0.02, -0.55, 0, -0.22);
  add(B(0.13, 0.62, 0.14), o.j, 0.28, -3.62, 0.02, -0.55, 0, 0.22);
  return new THREE.Mesh(mergeGeos(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 }));
}

function initPals(scene) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  PALS.list = _PAL_DEF.map((d, i) => {
    const wm = buildParagliderMesh(d.pal);
    const root = new THREE.Group();
    root.add(wm.wing);
    wm.wing.position.set(0, 4.55, 0);
    root.add(_buildPalBody(d.out));
    root.rotation.order = 'YXZ';
    root.visible = false;
    g.add(root);
    return { i, def: d, root, wing: wm.wing, on: false, x: 0, z: 0, y: 0, yaw: 0, sp: 0, vy: 0, roll: 0, pitch: 0, phase: 'wait', t: 0, flyT: 0, mode: 'tour', th: null, ri: 0, wpT: 0, steerS: 0, deckX: 0, deckZ: 0, spot: _PAL_SPOTS[i] };
  });
  PALS.g = g; PALS.built = true;
  if (W.pg) palsReset();
}

/* 摆回起飞台重新排队（切图 / 重新开局时调用） */
function palsReset() {
  if (!PALS.built || !W.pg) return;
  const pg = W.pg;
  const n = G.map === 'freefly' ? 4 : 2;
  const delays = G.map === 'freefly' ? [2.4, 7.2, 12.6, 18.5] : [2.6, 8.6];
  PALS.list.forEach((a, i) => {
    a.on = i < n;
    a.root.visible = a.on;
    a.phase = 'wait'; a.mode = 'tour'; a.th = null; a.ri = 0; a.wpT = 0; a.flyT = 0; a.steerS = 0;
    a.deckX = pg.x + a.spot[0]; a.deckZ = pg.z + a.spot[1];
    a.x = a.deckX; a.z = a.deckZ; a.y = pg.deckY; a.yaw = pg.yaw;
    a.sp = 0; a.vy = 0; a.roll = 0; a.pitch = 0; a.t = delays[i] || 3;
    a.root.position.set(a.x, a.y, a.z); a.root.rotation.set(0, a.yaw, 0);
    a.wing.position.y = 4.55;
  });
  PALS.flying = 0; PALS.chatT = 12;
}

function _palRoute() {
  const pg = W.pg; if (!pg) return [];
  if (G.map === 'freefly' && W.free) return W.free.landmarks;
  if (!PALS._ringRoute || PALS._ringRoute.length !== pg.rings.length + 1) {
    PALS._ringRoute = pg.rings.map(r => ({ x: r.x, y: r.y - 2.0, z: r.z }))
      .concat([{ x: pg.landX, z: pg.landZ, y: terrainH(pg.landX, pg.landZ) + 1.0, land: true }]);
  }
  return PALS._ringRoute;
}

/* 从 (x0,y0,z0) 直接滑翔到 (x1,z1)，沿途最差的「离地净空」（按 5.9 的滑翔比预测高度，每 ~36 m 采一点） */
const PAL_GLIDE = 5.9;
function _palClear(x0, y0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
  const n = clamp(Math.ceil(d / 36), 1, 30);
  let worst = 1e9;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const c = y0 - (d * t) / PAL_GLIDE - terrainH(x0 + dx * t, z0 + dz * t);
    if (c < worst) worst = c;
  }
  return worst;
}

function _palStep(a, dt, route) {
  const pg = W.pg;
  const ph = a.phase;
  if (ph === 'wait') {
    a.t -= dt;
    a.x = a.deckX; a.z = a.deckZ; a.y = pg.deckY; a.yaw = pg.yaw;
    if (a.t <= 0) { a.phase = 'run'; a.t = 0; a.sp = 2.6; }
    return;
  }
  if (ph === 'run') {
    a.t += dt;
    const sp = Math.min(8.4, 2.6 + a.t * 10.0);
    a.x += Math.sin(a.yaw) * sp * dt; a.z += Math.cos(a.yaw) * sp * dt;
    const onDeck = a.z < pg.z + 5.3 && Math.abs(a.x - pg.x) < 5.4;
    const gy = onDeck ? pg.deckY : terrainH(a.x, a.z);
    a.y = Math.max(gy, a.y - 6.5 * dt);
    a.sp = sp;
    if (a.t > 0.62) {
      a.phase = 'fly'; a.flyT = 0; a.sp = Math.max(9.4, sp); a.vy = 2.0;
      a.y = Math.max(a.y + 0.5, terrainH(a.x, a.z) + 4.2);
      a.ri = 0; a.mode = 'tour'; a.wpT = 0;
    }
    return;
  }
  if (ph === 'landed') {
    a.t += dt; a.sp = 0; a.vy = 0;
    if (a.t > 6) {
      a.phase = 'wait'; a.t = 2.5 + a.i * 1.6;
      a.deckX = pg.x + a.spot[0]; a.deckZ = pg.z + a.spot[1];
      a.x = a.deckX; a.z = a.deckZ; a.y = pg.deckY; a.yaw = pg.yaw;
      a.ri = 0; a.mode = 'tour';
    }
    return;
  }
  /* ———— 飞行中 ———— */
  a.flyT += dt; a.wpT = Math.max(0, a.wpT + (a.mode === 'thermal' ? -dt : dt));   // 盘热气流的时间不算在「卡住」里
  if (!route || !route.length) return;
  if (a.ri >= route.length) a.ri = 0;
  const wp = route[a.ri];
  const dx = wp.x - a.x, dz = wp.z - a.z;
  const hd = Math.hypot(dx, dz);
  const agl = a.y - terrainH(a.x, a.z);
  const ceil = pg.baseY + (G.map === 'freefly' ? 566 : 236);
  const reach = wp.land ? 30 : (wp.r ? wp.r * 0.8 : 40);
  const need = (a.y - wp.y) / Math.max(hd, 40);     // 到目标所需下滑梯度（正 = 需要下降）
  const clr = _palClear(a.x, a.y, a.z, wp.x, wp.z);   // 直接滑到目标时沿途最差离地净空

  // 到点 → 换下一个；穿环航线最后一个点是靶圈，要贴地才算落
  if (wp.land) {
    if (hd < reach && agl < 16) { a.phase = 'landed'; a.t = 0; a.y = terrainH(a.x, a.z); a.sp = 0; a.vy = 0; a.steerS = 0; return; }
  } else if (hd < reach || a.wpT > 110) {
    a.ri = (a.ri + 1) % route.length; a.wpT = 0; a.lastTh = null; if (a.mode === 'spiral') a.mode = 'tour';
    return;
  }

  let steer = 0, tgtSp = 11.4 + (a.def.spOff || 0);
  // 高度管理（全部按「地形净空」算，不再用固定下滑比）：
  //   进热气流：离地 < 62 m，或按滑翔比直接滑向目标的话沿途净空 < 34 m
  //   出热气流：沿途净空 ≥ 46 m 且到目标时还比目标高 105 m（留余量给下一段），或盘到柱顶
  //   选热气流：能滑到柱脚；优先「柱顶够高、从柱顶能一路滑到目标」的最近一根
  if (a.mode === 'thermal' && a.th) {
    const th = a.th;
    // 出柱：够滑到目标（净空 ≥ 46）且到了目标上空还留 ≥ 105 m 高度（方便接着下一段），或者已经盘到柱顶附近
    const arrY = a.y - hd / PAL_GLIDE;               // 按滑翔比一路滑过去，到目标时的预测高度
    const ok = clr >= 46 && (arrY >= wp.y + 105 || a.y > th.top - 40);
    if (a.y > th.top - 22) { a.lastTh = th; a.mode = 'tour'; }
    else if (ok) a.mode = 'tour';
    else if (Math.hypot(th.x - a.x, th.z - a.z) > th.r * 4.5 && agl > 70) a.mode = 'tour';
  }
  if (a.mode !== 'thermal' && a.mode !== 'spiral' && hd > 80 && (agl < 62 || clr < 34)) {
    let best = null, bd = 1e9, fb = null, fbA = -1e9;
    for (const th of pg.thermals) {
      if (th === a.lastTh) continue;
      if (th.top < a.y + 25) continue;                       // 顶还没我们高，盘了白盘
      const d = Math.hypot(th.x - a.x, th.z - a.z);
      if (_palClear(a.x, a.y, a.z, th.x, th.z) < 22) continue;   // 滑到柱边还得剩 22 m 净空，不然抓不住
      const topClr = _palClear(th.x, th.top - 22, th.z, wp.x, wp.z);   // 从柱顶直接滑到目标的净空
      if (topClr >= 40) { if (d < bd) { bd = d; best = th; } }
      else if (topClr > fbA) { fbA = topClr; fb = th; }
    }
    const pick = best || fb;
    if (pick) { a.mode = 'thermal'; a.th = pick; a.turnDir = (a.i % 2) ? 1 : -1; }
  }

  if (a.mode === 'thermal' && a.th) {
    const th = a.th;
    const d = Math.hypot(th.x - a.x, th.z - a.z);
    const yawC = Math.atan2(th.x - a.x, th.z - a.z);
    if (d > th.r * 0.40) steer = clamp(angDiff(yawC + a.turnDir * 0.85, a.yaw) * 1.7, -1, 1);
    else steer = a.turnDir;
    if (d > th.r * 1.5) tgtSp = 13.0;         // 赶去热气流时别慢吞吞的
    else if (d > th.r * 0.55) tgtSp = 9.2;
    else tgtSp = 7.4;             // 盘中速小 → 盘得更紧、更贴柱心，爬升更快
  } else if (a.mode === 'spiral') {
    steer = 0.9; tgtSp = 7.2;
    if (clr < 95 || agl < 80 || a.wpT > 16) { a.mode = 'tour'; a.wpT = 0; }
  } else {
    steer = clamp(angDiff(Math.atan2(dx, dz), a.yaw) * 1.7, -1, 1);
    if (clr > 175 && hd > 110 && Math.abs(steer) < 0.5) a.mode = 'spiral';
    else if (clr < 46) tgtSp = 10.8 + (a.def.spOff || 0);    // 净空紧：放慢保滑翔比
    else if (clr > 115) tgtSp = 13.4 + (a.def.spOff || 0);   // 余量足：加速赶路
    else tgtSp = 11.4 + (a.def.spOff || 0);
  }

  const spiral = a.mode === 'spiral';
  a.sp = damp(a.sp, tgtSp, 1.15, dt);
  const turnRate = 0.46 + (spiral ? 0.75 : 0);
  a.yaw = wrapA(a.yaw + steer * turnRate * dt);
  let sink = 0.55 + a.sp * a.sp * 0.0092 + Math.abs(steer) * 0.35;
  if (spiral) sink += 11.2;
  const lift = pgLiftAt(a.x, a.z, a.y);
  a.vy = lift - sink;
  a.steerS = damp(a.steerS, steer, 5, dt);
  a.x += Math.sin(a.yaw) * a.sp * dt;
  a.z += Math.cos(a.yaw) * a.sp * dt;
  a.y += a.vy * dt;
  const lim = WORLD - 130;
  a.x = clamp(a.x, -lim, lim); a.z = clamp(a.z, -lim, lim);
  if (a.y > ceil) { a.y = ceil; if (a.vy > 0) a.vy = 0; }
  const gy = terrainH(a.x, a.z);
  if (a.y <= gy + 1.3) { a.phase = 'landed'; a.t = 0; a.y = gy; a.sp = 0; a.vy = 0; a.steerS = 0; }
}

function _palSync(a, dt) {
  const t = G.time + a.i * 1.7;
  const flying = a.phase === 'fly';
  a.pitch = damp(a.pitch, flying ? clamp(Math.atan2(-a.vy, Math.max(2.5, a.sp)), -0.42, 0.62) * 0.62 : 0, 4.5, dt);
  a.roll = damp(a.roll, flying ? (a.mode === 'spiral' ? 0.85 : 0.42) * (a.steerS || 0) : 0, 4.5, dt);
  a.root.position.set(a.x, a.y, a.z);
  a.root.rotation.set(a.pitch, a.yaw, a.roll * 0.85);
  a.wing.visible = a.phase !== 'wait';     // 在台上排队时先不撑伞（4 张伞叠一起太乱），起跑才亮出来
  a.wing.position.y = 4.55 + Math.sin(t * 2.0) * 0.05 * (flying ? 1 : 0.4);
  a.wing.rotation.set(flying ? -a.pitch * 0.14 + Math.sin(t * 1.7) * 0.012 : 0, 0, flying ? -a.roll * 0.28 : Math.sin(t * 1.1) * 0.025);
}

function updatePals(dt) {
  if (!PALS.built || !W.pg) return;
  const active = G.started && G.sport === 'paraglide';
  if (PALS.g.visible !== active) PALS.g.visible = active;
  if (!active) return;
  const route = _palRoute();
  let flying = 0;
  for (const a of PALS.list) {
    if (!a.on) { a.root.visible = false; continue; }
    a.root.visible = true;
    _palStep(a, dt, route);
    _palSync(a, dt);
    if (a.phase === 'fly') flying++;
  }
  PALS.flying = flying;
  // 伞友闲聊（每 22~32 秒一句，跟着当前状态说）
  PALS.chatT -= dt;
  if (PALS.chatT <= 0 && flying > 0 && window.HUD) {
    PALS.chatT = 22 + Math.random() * 10;
    const a = PALS.list[(Math.random() * 4) | 0];
    if (a && a.on && a.phase === 'fly') {
      let msg;
      if (a.mode === 'thermal') msg = '前面那根蓝柱有热气流，跟我进去盘上去！';
      else if (a.mode === 'spiral') msg = '飞太高了，我先螺旋烧点高度～';
      else if (G.map === 'freefly' && W.free) {
        const rest = W.free.landmarks.length - W.free.found;
        msg = rest > 0 ? `还有 ${rest} 个金色光柱没找到，往那边飞！` : '整片雪山都被咱们点亮了，太爽了！';
      } else msg = '跟紧航线，前面就是环！';
      HUD.toast(`${a.def.ic} ${a.def.name}：${msg}`, '#bfe9ff');
    }
  }
}

/* ==================== 二、雪场陪滑小队 ==================== */
const BUDDIES = { list: [], g: null, built: false, welcomeT: 0, welcomed: false };

function initBuddies(scene) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const rides = ['board', 'ski', 'board', 'ski', 'board', 'ski', 'board', 'ski', 'board', 'ski'];
  for (let i = 0; i < 10; i++) {
    const ride = rides[i];
    const mesh = buildNpcMesh(ride, (i * 3 + 2) % OUTFITS.length);
    const root = new THREE.Group(); root.add(mesh); root.visible = false; g.add(root);
    const k = i % 5, row = (i / 5) | 0;
    const side = (k - 2) * 5.4 + (row ? 2.7 : -2.7);       // 左右 -10.8 ~ 10.8 m
    const ahead = row ? -(12 + k * 2.2) : (7 + k * 3.2);   // 前排在前方 7~20 m，后排在后 12~21 m
    BUDDIES.list.push({ i, ride, root, x: 0, z: 0, y: 0, yaw: 0, sp: 0, steer: 0, side, ahead, ph: i * 1.37, alive: false });
  }
  BUDDIES.g = g; BUDDIES.built = true;
}

function _buddyPlace(b, shift) {
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  b.x = P.x + fx * (b.ahead + (shift || 0)) + rx * b.side;
  b.z = P.z + fz * (b.ahead + (shift || 0)) + rz * b.side;
  b.y = terrainH(b.x, b.z);
  b.yaw = P.yaw;
  b.sp = clamp(P.speed || 0, 3, 60);
  b.steer = 0; b.alive = true;
}

function updateBuddies(dt) {
  if (!BUDDIES.built) return;
  const on = G.started && G.sport === 'snow';
  if (BUDDIES.g.visible !== on) {
    BUDDIES.g.visible = on;
    if (on) {
      for (const b of BUDDIES.list) { b.alive = false; b.root.visible = true; }
      if (!BUDDIES.welcomed) BUDDIES.welcomeT = 4.2;
    }
  }
  if (!on) return;
  if (BUDDIES.welcomeT > 0) {
    BUDDIES.welcomeT -= dt;
    if (BUDDIES.welcomeT <= 0 && !BUDDIES.welcomed && window.HUD) {
      BUDDIES.welcomed = true;
      HUD.toast('🎿 陪滑小队来啦：10 位雪友陪你一起冲坡！', '#bfe9ff');
    }
  }
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const pSp = P.speed || 0;
  const t = G.time;
  const lim = WORLD - 60;
  for (const b of BUDDIES.list) {
    const tx = P.x + fx * b.ahead + rx * b.side, tz = P.z + fz * b.ahead + rz * b.side;
    let dx = tx - b.x, dz = tz - b.z;
    const dist = Math.hypot(dx, dz);
    if (!b.alive || dist > 170) {
      _buddyPlace(b, dist > 170 ? (b.ahead > 0 ? -8 : 8) : 0);
      dx = tx - b.x; dz = tz - b.z;
    }
    const err = angDiff(Math.atan2(dx, dz), b.yaw);
    b.steer = damp(b.steer, clamp(err * 1.6, -1, 1), 7, dt);
    const spN = clamp(b.sp / 10, 0, 1);
    b.yaw = wrapA(b.yaw + b.steer * 2.1 * dt * (0.35 + 0.65 * spN));
    const vmax = Math.max(32, pSp * 1.12 + 6);                       // 玩家飙到 130 km/h 时雪友也跟得上
    let tsp = pSp + (dist > 4 ? Math.min(vmax - pSp, (dist - 4) * 0.9) : 0);
    if (P.lift || (P.crashT > 0)) tsp = 0;      // 玩家坐缆车 / 摔倒 → 雪友们也停下等
    b.sp = damp(b.sp, clamp(tsp, 0, vmax), 2.4, dt);
    b.x = clamp(b.x + Math.sin(b.yaw) * b.sp * dt, -lim, lim);
    b.z = clamp(b.z + Math.cos(b.yaw) * b.sp * dt, -lim, lim);
    const gy = terrainH(b.x, b.z);
    const gr = terrainGrad(b.x, b.z);
    const slope = gr[0] * Math.sin(b.yaw) + gr[1] * Math.cos(b.yaw);
    const bob = Math.sin(t * 2.3 + b.ph) * 0.03 * spN;
    b.root.position.set(b.x, gy - 0.02 + bob, b.z);
    b.root.rotation.order = 'YXZ';
    b.root.rotation.set(-Math.atan(slope) * 0.6, b.yaw, -b.steer * 0.36 * spN + Math.sin(t * 1.6 + b.ph) * 0.05 * spN);
  }
}