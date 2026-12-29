// v3.0 悬崖跳水 / 翼装 / 落水游泳 / 砍树倒下 —— 全流程行为测试 + 截图
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
await pg.evaluate(() => chooseMap('grass'));
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(500);
await pg.evaluate(() => {
  G.paused = true;
  window.__keys = { left: 0, right: 0, tuck: 0, brake: 0, jump: 0, grab: 0, boost: 0 };
  window.__states = [];
  window.__step = (secs, ks) => {
    Object.assign(KEYS, { left: 0, right: 0, tuck: 0, brake: 0, jump: 0, grab: 0, boost: 0 }, ks || {});
    const dt = 1 / 30, n = Math.max(1, Math.round(secs * 30));
    for (let i = 0; i < n; i++) {
      G.time += dt; updateSport(dt); updateSportCamera(dt); updateWorld(dt, CAM.pos, G.time);
      const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16; updateSunFollow(fx, terrainH(fx, fz), fz);
      applyCamera();
      if (window.__states[window.__states.length - 1] !== FW.state) window.__states.push(FW.state);
    }
    Object.assign(KEYS, { left: 0, right: 0, tuck: 0, brake: 0, jump: 0, grab: 0, boost: 0 });
    HUD.update(0.2); HUD.update(0.2);
    return { st: FW.state, p: [P.x, P.y, P.z].map(v => +v.toFixed(1)), spd: +(P.speed || 0).toFixed(1), agl: +(P.y - terrainH(P.x, P.z)).toFixed(1), cam: [+CAM.pos.x.toFixed(1), +CAM.pos.y.toFixed(1), +CAM.pos.z.toFixed(1)] };
  };
  window.__until = (fnSrc, maxSec, ks) => { let out; const t0 = G.time; const f = new Function('return (' + fnSrc + ')()'); while (G.time - t0 < maxSec) { out = __step(1 / 30, ks); if (f()) break; } return out; };
  window.__shot = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
});
const shot = async (name) => { await pg.waitForTimeout(1300); await pg.screenshot({ path: ROOT + '/shots/' + name + '.png' }); };
const ev = (fn, arg) => pg.evaluate(fn, arg);

// 1) 站上跳水崖
let r = await ev(() => { teleportTo('grass', BIOME_SPOTS.grass[1]); return __step(0.5); });
console.log('1 STAND', JSON.stringify(r));
await shot('v30_cliff_stand');

// 2) 穿翼装走下悬崖 → 应自动展开翼装
r = await ev(() => { FW.wornWs = true; FW.inv.ws = true; applyFootVisual(); return __until('() => FW.state === "ws"', 4, { tuck: 1 }); });
console.log('2 WINGSUIT', JSON.stringify(r), await ev(() => window.__states.join('>')));
r = await ev(() => __step(0.8, { tuck: 1 }));
console.log('2b FLY', JSON.stringify(r));
await shot('v30_wingsuit_fly');

// 3) 飞行中「立即卸掉」→ 自由落体 → 落水自动转游泳
r = await ev(() => { footInteract(); const st = FW.state; const u = __until('() => FW.state === "swim"', 8); return Object.assign({ afterDetach: st }, u); });
console.log('3 SWIM', JSON.stringify(r), await ev(() => window.__states.join('>')));
r = await ev(() => __step(0.6, {}));
console.log('3b SWIM idle', JSON.stringify(r));
await shot('v30_swim_lake');

// 4) 游泳回岸边
r = await ev(() => { P.yaw = -Math.PI / 2; return __until('() => FW.state === "ground"', 12, { tuck: 1 }); });
console.log('4 SHORE', JSON.stringify(r));

// 5) 滑翔伞：崖顶起飞
r = await ev(() => { teleportTo('grass', BIOME_SPOTS.grass[1]); FW.inv.pg = true; __step(0.3); deployFootPg(); P.y += 3.4; FW.pgSpeed = 10.5; return __step(1.2, {}); });
console.log('5 PG', JSON.stringify(r));
await shot('v30_paraglider_fly');

// 6) 森林砍树 → 倒下动画自动推进（不再靠测试手动调 updateFallingTrees）
r = await ev(() => {
  teleportTo('forest', BIOME_SPOTS.forest[0]); __step(0.3);
  const T = BIOME.trees.forest; let best = null, bd = 1e9;
  for (const t of T.list) { if (!t.alive) continue; const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < bd) { bd = d; best = t; } }
  P.x = best.x; P.z = best.z + best.r + 2.2; P.yaw = Math.PI; P.y = terrainH(P.x, P.z);
  __step(0.2);
  for (let i = 0; i < 4; i++) { FW.swingCd = 0; footAttack(); __step(0.45, {}); if (!best.alive) break; }
  return { alive: best.alive, hp: best.hp, list: FTREES.list.length, near: +bd.toFixed(1) };
});
console.log('6 CHOP', JSON.stringify(r));
r = await ev(() => __step(1.1, {}));
console.log('6b FALL', JSON.stringify(r), await ev(() => JSON.stringify(FTREES.list.map(t => ({ ang: +t.ang.toFixed(2), state: t.state, hold: +t.hold.toFixed(1) })))));
await shot('v30_tree_falling');

console.log('ERRS', errs.slice(0, 6));
await b.close();