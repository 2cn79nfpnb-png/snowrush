// v3.6.0 build24 截图：高级选项（存档 导出/导入 + ARM 信息）、联机房间 HUD 徽标
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 1000, height: 480 }, deviceScaleFactor: 1.6, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'auto'); } catch (e) { } });
await ctx.addInitScript(() => {
  window.SnowRushNative = { deviceInfo: () => JSON.stringify({ native: true, sdk: 34, model: 'Pixel 9', hardware: 'qcom', soc: 'SM8750', cores: 8, ramMB: 12288, lowRam: false, maxHeapMB: 256, hz: 120, abi: 'arm64-v8a', abis: ['arm64-v8a', 'armeabi-v7a'], w: 2400, h: 1080, density: 420 }) };
  window.__ARM_TUNE_OVERRIDE__ = { gpu: 'Adreno (TM) 750' };
  window.__SAVE_RESTORE__ = 1;
});
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 200)));
// 先写一份带物资的 v2 存档，让存档面板有内容
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { SURV.inv.wood = 9; SURV.inv.stick = 4; SURV.inv.arrows = 12; SURV.hasBow = true; SURV_GOAL_STATE.done.firstTree = true; saveWrite(); });
await pg.reload({ waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await sleep(2500);
const restored = await pg.evaluate(() => ({ wood: SURV.inv.wood, arrows: SURV.inv.arrows, bow: SURV.hasBow }));
await pg.evaluate(() => { const t = document.getElementById('advToggle'); if (t) t.click(); });
await sleep(1200);
await pg.screenshot({ path: ROOT + '/shots/v36_b24_opts.png' });
const ui = await pg.evaluate(() => ({ note: (document.getElementById('armNote') || {}).textContent || '', opt: document.getElementById('optRow') ? document.getElementById('optRow').innerText.replace(/\n/g, ' | ').slice(0, 300) : '' }));
console.log(JSON.stringify({ restored, ui, errs: errs.slice(0, 4) }));
await b.close();
