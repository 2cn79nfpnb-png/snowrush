/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 40 主循环 / 电影镜头 / 后期合成 / 分辨率自适应 / FPS / 输入
 *   v2.0：加载预热、标题英雄镜头、真实屏刷新率探测、动态分辨率、后期管线接入
 * ===================================================================== */

const CAM = { mode: 0, shake: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, orbit: 0, orbit0: 0, lookYaw: 0, lookPitch: 0, lookHold: 0 };
window.CAM = CAM;
// 顶层 const 不会自动挂到 window 上：新模块里的 if (window.W) / window.G / window.P 守卫需要显式导出
window.W = W; window.G = G; window.P = P;
const gFPS = {
  ema: 0, ms: 16.7, hz: 0, hzObsMax: 0, hzSamples: 0, hzLocked: false,
  bufW: 0, bufH: 0, fastCnt: 0, slowCnt: 0, lastHud: 0, frames: 0, t0: 0,
  warmup: 0,
};
const RES = { dyn: 1, pr: 1 };
// v3.5 性能守护：持续掉帧时自动逐级简化特效（草丛减半 → 阴影降 1024 → 关草丛/阴影），帧率回来再逐级恢复
const PERF = { guard: true, level: 0, slowT: 0, fastT: 0, shadowCap: -1, _init: false };
window.PERF = PERF;

/* 各画质档：基础像素比、阴影贴图边长、是否启用后期 */
function qualityProfile() {
  const cw = Math.max(1, window.innerWidth);
  const dpr = Math.min(window.devicePixelRatio || 1, 3.2);
  const at = window.ARM_TUNE;
  const armOn = !!(at && at.enabled && at.settings);
  let q = null;
  if (G.quality === '4k') q = { pr: clamp(3840 / cw, 0.8, 6.0), shadow: 4096, post: true, name: '4K 电影' };
  else if (G.quality === '2k') q = { pr: clamp(2560 / cw, 0.6, 3.2), shadow: 2048, post: true, name: '2K 极致' };
  else if (G.quality === '15k') q = { pr: clamp(1920 / cw, 0.55, 3.2), shadow: 2048, post: true, name: '1.5K 高清' };
  else if (G.quality === 'low') q = { pr: clamp(1280 / cw, 0.5, 2.2), shadow: 1024, post: true, name: '流畅' };   // v3.10：流畅档也走后期，至少保住 FXAA 抗锯齿（不再满屏锯齿）
  else if (G.quality === 'lite') return { pr: clamp(768 / cw, 0.28, 1.6), shadow: 0, post: false, name: '低配极简' };
  else if (G.quality === 'ink') return { pr: clamp(1152 / cw, 0.34, 1.8), shadow: 0, post: false, name: '墨水屏·黑白' };
  if (q) {
    // v3.10.2：手机上手动选 4K / 2K / 1.5K / 流畅 时，仍受 ARM 档位上限约束
    //（手机屏物理宽一般 1200~1400px，4K 属于超采样白烧 GPU；阴影 4096 也超出手机 GPU 的合理开销）
    if (armOn) {
      const s = at.settings;
      q.pr = Math.min(q.pr, s.prCap, s.widthCap / cw);
      q.shadow = Math.min(q.shadow, s.shadow);
    }
    return q;
  }
  // v3.6：识别到 ARM 芯片 / 手机 GPU 时，用 ARM 档位（高 / 中 / 省）——像素比、宽度上限、阴影、草丛、后处理各自收敛
  if (armOn) {
    const s = at.settings;
    const base = clamp(dpr, 1, s.prCap);
    return { pr: Math.min(base, s.widthCap / cw), shadow: s.shadow, post: true, name: '自动·ARM' + s.label };
  }
  // 没识别到 GPU（如隐私浏览器）/ 软件渲染：沿用 v3.5 的手机保守档（像素比上限 2.0、宽度上限 1920、阴影 1024），动态分辨率接管
  const mob = (navigator.maxTouchPoints > 0) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  const base = clamp(dpr, 1, mob ? 2.0 : 2.6);
  return { pr: Math.min(base, (mob ? 1920 : 2200) / cw), shadow: mob ? 1024 : 2048, post: true, name: '自动' };
}

function applyResolution() {
  if (!W.renderer) return;
  const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
  const q = qualityProfile();
  // v3.1：所有画质档都吃动态分辨率（RES.dyn 0.5~1）：设备扛不住时自动降内部渲染分辨率保帧率，而不是卡成幻灯片
  const pr = clamp(q.pr * RES.dyn, 0.4, 6.0);
  RES.pr = pr;
  W.renderer.setPixelRatio(pr);
  W.renderer.setSize(cw, ch, false);
  const bw = Math.max(2, Math.round(cw * pr)), bh = Math.max(2, Math.round(ch * pr));
  gFPS.bufW = bw; gFPS.bufH = bh;
  if (POST.ok) {
    POST.enabled = q.post;
    resizePost(bw, bh);
  }
  if (FG.ok) resizeFG(bw, bh);
  if (W.camera) { W.camera.aspect = cw / ch; W.camera.updateProjectionMatrix(); }
}

function applyShadowQuality() {
  if (!W.renderer || !W.sun) return;
  const q = qualityProfile();
  const sun = W.sun;
  let want = q.shadow;
  if (PERF.shadowCap >= 0) {
    if (PERF.shadowCap === 0) { sun.castShadow = false; return; }
    want = Math.min(want > 0 ? want : 2048, PERF.shadowCap);
  }
  if (want <= 0) { sun.castShadow = false; return; }
  sun.castShadow = true;
  const size = (W.renderer.capabilities.maxTextureSize || 2048) >= 4096 ? want : Math.min(1024, want);
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}

function applyQualityAssets() {
  const ink = G.quality === 'ink';
  const lite = G.quality === 'lite';
  const lowTex = lite || ink;   // 低清贴图：低配档 & 墨水屏档（减少细碎噪点）
  W.ink = ink;
  document.documentElement.classList.toggle('ink', ink);
  if (!ASSETS.ready || !W || !W.terrainU) return;
  const tu = W.terrainU;
  tu.uSnowMap.value = lowTex ? ASSETS.snowLow : ASSETS.snow;
  tu.uCliffMap.value = lowTex ? ASSETS.cliffLow : ASSETS.cliff;
  if (W.forestMat) {
    const pt = lowTex ? ASSETS.pineLow : ASSETS.pine;
    if (W.forestMat.map !== pt) {
      W.forestMat.map = pt; W.forestMat.needsUpdate = true;
      if (W.forestDepthMat) { W.forestDepthMat.map = pt; W.forestDepthMat.needsUpdate = true; }
    }
  }
  const fFactor = ink ? 0.55 : (lite ? 0.42 : 1);
  if (W.forestMeshes) W.forestMeshes.forEach(m => { if (m.userData && m.userData.fullCount) m.count = Math.max(1, Math.floor(m.userData.fullCount * fFactor)); });
  if (typeof PHYS !== 'undefined' && PHYS && PHYS.woodMat) {
    const wt = lowTex ? ASSETS.woodLow : ASSETS.wood;
    if (PHYS.woodMat.map !== wt) { PHYS.woodMat.map = wt; PHYS.woodMat.needsUpdate = true; }
  }
  W.lite = lite;
}
function perfApply() {
  const lv = PERF.level;
  const armS = (window.ARM_TUNE && ARM_TUNE.enabled) ? ARM_TUNE.settings : null;
  const base = armS ? armS.grassBase : 1;
  const grass = base * (lv <= 0 ? 1 : lv === 3 ? 0 : 0.5);
  if (window.setGrassCarpetPerfScale) setGrassCarpetPerfScale(grass);
  else if (typeof GRASS_CARPET !== 'undefined' && GRASS_CARPET.chunks) for (const im of GRASS_CARPET.chunks) im.count = Math.max(0, Math.floor(im.userData.per * grass));
  // 第 2 级：阴影贴图减半——桌面/大阴影从 2048 降到 1024；ARM 档位基础已是 1024，降到 512；第 3 级直接关阴影
  PERF.shadowCap = lv <= 0 ? -1 : lv === 1 ? -1 : lv === 2 ? (armS ? Math.max(512, Math.min(1024, Math.floor(armS.shadow / 2))) : 1024) : 0;
  applyShadowQuality();
  if (window.armShadowReset) armShadowReset();
}
window.perfGuardSet = function (lv) {
  const prev = PERF.level;
  PERF.level = clamp(lv, 0, 3); PERF.slowT = 0; PERF.fastT = 0;
  perfApply();
  if (G.started && window.HUD && HUD.toast) {
    if (PERF.level > prev && PERF.level > 0) HUD.toast(`⚙ 性能守护 ${PERF.level}/3：` + (PERF.level === 1 ? '草丛减半稳帧' : PERF.level === 2 ? ('阴影降到 ' + (PERF.shadowCap > 0 ? PERF.shadowCap : 1024)) : '关闭草丛与阴影保流畅'), '#9be6ff');
    else if (PERF.level < prev && PERF.level === 0) HUD.toast('⚙ 性能守护：帧率够了，画面恢复', '#7dffb0');
  }
  return PERF.level;
};
function onQualityChanged() {
  RES.dyn = 1; gFPS.fastCnt = 0; gFPS.slowCnt = 0;
  PERF.level = 0; PERF.slowT = 0; PERF.fastT = 0; PERF.shadowCap = -1;   // 手动换画质：性能守护重新开始
  if (window.setGrassCarpetPerfScale) setGrassCarpetPerfScale(1);
  perfApply();   // 草丛基础密度（ARM 档位）+ 阴影上限统一在这里落
  if (window.armTunePostParams) armTunePostParams();
  // 墨水屏档默认限 60 帧（适配 60Hz 高刷墨水屏，又不会空耗电）；离开时还原
  if (G.quality === 'ink' && !G.maxFPS) { G.maxFPS = 60; G._inkCap = true; }
  else if (G._inkCap && G.quality !== 'ink') { G.maxFPS = 0; G._inkCap = false; }
  applyQualityAssets();
  applyShadowQuality();
  applyResolution();
}

function toggleCamera() {
  CAM.mode = 1 - CAM.mode;
  if (window.HUD) HUD.toast(CAM.mode ? '🎥 第一人称' : '🎥 第三人称', '#9be6ff');
}

/* ---------------- 相机（第三人称更贴近骑手，速度感更强） ---------------- */
function updateCamera(dt) {
  const R = RIDES[G.ride];
  // 第二摇杆视角：按住拖动时保持偏移，松手约 1.4 秒后缓慢回正
  if (CAM.lookHold > 0) CAM.lookHold -= dt; else { CAM.lookYaw = damp(CAM.lookYaw, 0, 2.0, dt); CAM.lookPitch = damp(CAM.lookPitch, 0, 2.0, dt); }
  CAM.lookYaw = clamp(CAM.lookYaw, -3.0, 3.0); CAM.lookPitch = clamp(CAM.lookPitch, -0.38, 0.92);
  const dx = Math.sin(P.yaw), dz = Math.cos(P.yaw);
  const vdx = Math.sin(P.yaw + CAM.lookYaw), vdz = Math.cos(P.yaw + CAM.lookYaw);
  const pitch = CAM.lookPitch;
  let tx, ty, tz, lx, ly, lz, fovT;
  if (P.lift) {
    const dist = 9.5, h = 4.6;
    tx = P.x - dx * dist; tz = P.z - dz * dist; ty = P.y + h;
    lx = P.x + dx * 6; ly = P.y + 1.5; lz = P.z + dz * 6;
    fovT = 60;
  } else if (CAM.mode === 1) {
    ty = P.y + (G.ride === 'moto' ? 2.35 : 1.78);
    tx = P.x + dx * 0.35; tz = P.z + dz * 0.35;
    lx = P.x + vdx * 12; ly = P.y + 1.4 - (P.tuckVis * 0.25) + P.flipAngle * 0.5 + Math.sin(pitch) * 11; lz = P.z + vdz * 12;
    fovT = 74 + clamp(P.speed, 0, 50) * 0.5;
  } else {
    const dist = 4.7 + Math.min(P.speed, 55) * 0.05 + (G.ride === 'moto' ? 3.1 : 0) + P.tuckVis * 0.8;
    const height = 2.15 + (G.ride === 'moto' ? 1.45 : 0) + (G.ride === 'sled' ? -0.25 : 0) - P.tuckVis * 0.32;
    const cosp = Math.cos(pitch);
    tx = P.x - vdx * dist * cosp - P.vx * 0.055; tz = P.z - vdz * dist * cosp - P.vz * 0.055;
    ty = P.y + height + Math.sin(pitch) * dist * 0.95;
    lx = P.x + dx * 4.6; ly = P.y + 1.45; lz = P.z + dz * 4.6;
    fovT = 64 + clamp(P.speed, 0, 55) * 0.42 + (P.boostT > 0 ? 5 : 0);
  }
  if (CAM.mode === 1 && !P.lift) {
    CAM.pos.x = tx; CAM.pos.y = ty; CAM.pos.z = tz;
  } else {
    const lam = P.crashT > 0 ? 3.2 : 6.4;
    CAM.pos.x = damp(CAM.pos.x, tx, lam, dt);
    CAM.pos.y = damp(CAM.pos.y, ty, lam * 1.15, dt);
    CAM.pos.z = damp(CAM.pos.z, tz, lam, dt);
  }
  const th = terrainH(CAM.pos.x, CAM.pos.z) + 1.25;
  if (CAM.pos.y < th) CAM.pos.y = th;
  const ll = P.crashT > 0 ? 5 : 11;
  CAM.look.x = damp(CAM.look.x, lx, ll, dt);
  CAM.look.y = damp(CAM.look.y, ly, ll, dt);
  CAM.look.z = damp(CAM.look.z, lz, ll, dt);
  CAM.fov = damp(CAM.fov, fovT, 4, dt);
}

function applyCamera() {
  const cam = W.camera;
  cam.position.copy(CAM.pos);
  if (CAM.shake > 0.001) {
    const s = CAM.shake;
    cam.position.x += (Math.random() - 0.5) * s;
    cam.position.y += (Math.random() - 0.5) * s * 0.7;
    cam.position.z += (Math.random() - 0.5) * s;
  }
  cam.lookAt(CAM.look.x, CAM.look.y, CAM.look.z);
  if (Math.abs(cam.fov - CAM.fov) > 0.05) { cam.fov = CAM.fov; cam.updateProjectionMatrix(); }
}

/* Android 返回键：游戏中打开暂停菜单 */
window.__handleBack = function () {
  if (G.started && !G.paused) { HUD.openPause(); return true; }
  if (G.paused) { HUD.closePause(); return true; }
  return false;
};

/* ---------------- 标题画面：英雄机位（低机位慢摇 + 雪山远景） ---------------- */
function setupTitleState() {
  CAM.orbit = 0;
  CAM.shake = 0;
  if (P.model) {
    P.model.root.visible = true;
    P.model.root.position.set(P.x, P.y, P.z);
    P.model.root.rotation.set(0, P.yaw, 0);
    P.model.body.rotation.set(0, 0, 0);
    P.model.body.position.set(0, 0, 0);
  }
  if (window.resetTrack) resetTrack();
  // 立刻把相机摆到位，避免第一帧从旧机位飞入
  const a = P.yaw + Math.PI + 0.60;
  CAM.pos.set(P.x + Math.sin(a) * 7.4, P.y + 2.5, P.z + Math.cos(a) * 7.4);
  CAM.look.set(P.x + Math.sin(P.yaw) * 5.0, P.y + 1.5, P.z + Math.cos(P.yaw) * 5.0);
  CAM.fov = 52;
}

function updateTitleScene(dt) {
  G.time += dt;
  CAM.orbit += dt * 0.16;
  // 机位：在骑手侧后方 3/4 处缓慢摇移；骑手略微压低重心，雪山在身后展开
  const pgTitle = G.sport === 'paraglide';
  const a = P.yaw + Math.PI + 0.60 + Math.sin(CAM.orbit * 0.55) * 0.42;
  const r = (pgTitle ? 11.0 : 7.1) + Math.sin(CAM.orbit * 0.4) * 0.9;
  let cx = P.x + Math.sin(a) * r, cz = P.z + Math.cos(a) * r;
  let cy = P.y + (pgTitle ? 3.4 : 2.15) + Math.sin(CAM.orbit * 0.8) * 0.22;
  const th = terrainH(cx, cz) + 1.15;
  if (cy < th) cy = th;
  CAM.pos.set(cx, cy, cz);
  // 取景偏右：让骑手落在画面左侧三分之一，右侧留给选单
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  CAM.look.set(P.x + fx * 5.2 - fz * 4.3, P.y + (pgTitle ? 2.7 : 2.15) + Math.sin(CAM.orbit * 0.6) * 0.06, P.z + fz * 5.2 + fx * 4.3);
  CAM.fov = 52;
  CAM.shake = 0;
  if (!W.fill) { W.fill = new THREE.DirectionalLight(0xfff2e0, 0.0); W.scene.add(W.fill); }
  W.fill.intensity = 0.62;
  W.fill.position.set(cx * 0.4 + P.x * 0.6 - Math.sin(a) * 2.5, cy + 2.4, cz * 0.4 + P.z * 0.6 - Math.cos(a) * 2.5);
  W.fill.target.position.set(P.x, P.y + 1, P.z); W.fill.target.updateMatrixWorld();
  if (P.model) {
    P.model.root.visible = true;
    if (pgTitle && typeof syncParaglideModel === 'function') {
      syncParaglideModel(dt, true);
    } else {
      P.model.root.position.set(P.x, P.y, P.z);
      P.model.root.rotation.set(0, P.yaw, 0);
      P.model.lean.rotation.set(0, 0, Math.sin(G.time * 0.8) * 0.025);
      poseRider(P.model, dt, { ride: G.ride, steer: Math.sin(G.time * 0.5) * 0.15, tuckVis: 0.26, grab: false, charging: false, grounded: true, braking: false, air: false });
    }
  }
}

/* ---------------- 启动游戏 ---------------- */
function startGame() {
  if (G.started) return;
  if (W.fill) W.fill.intensity = 0;
  G.started = true; G.paused = false;
  document.body.classList.add('playing');
  $id('start').classList.add('hidden');
  $id('advBox').classList.remove('open');
  $id('hud').classList.remove('hidden');
  G.score = 0; G.combo = 0; G.comboTimer = 0; P.topSpeed = 0; P.dist = 0;
  if (window.placeForSport) placeForSport(); else placePlayer(G.spawnAt);
  rebuildRiderModel(true);
  if (window.applySportVisual) applySportVisual();
  if (P.model) P.model.root.visible = true;
  HUD.onRideChanged();
  CAM.pos.set(P.x - Math.sin(P.yaw) * 6.5, P.y + 3.0, P.z - Math.cos(P.yaw) * 6.5);
  CAM.look.set(P.x + Math.sin(P.yaw) * 4.5, P.y + 1.45, P.z + Math.cos(P.yaw) * 4.5);
  CAM.fov = 64; CAM.mode = 0;
  initAudio(); audioResume();
  // 开始探测屏幕刷新率（忽略刚进入游戏时的着色器/纹理预热帧）
  gFPS.warmup = 1.2; gFPS.hzObsMax = 0; gFPS.hzSamples = 0; gFPS.hzLocked = false; gFPS.hz = 0;
  gFPS.ema = 0; gFPS.t0 = 0; gFPS.frames = 0; gFPS.fastCnt = 0; gFPS.slowCnt = 0;
  HUD.toast(IS_TOUCH ? '❄ 左半屏拖动开始滑行 · 右下大按钮起跳' : '❄ 欢迎来到极限运动模拟器！暂停菜单里可以接挑战任务', '#9be6ff');
}

/* ---------------- 雪晶自由收集 ---------------- */
function checkFreeCrystals() {
  if (MIS.id === 'treasure') return;
  for (const c of W.crystals) {
    if (c.got) continue;
    if (Math.hypot(P.x - c.x, P.z - c.z) < 4.2 && Math.abs(P.y - c.y) < 6.5) {
      c.got = true; c.g.visible = false;
      G.score += 100; sfxDing(900, 0.28);
      spawnSpray(c.x, c.y - 1, c.z, 0, 2.5, 0, 18);
      HUD.toast('❄ 发现雪晶 +100', '#4de8ff');
    }
  }
}

/* ---------------- FPS 测量 + 屏刷新率探测 + 动态分辨率 ---------------- */
function measureFPS(now, dtPres, isReal, dtReal) {
  // 逐帧瞬时 EMA（用于面板显示，响应更快）——按“呈屏节拍”算（开了帧生成后就是显示帧率）
  const inst = 1 / Math.max(dtPres, 0.0005);
  gFPS.ema = gFPS.ema > 0 ? lerp(gFPS.ema, inst, 0.08) : inst;
  gFPS.ms = 1000 / Math.max(gFPS.ema, 1);
  if (isReal && dtReal) gFPS.realMs = gFPS.realMs > 0 ? lerp(gFPS.realMs, dtReal * 1000, 0.12) : dtReal * 1000;
  if (!gFPS.t0) { gFPS.t0 = now; gFPS.frames = 0; gFPS.realWin = 0; gFPS.genWin = 0; }
  gFPS.frames++;
  if (isReal) gFPS.realWin++; else gFPS.genWin++;
  const el = (now - gFPS.t0) / 1000;
  if (el >= 0.5) {
    const fps = gFPS.frames / el;
    gFPS.realFps = gFPS.realWin / el; gFPS.genFps = gFPS.genWin / el;
    gFPS.frames = 0; gFPS.realWin = 0; gFPS.genWin = 0; gFPS.t0 = now;
    if (G.started) {
      if (gFPS.warmup > 0) gFPS.warmup -= el;
      else if (!gFPS.hzLocked) {
        // 热身结束后连续 5 个 0.5s 窗口里取可达到的最大帧率 → 映射屏幕刷新率
        gFPS.hzObsMax = Math.max(gFPS.hzObsMax, fps); gFPS.hzSamples++;
        if (gFPS.hzSamples >= 5) {
          const cands = [60, 90, 120, 144, 240];
          let best = 60;
          for (const c of cands) if (gFPS.hzObsMax >= c * 0.90) best = c;
          gFPS.hz = best; gFPS.hzLocked = true;
        }
      }
    }
    // 动态分辨率：保帧率（所有画质档都生效；开了帧生成时慢帧门限收紧到 93%，真实帧得有富余才敢升回去）
    if (G.started && !G.paused && gFPS.warmup <= 0) {
      const target = G.maxFPS || gFPS.hz || 60;
      const fgOn = G.fg.on && FG.hasPrev && G.quality !== 'ink';
      if (fps < target * (fgOn ? 0.93 : 0.86)) {
        gFPS.slowCnt++; gFPS.fastCnt = 0;
        // 墨水屏档优先保证「看得清」：内部渲染分辨率最低只降到 74%，不再糊成马赛克
        const dynMin = G.quality === 'ink' ? 0.74 : 0.62;   // v3.10：动态分辨率下限 0.5→0.62，避免掉帧时糊成马赛克
        if (gFPS.slowCnt >= 2 && RES.dyn > dynMin) { RES.dyn = Math.max(dynMin, RES.dyn * 0.86); gFPS.slowCnt = 0; applyResolution(); }
      } else if (fps > target * 0.975 && (!fgOn || gFPS.realFps > (target / (G.fg.mul || 2)) * 1.12)) {
        gFPS.fastCnt++; gFPS.slowCnt = 0;
        if (gFPS.fastCnt >= 5 && RES.dyn < 1) { RES.dyn = Math.min(1, RES.dyn * 1.05); gFPS.fastCnt = 0; applyResolution(); }
      } else { gFPS.fastCnt = 0; gFPS.slowCnt = 0; }
      // v3.5 性能守护：连续 2 秒低于目标帧率 78% → 自动降一级特效；连续 8 秒高于 93% → 回升一级
      if (PERF.guard) {
        if (fps < target * 0.78) { PERF.slowT += el; PERF.fastT = 0; }
        else if (fps > target * 0.93) { PERF.fastT += el; PERF.slowT = Math.max(0, PERF.slowT - el * 0.5); }
        if (PERF.slowT >= 2.0 && PERF.level < 3) { PERF.slowT = 0; window.perfGuardSet(PERF.level + 1); }
        else if (PERF.fastT >= 8.0 && PERF.level > 0) { PERF.fastT = 0; window.perfGuardSet(PERF.level - 1); }
        if (PERF.slowT > 6) PERF.slowT = 6; if (PERF.fastT > 12) PERF.fastT = 12;
      }
    }
  }
  if (G.showFPS && now - gFPS.lastHud > 220) {
    gFPS.lastHud = now;
    let extra = (G.quality === 'auto' ? ((window.ARM_TUNE && ARM_TUNE.enabled) ? '自动·ARM' + ARM_TUNE.settings.label : '自动') : QUAL_NAMES[G.quality]) + (RES.dyn < 0.985 ? ` · 动态${Math.round(RES.dyn * 100)}%` : '');
    if (G.fg.on && FG.hasPrev) extra = `🎞 帧生成${G.fg.mul}× 实${Math.round(gFPS.realFps)}+成${Math.round(gFPS.genFps)} · ` + extra;
    HUD.updateFPS(gFPS.ema || 60, gFPS.ms, gFPS.bufW, gFPS.bufH, gFPS.hz, RES.pr, extra);
  }
}

/* ---------------- 主循环 ---------------- */
let _lastT = 0, _lastRender = 0, _lastSim = 0, _lastPres = 0, _booted = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (!_lastT) { _lastT = now; _lastRender = now; _lastSim = now; _lastPres = now; return; }
  // 帧率上限
  if (G.maxFPS > 0 && now - _lastRender < (1000 / G.maxFPS) - 1.2) return;

  // 帧生成：两个真实帧之间（显示节拍 / mul）的节拍 → 只合成中间帧，不跑物理、不渲染场景
  const fgBase = G.fg.on && FG.ok && FG.rt[0] && G.started && !G.paused && G.quality !== 'ink';   // 这一帧该走 FG 双缓冲管线（墨水屏档不走帧生成）
  if (fgBase && FG.hasPrev) {
    const mul = G.fg.mul || 2;
    const period = (1000 / (G.maxFPS || gFPS.hz || 60)) * mul;
    const since = now - FG.tReal;
    if (since < period - 2.5) {
      FG.generate(clamp(since / period, 0.02, 0.98));
      measureFPS(now, (now - _lastPres) / 1000, false, 0);
      _lastPres = now; _lastRender = now; _lastT = now;
      return;
    }
  }

  // —— 真实帧：跑一次完整的模拟 + 场景渲染 ——
  let dt = (now - _lastSim) / 1000;
  const dtMax = fgBase ? 0.05 * (G.fg.mul || 2) + 0.012 : 0.05;
  if (dt > dtMax) dt = dtMax;
  if (dt < 0.0005) dt = 0.0005;
  const wasFg = fgBase;
  _lastRender = now; _lastT = now; _lastSim = now;
  const presDt = now - _lastPres; _lastPres = now;

  if (!G.started) {
    updateTitleScene(dt);
    updatePhysics(dt, false);
    updateWorld(dt, CAM.pos, G.time);
    updateSunFollow(P.x, P.y, P.z);
    applyCamera();
    measureFPS(now, dt, true, dt);
    renderPost(W.scene, W.camera, G.time, dt);
    return;
  }
  if (!G.paused) {
    G.time += dt;
    const steps = dt > 0.026 ? 2 : 1;
    if (G.sport === 'snow') {
      for (let i = 0; i < steps; i++) updatePlayer(dt / steps);
      updateNPCs(dt);
      updatePhysics(dt, true);
      if (window.MIS) HUD.tickMission(dt);
      checkFreeCrystals();
      updateCamera(dt);
    } else {
      for (let i = 0; i < steps; i++) updateSport(dt / steps);
      updateSportCamera(dt);
    }
    if (CAM.shake > 0) CAM.shake = Math.max(0, CAM.shake - dt * 2.2);
    // 贴地接触暗部（真实阴影之外的微弱补充）
    if (W.shadow && G.sport === 'snow') {
      const gy = terrainH(P.x, P.z) + rampExtra(P.x, P.z);
      const air = Math.max(0, P.y - gy);
      W.shadow.position.set(P.x, gy + 0.08, P.z);
      const r = RIDES[G.ride].radius * 1.25 * (1 + air * 0.05);
      W.shadow.scale.set(r, 1, r);
    }
    HUD.update(dt);
    audioUpdate(dt);
    if (window.updateMP) { try { updateMP(dt); } catch (e) { } }
  }
  updateWorld(dt, CAM.pos, G.time);
  // 太阳阴影相机跟随：以骑手前方地面为焦点
  const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16;
  updateSunFollow(fx, terrainH(fx, fz), fz);
  applyCamera();
  measureFPS(now, presDt / 1000, true, dt);
  if (wasFg) {
    // 渲染到 FG 目标 RT → 拷贝呈屏 → 换页（下一拍开始合成中间帧）
    renderPost(W.scene, W.camera, G.time, dt, FG.target());
    FG.commit(W.camera, now);
    FG.real++;
  } else {
    if (FG.hasPrev) FG.hasPrev = false;   // 暂停 / 标题页 / 切图：作废上一对帧，免得恢复后拿旧帧插值出重影
    renderPost(W.scene, W.camera, G.time, dt);
  }
}

/* ---------------- 键盘输入 ---------------- */
function bindKeyboard() {
  const down = e => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') e.preventDefault();
    if (e.repeat) return;
    if (k === 'Escape' || k === 'p') {
      if (G.started) { if (G.paused) HUD.closePause(); else HUD.openPause(); }
      return;
    }
    if (!G.started) { if (k === 'Enter') startGame(); return; }
    if (G.paused) return;
    switch (k) {
      case 'a': case 'ArrowLeft': KEYS.left = true; break;
      case 'd': case 'ArrowRight': KEYS.right = true; break;
      case 'w': case 'ArrowUp': KEYS.tuck = true; break;
      case 's': case 'ArrowDown': KEYS.brake = true; break;
      case ' ': KEYS.jump = true; P.jumpBufT = 0.35; audioResume(); break;
      case 'Shift': KEYS.boost = true; break;
      case 'c': KEYS.grab = true; break;
      case 'q': doSpin(-1); break;
      case 'e': if (G.sport === 'foot' && window.survQuickEat) survQuickEat(); else doSpin(1); break;
      case 'z': doFlip(1); break;
      case 'x': doFlip(-1); break;
      case 'b': if (G.sport === 'foot') { if (window.toggleBag) toggleBag(); } else doBoardFlip(); break;
      case 'f': interactAction(); break;
      case 'v': toggleCamera(); break;
      case 't': applyTimeOfDay(G.timeOfDay + 1); HUD.onRideChanged(); HUD.toast('🕐 ' + TOD[G.timeOfDay].name, '#9be6ff'); break;
      case 'y': G.weather = (G.weather + 1) % 3; HUD.onRideChanged(); HUD.toast(['🌤 放晴', '🌨 小雪', '❄️ 大雪'][G.weather], '#9be6ff'); break;
      case 'r': if (G.sport !== 'snow' && window.placeForSport) { placeForSport(); applySportVisual(); } else placePlayer(G.spawnAt); HUD.toast('↩ 回到出生点', '#9be6ff'); break;
      case 'm': G.soundOn = !G.soundOn; HUD.toast(G.soundOn ? '🔊 声音开' : '🔇 静音', '#9be6ff'); break;
    }
  };
  const up = e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    switch (k) {
      case 'a': case 'ArrowLeft': KEYS.left = false; break;
      case 'd': case 'ArrowRight': KEYS.right = false; break;
      case 'w': case 'ArrowUp': KEYS.tuck = false; break;
      case 's': case 'ArrowDown': KEYS.brake = false; break;
      case ' ': KEYS.jump = false; break;
      case 'Shift': KEYS.boost = false; break;
      case 'c': KEYS.grab = false; break;
    }
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => {
    for (const k in KEYS) KEYS[k] = false;
    TOUCH.left = TOUCH.right = TOUCH.jump = TOUCH.brake = TOUCH.tuck = TOUCH.grab = false; TOUCH.steerAnalog = 0;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.started && !G.paused) { HUD.openPause(); }
  });
}

/* ---------------- 窗口尺寸 ---------------- */
function bindResize() {
  window.addEventListener('resize', () => { applyResolution(); });
  window.addEventListener('orientationchange', () => { setTimeout(() => applyResolution(), 250); });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
}

/* ---------------- 启动（分步加载 + 着色器预热 + 电影标题镜头） ---------------- */
const _raf = () => new Promise(r => requestAnimationFrame(() => r()));
const _wait = ms => new Promise(r => setTimeout(r, ms));
async function boot() {
  if (_booted) return; _booted = true;
  try { if (window.armTuneBoot) armTuneBoot(); } catch (e) { }
  const setL = (p, t) => { $id('loaderFill').style.width = p + '%'; if (t !== undefined) $id('loaderTxt').textContent = t; };
  // 画质：记住用户手动选择；没选过时，低性能设备（内存<=3GB 或 核心<=4）自动进低配档
  try {
    const saved = localStorage.getItem('snowrush_qual_v1');
    if (saved && QUAL_NAMES[saved]) G.quality = saved;
    else if (G.quality === 'auto') {
      const ua = navigator.userAgent || '';
      if (/e-?ink|onyx|boox|hanvon|inkos/i.test(ua)) G.quality = 'ink';
      else {
        const dm = navigator.deviceMemory || 0, hc = navigator.hardwareConcurrency || 8;
        const at = window.ARM_TUNE;
        const appleOK = !!(at && at.mobile && (at.gpuVendor === 'apple' || at.isIOS));   // v3.10.1：Apple GPU / iOS 不参与"核心数少=弱机"的判定（iOS 只报性能核数）
        const weak = (dm > 0 && dm <= 3) || (!appleOK && hc <= 4) || (at && at.mobile && !appleOK && (at.lowRam || (at.cores > 0 && at.cores <= 4) || (at.ramGB > 0 && at.ramGB <= 3)));
        if (weak) G.quality = 'lite';
      }
    }
  } catch (e) { }
  try {
    const fgs = localStorage.getItem('snowrush_fg_v1');
    if (fgs === '2' || fgs === '3') { G.fg.on = true; G.fg.mul = +fgs; }
  } catch (e) { }
  try { if (localStorage.getItem('snowrush_guard_v1') === '0') PERF.guard = false; } catch (e) { }
  try { if (localStorage.getItem('snowrush_anime_v1') === '0') G.anime = false; } catch (e) { }
  if (G.quality === 'ink' && !G.maxFPS) { G.maxFPS = 60; G._inkCap = true; }
  try {
    setL(5, '正在准备渲染器…'); await _raf(); await _raf(); await _wait(20);
    setL(10, '正在解码高清写实贴图（雪地 / 雪岩 / 原木 / 雪杉）…'); await _raf(); await _wait(10);
    await preloadAssets();
    setL(30, '正在生成雪山地形与森林…'); await _raf(); await _wait(10);
    initWorld($id('gl'));
    setL(52, '地形与雪山就绪，生成后期管线…'); await _raf(); await _wait(16);
    initPost();
    initFG();
    setL(64, '布置缆车、小镇、物理道具与滑手…'); await _raf(); await _wait(16);
    initTrack(W.scene);
    initNPCs(W.scene);
    if (window.buildFreeflyZone) buildFreeflyZone(W.scene);
    initPhysics(W.scene);
    if (window.ensureBiome) ensureBiome('snow');
    applyQualityAssets();
    rebuildRiderModel(true);
    placePlayer(G.spawnAt);
    HUD.init();
    if (window.mpInitUI) { try { mpInitUI(); } catch (e) { console.warn('mpInitUI', e); } }
    bindKeyboard();
    bindResize();
    applyShadowQuality();
    applyResolution();
    setL(78, '编译着色器与预热首帧…'); await _raf(); await _wait(16);
    setupTitleState();
    applyCamera();
    try { W.renderer.compile(W.scene, W.camera); } catch (e) { }
    updateWorld(0.016, CAM.pos, 0);
    updateSunFollow(P.x, P.y, P.z);
    renderPost(W.scene, W.camera, 0, 0.016); await _raf();
    renderPost(W.scene, W.camera, 0.016, 0.016); await _raf();
    setL(100, '进入雪境'); await _wait(160);
    const ld = $id('loader');
    ld.classList.add('out');
    setTimeout(() => { if (ld) ld.style.display = 'none'; }, 700);
    $id('start').classList.remove('hidden');
    $id('hud').classList.add('hidden');
    _lastT = 0; _lastRender = 0;
    requestAnimationFrame(frame);
  } catch (err) {
    const lt = $id('loaderTxt');
    if (lt) { lt.style.color = '#ff8a7a'; lt.textContent = '启动失败：' + (err && err.message ? err.message : err); }
    try { console.error('[XtremeSim boot]', err); } catch (e) { }
  }
}
window.addEventListener('error', (ev) => {
  try { console.error('[XtremeSim error]', ev.message, ev.filename, ev.lineno); } catch (e) { }
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();