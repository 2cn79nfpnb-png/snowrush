import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console:' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(400);
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k')); await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(700);
await pg.evaluate(() => chooseMap('freefly'));
await pg.tap('#btnStart'); await pg.waitForTimeout(700);

// 把游戏暂停（物理冻结），把 rAF 循环里的 renderPost 静音，由脚本手动驱动「真帧 → 中间帧」管线
await pg.evaluate(() => {
  G.paused = true;
  window.__rp = renderPost;
  window.renderPost = () => { };
  window.__snap = () => {
    const c = document.createElement('canvas'); c.width = 180; c.height = 84;
    const g = c.getContext('2d'); g.drawImage(W.renderer.domElement, 0, 0, 180, 84);
    const d = g.getImageData(0, 0, 180, 84).data; const o = [];
    for (let i = 0; i < d.length; i += 4) o.push(d[i], d[i + 1], d[i + 2]);
    return o;
  };
  window.__real = (t) => {
    updateSport(1 / 60); updateSportCamera(1 / 60); updateWorld(1 / 60, CAM.pos, G.time); applyCamera();
    window.__rp(W.scene, W.camera, G.time, 1 / 60, FG.target());
    FG.commit(W.camera, t); FG.real++;
  };
  window.__diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  window.__luma = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };
});

const R = await pg.evaluate(() => {
  const out = {};
  P.jumpBufT = 0.2;                                 // 助跑起飞
  for (let i = 0; i < 50; i++) { updateSport(1 / 60); updateSportCamera(1 / 60); }   // 先让它飞起来
  setFrameGen(2);
  out.fgOn = G.fg.on; out.mul = G.fg.mul; out.rt = !!FG.rt[0]; out.fgSize = [FG.w, FG.h]; out.buf = [gFPS.bufW, gFPS.bufH];
  // —— 真帧 A ——
  __real(1000); const A = __snap();
  // —— 真帧 B（中间隔 2 个物理 tick，模拟 2× 帧生成里真帧只跑一半节奏）——
  updateSport(1 / 60); updateSport(1 / 60); updateSportCamera(1 / 60); updateSportCamera(1 / 60);
  __real(2000); const B = __snap();
  FG.present(0, false); const Bc = __snap();
  FG.present(0.5, false); const Bc2 = __snap();
  FG.generate(0.5); const M = __snap();             // p=0.5 中间帧
  FG.present(1, true); const M1 = __snap();         // p=1 应≈B
  FG.present(0, true); const M0 = __snap();         // p=0 应≈A
  out.luma = { A: +__luma(A).toFixed(1), B: +__luma(B).toFixed(1), M: +__luma(M).toFixed(1) };
  out.diff = { AB: +__diff(A, B).toFixed(2), AM: +__diff(A, M).toFixed(2), BM: +__diff(B, M).toFixed(2), B_Bc: +__diff(B, Bc).toFixed(2), M0_A: +__diff(M0, A).toFixed(2), M1_B: +__diff(M1, B).toFixed(2), Bc_Bc2: +__diff(Bc, Bc2).toFixed(2) };
  out.gen = FG.gen; out.real = FG.real; out.hasPrev = FG.hasPrev; out.swap = FG.swap; out.tReal = FG.tReal;
  FG.present(0.5, true);                            // 让屏幕上停在中间帧，供截图
  return out;
});
console.log('FG2x', JSON.stringify(R));
await pg.waitForTimeout(300);
await pg.screenshot({ path: ROOT + '/shots/v20_fg_mid.png' });

// —— 3× 帧生成 + 低画质（POST 关）路径 ——
const R3 = await pg.evaluate(() => {
  const out = {};
  G.quality = 'low'; onQualityChanged();
  setFrameGen(3);
  out.rtLow = !!FG.rt[0]; out.fgSize = [FG.w, FG.h]; out.buf = [gFPS.bufW, gFPS.bufH]; out.mul = G.fg.mul; out.post = G.post;
  __real(3000); const A = __snap();
  updateSport(1 / 60); updateSportCamera(1 / 60);
  __real(4000); const B = __snap();
  FG.generate(1 / 3); const M = __snap();
  out.luma = { A: +__luma(A).toFixed(1), B: +__luma(B).toFixed(1), M: +__luma(M).toFixed(1) };
  out.diff = { AB: +__diff(A, B).toFixed(2), AM: +__diff(A, M).toFixed(2), BM: +__diff(B, M).toFixed(2) };
  FG.present(0.5, true);
  return out;
});
console.log('FG3x-low', JSON.stringify(R3));
await pg.waitForTimeout(300);
await pg.screenshot({ path: ROOT + '/shots/v20_fg_3x_low.png' });
console.log('ERRS', errs.join(' | ') || 'none');
await b.close();
