import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(400);
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k')); await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(800);

// 1) 标题页（5 张地图，选中自由飞行）
await pg.evaluate(() => chooseMap('freefly'));
await pg.waitForTimeout(1600);
await pg.screenshot({ path: ROOT + '/shots/v20_title.png' });
console.log('title shot');

// 2) 自由飞行：4 位伞友在热气流里盘旋 / 出柱滑翔，玩家跟在后面
await pg.tap('#btnStart'); await pg.waitForTimeout(500);
const S1 = await pg.evaluate(() => {
  G.paused = true;
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 150; i++) updatePals(dt);
  // 玩家放到阿雪后面 16 m、稍高一点，视角对着她前方
  const a = PALS.list[0];
  P.x = a.x - Math.sin(a.yaw) * 17 - Math.cos(a.yaw) * 4; P.z = a.z - Math.cos(a.yaw) * 17 + Math.sin(a.yaw) * 4; P.y = a.y + 2.5;
  P.yaw = a.yaw + 0.05; P.pgPhase = 'fly'; P.pgFlyT = 5; P.pgSpeed = a.sp; P.vy = a.vy; P.pgPitch = 0.08; P.pgRoll = a.steerS * 0.5;
  for (let i = 0; i < 90; i++) updateSportCamera(1 / 30);
  HUD._slowT = 0; HUD.update(0.016);
  return { ax: +a.x.toFixed(0), ay: +a.y.toFixed(0), az: +a.z.toFixed(0), amode: a.mode, asp: +a.sp.toFixed(1), pts: PALS.list.map(q => Math.round(Math.hypot(q.x - P.x, q.z - P.z))) };
});
console.log('S1', JSON.stringify(S1));
await pg.waitForTimeout(1700); await pg.evaluate(() => { HUD._slowT = 0; HUD.update(0.016); }); await pg.waitForTimeout(1000);
await pg.screenshot({ path: ROOT + '/shots/v20_freefly_pals.png' });

// 3) 自由飞行：贴着金色地标光环飞过去（地标 + 光柱 + 远山）
const S2 = await pg.evaluate(() => {
  const dt = 1 / 60; const lm = W.free.landmarks[4];       // 西岭索道站
  P.x = lm.x + 70; P.z = lm.z + 95; P.y = lm.y + 14; P.yaw = Math.atan2(lm.x - P.x, lm.z - P.z); P.pgSpeed = 11.4; P.vy = -1;
  CAM.lookYaw = 0.0; CAM.lookPitch = 0.1; CAM.lookHold = 999;
  for (let i = 0; i < 60 * 5; i++) { updateParaglide(dt); updatePals(dt); updateSportCamera(dt); }
  HUD._slowT = 0; HUD.update(0.016);
  return { y: +P.y.toFixed(0), lm: P.pgLm || 0, alt: document.getElementById('altTxt').textContent };
});
console.log('S2', JSON.stringify(S2));
await pg.waitForTimeout(1500); await pg.evaluate(() => { HUD._slowT = 0; HUD.update(0.016); }); await pg.waitForTimeout(900);
await pg.screenshot({ path: ROOT + '/shots/v20_freefly_lm.png' });

// 4) 帧生成：手动驱动真帧 A → 真帧 B → 中间帧（p=0.5）上屏 + 帧率面板「🎞 帧生成2× 实30+成60」
const S3 = await pg.evaluate(() => {
  G.paused = true; window.__rp = renderPost; window.renderPost = () => { };
  const rp = window.__rp; const dt = 1 / 60;
  setFrameGen(2);
  const real = (t) => { updateSport(dt); updateSportCamera(dt); updateWorld(dt, CAM.pos, G.time); applyCamera(); rp(W.scene, W.camera, G.time, dt, FG.target()); FG.commit(W.camera, t); FG.real++; };
  P.jumpBufT = 0.2;
  for (let i = 0; i < 25; i++) { updateSport(dt); updateSportCamera(dt); }
  real(1000);
  for (let i = 0; i < 3; i++) { updateSport(dt); updateSportCamera(dt); }
  real(2000);
  FG.generate(0.5);
  // 面板数据：30 真帧 + 60 生成帧 / 秒
  G.showFPS = true; const fp = document.getElementById('fpsPanel'); if (fp) fp.style.display = '';
  gFPS.t0 = 0; gFPS.frames = 0; gFPS.realWin = 0; gFPS.genWin = 0;
  let t = performance.now();
  for (let i = 0; i < 90; i++) { t += 11.1; measureFPS(t, 0.0111, i % 3 === 0, i % 3 === 0 ? 0.0333 : 0); }
  return { realFps: +gFPS.realFps.toFixed(1), genFps: +gFPS.genFps.toFixed(1), panel: fp ? fp.textContent.replace(/\s+/g, ' ').slice(0, 200) : 'NO_PANEL' };
});
console.log('S3', JSON.stringify(S3));
await pg.waitForTimeout(500);
await pg.screenshot({ path: ROOT + '/shots/v20_fg_panel.png' });

console.log('ERRS', errs.join(' | ') || 'none');
await b.close();
