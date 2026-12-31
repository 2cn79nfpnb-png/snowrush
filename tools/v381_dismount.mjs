// v3.8.1 build27 全器具随时下车：雪地摩托/双板/单板/雪橇/滑板/雪圈 → 雪山徒步（雪具留脚边，F 再穿上/再骑上）；
// 修掉「骑雪地摩托在缆车站台按 F 被吊上缆车下不来」；徒步里 自行车/越野摩托/雪橇/吉普/ATV/滑翔机 下车 + 半空跳车
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const pg = await (await b.newContext({ viewport: { width: 900, height: 420 } })).newPage();
const errs = [];
pg.on('pageerror', e => errs.push(String(e)));
await pg.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'lite'); } catch (e) { } });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.click('#btnStart'); await pg.waitForTimeout(500);

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } };

const res = await pg.evaluate(() => {
  const out = {};
  G.paused = false;
  const hudTick = () => { HUD._slowT = 0; HUD.update(0.016); };
  const iBtn = () => document.getElementById('bInteractTxt').textContent;

  // ---------- 1. 雪地摩托：F 下车 → 雪山徒步（车留在原地） ----------
  chooseMap('snow'); setRide('moto'); W.snowmobile.g.visible = false;
  P.x = 120; P.z = 300; P.y = terrainH(P.x, P.z); P.yaw = 1.0; P.vx = 12; P.vz = 0; P.grounded = true; P.crashT = 0; P.lift = null;
  hudTick();
  const promptMoto = iBtn();
  interactAction();
  out.motoOff = { sport: G.sport, map: G.map, state: FW.state, ride: G.ride, smVis: W.snowmobile.g.visible, smX: +W.snowmobile.x.toFixed(1), smZ: +W.snowmobile.z.toFixed(1), px: +P.x.toFixed(1), pz: +P.z.toFixed(1), mount: !!FW.mount, promptMoto };
  // 1b) 走近车旁 → F 再骑上
  P.x = W.snowmobile.x + 1.2; P.z = W.snowmobile.z; P.y = terrainH(P.x, P.z); FW.state = 'ground'; FW.gSpd = 0;
  hudTick();
  const promptRe = iBtn();
  footInteract();
  out.motoOn = { sport: G.sport, map: G.map, ride: G.ride, smVis: W.snowmobile.g.visible, px: +P.x.toFixed(1), pz: +P.z.toFixed(1), promptRe };

  // ---------- 2. 骑雪地摩托停在缆车站台：F 必须是下车，不能被吊上缆车 ----------
  chooseMap('snow'); setRide('moto'); W.snowmobile.g.visible = false;
  const lf = W.lifts[0];
  P.x = lf.a.x; P.z = lf.a.z; P.y = terrainH(P.x, P.z); P.vx = P.vz = 0; P.lift = null; P.grounded = true; P.crashT = 0;
  const nearBase = !!nearLiftBase(P.x, P.z);
  const liftTry = tryBoardLift();
  interactAction();
  out.liftBug = { nearBase, liftTry, sport: G.sport, map: G.map, lift: !!P.lift, ride: G.ride, state: FW.state, smVis: W.snowmobile.g.visible };

  // ---------- 3. 双板靠近缆车站台：F 仍然可以坐缆车 ----------
  chooseMap('snow'); setRide('ski');
  P.x = lf.a.x; P.z = lf.a.z; P.y = terrainH(P.x, P.z); P.lift = null; P.crashT = 0; P.grounded = true;
  interactAction();
  out.liftBoard = { lift: !!P.lift, name: P.lift ? P.lift.name : '', sport: G.sport };
  P.lift = null;

  // ---------- 4. 所有雪具都能脱板 → 雪山徒步；雪具留在脚边，走近 F 再穿上 ----------
  out.gears = {};
  let k = 0;
  for (const r of ['ski', 'board', 'sled', 'skate', 'tube']) {
    k++;
    chooseMap('snow'); setRide(r);
    P.x = 40 + k * 9; P.z = 420; P.y = terrainH(P.x, P.z); P.yaw = 0.6; P.lift = null; P.crashT = 0; P.grounded = true; P.vx = 8; P.vz = 0;
    hudTick();
    const prmpt = iBtn();
    interactAction();
    const lst = BIOME.items.snow || [];
    const it = lst.find(x => x.snowRide && x.ride === r);
    const a = { sport: G.sport, map: G.map, state: FW.state, item: !!it, prmpt, vis: it ? it.mesh.visible : null, taken: it ? it.taken : null, yOk: it ? Math.abs(it.mesh.position.y - terrainH(it.x, it.z)) < 3 : false };
    if (it) {
      P.x = it.x; P.z = it.z; P.y = terrainH(P.x, P.z); FW.state = 'ground'; FW.gSpd = 0;
      hudTick();
      a.promptRe = iBtn();
      footInteract();
      a.back = { sport: G.sport, map: G.map, ride: G.ride, inList: (BIOME.items.snow || []).includes(it), state: FW.state };
    }
    out.gears[r] = a;
  }

  // ---------- 5. 徒步载具：自行车 / 越野摩托 / 雪橇 / 吉普 / ATV 都能 F 下车 ----------
  out.footMounts = {};
  chooseMap('grass');
  for (const t of ['bike', 'moto', 'sled', 'jeep', 'atv']) {
    const list = BIOME.items.grass || [];
    const it = list.find(x => x.type === t && !x.taken);
    FW.mount = null; FW.state = 'ground'; FW.gSpd = 0;
    useFootItem(it);
    const a = { mounted: FW.state === 'mount' && !!FW.mount && FW.mount.type === t };
    const gy = terrainH(P.x, P.z); P.y = gy; FW.mount.air = false;
    hudTick();
    a.prompt = iBtn();
    footInteract();
    a.after = { state: FW.state, mount: !!FW.mount, taken: it.taken, vis: it.mesh.visible, itemY: +it.mesh.position.y.toFixed(1), gy: +gy.toFixed(1) };
    it.taken = false; it.mesh.visible = true;
    out.footMounts[t] = a;
  }

  // ---------- 6. 滑翔机也能 F 下机（贴地状态） ----------
  chooseMap('grass');
  const gl = (BIOME.items.grass || []).find(x => x.type === 'glider');
  FW.mount = null; FW.state = 'ground'; useFootItem(gl);
  const g1 = { state: FW.state, type: FW.mount ? FW.mount.type : null };
  P.y = terrainH(P.x, P.z) + 0.2; FW.mount.air = false;
  hudTick();
  const glPrompt = iBtn();
  footInteract();
  out.glider = { g1, prompt: glPrompt, after: { state: FW.state, mount: !!FW.mount, taken: gl.taken } };

  // ---------- 7. 半空跳车：不瞬移回地面，跳出来自由落体再落地 ----------
  chooseMap('grass');
  const jeepIt = (BIOME.items.grass || []).find(x => x.type === 'jeep');
  FW.mount = null; FW.state = 'ground'; useFootItem(jeepIt);
  const gy0 = terrainH(P.x, P.z); P.y = gy0 + 7; FW.mount.air = true;
  footDismount();
  out.jumpOut = { state: FW.state, dy: +(P.y - gy0).toFixed(1), grounded: P.grounded, mount: !!FW.mount };
  for (let i = 0; i < 300 && FW.state === 'air'; i++) updateFoot(1 / 60);
  out.jumpOut.landState = FW.state;
  out.jumpOut.landDy = +(P.y - terrainH(P.x, P.z)).toFixed(2);
  jeepIt.taken = false; jeepIt.mesh.visible = true;

  // ---------- 8. 自动下车（keepToast=false，比如入水/跨图）仍保持原地落地 ----------
  chooseMap('grass');
  FW.mount = null; FW.state = 'ground'; useFootItem(jeepIt);
  const gy1 = terrainH(P.x, P.z); P.y = gy1 + 7; FW.mount.air = true;
  footDismount(false);
  out.autoOff = { state: FW.state, dy: +(P.y - gy1).toFixed(2), mount: !!FW.mount };
  jeepIt.taken = false; jeepIt.mesh.visible = true;

  return out;
});

ok('雪地摩托 F 下车 → 雪山徒步（foot / snowfoot / ground）', res.motoOff.sport === 'foot' && res.motoOff.map === 'snowfoot' && res.motoOff.state === 'ground' && res.motoOff.mount === false, res.motoOff);
ok('雪地摩托下车后车留在原地可见', res.motoOff.smVis === true && Math.abs(res.motoOff.smX - 120) < 0.5 && Math.abs(res.motoOff.smZ - 300) < 0.5, res.motoOff);
ok('雪地摩托提示条是「⤵ 下车」', /下车/.test(res.motoOff.promptMoto), res.motoOff.promptMoto);
ok('走近雪地摩托再按 F 重新骑上', res.motoOn.sport === 'snow' && res.motoOn.map === 'snow' && res.motoOn.ride === 'moto' && res.motoOn.smVis === false, res.motoOn);
ok('雪地摩托旁提示「🏍 骑摩托」', /骑摩托/.test(res.motoOn.promptRe), res.motoOn.promptRe);

ok('缆车站台就在附近（测试位置有效）', res.liftBug.nearBase === true, res.liftBug);
ok('雪地摩托不能坐缆车（tryBoardLift=false）', res.liftBug.liftTry === false, res.liftBug);
ok('骑摩托在缆车站台按 F = 下车（不再被吊上缆车）', res.liftBug.lift === false && res.liftBug.sport === 'foot' && res.liftBug.map === 'snowfoot' && res.liftBug.state === 'ground', res.liftBug);
ok('双板靠近站台按 F 仍可坐缆车', res.liftBoard.lift === true && res.liftBoard.sport === 'snow', res.liftBoard);

for (const r of ['ski', 'board', 'sled', 'skate', 'tube']) {
  const g = res.gears[r];
  ok(`雪具 ${r}：F 脱板 → 雪山徒步 + 雪具落在脚边`, g.sport === 'foot' && g.map === 'snowfoot' && g.state === 'ground' && g.item && g.vis === true && g.taken === false && g.yOk, g);
  ok(`雪具 ${r}：提示条「⤵ 脱板」`, /脱板/.test(g.prmpt), g.prmpt);
  ok(`雪具 ${r}：走近按 F 重新穿上（切回雪域同款雪具）`, g.back && g.back.sport === 'snow' && g.back.map === 'snow' && g.back.ride === r && g.back.inList === false && g.back.state === 'ground', g.back);
  ok(`雪具 ${r}：雪具旁提示「穿上…」`, g.promptRe && /穿上/.test(g.promptRe), g.promptRe);
}

for (const t of ['bike', 'moto', 'sled', 'jeep', 'atv']) {
  const m = res.footMounts[t];
  ok(`徒步载具 ${t}：骑上后 F 下车（留在原地、可再骑）`, m.mounted && m.after.state === 'ground' && m.after.mount === false && m.after.taken === false && m.after.vis === true && Math.abs(m.after.itemY - m.after.gy) < 2.5 && /下车/.test(m.prompt), m);
}
ok('滑翔机：F 下机（贴地 → 回到地面）', res.glider.g1.state === 'mount' && res.glider.after.state === 'ground' && res.glider.after.mount === false && /下车/.test(res.glider.prompt), res.glider);

ok('半空跳车：进入自由落体而非瞬移回地面', res.jumpOut.state === 'air' && res.jumpOut.dy > 5 && res.jumpOut.grounded === false && res.jumpOut.mount === false, res.jumpOut);
ok('半空跳车后能正常落地', res.jumpOut.landState === 'ground' && Math.abs(res.jumpOut.landDy) < 0.5, res.jumpOut);
ok('自动下车（入水/跨图）保持原来的落地处理', res.autoOff.state === 'ground' && Math.abs(res.autoOff.dy) < 0.2 && res.autoOff.mount === false, res.autoOff);

ok('无页面报错', errs.length === 0, errs.slice(0, 3));
await b.close();
console.log(`\n== v381_dismount: ${pass} PASS / ${fail} FAIL ==`);
process.exit(fail ? 1 : 0);
