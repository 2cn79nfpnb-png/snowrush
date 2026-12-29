import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 874, height: 402 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 12; Onyx Boox Note) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36' });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(600);
await pg.evaluate(() => { const btn = document.querySelector('#mapRow .mapBtn[data-map="grass"]'); if (btn) btn.click(); });
await pg.waitForTimeout(1500);
await pg.tap('#btnStart'); await pg.waitForTimeout(1500);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys) => {
    Object.assign(KEYS, keys || {});
    const n = Math.max(1, Math.round(secs * 30)), dt = 1 / 30;
    for (let i = 0; i < n; i++) { G.time += dt; updateSport(dt); updateSportCamera(dt); updateWorld(dt, CAM.pos, G.time); const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16; updateSunFollow(fx, terrainH(fx, fz), fz); applyCamera(); }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
  };
  __step(0.2, {});
});
console.log('MAP', JSON.stringify(await pg.evaluate(() => ({ map: G.map, q: G.quality, ink: W.ink }))));
await pg.waitForTimeout(1500); await pg.screenshot({ path: ROOT + '/shots/ink32_11_grass_spawn.png' });

// 吉普
await pg.evaluate(() => { footPlaceAt(10, 955.6, 0); __step(0.2, {}); footInteract(); __step(1.1, { tuck: true }); });
await pg.waitForTimeout(1500); await pg.screenshot({ path: ROOT + '/shots/ink32_12_jeep.png' });

// 跳水崖看热气流柱
await pg.evaluate(() => { footInteract(); footPlaceAt(37, 318, 1.5708); __step(0.2, {}); P.yaw = 1.35; __step(0.1, {}); });
await pg.waitForTimeout(1500); await pg.screenshot({ path: ROOT + '/shots/ink32_13_thermal.png' });
// 湖里游泳（复现用户截图那一幕）
await pg.evaluate(() => { chooseMap('grass'); FW.state = 'ground'; P.x = 150; P.z = 320; P.y = 50; FW.vy = 0; __step(0.6, {}); P.yaw = 0.5; P.pitch = -0.15; __step(0.25, {}); });
console.log('SWIM', JSON.stringify(await pg.evaluate(() => ({ st: FW.state, y: +P.y.toFixed(1), q: G.quality, buf: [gFPS.bufW, gFPS.bufH], dyn: +RES.dyn.toFixed(2) }))));
await pg.waitForTimeout(1500); await pg.screenshot({ path: ROOT + '/shots/ink32_14_swim.png' });
// 雪山滑雪
await pg.evaluate(() => { chooseMap('snow'); __step(0.8, { tuck: true }); });
await pg.waitForTimeout(1500); await pg.screenshot({ path: ROOT + '/shots/ink32_15_snow.png' });
console.log('ERRS', JSON.stringify(errs.slice(0, 5)));
await b.close();
