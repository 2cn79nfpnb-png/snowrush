// v3.6.0 build24 拆分网页 + PWA 离线缓存自测（http://127.0.0.1 下跑 dist/web）
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const WEB = ROOT + '/dist/web';
const PORT = 8931;
const BASE = `http://127.0.0.1:${PORT}/`;

const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', WEB], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 900));

const out = {};
const sizes = {};
const walk = (d, rel = '') => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const st = fs.statSync(p); if (st.isDirectory()) walk(p, rel + f + '/'); else sizes[rel + f] = st.size; } };
walk(WEB);
out.files = Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, Math.round(v / 1024) + ' KB']));
out.totalKB = Math.round(Object.values(sizes).reduce((a, b) => a + b, 0) / 1024);
const firstLoad = ['index.html', 'app/styles.css', 'app/three.min.js', 'app/game.js'].reduce((a, k) => a + (sizes[k] || 0), 0);
out.firstLoadNoTexKB = Math.round(firstLoad / 1024);
out.texKB = Object.entries(sizes).filter(([k]) => k.includes('app/tex/')).reduce((a, [, v]) => a + v, 0) / 1024 | 0;

const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const pg = await ctx.newPage();
const errs = [], bad = [], reqs = [];
pg.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 240)));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
pg.on('response', r => { reqs.push(r.url().replace(BASE, '')); if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
pg.on('requestfailed', r => { if (!ctx._offline) bad.push('FAILED ' + r.url() + ' ' + (r.failure() || {}).errorText); });

await pg.goto(BASE + 'index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
out.bootSplit = await pg.evaluate(() => ({
  title: document.title,
  tex: typeof TEXSRC !== 'undefined' ? TEXSRC.snow : 'no TEXSRC',
  scripts: Array.from(document.scripts).map(s => s.getAttribute('src') || 'inline').slice(-4),
  canvas: !!document.querySelector('canvas#gl'),
  startVisible: !document.getElementById('start').classList.contains('hidden'),
}));

// 等 Service Worker 激活 & 缓存完成
out.sw = await pg.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return { ok: false, why: 'no sw' };
  const reg = await navigator.serviceWorker.ready;
  const keys = await caches.keys();
  let n = 0; for (const k of keys) { const c = await caches.open(k); n += (await c.keys()).length; }
  const cached = await caches.open(keys.find(k => k.indexOf('xtreme-') === 0) || keys[0]);
  const has = await cached.match('./app/tex/snow.webp');
  return { ok: true, scope: reg.scope, active: !!reg.active, keys, cachedCount: n, hasSnow: !!has };
});

// 离线：断网刷新，靠 SW 缓存仍能进游戏
ctx._offline = true;
await ctx.setOffline(true);
let offlineOK = false, offlineErr = '';
try {
  await pg.reload({ waitUntil: 'load', timeout: 60000 });
  await pg.waitForSelector('#start', { state: 'visible', timeout: 30000 });
  offlineOK = true;
} catch (e) { offlineErr = String(e).slice(0, 160); }
out.offline = { ok: offlineOK, err: offlineErr };
await ctx.setOffline(false); ctx._offline = false;

out.badResponses = bad.slice(0, 6);
out.errs = errs.slice(0, 6);
console.log(JSON.stringify(out, null, 1));
await b.close();
srv.kill();
