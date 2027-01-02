// v3.10.0 build30 一片连续的雪世界：草原/森林雪地化 + 雪原三座新雪峰（落星峰/白鹿峰/望北峰）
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
await pg.waitForTimeout(400);

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } };

// 标题屏：地图按钮 + 出生点按钮
const title = await pg.evaluate(() => ({
  maps: [...document.querySelectorAll('#mapRow .mapBtn')].map(b => b.textContent.trim()),
  spawns: [...document.querySelectorAll('#spawnRow .pillBtn')].map(b => b.textContent.trim()),
}));
ok('标题地图改名：雪岭原野', title.maps.some(t => t.includes('雪岭原野')) && !title.maps.some(t => t.includes('苍翠草原')), title.maps);
ok('标题地图改名：雪境松林', title.maps.some(t => t.includes('雪境松林')) && !title.maps.some(t => t.includes('远古森林')), title.maps);
ok('出生点新增三座雪峰', title.spawns.join(',').includes('落星峰') && title.spawns.includes('白鹿峰') && title.spawns.includes('望北峰') && title.spawns.length === 8, title.spawns);

await pg.click('#btnStart'); await pg.waitForTimeout(500);

const res = await pg.evaluate(() => {
  const out = {};
  G.paused = false;
  out.peaks = SNOW_PEAKS.map(pk => {
    const h0 = terrainH_snow(pk.x, pk.z);
    // 沿下坡方向 220 m 明显更低（能一路滑下去）
    const h1 = terrainH_snow(pk.x + Math.sin(pk.yaw) * 220, pk.z + Math.cos(pk.yaw) * 220);
    // 峰顶 40 m 内高差小（能站人起滑）
    const hf = terrainH_snow(pk.x + Math.sin(pk.yaw) * 40, pk.z + Math.cos(pk.yaw) * 40);
    // 网格搜索：pk.x/pk.z 就是 300 m 内最高点（±3 m 内）
    let maxH = -1e9; for (let dz = -40; dz <= 40; dz += 5) for (let dx = -40; dx <= 40; dx += 5) { if (dx * dx + dz * dz > 40 * 40) continue; const h = terrainH_snow(pk.x + dx, pk.z + dz); if (h > maxH) maxH = h; }
    return { name: pk.name, h0: +h0.toFixed(1), hDown: +h1.toFixed(1), flat40: +(h0 - hf).toFixed(1), isTop: h0 >= maxH - 0.2 };
  });
  // 出生 5/6/7
  out.spawn = [];
  for (const w of [5, 6, 7]) {
    placePlayer(w);
    out.spawn.push({ w, x: +P.x.toFixed(0), z: +P.z.toFixed(0), y: +P.y.toFixed(1), want: +terrainH_snow(P.x, P.z).toFixed(1) });
  }
  // 草原 / 森林新雪峰
  out.grassPeaks = [[560, 620], [-760, 520], [700, -760]].map(([x, z]) => +(terrainH_grass(x, z) - terrainH_grass(x + 230, z + 60)).toFixed(1));
  out.forestPeaks = [[600, 560], [-780, -560], [-80, -1060]].map(([x, z]) => +(terrainH_forest(x, z) - terrainH_forest(x + 230, z + 60)).toFixed(1));

  // 雪地化：材质 cacheKey / 冰湖配色 / 名字 / 草毯隐藏
  chooseMap('grass');
  if (window.ensureBiome) ensureBiome('grass');
  out.grassKey = BIOME.terrain.grass ? BIOME.terrain.grass.material.customProgramCacheKey() : null;
  chooseMap('forest');
  if (window.ensureBiome) ensureBiome('forest');
  out.forestKey = BIOME.terrain.forest ? BIOME.terrain.forest.material.customProgramCacheKey() : null;
  out.grassName = biomeDisplayName('grass'); out.forestName = biomeDisplayName('forest');
  const sp = SPORTS.find(s => s.id === 'grass'), sf = SPORTS.find(s => s.id === 'forest'), ss = SPORTS.find(s => s.id === 'snow');
  out.sportNames = [sp.icon + sp.name, sf.icon + sf.name, ss.desc];
  out.carpet = (function () { try { window.updateBiomeGrassCarpet({ x: 0, y: 50, z: 0 }, 1); return !!(window.GRASS_CARPET && GRASS_CARPET.root); } catch (e) { return 'err:' + e; } })();

  // 三图边界高度一致（衔接带都压到 16 m）
  out.edges = [
    +terrainH_snow(1535.5, 0).toFixed(2), +terrainH_grass(1535.5, 0).toFixed(2), +terrainH_forest(1535.5, 0).toFixed(2),
    +terrainH_snow(0, 1535.5).toFixed(2), +terrainH_grass(0, 1535.5).toFixed(2), +terrainH_forest(0, 1535.5).toFixed(2),
  ];
  // 跨图切换仍然正常：草原向东飞 → 森林
  chooseMap('grass'); G.started = true;
  P.x = CROSS_LIM + 0.5; P.z = 0; P.y = 60;
  const crossed = crossBiomeByEdge();
  out.cross = { crossed, map: G.map };
  out.waterColors = (function () { try { const w = BIOME.water.grass; return w ? w.length : 0; } catch (e) { return 'err'; } })();

  // v3.10 滑翔伞落地 → 直接滑雪（三张雪图都适用）
  out.landing = {};
  for (const mp of ['grass', 'forest']) {
    chooseMap(mp); G.started = true;
    G.sport = 'paraglide'; G._pgMap = ''; G.map = mp;
    const lx = mp === 'grass' ? 150 : 60, lz = mp === 'grass' ? 700 : 700;
    P.x = lx; P.z = lz; P.y = terrainH(lx, lz); P.yaw = 0.4; P.speed = 12; P.vy = -1;
    landConvert('paraglide', terrainH(lx, lz));
    out.landing[mp] = { sport: G.sport, map: G.map, biome: biomeOf(G.map), y: +P.y.toFixed(1) };
    // 下车 → 当地徒步（不跳回雪原）
    snowDismount();
    out.landing[mp + '_dismount'] = { sport: G.sport, map: G.map };
    // 当地徒步再穿上雪具 → 仍然留在当地
    enterSnowRide('board', lx, lz, 0.3);
    out.landing[mp + '_reboard'] = { sport: G.sport, map: G.map };
  }
  chooseMap('snow'); G.started = true; G.sport = 'paraglide'; G.map = 'paraglide';
  P.x = 120; P.z = 400; P.y = terrainH(P.x, P.z); landConvert('paraglide', terrainH(P.x, P.z));
  out.landing.snow = { sport: G.sport, map: G.map };
  chooseMap('snow');
  return out;
});
console.log(JSON.stringify(res, null, 0));

ok('三座新雪峰都是真山（峰顶 40m 内即局部最高点、下坡 220m 掉 50m+、峰顶平缓）', res.peaks.every(p => p.isTop && p.h0 - p.hDown > 50 && p.flat40 < 25), res.peaks);
ok('落星峰 / 白鹿峰 / 望北峰出生点落在峰顶', res.spawn.every(s => Math.abs(s.y - s.want) < 0.01 && s.y > 200), res.spawn);
ok('雪岭原野 3 座新雪峰', res.grassPeaks.every(d => d > 30), res.grassPeaks);
ok('雪境松林 3 座新雪峰', res.forestPeaks.every(d => d > 30), res.forestPeaks);
ok('草原地形用雪地着色器', res.grassKey === 'xtreme-biome-snow-v1', res.grassKey);
ok('森林地形用雪地着色器', res.forestKey === 'xtreme-biome-snow-v1', res.forestKey);
ok('改名：雪岭原野 / 雪境松林', res.grassName.includes('雪岭原野') && res.forestName.includes('雪境松林'), [res.grassName, res.forestName]);
ok('SPORTS 改名 + 雪山 desc 提到三峰', res.sportNames[0].includes('雪岭原野') && res.sportNames[1].includes('雪境松林') && res.sportNames[2].includes('落星峰'), res.sportNames);
ok('草毯永不生成（雪原不长草）', res.carpet === false, res.carpet);
ok('三图边界等高 16m', res.edges.every(v => Math.abs(v - 16) < 0.05), res.edges);
ok('跨图切换仍正常', !!res.cross.crossed && res.cross.map === 'forest', res.cross);
ok('滑翔伞落雪岭原野 → 直接滑雪且留在该图', res.landing.grass.sport === 'snow' && res.landing.grass.map === 'grass' && res.landing.grass.biome === 'grass', res.landing.grass);
ok('滑翔伞落雪境松林 → 直接滑雪且留在该图', res.landing.forest.sport === 'snow' && res.landing.forest.map === 'forest' && res.landing.forest.biome === 'forest', res.landing.forest);
ok('落雪原 → 滑雪（原行为不变）', res.landing.snow.sport === 'snow' && res.landing.snow.map === 'snow', res.landing.snow);
ok('新雪原滑雪下车 → 当地徒步', res.landing.grass_dismount.map === 'grass' && res.landing.grass_dismount.sport === 'foot' && res.landing.forest_dismount.map === 'forest', [res.landing.grass_dismount, res.landing.forest_dismount]);
ok('新雪原徒步穿雪具 → 留在当地滑雪', res.landing.grass_reboard.map === 'grass' && res.landing.grass_reboard.sport === 'snow' && res.landing.forest_reboard.map === 'forest', [res.landing.grass_reboard, res.landing.forest_reboard]);
ok('无页面 JS 报错', errs.length === 0, errs.slice(0, 3));

console.log(`\n${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
