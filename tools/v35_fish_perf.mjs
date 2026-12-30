// v3.5 钓鱼 / 营地睡觉 / 目标成就 / 性能守护 自测
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => { localStorage.setItem('snowrush_qual_v1', 'low'); localStorage.setItem('snowrush_fg_v1', '0'); });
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
  // 找草原镜月湖岸边：从湖心往 +X 扫到不是水的地方
  const wd = B_GRASS_LAKE; let shore = null;
  for (let d = wd.r * 0.7; d < wd.r * 1.4; d += 0.5) {
    const x = wd.x + d, z = wd.z;
    if (!isWaterAt(x, z, 'grass')) { shore = { x: x + 1.6, z }; break; }
  }
  window.__shore = shore;
  window.__faceLake = () => Math.atan2(wd.x - P.x, wd.z - P.z);
  footPlaceAt(shore.x, shore.z, Math.atan2(wd.x - shore.x, wd.z - shore.z)); __step(0.2, {});
});
const out = {};
// 1) 合成鱼竿 + 装备 + 按钮文字
out.rod = await pg.evaluate(() => {
  SURV.inv.stick = 4; SURV.inv.fiber = 4; SURV.hasRod = false;
  survCraft('rod');
  const has = SURV.hasRod, g = !!SURV_GOAL_STATE.done.fishRod;
  survEquipWeapon('rod');
  return { has, goalFishRod: g, weapon: FW.weapon, btn: document.getElementById('bGrab').innerText.replace(/\n/g, ' '), stick: SURV.inv.stick, fiber: SURV.inv.fiber };
});
// 2) 面向湖抛竿 → 等 → 咬钩 → 收竿
out.catch = await pg.evaluate(() => {
  const before = { fish: SURV.inv.fish, score: G.score };
  fishAction();
  const s1 = FISH.state;
  __step(0.9, {});
  const s2 = FISH.state, bobY = +FISH.bob.position.y.toFixed(2);
  FISH.wait = 0.05; __step(0.15, {});
  const s3 = FISH.state;
  fishAction();
  return { s1, s2, bobY, s3, s4: FISH.state, fish: SURV.inv.fish - before.fish, caught: SURV.stats.fish, scoreGain: G.score - before.score, goalFish: !!SURV_GOAL_STATE.done.fish, last: FISH.last };
});
// 3) 没咬钩就收竿 / 错过咬钩鱼跑掉 / 背对湖抛不出
out.miss = await pg.evaluate(() => {
  fishAction(); __step(0.9, {}); const w = FISH.state;
  fishAction(); const afterReel = FISH.state;               // 没收竿就收线
  fishAction(); __step(0.9, {}); FISH.wait = 0.05; __step(0.12, {}); const bite = FISH.state;
  __step(1.3, {}); const afterMiss = FISH.state;            // 错过咬钩
  P.yaw += Math.PI; __step(0.05, {}); fishAction(); const back = FISH.state; P.yaw -= Math.PI;
  return { w, afterReel, bite, afterMiss, back };
});
// 4) 钓鱼竿提示文字
out.prompt = await pg.evaluate(() => { __step(0.05, {}); return { txt: (footPrompt().prHtml || '').slice(0, 40), fishState: FISH.state }; });
// 5) 生火 + 烤鱼 + 吃 + 睡觉 + 营地重生
out.camp = await pg.evaluate(() => {
  survEquipWeapon('knife');
  SURV.inv.stick = 4; SURV.inv.wood = 3; survCraft('fire');
  const hasFire = SURV.fires.length, camp = SURV.camp ? { x: Math.round(SURV.camp.x), z: Math.round(SURV.camp.z) } : null;
  SURV.inv.fish = 2; SURV.inv.raw = 1;
  footInteract();
  const cooked = SURV.inv.cooked, fishC = SURV.inv.fishCooked, gCook = !!SURV_GOAL_STATE.done.cook;
  SURV.hunger = 30; survEat('fishCooked');
  const hunAfter = Math.round(SURV.hunger);
  G.timeOfDay = 3; SURV.hp = 10; SURV.hunger = 50; SURV.stamina = 5; SURV.exhaust = true;
  footInteract();
  const slept = { tod: G.timeOfDay, hp: SURV.hp, hunger: Math.round(SURV.hunger), sta: SURV.stamina, exhaust: SURV.exhaust, goalSleep: !!SURV_GOAL_STATE.done.sleep };
  // 走远一点再死 → 回营地
  footPlaceAt(SURV.camp.x + 30, SURV.camp.z + 30, 0); SURV.hurtCd = 0; SURV.hp = 20;
  survDamage(30, 'test');
  const dc = Math.hypot(P.x - SURV.camp.x, P.z - SURV.camp.z);
  return { hasFire, camp, cooked, fishC, gCook, hunAfter, slept, respawnDist: +dc.toFixed(2), deaths: SURV.stats.deaths, hpAfter: SURV.hp };
});
// 6) 目标总览 + 背包行
out.goals = await pg.evaluate(() => {
  const rows = []; renderSurvBag((ic, name, desc) => rows.push(ic + ' ' + name + ' | ' + String(desc).slice(0, 46)));
  return { done: Object.keys(SURV_GOAL_STATE.done), total: SURV_GOALS.length, goalRow: rows.find(r => r.includes('生存目标')) || '', hasRodRow: rows.some(r => r.includes('鱼竿')) };
});
// 7) 性能守护
out.perf = await pg.evaluate(() => {
  initGrassCarpet();
  const per = GRASS_CARPET.chunks[0].userData.per;
  const snap = () => ({ lv: PERF.level, grass: GRASS_CARPET.chunks[0].count, shadowCast: W.sun.castShadow, shadowSize: W.sun.shadow.mapSize.x, cap: PERF.shadowCap });
  perfGuardSet(1); const l1 = snap();
  perfGuardSet(2); const l2 = snap();
  perfGuardSet(3); const l3 = snap();
  perfGuardSet(0); const l0 = snap();
  G.quality = 'auto'; const q = qualityProfile();
  G.quality = 'low';
  // 自动触发：连喂 4 个掉帧窗口
  PERF.guard = true; PERF.level = 0; PERF.slowT = 0; PERF.fastT = 0; perfApply();
  G.paused = false; gFPS.warmup = 0; gFPS.t0 = 0; gFPS.frames = 0; gFPS.slowCnt = 0; gFPS.fastCnt = 0;
  let now = 100000;
  measureFPS(now, 0.05, true, 0.05);
  for (let i = 0; i < 100; i++) { now += 50; measureFPS(now, 0.05, true, 0.05); }
  G.paused = true;
  const autoLv = PERF.level;
  perfGuardSet(0); PERF.guard = false;
  return { per, l1, l2, l3, l0, autoProfile: { shadow: q.shadow, pr: +q.pr.toFixed(2) }, autoLv };
});
out.errs = errs.slice(0, 6);
console.log(JSON.stringify(out, null, 1));
await b.close();
