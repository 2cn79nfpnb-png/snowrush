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
await pg.waitForTimeout(500);
await pg.evaluate(() => { const btn = document.querySelector('#mapRow .mapBtn[data-map="grass"]'); if (btn) btn.click(); });
await pg.waitForTimeout(1500);
await pg.tap('#btnStart'); await pg.waitForTimeout(1200);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys) => {
    Object.assign(KEYS, keys || {});
    const n = Math.max(1, Math.round(secs * 30)), dt = 1 / 30;
    for (let i = 0; i < n; i++) {
      G.time += dt; updateSport(dt); updateSportCamera(dt); updateWorld(dt, CAM.pos, G.time);
      const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16;
      updateSunFollow(fx, terrainH(fx, fz), fz); applyCamera();
    }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
  };
  __step(0.3, {});
});
const shot = async (name) => { await pg.waitForTimeout(1500); await pg.screenshot({ path: `${ROOT}/shots/${name}.png` }); };

// 1) 草原出生点（近景草丛 + 湖 + 云影）
await shot('v33_grass_spawn');
console.log('SPAWN', JSON.stringify(await pg.evaluate(() => ({ st: FW.state, x: P.x, z: P.z, carpet: !!(window.BIOME) && document.body.innerText.length > 0 }))));

// 2) 湖岸近景（找岸边干地、面向湖心）
await pg.evaluate(() => {
  // 从湖心向西北方向找岸边
  let x = 180, z = 320;
  for (let i = 0; i < 400; i++) { const nx = x - 1.0, nz = z - 1.0; if (terrainH_grass(nx, nz) > 47 + 1.6) { x = nx; z = nz; break; } x = nx; z = nz; }
  window.__shore = { x, z, y: terrainH_grass(x, z) };
  footPlaceAt(x, z, Math.atan2(180 - x, 320 - z)); __step(0.4, {});
});
await shot('v33_lake_shore');
console.log('SHORE', JSON.stringify(await pg.evaluate(() => window.__shore)));

// 3) 湖里游泳（水面/浪花/波纹）
await pg.evaluate(() => { FW.state = 'ground'; P.x = 150; P.z = 320; P.y = 50; FW.vy = 0; __step(0.6, {}); P.yaw = 0.5; __step(0.3, {}); });
await shot('v33_swim');
console.log('SWIM', JSON.stringify(await pg.evaluate(() => ({ st: FW.state, y: +P.y.toFixed(1) }))));

// 4) 跳水崖上看向湖面 + 热气流
await pg.evaluate(() => { FW.state = 'ground'; footPlaceAt(37, 318, 1.5708); __step(0.4, {}); });
await shot('v33_cliff_lake');

// 5) 森林营地
await pg.evaluate(() => { chooseMap('forest'); __step(0.6, { tuck: true }); });
await shot('v33_forest');
console.log('ERRS', JSON.stringify(errs.slice(0, 6)));
await b.close();
