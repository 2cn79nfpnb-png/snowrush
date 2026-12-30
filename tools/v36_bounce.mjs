// v3.6.0 build24 雪原连跳物理回归：固定 60fps 步进模拟 4 种雪具 × 3 出生点 × 6 方向各 8 秒，
// 统计腾空占比 / 短弹（≤0.12s 的抽搐弹跳）/ 长腾空（真实落差）。
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const pg = await (await b.newContext({ viewport: { width: 900, height: 420 } })).newPage();
await pg.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'lite'); } catch (e) {} });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.click('#btnStart'); await pg.waitForTimeout(600);
const res = await pg.evaluate(() => {
  G.paused = true;
  const out = {};
  const rides = ['moto', 'sled', 'ski', 'board'];
  const spawns = [0, 1, 2];
  const yaws = [0, 0.8, 1.6, 2.4, 3.2, 4.2];
  for (const ride of rides) {
    G.ride = ride; rebuildRiderModel(true);
    let totT = 0, airT = 0, small = 0, hops = [], big = 0, n = 0;
    for (const sp of spawns) for (const yw of yaws) {
      placePlayer(sp);
      P.yaw = yw; P.vx = P.vz = 0; P.speed = 0; P.grounded = true;
      KEYS.tuck = true; KEYS.brake = false; KEYS.steer = 0; TOUCH.tuck = false;
      let airStart = 0;
      const dt = 1 / 60;
      for (let i = 0; i < 60 * 8; i++) {
        const prevG = P.grounded;
        updatePlayer(dt);
        totT += dt;
        if (!P.grounded) {
          airT += dt;
          if (prevG) airStart = i;
        } else if (!prevG) {
          const dur = (i - airStart) * dt;
          if (dur <= 0.12) small++;
          else { hops.push(+dur.toFixed(2)); n++; if (dur > 0.45) big++; }
        }
        if (Math.abs(P.x) > 900 || Math.abs(P.z) > 900) break;
      }
      KEYS.tuck = false;
    }
    out[ride] = { airPct: Math.round(airT / totT * 1000) / 10, small, hops: n, bigHops: big, hopDurAvg: hops.length ? +(hops.reduce((a, b) => a + b, 0) / hops.length).toFixed(2) : 0, sample: hops.slice(0, 12) };
  }
  return out;
});
console.log(JSON.stringify(res, null, 1));
let fail = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name, info || ''); if (!cond) fail++; };
for (const ride of ['moto', 'sled', 'ski', 'board']) {
  ok(ride + '_noJitterHop', res[ride].small === 0, 'small=' + res[ride].small);
  ok(ride + '_airPct', res[ride].airPct <= 8, 'airPct=' + res[ride].airPct);
}
ok('moto_airPct_halved', res.moto.airPct <= 5, 'airPct=' + res.moto.airPct);
await b.close();
process.exit(fail ? 1 : 0);
