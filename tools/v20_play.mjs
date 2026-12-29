import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(400);
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k')); await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(700);
await pg.evaluate(() => chooseMap('freefly'));
await pg.tap('#btnStart'); await pg.waitForTimeout(500);

// 玩家自动驾驶：先飞进起飞台东南的 T1 热气流盘升到 830 m，再滑向 1 号地标「云顶索道站」穿环发现
const R1 = await pg.evaluate(() => {
  G.paused = true;
  const log = []; const dt = 1 / 60; let t = 0;
  const th = W.free.thermals[0], lm = W.free.landmarks[0];
  let phase = 'climb', minD = 1e9, discT = -1;
  P.jumpBufT = 0.2;
  const clip = (v, a, b) => Math.max(a, Math.min(b, v));
  for (let i = 0; i < 60 * 260; i++) {
    TOUCH.steerAnalog = 0; TOUCH.boost = false; TOUCH.grab = false;
    if (phase === 'climb') {
      const dx = th.x - P.x, dz = th.z - P.z, d = Math.hypot(dx, dz);
      if (P.pgPhase === 'fly' && d < th.r * 0.55 && P.y < 830) {
        // 盘热气流：压杆 0.6（不触发螺旋）+ 双刹 → 7.2 m/s 小半径转圈，柱心满升力
        TOUCH.grab = true; TOUCH.steerAnalog = -0.60;
      } else {
        const err = angDiff(Math.atan2(dx, dz), P.yaw);
        TOUCH.steerAnalog = -clip(err * 2.2, -1, 1);
      }
      if (P.pgPhase === 'fly' && P.y >= 830) { phase = 'glide'; log.push(`${t.toFixed(1)}s 盘到 ${P.y.toFixed(0)} m（离地 ${(P.y - terrainH(P.x, P.z)).toFixed(0)}）→ 出热气流滑向 云顶索道站`); }
    } else {
      const dx = lm.x - P.x, dz = lm.z - P.z, hd = Math.hypot(dx, dz);
      const err = angDiff(Math.atan2(dx, dz), P.yaw);
      TOUCH.steerAnalog = -clip(err * 2.2, -1, 1);
      const need = (P.y - (lm.y - 2)) / Math.max(hd, 25), gT = 0.1535;
      if (need > gT + 0.004) TOUCH.boost = true; else if (need < gT - 0.008 && Math.abs(TOUCH.steerAnalog) < 0.45) TOUCH.grab = true;
      minD = Math.min(minD, Math.hypot(P.x - lm.x, P.z - lm.z));
      if ((P.pgLm || 0) >= 1 && discT < 0) { discT = t; log.push(`${t.toFixed(1)}s ★ 发现地标 #1：${lm.n} · y=${P.y.toFixed(0)}（环高 ${lm.y.toFixed(0)}）· 分数 ${G.score}`); break; }
    }
    updateParaglide(dt); updateSportCamera(dt); t += dt;
    if (i % 600 === 0) log.push(`${t.toFixed(0)}s ${phase} (${P.x.toFixed(0)},${P.y.toFixed(0)},${P.z.toFixed(0)}) agl${(P.y - terrainH(P.x, P.z)).toFixed(0)} sp${(P.pgSpeed || 0).toFixed(1)} lift${(P.pgClimb || 0).toFixed(1)}`);
  }
  TOUCH.steerAnalog = 0; TOUCH.boost = false; TOUCH.grab = false;
  for (let i = 0; i < 30; i++) updateSportCamera(1 / 30);
  HUD._slowT = 0; HUD.update(0.016);
  return { log, phase, pgPhase: P.pgPhase, lm: P.pgLm || 0, score: G.score, found: W.free.found.size ?? W.free.found.length, x: +P.x.toFixed(0), y: +P.y.toFixed(0), z: +P.z.toFixed(0), alt: document.getElementById('altTxt').textContent, minD: Math.round(minD), t: +t.toFixed(1) };
});
console.log(R1.log.join('\n'));
console.log('R1', JSON.stringify({ ...R1, log: undefined }));
await pg.evaluate(() => { HUD._slowT = 0; HUD.update(0.016); });
await pg.waitForTimeout(1600);
await pg.screenshot({ path: ROOT + '/shots/v20_play_lm1.png' });

// 继续：松开杆滑出去一段，看看自由滑翔视角；然后测试「平稳着陆」提示
const R2 = await pg.evaluate(() => {
  const dt = 1 / 60; let t = 0; const log = [];
  for (let i = 0; i < 60 * 6; i++) { TOUCH.steerAnalog = 0.15; TOUCH.boost = false; TOUCH.grab = false; updateParaglide(dt); updateSportCamera(dt); t += dt; }
  TOUCH.steerAnalog = 0;
  for (let i = 0; i < 30; i++) updateSportCamera(1 / 30);
  HUD._slowT = 0; HUD.update(0.016);
  return { x: +P.x.toFixed(0), y: +P.y.toFixed(0), z: +P.z.toFixed(0), agl: +(P.y - terrainH(P.x, P.z)).toFixed(0), sp: +(P.pgSpeed || 0).toFixed(1), alt: document.getElementById('altTxt').textContent, phase: P.pgPhase };
});
console.log('R2', JSON.stringify(R2));
await pg.waitForTimeout(1600);
await pg.screenshot({ path: ROOT + '/shots/v20_play_glide.png' });

// 2 号测试：直接放到低空平地 → 双刹 + 同侧压杆螺旋下降到贴地 → 检查「平稳着陆」toast，再按起飞键确认能回到起飞台重来
const R3 = await pg.evaluate(() => {
  const dt = 1 / 60; let t = 0; const log = [];
  const lm = W.free.landmarks[6];      // 镜冰湖（低地）
  P.x = lm.x + 60; P.z = lm.z + 30; P.y = terrainH(P.x, P.z) + 70; P.yaw = Math.atan2(lm.x - P.x, lm.z - P.z); P.pgPhase = 'fly'; P.pgFlyT = 3; P.pgSpeed = 11.4;
  for (let i = 0; i < 60 * 60; i++) {
    TOUCH.steerAnalog = -0.9; TOUCH.grab = true; TOUCH.boost = false;   // 螺旋下降
    updateParaglide(dt); updateSportCamera(dt); t += dt;
    if (P.pgPhase === 'landed') break;
  }
  TOUCH.steerAnalog = 0; TOUCH.grab = false;
  const toast = document.getElementById('toast') ? document.getElementById('toast').textContent : '';
  const phaseAfter = P.pgPhase;
  P.jumpBufT = 0.2; for (let i = 0; i < 40; i++) updateParaglide(dt);
  return { t: +t.toFixed(1), phaseAfter, toast, x: +P.x.toFixed(0), z: +P.z.toFixed(0), afterJump: P.pgPhase, lm: P.pgLm || 0, score: G.score };
});
console.log('R3', JSON.stringify(R3));
console.log('ERRS', errs.join(' | ') || 'none');
await b.close();
