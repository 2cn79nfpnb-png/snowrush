#!/usr/bin/env node
/* =====================================================================
 * 极限运动模拟器 XTREME — 联机房间服务器（零依赖，Node ESM）
 *   v3.6.0 build24 加固版：
 *     · 每帧/每条消息大小上限（防大包打爆内存）      · 每连接令牌桶限速（防刷屏）
 *     · 状态消息字段白名单 + 数值范围钳制（防伪造坐标/速度/地图）
 *     · 昵称清洗（去控制字符与尖括号，≤12 字）        · 同 IP 建房/加入频率限制（防扫房）
 *     · WebSocket 心跳 Ping/Pong + 超时清理死连接     · 总连接数上限 / 房间人数上限
 *   用法： node server/room-server.mjs            （默认端口 8787，监听所有网卡 IPv4 + IPv6）
 *         PORT=9000 node server/room-server.mjs  （自定义端口）
 *   协议： ws://<服务器IP或IPv6>:8787/ws?room=房间码&name=昵称
 *   测试用环境变量：PORT / MAX_ROOM / HB_MS / DEAD_MS / JOIN_PER_MIN / MSG_PER_SEC / MAX_FRAME / MAX_CONN
 * ===================================================================== */
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';

const PORT = Number(process.env.PORT || 8787);
const MAX_ROOM = Number(process.env.MAX_ROOM || 16);
const HB_MS = Number(process.env.HB_MS || 15000);            // 心跳间隔
const DEAD_MS = Number(process.env.DEAD_MS || 45000);        // 多久没任何数据/心跳判死
const JOIN_PER_MIN = Number(process.env.JOIN_PER_MIN || 40); // 同 IP 每分钟最多升级握手次数
const MSG_PER_SEC = Number(process.env.MSG_PER_SEC || 80);   // 每连接消息令牌桶速率（突发 2 倍）
const MAX_FRAME = Number(process.env.MAX_FRAME || 16384);    // 单帧上限 16KB
const MAX_CONN = Number(process.env.MAX_CONN || 256);        // 总连接上限
const S_MAX = 640;                                           // 状态消息序列化后最大长度

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const rooms = new Map();   // code -> Map(id -> client)
let conns = 0;
const T0 = Date.now();

let _seq = 0;
const nid = () => 'p' + (Date.now() % 1e7).toString(36) + (_seq++).toString(36);

function wsFrame(op, payload) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}
function sendStr(c, str) { if (!c.alive) return; try { c.socket.write(wsFrame(0x1, Buffer.from(str, 'utf8'))); } catch (e) { c.alive = false; } }
function sendJson(c, obj) { sendStr(c, JSON.stringify(obj)); }

function killConn(c) {
  if (!c) return;
  c.alive = false;
  if (c.hb) { clearInterval(c.hb); c.hb = null; }
  try { c.socket.destroy(); } catch (e) { }
}

function parseFrames(c) {
  for (;;) {
    const b = c.buf; if (!b || b.length < 2) return;
    const op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    let mask = null;
    if (masked) { if (b.length < off + 4) return; mask = b.subarray(off, off + 4); off += 4; }
    if (len > MAX_FRAME) { c.alive = false; killConn(c); return; }   // 单帧上限（防大包）
    if (b.length < off + len) return;
    const payload = Buffer.from(b.subarray(off, off + len));
    if (mask) for (let i = 0; i < len; i++) payload[i] ^= mask[i & 3];
    c.buf = b.subarray(off + len);
    c.lastSeen = Date.now();
    if (op === 0x8) { leaveRoom(c); try { c.socket.end(); } catch (e) { } return; }
    if (op === 0x9) { try { c.socket.write(wsFrame(0xA, payload)); } catch (e) { } continue; }
    if (op === 0xA) { continue; }                                        // pong：lastSeen 已在上方更新
    if (op === 0x1) onText(c, payload.toString('utf8'));
  }
}

/* 数值钳制 / 字符串白名单 */
const clampNum = (v, lo, hi, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const cleanToken = (v, maxLen) => (typeof v === 'string' ? v.replace(/[^A-Za-z0-9_\-]/g, '').slice(0, maxLen) : '');

/* 状态消息只保留白名单字段并钳制范围：客户端伪造就只能制造“不合理但受限”的数值 */
function sanitizeState(m, id) {
  const mMap = cleanToken(m.m, 10) || 'snow';
  const mSp = cleanToken(m.sp, 12) || 'snow';
  const rd = cleanToken(m.rd, 16);
  return {
    t: 's', id,
    m: mMap, sp: mSp, fs: clampNum(m.fs, 0, 9, 0) | 0,
    x: +clampNum(m.x, -6000, 6000, 0).toFixed(2),
    y: +clampNum(m.y, -200, 3000, 0).toFixed(2),
    z: +clampNum(m.z, -6000, 6000, 0).toFixed(2),
    yaw: +clampNum(m.yaw, -10, 10, 0).toFixed(3),
    rd, spd: +clampNum(m.spd, 0, 200, 0).toFixed(1),
  };
}

function onText(c, txt) {
  // 每连接令牌桶限速（突发上限 2 倍）
  const now = Date.now();
  const refill = ((now - c.lastRefill) / 1000) * MSG_PER_SEC;
  c.tokens = Math.min(MSG_PER_SEC * 2, c.tokens + Math.max(0, refill));
  c.lastRefill = now;
  if (c.tokens < 1) {
    c.dropped++;
    if (c.dropped > MSG_PER_SEC * 10) killConn(c);   // 持续刷屏：踢掉
    return;
  }
  c.tokens--;
  if (txt.length > MAX_FRAME) return;
  let m; try { m = JSON.parse(txt); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 's') {
    const room = rooms.get(c.room); if (!room) return;
    const clean = sanitizeState(m, c.id);
    const out = JSON.stringify(clean);
    if (out.length > S_MAX) return;
    for (const o of room.values()) if (o !== c) sendStr(o, out);
  } else if (m.t === 'ping') {
    sendJson(c, { t: 'pong', ts: Date.now() });
  }
}

function leaveRoom(c) {
  if (!c.room) return;
  const room = rooms.get(c.room); if (!room) { c.room = ''; return; }
  room.delete(c.id);
  const out = JSON.stringify({ t: 'leave', id: c.id });
  for (const o of room.values()) sendStr(o, out);
  if (room.size === 0) rooms.delete(c.room);
  console.log(`[房间 ${c.room}] ${c.name} 离开 · 剩 ${room.size} 人`);
  c.room = '';
}

/* 同 IP 加入频率限制（滑动 60 秒窗口） */
const ipHits = new Map();
function joinAllowed(ip) {
  const now = Date.now();
  let h = ipHits.get(ip);
  if (!h || now - h.t0 > 60000) { h = { t0: now, n: 0 }; ipHits.set(ip, h); }
  h.n++;
  if (ipHits.size > 800) for (const [k, v] of ipHits) if (now - v.t0 > 120000) ipHits.delete(k);
  return h.n <= JOIN_PER_MIN;
}

function httpText(socket, status) {
  try { socket.write('HTTP/1.1 ' + status + '\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); socket.destroy(); } catch (e) { }
}

function handleUpgrade(req, socket) {
  socket.setNoDelay(true);
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { socket.destroy(); return; }
  if (u.pathname !== '/ws') { httpText(socket, '404 Not Found'); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { httpText(socket, '400 Bad Request'); return; }
  const ip = String(socket.remoteAddress || 'unknown');
  if (conns >= MAX_CONN) { httpText(socket, '503 Service Unavailable'); return; }
  if (!joinAllowed(ip)) { httpText(socket, '429 Too Many Requests'); return; }

  const room = String(u.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ROOM';
  const name = String(u.searchParams.get('name') || '玩家').replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '').trim().slice(0, 12) || '玩家';
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');

  const c = {
    id: nid(), name, room: '', buf: Buffer.alloc(0), socket, alive: true,
    lastSeen: Date.now(), lastRefill: Date.now(), tokens: MSG_PER_SEC * 2, dropped: 0, hb: null,
  };
  let rm = rooms.get(room);
  if (rm && rm.size >= MAX_ROOM) {
    sendJson(c, { t: 'err', msg: `房间 ${room} 已满（上限 ${MAX_ROOM} 人）` });
    try { socket.end(); } catch (e) { }
    setTimeout(() => killConn(c), 250).unref();
    return;
  }
  if (!rm) { rm = new Map(); rooms.set(room, rm); }
  conns++;
  const peers = [];
  for (const o of rm.values()) peers.push({ id: o.id, name: o.name });
  c.room = room; rm.set(c.id, c);
  sendJson(c, { t: 'welcome', id: c.id, room, peers });
  const j = JSON.stringify({ t: 'join', id: c.id, name });
  for (const o of rm.values()) if (o !== c) sendStr(o, j);
  console.log(`[房间 ${room}] ${name} 加入 · 当前 ${rm.size} 人`);

  // 心跳：定期 Ping；超过 DEAD_MS 没有任何数据（含自动 Pong）→ 判死清理
  c.hb = setInterval(() => {
    if (!c.alive) return;
    if (Date.now() - c.lastSeen > DEAD_MS) { leaveRoom(c); killConn(c); return; }
    try { c.socket.write(wsFrame(0x9, Buffer.from('hb'))); } catch (e) { }
  }, HB_MS);
  if (c.hb.unref) c.hb.unref();

  let closed = false;
  const onGone = () => {
    if (closed) return; closed = true;
    c.alive = false; conns--;
    if (c.hb) { clearInterval(c.hb); c.hb = null; }
    leaveRoom(c);
  };
  socket.on('data', chunk => { if (!c.alive) return; c.lastSeen = Date.now(); c.buf = Buffer.concat([c.buf, chunk]); parseFrames(c); });
  socket.on('close', onGone);
  socket.on('error', () => { onGone(); try { socket.destroy(); } catch (e) { } });
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' };
const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); res.end(); return; }
  if (u.pathname === '/' || u.pathname === '/rooms') {
    const list = [];
    for (const [code, rm] of rooms) list.push({ code, players: rm.size, names: Array.from(rm.values()).map(c => c.name) });
    res.writeHead(200, JSON_HEADERS);
    res.end(JSON.stringify({ ok: true, name: 'XTREME room server', version: 'v3.6.0-b24', port: PORT, rooms: list }));
  } else if (u.pathname === '/health') {
    res.writeHead(200, JSON_HEADERS);
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, conns, uptimeS: Math.round((Date.now() - T0) / 1000), limits: { maxRoom: MAX_ROOM, joinPerMin: JOIN_PER_MIN, msgPerSec: MSG_PER_SEC, maxFrame: MAX_FRAME } }));
  } else {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
    res.end('XTREME room server · WebSocket: /ws?room=CODE&name=NAME');
  }
});
server.on('upgrade', (req, socket) => handleUpgrade(req, socket));
server.on('clientError', (err, socket) => { try { socket.destroy(); } catch (e) { } });
server.on('error', err => { console.error('服务器错误：', err.message); process.exit(1); });
server.listen(PORT, '::', () => {
  console.log('══════════════════════════════════════════════════════');
  console.log(` 极限运动模拟器 XTREME 联机房间服务器已启动（v3.6.0 build24 加固版）· 端口 ${PORT}`);
  console.log(` 限速 ${MSG_PER_SEC} 条/秒 · 单帧 ≤${Math.round(MAX_FRAME / 1024)}KB · 心跳 ${HB_MS}ms/超时 ${DEAD_MS}ms · 同 IP 建房 ≤${JOIN_PER_MIN}/分钟`);
  console.log('══════════════════════════════════════════════════════');
  const ifs = os.networkInterfaces();
  let any6 = false;
  for (const name of Object.keys(ifs)) for (const a of ifs[name] || []) {
    if (a.internal) continue;
    if (a.family === 'IPv4') console.log(`  局域网  : ws://${a.address}:${PORT}   （同一 Wi-Fi 的朋友填这个）`);
    else if (a.family === 'IPv6' && !/^fe80/i.test(a.address)) { any6 = true; console.log(`  公网 v6 : ws://[${a.address}]:${PORT}   （外网朋友填这个 · 路由器需放行 TCP ${PORT}）`); }
  }
  if (!any6) console.log('  （未检测到公网 IPv6 地址；如果电脑有公网 IPv6，请确认已启用并放行端口）');
  console.log(`  本机    : ws://127.0.0.1:${PORT}`);
  console.log('  客户端：标题页「联机房间」里填上面任一地址 → 创建房间 / 输入房间码加入');
  console.log('══════════════════════════════════════════════════════');
});
