// v3.2 新功能验证：翼装/滑翔伞上下操控、坡面升力、草原热气流、越野吉普/全地形车（驾驶/氮气/飞坡/下车/落水）、无穿环文案
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 400)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { localStorage.setItem('snowrush_qual_v1', 'lite'); localStorage.setItem('snowrush_fg_v1', '0'); });
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(1000);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys, each) => {
    Object.assign(KEYS, keys || {});
    const n = Math.max(1, Math.round(secs * 30)), dt = 1 / 30;
    for (let i = 0; i < n; i++) {
      G.time += dt;
      updateSport(dt); updateSportCamera(dt);
      updateWorld(dt, CAM.pos, G.time);
      const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16;
      updateSunFollow(fx, terrainH(fx, fz), fz);
      applyCamera();
      if (each) each(i);
    }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
    return { st: FW.state, x: +P.x.toFixed(1), y: +P.y.toFixed(2), z: +P.z.toFixed(1), spd: +(P.speed || 0).toFixed(1), vy: +(P.vy || 0).toFixed(2) };
  };
});

// ---------- 1. 翼装峡谷：俯冲 / 拉起 ----------
const ws = await pg.evaluate(() => {
  chooseMap('wingsuit'); __step(0.3, {});
  __step(0.12, { jump: true });
  const fly = P.wsFly;
  const dive = __step(2.2, { tuck: true });
  const dSpd = P.speed, dVy = P.vy, dPitch = P.wsPitch;
  const pull = __step(1.6, { brake: true });
  const pSpd = P.speed, pVy = P.vy, pPitch = P.wsPitch;
  return { fly, dive: { spd: +dSpd.toFixed(1), vy: +dVy.toFixed(1), pitch: +dPitch.toFixed(2) }, pull: { spd: +pSpd.toFixed(1), vy: +pVy.toFixed(1), pitch: +pPitch.toFixed(2) }, rings: typeof W.wsRings, alt: document.getElementById('altTxt').textContent, bodyHasRing: document.body.innerText.includes('穿环') };
});
console.log('1 WINGSUIT', JSON.stringify(ws));

// ---------- 2. 滑翔伞：俯冲 / 拉伞 / 坡面升力 / 热气流 ----------
const pgT = await pg.evaluate(() => {
  chooseMap('paraglide');
  const w = W.pg;
  P.x = w.x; P.z = w.z + 30; P.yaw = 0; P.y = w.baseY + 140; P.pgPhase = 'fly'; P.pgFlyT = 1; P.pgSpeed = 11.4; P.pgSpiralT = 0; P.vy = 0;
  P.x = 600; P.z = 500; P.y = terrainH(600, 500) + 120;   // 远离 3 根热气流柱的位置，纯测气动
  __step(1.2, {});
  const base = { vy: +P.vy.toFixed(2), sp: +P.pgSpeed.toFixed(1), lift: +(P.pgClimb || 0).toFixed(2) };
  __step(2.0, { tuck: true });
  const dive = { vy: +P.vy.toFixed(2), sp: +P.pgSpeed.toFixed(1) };
  __step(0.7, { brake: true });
  const flare = { vy: +P.vy.toFixed(2), sp: +P.pgSpeed.toFixed(1), flare: +(P.pgFlare || 0).toFixed(2) };
  __step(2.5, { brake: true });
  const minSink = { vy: +P.vy.toFixed(2), sp: +P.pgSpeed.toFixed(1) };
  // 坡面升力：对着上坡方向
  const x = 600, z = 500, e = 6;
  const gx = (terrainH(x + e, z) - terrainH(x - e, z)) / (2 * e), gz = (terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e);
  const upYaw = Math.atan2(gx, gz);
  const ridge = +pgRidgeLift(x, z, upYaw, 13).toFixed(2), ridgeDown = +pgRidgeLift(x, z, upYaw + Math.PI, 13).toFixed(2);
  return { base, dive, flare, minSink, ridge, ridgeDown, bodyHasRing: document.body.innerText.includes('穿环') };
});
console.log('2 PARAGLIDE', JSON.stringify(pgT));

// ---------- 3. 草原：热气流 + 越野车 ----------
const grass = await pg.evaluate(() => {
  chooseMap('grass'); __step(0.2, {});
  const th = (BIOME.thermals.grass || []).length;
  const liftAtTh = +biomeLiftAt('grass', 37, 318, terrainH_grass(37, 318) + 60).toFixed(2);
  const items = footItems().filter(i => i.type === 'jeep' || i.type === 'atv').map(i => i.type + '@' + Math.round(i.x) + ',' + Math.round(i.z));
  return { th, liftAtTh, items };
});
console.log('3 GRASS', JSON.stringify(grass));

const jeep = await pg.evaluate(() => {
  footPlaceAt(10, 955.6, 0); __step(0.15, {});
  const near = nearestFootItem(3.6);
  footInteract();
  const mt = FW.mount;
  const wheels = []; mt.item.mesh.traverse(o => { if (o.userData && o.userData.wheel) wheels.push(o); });
  const w0 = wheels.length ? wheels[0].rotation.x : null;
  const r1 = __step(3.0, { tuck: true, boost: true });
  const wheelSpin = wheels.length ? +(wheels[0].rotation.x - w0).toFixed(2) : null;
  const pitch = +(mt.visPitch || 0).toFixed(3);
  const r2 = __step(1.2, { brake: true });
  const r3 = __step(0.3, {});
  footInteract();
  const after = { st: FW.state, mount: !!FW.mount, itemX: +mt.item.x.toFixed(1), itemMeshX: +mt.item.mesh.position.x.toFixed(1), playerX: +P.x.toFixed(1) };
  return { near: near && near.name, nearType: near && near.type, mountType: mt.type, wheels: wheels.length, wheelSpin, pitch, run: r1, brake: r2, coast: r3, after };
});
console.log('3b JEEP', JSON.stringify(jeep));

// ---------- 4. 全地形车 + 飞坡 + 落水 ----------
const atv = await pg.evaluate(() => {
  footPlaceAt(32, 999.6, 0); __step(0.15, {});
  const near = nearestFootItem(3.6);
  footInteract();
  const mt = FW.mount;
  const r = __step(2.4, { tuck: true });
  footInteract();
  return { near: near && near.name, mountType: mt.type, run: r, after: FW.state };
});
console.log('4 ATV', JSON.stringify(atv));

const jump = await pg.evaluate(() => {
  // 开吉普冲下跳水崖（24,318 顶 73m，朝湖心 180,320）
  const jit = footItems().find(i => i.type === 'jeep' && Math.abs(i.x - 34) < 5 && Math.abs(i.z - 334) < 5);
  footPlaceAt(jit.x, jit.z - 2.6, 0); __step(0.1, {});
  footInteract();
  const mt = FW.mount;
  P.yaw = Math.atan2(180 - jit.x, 320 - jit.z);   // 朝湖心开（会经过悬崖边）
  let airMax = 0, airFrames = 0, landed = false;
  __step(6.0, { tuck: true, boost: true }, () => {
    if (mt.air) { airFrames++; airMax = Math.max(airMax, P.y - terrainH(P.x, P.z)); }
    if (airFrames > 0 && !mt.air) landed = true;
  });
  const st = { state: FW.state, airMax: +airMax.toFixed(2), airFrames, landed, x: +P.x.toFixed(0), z: +P.z.toFixed(0), y: +P.y.toFixed(1), vehAt: mt.item ? [+mt.item.x.toFixed(0), +mt.item.z.toFixed(0)] : null };
  return st;
});
console.log('4b JUMP/WATER', JSON.stringify(jump));

console.log('ERRS', JSON.stringify(errs.slice(0, 8)));
await b.close();