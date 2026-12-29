import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1, hasTouch: true });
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
  const step = (secs, keys) => { Object.assign(KEYS, keys || {}); const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { G.time += 1 / 30; updateSport(1 / 30); updateSportCamera(1 / 30); updateWorld(1 / 30, CAM.pos, G.time); applyCamera(); } for (const k of Object.keys(keys || {})) KEYS[k] = false; };
  teleportTo('grass', BIOME_SPOTS.grass[1]); step(0.5, {});
  const wm = BIOME.water.grass[0];
  const out = {
    P: [P.x, P.y, P.z, P.yaw].map(v => +v.toFixed(1)), CAM: [CAM.pos.x, CAM.pos.y, CAM.pos.z].map(v => +v.toFixed(1)),
    model: [P.model.root.position.x, P.model.root.position.y, P.model.root.position.z, P.model.root.visible, P.model.root.rotation.x].map(v => +(v || 0).toFixed ? +(v).toFixed(2) : v),
    water: { pos: [wm.position.x, wm.position.y, wm.position.z], vis: wm.visible, r: wm.geometry.parameters.radius, op: wm.material.opacity },
    terrain: { vis: BIOME.terrain.grass.visible, pos: BIOME.terrain.grass.position.toArray(), bs: BIOME.terrain.grass.geometry.boundingSphere },
    samples: [[24, 318], [40, 318], [48, 318], [52, 318], [56, 318], [70, 318], [100, 318], [180, 320], [350, 320], [380, 320], [400, 320], [60, 200], [60, 100], [200, 600], [24, 380], [24, 260]].map(([x, z]) => [x, z, +terrainH_grass(x, z).toFixed(1)]),
  };
  window.__camSave = CAM.pos.clone();
  return out;
});
console.log('CLIFF', JSON.stringify(D));
await pg.waitForTimeout(1600);
await pg.screenshot({ path: ROOT + '/shots/dbg_cliff_view.png' });
// 顶视湖
await pg.evaluate(() => {
  G.paused = true;
  const save = updateSportCamera;
  window.updateSportCamera = () => { };
  CAM.pos.set(180, 330, 620); CAM.look.set(180, 47, 320); CAM.fov = 60;
  const save2 = applyCamera; window.applyCamera = () => { W.camera.position.copy(CAM.pos); W.camera.lookAt(CAM.look); W.camera.fov = 60; W.camera.updateProjectionMatrix(); };
  window.__camRestore = () => { window.updateSportCamera = save; window.applyCamera = save2; };
});
await pg.waitForTimeout(1600);
await pg.screenshot({ path: ROOT + '/shots/dbg_lake_top.png' });
console.log('ERRS', errs.slice(0, 6));
await b.close();