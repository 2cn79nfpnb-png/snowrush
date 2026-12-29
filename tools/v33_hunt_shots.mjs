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
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const put = (key, fwd, side, yaw, t) => {
    const x = P.x + fx * fwd + rx * side, z = P.z + fz * fwd + rz * side;
    const a = __huntSpawnAt(key, x, z, yaw); a.state = 'graze'; a.t = 99; a.wantSpd = 0;
    a.y = terrainH(x, z); a.root.position.y = a.y; return a;
  };
  put('deer', 5.2, -1.4, P.yaw + Math.PI * 0.62);
  put('boar', 6.6, 2.0, P.yaw + Math.PI * 0.38);
  put('rabbit', 2.6, 1.1, P.yaw + Math.PI * 0.75);
  __step(0.15, {});
});
await pg.waitForTimeout(1500);
await pg.screenshot({ path: ROOT + '/shots/v33_hunt_animals.png' });
// 扑杀瞬间：鹿贴身一刀
const r = await pg.evaluate(() => {
  huntClear(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const a = __huntSpawnAt('deer', P.x + fx * 2.0, P.z + fz * 2.0, P.yaw + Math.PI * 0.85); a.state = 'graze';
  FW.swingCd = 0; footAttack(); __step(0.12, {});
  return { hp: a.hp, st: a.state };
});
console.log('HIT', JSON.stringify(r));
await pg.waitForTimeout(1200);
await pg.screenshot({ path: ROOT + '/shots/v33_hunt_hit.png' });
console.log('ERRS', JSON.stringify(errs.slice(0, 4)));
await b.close();
