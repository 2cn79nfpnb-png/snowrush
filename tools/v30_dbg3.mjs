import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, deviceScaleFactor: 1, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', 'lite'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(400);
await pg.evaluate(() => chooseMap('grass'));
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(700);
const D = await pg.evaluate(() => {
  G.paused = true;
  const snap = () => ({ sport: G.sport, st: FW.state, p: [P.x, P.y, P.z, +P.yaw.toFixed(3)], cam: [+CAM.pos.x.toFixed(1), +CAM.pos.y.toFixed(1), +CAM.pos.z.toFixed(1)], ly: +CAM.lookYaw.toFixed(3), lp: +CAM.lookPitch.toFixed(3), lh: +CAM.lookHold.toFixed(2), fov: +CAM.fov.toFixed(1), mode: CAM.mode });
  const log = [];
  teleportTo('grass', BIOME_SPOTS.grass[1]); log.push(['afterTeleport', snap()]);
  for (let i = 0; i < 4; i++) { G.time += 1 / 30; updateSport(1 / 30); updateSportCamera(1 / 30); updateWorld(1 / 30, CAM.pos, G.time); applyCamera(); log.push(['manual' + i, snap()]); }
  window.__log = log;
  // 让 rAF 跑几帧，看 CAM.pos 是否被 rAF 改动
  window.__probe = () => snap();
  return log;
});
console.log(JSON.stringify(D));
await pg.waitForTimeout(1200);
const A = await pg.evaluate(() => __probe());
console.log('AFTER_RAF', JSON.stringify(A));
// 检查是否有东西在 rAF 里动 CAM.pos：包一层 setter 不易，改为对比两次
await pg.waitForTimeout(800);
console.log('AFTER_RAF2', JSON.stringify(await pg.evaluate(() => __probe())));
console.log('canvas size', await pg.evaluate(() => { const c = document.getElementById('gl'); return [c.width, c.height]; }));
await pg.screenshot({ path: ROOT + '/shots/dbg_cliff3.png' });
console.log('ERRS', errs.slice(0, 5));
await b.close();
