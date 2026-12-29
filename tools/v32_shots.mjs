// v3.2 截图：越野吉普 / 全地形车 / 吉普飞崖 / 翼装俯冲 / 草原滑翔伞热气流 / 自由飞行地标水晶
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { localStorage.setItem('snowrush_qual_v1', '2k'); localStorage.setItem('snowrush_fg_v1', '0'); });
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(400);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(900);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys, each) => {
    Object.assign(KEYS, keys || {});
    const n = Math.max(1, Math.round(secs * 30)), dt = 1 / 30;
    for (let i = 0; i < n; i++) {
      G.time += dt;
      updateSport(dt); updateSportCamera(dt);
      updateWorld(dt, CAM.pos, G.time);
      const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16;
      updateSunFollow(fx, terrainH(fx, fz), fz);
      applyCamera();
      if (each && each(i) === true) break;
    }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
    return { st: FW.state, x: +P.x.toFixed(1), y: +P.y.toFixed(2), z: +P.z.toFixed(1), spd: +(P.speed || 0).toFixed(1) };
  };
});
const shot = async (name) => { await pg.waitForTimeout(1500); await pg.screenshot({ path: `${ROOT}/shots/${name}.png` }); };

// 1) 草原 · 骑越野吉普
await pg.evaluate(() => { chooseMap('grass'); footPlaceAt(10, 955.6, 0); __step(0.2, {}); footInteract(); __step(1.1, { tuck: true }); });
await shot('v32_jeep_grass');

// 2) 草原 · 全地形车（ATV）
await pg.evaluate(() => { footInteract(); footPlaceAt(32, 999.6, 0); __step(0.2, {}); footInteract(); __step(1.6, { tuck: true }); });
await shot('v32_atv_grass');

// 3) 吉普冲下跳水崖 · 半空
await pg.evaluate(() => {
  footInteract();
  footPlaceAt(34, 331.4, 0); __step(0.2, {}); footInteract();
  P.yaw = Math.atan2(180 - 34, 320 - 331.4);
  window.__airShot = false;
  __step(6.0, { tuck: true, boost: true }, () => {
    const mt = FW.mount; if (mt && mt.air && P.y - terrainH(P.x, P.z) > 8 && mt.vy < -1) { window.__airShot = true; return true; }
  });
});
await shot('v32_jeep_air');
console.log('AIR', await pg.evaluate(() => ({ airShot: window.__airShot, state: FW.state, y: +P.y.toFixed(1) })));

// 4) 翼装峡谷 · 俯冲
await pg.evaluate(() => { chooseMap('wingsuit'); __step(0.3, {}); __step(0.12, { jump: true }); __step(1.5, { tuck: true }); });
await shot('v32_wingsuit_dive');

// 5) 草原 · 滑翔伞（跳水崖上空，旁边是热气流柱）
await pg.evaluate(() => {
  chooseMap('grass');
  FW.inv = { ws: false, pg: true, board: true, knife: true, sword: false };
  P.x = 76; P.z = 336; P.y = 104; P.yaw = Math.atan2(34 - 76, 318 - 336);   // 面向跳水崖 + 热气流柱
  __step(0.15, {});
  deployFootPg();
  __step(0.9, {});
});
await shot('v32_pg_grass_thermal');

// 6) 自由飞行 · 地标（浮空金色水晶 + 光柱）
await pg.evaluate(() => {
  chooseMap('freefly');
  const lm = W.free.landmarks[2];   // 落日峰
  P.x = lm.x + 24; P.z = lm.z + 86; P.y = lm.y + 6; P.yaw = Math.PI;
  P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgSpeed = 11.4; P.pgSpiralT = 0; P.pgSpiralOn = false; P.pgRoll = 0; P.pgPitch = 0;
  __step(1.9, {});
});
await shot('v32_freefly_landmark');
console.log('ERRS', JSON.stringify(errs.slice(0, 6)));
await b.close();