// v3.1 快速自检：POST 深度/FXAA 状态、启动即恢复帧生成时 RT 是否就绪、无 WebGL 报错
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { localStorage.setItem('snowrush_qual_v1', '2k'); localStorage.setItem('snowrush_fg_v1', '2'); });
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(1500);
let st = await pg.evaluate(() => ({
  gl2: W.renderer.capabilities.isWebGL2, depthOK: POST.depthOK, fxaa: POST.useFxaa, msaa: POST.msaa,
  sceneRT: !!POST.sceneRT, depthTex: !!(POST.sceneRT && POST.sceneRT.depthTexture), dual: POST.dualOn, sceneRT2: !!POST.sceneRT2,
  fgOn: G.fg.on, fgMul: G.fg.mul, fgRT: FG.rt.map(r => r ? [r.width, r.height, !!r.depthTexture] : null), hasPrev: FG.hasPrev,
  fgOK: FG.ok, depthFG: FG.depthOK, real: FG.real, gen: FG.gen, dyn: RES.dyn, pr: RES.pr, buf: [gFPS.bufW, gFPS.bufH],
}));
console.log('AFTER_START', JSON.stringify(st));
// 跑几帧，确认 present / commit 正常（FG 真帧计数增长、无报错）
await pg.waitForTimeout(2500);
st = await pg.evaluate(() => ({ real: FG.real, gen: FG.gen, hasPrev: FG.hasPrev, swap: FG.swap, calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles }));
console.log('RUN', JSON.stringify(st));
// 手动验证中间帧合成：用 0.5 插值 present 一次，确认 shader 编译并执行（gen+1）
const gen = await pg.evaluate(() => { try { FG.generate(0.5); return FG.gen; } catch (e) { return 'ERR ' + e; } });
console.log('GEN', gen);
// 关掉帧生成 → 应释放 FG.rt 与 POST.sceneRT2
await pg.evaluate(() => window.setFrameGen(0));
await pg.waitForTimeout(300);
st = await pg.evaluate(() => ({ fgOn: G.fg.on, fgRT: FG.rt.map(r => !!r), dual: POST.dualOn, sceneRT2: !!POST.sceneRT2, ls: localStorage.getItem('snowrush_fg_v1') }));
console.log('FG_OFF', JSON.stringify(st));
// 切 lite 画质（POST 关闭）→ 开帧生成 → 应退回 FG.rt 自带深度
await pg.evaluate(() => { localStorage.setItem('snowrush_qual_v1', 'lite'); localStorage.setItem('snowrush_fg_v1', '2'); });
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(1500);
st = await pg.evaluate(() => ({ post: POST.enabled, dual: POST.dualOn, fgOn: G.fg.on, fgRT: FG.rt.map(r => r ? [r.width, r.height, !!r.depthTexture] : null), hasPrev: FG.hasPrev, real: FG.real, gen: FG.gen, pr: RES.pr, dyn: RES.dyn }));
console.log('LITE_FG', JSON.stringify(st));
console.log('ERRS', JSON.stringify(errs.slice(0, 8)));
await b.close();
