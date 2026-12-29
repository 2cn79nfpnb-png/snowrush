// v3.1 性能剖析：各阶段耗时 + drawcalls（SwiftShader 软件渲染，仅看相对占比）
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(500);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(800);
const res = await pg.evaluate(async () => {
  G.paused = true;
  const out = {};
  const prof = (mapId, spotIdx) => {
    if (mapId !== G.map) chooseMap(mapId);
    if (spotIdx !== undefined && BIOME_SPOTS[mapId] && BIOME_SPOTS[mapId][spotIdx]) teleportTo(mapId, BIOME_SPOTS[mapId][spotIdx]);
    else if (mapId === 'snow' && window.placeForSport) { placeForSport(); }
    const N = 12; const t = { sim: 0, world: 0, cam: 0, hud: 0, post: 0 };
    const info0 = { calls: 0, tris: 0 };
    for (let i = 0; i < 3; i++) { G.time += 1 / 30; updateSport(1 / 30); updateSportCamera(1 / 30); updateWorld(1 / 30, CAM.pos, G.time); applyCamera(); HUD.update(0.03); renderPost(W.scene, W.camera, G.time, 1 / 30); }
    for (let i = 0; i < N; i++) {
      let a = performance.now(); G.time += 1 / 30; updateSport(1 / 30); updateSportCamera(1 / 30); let c = performance.now(); t.sim += c - a;
      a = performance.now(); updateWorld(1 / 30, CAM.pos, G.time); c = performance.now(); t.world += c - a;
      a = performance.now(); HUD.update(0.03); c = performance.now(); t.hud += c - a;
      a = performance.now(); renderPost(W.scene, W.camera, G.time, 1 / 30); c = performance.now(); t.post += c - a;
    }
    const inf = W.renderer.info.render;
    for (const k in t) t[k] = +(t[k] / N).toFixed(1);
    return { t, calls: inf.calls, tris: inf.triangles, pr: +RES.pr.toFixed(2), buf: [gFPS.bufW, gFPS.bufH], quality: G.quality, map: G.map };
  };
  out.grass2k = prof('grass', 0);
  out.forest2k = prof('forest', 0);
  out.snow2k = prof('snow');
  out.skydive2k = prof('skydive');
  G.quality = 'lite'; onQualityChanged();
  out.grassLite = prof('grass', 0);
  out.forestLite = prof('forest', 0);
  out.snowLite = prof('snow');
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log('ERRS', errs.slice(0, 4));
await b.close();