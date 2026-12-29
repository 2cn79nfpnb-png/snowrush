// v3.1 重影 A/B 验证：手动渲染两帧真帧（侧移 0.45m + 转 0.03rad），再用 FG 合成中点帧；
// 同时输出「旧版纯旋转重投影」的对照图。用法：node tools/v31_ghost_ab.mjs lite|15k
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const qual = process.argv[2] || 'lite';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate((q) => { localStorage.setItem('snowrush_qual_v1', q); localStorage.setItem('snowrush_fg_v1', '0'); }, qual);
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(1200);
await pg.evaluate(() => chooseMap('forest'));
await pg.waitForTimeout(2500);
// 停掉 rAF 主循环，改为手动驱动
await pg.evaluate(() => { window.requestAnimationFrame = () => 0; });
await pg.waitForTimeout(2500);
const info = await pg.evaluate(() => ({ post: POST.enabled, dual: POST.dualOn, x: +P.x.toFixed(1), z: +P.z.toFixed(1), y: +P.y.toFixed(1), map: G.map, sport: G.sport, state: FW.state }));
console.log('STATE', JSON.stringify(info));
// 开帧生成（走 setFrameGen → resizeFG 正式路径）
await pg.evaluate(() => { window.setFrameGen(2); window.requestAnimationFrame = () => 0; });
await pg.waitForTimeout(300);

// 两帧真帧：A = 当前相机，B = 右移 0.45m、右转 0.035rad、位置不变
const res = await pg.evaluate(async () => {
  const cam = W.camera;
  const e0 = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
  const poseA = { px: cam.position.x, py: cam.position.y, pz: cam.position.z, yaw: e0.y, pitch: e0.x, fov: cam.fov };
  const ry = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const ds = 0.45, dyaw = -0.035;
  const poseB = { px: poseA.px + ry.x * ds, py: poseA.py, pz: poseA.pz + ry.z * ds, yaw: poseA.yaw + dyaw, pitch: poseA.pitch, fov: poseA.fov };
  const setPose = (q) => {
    cam.position.set(q.px, q.py, q.pz);
    cam.rotation.set(q.pitch, q.yaw, 0, 'YXZ');
    cam.fov = q.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  };
  const real = (q) => { setPose(q); renderPost(W.scene, cam, G.time, 0.016, FG.target()); FG.commit(cam, performance.now()); };
  real(poseA);
  await new Promise(r => setTimeout(r, 60));
  real(poseB);
  const out = { w: FG.w, h: FG.h, swap: FG.swap, hasPrev: FG.hasPrev, real: FG.real, gen: FG.gen };
  return out;
});
console.log('AB', JSON.stringify(res));
// 等合成完屏 → 截图（这就是「中间帧」）
await pg.evaluate(() => { FG.generate(0.5); });
await pg.waitForTimeout(600);
await pg.screenshot({ path: `${ROOT}/shots/v31_ab_${qual}_mid.png` });
// 旧版（纯旋转、无深度）对照
await pg.evaluate(() => {
  FG.present(0.5, true);
  FG.mat.uniforms.uUseDepth.value = 0;
  W.renderer.setRenderTarget(null);
  W.renderer.render(FG.quadScene, FG.quadCam);
});
await pg.waitForTimeout(600);
await pg.screenshot({ path: `${ROOT}/shots/v31_ab_${qual}_mid_old.png` });
// 真帧 B
await pg.evaluate(() => { FG.present(0, false); });
await pg.waitForTimeout(600);
await pg.screenshot({ path: `${ROOT}/shots/v31_ab_${qual}_real.png` });
// 统计像素差：中间帧 vs 旧中间帧（平均绝对差），以及中间帧 vs 真帧B
const diff = await pg.evaluate(() => {
  const c = document.getElementById('gl');
  const gl = W.renderer.getContext();
  const read = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const buf = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf); return buf; };
  const stat = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return +(s / (a.length / 4) / 3).toFixed(2); };
  const u = FG.mat.uniforms;
  FG.present(0.5, true); const mid = read();
  u.uUseDepth.value = 0; W.renderer.setRenderTarget(null); W.renderer.render(FG.quadScene, FG.quadCam); const old = read();
  FG.present(0, false); const rb = read();
  u.uUseDepth.value = 1;
  return { mid_vs_old: stat(mid, old), mid_vs_realB: stat(mid, rb), old_vs_realB: stat(old, rb) };
});
console.log('DIFF', JSON.stringify(diff));
console.log('ERRS', JSON.stringify(errs.slice(0, 6)));
await b.close();