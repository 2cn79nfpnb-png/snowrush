import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import path from 'node:path';
const ROOT = '/home/user/Doubao/chats/38462061430585602/SnowRush';
const OUT = path.join(ROOT, 'shots');
const URL = 'file://' + ROOT + '/dist/index.html';
const mode = process.argv[2] || 'desktop';
const browser = await chromium.launch({
  executablePath: '/usr/local/bin/chromium', headless: true,
  args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage']
});
const ctx = mode === 'mobile'
  ? await browser.newContext({ viewport: { width: 874, height: 402 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
  : await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push('[' + m.type() + '] ' + m.text().slice(0, 200)); });
page.on('pageerror', e => logs.push('[pageerror] ' + String(e).slice(0, 300)));
const shot = async (n) => { await page.screenshot({ path: path.join(OUT, `${mode}_${n}.png`) }); console.log('shot', n); };
const sleep = ms => page.waitForTimeout(ms);
await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
await page.waitForSelector('#start', { state: 'visible', timeout: 120000 });
await page.waitForTimeout(2500);
const info = await page.evaluate(() => ({ gl: !!(window.W && W.renderer), post: !!(window.POST && POST.enabled), msaa: 4, buf: W && W.renderer ? [W.renderer.domElement.width, W.renderer.domElement.height] : null, programs: W && W.renderer ? W.renderer.info.programs.length : 0, touch: document.body.classList.contains('touch') }));
console.log('INFO', JSON.stringify(info));
await shot('01_title');
// start
if (mode === 'mobile') { await page.tap('#btnStart'); } else { await page.click('#btnStart'); }
await sleep(3500);
await shot('02_play');
const info2 = await page.evaluate(() => ({ fps: gFPS.hz, cur: gFPS.cur, buf: [W.renderer.domElement.width, W.renderer.domElement.height], msgs: window.msgs || null }));
console.log('INFO2', JSON.stringify(info2));
// cycle time of day & move
for (let i = 0; i < 3; i++) {
  await page.keyboard.press('KeyT'); await sleep(1800);
  await shot('03_tod' + (i + 1));
}
await page.keyboard.press('KeyT'); await sleep(600);
// ride forward
await page.keyboard.down('KeyW'); await sleep(4200); await shot('04_ride'); await page.keyboard.up('KeyW');
await sleep(600);
await shot('05_after');
try { await page.evaluate(() => { placePlayer(3); CAM.orbit = CAM.orbit || 0; }); await sleep(2600); await shot('06_village'); } catch (e) { console.log('village shot err', String(e).slice(0,120)); }
try { await page.evaluate(() => { placePlayer(2); }); await sleep(2200); await shot('07_foot'); } catch (e) {}
console.log('LOGS', JSON.stringify(logs.slice(0, 12)));
await browser.close();
