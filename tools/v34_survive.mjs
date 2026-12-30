// v3.4 生存/合成/弓箭 功能自测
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
  footPlaceAt(20, 980, Math.PI); __step(0.3, {});
});
const out = {};
// 1) 生存 HUD 显示
out.hud = await pg.evaluate(() => ({ on: SURV.on, hudVisible: !document.getElementById('survHud').classList.contains('hidden'), hearts: document.getElementById('survHearts').children.length, hp: SURV.hp, hunger: Math.round(SURV.hunger), stamina: Math.round(SURV.stamina) }));
// 2) 割草采纤维/浆果 + 砍树得木材
out.gather = await pg.evaluate(() => {
  const s0 = { f: SURV.inv.fiber, b: SURV.inv.berry };
  for (let i = 0; i < 12; i++) { FW.swingCd = 0; footAttack(); }
  const s1 = { f: SURV.inv.fiber, b: SURV.inv.berry };
  // 找一棵大树，站到树边上砍
  const T = BIOME.trees.grass.list.filter(t => t.alive);
  let best = null, bd = 1e9;
  for (const t of T) { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < bd && t.y > 30) { bd = d; best = t; } }
  const ang = Math.atan2(P.x - best.x, P.z - best.z);
  footPlaceAt(best.x + Math.sin(ang) * (best.r + 1.2), best.z + Math.cos(ang) * (best.r + 1.2), ang + Math.PI);
  __step(0.1, {});
  const w0 = SURV.inv.wood, k0 = SURV.inv.stick;
  let cnt = 0;
  while (best.alive && cnt++ < 8) { FW.swingCd = 0; footAttack(); }
  return { swing: { before: s0, after: s1 }, woodBefore: w0, woodAfter: SURV.inv.wood, stickAfter: SURV.inv.stick, treeDown: !best.alive, chops: cnt };
});
// 3) 合成：木棍 → 箭矢 → 木弓 → 火堆
out.craft = await pg.evaluate(() => {
  const I = SURV.inv; I.wood = 5; I.fiber = 5; I.stick = 0; I.arrows = 0;
  survCraft('stick'); const st1 = I.stick;                   // wood-1, stick+2
  survCraft('stick'); const st2 = I.stick;                   // +2
  survCraft('arrow'); const ar1 = I.arrows;                  // stick-1 fiber-1 → +4
  survCraft('bow'); const bow = SURV.hasBow;                 // stick-3 fiber-2
  survCraft('stick');                                        // wood-1 -> stick+2
  survCraft('fire'); const fires = SURV.fires.length;        // stick-2 wood-1
  survEquipWeapon('bow');
  return { st1, st2, ar1, bow, fires, firesTxt: HUD.toastTxt || '', inv: JSON.parse(JSON.stringify(I)), weapon: FW.weapon, btn: document.getElementById('bGrab').innerText.replace(/\n/g, ' ') };
});
// 4) 弓箭：举弓 → 射箭 命中 15m 的鹿
out.bow = await pg.evaluate(() => {
  huntClear(); __step(0.3, {});
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const a = __huntSpawnAt('deer', P.x + fx * 15, P.z + fz * 15, P.yaw + Math.PI); a.state = 'graze'; a.t = 99;
  SURV.inv.arrows = 8;
  FW.swingCd = 0; footAttack();
  const aiming = FW.aim; __step(0.3, {});
  const dotShown = !document.getElementById('aimDot').classList.contains('hidden');
  FW.swingCd = 0; footAttack();   // 射箭
  const afterFire = { arrows: SURV.inv.arrows, fired: SURV.stats.fired };
  __step(1.4, {});
  return { aiming, dotShown, afterFire, deerHp: a.hp, dead: a.state === 'dead', hits: SURV.stats.hits, raw: SURV.inv.raw, killed: HUNT.hunted };
});
// 5) 火堆烤肉 + 吃东西 + 火边回血
out.cook = await pg.evaluate(() => {
  const f = SURV.fires[0];
  P.x = f.x - 1.5; P.z = f.z; P.y = terrainH(f.x, f.z); __step(0.2, {});
  const aimCleared = (() => { FW.aim = true; footInteract(); return !FW.aim; })();
  SURV.inv.raw = 3; SURV.inv.cooked = 0;
  footInteract();
  const cooked = SURV.inv.cooked, raw = SURV.inv.raw;
  SURV.hp = 8; SURV.hunger = 40;
  survEat('cooked');
  return { aimCleared, cooked, raw, hp: SURV.hp, hunger: Math.round(SURV.hunger) };
});
// 6) 饱食/体力：冲刺消耗体力 & 耗尽喘气；饿到 0 掉血
out.vitals = await pg.evaluate(() => {
  footPlaceAt(20, 980, Math.PI); __step(0.2, {});
  SURV.hunger = 80; SURV.stamina = 100; SURV.exhaust = false; SURV.hp = 20;
  const h0 = SURV.hunger;
  __step(3, { tuck: true, boost: true });
  const sprint = { sta: Math.round(SURV.stamina), hun: +(h0 - SURV.hunger).toFixed(2), spd: +Math.abs(FW.gSpd).toFixed(1) };
  __step(2, {});   // 停下回体力
  const rest = Math.round(SURV.stamina);
  SURV.stamina = 2; SURV.exhaust = false; __step(1, { tuck: true, boost: true });
  const ex = { exhaust: SURV.exhaust, canSprint: survCanSprint(), spd: +Math.abs(FW.gSpd).toFixed(1) };
  SURV.stamina = 100; SURV.exhaust = false; __step(1, {});
  SURV.hunger = 0.001; const hp0 = SURV.hp; __step(6, {});
  return { sprint, rest, ex, starveHpDrop: hp0 - SURV.hp };
});
// 7) 野猪冲撞掉血 + 死亡重生
out.damage = await pg.evaluate(() => {
  huntClear(); __step(0.2, {});
  survEquipWeapon('knife');
  SURV.hp = 20; SURV.hunger = 70;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const boar = __huntSpawnAt('boar', P.x + fx * 2.0, P.z + fz * 2.0, P.yaw + Math.PI); boar.state = 'graze'; boar.cd = 99;
  FW.swingCd = 0; footAttack(); __step(1.3, {});
  const afterBoar = { hp: SURV.hp, boarState: boar.state };
  SURV.inv.wood = 10; SURV.hurtCd = 0;
  survDamage(30, 'test');
  const afterDie = { hp: SURV.hp, deaths: SURV.stats.deaths, wood: SURV.inv.wood, x: Math.round(P.x), z: Math.round(P.z) };
  return { afterBoar, afterDie };
});
// 8) 雪山徒步：生存 HUD 隐藏
await pg.evaluate(() => { chooseMap('snowfoot'); __step(0.6, {}); });
out.snow = await pg.evaluate(() => ({ on: SURV.on, hudHidden: document.getElementById('survHud').classList.contains('hidden') }));
out.errs = errs.slice(0, 6);
console.log(JSON.stringify(out, null, 1));
await b.close();
