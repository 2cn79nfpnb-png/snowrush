import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(400);
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k')); await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(700);
await pg.evaluate(() => chooseMap('snow'));
await pg.tap('#btnStart'); await pg.waitForTimeout(600);

// 陪滑小队：确定性步进 22 秒滑行，看 10 位雪友是否跟着一起滑（位置围绕玩家、不落下、无报错）
const R = await pg.evaluate(() => {
  G.paused = true;
  const dt = 1 / 60; let t = 0; const log = []; const toasts = [];
  const _toast = HUD.toast.bind(HUD); HUD.toast = (txt, c) => { toasts.push(t.toFixed(1) + 's: ' + txt); return _toast(txt, c); };
  TOUCH.tuck = true; TOUCH.steerAnalog = 0;
  let vis = 0;
  for (let i = 0; i < 60 * 24; i++) {
    updatePlayer(dt); updateNPCs(dt); updateBuddies(dt); updatePhysics(dt, true); updateCamera(dt); t += dt;
    if (BUDDIES.g.visible) vis++;
    if (i % 480 === 0) {
      const ds = BUDDIES.list.map(b => Math.hypot(b.x - P.x, b.z - P.z));
      log.push(`${t.toFixed(0)}s 玩家(${P.x.toFixed(0)},${P.y.toFixed(0)},${P.z.toFixed(0)}) sp${(P.speed||0).toFixed(1)} 陪滑: 近${Math.min(...ds).toFixed(0)}m 远${Math.max(...ds).toFixed(0)}m 均速${(BUDDIES.list.reduce((s,b)=>s+b.sp,0)/10).toFixed(1)} 可见${BUDDIES.g.visible}`);
    }
  }
  TOUCH.tuck = false;
  for (let i = 0; i < 30; i++) updateCamera(1 / 30);
  HUD._slowT = 0; HUD.update(0.016);
  const ds = BUDDIES.list.map(b => Math.hypot(b.x - P.x, b.z - P.z));
  return { log, toasts, vis: vis > 0, n: BUDDIES.list.length, dmin: +Math.min(...ds).toFixed(1), dmax: +Math.max(...ds).toFixed(1), pSpeed: +(P.speed || 0).toFixed(1), pg: !!window.PALS };
});
console.log(R.log.join('\n'));
console.log('R', JSON.stringify({ ...R, log: undefined }));
await pg.evaluate(() => { HUD._slowT = 0; HUD.update(0.016); });
await pg.waitForTimeout(1700);
await pg.screenshot({ path: ROOT + '/shots/v20_snow_buddies.png' });
console.log('ERRS', errs.join(' | ') || 'none');
await b.close();
