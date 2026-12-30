// v3.7.0 build25 摩托：雪地摩托极速 250 km/h；雪原↔草原↔森林骑摩托跨生态（换越野摩托继续骑）
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const pg = await (await b.newContext({ viewport: { width: 900, height: 420 } })).newPage();
const errs = [];
pg.on('pageerror', e => errs.push(String(e)));
await pg.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'lite'); } catch (e) { } });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.click('#btnStart'); await pg.waitForTimeout(600);

const res = await pg.evaluate(() => {
  G.paused = true;
  const out = {};
  const clr = () => { KEYS.tuck = KEYS.brake = KEYS.jump = KEYS.left = KEYS.right = KEYS.boost = KEYS.grab = false; };
  // ---------- 1. 雪地摩托极速 250 km/h ----------
  chooseMap('snow');
  setRide('moto');
  W.snowmobile.g.visible = false;
  // 找一条平缓下坡/平地长直：城镇附近、朝 +x 方向（yaw=π/2）
  P.x = -100; P.z = 300; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z); P.vx = 20; P.vz = 0; P.vy = 0; P.grounded = true; P.charge = 0; P.crashT = 0; P.invuln = 99;
  clr(); KEYS.tuck = true;
  let kmhMax = 0;
  for (let i = 0; i < 60 * 14; i++) {
    updateSport(1 / 60);
    kmhMax = Math.max(kmhMax, Math.hypot(P.vx, P.vz) * 3.6);
    if (G.sport !== 'snow') break;
    if (G.ride !== 'moto') break;
  }
  out.snowMoto = { kmhMax: +kmhMax.toFixed(1), spd: +(Math.hypot(P.vx, P.vz) * 3.6).toFixed(1), sport: G.sport, map: G.map, ride: G.ride, x: +P.x.toFixed(0) };
  // 氮气也不超过 250
  chooseMap('snow'); setRide('moto'); W.snowmobile.g.visible = false;
  P.x = -500; P.z = 200; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z); P.vx = 10; P.vz = 0; P.grounded = true; P.invuln = 99;
  clr(); KEYS.tuck = true; KEYS.boost = true; P.boostT = 99; P.boostE = 1;
  let kmhBoost = 0;
  for (let i = 0; i < 60 * 8 && G.sport === 'snow'; i++) { updateSport(1 / 60); kmhBoost = Math.max(kmhBoost, Math.hypot(P.vx, P.vz) * 3.6); }
  out.snowMotoBoost = +kmhBoost.toFixed(1);

  // ---------- 2. 雪地摩托冲过雪原东边界 → 草原越野摩托 ----------
  chooseMap('snow'); setRide('moto'); W.snowmobile.g.visible = false;
  P.x = WORLD - 12; P.z = 150; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z); P.vx = 55; P.vz = 0; P.grounded = true; P.vy = 0; P.boostT = 0; P.invuln = 99;
  clr(); KEYS.tuck = true;
  for (let i = 0; i < 60 * 2 && G.sport === 'snow'; i++) updateSport(1 / 60);
  out.snowCross = {
    sport: G.sport, map: G.map, state: FW.state, mtype: FW.mount ? FW.mount.type : null,
    spdKmh: +(Math.hypot(P.vx, P.vz) * 3.6).toFixed(1), x: +P.x.toFixed(0),
    snowX: +W.snowmobile.x.toFixed(0), snowVis: W.snowmobile.g.visible,
    itemParentOk: !!(FW.mount && FW.mount.item.mesh.parent === BIOME.objs.grass_items),
    inGrassList: !!(FW.mount && (BIOME.items.grass || []).includes(FW.mount.item)),
  };
  // 继续骑越野摩托冲草原东边界 → 森林
  P.x = WORLD - 40; P.z = -200; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z); P.grounded = true;
  FW.mount.spd = 65;
  clr(); KEYS.tuck = true;
  for (let i = 0; i < 60 * 3 && biomeOf(G.map) === 'grass'; i++) updateFoot(1 / 60);
  out.grassCross = {
    map: G.map, state: FW.state, mtype: FW.mount ? FW.mount.type : null, spdKmh: +((FW.mount && FW.mount.spd || 0) * 3.6).toFixed(1),
    x: +P.x.toFixed(0),
    inForestList: !!(FW.mount && (BIOME.items.forest || []).includes(FW.mount.item)),
    parentOk: !!(FW.mount && FW.mount.item.mesh.parent === BIOME.objs.forest_items),
  };
  // 草原越野摩托极速 250 km/h
  chooseMap('grass'); __motoPlace();
  clr(); KEYS.tuck = true;
  let kmhGrass = 0;
  for (let i = 0; i < 60 * 12; i++) { updateFoot(1 / 60); kmhGrass = Math.max(kmhGrass, Math.abs(FW.mount.spd) * 3.6); if (FW.state !== 'mount') break; }
  out.grassMoto = { kmhMax: +kmhGrass.toFixed(1), spd: +(FW.mount ? FW.mount.spd * 3.6 : 0).toFixed(1), state: FW.state, map: G.map, x: +P.x.toFixed(0) };

  // ---------- 3. 森林东边界 → 雪原（snowfoot），摩托跟着过去 ----------
  chooseMap('forest'); __motoPlace();
  P.x = WORLD - 30; P.z = -650; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z); P.grounded = true; FW.mount.spd = 50;
  clr(); KEYS.tuck = true;
  for (let i = 0; i < 60 * 3 && biomeOf(G.map) === 'forest'; i++) updateFoot(1 / 60);
  out.forestCross = {
    map: G.map, state: FW.state, mtype: FW.mount ? FW.mount.type : null, x: +P.x.toFixed(0),
    inSnowList: !!(FW.mount && (BIOME.items.snow || []).includes(FW.mount.item)),
    parentOk: !!(FW.mount && FW.mount.item.mesh.parent === BIOME.objs.snow_items),
  };
  return out;
  function __motoPlace() {
    const list = BIOME.items[biomeOf(G.map)] || [];
    const it = list.find(o => o.type === 'moto');
    if (it) { it.taken = false; it.mesh.visible = true; P.x = it.x; P.z = it.z; P.y = terrainH(P.x, P.z); P.yaw = 0; P.grounded = true; FW.mount = { type: 'moto', item: it, spd: 0, air: false, vy: 0, visPitch: 0, visRoll: 0, wheels: null }; FW.state = 'mount'; FW.vy = 0; FW.tree = null; }
  }
});
console.log(JSON.stringify(res, null, 1));
let fail = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name, info === undefined ? '' : info); if (!cond) fail++; };
ok('snow_moto_top250', res.snowMoto.kmhMax > 246 && res.snowMoto.kmhMax <= 250.4, JSON.stringify(res.snowMoto));
ok('snow_moto_boost_cap250', res.snowMotoBoost > 246 && res.snowMotoBoost <= 250.4, res.snowMotoBoost);
ok('snow_moto_cross_to_grass', res.snowCross.sport === 'foot' && res.snowCross.map === 'grass' && res.snowCross.state === 'mount' && res.snowCross.mtype === 'moto' && res.snowCross.x < 0 && res.snowCross.spdKmh > 150, JSON.stringify(res.snowCross));
ok('snow_moto_left_at_edge', res.snowCross.snowX > 1400, res.snowCross.snowX);
ok('grass_cross_to_forest', res.grassCross.map === 'forest' && res.grassCross.state === 'mount' && res.grassCross.mtype === 'moto' && res.grassCross.inForestList && res.grassCross.parentOk, JSON.stringify(res.grassCross));
ok('grass_moto_top250', res.grassMoto.kmhMax > 246 && res.grassMoto.kmhMax <= 250.4, JSON.stringify(res.grassMoto));
ok('forest_cross_to_snow', res.forestCross.map === 'snowfoot' && res.forestCross.state === 'mount' && res.forestCross.mtype === 'moto' && res.forestCross.inSnowList && res.forestCross.parentOk, JSON.stringify(res.forestCross));
ok('no_page_errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close();
process.exit(fail ? 1 : 0);
