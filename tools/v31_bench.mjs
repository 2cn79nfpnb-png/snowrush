// v3.1 帧率基准：固定画质/地图下测 3 秒 rAF 帧率（SwiftShader 软件渲染，只做前后对比）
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
await pg.waitForTimeout(400);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(800);
await pg.evaluate(() => { window.__fps = (ms) => new Promise(res => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(tick); }); });
const cases = [['grass', '2k'], ['grass', 'lite'], ['forest', '2k'], ['forest', 'lite'], ['snow', '2k'], ['snow', 'lite'], ['grass', 'auto']];
const out = [];
for (const [map, q] of cases) {
  await pg.evaluate(([map, q]) => {
    G.quality = q; onQualityChanged();
    if (map === 'snow') { chooseMap('snow'); }
    else chooseMap(map);
    KEYS.tuck = true;
  }, [map, q]);
  await pg.waitForTimeout(1200);
  const fps = await pg.evaluate(() => window.__fps(2600));
  const st = await pg.evaluate(() => ({ pr: +RES.pr.toFixed(2), dyn: +RES.dyn.toFixed(2), buf: [gFPS.bufW, gFPS.bufH], calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles, hud: document.getElementById('hud') ? 1 : 0 }));
  out.push({ map, q, fps, ...st });
  await pg.evaluate(() => { KEYS.tuck = false; });
  console.log(map, q, 'fps', fps, JSON.stringify(st));
}
console.log('ERRS', errs.slice(0, 4));
await b.close();