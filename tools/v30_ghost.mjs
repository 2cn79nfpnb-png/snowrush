// 复现/验证：开帧生成 2× 行走时的重影（截图 & 帧数据）
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 300 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', 'lite'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
await pg.evaluate(() => { const btn = document.querySelector('#mapRow .mapBtn[data-map="grass"]'); if (btn) btn.click(); });
await pg.evaluate(() => localStorage.setItem('snowrush_fg_v1', '2'));
// 重新加载使 FG 读入 localStorage 后启动
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(200);
await pg.evaluate(() => { const btn = document.querySelector('#mapRow .mapBtn[data-map="grass"]'); if (btn) btn.click(); });
await pg.waitForTimeout(600);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.evaluate(() => window.setFrameGen(2));
await pg.waitForTimeout(1200);
console.log('FG state', await pg.evaluate(() => ({ on: G.fg.on, mul: G.fg.mul, hasPrev: FG.hasPrev, rt: FG.rt[0] && [FG.rt[0].width, FG.rt[0].height], real: FG.real, gen: FG.gen, kval: G.quality, post: POST.enabled })));
// 开走
await pg.evaluate(() => { KEYS.tuck = true; });
await pg.waitForTimeout(2500);
console.log('FG state2', await pg.evaluate(() => ({ real: FG.real, gen: FG.gen, p: [P.x, P.z].map(v => +v.toFixed(1)), realFps: +gFPS.realFps.toFixed(1), genFps: +gFPS.genFps.toFixed(1) })));
await pg.screenshot({ path: ROOT + '/shots/dbg_ghost_walk.png' });
await pg.waitForTimeout(700);
await pg.screenshot({ path: ROOT + '/shots/dbg_ghost_walk2.png' });
// 在 2K 画质下再试（POST 开）
await pg.evaluate(() => { KEYS.tuck = false; G.quality = '2k'; onQualityChanged(); });
await pg.waitForTimeout(1500);
await pg.evaluate(() => { KEYS.tuck = true; });
await pg.waitForTimeout(2500);
console.log('FG state3', await pg.evaluate(() => ({ real: FG.real, gen: FG.gen, realFps: +gFPS.realFps.toFixed(1), genFps: +gFPS.genFps.toFixed(1), post: POST.enabled })));
await pg.screenshot({ path: ROOT + '/shots/dbg_ghost_walk_2k.png' });
console.log('ERRS', errs.slice(0, 5));
await b.close();