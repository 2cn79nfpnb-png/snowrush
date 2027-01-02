/* =====================================================================
 * 极限运动模拟器 XTREME — 05o 钓鱼（v3.5，草原 / 森林湖泊）
 *   · 合成鱼竿（2 木棍 + 2 纤维）→ 装备后站湖边按 C/⚔ 抛竿
 *   · 浮漂落水后 2~5 秒随机咬钩 → 1.15 秒内再按一次收竿即可钓到鱼
 *   · 鱼的种类：鲤鱼 / 虹鳟 / 锦鲤 / 大草鱼（概率不同），生鱼可去火堆烤成烤鱼
 * ===================================================================== */

const FISH = {
  state: 'idle', t: 0, wait: 0, biteT: 0, dur: 0.62,
  bob: null, line: null, linePos: null, target: null, from: null,
  castX: 0, castZ: 0, last: '', species: null,
};
const FISH_KINDS = [
  { name: '鲤鱼', ic: '🐟', w: 50 },
  { name: '虹鳟', ic: '🐠', w: 30 },
  { name: '锦鲤', ic: '🎏', w: 13 },
  { name: '大草鱼', ic: '🐟', w: 7 },
];

function fishEnsureFx() {
  if (!FISH.bob) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff4a4a }));
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 6, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), new THREE.MeshBasicMaterial({ color: 0xf4f4f4 }));
    g.add(top, bot);
    g.visible = false;
    FISH.bob = g;
  }
  if (!FISH.line) {
    const geo = new THREE.BufferGeometry();
    FISH.linePos = new Float32Array(6);
    geo.setAttribute('position', new THREE.BufferAttribute(FISH.linePos, 3));
    FISH.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.72 }));
    FISH.line.frustumCulled = false;
  }
}
function fishShowFx(on) {
  fishEnsureFx();
  if (on) {
    if (!FISH.bob.parent) W.scene.add(FISH.bob);
    if (!FISH.line.parent) W.scene.add(FISH.line);
    FISH.bob.visible = true; FISH.line.visible = true;
  } else {
    FISH.bob.visible = false; FISH.line.visible = false;
  }
}
function fishRodTip(out) {
  const yaw = P.yaw;
  const lx = 0.30, ly = 2.29, lz = 1.76;
  out.x = P.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz;
  out.y = P.y + ly;
  out.z = P.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz;
  return out;
}
function fishCancel(msg) {
  FISH.state = 'idle'; FISH.t = 0;
  fishShowFx(false);
  if (msg) HUD.toast(msg, '#9be6ff');
}
function fishAction() {
  if (!SURV.on) return;
  if (!SURV.hasRod) { HUD.toast('🎣 还没有鱼竿：背包「合成」里用 2 木棍 + 2 纤维 做一根', '#ffd23f'); return; }
  if (FISH.state === 'bite') { fishCatch(); return; }
  if (FISH.state !== 'idle') { fishCancel('🎣 收竿'); return; }
  if (FW.state !== 'ground') { HUD.toast('🎣 要站在岸上才能抛竿', '#ffd23f'); return; }
  const b = biomeOf(G.map), wd = waterDef(b);
  if (!wd) { HUD.toast('🎣 这里没有湖，雪岭原野 / 雪境松林的冰湖边才能钓鱼', '#ffd23f'); return; }
  const a = P.yaw + (CAM.lookYaw || 0);
  let tx = 0, tz = 0, found = false;
  for (let d = 2.6; d <= 11; d += 0.5) {
    const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
    if (isWaterAt(x, z, b)) { tx = x; tz = z; found = true; break; }
  }
  if (!found) { HUD.toast('🎣 面向湖边（11 米内有水）才能抛竿', '#ffd23f'); return; }
  // 抛得再远一点，落到更像水面的地方
  for (let k = 0; k < 4; k++) {
    const nx = tx + Math.sin(a) * 0.8, nz = tz + Math.cos(a) * 0.8;
    if (!isWaterAt(nx, nz, b)) break;
    tx = nx; tz = nz;
  }
  fishEnsureFx();
  FISH.from = fishRodTip({});
  FISH.target = { x: tx, y: wd.wy + 0.03, z: tz };
  FISH.castX = P.x; FISH.castZ = P.z;
  FISH.state = 'cast'; FISH.t = 0;
  FISH.bob.position.set(FISH.from.x, FISH.from.y, FISH.from.z);
  fishShowFx(true);
  if (window.sfxWhoosh) sfxWhoosh();
}
function fishCatch() {
  let tot = 0; for (const k of FISH_KINDS) tot += k.w;
  let r = Math.random() * tot, pick = FISH_KINDS[0];
  for (const k of FISH_KINDS) { if (r < k.w) { pick = k; break; } r -= k.w; }
  FISH.last = pick.name;
  SURV.inv.fish = (SURV.inv.fish || 0) + 1;
  SURV.stats.fish = (SURV.stats.fish || 0) + 1;
  G.score = (G.score || 0) + 40;
  HUD.toast(`🎣 上钩了！钓到 ${pick.ic} ${pick.name} ×1 · +40 分 · 去火堆按 F 烤成烤鱼`, '#ffd23f');
  if (window.sfxDing) sfxDing(900, 0.35);
  // 水花
  if (window.W && W.spray && W.spray.count) {
    for (let i = 0; i < 10; i++) {
      const k = (W.spray.head + i) % W.spray.count;
      const ang = Math.random() * TAU, sp = 0.8 + Math.random() * 1.6;
      W.spray.pos[k * 3] = FISH.target.x; W.spray.pos[k * 3 + 1] = FISH.target.y + 0.05; W.spray.pos[k * 3 + 2] = FISH.target.z;
      W.spray.vel[k * 3] = Math.cos(ang) * sp; W.spray.vel[k * 3 + 1] = 1.4 + Math.random() * 2.2; W.spray.vel[k * 3 + 2] = Math.sin(ang) * sp;
      W.spray.life[k] = 0.35 + Math.random() * 0.3;
    }
    W.spray.head = (W.spray.head + 10) % W.spray.count; W.spray._dirty = true;
  }
  if (window.survGoal) survGoal('fish');
  fishCancel('');
}
function updateFishing(dt) {
  if (FISH.state === 'idle') return;
  if (!SURV.on || FW.weapon !== 'rod' || FW.state !== 'ground') { fishCancel(''); return; }
  if (Math.hypot(P.x - FISH.castX, P.z - FISH.castZ) > 1.8) { fishCancel('🎣 走动把线扯回来了'); return; }
  const bob = FISH.bob, tg = FISH.target, from = FISH.from;
  FISH.t += dt;
  if (FISH.state === 'cast') {
    const k = clamp(FISH.t / FISH.dur, 0, 1);
    bob.position.x = lerp(from.x, tg.x, k);
    bob.position.z = lerp(from.z, tg.z, k);
    bob.position.y = lerp(from.y, tg.y, k) + Math.sin(k * Math.PI) * 1.45;
    if (k >= 1) { FISH.state = 'wait'; FISH.wait = 2.0 + Math.random() * 3.0; }
  } else if (FISH.state === 'wait') {
    FISH.wait -= dt;
    bob.position.set(tg.x, tg.y + Math.sin(G.time * 3.2) * 0.012, tg.z);
    if (FISH.wait <= 0) {
      FISH.state = 'bite'; FISH.biteT = 1.15;
      HUD.toast('🐟 有鱼咬钩了！快按 C / ⚔ 收竿！', '#ffd23f');
      if (window.sfxDing) sfxDing(840, 0.16);
    }
  } else if (FISH.state === 'bite') {
    FISH.biteT -= dt;
    bob.position.set(tg.x + Math.sin(G.time * 21) * 0.04, tg.y - 0.09 + Math.sin(G.time * 26) * 0.045, tg.z + Math.cos(G.time * 17) * 0.04);
    if (FISH.biteT <= 0) fishCancel('🐟 鱼跑掉了…再抛一次吧');
  }
  // 鱼线：竿尖 → 浮漂
  if (FISH.line && FISH.bob.visible) {
    const tip = fishRodTip({});
    const p = FISH.linePos;
    p[0] = tip.x; p[1] = tip.y; p[2] = tip.z;
    p[3] = bob.position.x; p[4] = bob.position.y + 0.06; p[5] = bob.position.z;
    FISH.line.geometry.attributes.position.needsUpdate = true;
  }
}
function fishPrompt() {
  if (FW.weapon !== 'rod' || !window.SURV) return '';
  const cnt = SURV.stats.fish || 0, inv = SURV.inv.fish || 0;
  if (FISH.state === 'bite') return IS_TOUCH ? '🐟 咬钩了！快按 🎣 收竿！' : '🐟 咬钩了！快按 <b>C</b> / ⚔ 收竿！';
  if (FISH.state !== 'idle') return IS_TOUCH ? '🎣 等鱼咬钩…（按 🎣 收竿）' : '🎣 等鱼咬钩…（按 <b>C</b> 收竿）';
  const tip = `已钓 ${cnt} 条 · 生鱼 ${inv}`;
  return IS_TOUCH ? `🎣 面向湖边按 🎣 抛竿（11 米内有水）· ${tip}` : `🎣 面向湖边按 <b>C</b> 抛竿（11 米内有水）· ${tip}`;
}

window.FISH = FISH;
window.fishAction = fishAction;
window.updateFishing = updateFishing;
window.fishPrompt = fishPrompt;
window.fishCancel = fishCancel;
