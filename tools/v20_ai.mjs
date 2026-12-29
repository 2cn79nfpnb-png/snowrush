import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(400);
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k')); await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(700);
await pg.evaluate(() => chooseMap('freefly'));
await pg.tap('#btnStart'); await pg.waitForTimeout(500);
const res = await pg.evaluate(() => {
  G.paused = true;
  const log = []; const dt = 1 / 60; let t = 0;
  const st = PALS.list.map(a => ({ phase: a.phase, mode: a.mode }));
  let landed = [0, 0, 0, 0], thermUse = [0, 0, 0, 0], maxAlt = [0, 0, 0, 0], minAgl = [1e9, 1e9, 1e9, 1e9], maxRi = [0, 0, 0, 0], visited = [[], [], [], []];
  for (let i = 0; i < 60 * 900; i++) {
    updateParaglide(dt); updatePals(dt); t += dt;
    for (const a of PALS.list) {
      const agl = a.y - terrainH(a.x, a.z);
      if (a.phase === 'fly') {
        maxAlt[a.i] = Math.max(maxAlt[a.i], agl); minAgl[a.i] = Math.min(minAgl[a.i], agl);
        if (a.mode === 'thermal' && st[a.i].mode !== 'thermal') thermUse[a.i]++;
      }
      if (a.phase !== st[a.i].phase) {
        log.push(`${t.toFixed(1)}s ${a.def.name} ${st[a.i].phase}→${a.phase} @(${a.x.toFixed(0)},${a.y.toFixed(0)},${a.z.toFixed(0)}) agl=${agl.toFixed(0)} ri=${a.ri} ${a.mode}`);
        if (a.phase === 'landed') landed[a.i]++;
        st[a.i].phase = a.phase;
      }
      if (a.ri !== st[a.i].ri) { visited[a.i].push(a.ri); st[a.i].ri = a.ri; }
      if (a.phase === 'fly' && i % 1200 === 0 && a.i === 0) log.push(`   …${t.toFixed(0)}s 阿雪 (${a.x.toFixed(0)},${a.y.toFixed(0)},${a.z.toFixed(0)}) agl${agl.toFixed(0)} ri${a.ri} ${a.mode} sp${a.sp.toFixed(1)}`);
      st[a.i].mode = a.mode; maxRi[a.i] = Math.max(maxRi[a.i], a.ri);
    }
  }
  return { log: log.filter((l,i)=>!l.includes("阿雪")||i%2===0).slice(0, 160), landed, thermUse, maxAlt: maxAlt.map(v => Math.round(v)), minAgl: minAgl.map(v => Math.round(v)), maxRi, visited, flying: PALS.flying, found: W.free.found };
});
console.log(res.log.join('\n'));
console.log('RES', JSON.stringify({ landed: res.landed, thermUse: res.thermUse, maxAlt: res.maxAlt, minAgl: res.minAgl, maxRi: res.maxRi, flying: res.flying, visited: res.visited }));
console.log('ERRS', errs.join(' | ') || 'none');
await b.close();