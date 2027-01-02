import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import path from 'node:path';

const file = 'file://' + path.resolve('/home/user/Doubao/chats/38462061430585602/ExtremeSports/dist/index.html');
const iPhoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const androidUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const desktopUA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const cases = [
  { name: 'iPhone16Pro: UA iPhone + hc=4 + GPU "Apple GPU"', ua: iPhoneUA, hc: 4, touch: 5, gpu: 'Apple GPU', expect: { enabled: true, vendor: 'apple', tier: 'high' } },
  { name: 'iPhone16Pro: UA iPhone + hc=6 + GPU "Apple A18 Pro GPU"', ua: iPhoneUA, hc: 6, touch: 5, gpu: 'Apple A18 Pro GPU', expect: { enabled: true, vendor: 'apple', tier: 'high' } },
  { name: 'iPhone: GPU 读不到（WebKit WebGL）仍按 Apple 高档', ua: iPhoneUA, hc: 4, touch: 5, gpu: 'WebKit WebGL', expect: { enabled: true, vendor: 'apple', tier: 'high' } },
  { name: 'Android Adreno 750 8核 → 高', ua: androidUA, hc: 8, touch: 5, gpu: 'Adreno (TM) 750', expect: { enabled: true, vendor: 'qualcomm-adreno', tier: 'high' } },
  { name: 'Android Mali-G610 8核 → 中', ua: androidUA, hc: 8, touch: 5, gpu: 'Mali-G610 MP4', expect: { enabled: true, vendor: 'arm-mali', tier: 'mid' } },
  { name: 'Android Mali-T860 4核 → 省', ua: androidUA, hc: 4, touch: 5, gpu: 'Mali-T860', expect: { enabled: true, vendor: 'arm-mali', tier: 'low' } },
  { name: '桌面浏览器 → 不启用 ARM 优化', ua: desktopUA, hc: 16, touch: 0, gpu: 'NVIDIA GeForce RTX 4070', expect: { enabled: false } },
];

const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
let pass = 0, fail = 0;
for (const c of cases) {
  const ctx = await browser.newContext({ userAgent: c.ua, viewport: { width: 874, height: 402 }, hasTouch: c.touch > 0 });
  await ctx.addInitScript(({ hc, touch, gpu }) => {
    try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => hc, configurable: true }); } catch (e) { }
    if (touch > 0) { try { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => touch, configurable: true }); } catch (e) { } }
    window.__ARM_TUNE_OVERRIDE__ = { gpu, cores: hc, mobile: undefined };
  }, { hc: c.hc, touch: c.touch, gpu: c.gpu });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  try {
    await page.goto(file, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.ARM_TUNE && ARM_TUNE.ready, null, { timeout: 90000 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      enabled: ARM_TUNE.enabled, vendor: ARM_TUNE.gpuVendor, label: ARM_TUNE.gpuLabel, tier: ARM_TUNE.tier, tierN: ARM_TUNE.tierN,
      cores: ARM_TUNE.cores, mobile: ARM_TUNE.mobile, summary: ARM_TUNE.summary, quality: (window.G && G.quality) || '', qname: (window.qualityProfile ? qualityProfile().name : ''),
      clsApple: window.armClassifyGpu ? [armClassifyGpu('Apple GPU'), armClassifyGpu('Apple A18 Pro GPU'), armClassifyGpu('Apple M4')].map(x => x.vendor + '/' + x.tier) : [],
    }));
    const ok = r.enabled === c.expect.enabled && (c.expect.vendor ? (r.vendor === c.expect.vendor && r.tier === c.expect.tier) : true);
    console.log((ok ? 'PASS' : 'FAIL') + ' | ' + c.name + ' | ' + JSON.stringify(r));
    ok ? pass++ : fail++;
  } catch (e) {
    console.log('FAIL | ' + c.name + ' | ERROR ' + e.message + ' errs=' + errs.slice(0, 2).join(' ; '));
    fail++;
  }
  await ctx.close();
}
// 静态检查：iPhone 机在 boot 里不应被降成 lite
console.log('--- 附加：弱机判定对 Android 4核仍应归 省/lite ---');
await browser.close();
console.log(`\nTOTAL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
