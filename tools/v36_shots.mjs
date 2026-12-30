// v3.6 截图：高级选项里的 ARM 优化信息 + 高档位草原画面
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 1000, height: 480 }, deviceScaleFactor: 1.6, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'auto'); } catch (e) { } });
await ctx.addInitScript(() => {
  window.SnowRushNative = { deviceInfo: () => JSON.stringify({ native: true, sdk: 34, model: 'Pixel 9', hardware: 'qcom', soc: 'SM8750', cores: 8, ramMB: 12288, lowRam: false, maxHeapMB: 256, hz: 120, abi: 'arm64-v8a', abis: ['arm64-v8a', 'armeabi-v7a'], w: 2400, h: 1080, density: 420 }) };
  window.__ARM_TUNE_OVERRIDE__ = { gpu: 'Adreno (TM) 750' };
});
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 200)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(3500);
await pg.evaluate(() => { const t = document.getElementById('advToggle'); if (t) t.click(); });
await pg.waitForTimeout(1200);
await pg.screenshot({ path: ROOT + '/shots/v36_arm_opts.png' });
const info = await pg.evaluate(() => ({ q: G.quality, tier: ARM_TUNE.tier, summary: ARM_TUNE.summary, pr: +RES.pr.toFixed(2), sub: (document.getElementById('fpsSub') || {}).textContent || '', note: (document.getElementById('armNote') || {}).textContent || '' }));
console.log(JSON.stringify(info));
await pg.evaluate(() => { const t = document.getElementById('advToggle'); if (t) t.click(); document.querySelector('#mapRow .mapBtn[data-map="grass"]').click(); });
await pg.waitForTimeout(1500);
await pg.tap('#btnStart'); await pg.waitForTimeout(2200);
await pg.screenshot({ path: ROOT + '/shots/v36_arm_grass.png' });
const info2 = await pg.evaluate(() => ({ map: G.map, sport: G.sport, chunks: (window.GRASS_CARPET && GRASS_CARPET.chunks.length) || 0, per: (window.GRASS_CARPET && GRASS_CARPET.chunks[0] && GRASS_CARPET.chunks[0].userData.per) || 0, sub: (document.getElementById('fpsSub') || {}).textContent || '' }));
console.log(JSON.stringify(info2));
console.log('ERRS', JSON.stringify(errs.slice(0, 5)));
await b.close();
