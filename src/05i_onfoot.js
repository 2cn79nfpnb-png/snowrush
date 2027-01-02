/* =====================================================================
 * 极限运动模拟器 XTREME — 05i 徒步探索模式（foot）
 *   跑步 / 冲刺 / 跳跃 / 爬树 / 游泳 / 跳水 / 刀剑劈砍大树 / 捡骑载具 /
 *   翼装（飞行中可立即卸掉）/ 滑翔伞（空中开伞）/ 背包 / 传送
 *   规则：只有 翼装、滑雪板、滑翔伞、武器 能放进背包；
 *        自行车 / 摩托 / 雪橇 / 滑翔机 只能骑上，下车留在原地，不能带走。
 * ===================================================================== */

const FW = {
  state: 'ground',          // ground | air | climb | swim | ws | pg | mount
  vy: 0, airT: 0, gSpd: 0, climbT: 0, _safeT: 0,
  tree: null, mount: null,
  swing: 0, swingCd: 0, swingDir: 1,
  wornWs: false,
  inv: { ws: false, pg: false, board: true, knife: true, sword: false },
  weapon: 'knife',          // knife | sword
  wRoll: 0, wPitch: 0, wSpd: 0,
  pgSpeed: 0, pgRoll: 0, pgPitch: 0,
  diveT: 0, swimSpd: 0, glSpd: 0, glRoll: 0,
  swordG: null, lastSafe: { x: 0, z: 0 },
};
const BAG = { open: false };

function clampWorld(nx, nz) {
  const lim = WORLD - 2;   // v3.7：边界 160 m 是等高衔接带（16 m 低地），可以走到 / 飞到边沿再跨图
  return [clamp(nx, -lim, lim), clamp(nz, -lim, lim)];
}

/* ---------------- 放置 ---------------- */
function footPlaceAt(x, z, yaw) {
  const b = biomeOf(G.map);
  if (x === undefined) {
    if (b === 'grass') { x = B_GRASS_SPAWN.x; z = B_GRASS_SPAWN.z; yaw = B_GRASS_SPAWN.yaw; }
    else if (b === 'forest') { x = B_FOREST_SPAWN.x; z = B_FOREST_SPAWN.z; yaw = B_FOREST_SPAWN.yaw; }
    else { x = VILLAGE.x - 60; z = VILLAGE.z - 40; yaw = Math.PI; }
  }
  if (FW.mount) footDismount(false);
  FW.state = 'ground'; FW.tree = null; FW.vy = 0; FW.airT = 0; FW.gSpd = 0; FW.diveT = 0; FW.swimSpd = 0;
  FW.wRoll = FW.wPitch = 0; FW.pgRoll = FW.pgPitch = 0; FW.pgSpeed = 0;
  P.x = x; P.z = z; P.y = terrainH(x, z) + 0.05; P.yaw = yaw;
  P.vx = P.vz = P.vy = 0; P.speed = 0; P.grounded = true;
  FW.lastSafe.x = x; FW.lastSafe.z = z;
  CAM.lookYaw = 0; CAM.lookPitch = 0;
  if (P.model) { P.model.root.visible = true; P.model.root.position.set(P.x, P.y, P.z); P.model.root.rotation.order = 'YXZ'; P.model.root.rotation.set(0, P.yaw, 0); }
  if (typeof W !== 'undefined' && W && W.camera) {
    const a = P.yaw + Math.PI;
    CAM.pos.set(P.x + Math.sin(a) * 5.2, P.y + 2.6, P.z + Math.cos(a) * 5.2);
    CAM.look.set(P.x + Math.sin(P.yaw) * 4.2, P.y + 1.4, P.z + Math.cos(P.yaw) * 4.2);
  }
}

/* ---------------- 视觉：刀/剑 + 伞翼 ---------------- */
function attachFootWeapons() {
  const r = P.model && P.model.rig; if (!r || !r.armR || !r.armR.hand) return;
  // v3.6.0 build24 资源释放修复：重建人物模型后，把已有的剑/弓/鱼竿挂到新模型的手上（不再重复新建导致泄漏，也不再“换地图后弓和鱼竿消失”）
  const hand = r.armR.hand;
  for (const w of [FW.swordG, FW.bowG, FW.rodG]) { if (w && w.parent !== hand) hand.add(w); }
  if (FW.swordG && FW.bowG && FW.rodG) { footRefreshWeaponScale(); return; }
  if (FW.swordG) { /* 已有剑，只补建缺失的弓/鱼竿 */ } else {
  const g = new THREE.Group();
  const matBlade = new THREE.MeshStandardMaterial({ color: 0xe6eef6, roughness: 0.16, metalness: 0.95 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xd9b03c, roughness: 0.35, metalness: 0.8 });
  const matGrip = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.8, metalness: 0.05 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.60, 0.075), matBlade); blade.position.set(0, -0.52, 0.03);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), matBlade); tip.position.set(0, -0.89, 0.03); tip.rotation.x = Math.PI; tip.scale.set(0.45, 1, 1.35);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.18), matGold); guard.position.set(0, -0.20, 0.03);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.1, 6), matGrip); grip.position.set(0, -0.14, 0.03);
  g.add(blade, tip, guard, grip);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  hand.add(g);
  FW.swordG = g;
  }
  // v3.4 木弓模型（弓背朝前，握把在原点）
  if (!FW.bowG) {
    const bg = new THREE.Group();
    const matBow = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.68 });
    const matStr = new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.8 });
    const matGrip2 = new THREE.MeshStandardMaterial({ color: 0x33261c, roughness: 0.85 });
    const arc = new THREE.TorusGeometry(0.42, 0.024, 6, 16, Math.PI * 1.05);
    arc.rotateZ(-Math.PI * 1.05 / 2); arc.rotateY(-Math.PI / 2); arc.translate(0, 0, -0.42);
    const limb = new THREE.Mesh(arc, matBow);
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.84, 0.007), matStr); str.position.z = -0.45;
    const grip2 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.17, 7), matGrip2);
    bg.add(limb, str, grip2);
    bg.position.set(0, -0.16, 0.07); bg.visible = false;
    bg.traverse(o => { if (o.isMesh) o.castShadow = true; });
    hand.add(bg);
    FW.bowG = bg;
  }
  // v3.5 鱼竿模型（细竹竿，握把在原点，竿身沿 +Z 伸出 1.8m）
  if (!FW.rodG) {
    const rg = new THREE.Group();
    const matRod = new THREE.MeshStandardMaterial({ color: 0xc9a15a, roughness: 0.7 });
    const matTip = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.030, 1.8, 5), matRod);
    pole.rotation.x = Math.PI / 2; pole.position.z = 0.9; rg.add(pole);
    const gripR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 6), matTip);
    gripR.rotation.x = Math.PI / 2; gripR.position.z = 0.02; rg.add(gripR);
    rg.position.set(0, -0.2, 0.05); rg.visible = false;
    rg.traverse(o => { if (o.isMesh) o.castShadow = true; });
    hand.add(rg);
    FW.rodG = rg;
  }
  footRefreshWeaponScale();
}
function footRefreshWeaponScale() {
  if (!FW.swordG) return;
  const sw = FW.weapon === 'sword', bow = FW.weapon === 'bow', rod = FW.weapon === 'rod';
  FW.swordG.scale.set(sw ? 1.25 : 1, sw ? 1.5 : 1, sw ? 1.3 : 1);
  FW.swordG.visible = !bow && !rod;
  if (FW.bowG) FW.bowG.visible = bow;
  if (FW.rodG) FW.rodG.visible = rod;
  if (!bow) FW.aim = false;
  if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
}
function applyFootVisual() {
  if (!P.model) return;
  P.model.root.visible = true;
  if (P.model.gear) P.model.gear.visible = false;
  if (P.model.rig && P.model.rig.poles) { P.model.rig.poles.l.visible = false; P.model.rig.poles.r.visible = false; }
  P.model.stance.rotation.y = 0; P.model.stance.position.set(0, 0, 0);
  attachFootWeapons();
  if (W.pg && W.pg.wing) {
    if (W.pg.wing.parent && W.pg.wing.parent !== P.model.root) W.pg.wing.parent.remove(W.pg.wing);
    if (W.pg.wing.parent !== P.model.root) P.model.root.add(W.pg.wing);
    W.pg.wing.visible = (FW.state === 'pg');
    W.pg.wing.position.set(0, 5.53, 0);
    W.pg.wing.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  }
}

/* ---------------- 道具列表 ---------------- */
function footItems() { const b = biomeOf(G.map); return BIOME.items[b] || []; }
function nearestFootItem(maxD) {
  let best = null, bd = maxD * maxD;
  for (const it of footItems()) {
    if (it.taken) continue;
    const d2 = (it.x - P.x) * (it.x - P.x) + (it.z - P.z) * (it.z - P.z);
    if (d2 < bd && Math.abs(it.y - P.y) < 4.5) { bd = d2; best = it; }
  }
  return best;
}
function footItemActionLabel(it) {
  if (it.snowRide) return `穿上${it.name}`;
  return it.kind === 'ride' ? `骑上${it.name}` : `拾取${it.name}`;
}
function useFootItem(it) {
  // v3.8.1：雪域脱下来的雪具 / 载具 → 按 F 重新穿上，切回雪山滑雪
  if (it.snowRide) {
    if (it.mesh && it.mesh.parent) it.mesh.parent.remove(it.mesh);
    it.taken = true;
    const lst = footItems(); const k = lst.indexOf(it); if (k >= 0) lst.splice(k, 1);
    if (window.enterSnowRide) enterSnowRide(it.ride, it.x, it.z, it.yaw);
    if (window.HUD) HUD.toast(`⛷ 重新穿上${it.ic}${it.name}！F 可随时再脱下来`, '#ffd23f');
    if (window.sfxDing) sfxDing(720, 0.25);
    return;
  }
  if (it.kind === 'ride') {
    FW.mount = { type: it.ride, item: it, spd: it.type === 'glider' ? 14 : 0, air: false, vy: 0, visPitch: 0, visRoll: 0, wheels: null };
    FW.state = 'mount';
    if (it.type === 'glider') { FW.glSpd = 14; it.mesh.rotation.order = 'YXZ'; FW.vy = 0; P.grounded = false; P.y += 0.6; HUD.toast('🛩 滑翔机起飞！A/D 转向 · 上推俯冲提速 / 下拉减速 · F 下机', '#9be6ff'); }
    else if (it.type === 'jeep' || it.type === 'atv') HUD.toast(`${it.ic} ${it.name}发动！上推油门 / 下拉刹车 · ⚡冲刺=氮气加速 · 冲坡顶能飞起来 · F 下车（车留在原地）`, '#ffd23f');
    else HUD.toast(`${it.ic} 骑上${it.name}！A/D 转向 · 上推加速 / 下拉刹车 · F 下车（车留在原地，不能带走）`, '#ffd23f');
    if (window.sfxDing) sfxDing(700, 0.25);
    return;
  }
  // 背包类
  it.taken = true; it.mesh.visible = false;
  if (it.bag === 'ws') { FW.inv.ws = true; FW.wornWs = true; HUD.toast('🪽 翼装已放入背包并穿上：从高处跳下会自动展开滑翔', '#9be6ff'); }
  else if (it.bag === 'pg') { FW.inv.pg = true; HUD.toast('🪂 滑翔伞已放入背包：空中下落时按 ⬆/空格 开伞，背包里也能直接起飞', '#9be6ff'); }
  else if (it.bag === 'sword') { FW.inv.sword = true; FW.weapon = 'sword'; footRefreshWeaponScale(); HUD.toast('🗡 获得长剑并装备！攻击力更高，砍树 2 下就倒', '#ffd23f'); }
  if (window.sfxDing) sfxDing(880, 0.3);
  refreshBag();
}

/* ---------------- 交互（F / 黄色按钮） ---------------- */
function footInteract() {
  if (G.sport !== 'foot' || !G.started) return;
  if (FW.aim) { FW.aim = false; if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } } return; }
  if (FW.state === 'ws') { detachWingsuit(); return; }
  if (FW.state === 'pg') {
    FW.state = 'air'; FW.airT = 0.2; FW.vy = Math.min(FW.vy || -1, -1.5); FW.gSpd = Math.max(4, FW.pgSpeed * 0.8);
    HUD.toast(FW.inv.pg ? '🪂 已收伞 · 自由落体！按 ⬆/空格 可再开伞' : '🪂 已收伞', '#9be6ff'); return;
  }
  if (FW.state === 'mount') { footDismount(); return; }
  if (FW.state === 'climb') { FW.state = 'air'; FW.airT = 0.1; FW.vy = 4.6; FW.gSpd = -3.5; FW.tree = null; return; }
  if (FW.state !== 'ground') return;
  const it = nearestFootItem(3.6);
  // v3.8.1：雪山徒步时走近停着的雪地摩托 → 再骑上去（离得比脚边拾取物更近时优先摩托）
  const smf = window.nearSnowmobileFoot && nearSnowmobileFoot();
  if (it && smf && W.snowmobile) {
    const di = Math.hypot(it.x - P.x, it.z - P.z), ds = Math.hypot(W.snowmobile.x - P.x, W.snowmobile.z - P.z);
    if (ds < di) { if (window.mountSnowmobileFromFoot) mountSnowmobileFromFoot(); return; }
  }
  if (it) { useFootItem(it); return; }
  if (smf) { if (window.mountSnowmobileFromFoot) mountSnowmobileFromFoot(); return; }
  // v3.4 火堆烹饪 + v3.5 营地（重生点 / 睡到清晨）
  const fire = window.survNearFire ? survNearFire(3.4) : null;
  if (fire && window.SURV) {
    if (window.survSetCamp) survSetCamp(fire);
    const n = SURV.inv.raw || 0, f = SURV.inv.fish || 0;
    if (n > 0 || f > 0) {
      SURV.inv.raw = 0; SURV.inv.fish = 0; SURV.inv.cooked += n; SURV.inv.fishCooked = (SURV.inv.fishCooked || 0) + f;
      const s = (n ? `${n} 块熟肉` : '') + (n && f ? ' + ' : '') + (f ? `${f} 条烤鱼` : '');
      HUD.toast(`🔥 烤好了 ${s}！（按 E 快速吃）· 营地重生点已记录`, '#ffd23f');
      if (window.sfxDing) sfxDing(760, 0.3);
      if (window.survGoal) survGoal('cook');
    } else if (G.timeOfDay === 2 || G.timeOfDay === 3) {
      if (window.applyTimeOfDay) applyTimeOfDay(0);
      SURV.stamina = 100; SURV.exhaust = false;
      SURV.hp = Math.min(SURV.maxHp, SURV.hp + 4);
      SURV.hunger = Math.min(100, SURV.hunger + 15);
      HUD.toast('🌅 在营火旁美美睡到清晨：体力回满、生命 +2 心、饱食 +15 · 营地点已记录', '#7dffb0');
      if (window.sfxDing) sfxDing(520, 0.5);
      HUD.onRideChanged();
      if (window.survGoal) survGoal('sleep');
    } else {
      HUD.toast('🔥 火堆就是你的营地（重生点已记录）· 打猎 / 钓鱼拿到生肉生鱼后来按 F 烤 · 黄昏或夜晚按 F 可以睡到清晨', '#9be6ff');
    }
    return;
  }
}

function detachWingsuit() {
  FW.wornWs = false; FW.state = 'air'; FW.airT = 0.27;
  const hsp = (FW.wSpd || 25) * Math.cos(FW.wPitch || 0);
  FW.vy = Math.min(FW.vy || 0, -2.5); FW.gSpd = hsp * 0.62;
  HUD.toast(FW.inv.pg ? '🪽 已卸掉翼装 · 自由落体！按 ⬆/空格 立即开滑翔伞' : '🪽 已卸掉翼装 · 自由落体！', '#ffd23f');
  if (window.sfxWhoosh) sfxWhoosh();
}
function enterWingsuit() {
  FW.state = 'ws'; FW.wSpd = clamp(Math.max(22, Math.hypot(FW.gSpd || 0, FW.vy || 0) + 14), 22, 36);
  FW.wPitch = -0.06; FW.wRoll = 0;
  HUD.toast('🪽 翼装滑翔！上推俯冲加速 / 下拉拉起（俯冲后拉能窜升）· F 立即卸掉翼装', '#9be6ff');
  if (window.sfxWhoosh) sfxWhoosh();
}
/* v3.7：跨生态时把当前载具挂到新地图的拾取物组里（继续可见可骑） */
function adoptFootItem(mt) {
  const it = mt && mt.item; if (!it) return;
  const nb = biomeOf(G.map);
  const grp = BIOME.objs[nb + '_items'];
  if (grp && it.mesh.parent !== grp) grp.add(it.mesh);
  let list = BIOME.items[nb];
  if (!list) { if (window.buildBiomeItems) list = buildBiomeItems(nb); else list = BIOME.items[nb] = []; }
  if (list && !list.includes(it)) list.push(it);
  it.x = P.x; it.z = P.z; it.y = terrainH(P.x, P.z);
  it.mesh.position.set(it.x, it.y + (mt.type === 'sled' ? 0.02 : 0), it.z);
  it.mesh.rotation.set(0, P.yaw, 0);
}
window.adoptFootItem = adoptFootItem;
/* v3.7：在草原 / 森林里刷一辆越野摩托并直接骑上（雪地摩托跨界过来时用） */
function spawnFootMotoMount(x, z, yaw, spd) {
  const b = biomeOf(G.map);
  let list = BIOME.items[b];
  if (!list) { if (window.buildBiomeItems) list = buildBiomeItems(b); else list = BIOME.items[b] = []; }
  const grp = BIOME.objs[b + '_items'];
  const def = ITEM_DEFS.moto;
  const y = terrainH(x, z);
  const mesh = pickupTemplate('moto').clone(true);
  mesh.position.set(x, y, z); mesh.rotation.set(0, yaw, 0);
  if (grp) grp.add(mesh);
  const it = { type: 'moto', ic: def.ic, name: def.name, kind: def.kind, ride: def.ride, bag: def.bag, x, y, z, yaw, mesh, taken: true };
  list.push(it);
  FW.mount = { type: 'moto', item: it, spd: spd || 0, air: false, vy: 0, visPitch: 0, visRoll: 0, wheels: null };
  FW.state = 'mount'; FW.tree = null; FW.airT = 0; FW.vy = 0; FW.gSpd = 0; P.grounded = true;
  P.y = y; P.vx = Math.sin(yaw) * (spd || 0); P.vz = Math.cos(yaw) * (spd || 0); P.speed = spd || 0;
  if (window.HUD) HUD.toast(`🏍 冲进${biomeDisplayName(b)}！直接换越野摩托继续飙（极速 250 km/h）`, '#ffd23f');
  return it;
}
window.spawnFootMotoMount = spawnFootMotoMount;
function deployFootPg() {
  FW.state = 'pg'; FW.pgSpeed = clamp(Math.max(10.5, (FW.gSpd || 0) * 0.6 + 8), 10.5, 17); FW.pgRoll = 0; FW.pgPitch = 0; FW.vy = 0; P.grounded = false;
  HUD.toast('🪂 滑翔伞展开！上推俯冲 / 下拉拉伞 · F 收伞 → 自由落体俯冲 → 空中 ⬆/空格 再开伞', '#9be6ff');
  if (window.sfxWhoosh) sfxWhoosh();
}
function enterSwim(splash) {
  const b = biomeOf(G.map), wd = waterDef(b); if (!wd) { FW.state = 'ground'; return; }
  if (FW.mount) footDismount(false);
  FW.state = 'swim'; FW.tree = null; FW.vy = 0; FW.airT = 0; FW.swimSpd = 0; FW.diveT = 0; P.grounded = false;
  P.y = clamp(P.y, wd.wy - 1.35, wd.wy - 0.42);
  if (splash !== false) {
    HUD.toast('💦 入水！直接切换游泳模式', '#8fe6ff');
    if (window.sfxThump) sfxThump(0.45);
    if (window.W && W.spray && W.spray.count) {
      for (let i = 0; i < 16; i++) {
        const k = (W.spray.head + i) % W.spray.count;
        const a = Math.random() * TAU, sp = 1.5 + Math.random() * 3.5;
        W.spray.pos[k * 3] = P.x; W.spray.pos[k * 3 + 1] = wd.wy + 0.2; W.spray.pos[k * 3 + 2] = P.z;
        W.spray.vel[k * 3] = Math.cos(a) * sp; W.spray.vel[k * 3 + 1] = 2.5 + Math.random() * 3.5; W.spray.vel[k * 3 + 2] = Math.sin(a) * sp;
        W.spray.life[k] = 0.5 + Math.random() * 0.4;
      }
      W.spray.head = (W.spray.head + 16) % W.spray.count; W.spray._dirty = true;
    }
  }
}
function footCrash() {
  if (window.sfxThump) sfxThump(1);
  FW.state = 'ground'; FW.vy = 0; FW.tree = null; FW.mount = null; FW.wornWs = FW.inv.ws && FW.wornWs;
  P.x = FW.lastSafe.x; P.z = FW.lastSafe.z; P.y = terrainH(P.x, P.z); FW.gSpd = 0; FW.swimSpd = 0; P.grounded = true;
  CAM.lookYaw = 0; CAM.lookPitch = 0;
  if (window.survDamage && window.SURV && SURV.on) survDamage(6, '💥 摔得不轻！-3 ❤ · 回到上一个安全点');
  else HUD.toast('💥 摔得不轻！回到上一个安全点', '#ff8f6b');
}
function startClimb(t) {
  FW.state = 'climb'; FW.tree = t; FW.airT = 0; FW.vy = 0; FW.gSpd = 0; P.grounded = false; FW.climbT = 0;
  const dx = P.x - t.x, dz = P.z - t.z, d = Math.hypot(dx, dz) || 1;
  P.x = t.x + dx / d * (t.r + 0.44); P.z = t.z + dz / d * (t.r + 0.44);
  P.y = Math.max(P.y, terrainH(P.x, P.z) + 0.3);
  HUD.toast('🧗 开始爬树 · 上推往上 / 下拉往下 · ⬆ 跃离树干 · 爬到顶可跃出', '#c8f59b');
}
function footDismount(keepToast) {
  const mt = FW.mount; if (!mt) return;
  const gy = terrainH(P.x, P.z);
  mt.item.mesh.position.set(P.x, gy + (mt.type === 'sled' ? 0.02 : 0), P.z);
  mt.item.mesh.rotation.set(0, P.yaw, 0);
  FW.mount = null; FW.gSpd = 0; FW.vy = 0;
  // v3.8.1：玩家主动按 F 下车且车还在半空 → 直接跳车（不瞬移回地面，保持高度自由落体）；
  //          自动下车（入水 / 跨图 / 坠毁，keepToast === false）保持原来的落地处理
  const spd = Math.abs(mt.spd || 0);
  if (keepToast !== false && (mt.air || P.y - gy > 1.8) && mt.type !== 'glider') {
    FW.state = 'air'; FW.airT = 0.05; P.grounded = false; FW.gSpd = Math.min(spd * 0.55, 34);
    P.vx = Math.sin(P.yaw) * FW.gSpd; P.vz = Math.cos(P.yaw) * FW.gSpd;
  } else {
    FW.state = 'ground'; P.grounded = true; P.y = gy;
  }
  if (keepToast !== false) HUD.toast(`⤵ 已下车：${mt.item.name} 留在原地（载具不能带走）`, '#ffd23f');
}

/* ---------------- 刀剑劈砍 ---------------- */
function footAttack() {
  if (FW.swingCd > 0) return;
  if (FW.state !== 'ground' && FW.state !== 'air') return;
  // v3.5 鱼竿：挥砍键 = 抛竿 / 收竿
  if (FW.weapon === 'rod' && window.SURV) {
    if (!SURV.hasRod) { HUD.toast('🎣 还没有鱼竿：背包「合成」里用 2 木棍 + 2 纤维 做一根', '#ffd23f'); FW.swingCd = 0.5; return; }
    if (window.fishAction) fishAction();
    FW.swingCd = 0.3;
    return;
  }
  // v3.4 弓箭：装备木弓时，挥砍键 = 举弓瞄准 / 再按射箭
  if (FW.weapon === 'bow' && window.SURV) {
    if (!SURV.hasBow) { HUD.toast('🏹 还没有弓：背包「合成」里用 3 木棍 + 2 纤维 做一把', '#ffd23f'); FW.swingCd = 0.6; return; }
    if (!FW.aim) {
      FW.aim = true; FW.swingCd = 0.26; FW.swing = 0;
      HUD.toast(`🏹 举弓瞄准（箭 ${SURV.inv.arrows} 支）· 拖动右侧屏幕 / 鼠标调准星 · 再按一次射箭`, '#9be6ff');
      if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
      return;
    }
    if (SURV.inv.arrows <= 0) {
      HUD.toast('🏹 没箭了！背包合成：1 木棍 + 1 纤维 → 4 支箭', '#ff8a5c');
      FW.aim = false; FW.swingCd = 0.3;
      if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
      return;
    }
    SURV.inv.arrows--; FW.swingCd = 0.55; FW.swing = 0.18;
    bowFire();
    if (SURV.inv.arrows <= 0) { FW.aim = false; HUD.toast('🏹 最后一支箭射出去了！', '#9be6ff'); }
    if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
    return;
  }
  FW.swingCd = 0.42; FW.swing = 0.30; FW.swingDir = -FW.swingDir;
  if (window.sfxWhoosh) sfxWhoosh();
  if (window.survSwingGather) survSwingGather();   // v3.4 挥砍顺手割草：纤维 / 浆果
  const b = biomeOf(G.map); const T = BIOME.trees[b]; if (!T) return;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  for (const t of T.list) {
    if (!t.alive) continue;
    const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz) || 0.001;
    if (d > t.r + 2.6) continue;
    if (P.y > t.y + t.top + 1.5) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (dot < 0.35) continue;
    footTreeHit(t, b, FW.weapon === 'sword' ? 2 : 1);
    break;
  }
  // v3.3 狩猎：前方近身有猎物则砍中（与砍树互不干扰）
  if (window.huntAttack) huntAttack();
}
function footTreeHit(t, b, dmg) {
  t.hp -= dmg; t.shake = 0.3;
  // 木屑
  if (window.W && W.spray && W.spray.count) {
    for (let i = 0; i < 12; i++) {
      const k = (W.spray.head + i) % W.spray.count;
      const a = Math.random() * TAU, sp = 1.5 + Math.random() * 4.0;
      const ang = Math.atan2(P.x - t.x, P.z - t.z);
      W.spray.pos[k * 3] = t.x + Math.sin(ang) * t.r; W.spray.pos[k * 3 + 1] = P.y + 1.1 + Math.random() * 0.5; W.spray.pos[k * 3 + 2] = t.z + Math.cos(ang) * t.r;
      W.spray.vel[k * 3] = Math.sin(ang) * sp * 0.8 + (Math.random() - 0.5) * 3; W.spray.vel[k * 3 + 1] = 1.6 + Math.random() * 3.4; W.spray.vel[k * 3 + 2] = Math.cos(ang) * sp * 0.8 + (Math.random() - 0.5) * 3;
      W.spray.life[k] = 0.6 + Math.random() * 0.45;
    }
    W.spray.head = (W.spray.head + 12) % W.spray.count; W.spray._dirty = true;
  }
  if (window.sfxThump) sfxThump(0.35);
  const dropMsg = window.survOnTreeHit ? survOnTreeHit(t, dmg) : '';
  if (t.hp <= 0) {
    t.alive = false;
    hideBigTreeInstance(b, t);
    spawnFallingTree(b, t, Math.atan2(t.x - P.x, t.z - P.z));
    G.score = (G.score || 0) + 120;
    HUD.toast(`🪓 大树砍倒了！+120 分（已砍 ${FTREES.down = (FTREES.down || 0) + 1} 棵）${dropMsg}`, '#ffd23f');
    if (window.sfxDing) sfxDing(660, 0.35);
  } else {
    HUD.toast(`🪓 砍中大树！还差 ${t.hp} 刀${dropMsg}`, '#ffd23f');
  }
}

/* ---------------- 背包面板 ---------------- */
function refreshBag() {
  const rowsEl = document.getElementById('bagRows'); if (!rowsEl) return;
  rowsEl.innerHTML = '';
  const mkRow = (ic, name, desc, btns) => {
    const row = document.createElement('div'); row.className = 'bagRow';
    const info = document.createElement('div'); info.className = 'bagInfo';
    info.innerHTML = `<b>${ic} ${name}</b><small>${desc}</small>`;
    const acts = document.createElement('div'); acts.className = 'bagActs';
    (btns || []).forEach(([label, fn, on]) => {
      const b = document.createElement('button'); b.className = 'bagBtn' + (on ? ' on' : ''); b.textContent = label;
      b.addEventListener('click', e => { e.preventDefault(); fn(); refreshBag(); });
      acts.appendChild(b);
    });
    row.appendChild(info); row.appendChild(acts); rowsEl.appendChild(row);
  };
  // 翼装
  if (FW.inv.ws) mkRow('🪽', '翼装', FW.wornWs ? '已穿在身上 · 从高处跳下自动展开滑翔（飞行中 F 可立即卸掉）' : '已收好 · 穿上后从高处跳下即可滑翔', FW.wornWs ? [['收好', () => { if (FW.state === 'ws') detachWingsuit(); FW.wornWs = false; }, true]] : [['穿上', () => { FW.wornWs = true; HUD.toast('🪽 已穿上翼装', '#9be6ff'); }]]);
  else mkRow('🪽', '翼装', '未获得 · 雪岭原野跳水崖 / 雪境松林瞭望山 / 雪山之巅附近可拾取', []);
  // 滑翔伞
  if (FW.inv.pg) mkRow('🪂', '滑翔伞', FW.state === 'pg' ? '飞行中 · A/D 转向 · 上推加速 / 下拉减速 · F 收伞' : '空中自由落体时按 ⬆/空格 开伞；地面可点右侧直接起飞', FW.state === 'ground' ? [['🪂 起飞', () => { closeBag(); deployFootPg(); P.y += 3.4; FW.pgSpeed = 10.5; }]] : []);
  else mkRow('🪂', '滑翔伞', '未获得 · 雪岭原野牧场 / 雪境松林营地 / 雪山小镇附近可拾取', []);
  // 滑雪板
  mkRow('🏂', '滑雪板', '随时可用 · 点击立即前往雪山滑雪场（单板）', [['去滑雪', () => { closeBag(); if (window.setRide) setRide('board'); if (window.chooseMap) chooseMap('snow'); }]]);
  // 武器
  mkRow('🗡', '短刀', FW.weapon === 'knife' ? '装备中 · 按 C/✊ 挥砍 · 砍树需 3 刀' : '已收好 · 砍树需 3 刀', FW.weapon === 'knife' ? [] : [['装备', () => { FW.weapon = 'knife'; footRefreshWeaponScale(); }]]);
  if (FW.inv.sword) mkRow('⚔', '长剑', FW.weapon === 'sword' ? '装备中 · 砍树 2 刀就倒' : '已收好 · 砍树 2 刀就倒', FW.weapon === 'sword' ? [] : [['装备', () => { FW.weapon = 'sword'; footRefreshWeaponScale(); }]]);
  else mkRow('⚔', '长剑', '未获得 · 雪岭原野巨石阵 / 雪境松林古树王 / 雪山小镇附近可拾取', []);
  // v3.3 狩猎
  if (window.HUNT) {
    const K = HUNT.kills;
    mkRow('🏹', '狩猎', `雪岭原野 / 雪境松林有 🦌梅花鹿 · 🐗野猪 · 🐇野兔：靠近会跑，追到它跑累喘气再 ✊ 挥砍（站着不动它们会放松警惕、鹿会自己走近；野猪会冲撞顶人，开车也能撞）· 本局已猎 ${HUNT.hunted} 只（鹿 ${K.deer || 0} · 猪 ${K.boar || 0} · 兔 ${K.rabbit || 0}）`, []);
  }
  // v3.4 木弓 + 生存 / 合成 / 吃
  if (window.SURV) {
    if (SURV.hasBow) mkRow('🎯', '木弓', FW.weapon === 'bow' ? `装备中 · 按 C/⚔ 举弓瞄准，再按射箭 · 箭 ${SURV.inv.arrows} 支` : `已收好 · 箭 ${SURV.inv.arrows} 支 · 装备后 C/⚔ 举弓瞄准`, FW.weapon === 'bow' ? [] : [['装备', () => survEquipWeapon('bow')]]);
    else mkRow('🎯', '木弓', '未合成 · 下方「合成」里用 3 木棍 + 2 纤维 做一把（砍树→木材→木棍，挥砍割草→纤维）', []);
    if (SURV.hasRod) mkRow('🎣', '鱼竿', FW.weapon === 'rod' ? `装备中 · 站湖边按 C/⚔ 抛竿，咬钩时再按一次收竿 · 已钓 ${SURV.stats.fish || 0} 条` : `已收好 · 已钓 ${SURV.stats.fish || 0} 条 · 装备后去湖边钓鱼`, FW.weapon === 'rod' ? [] : [['装备', () => survEquipWeapon('rod')]]);
    else mkRow('🎣', '鱼竿', '未合成 · 下方「合成」里用 2 木棍 + 2 纤维 做一根（去雪岭原野 / 雪境松林的冰湖边抛竿钓鱼）', []);
    if (window.renderSurvBag) renderSurvBag(mkRow);
  }
}
function openBag() {
  if (G.sport !== 'foot') return;
  BAG.open = true; const el = document.getElementById('bagPanel'); if (el) el.classList.remove('hidden');
  refreshBag();
}
function closeBag() {
  BAG.open = false; const el = document.getElementById('bagPanel'); if (el) el.classList.add('hidden');
}
function toggleBag() { if (G.sport !== 'foot') return; if (BAG.open) closeBag(); else openBag(); }

/* ---------------- 更新 ---------------- */
function updateFoot(dt) {
  if (typeof updateFallingTrees === 'function') updateFallingTrees(dt);
  if (window.updateBiomeThermals) updateBiomeThermals(dt);
  if (window.updateHunt) updateHunt(dt);
  if (window.updateSurvival) updateSurvival(dt);
  if (window.updateArrows) updateArrows(dt);
  if (window.updateFishing) updateFishing(dt);
  let b = biomeOf(G.map), wd = waterDef(b);   // v3.7：跨生态后要刷新
  const steer = clamp((KEYS.left || TOUCH.left ? 1 : 0) - (KEYS.right || TOUCH.right ? 1 : 0) - (TOUCH.steerAnalog || 0), -1, 1);
  const fwdIn = !!(KEYS.tuck || TOUCH.tuck), backIn = !!(KEYS.brake || TOUCH.brake);
  const sprint = !!(KEYS.boost || TOUCH.boost) && (!window.survCanSprint || survCanSprint());
  P.jumpBufT = Math.max(0, (P.jumpBufT || 0) - dt);
  const jumpIn = !!(KEYS.jump || TOUCH.jump);
  const atkIn = !!(KEYS.grab || TOUCH.grab);
  const atkEdge = atkIn && !FW._atkPrev; FW._atkPrev = atkIn;
  FW.swingCd = Math.max(0, FW.swingCd - dt);
  FW.swing = Math.max(0, FW.swing - dt);
  if (atkIn && (FW.state === 'ground' || FW.state === 'air')) {
    if (FW.weapon === 'bow' || FW.weapon === 'rod') { if (atkEdge) footAttack(); }   // 弓 / 鱼竿：点按
    else footAttack();                                                              // 近战：按住连砍
  }

  switch (FW.state) {
    case 'ground': {
      const tgt = fwdIn ? (sprint ? 10.2 : 6.2) : (backIn ? -2.8 : 0);
      FW.gSpd = damp(FW.gSpd || 0, tgt, 7, dt);
      if (Math.abs(FW.gSpd) > 0.05) P.yaw = wrapA(P.yaw + steer * (1.9 + (Math.abs(FW.gSpd) > 7.5 ? 0.5 : 0)) * dt * (FW.gSpd >= 0 ? 1 : -1));
      let nx = P.x + Math.sin(P.yaw) * FW.gSpd * dt, nz = P.z + Math.cos(P.yaw) * FW.gSpd * dt;
      // v3.7：走到地图边沿 → 直接走进相邻生态（雪原↔草原↔森林，地形在边界等高衔接）
      if (Math.abs(nx) >= CROSS_LIM || Math.abs(nz) >= CROSS_LIM) {
        P.x = nx; P.z = nz;
        if (window.crossBiomeByEdge) { const to = crossBiomeByEdge(); if (to) { P.grounded = true; break; } }
      }
      [nx, nz] = clampWorld(nx, nz);
      // 大树：挡住去路；顶着树往前走 = 上树
      const T = BIOME.trees[b]; let hitTree = null;
      if (T) for (const t of T.list) {
        if (!t.alive) continue;
        const dx = nx - t.x, dz = nz - t.z, d = Math.hypot(dx, dz), rr = t.r + 0.42;
        if (d < rr) { nx = t.x + dx / (d || 1) * rr; nz = t.z + dz / (d || 1) * rr; hitTree = t; }
      }
      // 入水 → 直接游泳
      if (wd && Math.hypot(nx - wd.x, nz - wd.z) < wd.r * 1.32 && terrainH(nx, nz) < wd.wy - 0.9) {
        P.x = nx; P.z = nz; P.y = wd.wy - 0.42; enterSwim(); break;
      }
      if (hitTree && fwdIn) { P.x = nx; P.z = nz; startClimb(hitTree); break; }
      // 走出悬崖 / 陡坎：地形在一步之内掉得太狠 → 立即转入自由下落（而不是贴着陡坡滑下去）
      const ds = Math.abs(FW.gSpd) * dt;
      const gyN = terrainH(nx, nz);
      const drop = P.y - gyN;
      if (drop > 0.18 && drop > ds * 1.45) {
        P.x = nx; P.z = nz; FW.state = 'air'; FW.airT = 0; FW.vy = 0; P.grounded = false;
        P.speed = Math.abs(FW.gSpd); P.vx = Math.sin(P.yaw) * FW.gSpd; P.vz = Math.cos(P.yaw) * FW.gSpd;
        if (window.sfxWhoosh) sfxWhoosh();
        break;
      }
      P.x = nx; P.z = nz; P.y = gyN;
      P.grounded = true; P.speed = Math.abs(FW.gSpd);
      P.vx = Math.sin(P.yaw) * FW.gSpd; P.vz = Math.cos(P.yaw) * FW.gSpd;
      if (jumpIn || P.jumpBufT > 0) {
        P.jumpBufT = 0; FW.state = 'air'; FW.airT = 0; FW.vy = 7.6; P.grounded = false; FW.gSpd = FW.gSpd * 0.9 + (fwdIn ? 1.2 : 0);
        if (window.sfxWhoosh) sfxWhoosh();
        break;
      }
      FW._safeT += dt;
      if (FW._safeT > 0.5) { FW._safeT = 0; FW.lastSafe.x = P.x; FW.lastSafe.z = P.z; }
      break;
    }

    case 'air': {
      FW.vy -= 18.5 * dt; FW.airT += dt;
      P.yaw = wrapA(P.yaw + steer * 1.25 * dt);
      const hs = FW.gSpd || 0;
      let nx = P.x + Math.sin(P.yaw) * hs * dt, nz = P.z + Math.cos(P.yaw) * hs * dt;
      [nx, nz] = clampWorld(nx, nz);
      const T = BIOME.trees[b];
      if (T) for (const t of T.list) {
        if (!t.alive || P.y > t.y + t.top) continue;
        const dx = nx - t.x, dz = nz - t.z, d = Math.hypot(dx, dz), rr = t.r + 0.45;
        if (d < rr) { nx = t.x + dx / (d || 1) * rr; nz = t.z + dz / (d || 1) * rr; }
      }
      P.x = nx; P.z = nz; P.y += FW.vy * dt;
      P.speed = Math.hypot(hs, FW.vy); P.vx = Math.sin(P.yaw) * hs; P.vz = Math.cos(P.yaw) * hs;
      const gy = terrainH(P.x, P.z);
      // 落水 → 直接游泳（不看高度）
      if (wd && Math.hypot(P.x - wd.x, P.z - wd.z) < wd.r * 1.32 && terrainH(P.x, P.z) < wd.wy - 0.55 && P.y <= wd.wy + 0.35) { P.y = wd.wy - 0.42; enterSwim(); break; }
      // 翼装：穿着翼装 + 下落中 + 离地够高 → 自动展开
      if (FW.wornWs && FW.vy < 0.5 && FW.airT > 0.26 && (P.y - gy) > 4.2) { enterWingsuit(); break; }
      // 空中开滑翔伞
      if (jumpIn && FW.inv.pg && FW.vy < -1 && (P.y - gy) > 5) { deployFootPg(); break; }
      // 落地
      if (P.y <= gy) {
        P.y = gy;
        if (FW.vy < -15.5) { footCrash(); break; }
        if (FW.vy < -11 && window.survDamage && window.SURV && SURV.on) survDamage(Math.min(8, Math.floor((-FW.vy - 9) * 0.6)), '💥 落地摔伤！');
        FW.state = 'ground'; FW.vy = 0; P.grounded = true;
        if (FW.gSpd > 7) FW.gSpd *= 0.55;
        if (window.sfxThump && FW.airT > 0.3) sfxThump(0.25);
      }
      break;
    }

    case 'climb': {
      const t = FW.tree;
      if (!t || !t.alive) { FW.state = 'air'; FW.vy = 0; FW.airT = 0; break; }
      const dx = P.x - t.x, dz = P.z - t.z, ang = Math.atan2(dx, dz);
      P.x = t.x + Math.sin(ang) * (t.r + 0.44); P.z = t.z + Math.cos(ang) * (t.r + 0.44);
      P.yaw = wrapA(Math.atan2(t.x - P.x, t.z - P.z));
      let dy = 0; if (fwdIn) dy = 2.7; else if (backIn) dy = -2.5;
      const gy = terrainH(P.x, P.z);
      P.y = clamp(P.y + dy * dt, gy, t.y + t.top - 0.35);
      FW.climbT += Math.abs(dy) * dt;
      P.speed = Math.abs(dy) * 0.45;
      if (jumpIn || P.jumpBufT > 0) { P.jumpBufT = 0; FW.state = 'air'; FW.airT = 0.1; FW.vy = 4.8; FW.gSpd = -4.0; FW.tree = null; if (window.sfxWhoosh) sfxWhoosh(); break; }
      if (P.y >= t.y + t.top - 0.45 && fwdIn) { FW.state = 'air'; FW.airT = 0; FW.vy = 4.2; FW.gSpd = 4.6; FW.tree = null; HUD.toast('🌳 爬到树顶！跃出！', '#c8f59b'); break; }
      if (backIn && P.y <= gy + 0.06) { FW.state = 'ground'; FW.tree = null; P.grounded = true; FW.gSpd = 0; }
      break;
    }

    case 'swim': {
      if (!wd) { FW.state = 'ground'; break; }
      const wy = wd.wy;
      const deep = (x, z) => Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.34 && terrainH(x, z) < wy - 0.85;
      FW.swimSpd = damp(FW.swimSpd || 0, fwdIn ? 3.4 : (backIn ? -1.7 : 0), 4, dt);
      P.yaw = wrapA(P.yaw + steer * 1.6 * dt);
      if (jumpIn) FW.diveT = Math.min(1, FW.diveT + dt * 2.4); else FW.diveT = Math.max(0, FW.diveT - dt * 1.5);
      let nx = P.x + Math.sin(P.yaw) * FW.swimSpd * dt, nz = P.z + Math.cos(P.yaw) * FW.swimSpd * dt;
      [nx, nz] = clampWorld(nx, nz);
      if (!deep(nx, nz)) {
        P.x = nx; P.z = nz; P.y = terrainH(nx, nz);
        FW.state = 'ground'; FW.swimSpd = 0; FW.diveT = 0; P.grounded = true;
        HUD.toast('🏖 上岸了', '#c8f59b');
        break;
      }
      P.x = nx; P.z = nz;
      const tgtY = wy - 0.42 - FW.diveT * 1.25 + Math.sin(G.time * 2.1) * 0.045;
      P.y = damp(P.y, tgtY, 5, dt);
      P.speed = Math.abs(FW.swimSpd);
      break;
    }

    case 'ws': {
      // v3.2 气动：上推俯冲（掉高换速度），下拉拉起（速度换高度；俯冲攒速后拉能窜升）
      const pt = -0.06 - (fwdIn ? 0.52 : 0) + (backIn ? 0.36 : 0) + steer * 0.10;
      FW.wPitch = damp(FW.wPitch, clamp(pt, -0.64, 0.32), 4.6, dt);
      const tgt = clamp(26 - 64 * Math.sin(FW.wPitch) + (sprint ? 20 : 0), 15, 74);
      FW.wSpd = clamp(FW.wSpd + (tgt - FW.wSpd) * (tgt > FW.wSpd ? 1.9 : 1.25) * dt, 13, 78);
      P.yaw = wrapA(P.yaw + steer * (1.12 + FW.wSpd * 0.0045) * dt);
      const sink = 1.45 * Math.pow(26 / FW.wSpd, 0.5);
      const kL = clamp(FW.wSpd / 26, 0.35, 1.05);
      FW.vy = clamp(FW.wSpd * Math.sin(FW.wPitch) * 0.82 * (FW.wPitch > 0 ? kL : 1) - sink, -34, 14);
      const hsp = FW.wSpd * Math.cos(FW.wPitch);
      P.x += Math.sin(P.yaw) * hsp * dt; P.z += Math.cos(P.yaw) * hsp * dt;
      if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge && crossBiomeByEdge()) { b = biomeOf(G.map); wd = waterDef(b); } }
      P.y += FW.vy * dt;
      FW.wRoll = damp(FW.wRoll, steer * 0.92, 5, dt);
      P.speed = FW.wSpd; P.vx = Math.sin(P.yaw) * hsp; P.vz = Math.cos(P.yaw) * hsp;
      if (wd && Math.hypot(P.x - wd.x, P.z - wd.z) < wd.r * 1.32 && terrainH(P.x, P.z) < wd.wy - 0.55 && P.y <= wd.wy + 0.35) { P.y = wd.wy - 0.42; enterSwim(); break; }
      const gy = terrainH(P.x, P.z);
      if (P.y <= gy + 1.1) {
        if (FW.wSpd < 34 && FW.wPitch > -0.36) { P.y = gy; FW.state = 'ground'; FW.gSpd = 0; FW.vy = 0; P.grounded = true; HUD.toast('🪽 翼装安全着陆！', '#9be6ff'); if (window.sfxThump) sfxThump(0.4); }
        else footCrash();
      }
      break;
    }

    case 'pg': {
      // v3.2：上推俯冲加速（掉高快） / 下拉拉伞（速度换升力，俯冲后拉能荡起来）
      const tgt = (fwdIn && !backIn) ? 21.5 : (backIn && !fwdIn ? 8.2 : 14.2);   // v3.7 滑翔伞提速
      FW.pgSpeed = damp(FW.pgSpeed, tgt, fwdIn ? 1.55 : 1.25, dt);
      const sp = FW.pgSpeed;
      const spiral = backIn && Math.abs(steer) > 0.62;
      P.yaw = wrapA(P.yaw + steer * (spiral ? 1.75 : 0.46) * dt);
      let sink = 0.42 + sp * sp * 0.0060 + Math.abs(steer) * 0.30 + (fwdIn && !backIn ? 1.1 : 0) + (spiral ? 11.0 : 0);
      const flare = (backIn && !spiral) ? clamp(0.30 * (sp - 8.6), 0, 4.6) : 0;
      // 上升力量：雪地热气流 + 草原/森林本地图热气流柱 + 坡面升力（朝上坡飞）
      let lift = (b === 'snow' && typeof pgLiftAt === 'function') ? pgLiftAt(P.x, P.z, P.y) : 0;
      if (typeof biomeLiftAt === 'function') lift = Math.max(lift, biomeLiftAt(b, P.x, P.z, P.y));
      const ridge = (typeof pgRidgeLift === 'function') ? pgRidgeLift(P.x, P.z, P.yaw, sp) : 0;
      FW.lift = lift + ridge;
      FW.vy = lift + ridge + flare - sink;
      P.x += Math.sin(P.yaw) * sp * dt; P.z += Math.cos(P.yaw) * sp * dt;
      if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge && crossBiomeByEdge()) { b = biomeOf(G.map); wd = waterDef(b); } }
      P.y += FW.vy * dt;
      P.speed = sp; P.vx = Math.sin(P.yaw) * sp; P.vz = Math.cos(P.yaw) * sp;
      FW.pgRoll = damp(FW.pgRoll, steer * 0.46, 4.5, dt);
      FW.pgPitch = damp(FW.pgPitch, clamp(Math.atan2(-FW.vy, Math.max(2.5, sp)), -0.42, 0.62), 4.5, dt);
      if (wd && Math.hypot(P.x - wd.x, P.z - wd.z) < wd.r * 1.32 && terrainH(P.x, P.z) < wd.wy - 0.55 && P.y <= wd.wy + 0.35) { P.y = wd.wy - 0.42; enterSwim(); break; }
      const gy = terrainH(P.x, P.z);
      if (P.y <= gy + 1.05) {
        if (-FW.vy < 4.6 && sp < 19.5) { P.y = gy; FW.state = 'ground'; FW.gSpd = 0; FW.vy = 0; P.grounded = true; HUD.toast('🪂 平稳着陆！', '#9be6ff'); if (window.sfxThump) sfxThump(0.35); }
        else footCrash();
      }
      break;
    }

    case 'mount': {
      const mt = FW.mount; if (!mt) { FW.state = 'ground'; break; }
      if (mt.type === 'glider') { updateFootGlider(dt, b, steer, fwdIn, backIn, sprint); break; }
      if (mt.type === 'jeep' || mt.type === 'atv') { updateFootCar(dt, b, mt, steer, fwdIn, backIn, sprint); break; }
      const cfg = mt.type === 'moto' ? { vmax: 69.5, acc: 16, turn: 1.35, rev: -3.2, coast: 0.35 }   // v3.7：越野摩托极速 250 km/h
        : mt.type === 'sled' ? { vmax: 26, acc: 5.5, turn: 1.25, rev: -2.0, coast: 0.22 }
          : { vmax: 14.5, acc: 8, turn: 1.75, rev: -2.6, coast: 0.9 };
      let spd = mt.spd || 0;
      const e = 1.0;
      const gx = (terrainH(P.x + e, P.z) - terrainH(P.x - e, P.z)) / (2 * e), gz = (terrainH(P.x, P.z + e) - terrainH(P.x, P.z - e)) / (2 * e);
      const slope = -(gx * Math.sin(P.yaw) + gz * Math.cos(P.yaw));   // >0 下坡
      if (fwdIn) spd += cfg.acc * dt;
      else if (backIn) { spd -= (spd > 0.6 ? cfg.acc * 1.6 : cfg.acc * 0.7) * dt; if (spd < cfg.rev) spd = cfg.rev; }
      else spd *= Math.exp(-cfg.coast * dt);
      spd += slope * 7.5 * dt * (mt.type === 'sled' ? 1.25 : 0.9);
      spd = clamp(spd, cfg.rev, mt.type === 'moto' ? cfg.vmax : cfg.vmax * 1.3);   // v3.7：摩托硬顶 250 km/h
      P.yaw = wrapA(P.yaw + steer * cfg.turn * dt * clamp(Math.abs(spd) / 4 + 0.25, 0, 1) * (spd >= 0 ? 1 : -1));
      let nx = P.x + Math.sin(P.yaw) * spd * dt, nz = P.z + Math.cos(P.yaw) * spd * dt;
      // v3.7：骑着摩托 / 雪橇 / 自行车冲出地图边界 → 直接进入相邻生态（载具跟着一起过去，继续骑）
      if (Math.abs(nx) >= CROSS_LIM || Math.abs(nz) >= CROSS_LIM) {
        P.x = nx; P.z = nz; P.y = terrainH(P.x, P.z);
        if (window.crossBiomeByEdge) {
          const to = crossBiomeByEdge();
          if (to) {
            b = biomeOf(G.map); wd = waterDef(b);
            adoptFootItem(mt);
            mt.spd = spd; P.y = terrainH(P.x, P.z); P.grounded = true;
            P.speed = Math.abs(spd); P.vx = Math.sin(P.yaw) * spd; P.vz = Math.cos(P.yaw) * spd;
            break;
          }
        }
      }
      [nx, nz] = clampWorld(nx, nz);
      const T = BIOME.trees[b];
      if (T) for (const t of T.list) {
        if (!t.alive) continue;
        const dx = nx - t.x, dz = nz - t.z, d = Math.hypot(dx, dz), rr = t.r + 0.6;
        if (d < rr) { nx = t.x + dx / (d || 1) * rr; nz = t.z + dz / (d || 1) * rr; spd *= 0.35; }
      }
      if (wd && mt.type !== 'sled' && Math.hypot(nx - wd.x, nz - wd.z) < wd.r * 1.32 && terrainH(nx, nz) < wd.wy - 0.95) {
        P.x = nx; P.z = nz; const it = mt.item; footDismount(false);
        it.mesh.position.set(P.x, wd.wy - 0.35, P.z);   // 车掉水里，留在岸边
        P.y = wd.wy - 0.42; enterSwim(); break;
      }
      P.x = nx; P.z = nz; P.y = terrainH(P.x, P.z);
      mt.spd = spd; P.speed = Math.abs(spd); P.vx = Math.sin(P.yaw) * spd; P.vz = Math.cos(P.yaw) * spd; P.grounded = true;
      mt.item.mesh.position.set(P.x, P.y, P.z); mt.item.mesh.rotation.set(0, P.yaw, 0);
      // 骑乘颠簸感
      if (CAM.shake < 0.05 && Math.abs(spd) > 8 && mt.type === 'moto' && Math.random() < 0.2) CAM.shake = 0.08;
      break;
    }
  }
  syncFootModel(dt, steer);
}

/* ---------------- 越野吉普 / 全地形车（v3.2）：油门 · 刹车 · 氮气 · 贴合坡面 · 飞坡腾空 · 可转车轮 ---------------- */
function updateFootCar(dt, b, mt, steer, fwdIn, backIn, sprint) {
  const item = mt.item, wd = waterDef(b);
  const isJeep = mt.type === 'jeep';
  const cfg = isJeep
    ? { vmax: 33, acc: 8.8, turn: 0.92, rev: -6.5, coast: 0.42, slopeK: 6.2, nitro: 1.30, r: 1.35 }
    : { vmax: 25, acc: 11.5, turn: 1.55, rev: -5.5, coast: 0.60, slopeK: 5.6, nitro: 1.25, r: 0.78 };
  let spd = mt.spd || 0;
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const e = 1.5;
  const gx = (terrainH(P.x + e, P.z) - terrainH(P.x - e, P.z)) / (2 * e);
  const gz = (terrainH(P.x, P.z + e) - terrainH(P.x, P.z - e)) / (2 * e);
  const slopeF = gx * sy + gz * cy;          // >0 = 车头朝上坡
  const slopeR = gx * cy - gz * sy;          // >0 = 右侧地面更高
  const nitro = !!(sprint && fwdIn && spd > -0.5);
  if (fwdIn) spd += cfg.acc * (nitro ? 1.55 : 1) * dt;
  else if (backIn) { spd -= (spd > 0.6 ? cfg.acc * 1.7 : cfg.acc * 0.75) * dt; if (spd < cfg.rev) spd = cfg.rev; }
  else spd *= Math.exp(-cfg.coast * dt);
  spd += -slopeF * cfg.slopeK * dt;          // 上坡减速、下坡加速
  spd = clamp(spd, cfg.rev, cfg.vmax * (nitro ? cfg.nitro : 1) + 3);
  const spdAbs = Math.abs(spd);
  // 转向：低速灵活、高速稳；腾空时不能转
  if (!mt.air) {
    const tr = cfg.turn * clamp(spdAbs / 5 + 0.18, 0, 1) * (1 - 0.42 * clamp(spdAbs / cfg.vmax, 0, 1));
    P.yaw = wrapA(P.yaw + steer * tr * dt * (spd >= 0 ? 1 : -1));
  }
  let nx = P.x + Math.sin(P.yaw) * spd * dt, nz = P.z + Math.cos(P.yaw) * spd * dt;
  [nx, nz] = clampWorld(nx, nz);
  // 撞树：车头半径比人宽
  const T = BIOME.trees[b];
  if (T) for (const t of T.list) {
    if (!t.alive) continue;
    const dx = nx - t.x, dz = nz - t.z, d = Math.hypot(dx, dz), rr = t.r + cfg.r;
    if (d < rr) {
      nx = t.x + dx / (d || 1) * rr; nz = t.z + dz / (d || 1) * rr;
      if (spdAbs > 6) { CAM.shake = Math.max(CAM.shake, 0.32); if (window.sfxThump) sfxThump(0.45); }
      spd *= 0.25;
    }
  }
  // 开进湖里（落到水面高度才算）→ 弃车游泳
  if (wd && P.y <= wd.wy + 0.6 && Math.hypot(nx - wd.x, nz - wd.z) < wd.r * 1.32 && terrainH(nx, nz) < wd.wy - 0.95) {
    P.x = nx; P.z = nz; footDismount(false);
    item.mesh.position.set(P.x, wd.wy - 0.35, P.z); item.mesh.rotation.set(0, P.yaw, 0);
    P.y = wd.wy - 0.42; enterSwim(); return;
  }
  const gNew = terrainH(nx, nz);
  if (!mt.air) {
    const yPred = P.y + (mt.vy || 0) * dt;
    const drop = P.y - gNew;
    // 腾空条件：① 冲上坡顶（按当前垂直速度预测已高于地面）② 冲出悬崖/陡坎（前方地面一下掉下去很多，车跟不上地面）
    const crest = (mt.vy || 0) > 0.6 && yPred > gNew + 0.05;
    const ledge = drop > Math.max(0.28, spdAbs * dt * 1.05);
    if (spdAbs > 6 && (crest || ledge)) {
      mt.air = true; P.y = Math.max(P.y, gNew + 0.01);
      if (window.sfxWhoosh) sfxWhoosh();
    } else {
      P.y = gNew; mt.vy = spd * slopeF;
    }
  } else {
    mt.vy -= 21 * dt; P.y += mt.vy * dt;
    if (P.y <= gNew) {
      const impact = Math.min(1, Math.abs(mt.vy) / 16);
      P.y = gNew; mt.air = false; mt.vy = spd * slopeF;
      if (impact > 0.2) { CAM.shake = Math.max(CAM.shake, 0.15 + impact * 0.4); if (window.sfxThump) sfxThump(0.25 + impact * 0.55); }
      spd *= (1 - 0.10 * impact);
    }
  }
  P.x = nx; P.z = nz;
  mt.spd = spd; P.speed = spdAbs; P.vx = Math.sin(P.yaw) * spd; P.vz = Math.cos(P.yaw) * spd; P.grounded = !mt.air;
  // 车身姿态：贴地时顺着坡度抬头/侧倾，腾空时随垂直速度俯仰
  const pT = mt.air ? clamp(mt.vy * 0.022, -0.34, 0.30) : clamp(-Math.atan(slopeF) * 0.85, -0.5, 0.5);
  const rT = mt.air ? 0 : clamp(Math.atan(slopeR) * 0.7, -0.34, 0.34);
  mt.visPitch = damp(mt.visPitch || 0, pT, 6, dt);
  mt.visRoll = damp(mt.visRoll || 0, rT, 6, dt);
  item.mesh.rotation.order = 'YXZ';
  item.mesh.position.set(P.x, P.y, P.z);
  item.mesh.rotation.set(mt.visPitch, P.yaw, mt.visRoll);
  // 车轮转动
  if (!mt.wheels) { mt.wheels = []; item.mesh.traverse(o => { if (o.userData && o.userData.wheel) mt.wheels.push(o); }); }
  for (const w of mt.wheels) w.rotation.x += (spd * dt) / (w.userData.wr || 0.5);
  // 颠簸 / 氮气推背感
  if (!mt.air && spdAbs > 9 && Math.random() < 0.3) CAM.shake = Math.max(CAM.shake, 0.03 + 0.06 * spdAbs / cfg.vmax);
  if (nitro) CAM.shake = Math.max(CAM.shake, 0.08);
}

function updateFootGlider(dt, b, steer, fwdIn, backIn, sprint) {
  const mt = FW.mount, item = mt.item; let wd = waterDef(b);   // v3.7：跨生态要刷新水点
  let spd = mt.spd || 14;
  spd = damp(spd, fwdIn ? 27 : backIn ? 17 : 22, 0.9, dt);
  FW.glSpd = spd;
  P.yaw = wrapA(P.yaw + steer * 0.85 * dt);
  const lift = (b === 'snow' && typeof pgLiftAt === 'function') ? pgLiftAt(P.x, P.z, P.y) * 0.8 : 0;
  const sink = 1.35 + Math.abs(steer) * 0.5 + (fwdIn ? 0.55 : 0) + (backIn ? 1.0 : 0);
  FW.glRoll = damp(FW.glRoll, steer * 0.55, 4, dt);
  const vy = lift - sink;
  P.x += Math.sin(P.yaw) * spd * dt; P.z += Math.cos(P.yaw) * spd * dt;
  if (Math.abs(P.x) >= CROSS_LIM || Math.abs(P.z) >= CROSS_LIM) { if (window.crossBiomeByEdge && crossBiomeByEdge()) { b = biomeOf(G.map); wd = waterDef(b); } }
  P.y += vy * dt;
  P.speed = spd; P.vx = Math.sin(P.yaw) * spd; P.vz = Math.cos(P.yaw) * spd;
  if (wd && Math.hypot(P.x - wd.x, P.z - wd.z) < wd.r * 1.32 && terrainH(P.x, P.z) < wd.wy - 0.55 && P.y <= wd.wy + 0.4) {
    footDismount(false); item.mesh.position.set(P.x, wd.wy - 0.35, P.z); P.y = wd.wy - 0.42; enterSwim(); return;
  }
  const gy = terrainH(P.x, P.z);
  if (P.y <= gy + 0.55 || P.y <= gy + 0.55 + 0) {
    if (P.y <= gy) P.y = gy;
    footDismount(false); HUD.toast('🛩 滑翔机落地，已下机', '#9be6ff'); return;
  }
  mt.spd = spd;
  item.mesh.rotation.order = 'YXZ';
  item.mesh.position.set(P.x, P.y - 1.15, P.z);
  item.mesh.rotation.set(-0.06 + (sink - lift) * 0.035, P.yaw, FW.glRoll * 0.6);
}

/* ---------------- 相机 ---------------- */
function footCamera(dt) {
  if (CAM.lookHold > 0) CAM.lookHold -= dt; else { CAM.lookYaw = damp(CAM.lookYaw, 0, 2.4, dt); CAM.lookPitch = damp(CAM.lookPitch, 0, 2.4, dt); }
  CAM.lookYaw = clamp(CAM.lookYaw, -3.0, 3.0); CAM.lookPitch = clamp(CAM.lookPitch, -0.30, 0.95);
  const a = P.yaw + CAM.lookYaw, st = FW.state;
  let dist = 4.9, hgt = 2.15, fov = 64, lookH = 1.4, side = 0;
  if (st === 'ws') { dist = 6.6; hgt = 2.0; fov = 66 + (FW.wSpd || 0) * 0.34; lookH = 1.2; }
  else if (st === 'pg') { dist = 12.5; hgt = 5.0; fov = 62; lookH = 2.6; }
  else if (st === 'mount') {
    const t = FW.mount ? FW.mount.type : 'bike';
    const tsp = Math.abs(FW.mount && FW.mount.spd || 0);
    if (t === 'glider') { dist = 10.5; hgt = 3.8; fov = 66; lookH = 1.6; }
    else if (t === 'moto') { dist = 6.2; hgt = 2.6; fov = 70; lookH = 1.5; }
    else if (t === 'jeep') { dist = 10.2; hgt = 4.3; fov = 66 + tsp * 0.42; lookH = 2.1; }
    else if (t === 'atv') { dist = 7.2; hgt = 3.2; fov = 68 + tsp * 0.42; lookH = 1.7; }
    else { dist = 5.4; hgt = 2.5; fov = 66; }
  } else if (st === 'climb') { dist = 5.6; hgt = 1.5; fov = 62; lookH = 2.0; }
  else if (st === 'swim') { dist = 5.0; hgt = 1.6; fov = 64; lookH = 0.9; }
  if (FW.aim && (st === 'ground' || st === 'air')) { dist = 2.6; hgt = 1.92; fov = 42; lookH = 1.5; side = 0.78; }
  const tx = P.x - Math.sin(a) * dist + Math.cos(a) * side, tz = P.z - Math.cos(a) * dist - Math.sin(a) * side;
  const ty = Math.max(P.y + hgt + Math.sin(CAM.lookPitch) * 5.5, terrainH(tx, tz) + 0.9);
  CAM.pos.x = damp(CAM.pos.x, tx, 6, dt); CAM.pos.y = damp(CAM.pos.y, ty, 6, dt); CAM.pos.z = damp(CAM.pos.z, tz, 6, dt);
  const aL = P.yaw + CAM.lookYaw, cl = Math.cos(CAM.lookPitch);
  CAM.look.x = damp(CAM.look.x, P.x + Math.sin(aL) * 4.2 * cl + Math.cos(aL) * side, 9, dt);
  CAM.look.y = damp(CAM.look.y, P.y + lookH + Math.sin(CAM.lookPitch) * 4.5, 9, dt);
  CAM.look.z = damp(CAM.look.z, P.z + Math.cos(aL) * 4.2 * cl - Math.sin(aL) * side, 9, dt);
  CAM.fov = damp(CAM.fov, fov, 4, dt);
}

/* ---------------- HUD 提示文案 ---------------- */
function footPrompt() {
  const t = IS_TOUCH, st = FW.state;
  let prHtml = '', inter = '', interTxt = '';
  if (FW.aim) {
    const n = window.SURV ? SURV.inv.arrows : 0;
    return { prHtml: t ? `🏹 瞄准中 · 拖动右侧屏幕微调准星 · 再按 🏹 射出（箭 ${n} 支）` : `🏹 瞄准中 · 鼠标 / 第二摇杆调准星 · 再按 <b>C</b> 射箭（剩 ${n} 支）`, inter: 'aim', interTxt: '✕ 放下弓' };
  }
  if (st === 'ws') {
    prHtml = t ? '🪽 翼装 · 左右转向 · 上推俯冲加速 / 下拉拉起（俯冲后拉能窜升）' : '🪽 <b>A/D</b>转向 · <b>W</b>俯冲加速 / <b>S</b>拉起（俯冲后拉能窜升）· <b>Shift</b>加速';
    inter = 'ws'; interTxt = '🪽 卸掉翼装';
  } else if (st === 'pg') {
    prHtml = t ? '🪂 滑翔中 · 摇杆转向 · 上推加速 / 下拉拉伞 · 点黄色按钮 <b>🪂 收伞</b> 俯冲，空中再点开伞' : '🪂 <b>A/D</b>转向 · <b>W</b>加速 / <b>S</b>拉伞 · <b>F</b> 收伞俯冲 → 空中 <b>⬆/空格</b> 再开伞 · <b>S</b>+转向=螺旋下降';
    inter = 'pg'; interTxt = '🪂 收伞';
  } else if (st === 'mount') {
    const mt = FW.mount; if (mt) {
      if (mt.type === 'glider') { prHtml = t ? '🛩 滑翔机 · 左右转向 · 上推俯冲提速 / 下拉减速' : '🛩 滑翔机 · <b>A/D</b>转向 · <b>W</b>俯冲提速 / <b>S</b>减速'; }
      else if (mt.type === 'jeep' || mt.type === 'atv') { prHtml = t ? `${mt.item.ic} ${mt.item.name} · 摇杆转向 · 上推油门 / 下拉刹车 · ⚡氮气加速` : `${mt.item.ic} ${mt.item.name} · <b>A/D</b>转向 · <b>W</b>油门 / <b>S</b>刹车 · <b>Shift</b>氮气`; }
      else { prHtml = t ? `${mt.item.ic} ${mt.item.name} · 左摇杆转向 · 上推加速 / 下拉刹车` : `${mt.item.ic} ${mt.item.name} · <b>A/D</b>转向 · <b>W</b>加速 / <b>S</b>刹车`; }
      inter = 'dismount'; interTxt = '⤵ 下车';
    }
  } else if (st === 'climb') {
    prHtml = t ? '🧗 爬树中 · 上推往上 / 下拉往下 · ⬆ 跃离树干' : '🧗 爬树中 · <b>W</b>往上 / <b>S</b>往下 · <b>空格</b>跃离树干 · 爬到顶自动跃出';
  } else if (st === 'swim') {
    prHtml = t ? '🏊 游泳中 · 摇杆游动 · ⬆ 下潜 · 游到浅滩上岸' : '🏊 游泳中 · <b>W</b>游动 · <b>S</b>后退 · <b>空格</b>下潜 · 游到浅滩上岸';
  } else if (st === 'ground' || st === 'air') {
    const it = nearestFootItem(3.6);
    const smf = st === 'ground' && window.nearSnowmobileFoot && nearSnowmobileFoot();
    const smNear = !!(it && smf && W.snowmobile && Math.hypot(W.snowmobile.x - P.x, W.snowmobile.z - P.z) < Math.hypot(it.x - P.x, it.z - P.z));
    if (it && !smNear) {
      const act = footItemActionLabel(it);
      prHtml = t ? `${it.ic} 点黄色按钮 <b>${act}</b>` : `${it.ic} 按 <b>F</b> ${act}`;
      inter = 'item'; interTxt = `${it.ic} ${act}`;
    } else if (smf) {
      prHtml = t ? '🏍 点黄色按钮 骑上停在这儿的 <b>雪地摩托</b>' : '🏍 按 <b>F</b> 骑上停在这儿的 <b>雪地摩托</b>';
      inter = 'snowmoto'; interTxt = '🏍 骑摩托';
    } else if (st === 'ground') {
      const fp = FW.weapon === 'rod' && window.fishPrompt ? fishPrompt() : '';
      const fire = window.survNearFire ? survNearFire(3.4) : null;
      const an = window.huntNearest ? huntNearest(12) : null;
      const tr = nearestBigTree(P.x, P.z, 7, biomeOf(G.map));
      const night = G.timeOfDay === 2 || G.timeOfDay === 3;
      if (fp) {
        prHtml = fp;
      } else if (fire) {
        const rawN = window.SURV ? SURV.inv.raw : 0, fishN = window.SURV ? (SURV.inv.fish || 0) : 0;
        const total = rawN + fishN, itemTxt = (rawN ? `${rawN} 块生肉` : '') + (rawN && fishN ? ' + ' : '') + (fishN ? `${fishN} 条生鱼` : '');
        if (total > 0) prHtml = t ? `🔥 火堆 · 点黄色按钮把 ${itemTxt}烤熟` : `🔥 火堆 · 按 <b>F</b> 把 ${itemTxt}烤熟`;
        else if (night) prHtml = t ? '🌙 火堆 · 天黑了，点黄色按钮睡到清晨（回体力 / 回血）' : '🌙 火堆 · 天黑了，按 <b>F</b> 睡到清晨（回体力 / 回血）';
        else prHtml = t ? '🔥 火堆（= 营地重生点）· 打猎 / 钓鱼得食材后来这里烤 · 火边缓慢回血' : '🔥 火堆（= 营地重生点）· 打猎 / 钓鱼得食材后来按 <b>F</b> 烤 · 黄昏 / 夜晚按 <b>F</b> 睡到清晨';
        inter = 'fire'; interTxt = total > 0 ? '🔥 烤肉' : night ? '🌙 睡觉' : '🔥 火堆';
      } else if (an) prHtml = an.state === 'flee' ? `${an.sp.icon} ${an.sp.name}受惊跑了！追上去，它跑累了会停下喘气` : (an.state === 'charge' ? `🐗 ${an.sp.name}冲过来了！侧身躲开再砍` : (an.key === 'boar' ? `🐗 发现${an.sp.name} · 别靠太近会冲撞，挥砍 3 下猎杀` : `${an.sp.icon} 发现${an.sp.name} · 站着别动它就不知道你 · 靠近后 ✊ 挥砍狩猎`));
      else if (tr) prHtml = t ? '🌳 走近大树并往上推 = 爬树 · ✊ 挥砍砍树' : '🌳 走向大树 = 爬树 · <b>C</b> 挥砍砍树';
      else prHtml = t ? '🏃 摇杆移动 · ⚡冲刺 · ⬆跳跃 · ✊挥砍 · 🎒背包' : '🏃 <b>WASD</b>移动 · <b>Shift</b>冲刺 · <b>空格</b>跳跃 · <b>C</b>挥砍 · <b>F</b>互动 · <b>B</b>背包';
    }
  }
  return { prHtml, inter, interTxt };
}

/* ---------------- 传送 ---------------- */
function teleportTo(mapId, spot) {
  if (!G.started) return;
  if (BAG.open) closeBag();
  const changed = G.map !== mapId;
  if (changed) chooseMap(mapId);
  if (G.sport === 'foot') {
    if (spot && spot.x !== undefined) footPlaceAt(spot.x, spot.z, spot.yaw);
    else if (spot && spot.spawn !== undefined) { placePlayer(spot.spawn); FW.state = 'ground'; FW.vy = 0; FW.gSpd = 0; FW.tree = null; FW.mount = null; FW.airT = 0; P.y = terrainH(P.x, P.z); FW.lastSafe.x = P.x; FW.lastSafe.z = P.z; if (P.model) P.model.root.position.set(P.x, P.y, P.z); }
    if (window.applyFootVisual) applyFootVisual();
  } else if (spot && spot.spawn !== undefined && G.sport === 'snow') {
    placePlayer(spot.spawn);
  }
  if (HUD && HUD.toast) HUD.toast(`🌀 已传送：${spot ? spot.name : ''}`, '#9be6ff');
}

window.FW = FW;
window.footPlaceAt = footPlaceAt;
window.applyFootVisual = applyFootVisual;
window.updateFoot = updateFoot;
window.footCamera = footCamera;
window.footPrompt = footPrompt;
window.footInteract = footInteract;
window.toggleBag = toggleBag;
window.closeBag = closeBag;
window.teleportTo = teleportTo;
window.footRefreshWeaponScale = footRefreshWeaponScale;
window.footAttack = footAttack;
window.enterSwim = enterSwim;
window.enterWingsuit = enterWingsuit;
window.deployFootPg = deployFootPg;
window.footDismount = footDismount;

/* ---------------- 角色姿态同步（由 updateFoot 每帧调用） ---------------- */
function syncFootModel(dt, steer) {
  const m = P.model; if (!m) return;
  const r = m.rig, t = G.time || 0, st = FW.state;
  m.lean.rotation.set(0, 0, 0);
  m.body.rotation.set(0, 0, 0); m.body.position.set(0, 0, 0);
  m.stance.rotation.set(0, 0, 0); m.stance.position.set(0, 0, 0);
  m.root.position.set(P.x, P.y, P.z);
  m.root.rotation.order = 'YXZ';
  if (FW.swordG) FW.swordG.visible = (st !== 'pg' && st !== 'ws' && st !== 'climb' && st !== 'swim' && st !== 'mount');
  if (W.pg && W.pg.wing) W.pg.wing.visible = (st === 'pg');

  if (st === 'pg') {
    P.pgPhase = 'fly'; P.pgRoll = FW.pgRoll; P.pgPitch = FW.pgPitch; P.pgT = 1;
    if (typeof syncParaglideModel === 'function') syncParaglideModel(dt, false);
    return;
  }
  if (!r) return;
  const armR_swing = () => {
    if (FW.swing <= 0) return false;
    const p = clamp(1 - FW.swing / 0.30, 0, 1), sw = Math.sin(p * Math.PI);
    r.armR.sh.rotation.set(-0.35 - 1.75 * sw * (FW.swingDir > 0 ? 1 : 0.9), 0, 0.28 + 0.42 * sw);
    r.armR.el.rotation.set(-0.95 + 0.9 * p, 0, 0);
    r.torso.rotation.x += 0.24 * sw; r.torso.rotation.y += -0.36 * sw * (FW.swingDir > 0 ? 1 : -1);
    r.pelvis.rotation.y += -0.12 * sw;
    return true;
  };

  if (st === 'ground') {
    m.root.rotation.set(0, P.yaw, 0);
    const sp = Math.abs(FW.gSpd || 0), run = sp / 6.2;
    const ph = t * (3.2 + sp * 1.12) * (FW.gSpd >= 0 ? 1 : -1);
    const amp = clamp(sp / 5.2, 0, 1) * (sp > 7.6 ? 0.95 : 0.62);
    const s1 = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
    r.legL.hip.rotation.set(-s1 * amp * 0.9, 0, 0.03); r.legR.hip.rotation.set(-s2 * amp * 0.9, 0, -0.03);
    r.legL.knee.rotation.set(Math.max(0, s2) * amp * 1.3 + 0.06 + amp * 0.15, 0, 0);
    r.legR.knee.rotation.set(Math.max(0, s1) * amp * 1.3 + 0.06 + amp * 0.15, 0, 0);
    r.pelvis.rotation.set(0, 0, 0);
    r.torso.rotation.set(0.06 + amp * 0.14 + (run > 1.2 ? 0.12 : 0), -steer * 0.12, steer * 0.04);
    r.head.rotation.set(-0.05, steer * 0.22, 0);
    r.armL.sh.rotation.set(s1 * amp * 0.55 - 0.06, 0, -0.17);
    r.armL.el.rotation.set(-0.30 - Math.max(0, s1) * amp * 0.55, 0, 0);
    r.armR.sh.rotation.set(-s2 * amp * 0.5 - 0.12, 0, 0.20);
    r.armR.el.rotation.set(-0.36, 0, 0);
    armR_swing();
    if (FW.aim && FW.weapon === 'bow') {
      r.armR.sh.rotation.set(-1.52, 0.05, 0.10); r.armR.el.rotation.set(-0.16, 0, 0);
      r.armL.sh.rotation.set(-1.55, -0.12, -0.34); r.armL.el.rotation.set(-0.30, 0, 0);
      if (FW.bowG) {
        if (FW.bowG.parent !== m.root) m.root.add(FW.bowG);
        FW.bowG.position.set(0.36, 1.22, 0.50); FW.bowG.rotation.set(0, 0.20, -0.42); FW.bowG.scale.setScalar(1.4);
      }
      if (FW.rodG && FW.rodG.parent !== r.armR.hand) r.armR.hand.add(FW.rodG);
    } else if (FW.weapon === 'rod' && FW.rodG) {
      r.armR.sh.rotation.set(-1.10, 0.05, 0.16); r.armR.el.rotation.set(-0.45, 0, 0);
      r.armL.sh.rotation.set(-0.95, -0.12, -0.32); r.armL.el.rotation.set(-0.50, 0, 0);
      if (FW.rodG.parent !== m.root) m.root.add(FW.rodG);
      FW.rodG.position.set(0.30, 1.25, 0.30); FW.rodG.rotation.set(-0.62, 0.10, -0.06); FW.rodG.scale.setScalar(1.0);
      if (FW.bowG && FW.bowG.parent !== r.armR.hand) { r.armR.hand.add(FW.bowG); FW.bowG.position.set(0, -0.16, 0.07); FW.bowG.rotation.set(0, 0, 0); FW.bowG.scale.setScalar(1.0); }
    } else {
      if (FW.bowG && FW.bowG.parent !== r.armR.hand) { r.armR.hand.add(FW.bowG); FW.bowG.position.set(0, -0.16, 0.07); FW.bowG.rotation.set(0, 0, 0); FW.bowG.scale.setScalar(1.0); }
      if (FW.rodG && FW.rodG.parent !== r.armR.hand) { r.armR.hand.add(FW.rodG); FW.rodG.position.set(0, -0.2, 0.05); FW.rodG.rotation.set(0, 0, 0); }
    }
  } else if (st === 'air') {
    m.root.rotation.set(clamp(-FW.vy * 0.012, -0.22, 0.3), P.yaw, 0);
    r.legL.hip.rotation.set(-0.32, 0, 0.08); r.legR.hip.rotation.set(-0.12, 0, -0.08);
    r.legL.knee.rotation.set(0.62, 0, 0); r.legR.knee.rotation.set(0.38, 0, 0);
    r.pelvis.rotation.set(0, 0, 0);
    r.torso.rotation.set(0.12, 0, 0); r.head.rotation.set(-0.08, 0, 0);
    r.armL.sh.rotation.set(-0.55, 0, -0.62); r.armR.sh.rotation.set(-0.45, 0, 0.60);
    r.armL.el.rotation.set(-0.5, 0, 0); r.armR.el.rotation.set(-0.5, 0, 0);
    armR_swing();
    if (FW.aim && FW.weapon === 'bow') {
      r.armR.sh.rotation.set(-1.52, 0.05, 0.10); r.armR.el.rotation.set(-0.16, 0, 0);
      r.armL.sh.rotation.set(-1.55, -0.12, -0.34); r.armL.el.rotation.set(-0.30, 0, 0);
      if (FW.bowG) {
        if (FW.bowG.parent !== m.root) m.root.add(FW.bowG);
        FW.bowG.position.set(0.36, 1.22, 0.50); FW.bowG.rotation.set(0, 0.20, -0.42); FW.bowG.scale.setScalar(1.4);
      }
      if (FW.rodG && FW.rodG.parent !== r.armR.hand) r.armR.hand.add(FW.rodG);
    } else if (FW.weapon === 'rod' && FW.rodG) {
      r.armR.sh.rotation.set(-1.10, 0.05, 0.16); r.armR.el.rotation.set(-0.45, 0, 0);
      r.armL.sh.rotation.set(-0.95, -0.12, -0.32); r.armL.el.rotation.set(-0.50, 0, 0);
      if (FW.rodG.parent !== m.root) m.root.add(FW.rodG);
      FW.rodG.position.set(0.30, 1.25, 0.30); FW.rodG.rotation.set(-0.62, 0.10, -0.06); FW.rodG.scale.setScalar(1.0);
      if (FW.bowG && FW.bowG.parent !== r.armR.hand) { r.armR.hand.add(FW.bowG); FW.bowG.position.set(0, -0.16, 0.07); FW.bowG.rotation.set(0, 0, 0); FW.bowG.scale.setScalar(1.0); }
    } else {
      if (FW.bowG && FW.bowG.parent !== r.armR.hand) { r.armR.hand.add(FW.bowG); FW.bowG.position.set(0, -0.16, 0.07); FW.bowG.rotation.set(0, 0, 0); FW.bowG.scale.setScalar(1.0); }
      if (FW.rodG && FW.rodG.parent !== r.armR.hand) { r.armR.hand.add(FW.rodG); FW.rodG.position.set(0, -0.2, 0.05); FW.rodG.rotation.set(0, 0, 0); }
    }
  } else if (st === 'climb') {
    m.root.rotation.set(0, P.yaw, 0);
    const cy = t * (FW.climbT > 0.01 ? 6.5 : 1.2), sA = Math.sin(cy), sB = Math.sin(cy + Math.PI);
    r.legL.hip.rotation.set(-0.55 - sA * 0.35, 0, 0.32); r.legR.hip.rotation.set(-0.55 - sB * 0.35, 0, -0.32);
    r.legL.knee.rotation.set(0.95 + sA * 0.35, 0, 0); r.legR.knee.rotation.set(0.95 + sB * 0.35, 0, 0);
    r.pelvis.rotation.set(0.08, 0, 0);
    r.torso.rotation.set(0.12, 0, 0); r.head.rotation.set(-0.28, 0, 0);
    r.armL.sh.rotation.set(-2.25 + sB * 0.45, 0, -0.22); r.armR.sh.rotation.set(-2.25 + sA * 0.45, 0, 0.22);
    r.armL.el.rotation.set(-0.65 - Math.max(0, sB) * 0.4, 0, 0); r.armR.el.rotation.set(-0.65 - Math.max(0, sA) * 0.4, 0, 0);
  } else if (st === 'swim') {
    const cy = t * 4.6;
    m.root.rotation.set(-1.22 + Math.sin(t * 1.8) * 0.05, P.yaw, Math.sin(t * 1.3) * 0.06);
    m.root.position.y = P.y + 0.45;
    const sA = Math.sin(cy), sB = Math.sin(cy + Math.PI);
    r.legL.hip.rotation.set(0.05 + sA * 0.28, 0, 0.06); r.legR.hip.rotation.set(0.05 + sB * 0.28, 0, -0.06);
    r.legL.knee.rotation.set(0.25 + Math.max(0, -sA) * 0.35, 0, 0); r.legR.knee.rotation.set(0.25 + Math.max(0, -sB) * 0.35, 0, 0);
    r.pelvis.rotation.set(0, 0, 0);
    r.torso.rotation.set(0.05, 0, 0); r.head.rotation.set(0.55, 0, 0);
    // 自由泳划臂
    r.armL.sh.rotation.set(sA * 1.7 - 1.2, 0, -0.35); r.armR.sh.rotation.set(sB * 1.7 - 1.2, 0, 0.35);
    r.armL.el.rotation.set(-0.35, 0, 0); r.armR.el.rotation.set(-0.35, 0, 0);
  } else if (st === 'ws') {
    m.root.rotation.set(-(FW.wPitch || 0) - 0.06, P.yaw, -(FW.wRoll || 0));
    r.legL.hip.rotation.set(0.10, 0, 0.24); r.legR.hip.rotation.set(0.10, 0, -0.24);
    r.legL.knee.rotation.set(0.12, 0, 0); r.legR.knee.rotation.set(0.12, 0, 0);
    r.pelvis.rotation.set(0, 0, 0);
    r.torso.rotation.set(-0.10, 0, 0); r.head.rotation.set(-0.55, 0, 0);
    r.armL.sh.rotation.set(-0.28, 0, -1.38); r.armR.sh.rotation.set(-0.28, 0, 1.38);
    r.armL.el.rotation.set(-0.16, 0, 0); r.armR.el.rotation.set(-0.16, 0, 0);
  } else if (st === 'mount') {
    const mt = FW.mount; const type = mt ? mt.type : 'bike';
    if (type === 'glider') {
      m.root.rotation.set(-0.1 + (FW.glSpd ? 0 : 0), P.yaw, -(FW.glRoll || 0) * 0.7);
      r.legL.hip.rotation.set(0.30, 0, 0.10); r.legR.hip.rotation.set(0.05, 0, -0.10);
      r.legL.knee.rotation.set(0.85, 0, 0); r.legR.knee.rotation.set(0.5, 0, 0);
      r.pelvis.rotation.set(0, 0, 0);
      r.torso.rotation.set(0.15, 0, 0); r.head.rotation.set(-0.15, 0, 0);
      r.armL.sh.rotation.set(-2.42, 0, -0.26); r.armR.sh.rotation.set(-2.42, 0, 0.26);
      r.armL.el.rotation.set(-0.28, 0, 0); r.armR.el.rotation.set(-0.28, 0, 0);
    } else if (type === 'jeep' || type === 'atv') {
      const jeep = type === 'jeep';
      m.root.position.y = P.y + (jeep ? 0.86 : 0.24);
      m.root.rotation.set((mt.visPitch || 0) * 0.7, P.yaw, (mt.visRoll || 0) * 0.7);
      r.legL.hip.rotation.set(jeep ? -1.30 : -1.12, 0, 0.12); r.legR.hip.rotation.set(jeep ? -1.30 : -1.12, 0, -0.12);
      r.legL.knee.rotation.set(jeep ? 1.18 : 1.22, 0, 0); r.legR.knee.rotation.set(jeep ? 1.18 : 1.22, 0, 0);
      r.pelvis.rotation.set(0, 0, 0);
      r.torso.rotation.set(0.14, -steer * 0.10, -steer * 0.10); r.head.rotation.set(-0.05, steer * 0.22, 0);
      r.armL.sh.rotation.set(-1.10, 0, -0.16); r.armR.sh.rotation.set(-1.10, 0, 0.16);
      r.armL.el.rotation.set(0.22, 0, 0); r.armR.el.rotation.set(0.22, 0, 0);
    } else if (type === 'sled') {
      m.root.rotation.set(0, P.yaw, -steer * 0.2);
      r.legL.hip.rotation.set(-1.45, 0, 0.06); r.legR.hip.rotation.set(-1.45, 0, -0.06);
      r.legL.knee.rotation.set(0.4, 0, 0); r.legR.knee.rotation.set(0.4, 0, 0);
      r.pelvis.rotation.set(0, 0, 0);
      r.torso.rotation.set(0.16, -steer * 0.22, steer * 0.2); r.head.rotation.set(-0.06, steer * 0.3, 0);
      r.armL.sh.rotation.set(-0.95, 0, -0.2); r.armR.sh.rotation.set(-0.95, 0, 0.2);
      r.armL.el.rotation.set(0.2, 0, 0); r.armR.el.rotation.set(0.2, 0, 0);
    } else {
      const moto = type === 'moto';
      m.root.position.y = P.y + (moto ? 0.12 : 0.02);
      m.root.rotation.set(0, P.yaw, -steer * 0.34);
      r.legL.hip.rotation.set(moto ? -1.05 : -0.95, 0, 0.16); r.legR.hip.rotation.set(moto ? -1.05 : -0.95, 0, -0.16);
      r.legL.knee.rotation.set(1.15, 0, 0); r.legR.knee.rotation.set(1.15, 0, 0);
      r.pelvis.rotation.set(0.05, 0, 0);
      r.torso.rotation.set(moto ? 0.34 : 0.26, -steer * 0.12, steer * 0.2); r.head.rotation.set(-0.2, steer * 0.18, 0);
      r.armL.sh.rotation.set(-1.02, 0, -0.2); r.armR.sh.rotation.set(-1.02, 0, 0.2);
      r.armL.el.rotation.set(0.22, 0, 0); r.armR.el.rotation.set(0.22, 0, 0);
    }
  }
}

/* 背包关闭按钮 */
(function initBagUI() {
  const c = document.getElementById('bagClose');
  if (c) c.addEventListener('click', e => { e.preventDefault(); closeBag(); });
})();
