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
  const wd = B_GRASS_LAKE; let shore = null;
  for (let d = wd.r * 0.7; d < wd.r * 1.4; d += 0.5) { const x = wd.x + d, z = wd.z; if (!isWaterAt(x, z, 'grass')) { shore = { x: x + 1.8, z }; break; } }
  footPlaceAt(shore.x, shore.z, Math.atan2(wd.x - shore.x, wd.z - shore.z)); __step(0.2, {});
  SURV.hasRod = true; SURV.hasBow = true; SURV.hasRod = true;
  SURV.inv = { wood: 4, stick: 3, fiber: 5, berry: 3, apple: 1, raw: 1, cooked: 1, arrows: 8, fish: 1, fishCooked: 1 };
  SURV.stats.fish = 1; SURV.stats.crafted = 5;
  SURV_GOAL_STATE.done.fishRod = true; SURV_GOAL_STATE.done.craftBow = true; SURV_GOAL_STATE.done.fiber = true; SURV_GOAL_STATE.done.fire = true;
  SURV.hunger = 71; SURV.stamina = 82; SURV.hp = 16;
  survEquipWeapon('rod'); __step(0.3, {});
  fishAction(); __step(0.95, {}); FISH.wait = 0.35; __step(0.05, {});
  window.__shore = shore;
});
await pg.waitForTimeout(1000);
await pg.screenshot({ path: ROOT + '/shots/v35_fish_wait.png' });
const r1 = await pg.evaluate(() => { __step(0.45, {}); return { st: FISH.state }; });
console.log('BITE', JSON.stringify(r1));
await pg.waitForTimeout(600);
await pg.screenshot({ path: ROOT + '/shots/v35_fish_bite.png' });
const r2 = await pg.evaluate(() => { fishAction(); __step(0.08, {}); return { st: FISH.state, fish: SURV.inv.fish, last: FISH.last, score: G.score }; });
console.log('CATCH', JSON.stringify(r2));
await pg.waitForTimeout(500);
await pg.screenshot({ path: ROOT + '/shots/v35_fish_catch.png' });
// 背包：鱼竿 + 目标
await pg.evaluate(() => { if (window.toggleBag) toggleBag(); });
await pg.waitForTimeout(500);
await pg.evaluate(() => { const card = document.querySelector('#bagPanel .bagCard'); if (card) card.scrollTop = 99999; });
await pg.waitForTimeout(300);
await pg.screenshot({ path: ROOT + '/shots/v35_bag_goals.png' });
// 夜晚火堆：睡觉提示（先站到岸上陆地里生火）
await pg.evaluate(() => {
  if (window.toggleBag) toggleBag();
  const wd = B_GRASS_LAKE;
  footPlaceAt(window.__shore ? __shore.x + 4 : 350, 320 + 6, 0.3); __step(0.15, {});
  survEquipWeapon('knife');
  SURV.inv.stick = 4; SURV.inv.wood = 3; survCraft('fire');
  const f = SURV.fires[SURV.fires.length - 1];
  const ang = 0.85; P.x = f.x - Math.sin(ang) * 2.3; P.z = f.z - Math.cos(ang) * 2.3; P.y = terrainH(P.x, P.z);
  P.yaw = Math.atan2(f.x - P.x, f.z - P.z); FW.gSpd = 0;
  SURV.inv.raw = 0; SURV.inv.fish = 0;
  applyTimeOfDay(3); G.paused = true; __step(0.5, {});
  CAM.lookHold = 999; CAM.lookYaw = 0.55; CAM.lookPitch = 0.06; __step(0.4, {});
});
await pg.waitForTimeout(1400);
await pg.screenshot({ path: ROOT + '/shots/v35_night_camp.png' });
console.log('ERRS', JSON.stringify(errs.slice(0, 4)));
await b.close();
