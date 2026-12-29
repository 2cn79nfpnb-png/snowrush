#!/usr/bin/env node
/* =====================================================================
 * 极限运动模拟器 XTREME — 联机房间服务器（零依赖，Node ESM）
 *   用法： node server/room-server.mjs            （默认端口 8787，监听所有网卡 IPv4 + IPv6）
 *         PORT=9000 node server/room-server.mjs  （自定义端口）
 *   协议： ws://<服务器IP或IPv6>:8787/ws?room=房间码&name=昵称
 *         · 客户端可选连局域网 IPv4（如 192.168.3.5）或公网 IPv6（如 [240e:...::1]）
 *         · 服务器只做房间内状态广播中继，不存任何数据
 * ===================================================================== */
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';

const PORT = Number(process.env.PORT || 8787);
const MAX_ROOM = 16;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const rooms = new Map();   // code -> Map(id -> client)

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

function parseFrames(c) {
  for (;;) {
    const b = c.buf; if (!b || b.length < 2) return;
    const op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    let mask = null;
    if (masked) { if (b.length < off + 4) return; mask = b.subarray(off, off + 4); off += 4; }
    if (len > 1 << 20) { c.alive = false; try { c.socket.destroy(); } catch (e) { } return; }   // 单帧上限 1MB
    if (b.length < off + len) return;
    const payload = Buffer.from(b.subarray(off, off + len));
    if (mask) for (let i = 0; i < len; i++) payload[i] ^= mask[i & 3];
    c.buf = b.subarray(off + len);
    if (op === 0x8) { leaveRoom(c); try { c.socket.end(); } catch (e) { } return; }
    if (op === 0x9) { try { c.socket.write(wsFrame(0xA, payload)); } catch (e) { } continue; }
    if (op === 0x1) onText(c, payload.toString('utf8'));
  }
}

function onText(c, txt) {
  if (txt.length > 4096) return;
  let m; try { m = JSON.parse(txt); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 's') {
    const room = rooms.get(c.room); if (!room) return;
    m.id = c.id;
    const out = JSON.stringify(m);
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

function handleUpgrade(req, socket) {
  socket.setNoDelay(true);
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { socket.destroy(); return; }
  if (u.pathname !== '/ws') { socket.write('HTTP/1.1 404 Not Found\r\n\r\n'); socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.write('HTTP/1.1 400 Bad Request\r\n\r\n'); socket.destroy(); return; }
  const room = String(u.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ROOM';
  const name = String(u.searchParams.get('name') || '玩家').slice(0, 16);
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');

  const c = { id: nid(), name, room: '', buf: Buffer.alloc(0), socket, alive: true };
  let rm = rooms.get(room);
  if (!rm) { rm = new Map(); rooms.set(room, rm); }
  if (rm.size >= MAX_ROOM) {
    sendJson(c, { t: 'err', msg: `房间 ${room} 已满（上限 ${MAX_ROOM} 人）` });
    try { socket.end(); } catch (e) { }
    return;
  }
  const peers = [];
  for (const o of rm.values()) peers.push({ id: o.id, name: o.name });
  c.room = room; rm.set(c.id, c);
  sendJson(c, { t: 'welcome', id: c.id, room, peers });
  const j = JSON.stringify({ t: 'join', id: c.id, name });
  for (const o of rm.values()) if (o !== c) sendStr(o, j);
  console.log(`[房间 ${room}] ${name} 加入 · 当前 ${rm.size} 人`);

  socket.on('data', chunk => { if (!c.alive) return; c.buf = Buffer.concat([c.buf, chunk]); parseFrames(c); });
  socket.on('close', () => { c.alive = false; leaveRoom(c); });
  socket.on('error', () => { c.alive = false; leaveRoom(c); });
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/' || u.pathname === '/rooms') {
    const list = [];
    for (const [code, rm] of rooms) list.push({ code, players: rm.size, names: Array.from(rm.values()).map(c => c.name) });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, name: 'XTREME room server', port: PORT, rooms: list }));
  } else {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('XTREME room server · WebSocket: /ws?room=CODE&name=NAME');
  }
});
server.on('upgrade', (req, socket) => handleUpgrade(req, socket));
server.on('error', err => { console.error('服务器错误：', err.message); process.exit(1); });
server.listen(PORT, '::', () => {
  console.log('══════════════════════════════════════════════════════');
  console.log(` 极限运动模拟器 XTREME 联机房间服务器已启动 · 端口 ${PORT}`);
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