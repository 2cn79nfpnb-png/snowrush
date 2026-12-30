// v3.6.0 build24 联机客户端自测（浏览器端）：双人互相可见 → 服务器被杀 → 显示“自动重连” → 服务器重启后两人自动回到房间并重新看到对方；心跳 ping/pong 刷新 lastRecv
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'dist/web');
const PORT = 8934;
const MP_PORT = 8796;
const BASE = `http://127.0.0.1:${PORT}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = { steps: [] };
let fail = 0;
const ok = (n, c, extra) => { out.steps.push((c ? 'PASS ' : 'FAIL ') + n + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); if (!c) fail++; };

const web = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', WEB], { stdio: 'ignore' });
const startMp = () => spawn(process.execPath, [path.join(ROOT, 'server/room-server.mjs')], { env: { ...process.env, PORT: String(MP_PORT), HB_MS: '1000', DEAD_MS: '4000' }, stdio: ['ignore', 'ignore', 'inherit'] });
let mp = startMp();
await sleep(900);

const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1 });
const pages = [];
for (let i = 0; i < 2; i++) {
  const pg = await ctx.newPage();
  await pg.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'auto'); } catch (e) { } });
  await pg.goto(BASE + 'index.html', { waitUntil: 'load', timeout: 180000 });
  await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
  pages.push(pg);
}
const [p1, p2] = pages;
const st = pg => pg.evaluate(() => ({ status: MP.status, txt: document.getElementById('mpStatus') ? document.getElementById('mpStatus').textContent : '', ws: MP.ws ? MP.ws.readyState : -1, peers: MP.peers.size, room: MP.room, id: MP.id, want: MP.want, retry: MP.retry, lastRecv: MP.lastRecv }));
const waitFor = async (pg, fn, ms, arg) => { const t = Date.now(); for (;;) { let v = false; try { v = await pg.evaluate(fn, arg); } catch (e) { } if (v) return true; if (Date.now() - t > ms) return false; await sleep(200); } };

try {
  // 1) 连上
  await p1.evaluate(port => mpConnect('127.0.0.1:' + port, 'ROOM1', '测试A'), MP_PORT);
  await sleep(400);
  await p2.evaluate(port => mpConnect('127.0.0.1:' + port, 'ROOM1', '测试B'), MP_PORT);
  ok('p1Connected', await waitFor(p1, () => MP.ws && MP.ws.readyState === 1 && MP.peers.size === 1, 5000));
  ok('p2Connected', await waitFor(p2, () => MP.ws && MP.ws.readyState === 1 && MP.peers.size === 1, 5000));
  const s1 = await st(p1), s2 = await st(p2);
  ok('bothSeeEachOther', s1.peers === 1 && s2.peers === 1 && /当前 2 人/.test(s1.status) && /已加入房间/.test(s2.status), { s1: s1.status, s2: s2.status });
  out.p1Id = s1.id;

  // 2) 开局 → 帧循环跑 updateMP → 心跳 ping/pong 应刷新 lastRecv（静置 6 秒后 lastRecv 仍然新鲜）
  await p1.bringToFront();
  await p1.click('#btnStart');
  await sleep(300);
  await p1.evaluate(() => { MP.lastRecv = 0; });
  let minAge = 1e9, ticks = 0;
  for (let i = 0; i < 24; i++) { await sleep(500); const a = await p1.evaluate(() => MP.lastRecv ? Date.now() - MP.lastRecv : 999999); if (a < 2500) ticks++; if (a < minAge) minAge = a; }
  const hbOn = await p1.evaluate(() => !!MP.hbTimer && MP.ws && MP.ws.readyState === 1);
  ok('heartbeatKeepsFresh', minAge < 2500 && ticks >= 2 && hbOn, { minAgeS: +(minAge / 1000).toFixed(1), freshTicks: ticks, hbOn });

  // 3) 服务器被杀 → 进入“自动重连”
  mp.kill('SIGKILL');
  const gone = await waitFor(p1, () => MP.ws === null && MP.retry >= 1, 5000);
  const sGone = await st(p1);
  ok('detectDrop', gone && sGone.peers === 0, { status: sGone.status, retry: sGone.retry });
  ok('reconnectMsg', /自动重连/.test(sGone.status), sGone.status);

  // 4) 服务器重启 → 自动重连成功，重新看到对方
  await sleep(1200);
  mp = startMp();
  await sleep(600);
  const back1 = await waitFor(p1, () => MP.ws && MP.ws.readyState === 1 && MP.peers.size === 1 && MP.retry === 0, 15000);
  const back2 = await waitFor(p2, () => MP.ws && MP.ws.readyState === 1 && MP.peers.size === 1 && MP.retry === 0, 15000);
  const sBack = await st(p1);
  out.stBack = { p1: sBack, p2: await st(p2) };
  ok('autoReconnected', back1 && back2 && sBack.peers === 1 && (await st(p2)).peers === 1, { back1, back2, status: sBack.status });
  const toastTxt = await p1.evaluate(() => document.body.innerText.includes('已重新连接房间') || document.getElementById('toast') ? (document.getElementById('toast') ? document.getElementById('toast').textContent : '') : '');
  out.toastAfterReconnect = toastTxt;

  // 5) 手动断开：不应再自动重连
  await p1.evaluate(() => mpDisconnect());
  await sleep(2500);
  const sOff = await st(p1);
  ok('manualDisconnectStaysOff', sOff.ws === -1 && sOff.want === false && sOff.retry === 0, { ws: sOff.ws, want: sOff.want, retry: sOff.retry, status: sOff.status });
  await p2.evaluate(() => mpDisconnect());
} catch (e) { fail++; out.exception = String(e && e.stack || e); }
await b.close();
web.kill('SIGKILL'); try { mp.kill('SIGKILL'); } catch (e) { }
console.log(JSON.stringify(out, null, 1));
console.log(fail === 0 ? 'ALL PASS' : 'FAILED ' + fail);
process.exit(fail === 0 ? 0 : 1);
