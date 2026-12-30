// v3.6.0 build24 资源释放 / 内存审计：用 W.renderer.info + 场景遍历统计 切换雪具、联机人偶进出（可见渲染）、切地图、猎物生成/清除 前后的 GPU 几何体/贴图/场景对象数
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'dist/web');
const PORT = 8935;
const BASE = `http://127.0.0.1:${PORT}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {};
let fail = 0;
const ok = (n, c, extra) => { out[n] = (c ? 'PASS ' : 'FAIL ') + (extra !== undefined ? JSON.stringify(extra) : ''); if (!c) fail++; };

const web = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', WEB], { stdio: 'ignore' });
await sleep(900);
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1 });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await pg.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'lite'); } catch (e) { } });
await pg.goto(BASE + 'index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await sleep(1200);

const RA = () => pg.evaluate(() => {
  const s = new Set(); let meshes = 0;
  W.scene.traverse(o => { if (o.geometry) s.add(o.geometry.uuid); if (o.isMesh || o.isSprite) meshes++; });
  return { geo: W.renderer.info.memory.geometries, tex: W.renderer.info.memory.textures, ch: W.scene.children.length, uq: s.size, meshes };
});
const delta = (a, b2) => ({ geo: b2.geo - a.geo, tex: b2.tex - a.tex, ch: b2.ch - a.ch, uq: b2.uq - a.uq, meshes: b2.meshes - a.meshes });

// 进入游戏（开始渲染、updateMP 生效）
await pg.click('#btnStart');
await sleep(800);

// A) 雪具切换 3 轮（ski→board→sled→skate→moto→tube）
const rides = await pg.evaluate(() => Object.keys(RIDES));
const a0 = await RA();
const rideRounds = [];
for (let r = 0; r < 3; r++) {
  for (const k of rides) { await pg.evaluate(k => { G.ride = k; rebuildRiderModel(true); }, k); }
  await sleep(800); rideRounds.push(await RA());
}
out.rideDeltas = rideRounds.map(x => delta(a0, x));
ok('rideNoLeak', rideRounds[1].geo - a0.geo <= 2 && rideRounds[2].geo <= rideRounds[1].geo + 1, { r1: rideRounds[1].geo - a0.geo, r2: rideRounds[2].geo - a0.geo, uq: rideRounds[2].uq - a0.uq });

// B) 联机人偶：3 个/轮，摆到附近可见渲染（上传 GPU）→ 移除（应释放几何体/材质/名字牌贴图）
const mpRounds = [];
for (let r = 0; r < 4; r++) {
  const m0 = await RA();
  await pg.evaluate(r => { for (let i = 0; i < 3; i++) mpAddPeer('audit' + r + '_' + i, '测' + i); }, r);
  await pg.evaluate(r => {
    for (let i = 0; i < 3; i++) {
      const p = MP.peers.get('audit' + r + '_' + i); if (!p) continue;
      p.has = true; p.m = G.map; p.sp = G.sport; p.fs = 0; p.tx = P.x + 4 + i * 2; p.ty = P.y; p.tz = P.z - 3; p.x = p.tx; p.y = p.ty; p.z = p.tz;
    }
  }, r);
  await sleep(900);
  const mid = await RA();
  await pg.evaluate(r => { for (let i = 0; i < 3; i++) mpRemovePeer('audit' + r + '_' + i); }, r);
  await sleep(500);
  const after = await RA();
  mpRounds.push({ visGeo: mid.geo - m0.geo, visTex: mid.tex - m0.tex, visMeshes: mid.meshes - m0.meshes, afterGeo: after.geo - m0.geo, afterTex: after.tex - m0.tex, afterMeshes: after.meshes - m0.meshes });
}
out.mpPeers = mpRounds;
const lastMp = mpRounds[3];
ok('mpPeerRendered', mpRounds[0].visGeo > 0 && mpRounds[0].visMeshes > 0, { visGeo: mpRounds[0].visGeo, visTex: mpRounds[0].visTex, visMeshes: mpRounds[0].visMeshes });
ok('mpPeerNoLeak', lastMp.afterGeo === 0 && lastMp.afterTex === 0 && lastMp.afterMeshes === 0, lastMp);

// C) 切地图 2 轮（9 张图）：第一轮是各图内容首次懒构建/上传；第二轮起应结构稳定（场景几何体/网格数不增长）
const maps = await pg.evaluate(() => SPORTS.map(s => s.id));
const mapRounds = [];
for (let r = 0; r < 2; r++) {
  for (const id of maps) { await pg.evaluate(id => chooseMap(id), id); await sleep(550); }
  await pg.evaluate(() => chooseMap('snow')); await sleep(550);
  mapRounds.push(await RA());
}
out.mapR1 = mapRounds[0]; out.mapR2 = mapRounds[1];
const mapD = delta(mapRounds[0], mapRounds[1]);
ok('mapStructStable', mapD.uq === 0 && mapD.meshes === 0 && mapD.ch === 0, mapD);
ok("mapGpuBounded", mapD.geo <= 30 && mapD.tex <= 0, { geo: mapD.geo, tex: mapD.tex });

// D) 草原：猎物两轮 各生成 8 只 → 清除（第 1 轮会建立物种模板缓存，第 2 轮应 0 增长）
await pg.evaluate(() => chooseMap('grass')); await sleep(800);
const huntRounds = [];
for (let r = 0; r < 2; r++) {
  const h0 = await RA();
  await pg.evaluate(() => { for (let i = 0; i < 8; i++) { const a = huntMake(i % 2 ? 'deer' : 'rabbit', P.x + 20 + i * 3, P.z + 12, 0); HUNT.herd.push(a); } });
  await sleep(500);
  const hMid = await RA();
  await pg.evaluate(() => huntClear());
  await sleep(500);
  const hAfter = await RA();
  huntRounds.push({ spawnGeo: hMid.geo - h0.geo, afterGeo: hAfter.geo - h0.geo, afterUq: hAfter.uq - h0.uq });
}
out.hunt = huntRounds;
ok('huntNoLeak', huntRounds[1].spawnGeo === 0 && huntRounds[1].afterGeo === 0, huntRounds[1]);

// E) 画面开销读数（lite 档，草原，SwiftShader 软渲染）
const ri = await pg.evaluate(() => ({ calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles, geo: W.renderer.info.memory.geometries, tex: W.renderer.info.memory.textures, progs: W.renderer.info.programs ? W.renderer.info.programs.length : -1, quality: G.quality, map: G.map }));
out.render = ri;
ok('noPageErrors', errs.length === 0, errs);
out.errs = errs;

await b.close(); web.kill('SIGKILL');
console.log(JSON.stringify(out, null, 1));
console.log(fail === 0 ? 'ALL PASS' : 'FAILED ' + fail);
process.exit(fail === 0 ? 0 : 1);
