import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console:' + m.text().slice(0, 200)); });
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(400);
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', '2k')); await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 }); await pg.waitForTimeout(900);
const st = await pg.evaluate(() => ({
  maps: SPORTS.map(m => m.id), free: !!W.free, lms: W.free ? W.free.landmarks.length : 0, th: W.free ? W.free.thermals.length : 0,
  pals: PALS.list.length, bud: BUDDIES.list.length, fgOk: FG.ok, fgOn: G.fg.on, buf: [gFPS.bufW, gFPS.bufH], qual: G.quality,
  lmAlt: W.free ? W.free.landmarks.map(l => l.n + ':' + Math.round(l.y)) : [],
}));
console.log('STATE', JSON.stringify(st));
await pg.evaluate(() => chooseMap('freefly'));
await pg.waitForTimeout(1200);
await pg.screenshot({ path: ROOT + '/shots/v20_title_freefly.png' });
console.log('ERRS', errs.join(' | ') || 'none');
await b.close();