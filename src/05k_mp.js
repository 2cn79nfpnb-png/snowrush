/* =====================================================================
 * 极限运动模拟器 XTREME — 05k 联机（局域网 / IPv6 独立 IP 房间）
 *   · 客户端：WebSocket 连接房间服务器（server/room-server.mjs），
 *     每 0.1s 广播自身状态；其他玩家以简化人偶 + 名字牌显示在同一张地图
 *   · 服务器地址支持：192.168.3.5、192.168.3.5:8787、[240e:...::1]:8787、
 *     ws://[240e:...]:8787 —— 不写端口默认 8787
 * ===================================================================== */
const MP = { ws: null, status: 'off', room: '', name: '', addr: '', id: '', peers: new Map(), sendT: 0, _msgN: 0, want: false, retry: 0, retryTimer: null, hbTimer: null, lastRecv: 0, base: '' };
const MP_COLORS = [0xff5a36, 0x2f8fd8, 0x38c172, 0xffd23f, 0xb07cff, 0xff7ab0, 0x22c8c8, 0xf08a24];

function mpParseAddr(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  // http(s):// 也接受，自动换成 ws(s)://
  if (/^https:\/\//i.test(s)) s = 'wss://' + s.slice(8);
  else if (/^http:\/\//i.test(s)) s = 'ws://' + s.slice(7);
  let scheme = 'ws://';
  if (/^wss?:\/\//i.test(s)) { const i = s.indexOf('://'); scheme = s.slice(0, i + 3).toLowerCase(); s = s.slice(i + 3); }
  const pi = s.indexOf('/'); if (pi >= 0) s = s.slice(0, pi);
  s = s.replace(/\/+$/, '');
  if (!s) return null;
  let host = s, port = '';
  if (host.startsWith('[')) {
    const e = host.indexOf(']'); if (e < 0) return null;
    port = host.slice(e + 1).replace(/^:/, ''); host = host.slice(1, e);
  } else if ((host.match(/:/g) || []).length === 1) {
    // 恰好一个冒号 = host:port；0 个 = 纯主机；≥2 个 = 裸 IPv6（不能带端口，用 [v6]:port 写法）
    const i = host.indexOf(':'); port = host.slice(i + 1); host = host.slice(0, i);
  }
  if (!host) return null;
  if (!port) port = '8787';
  if (!/^\d{1,5}$/.test(port)) return null;
  const h = host.includes(':') ? `[${host}]` : host;
  return { base: `${scheme}${h}:${port}`, host, port };
}
function mpCode() {
  const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  for (let i = 0; i < 4; i++) s += cs[Math.floor(Math.random() * cs.length)];
  return s;
}
function mpColorOf(id) { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return MP_COLORS[h % MP_COLORS.length]; }

/* ---------------- 远端玩家简化人偶 ---------------- */
function mpBuildAvatar(name, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.7 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.30, 0.68, 10), mat); torso.position.y = 1.12;
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 10), matDark); hips.position.y = 0.76;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skin); head.position.y = 1.68;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 8, 0, TAU, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.35, metalness: 0.45 })); helmet.position.y = 1.70;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f1a24, roughness: 0.15, metalness: 0.7 })); visor.position.set(0, 1.69, 0.17);
  const mkLimb = (r, len, m) => { const mm = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 8), m); const gg = new THREE.Group(); mm.position.y = -len / 2; gg.add(mm); return gg; };
  const legL = mkLimb(0.105, 0.72, matDark); legL.position.set(0.13, 0.72, 0);
  const legR = mkLimb(0.105, 0.72, matDark); legR.position.set(-0.13, 0.72, 0);
  const armL = mkLimb(0.085, 0.6, mat); armL.position.set(0.32, 1.42, 0);
  const armR = mkLimb(0.085, 0.6, mat); armR.position.set(-0.32, 1.42, 0);
  g.add(torso, hips, head, helmet, visor, legL, legR, armL, armR);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legL, legR, armL, armR };
  // 名字牌
  try {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = 'rgba(8,14,24,0.66)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(6, 8, 244, 48, 14) : ctx.rect(6, 8, 244, 48); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 32px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(name || '玩家').slice(0, 10), 128, 33);
    const tex = new THREE.CanvasTexture(cv);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.position.y = 2.35; spr.scale.set(2.0, 0.5, 1); g.add(spr);
  } catch (e) { }
  return g;
}
function mpAddPeer(id, name) {
  if (MP.peers.has(id)) return MP.peers.get(id);
  if (!W.scene) return null;
  const mesh = mpBuildAvatar(name, mpColorOf(id));
  mesh.visible = false; W.scene.add(mesh);
  const p = { id, name, mesh, x: 0, y: -999, z: 0, yaw: 0, has: false, walkT: 0, st: 0 };
  MP.peers.set(id, p);
  return p;
}
function mpRemovePeer(id) {
  const p = MP.peers.get(id); if (!p) return;
  if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
  // v3.6.0 build24 资源释放：人偶的几何体、材质和名字牌贴图都是每人新建的，离开/清场时释放（之前只从场景摘掉会一直占显存）
  if (p.mesh && window.disposeObj3D) disposeObj3D(p.mesh, 'deep');
  MP.peers.delete(id);
}
function mpClearPeers() { for (const id of Array.from(MP.peers.keys())) mpRemovePeer(id); }

/* ---------------- 连接 ---------------- */
function mpSetStatus(txt, color) {
  MP.status = txt;
  const el = document.getElementById('mpStatus'); if (el) { el.textContent = txt || ''; el.style.color = color || '#9be6ff'; }
  mpUpdateChip();
}
function mpUpdateChip() {
  const c = document.getElementById('mpChip'); if (!c) return;
  if (MP.ws && MP.ws.readyState === 1 && MP.room) {
    c.style.display = 'flex'; c.textContent = `🌐 房间 ${MP.room} · ${MP.peers.size + 1} 人联机`;
  } else c.style.display = 'none';
}
function mpClearTimers() {
  if (MP.retryTimer) { clearTimeout(MP.retryTimer); MP.retryTimer = null; }
  if (MP.hbTimer) { clearInterval(MP.hbTimer); MP.hbTimer = null; }
}
/* 心跳独立于渲染帧率（setInterval）：每 5 秒发 ping；18 秒没收到任何消息 → 认为连接假死，关掉触发重连 */
function mpStartHeartbeat() {
  if (MP.hbTimer) { clearInterval(MP.hbTimer); MP.hbTimer = null; }
  MP.hbTimer = setInterval(() => {
    const ws = MP.ws;
    if (!ws || ws.readyState !== 1) return;
    if (MP.lastRecv && Date.now() - MP.lastRecv > 18000) { try { ws.close(); } catch (e) { } return; }
    try { ws.send(JSON.stringify({ t: 'ping', ts: Date.now() })); } catch (e) { }
  }, 5000);
}
function mpDisconnect(msg) {
  MP.want = false;                          // 手动断开：不再自动重连
  mpClearTimers();
  if (MP.ws) { try { MP.ws.onclose = null; MP.ws.close(); } catch (e) { } }
  MP.ws = null; mpClearPeers(); MP.room = ''; MP.retry = 0;
  if (msg !== false) mpSetStatus(msg || '已断开', '#9aa7b8');
  mpUpdateChip();
}
/* 断线自动重连：1s → 2s → 4s → 8s → 10s 封顶，一直重试直到手动断开 */
function mpScheduleReconnect() {
  if (!MP.want || MP.retryTimer) return;
  const delay = Math.min(10000, 1000 * Math.pow(2, Math.min(MP.retry, 4)));
  MP.retry++;
  mpSetStatus(`连接断开 · ${Math.round(delay / 1000)} 秒后自动重连（第 ${MP.retry} 次，点「断开」取消）…`, '#ffcf6b');
  mpUpdateChip();
  MP.retryTimer = setTimeout(() => { MP.retryTimer = null; mpOpen(); }, delay);
}
function mpOpen() {
  if (!MP.want || !MP.base) return;
  if (MP.hbTimer) { clearInterval(MP.hbTimer); MP.hbTimer = null; }
  if (MP.ws) { try { MP.ws.onclose = null; MP.ws.close(); } catch (e) { } MP.ws = null; }
  const room = MP.room, name = MP.name;
  const url = `${MP.base}/ws?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`;
  let ws;
  try { ws = new WebSocket(url); } catch (e) { mpScheduleReconnect(); return; }
  MP.ws = ws; MP.lastRecv = Date.now(); mpStartHeartbeat();
  ws.onopen = () => {
    if (MP.ws !== ws) return;
    MP.lastRecv = Date.now();
    mpSetStatus(`已连接 · 房间 ${room} · 把房间码/服务器地址告诉朋友即可加入`, '#8fe6a0');
  };
  ws.onerror = () => { if (MP.ws === ws) mpSetStatus('连接失败：检查地址、端口(默认 8787)与防火墙，稍后会自动重试', '#ff8f6b'); };
  ws.onclose = () => {
    if (MP.ws !== ws) return;
    MP.ws = null;
    if (MP.hbTimer) { clearInterval(MP.hbTimer); MP.hbTimer = null; }
    mpClearPeers(); mpUpdateChip();
    if (MP.want) mpScheduleReconnect(); else mpSetStatus('连接已断开', '#9aa7b8');
  };
  ws.onmessage = ev => {
    if (MP.ws !== ws) return;
    MP.lastRecv = Date.now();
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.t === 'welcome') {
      const wasReconnect = MP.retry > 0 || MP._hadWelcome;
      MP.retry = 0; MP.id = m.id; MP._hadWelcome = true;
      mpClearPeers();                                   // 重连后以服务器名单为准，清掉旧人偶
      (m.peers || []).forEach(p => mpAddPeer(p.id, p.name));
      mpSetStatus(`已加入房间 ${room} · 当前 ${MP.peers.size + 1} 人`, '#8fe6a0'); mpUpdateChip();
      if (window.HUD && HUD.toast) HUD.toast(wasReconnect ? `🔁 已重新连接房间 ${room}` : `🌐 已加入联机房间 ${room}`, '#9be6ff');
    } else if (m.t === 'join') {
      mpAddPeer(m.id, m.name);
      if (window.HUD && HUD.toast) HUD.toast(`👋 ${m.name} 加入了房间`, '#9be6ff');
      mpSetStatus(`房间 ${room} · 当前 ${MP.peers.size + 1} 人`, '#8fe6a0'); mpUpdateChip();
    } else if (m.t === 'leave') {
      const p = MP.peers.get(m.id); mpRemovePeer(m.id);
      if (p && window.HUD && HUD.toast) HUD.toast(`👋 ${p.name} 离开了房间`, '#9aa7b8');
      mpSetStatus(`房间 ${room} · 当前 ${MP.peers.size + 1} 人`, '#8fe6a0'); mpUpdateChip();
    } else if (m.t === 's') {
      const p = MP.peers.get(m.id); if (!p) return;
      p.m = m.m; p.sp = m.sp; p.fs = m.fs;
      p.tx = m.x; p.ty = m.y; p.tz = m.z; p.tyaw = m.yaw; p.spd = m.spd || 0; p.has = true;
    } else if (m.t === 'pong') {
      // 心跳回包：lastRecv 已在上面刷新
    } else if (m.t === 'err') {
      MP.want = false; MP.retry = 0; mpClearTimers();   // 被服务器拒绝（如房间已满）：不重连
      mpSetStatus(m.msg || '加入失败', '#ff8f6b');
    }
  };
}
function mpConnect(addrRaw, room, name) {
  const parsed = mpParseAddr(addrRaw);
  if (!parsed) { mpSetStatus('请填写服务器地址（例如 192.168.3.5 或 [240e:xxx::1]:8787）', '#ff8f6b'); return; }
  room = String(room || '').trim().toUpperCase() || mpCode();
  name = String(name || '').trim() || ('玩家' + Math.floor(Math.random() * 90 + 10));
  if (MP.retryTimer) { clearTimeout(MP.retryTimer); MP.retryTimer = null; }
  if (MP.ws) { try { MP.ws.onclose = null; MP.ws.close(); } catch (e) { } MP.ws = null; }
  mpClearPeers();
  MP.room = room; MP.name = name; MP.addr = parsed.base; MP.base = parsed.base;
  MP.want = true; MP.retry = 0; MP._hadWelcome = false;
  try { localStorage.setItem('xtreme_mp_v1', JSON.stringify({ addr: addrRaw, name })); } catch (e) { }
  mpSetStatus(`正在连接 ${parsed.base} …`, '#9be6ff');
  mpOpen();
}

/* ---------------- 每帧调用：发送 + 插值 ---------------- */
function mpSendNow() {
  if (!MP.ws || MP.ws.readyState !== 1) return;
  let fs = 0;
  if (G.sport === 'foot') fs = FW.state === 'ground' ? 0 : FW.state === 'air' ? 1 : FW.state === 'climb' ? 2 : FW.state === 'swim' ? 3 : FW.state === 'ws' ? 4 : FW.state === 'pg' ? 5 : 6;
  const msg = { t: 's', m: G.map, sp: G.sport, fs, x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(3), rd: G.ride, spd: +(P.speed || 0).toFixed(1) };
  try { MP.ws.send(JSON.stringify(msg)); } catch (e) { }
}
function updateMP(dt) {
  if (!MP.ws || MP.ws.readyState !== 1) { if (MP.peers.size) mpUpdatePeers(dt); return; }
  MP.sendT += dt;
  if (MP.sendT >= 0.1) { MP.sendT = 0; if (G.started) mpSendNow(); }
  mpUpdatePeers(dt);
}
function mpUpdatePeers(dt) {
  for (const p of MP.peers.values()) {
    const show = p.has && G.started && p.m === G.map;
    p.mesh.visible = show;
    if (!show) continue;
    if (p.x === 0 && p.y === -999) { p.x = p.tx; p.y = p.ty; p.z = p.tz; p.yaw = p.tyaw; }
    const k = 1 - Math.exp(-9 * dt);
    const ox = p.x, oz = p.z;
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k;
    let dy = wrapA(p.tyaw - p.yaw); p.yaw = wrapA(p.yaw + dy * k);
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.rotation.order = 'YXZ';
    // 姿态：自由落体/翼装/游泳 → 趴平；其余站立，移动时摆腿
    const fs = p.fs || 0, sp = p.spd || 0;
    const flat = (p.sp === 'foot' && (fs === 1 || fs === 4 || fs === 3)) || p.sp === 'skydive' || p.sp === 'wingsuit';
    if (p.sp === 'foot' && fs === 3) p.mesh.rotation.set(-1.22, p.yaw, 0);
    else if (flat) p.mesh.rotation.set(-1.15, p.yaw, 0);
    else p.mesh.rotation.set(0, p.yaw, 0);
    const moving = Math.hypot(p.tx - ox, p.tz - oz) / Math.max(dt, 0.001) > 0.8;
    p.walkT += dt * (moving ? (4 + sp * 0.9) : 0);
    const sw = moving ? Math.sin(p.walkT) * 0.6 : 0;
    const ud = p.mesh.userData;
    if (ud.legL) { ud.legL.rotation.x = sw; ud.legR.rotation.x = -sw; ud.armL.rotation.x = -sw * 0.8; ud.armR.rotation.x = sw * 0.8; }
  }
}

/* ---------------- v3.8.2：安卓端「本机架设房间」——手机直接当服务器 ----------------
 * MainActivity 注入了 window.XtremeHost 桥（hostStart/hostStop/hostStatus），
 * 里面跑的是同一套协议的 Java 版房间服务器（apk/src/.../RoomServer.java），端口 8787。
 * 手机自己用 127.0.0.1:8787 连本机；别人填手机上显示的 Wi‑Fi / 热点 / IPv6 地址。 */
function mpHostBridge() { return (window.XtremeHost && typeof window.XtremeHost.hostStart === 'function') ? window.XtremeHost : null; }
function mpHostKindLabel(k) {
  return ({ wifi: '同一 Wi‑Fi 的朋友填', hotspot: '连你手机热点的朋友填', lan: '局域网的朋友填', v6: 'IPv6 外网填（路由器需放行入站）', cell6: '流量 IPv6 外网填（部分运营商屏蔽入站）', cell4: '流量内网地址（一般连不上）' })[k] || '朋友填';
}
function mpHostRender(res, roomCode) {
  const box = document.getElementById('mpHostInfo'); if (!box) return;
  const hb = document.getElementById('mpHost'), hs = document.getElementById('mpHostStop');
  if (hb) hb.classList.add('hidden'); if (hs) hs.classList.remove('hidden');
  const addrs = (res && res.addrs) || [];
  let h = '<div style="color:#ffe9a8">📡 本机服务器运行中 · 端口 ' + (res.port || 8787) + (roomCode ? ' · 房间码 <b>' + roomCode + '</b>' : '') + '</div>';
  if (!addrs.length) h += '<div>没找到可用地址：先连上 Wi‑Fi 或开热点，再让朋友连同一网络</div>';
  for (const a of addrs) h += '<div>' + mpHostKindLabel(a.kind) + '：<b>' + a.url + '</b></div>';
  h += '<div>朋友在「联机房间」填上面任一地址 + 房间码 → 点「加入房间」；你自己已自动连本机</div>';
  box.innerHTML = h; box.classList.remove('hidden');
}
function mpHostStart() {
  const $ = id => document.getElementById(id);
  const br = mpHostBridge();
  if (!br) { mpSetStatus('只有安卓 App 能本机架设（手机当服务器）；电脑 / 网页版请在电脑上运行 node server/room-server.mjs', '#ffcf6b'); return; }
  let res = null;
  try { res = JSON.parse(br.hostStart(8787) || '{}'); } catch (e) { res = null; }
  if (!res || !res.ok) { mpSetStatus('本机服务器启动失败：' + ((res && res.err) || '未知错误'), '#ff8f6b'); return; }
  const name = ($('mpName') && $('mpName').value || '').trim();
  const typed = ($('mpRoom') && $('mpRoom').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const code = typed || mpCode();
  if ($('mpRoom')) $('mpRoom').value = code;
  if ($('mpAddr')) $('mpAddr').value = '127.0.0.1:' + res.port;
  mpHostRender(res, code);
  mpConnect('127.0.0.1:' + res.port, code, name);
}
function mpHostStop() {
  const br = mpHostBridge();
  try { if (br && typeof br.hostStop === 'function') br.hostStop(); } catch (e) { }
  const box = document.getElementById('mpHostInfo'); if (box) { box.innerHTML = ''; box.classList.add('hidden'); }
  const hb = document.getElementById('mpHost'), hs = document.getElementById('mpHostStop');
  if (hs) hs.classList.add('hidden'); if (hb) hb.classList.remove('hidden');
  mpDisconnect('已停止本机服务器');
}

function mpInitUI() {
  const $ = id => document.getElementById(id);
  try { const s = JSON.parse(localStorage.getItem('xtreme_mp_v1') || '{}'); if ($('mpAddr') && s.addr) $('mpAddr').value = s.addr; if ($('mpName') && s.name) $('mpName').value = s.name; } catch (e) { }
  if ($('mpCreate')) $('mpCreate').addEventListener('click', () => {
    const addr = ($('mpAddr').value || '').trim(), name = ($('mpName').value || '').trim();
    const typed = (($('mpRoom').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
    const code = typed || mpCode(); if ($('mpRoom')) $('mpRoom').value = code;
    mpConnect(addr, code, name);
  });
  if ($('mpJoin')) $('mpJoin').addEventListener('click', () => {
    const addr = ($('mpAddr').value || '').trim(), name = ($('mpName').value || '').trim(), room = ($('mpRoom').value || '').trim().toUpperCase();
    if (!room) { mpSetStatus('请填写房间码（4 位，例如 K7QM）', '#ff8f6b'); return; }
    mpConnect(addr, room, name);
  });
  if ($('mpLeave')) $('mpLeave').addEventListener('click', () => mpDisconnect('已断开连接'));
  if ($('mpHost')) $('mpHost').addEventListener('click', mpHostStart);
  if ($('mpHostStop')) $('mpHostStop').addEventListener('click', mpHostStop);
  // v3.8.2：安卓端如果本机服务器还在跑（页面重载 / 暂停返回），把地址列表恢复出来
  const br = mpHostBridge();
  if (br && typeof br.hostStatus === 'function') {
    try { const st = JSON.parse(br.hostStatus() || '{}'); if (st && st.ok && st.running) mpHostRender(st, ''); } catch (e) { }
  } else if ($('mpHost')) { $('mpHost').title = '只有安卓 App 支持「手机当服务器」'; }
  mpUpdateChip();
}

window.MP = MP;
window.mpConnect = mpConnect;
window.mpDisconnect = mpDisconnect;
window.mpParseAddr = mpParseAddr;
window.updateMP = updateMP;
window.mpInitUI = mpInitUI;
window.mpHostStart = mpHostStart;
window.mpHostStop = mpHostStop;
window.mpUpdateChip = mpUpdateChip;
