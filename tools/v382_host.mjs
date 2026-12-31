// v3.8.2 build28 安卓端「本机架设房间」测试：
//   1) 用 ecj 把 apk 里的 Java 版房间服务器 RoomServer.java 编译到 /tmp 并用 JVM 真起服务（和手机里跑的是同一份类）
//   2) 浏览器里注入假的 window.XtremeHost 桥（模拟安卓），点「本机架设房间」→ 页面自动连 127.0.0.1 建房
//   3) 第二台用 IPv6 地址 [::1] 加入 → 第一台能看到对方；不支持的端点击给出提示；点「停止本机服务器」断开
// 注意：这是 JVM + 桌面 Chromium 环境，不是安卓真机实测
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = '/tmp/xhs_roomtest';
const JPORT = 8791, HPORT = 8946;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, e !== undefined ? JSON.stringify(e) : ''); } };

fs.rmSync(OUT, { recursive: true, force: true });
let r = spawnSync('java', ['-jar', path.join(ROOT, 'apk/tools/ecj.jar'), '-source', '8', '-target', '8', '-encoding', 'UTF-8', '-nowarn', '-d', OUT, path.join(ROOT, 'apk/src/com/snowrush/game/RoomServer.java')], { encoding: 'utf8' });
if (r.status !== 0) { console.log('ecj compile failed', r.stdout, r.stderr); process.exit(1); }
const srv = spawn('java', ['-cp', OUT, 'com.snowrush.game.RoomServer', String(JPORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
const web = spawn('python3', ['-m', 'http.server', String(HPORT), '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'dist/web')], { stdio: 'ignore' });
await sleep(1500);

const FAKE = (port) => `
  window.__hostUp = false;
  window.XtremeHost = {
    hostStart: function (p) { window.__hostUp = true; return JSON.stringify({ ok: true, running: true, port: ${port}, addrs: [
      { iface: 'wlan0', kind: 'wifi', addr: '192.168.3.7', url: 'ws://192.168.3.7:${port}' },
      { iface: 'rmnet0', kind: 'cell6', addr: '240e:3a3:9c1b:6770::7', url: 'ws://[240e:3a3:9c1b:6770::7]:${port}' } ] }); },
    hostStop: function () { window.__hostUp = false; return '{"ok":true,"running":false}'; },
    hostStatus: function () { return JSON.stringify({ ok: true, running: window.__hostUp, port: ${port}, addrs: [] }); }
  };`;

let browser;
try {
  browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext();
  const boot = async (page) => {
    await page.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'lite'); } catch (e) { } });
    await page.goto(`http://127.0.0.1:${HPORT}/index.html`);
    await page.waitForFunction(() => window.mpHostStart && window.mpConnect && document.getElementById('loader') && getComputedStyle(document.getElementById('loader')).display === 'none', null, { timeout: 180000 });
  };
  // ---- 安卓端（带 XtremeHost 桥）----
  const p1 = await ctx.newPage();
  await p1.addInitScript(FAKE(JPORT));
  await boot(p1);
  const ui0 = await p1.evaluate(() => ({ hostBtn: !!document.getElementById('mpHost'), stopHidden: document.getElementById('mpHostStop').classList.contains('hidden') }));
  ok('host button exists & stop hidden initially', ui0.hostBtn && ui0.stopHidden, ui0);
  await p1.evaluate(() => { document.getElementById('mpName').value = '机主'; document.getElementById('mpHost').click(); });
  await p1.waitForFunction(() => window.MP.id && window.MP.room, null, { timeout: 15000 }).catch(() => { });
  const st1 = await p1.evaluate(() => ({
    id: MP.id, room: MP.room, base: MP.base, ws: MP.ws ? MP.ws.readyState : -1,
    addrVal: document.getElementById('mpAddr').value,
    info: document.getElementById('mpHostInfo').textContent,
    infoHidden: document.getElementById('mpHostInfo').classList.contains('hidden'),
    hostHidden: document.getElementById('mpHost').classList.contains('hidden'),
    stopHidden: document.getElementById('mpHostStop').classList.contains('hidden'),
  }));
  ok('clicking host: connected to own server 127.0.0.1', st1.ws === 1 && st1.base === `ws://127.0.0.1:${JPORT}` && !!st1.id, st1);
  ok('room code generated 4 chars & shown in info', /^[A-Z2-9]{4}$/.test(st1.room) && st1.info.includes(st1.room), st1.room);
  ok('info lists Wi-Fi url and IPv6 url', st1.info.includes(`ws://192.168.3.7:${JPORT}`) && st1.info.includes(`ws://[240e:3a3:9c1b:6770::7]:${JPORT}`), st1.info);
  ok('buttons toggled (host hidden, stop shown), info visible', st1.hostHidden && !st1.stopHidden && !st1.infoHidden);

  // ---- 第二台：无桥网页版 → 点本机架设给提示；再用 IPv6 地址加入 ----
  const p2 = await ctx.newPage();
  await boot(p2);
  await p2.evaluate(() => { document.getElementById('mpHost').click(); });
  const noBridge = await p2.evaluate(() => document.getElementById('mpStatus').textContent);
  ok('non-android: clicking host shows hint, does not crash', noBridge.includes('只有安卓 App'), noBridge);
  await p2.evaluate((room) => { document.getElementById('mpAddr').value = '[::1]:' + 8791; document.getElementById('mpName').value = '朋友'; document.getElementById('mpRoom').value = room; document.getElementById('mpJoin').click(); }, st1.room);
  await p2.waitForFunction(() => window.MP.id && MP.room, null, { timeout: 15000 }).catch(() => { });
  await sleep(1200);
  const st2 = await p2.evaluate(() => ({ id: MP.id, peers: MP.peers.size, status: document.getElementById('mpStatus').textContent }));
  const peers1 = await p1.evaluate(() => MP.peers.size);
  ok('friend joins host via IPv6 address + code; host sees 1 peer', st2.peers === 1 && peers1 === 1, { st2, peers1 });

  // ---- 停止本机服务器 ----
  await p1.evaluate(() => { document.getElementById('mpHostStop').click(); });
  await sleep(400);
  const st3 = await p1.evaluate(() => ({
    up: window.__hostUp, ws: MP.ws ? MP.ws.readyState : -1, infoHidden: document.getElementById('mpHostInfo').classList.contains('hidden'),
    hostHidden: document.getElementById('mpHost').classList.contains('hidden'), stopHidden: document.getElementById('mpHostStop').classList.contains('hidden'),
    status: document.getElementById('mpStatus').textContent,
  }));
  ok('stop: bridge stopped, disconnected, UI restored', st3.up === false && st3.ws === -1 && st3.infoHidden && !st3.hostHidden && st3.stopHidden && st3.status.includes('停止'), st3);
  const h = await fetch(`http://127.0.0.1:${JPORT}/health`).then(r => r.json());
  ok('java server /health reachable', h.ok === true && h.host === 'android', h);
} catch (e) { console.log('ERR', e); fail++; }
if (browser) await browser.close();
srv.kill(); web.kill();
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
