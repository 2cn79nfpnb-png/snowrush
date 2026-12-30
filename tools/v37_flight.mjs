// v3.7.0 build25 飞行玩法自测：滑翔伞 / 跳伞手动收伞→俯冲→再开伞、雪地平稳落地转滑雪、三图等高衔接跨生态飞行、滑翔伞提速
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
  const clr = () => { KEYS.tuck = KEYS.brake = KEYS.jump = KEYS.left = KEYS.right = KEYS.boost = KEYS.grab = false; TOUCH.tuck = TOUCH.brake = TOUCH.jump = false; };
  const step = (sec, k = {}) => { clr(); Object.assign(KEYS, k); const dt = 1 / 60, n = Math.round(sec / dt); for (let i = 0; i < n; i++) updateSport(dt); };
  const runUntil = (fn, sec, upd) => { clr(); const dt = 1 / 60, n = Math.round(sec / dt); for (let i = 0; i < n && fn(); i++) (upd || updateSport)(dt); };
  const upYaw = (x, z, e = 8) => { const gx = (terrainH(x + e, z) - terrainH(x - e, z)) / (2 * e), gz = (terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e); return Math.atan2(gx, gz); };
  // 找一块干地 + 无热气流的位置当降落场
  const findLand = (fnH, b) => {
    for (let x = -900; x <= 900; x += 100) for (let z = -900; z <= 900; z += 100) {
      const h = fnH(x, z); const wd = waterDef(b);
      if (wd && Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.6) continue;
      if (h < 20) continue;
      if ((b === 'snow' ? pgLiftAt(x, z, h + 12) : biomeLiftAt(b, x, z, h + 12)) > 0.05) continue;
      let blocked = false; const T = BIOME.trees[b];
      if (T) for (const t of T.list) { if (t.alive && Math.hypot(t.x - x, t.z - z) < 8) { blocked = true; break; } }
      if (!blocked) return { x, z };
    }
    return { x: 0, z: 0 };
  };

  // ---------- A. 三图边界等高（衔接处） ----------
  out.seam = {
    edge16: [terrainH_snow(1536, 0), terrainH_grass(-1536, 0), terrainH_forest(1536, 0), terrainH_forest(-1536, 0), terrainH_grass(1536, 0), terrainH_snow(-1536, 0)].map(v => +v.toFixed(3)),
    snowR: +terrainH_snow(1535.2, 40).toFixed(2), grassL: +terrainH_grass(-1535.2, 40).toFixed(2),
    grassR: +terrainH_grass(1535.2, -80).toFixed(2), forestL: +terrainH_forest(-1535.2, -80).toFixed(2),
    forestR: +terrainH_forest(1535.2, 120).toFixed(2), snowL: +terrainH_snow(-1535.2, 120).toFixed(2),
  };

  // ---------- B. 滑翔伞提速：配平 14.2 / 加速 21.5 / 减速 8.2 ----------
  chooseMap('paraglide');
  P.x = 600; P.z = 500; P.yaw = 0; P.y = terrainH(600, 500) + 260;
  P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgT = 1; P.pgSpeed = 14.2; P.vy = 0; P.pgSpiralT = 0; P.pgSpiralOn = false; P.pgCut = false; P.pgOpenT = 0; P._pgJmpEdge = false; P.grounded = false;
  step(3.0, {});
  out.trimSpd = +P.pgSpeed.toFixed(2); out.trimVy = +P.vy.toFixed(2);
  step(3.0, { tuck: true });
  out.fastSpd = +P.pgSpeed.toFixed(2);
  step(5.0, { brake: true });
  out.slowSpd = +P.pgSpeed.toFixed(2);

  // ---------- C. 滑翔伞手动收伞 → 俯冲 → 再开伞（充气掉高） ----------
  chooseMap('paraglide');
  P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgSpeed = 14.2; P.pgCut = false; P.pgOpenT = 0; P._pgJmpEdge = false; P.vy = -1.5;
  P.x = 600; P.z = 500; P.yaw = 0; P.y = terrainH(600, 500) + 260; P.grounded = false;
  const y0 = P.y;
  step(1 / 60, { jump: true });
  out.cutOn = { cut: !!P.pgCut, wingVis: W.pg.wing.visible, y: +(y0 - P.y).toFixed(2) };
  step(1.2, {});
  out.cutDive = { cut: !!P.pgCut, drop: +(y0 - P.y).toFixed(1), vy: +P.vy.toFixed(1), wingVis: W.pg.wing.visible };
  HUD._slowT = 0; HUD.update(0.016);   // 收伞状态下的 HUD 文案
  out.altTipCut = document.getElementById('altTxt').textContent;
  out.prTipCut = document.getElementById('prompt').innerHTML;
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  out.reopened = { cut: !!P.pgCut, openT: +P.pgOpenT.toFixed(2), wingVis: W.pg.wing.visible };
  out.inflateVy = { firstFrame: +P.vy.toFixed(1) };
  step(1.3, {});
  out.inflateVy.recovered = +P.vy.toFixed(1);

  // ---------- D. 滑翔伞高空平稳落到雪地 → 直接转滑雪 ----------
  chooseMap('paraglide');
  P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgT = 1; P.pgSpeed = 14.2; P.pgCut = false; P.pgOpenT = 0; P._pgJmpEdge = false; P.vy = -1.6;
  const landSnow = findLand(terrainH_snow, 'snow');
  P.x = landSnow.x; P.z = landSnow.z; P.yaw = upYaw(P.x, P.z); P.y = terrainH(P.x, P.z) + 26; P.grounded = false;
  runUntil(() => G.sport === 'paraglide', 40);
  out.snowLandSpot = landSnow;
  out.snowLand = { sport: G.sport, map: G.map, grounded: P.grounded, ride: G.ride, modelRide: P.modelRide, dy: +(P.y - terrainH(P.x, P.z)).toFixed(2), y: +P.y.toFixed(1) };

  // ---------- E. 收伞后贴地才开伞 → 充气来不及 → 摔回起飞台 ----------
  chooseMap('paraglide');
  P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgSpeed = 15; P.pgCut = false; P.pgOpenT = 0; P._pgJmpEdge = false; P.vy = -1.5;
  P.x = landSnow.x; P.z = landSnow.z; P.yaw = upYaw(P.x, P.z); P.y = terrainH(P.x, P.z) + 8.5; P.grounded = false;
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  for (let i = 0; i < 18; i++) updateSport(1 / 60);
  const yBeforeOpen = P.y - terrainH(P.x, P.z);
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  for (let i = 0; i < 60 * 8 && G.sport === 'paraglide' && P.pgPhase === 'fly'; i++) updateSport(1 / 60);
  out.lowOpen = { altAtOpen: +yBeforeOpen.toFixed(1), sport: G.sport, map: G.map, phase: P.pgPhase };

  // ---------- F. 滑翔伞从雪原东边界飞出 → 切草原（对侧镜像坐标，高度保持） ----------
  chooseMap('paraglide');
  P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgT = 1; P.pgSpeed = 18; P.pgCut = false; P.pgOpenT = 0; P._pgJmpEdge = false; P.vy = 0;
  P.x = WORLD - 8; P.z = 200; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z) + 70; P.grounded = false;
  runUntil(() => G.map === 'paraglide', 6);
  out.crossSG = { map: G.map, sport: G.sport, x: +P.x.toFixed(1), alt: +(P.y - terrainH(P.x, P.z)).toFixed(1), terrain: +terrainH(P.x, P.z).toFixed(1) };

  // ---------- G. 在草原平稳着陆 → 自动转徒步（不切图） ----------
  const landGrass = findLand(terrainH_grass, 'grass');
  P.x = landGrass.x; P.z = landGrass.z; P.yaw = upYaw(P.x, P.z); P.pgSpeed = 14.2; P.vy = -1.5; P.pgOpenT = 0; P.y = terrainH(P.x, P.z) + 22; P.grounded = false;
  runUntil(() => G.sport === 'paraglide', 30);
  out.grassLand = { map: G.map, sport: G.sport, state: FW.state, grounded: P.grounded, spot: landGrass };

  // ---------- H. 徒步滑翔伞在草原东边界飞出 → 切森林 ----------
  chooseMap('grass');
  FW.inv.pg = true; FW.state = 'pg'; FW.pgSpeed = 19; FW.pgRoll = 0; FW.vy = 0; FW.mount = null; FW.tree = null;
  P.x = WORLD - 10; P.z = 100; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z) + 50; P.grounded = false;
  runUntil(() => G.map === 'grass', 5, updateFoot);
  out.crossGF = { map: G.map, state: FW.state };

  // ---------- I. 徒步地面跑出森林东边界 → 回到雪原（snowfoot） ----------
  chooseMap('forest');
  let zGood = 60;
  for (let zc = -700; zc <= 700; zc += 25) {
    let okp = true;
    for (const t of BIOME.trees.forest.list) { if (!t.alive) continue; if (t.x > 1490 && Math.abs(t.z - zc) < 7) { okp = false; break; } }
    if (okp) { zGood = zc; break; }
  }
  P.x = WORLD - 26; P.z = zGood; P.yaw = Math.PI / 2; P.y = terrainH(P.x, P.z); P.grounded = true;
  FW.state = 'ground'; FW.gSpd = 9; FW.mount = null; FW.tree = null;
  clr(); KEYS.tuck = true;
  for (let i = 0; i < 60 * 6 && biomeOf(G.map) === 'forest'; i++) updateFoot(1 / 60);
  clr();
  out.runCross = { map: G.map, sport: G.sport, state: FW.state, x: +P.x.toFixed(1) };

  // ---------- J. 跳伞：开伞 → 收伞高速俯冲 → 再开伞 ----------
  chooseMap('skydive');
  clr(); updateSport(1 / 60);
  out.skyFree = { phase: SKY.phase, map: G.map };
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  step(0.6, {});
  out.skyOpen = { phase: SKY.phase, spd: +SKY.spd.toFixed(1) };
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  step(0.25, {});
  out.skyCut = { phase: SKY.phase, spd: +SKY.spd.toFixed(0), vy: +SKY.vy.toFixed(0), wingVis: W.pg.wing.visible };
  step(0.5, {});
  out.skyCutDive = { phase: SKY.phase, spd: +SKY.spd.toFixed(0), vy: +SKY.vy.toFixed(0) };
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  step(0.4, {});
  out.skyReopen = { phase: SKY.phase, spd: +SKY.spd.toFixed(1) };

  // ---------- K. 跳伞伞平稳落到雪地 → 直接转滑雪 ----------
  chooseMap('skydive');
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  P.x = landSnow.x; P.z = landSnow.z; P.yaw = upYaw(P.x, P.z); P.y = terrainH(P.x, P.z) + 16; SKY.spd = 14.2; SKY.roll = 0; P._skyCutT = 0; P.grounded = false;
  runUntil(() => G.sport === 'skydive', 14);
  out.skyLandSnow = { sport: G.sport, map: G.map, grounded: P.grounded, ride: G.ride };

  // ---------- L. 跳伞从雪原南边界俯冲飞出 → 切草原，再在草原开伞平稳落地 → 转徒步 ----------
  chooseMap('skydive');
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;
  step(0.5, {});
  P.x = 100; P.z = WORLD - 12; P.yaw = 0; P.y = terrainH(P.x, P.z) + 300; P._skyCutT = 0;
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;   // 收伞
  runUntil(() => G.sport === 'skydive', 4);
  out.skyCross = { map: G.map, phase: SKY.phase, z: +P.z.toFixed(1), alt: +(terrainH(P.x, P.z)).toFixed(1) };
  step(0.6, {});
  KEYS.jump = true; updateSport(1 / 60); KEYS.jump = false;   // 开伞
  step(0.9, {});
  P.x = landGrass.x; P.z = landGrass.z; P.y = terrainH(P.x, P.z) + 18; SKY.spd = 14.2; SKY.roll = 0; P.yaw = upYaw(P.x, P.z);
  runUntil(() => G.sport === 'skydive', 16);
  out.skyLandGrass = { sport: G.sport, map: G.map, state: FW.state };

  return out;
});

console.log(JSON.stringify(res, null, 1));
let fail = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name, info === undefined ? '' : info); if (!cond) fail++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
ok('seam_edge_16m', res.seam.edge16.every(v => near(v, 16, 0.01)), res.seam.edge16.join(','));
ok('seam_snow_grass', near(res.seam.snowR, res.seam.grassL, 0.6), res.seam.snowR + ' vs ' + res.seam.grassL);
ok('seam_grass_forest', near(res.seam.grassR, res.seam.forestL, 0.6), res.seam.grassR + ' vs ' + res.seam.forestL);
ok('seam_forest_snow', near(res.seam.forestR, res.seam.snowL, 0.6), res.seam.forestR + ' vs ' + res.seam.snowL);
ok('pg_trim_speed', near(res.trimSpd, 14.2, 0.4), res.trimSpd);
ok('pg_fast_speed', near(res.fastSpd, 21.5, 0.8), res.fastSpd);
ok('pg_slow_speed', near(res.slowSpd, 8.2, 0.5), res.slowSpd);
ok('pg_cut_on', res.cutOn.cut && res.cutOn.wingVis === false, JSON.stringify(res.cutOn));
ok('pg_cut_dive_fast', res.cutDive.cut && res.cutDive.drop > 15 && res.cutDive.vy < -14, JSON.stringify(res.cutDive));
ok('pg_cut_alt_tip', /收伞俯冲/.test(res.altTipCut || '') && /开伞/.test(res.prTipCut || ''), res.altTipCut + ' | ' + res.prTipCut.slice(0, 60));
ok('pg_reopen', res.reopened.cut === false && res.reopened.openT > 0.7 && res.reopened.wingVis === true, JSON.stringify(res.reopened));
ok('pg_reopen_inflate_penalty', res.inflateVy.firstFrame < -10 && res.inflateVy.recovered > -4, JSON.stringify(res.inflateVy));
ok('pg_snow_land_to_ski', res.snowLand.sport === 'snow' && res.snowLand.map === 'snow' && res.snowLand.grounded && res.snowLand.modelRide === res.snowLand.ride, JSON.stringify(res.snowLand));
ok('pg_low_open_crash', res.lowOpen.sport === 'paraglide' && res.lowOpen.phase === 'ground' && res.lowOpen.map === 'paraglide', JSON.stringify(res.lowOpen));
ok('pg_cross_snow_grass', res.crossSG.map === 'grass' && res.crossSG.sport === 'paraglide' && res.crossSG.x < 0 && res.crossSG.alt > 50, JSON.stringify(res.crossSG));
ok('pg_grass_land_foot', res.grassLand.map === 'grass' && res.grassLand.sport === 'foot' && res.grassLand.state === 'ground', JSON.stringify(res.grassLand));
ok('foot_pg_cross_grass_forest', res.crossGF.map === 'forest' && res.crossGF.state === 'pg', JSON.stringify(res.crossGF));
ok('foot_run_cross_forest_snow', biomeMatch(res.runCross.map, ['snowfoot', 'snow']) && res.runCross.sport === 'foot' && res.runCross.state === 'ground', JSON.stringify(res.runCross));
ok('sky_open', res.skyFree.phase === 'free' && res.skyOpen.phase === 'canopy', JSON.stringify(res.skyOpen));
ok('sky_cut', res.skyCut.phase === 'free' && res.skyCut.spd >= 28 && res.skyCut.wingVis === false, JSON.stringify(res.skyCut));
ok('sky_cut_dive', res.skyCutDive.spd > 45 && res.skyCutDive.vy < -40, JSON.stringify(res.skyCutDive));
ok('sky_reopen', res.skyReopen.phase === 'canopy' && near(res.skyReopen.spd, 14.2, 2), JSON.stringify(res.skyReopen));
ok('sky_land_snow_to_ski', res.skyLandSnow.sport === 'snow' && res.skyLandSnow.map === 'snow' && res.skyLandSnow.grounded, JSON.stringify(res.skyLandSnow));
ok('sky_cross_to_grass', res.skyCross.map === 'grass' && res.skyCross.z < 0, JSON.stringify(res.skyCross));
ok('sky_land_grass_foot', res.skyLandGrass.map === 'grass' && res.skyLandGrass.sport === 'foot' && res.skyLandGrass.state === 'ground', JSON.stringify(res.skyLandGrass));
ok('no_page_errors', errs.length === 0, errs.slice(0, 4).join(' | '));
function biomeMatch(map, arr) { return arr.includes(map); }
await b.close();
process.exit(fail ? 1 : 0);
