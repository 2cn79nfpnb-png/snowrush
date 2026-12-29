// v3.3 狩猎功能自测：潜行/受惊/猎杀/计分/野猪冲撞/自然刷新/不进水
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const QUAL = process.env.QUAL || 'low';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate((q) => { localStorage.setItem('snowrush_qual_v1', q); localStorage.setItem('snowrush_fg_v1', '0'); }, QUAL);
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { document.querySelector('#mapRow .mapBtn[data-map="grass"]').click(); });
await pg.waitForTimeout(1200);
await pg.tap('#btnStart'); await pg.waitForTimeout(900);
await pg.evaluate(() => {
  G.paused = true;
  window.__step = (secs, keys) => {
    Object.assign(KEYS, keys || {});
    const n = Math.max(1, Math.round(secs * 30)), dt = 1 / 30;
    for (let i = 0; i < n; i++) {
      G.time += dt; updateSport(dt); updateSportCamera(dt); updateWorld(dt, CAM.pos, G.time);
      const fx = P.x + Math.sin(P.yaw) * 16, fz = P.z + Math.cos(P.yaw) * 16;
      updateSunFollow(fx, terrainH(fx, fz), fz); applyCamera();
    }
    for (const k of Object.keys(keys || {})) KEYS[k] = false;
    try { HUD.update(0.2); } catch (e) { }
  };
  footPlaceAt(20, 980, Math.PI); __step(0.2, {});
});
const out = {};
// 1) 自然刷新
await pg.evaluate(() => __step(9, {}));
out.natural = await pg.evaluate(() => ({
  n: HUNT.herd.length, species: HUNT.herd.map(a => a.key).join(','),
  onLand: HUNT.herd.every(a => Math.abs(a.y - terrainH(a.x, a.z)) < 0.05 && !(Math.hypot(a.x - B_GRASS_LAKE.x, a.z - B_GRASS_LAKE.z) < B_GRASS_LAKE.r * 1.05)),
  minD: +Math.min(...HUNT.herd.map(a => Math.hypot(a.x - P.x, a.z - P.z))).toFixed(0),
}));
// 2) 受惊逃跑：把一只鹿放在前方 9m，玩家静止
out.flee = await pg.evaluate(() => {
  huntClear();
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const a = __huntSpawnAt('deer', P.x + fx * 5, P.z + fz * 5, P.yaw + Math.PI);
  const d0 = Math.hypot(a.x - P.x, a.z - P.z);
  __step(1.2, {});
  const d1 = Math.hypot(a.x - P.x, a.z - P.z);
  return { stateAfter: a.state, d0: +d0.toFixed(1), d1: +d1.toFixed(1), fled: d1 > d0 + 3 };
});
// 3) 慢走潜行 vs 冲刺：放鹿在 16m 前方
out.stealth = await pg.evaluate(() => {
  huntClear(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const a = __huntSpawnAt('deer', P.x + fx * 15, P.z + fz * 15, P.yaw + Math.PI);
  __step(0.5, {});           // 站着不动，不惊动
  const st1 = a.state;
  __step(0.9, { tuck: true }); // 不按冲刺慢跑靠近 ~5.6m
  const st2 = a.state, d2 = Math.hypot(a.x - P.x, a.z - P.z);
  return { idleState: st1, afterWalkState: st2, d: +d2.toFixed(1) };
});
// 4) 猎杀：鹿 2 刀（短刀 1 伤）
out.killDeer = await pg.evaluate(() => {
  huntClear(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const a = __huntSpawnAt('deer', P.x + fx * 1.8, P.z + fz * 1.8, P.yaw + Math.PI);
  a.state = 'graze'; const s0 = G.score, h0 = HUNT.hunted;
  footAttack(); __step(0.45, {});
  const hp1 = a.hp, st1 = a.state;
  footAttack(); __step(0.3, {});
  return { hp1, st1, dead: a.state === 'dead', gain: G.score - s0, hunted: HUNT.hunted - h0, kills: JSON.stringify(HUNT.kills) };
});
// 5) 野兔 1 刀 + 野猪 3 刀并会冲撞
out.rabbitBoar = await pg.evaluate(() => {
  huntClear(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  __step(0.6, {});
  const r = __huntSpawnAt('rabbit', P.x + fx * 1.6, P.z + fz * 1.6, P.yaw + Math.PI); r.state = 'graze';
  footAttack(); __step(0.2, {});
  const rb = { dead: r.state === 'dead' };
  __step(3, {}); // 等兔子消失
  const b = __huntSpawnAt('boar', P.x + fx * 1.9, P.z + fz * 1.9, P.yaw + Math.PI); b.state = 'graze'; b.cd = 99;
  footAttack(); __step(0.05, {});
  const stAfterHit = b.state, hpAfterHit = b.hp;
  const p0 = { x: P.x, z: P.z };
  __step(1.2, {});       // 让野猪冲过来撞人
  const knockMoved = Math.hypot(P.x - p0.x, P.z - p0.z);
  // 追上它继续砍死
  let hp = b.hp, guard = 0;
  while (b.state !== 'dead' && guard++ < 8) {
    P.x = b.x - Math.sin(b.yaw) * 1.8; P.z = b.z - Math.cos(b.yaw) * 1.8; P.yaw = Math.atan2(b.x - P.x, b.z - P.z);
    __step(0.05, {}); footAttack(); __step(0.45, {});
  }
  return { rb, stAfterHit, hpAfterHit, knockMoved: +knockMoved.toFixed(2), boarDead: b.state === 'dead', guard, hunted: HUNT.hunted, score: G.score };
});
// 6) 森林也能刷
await pg.evaluate(() => { chooseMap('forest'); __step(0.4, {}); footPlaceAt(); __step(7, {}); });
out.forest = await pg.evaluate(() => ({ n: HUNT.herd.length, biome: HUNT.biome, species: HUNT.herd.map(a => a.key).join(',') }));
out.errs = errs.slice(0, 5);
console.log(JSON.stringify(out, null, 1));
await b.close();
