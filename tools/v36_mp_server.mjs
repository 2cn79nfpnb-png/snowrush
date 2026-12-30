// v3.6.0 build24 联机服务器加固测试：洗字段/钳制、限速、超帧断开、心跳回收、入房限流、房间上限、/health
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRV = path.join(ROOT, 'server', 'room-server.mjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {};
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; out[name] = 'PASS' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); } else { fail++; out[name] = 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); } }

function startServer(port, env) {
  const p = spawn(process.execPath, [SRV], { env: { ...process.env, PORT: String(port), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', () => { }); p.stderr.on('data', d => console.error('[srv]', String(d).trim()));
  return p;
}
const jget = async (port, p) => (await fetch(`http://127.0.0.1:${port}${p}`)).json();

function rawHandshake(port, room = 'R', name = 'x') {
  return new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1', () => {
      const key = Buffer.from('0123456789abcdef').toString('base64');
      s.write(`GET /ws?room=${room}&name=${encodeURIComponent(name)} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    });
    let buf = '';
    s.on('data', d => { buf += d.toString('latin1'); if (buf.includes('\r\n\r\n')) { const head = buf.split('\r\n')[0]; s.removeAllListeners('data'); resolve({ s, head, rest: buf.slice(buf.indexOf('\r\n\r\n') + 4) }); } });
    s.on('error', reject);
    s.setTimeout(3000, () => { s.destroy(); reject(new Error('handshake timeout')); });
  });
}
function rawFrame(op, payloadStr) {
  const p = Buffer.from(payloadStr); const mask = Buffer.from([1, 2, 3, 4]); const len = p.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | op, 0x80 | len]);
  else { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 0x80 | 126; head.writeUInt16BE(len, 2); }
  const body = Buffer.from(p); for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, body]);
}
function openWS(port, room, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?room=${room}&name=${encodeURIComponent(name)}`);
    const msgs = []; ws.addEventListener('message', e => { try { msgs.push(JSON.parse(e.data)); } catch (x) { } });
    ws.addEventListener('open', () => resolve({ ws, msgs }));
    ws.addEventListener('error', e => reject(new Error('ws error')));
    setTimeout(() => reject(new Error('open timeout')), 3000);
  });
}

const P1 = 8791;
const s1 = startServer(P1, { HB_MS: '250', DEAD_MS: '800', JOIN_PER_MIN: '100', MSG_PER_SEC: '20', MAX_FRAME: '4096', MAX_ROOM: '3' });
await sleep(600);
try {
  // 1) HTTP
  const h = await jget(P1, '/health');
  ok('health', h.ok === true && h.conns === 0 && h.limits.maxFrame === 4096 && h.limits.maxRoom === 3, h.limits);
  const r = await jget(P1, '/rooms');
  ok('rooms', r.ok === true && Array.isArray(r.rooms) && r.version === 'v3.6.0-b24');
  const nf = await fetch(`http://127.0.0.1:${P1}/nope`); ok('http404', nf.status === 404);

  // 2) 昵称清洗
  const A = await openWS(P1, 'ABCD', '坏<script>名字>&"测试测试测试测试测试');
  await sleep(120);
  const wA = A.msgs.find(m => m.t === 'welcome');
  ok('welcome', !!wA && wA.room === 'ABCD' && wA.peers.length === 0);
  const B = await openWS(P1, 'ABCD', '  B玩家  ');
  await sleep(120);
  const wB = B.msgs.find(m => m.t === 'welcome');
  ok('peers', !!wB && wB.peers.length === 1 && wB.peers[0].id === wA.id);
  const jB = A.msgs.find(m => m.t === 'join');
  ok('joinBroadcast', !!jB && jB.id === wB.id && jB.name === 'B玩家', jB && jB.name);
  ok('nameSanitized', wB.peers[0].name === '坏script名字测试测' && wB.peers[0].name.length === 12, wB.peers[0].name);

  // 3) 字段白名单 + 钳制
  B.ws.send(JSON.stringify({ t: 's', x: 1e9, y: -99999, z: 'abc', yaw: 9999, fs: 99, spd: 99999, m: '<img src>', sp: 'snow<img>', rd: 'a<script>b', evil: 'x'.repeat(400), id: 'hijack' }));
  await sleep(150);
  let sMsg = A.msgs.find(m => m.t === 's');
  const keys = sMsg ? Object.keys(sMsg).sort().join(',') : '';
  ok('whiteList', keys === 'fs,id,m,rd,sp,spd,t,x,y,yaw,z', keys);
  ok('clamped', sMsg && sMsg.id === wB.id && sMsg.x === 6000 && sMsg.y === -200 && sMsg.z === 0 && sMsg.yaw === 10 && sMsg.fs === 9 && sMsg.spd === 200 && sMsg.m === 'imgsrc' && sMsg.sp === 'snowimg' && sMsg.rd === 'ascriptb', sMsg);
  const bigOut = JSON.stringify(sMsg).length; ok('smallOut', bigOut <= 640, bigOut);

  // 4) 限速：B 连发 200 条 → A 收到的远少于 200；B 不应被立刻断开（dropped<200）
  A.msgs.length = 0;
  for (let i = 0; i < 200; i++) B.ws.send(JSON.stringify({ t: 's', x: i, z: i }));
  await sleep(500);
  const got = A.msgs.filter(m => m.t === 's').length;
  ok('rateLimited', got > 10 && got < 110, got);
  ok('notKickedYet', B.ws.readyState === 1);
  // 限速后发送 ping 仍应回 pong
  B.msgs.length = 0; await sleep(400); B.ws.send(JSON.stringify({ t: 'ping', ts: 1 })); await sleep(150);
  ok('pong', B.msgs.some(m => m.t === 'pong'));

  // 5) 超帧断开：raw 连上发 5000 字节帧 → 服务器销毁连接
  const R1 = await rawHandshake(P1, 'R1', 'rawbig');
  ok('raw101', R1.head.includes('101'), R1.head);
  let closed1 = false; R1.s.on('close', () => { closed1 = true; });
  R1.s.write(rawFrame(0x1, JSON.stringify({ t: 's', pad: 'x'.repeat(5000) })));
  await sleep(300);
  ok('oversizeKilled', closed1);

  // 6) 心跳：不回 pong 的 raw 连接被回收（~DEAD_MS）；A(WS 自动 pong) 存活
  const R2 = await rawHandshake(P1, 'R2', 'deadguy');
  let closed2 = false; R2.s.on('close', () => { closed2 = true; });
  const t0 = Date.now();
  await sleep(1600);
  ok('deadReaped', closed2, { ms: Date.now() - t0 });
  ok('aliveKept', A.ws.readyState === 1 && B.ws.readyState === 1);

  // 7) 房间上限 3：已有 A,B 2 人，加 C → 3 人；D → err + 被关闭
  const C = await openWS(P1, 'ABCD', 'C');
  await sleep(100);
  const wC = C.msgs.find(m => m.t === 'welcome'); ok('thirdOk', !!wC && wC.peers.length === 2);
  const D = await openWS(P1, 'ABCD', 'D');
  await sleep(250);
  const eD = D.msgs.find(m => m.t === 'err');
  ok('roomFull', !!eD && /已满/.test(eD.msg), eD && eD.msg);
  ok('roomFullClosed', D.ws.readyState >= 2, D.ws.readyState);

  // 8) leave 广播
  A.msgs.length = 0; C.ws.close(); await sleep(200);
  ok('leaveBroadcast', A.msgs.some(m => m.t === 'leave' && m.id === wC.id));
  A.ws.close(); B.ws.close(); D.ws.close(); await sleep(150);
  const h2 = await jget(P1, '/health');
  ok('cleanup', h2.conns === 0 && h2.rooms === 0, { conns: h2.conns, rooms: h2.rooms });
} catch (e) { fail++; out.exception = String(e && e.stack || e); }
s1.kill('SIGKILL');

// 9) 同 IP 入房限流：JOIN_PER_MIN=3 → 第 4、5 次 429
const P2 = 8792;
const s2 = startServer(P2, { JOIN_PER_MIN: '3' });
await sleep(500);
try {
  const heads = [];
  for (let i = 0; i < 5; i++) { const x = await rawHandshake(P2, 'RR', 'u' + i); heads.push(x.head.split(' ')[1]); x.s.destroy(); await sleep(30); }
  ok('joinRateLimit', heads[0] === '101' && heads[1] === '101' && heads[2] === '101' && heads[3] === '429' && heads[4] === '429', heads);
} catch (e) { fail++; out.exception2 = String(e && e.stack || e); }
s2.kill('SIGKILL');

console.log(JSON.stringify(out, null, 1));
console.log(fail === 0 ? `ALL PASS (${pass})` : `FAILED ${fail} / ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
