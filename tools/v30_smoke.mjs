import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
fs.mkdirSync(ROOT + '/shots', { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 400)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(600);

const out = {};
const shot = async (name) => { await pg.waitForTimeout(1400); await pg.screenshot({ path: `${ROOT}/shots/${name}.png` }); };

// ---------- 1. 标题页选草原 ----------
await pg.evaluate(() => { const btn = document.querySelector('#mapRow .mapBtn[data-map="grass"]'); if (btn) btn.click(); else chooseMap('grass'); });
await pg.waitForTimeout(800); out.titleMap = await pg.evaluate(() => ({ map: G.map, sport: G.sport, built: Object.keys(BIOME.built), err: document.body.innerText.includes('undefined') }));
await shot('v30_title_grass');

// ---------- 2. 开始 ----------
await pg.tap('#btnStart');
await pg.waitForTimeout(900);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys) => {
    Object.assign(KEYS, keys || {});
    const n = Math.round(secs * 30);
    for (let i = 0; i < n; i++) {
      G.time += 1 / 30;
      updateSport(1 / 30); updateSportCamera(1 / 30);
      updateWorld(1 / 30, CAM.pos, G.time);
      const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16;
      updateSunFollow(fx, terrainH(fx, fz), fz);
      applyCamera();
    }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
    return { state: FW.state, x: +P.x.toFixed(1), y: +P.y.toFixed(1), z: +P.z.toFixed(1), spd: +(P.speed || 0).toFixed(1), alt: document.getElementById('altTxt').textContent };
  };
});
out.spawn = await pg.evaluate(() => ({ state: FW.state, x: P.x, y: +P.y.toFixed(1), z: P.z, yaw: +P.yaw.toFixed(2), gy: +terrainH(P.x, P.z).toFixed(1) }));
await shot('v30_grass_spawn');

// 走路 2 秒
out.walk = await pg.evaluate(() => __step(2, { tuck: true }));
await shot('v30_grass_walk');

// ---------- 3. 捡自行车（牧场 34,972） ----------
out.bike = await pg.evaluate(() => { footPlaceAt(34, 969.5, 0); __step(0.1, {}); const it = nearestFootItem(3.6); return { near: it && it.name, label: it && footItemActionLabel(it) }; });
await shot('v30_bike_near');
out.mount = await pg.evaluate(() => { footInteract(); const s = FW.state; const r = __step(2.5, { tuck: true }); return { afterInteract: s, step: r, mountType: FW.mount && FW.mount.type }; });
await shot('v30_bike_ride');
out.dismount = await pg.evaluate(() => { footInteract(); return { state: FW.state, mount: !!FW.mount }; });

// ---------- 4. 草原跳水崖 → 落水直接游泳 ----------
out.cliff = await pg.evaluate(() => { teleportTo('grass', BIOME_SPOTS.grass[1]); __step(0.1, {}); return { state: FW.state, x: +P.x.toFixed(1), y: +P.y.toFixed(1), z: +P.z.toFixed(1), isWater: isWaterAt(P.x, P.z, 'grass') }; });
await shot('v30_cliff');
out.dive = await pg.evaluate(() => {
  const log = [];
  for (let k = 0; k < 28; k++) { const r = __step(0.25, { tuck: true }); log.push(r.state + '@' + r.y); if (r.state === 'swim') break; }
  return { log, state: FW.state, y: +P.y.toFixed(1) };
});
await shot('v30_swim');
out.swim = await pg.evaluate(() => __step(1.0, { tuck: true }));

// ---------- 5. 翼装 → 卸掉 → 开滑翔伞 ----------
out.wsSetup = await pg.evaluate(() => { FW.inv.ws = true; FW.wornWs = true; FW.inv.pg = true; teleportTo('grass', BIOME_SPOTS.grass[1]); __step(0.05, {}); const log = []; for (let k = 0; k < 14; k++) { const r = __step(0.2, { tuck: true }); log.push(r.state + '@' + r.y); if (r.state === 'ws') break; } return { log, state: FW.state, y: +P.y.toFixed(1) }; });
out.wsFly = await pg.evaluate(() => __step(1.6, { tuck: false }));
await shot('v30_wingsuit');
out.detach = await pg.evaluate(() => { footInteract(); const s = FW.state; const r = __step(0.12, {}); return { afterF: s, r, worn: FW.wornWs }; });
out.deployPg = await pg.evaluate(() => { __step(0.1, { jump: true }); const r = __step(0.5, {}); return { r, inv: FW.state }; });
out.pgFly = await pg.evaluate(() => __step(1.2, {}));
await shot('v30_paraglider');

// ---------- 6. 砍树 ----------
out.chop = await pg.evaluate(() => {
  const t = BIOME.trees.grass.list[0];
  footPlaceAt(t.x, t.z + t.r + 1.7, Math.PI); __step(0.05, {});
  const before = { hp: t.hp, alive: t.alive, d: +Math.hypot(t.x - P.x, t.z - P.z).toFixed(1) };
  for (let i = 0; i < 4 && t.alive; i++) { FW.swingCd = 0; footAttack(); }
  return { before, after: { hp: t.hp, alive: t.alive, falling: FTREES.list.length } };
});
await shot('v30_tree_fall');
out.chopStep = await pg.evaluate(() => { for (let i = 0; i < 20; i++) { updateFallingTrees(1 / 20); G.time += 1 / 20; } return { falling: FTREES.list.length, ang: FTREES.list[0] && +FTREES.list[0].ang.toFixed(2) }; });
await shot('v30_tree_down');

// ---------- 7. 背包面板 ----------
out.bag = await pg.evaluate(() => { toggleBag(); return { open: BAG.open, rows: document.querySelectorAll('#bagRows .bagRow').length, text: document.getElementById('bagRows').innerText.replace(/\n/g, ' | ').slice(0, 220) }; });
await shot('v30_bag');
await pg.evaluate(() => closeBag());

// ---------- 8. 森林 ----------
out.forest = await pg.evaluate(() => { chooseMap('forest'); __step(0.05, {}); const r = __step(0.05, {}); return { map: G.map, state: FW.state, x: +P.x.toFixed(1), z: +P.z.toFixed(1), trees: BIOME.trees.forest.n, items: BIOME.items.forest.length }; });
await shot('v30_forest_spawn');
out.forestWalk = await pg.evaluate(() => __step(1.6, { tuck: true }));
await shot('v30_forest_walk');

// ---------- 9. 跳伞 ----------
out.sky = await pg.evaluate(() => { chooseMap('skydive'); __step(0.4, {}); return { map: G.map, phase: SKY.phase, y: +P.y.toFixed(0), spd: +SKY.spd.toFixed(1) }; });
await shot('v30_skydive_free');
out.skyOpen = await pg.evaluate(() => { __step(0.1, { jump: true }); __step(0.6, {}); return { phase: SKY.phase, y: +P.y.toFixed(0), spd: +SKY.spd.toFixed(1) }; });
await shot('v30_skydive_canopy');

// ---------- 10. 雪山徒步 ----------
out.snowfoot = await pg.evaluate(() => { chooseMap('snowfoot'); __step(0.05, {}); const r = __step(0.8, { tuck: true }); return { map: G.map, state: FW.state, x: +P.x.toFixed(1), z: +P.z.toFixed(1), y: +P.y.toFixed(1) }; });
await shot('v30_snowfoot');

out.errs = errs.slice(0, 12);
console.log(JSON.stringify(out, null, 1));
await b.close();
