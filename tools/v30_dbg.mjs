import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, deviceScaleFactor: 1 });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', 'lite'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(400);
await pg.evaluate(() => document.getElementById('btnStart').click()); await pg.waitForTimeout(600);
const R = await pg.evaluate(() => {
  const out = {};
  // 草原 / 森林 悬崖与湖剖面
  const prof = (fn, x0, z0, x1, z1, n = 24) => { const a = []; for (let i = 0; i <= n; i++) { const t = i / n; a.push(Math.round(fn(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t))); } return a; };
  out.grassProf = prof(terrainH_grass, 24, 318, 200, 320);
  out.grassLake = [terrainH_grass(180, 320), B_GRASS_LAKE.wy];
  out.forestProf = prof(terrainH_forest, -140, 296, -300, 300);
  out.forestLake = [terrainH_forest(-300, 300), B_FOREST_LAKE.wy];
  out.grassPeak = [terrainH_grass(-520, -380), terrainH_grass(-520 + 20, -380), terrainH_grass(-520, -380 + 20)];
  out.grassSpawn = [terrainH_grass(20, 980), terrainH_grass(34, 972), terrainH_grass(6, 992)];
  out.grassStones = terrainH_grass(500, -120); out.grassField = terrainH_grass(-180, 560);
  out.forestKing = terrainH_forest(430, -330); out.forestHill = terrainH_forest(250, -650); out.forestSpawn = terrainH_forest(40, 900);
  out.tree0 = typeof BIOME !== 'undefined' && BIOME.trees.grass ? BIOME.trees.grass.list[0] : null;
  return out;
});
console.log('PROFILE', JSON.stringify(R, (k, v) => k === 'list' ? undefined : v));
// 进入草原后走悬崖
const S = await pg.evaluate(() => {
  chooseMap('grass');
  G.paused = true;
  const step = (secs, keys) => { Object.assign(KEYS, keys || {}); const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { G.time += 1 / 30; updateSport(1 / 30); updateSportCamera(1 / 30); updateWorld(1 / 30, CAM.pos, G.time); applyCamera(); } for (const k of Object.keys(keys || {})) KEYS[k] = false; };
  const snap = () => ({ st: FW.state, x: +P.x.toFixed(1), y: +P.y.toFixed(1), z: +P.z.toFixed(1), gSpd: +(FW.gSpd || 0).toFixed(1), vy: +(FW.vy || 0).toFixed(1), airT: +FW.airT.toFixed(2), rotX: +P.model.root.rotation.x.toFixed(2), my: +P.model.root.position.y.toFixed(1), spd: +(P.speed || 0).toFixed(1) });
  teleportTo('grass', BIOME_SPOTS.grass[1]); step(0.1, {});
  const log = [snap()];
  for (let i = 0; i < 14; i++) { step(0.2, { tuck: true }); log.push(snap()); }
  step(1.2, {}); log.push(snap());
  return { log, cam: [CAM.pos.x.toFixed(1), CAM.pos.y.toFixed(1), CAM.pos.z.toFixed(1)] };
});
console.log('WALK', JSON.stringify(S, null, 0));
console.log('ERRS', errs.slice(0, 5));
await b.close();