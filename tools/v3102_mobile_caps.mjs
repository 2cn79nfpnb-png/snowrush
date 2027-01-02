import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import path from 'node:path';

const file = 'file://' + path.resolve('/home/user/Doubao/chats/38462061430585602/ExtremeSports/dist/index.html');
const iPhoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const desktopUA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

async function run(browser, ua, touch, gpu, hc) {
  const ctx = await browser.newContext({ userAgent: ua, viewport: { width: 874, height: 402 }, hasTouch: touch > 0, deviceScaleFactor: 3 });
  await ctx.addInitScript(({ hc, touch, gpu }) => {
    try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => hc, configurable: true }); } catch (e) { }
    if (touch > 0) { try { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => touch, configurable: true }); } catch (e) { } }
    window.__ARM_TUNE_OVERRIDE__ = { gpu, cores: hc, mobile: undefined };
  }, { hc, touch, gpu });
  const page = await ctx.newPage();
  await page.goto(file, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.ARM_TUNE && ARM_TUNE.ready, null, { timeout: 90000 });
  await page.waitForTimeout(600);
  const res = await page.evaluate(() => {
    const out = { enabled: ARM_TUNE.enabled, tier: ARM_TUNE.tier, label: ARM_TUNE.tierLabel, cases: {} };
    const qs = ['4k', '2k', '15k', 'low', 'auto', 'lite'];
    for (const q of qs) {
      G.quality = q;
      try { window.onQualityChanged(); } catch (e) { }
      const p = window.qualityProfile ? qualityProfile() : {};
      out.cases[q] = { qpr: p.pr, shadow: p.shadow, name: p.name, resPr: (typeof RES !== 'undefined') ? RES.pr : null, bufW: (typeof gFPS !== 'undefined') ? gFPS.bufW : null };
    }
    return out;
  });
  await ctx.close();
  return res;
}

const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
let pass = 0, fail = 0;
function chk(name, cond, info) { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + ' | ' + JSON.stringify(info)); } }

const ip = await run(browser, iPhoneUA, 5, 'Apple GPU', 4);
console.log('iPhone16Pro:', JSON.stringify(ip));
chk('iPhone: ARM 启用且高档', ip.enabled && ip.tier === 'high', ip);
chk('iPhone: 4K 电影 被手机上限钳制（pr<=1.75 且像素宽<=1920）', ip.cases['4k'].qpr <= 1.751 && 874 * ip.cases['4k'].qpr <= 1920 && ip.cases['4k'].resPr <= 1.751, ip.cases['4k']);
chk('iPhone: 4K 电影 阴影上限 1024', ip.cases['4k'].shadow === 1024, ip.cases['4k']);
chk('iPhone: 2K 同样被钳制', ip.cases['2k'].resPr <= 1.751, ip.cases['2k']);
chk('iPhone: auto = 自动·ARM高，像素宽 874×1.75≈1530', ip.cases['auto'].name === '自动·ARM高' && Math.abs(874 * ip.cases['auto'].qpr - 1530) <= 2, ip.cases['auto']);
chk('iPhone: lite 低配档不受影响', ip.cases['lite'].shadow === 0 && ip.cases['lite'].resPr <= 1.6, ip.cases['lite']);

const pc = await run(browser, desktopUA, 0, 'NVIDIA GeForce RTX 4070', 16);
console.log('desktop:', JSON.stringify(pc));
chk('桌面: ARM 不启用', !pc.enabled, pc);
chk('桌面: 4K 电影 不被钳制（pr≈4.39, shadow 4096）', pc.cases['4k'].qpr > 4 && pc.cases['4k'].shadow === 4096, pc.cases['4k']);

await browser.close();
console.log(`\nTOTAL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
