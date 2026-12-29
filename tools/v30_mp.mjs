// v3.0 联机端到端：浏览器页面当「玩家 1」，Node WebSocket 当「玩家 2 Bob」，验证进房/同步/离开 + 截图
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const PORT = 8799;
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.evaluate(() => localStorage.setItem('snowrush_qual_v1', 'lite'));
await pg.reload({ waitUntil: 'load' });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);

// 地址解析单元测试
console.log('PARSE', JSON.stringify(await pg.evaluate(() => ['192.168.3.5', '[::1]:8787', '240e:3a3:9c1b:6770::5', 'ws://[240e:3a3:9c1b:6770::1]:8787', '127.0.0.1:8799', '::1', 'https://game.example.com'].map(a => [a, (mpParseAddr(a) || {}).base || null]))));

// 选择草原地图，然后在标题页联机面板填写并点「创建房间」
await pg.evaluate(() => { const btn = document.querySelector('#mapRow .mapBtn[data-map="grass"]'); if (btn) btn.click(); });
await pg.evaluate(() => { document.getElementById('mpAddr').value = '127.0.0.1:' + 8799; document.getElementById('mpRoom').value = 'E2E'; document.getElementById('mpName').value = '豆包一号'; document.getElementById('mpCreate').click(); });
await pg.waitForTimeout(1200);
console.log('P1 STATUS', await pg.evaluate(() => ({ status: MP.status, room: MP.room, chip: document.getElementById('mpChip').textContent })));

// 玩家 2：Node WebSocket 客户端
const recv = [];
const bob = new WebSocket(`ws://127.0.0.1:${PORT}/ws?room=E2E&name=Bob`);
await new Promise((res, rej) => { bob.onopen = res; bob.onerror = rej; });
bob.onmessage = e => recv.push(JSON.parse(e.data));
await new Promise(r => setTimeout(r, 200));
const sendBob = () => bob.readyState === 1 && bob.send(JSON.stringify({ t: 's', m: 'grass', sp: 'foot', fs: 0, x: 22.5, y: 72.6, z: 975.5, yaw: 0.2, rd: 'board', spd: 2.2 }));
sendBob(); const bobTimer = setInterval(sendBob, 100);
await new Promise(r => setTimeout(r, 300));
console.log('P1 PEERS', await pg.evaluate(() => ({ n: MP.peers.size, names: Array.from(MP.peers.values()).map(p => p.name), status: MP.status, chip: document.getElementById('mpChip').textContent })));

// 开始游戏，让循环真实跑 3 秒（非手动步进），Bob 应该显示在面前
await pg.evaluate(() => document.getElementById('btnStart').click());
await pg.waitForTimeout(3200);
console.log('P1 RUN', await pg.evaluate(() => ({ sport: G.sport, map: G.map, pos: [P.x, P.y, P.z].map(v => +v.toFixed(1)), peers: Array.from(MP.peers.values()).map(p => ({ n: p.name, has: p.has, mesh: p.mesh && p.mesh.visible, pos: p.mesh ? p.mesh.position.toArray().map(v => +v.toFixed(1)) : null })) })));
await pg.screenshot({ path: ROOT + '/shots/v30_multiplayer.png' });
const bobGot = recv.filter(m => m.t === 's').length;
console.log('BOB recv', { welcome: recv[0] && recv[0].t, join: recv.filter(m => m.t === 'join').length, states: bobGot, sample: recv.find(m => m.t === 's') || null });

// Bob 离开 → 页面应移除
clearInterval(bobTimer); bob.close();
await pg.waitForTimeout(700);
console.log('P1 AFTER LEAVE', await pg.evaluate(() => ({ n: MP.peers.size, status: MP.status })));

// 断开
await pg.evaluate(() => mpDisconnect());
console.log('ERRS', errs.slice(0, 5));
await b.close();