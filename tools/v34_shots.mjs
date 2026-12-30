import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { localStorage.setItem('snowrush_qual_v1', '2k'); localStorage.setItem('snowrush_fg_v1', '0'); });
await pg.reload({ waitUntil: 'load' }); await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { document.querySelector('#mapRow .mapBtn[data-map="grass"]').click(); });
await pg.waitForTimeout(1200);
await pg.tap('#btnStart'); await pg.waitForTimeout(900);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys) => {
    Object.assign(KEYS, keys || {});
    const n = Math.max(1, Math.round(secs * 30)), dt = 1 / 30;
    for (let i = 0; i < n; i++) { G.time += dt; updateSport(dt); updateSportCamera(dt); updateWorld(dt, CAM.pos, G.time); const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16; updateSunFollow(fx, terrainH(fx, fz), fz); applyCamera(); }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
  };
  footPlaceAt(20, 980, Math.PI); __step(0.1, {});
  huntClear();
  SURV.hasBow = true; SURV.inv.arrows = 12; SURV.inv.raw = 2; SURV.inv.berry = 5; SURV.inv.fiber = 4; SURV.inv.wood = 3; SURV.inv.stick = 2; SURV.inv.apple = 1; SURV.hunger = 74; SURV.stamina = 88; SURV.hp = 16;
  survEquipWeapon('bow');
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const a = __huntSpawnAt('deer', P.x + fx * 15, P.z + fz * 15, P.yaw + Math.PI * 0.85); a.state = 'graze'; a.t = 99;
  const bb = __huntSpawnAt('rabbit', P.x + fx * 6 + Math.cos(P.yaw) * 2.4, P.z + fz * 6 - Math.sin(P.yaw) * 2.4, P.yaw + Math.PI * 0.6); bb.state = 'graze'; bb.t = 99;
  FW.swingCd = 0; footAttack(); __step(0.35, {});
});
await pg.waitForTimeout(1200);
await pg.screenshot({ path: ROOT + '/shots/v34_bow_aim.png' });
const r1 = await pg.evaluate(() => { FW.swingCd = 0; footAttack(); __step(0.27, {}); return { fired: SURV.stats.fired, arrows: SURV.inv.arrows }; });
console.log('FIRE', JSON.stringify(r1));
await pg.waitForTimeout(900);
await pg.screenshot({ path: ROOT + '/shots/v34_arrow_fly.png' });
const r2 = await pg.evaluate(() => { __step(0.5, {}); return { hits: SURV.stats.hits, hunted: HUNT.hunted, raw: SURV.inv.raw }; });
console.log('HIT', JSON.stringify(r2));
await pg.waitForTimeout(900);
await pg.screenshot({ path: ROOT + '/shots/v34_arrow_hit.png' });
// 火堆：生火、烤肉
await pg.evaluate(() => {
  FW.aim = false; huntClear(); __step(0.1, {});
  survEquipWeapon('knife'); survCraft('fire'); SURV.inv.raw = 2;
  const f = SURV.fires[SURV.fires.length - 1];
  const ang = 0.85; P.x = f.x - Math.sin(ang) * 2.3; P.z = f.z - Math.cos(ang) * 2.3; P.y = terrainH(P.x, P.z);
  P.yaw = Math.atan2(f.x - P.x, f.z - P.z); FW.gSpd = 0;
  CAM.lookHold = 999; CAM.lookYaw = 0.55; CAM.lookPitch = 0.06;
  __step(0.6, {});
});
await pg.waitForTimeout(1200);
await pg.screenshot({ path: ROOT + '/shots/v34_campfire.png' });
// 背包：生存 / 合成面板
const r3 = await pg.evaluate(() => { footInteract(); __step(0.05, {}); if (window.toggleBag) toggleBag(); return { cooked: SURV.inv.cooked }; });
console.log('COOK', JSON.stringify(r3));
await pg.waitForTimeout(700);
await pg.screenshot({ path: ROOT + '/shots/v34_bag.png' });
console.log('ERRS', JSON.stringify(errs.slice(0, 4)));
await b.close();
