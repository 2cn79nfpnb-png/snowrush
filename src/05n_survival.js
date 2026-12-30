/* =====================================================================
 * 极限运动模拟器 XTREME — 05n 生存 + 合成 + 弓箭（v3.4，草原 / 森林）
 *   借鉴塞尔达（BotW）与我的世界：
 *     · 生命 ❤（10 颗心 = 20 血）· 饱食度 · 体力（冲刺消耗，耗尽要喘口气）
 *     · 砍树 → 木材；挥砍割草 → 纤维 / 浆果；猎杀 → 生肉；火堆旁 F → 烤成熟肉
 *     · 背包合成：木棍 / 箭矢 / 木弓 / 火堆；饿到 0 会掉血；被野猪撞 / 摔伤会掉血
 *     · 弓箭：装备木弓后 ⚔/C 举弓瞄准（过肩视角 + 准星），再按一次射箭
 *             箭有重力下坠，带 8° 辅助瞄准；射中猎物 2 伤；插地/插树后靠近可捡回
 * ===================================================================== */

const SURV = {
  on: false, mapId: '', hp: 20, maxHp: 20, hunger: 100, stamina: 100,
  inv: { wood: 0, stick: 0, fiber: 0, berry: 0, apple: 0, raw: 0, cooked: 0, arrows: 0, fish: 0, fishCooked: 0 },
  hasBow: false, hasRod: false, camp: null, fires: [], fireRoot: null, hurtCd: 0, starveT: 0, exhaust: false, sprintT: 0,
  _hudKey: '', _hpKey: '', _eatCd: 0, stats: { crafted: 0, eaten: 0, fired: 0, hits: 0, deaths: 0, fish: 0, goals: 0 },
  enemyCd: 0,
};
const SURV_RECIPES = [
  { id: 'stick', name: '木棍 ×2', ic: '🪵', need: { wood: 1 }, desc: '1 木材 → 2 木棍（弓 / 箭 / 火堆都要用到）' },
  { id: 'arrow', name: '箭矢 ×4', ic: '🏹', need: { stick: 1, fiber: 1 }, desc: '1 木棍 + 1 纤维 → 4 支箭（挥砍割草可得纤维）' },
  { id: 'bow', name: '木弓', ic: '🎯', need: { stick: 3, fiber: 2 }, desc: '3 木棍 + 2 纤维 → 木弓（装备后 C/⚔ 举弓，再按射箭）' },
  { id: 'fire', name: '火堆', ic: '🔥', need: { stick: 2, wood: 1 }, desc: '2 木棍 + 1 木材 → 在面前生一堆火（营地重生点 · F 烤肉/睡觉 · 火边慢慢回血）' },
  { id: 'rod', name: '鱼竿', ic: '🎣', need: { stick: 2, fiber: 2 }, desc: '2 木棍 + 2 纤维 → 鱼竿（装备后站湖边按 C/⚔ 抛竿，咬钩再按一次收竿）' },
];
const SURV_FOOD = {
  cooked: { name: '熟肉', ic: '🍖', hun: 45, hp: 6, txt: '+45 饱食 +6 生命' },
  apple: { name: '苹果', ic: '🍎', hun: 14, hp: 2, txt: '+14 饱食 +2 生命' },
  berry: { name: '浆果', ic: '🫐', hun: 6, hp: 0, txt: '+6 饱食' },
  raw: { name: '生肉', ic: '🥩', hun: 10, hp: -2, txt: '+10 饱食，但吃生肉会闹肚子 -2 生命' },
  fishCooked: { name: '烤鱼', ic: '🐟', hun: 32, hp: 4, txt: '+32 饱食 +4 生命' },
  fish: { name: '生鱼', ic: '🐠', hun: 8, hp: -1, txt: '+8 饱食，生吃有点腥 -1 生命' },
};
const SURV_MEAT = { deer: 2, boar: 3, rabbit: 1 };

/* ---------------- 背包 / 合成 / 吃东西 ---------------- */
function survHas(need) { for (const k in need) if ((SURV.inv[k] || 0) < need[k]) return false; return true; }
function survNeedTxt(need) { return Object.keys(need).map(k => ({ wood: '木材', stick: '木棍', fiber: '纤维' }[k] || k) + ' ×' + need[k]).join(' + '); }
function survCraft(id) {
  const r = SURV_RECIPES.find(x => x.id === id); if (!r) return;
  if (r.id === 'bow' && SURV.hasBow) { HUD.toast('🏹 已经有一把木弓了', '#9be6ff'); return; }
  if (r.id === 'rod' && SURV.hasRod) { HUD.toast('🎣 已经有一根鱼竿了', '#9be6ff'); return; }
  if (!survHas(r.need)) { HUD.toast(`材料不够：需要 ${survNeedTxt(r.need)}`, '#ff8a5c'); return; }
  for (const k in r.need) SURV.inv[k] -= r.need[k];
  if (id === 'stick') { SURV.inv.stick += 2; HUD.toast('🪵 削出木棍 ×2', '#ffd23f'); }
  else if (id === 'arrow') { SURV.inv.arrows += 4; HUD.toast('🏹 做好箭矢 ×4', '#ffd23f'); if (window.survGoal) survGoal('craftArrow'); }
  else if (id === 'bow') { SURV.hasBow = true; HUD.toast('🎯 木弓做好了！背包里点「装备」，然后 C/⚔ 举弓瞄准', '#ffd23f'); if (window.survGoal) survGoal('craftBow'); }
  else if (id === 'fire') { survPlaceFire(); HUD.toast('🔥 火堆生起来了！（这就是你的营地：重生点已记录 · F 烤肉 · 黄昏/夜晚 F 睡觉 · 火边回血）', '#ffd23f'); if (window.survGoal) survGoal('fire'); }
  else if (id === 'rod') { SURV.hasRod = true; HUD.toast('🎣 鱼竿做好了！背包里点「装备」，去湖边按 C/⚔ 抛竿钓鱼', '#ffd23f'); if (window.survGoal) survGoal('fishRod'); }
  SURV.stats.crafted++; if (window.sfxDing) sfxDing(720, 0.3);
}
function survEat(type) {
  const f = SURV_FOOD[type]; if (!f) return;
  if ((SURV.inv[type] || 0) <= 0) { HUD.toast(`没有${f.name}了`, '#ff8a5c'); return; }
  SURV.inv[type]--;
  SURV.hunger = clamp(SURV.hunger + f.hun, 0, 100);
  if (f.hp > 0) SURV.hp = Math.min(SURV.maxHp, SURV.hp + f.hp);
  else if (f.hp < 0) SURV.hp = Math.max(1, SURV.hp + f.hp);
  SURV.stats.eaten++;
  HUD.toast(`${f.ic} 吃了${f.name}：${f.txt}`, (type === 'raw' || type === 'fish') ? '#ff8a5c' : '#7dffb0');
  if (window.sfxDing) sfxDing(620, 0.25);
}
function survQuickEat() {
  if (!SURV.on) return;
  if (SURV._eatCd > 0) return;
  SURV._eatCd = 0.6;
  const order = ['cooked', 'fishCooked', 'apple', 'berry', 'raw', 'fish'];
  for (const t of order) if ((SURV.inv[t] || 0) > 0) { survEat(t); return; }
  HUD.toast('🎒 没有能吃的东西：挥砍割草采浆果，或打猎烤肉', '#9be6ff');
}
function survEquipWeapon(w) {
  FW.weapon = w; if (w !== 'bow') FW.aim = false;
  footRefreshWeaponScale();
  if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
}
function renderSurvBag(mkRow) {
  const I = SURV.inv;
  mkRow('🎒', '生存物资', `🪵木材 ${I.wood} · 木棍 ${I.stick} · 🌿纤维 ${I.fiber} · 🏹箭矢 ${I.arrows} · 🍎苹果 ${I.apple} · 🫐浆果 ${I.berry} · 🥩生肉 ${I.raw} · 🍖熟肉 ${I.cooked} · 🐠生鱼 ${I.fish || 0} · 🐟烤鱼 ${I.fishCooked || 0}`, []);
  // 合成
  for (const r of SURV_RECIPES) {
    const owned = (r.id === 'bow' && SURV.hasBow) || (r.id === 'rod' && SURV.hasRod);
    const ok = survHas(r.need) && !owned;
    mkRow(r.ic, `合成：${r.name}`, `${r.desc} · 需要 ${survNeedTxt(r.need)}${owned ? '（已拥有）' : ok ? '' : '（材料不足）'}`, ok ? [['合成', () => survCraft(r.id)]] : []);
  }
  // 吃
  for (const k of ['cooked', 'fishCooked', 'apple', 'berry', 'raw', 'fish']) {
    const f = SURV_FOOD[k]; const n = I[k] || 0; if (n <= 0) continue;
    mkRow(f.ic, `${f.name} ×${n}`, `吃：${f.txt}（也可以按 E 快速吃最好的）`, [['吃', () => survEat(k)]]);
  }
  mkRow('❤', '状态', `生命 ${SURV.hp}/${SURV.maxHp}（${Math.ceil(SURV.hp / 2)} 颗心）· 饱食 ${Math.round(SURV.hunger)}% · 体力 ${Math.round(SURV.stamina)}% · 本局：合成 ${SURV.stats.crafted} 次 · 射箭 ${SURV.stats.fired} 支（命中 ${SURV.stats.hits}）· 钓鱼 ${SURV.stats.fish || 0} 条 · 倒下 ${SURV.stats.deaths} 次${SURV.camp ? ` · 营地 (${Math.round(SURV.camp.x)}, ${Math.round(SURV.camp.z)})` : ''}`, []);
  if (window.renderSurvGoals) renderSurvGoals(mkRow);
}

/* ---------------- 掉血 / 死亡 ---------------- */
function survDamage(n, msg) {
  if (!SURV.on || !G.started) return;
  if (SURV.hurtCd > 0) return;
  SURV.hurtCd = 0.55;
  SURV.hp = Math.max(0, SURV.hp - n);
  if (msg) HUD.toast(msg, '#ff8a5c');
  if (window.sfxThump) sfxThump(0.45);
  if (window.CAM) CAM.shake = Math.max(CAM.shake || 0, 0.2);
  if (SURV.hp <= 0) survDie();
}
function survDie() {
  SURV.stats.deaths++;
  // 掉落一半采集物
  for (const k of ['wood', 'stick', 'fiber', 'berry', 'apple', 'raw']) SURV.inv[k] = Math.floor((SURV.inv[k] || 0) / 2);
  SURV.hp = SURV.maxHp; SURV.hunger = Math.max(55, SURV.hunger); SURV.stamina = 100; SURV.exhaust = false;
  FW.aim = false; FW.mount = null;
  if (window.fishCancel) fishCancel('');
  if (SURV.camp && SURV.camp.map === G.map) footPlaceAt(SURV.camp.x + 1.0, SURV.camp.z + 1.0, 0);
  else footPlaceAt();
  HUD.toast(`💀 你倒下了…${SURV.camp && SURV.camp.map === G.map ? '在营火旁' : '在营地'}醒来（掉落了一半食材）· 已倒下 ${SURV.stats.deaths} 次`, '#ff8a5c');
  if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
}
function survCanSprint() { return SURV.on ? (!SURV.exhaust && SURV.hunger > 0) : true; }

/* ---------------- 采集钩子（由砍树 / 挥砍 / 狩猎 调用） ---------------- */
function survOnTreeHit(t, dmg) {
  if (!SURV.on) return '';
  if (t.hp <= 0) {
    SURV.inv.wood += 3; SURV.inv.stick += 2;
    if (window.survGoal) survGoal('firstTree');
    let s = ' · +3 木材 +2 木棍';
    if (Math.random() < 0.35) { SURV.inv.apple += 1; s += ' +1 苹果'; }
    return s;
  }
  SURV.inv.wood += 1;
  return ' · +1 木材';
}
function survSwingGather() {
  if (!SURV.on || FW.state !== 'ground') return;
  const b = biomeOf(G.map); if (b === 'snow') return;
  const tf = terrainFnOf(b), h = tf(P.x, P.z);
  const wd = waterDef(b);
  if (wd && h < wd.wy + 0.3) return;   // 水里割不到草
  if (Math.random() < 0.72) {
    SURV.inv.fiber += 1;
    if (window.survGoal) survGoal('fiber');
    if (Math.random() < 0.16) { SURV.inv.berry += 1; HUD.toast('🌿 割草 +1 纤维 · 🫐 还摘到 1 颗浆果', '#7dffb0'); }
  } else if (Math.random() < 0.25) SURV.inv.berry += 1;
}
function survOnKill(a) {
  if (!SURV.on) return '';
  const n = SURV_MEAT[a.key] || 1;
  SURV.inv.raw += n;
  if (window.survGoal) survGoal('firstKill');
  return ` · 🥩 生肉 +${n}`;
}

/* ---------------- 火堆 ---------------- */
function survFireRoot() {
  if (!SURV.fireRoot || !SURV.fireRoot.parent) {
    SURV.fireRoot = new THREE.Group(); W.scene.add(SURV.fireRoot);
  }
  return SURV.fireRoot;
}
function survClearFires() {
  for (const f of SURV.fires) {
    if (f.mesh.parent) f.mesh.parent.remove(f.mesh);
    // v3.6.0 build24 资源释放：火堆的几何体与材质是每堆新建的，移除时一并释放，避免反复生火攒显存
    if (window.disposeObj3D) disposeObj3D(f.mesh, true);
  }
  SURV.fires.length = 0;
}
function survPlaceFire() {
  const x = P.x + Math.sin(P.yaw) * 1.9, z = P.z + Math.cos(P.yaw) * 1.9;
  const y = terrainH(x, z);
  const g = new THREE.Group();
  const matLog = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const matStone = new THREE.MeshStandardMaterial({ color: 0x7a7f85, roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.9, 6), matLog);
    log.rotation.z = Math.PI / 2; log.rotation.y = i * Math.PI / 3;
    log.position.set(0, 0.09, 0); g.add(log);
  }
  for (let i = 0; i < 6; i++) {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), matStone);
    const a = i / 6 * TAU; st.position.set(Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42);
    st.rotation.set(i, i * 2, 0); g.add(st);
  }
  const matGlow = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), matGlow); flame.position.set(0, 0.36, 0); g.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 6), new THREE.MeshBasicMaterial({ color: 0xffe36a })); flame2.position.set(0, 0.33, 0); g.add(flame2);
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); ember.position.set(0, 0.07, 0); ember.scale.y = 0.45; g.add(ember);
  g.position.set(x, y, z);
  survFireRoot().add(g);
  SURV.fires.push({ x, y, z, mesh: g, flame, flame2, t: Math.random() * 9 });
  SURV.camp = { x, z, map: G.map };
}
function survSetCamp(f) {
  if (!f) return;
  SURV.camp = { x: f.x, z: f.z, map: G.map };
}
function survNearFire(maxD) {
  let best = null, bd = maxD || 3.2;
  for (const f of SURV.fires) {
    const d = Math.hypot(f.x - P.x, f.z - P.z);
    if (d < bd && Math.abs(f.y - P.y) < 3) { bd = d; best = f; }
  }
  return best;
}

/* ---------------- 弓箭 ---------------- */
const ARROWS = { list: [], pool: [], geom: null };
function arrowMesh() {
  if (ARROWS.pool.length) return ARROWS.pool.pop();
  const g = new THREE.Group();
  const mShaft = new THREE.MeshStandardMaterial({ color: 0xb98a4a, roughness: 0.8 });
  const mTip = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.35, metalness: 0.8 });
  const mFletch = new THREE.MeshStandardMaterial({ color: 0xe8503a, roughness: 0.7, side: THREE.DoubleSide });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.74, 5), mShaft); shaft.rotation.x = Math.PI / 2; g.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 5), mTip); tip.rotation.x = Math.PI / 2; tip.position.z = 0.43; g.add(tip);
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.14), mFletch); f1.position.z = -0.32; g.add(f1);
  const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.075, 0.14), mFletch); f2.position.z = -0.32; g.add(f2);
  return g;
}
function bowFire() {
  const origin = new THREE.Vector3(P.x + Math.cos(P.yaw) * 0.62, P.y + 1.55, P.z - Math.sin(P.yaw) * 0.62);
  const dir = new THREE.Vector3(CAM.look.x - CAM.pos.x, CAM.look.y - CAM.pos.y, CAM.look.z - CAM.pos.z).normalize();
  let assist = null;
  if (window.HUNT) {
    let bestAng = 0.15;
    for (const a of HUNT.herd) {
      if (a.state === 'dead') continue;
      const v = new THREE.Vector3(a.x - origin.x, a.y + a.sp.mid - origin.y, a.z - origin.z);
      const d = v.length(); if (d > 60 || d < 1.2) continue;
      const ang = dir.angleTo(v.normalize());
      if (ang < bestAng) { bestAng = ang; assist = { a, d }; }
    }
  }
  const SPEED = 60, GRAV = 3.6;
  let tFlight = 0;
  if (assist) {
    const a = assist.a, ty = a.y + a.sp.mid;
    dir.set(a.x - origin.x, ty - origin.y, a.z - origin.z).normalize();
    tFlight = assist.d / SPEED;
    dir.y += 0.5 * GRAV * tFlight / SPEED;    // 抛物线补偿
    dir.normalize();
  }
  const mesh = arrowMesh();
  mesh.position.copy(origin).addScaledVector(dir, 0.8);
  mesh.lookAt(mesh.position.clone().add(dir));
  W.scene.add(mesh);
  ARROWS.list.push({ mesh, pos: mesh.position.clone(), vel: dir.clone().multiplyScalar(SPEED), life: 0, stuck: 0, stuckY: 0 });
  SURV.stats.fired++;
  if (window.sfxWhoosh) sfxWhoosh();
}
function updateArrows(dt) {
  const L = ARROWS.list; if (!L.length) return;
  const tmp = new THREE.Vector3();
  for (let i = L.length - 1; i >= 0; i--) {
    const r = L[i];
    const drop = () => { if (r.mesh.parent) r.mesh.parent.remove(r.mesh); ARROWS.pool.push(r.mesh); L.splice(i, 1); };
    if (r.stuck > 0) {
      r.stuck -= dt;
      if (r.stuck <= 0) { drop(); continue; }
      if (Math.hypot(r.pos.x - P.x, r.pos.z - P.z) < 2.6 && Math.abs(r.pos.y - (P.y + 1)) < 3) {
        SURV.inv.arrows += 1; HUD.toast('🏹 捡回 1 支箭', '#9be6ff');
        if (window.sfxDing) sfxDing(880, 0.15);
        drop();
      }
      continue;
    }
    r.life += dt;
    r.vel.y -= 3.6 * dt;
    const steps = 2, h = dt / steps;
    let done = false;
    for (let s = 0; s < steps && !done; s++) {
      r.pos.addScaledVector(r.vel, h);
      // 猎物
      if (window.HUNT) {
        for (const a of HUNT.herd) {
          if (a.state === 'dead') continue;
          const dx = r.pos.x - a.x, dz = r.pos.z - a.z, hd = Math.hypot(dx, dz);
          if (hd < 0.62 + a.sp.big * 0.8 && r.pos.y > a.y - 0.05 && r.pos.y < a.y + a.sp.mid * 1.75 + 0.45) {
            SURV.stats.hits++;
            if (window.survGoal) survGoal('bowHit');
            huntHit(a, 2, false, 'bow');
            done = true; break;
          }
        }
        if (done) break;
      }
      // 大树
      const b = biomeOf(G.map), T = BIOME.trees[b];
      if (T) for (const t of T.list) {
        if (!t.alive) continue;
        if (r.pos.y > t.y && r.pos.y < t.y + t.top && Math.hypot(r.pos.x - t.x, r.pos.z - t.z) < t.r * 0.9) { done = true; break; }
      }
      if (done) break;
      // 地面
      const gy = terrainH(r.pos.x, r.pos.z);
      if (r.pos.y <= gy + 0.03) { r.pos.y = gy + 0.04; r.vel.set(0, 0, 0); r.stuck = 9; r.stuckY = 1; r.mesh.position.copy(r.pos); if (window.sfxThump) sfxThump(0.12); done = true; break; }
    }
    if (done && r.stuck > 0) continue;
    if (done || r.life > 5.5) { drop(); continue; }
    r.mesh.position.copy(r.pos);
    tmp.copy(r.pos).add(r.vel);
    r.mesh.lookAt(tmp);
  }
}

/* ---------------- 每帧更新 ---------------- */
function survUpdateHud() {
  const el = document.getElementById('survHud'); if (!el) return;
  const show = SURV.on && G.started && G.sport === 'foot';
  el.classList.toggle('hidden', !show);
  const dotEl = document.getElementById('aimDot'); if (dotEl) dotEl.classList.toggle('hidden', !(show && FW.aim));
  if (!show) return;
  const hpK = SURV.hp | 0;
  if (hpK !== SURV._hpKey) {
    SURV._hpKey = hpK;
    const hearts = document.getElementById('survHearts'); if (hearts) {
      const full = Math.round(SURV.hp / 2 * 2) / 2, n = Math.ceil(SURV.maxHp / 2);
      let html = '';
      for (let i = 0; i < n; i++) {
        const v = full - i * 1;
        html += `<span class="${v >= 1 ? 'full' : v >= 0.5 ? 'half' : 'empty'}">❤</span>`;
      }
      hearts.innerHTML = html;
    }
  }
  const hun = Math.round(SURV.hunger), sta = Math.round(SURV.stamina);
  const hk = hun + '|' + sta + '|' + (SURV.exhaust ? 1 : 0);
  if (hk !== SURV._hudKey) {
    SURV._hudKey = hk;
    const hf = document.getElementById('survHunFill'), sf = document.getElementById('survStaFill');
    if (hf) hf.style.width = hun + '%';
    if (sf) { sf.style.width = sta + '%'; sf.style.background = SURV.exhaust ? '#ff8a5c' : ''; }
  }
}
function updateSurvival(dt) {
  if (!G.started) { SURV.on = false; survUpdateHud(); return; }
  const b = biomeOf(G.map);
  const active = G.sport === 'foot' && b !== 'snow';
  SURV.on = active;
  if (!active) { FW.aim = false; survUpdateHud(); return; }
  if (SURV.mapId !== G.map) { SURV.mapId = G.map; survClearFires(); }
  SURV.hurtCd = Math.max(0, SURV.hurtCd - dt);
  SURV._eatCd = Math.max(0, SURV._eatCd - dt);

  // 饱食度
  const st = FW.state;
  const moving = st === 'ground' && Math.abs(FW.gSpd || 0) > 0.6;
  const sprinting = moving && Math.abs(FW.gSpd || 0) > 8.2;
  let drain = 0.055;
  if (sprinting) drain = 0.20; else if (moving) drain = 0.09; else if (st === 'swim' || st === 'climb') drain = 0.15;
  else if (st === 'ws' || st === 'pg') drain = 0.12; else if (st === 'mount') drain = 0.07;
  SURV.hunger = Math.max(0, SURV.hunger - drain * dt);

  // 体力（冲刺消耗）
  if (sprinting && st === 'ground') {
    SURV.stamina = Math.max(0, SURV.stamina - 13 * dt);
    SURV.sprintT = 0.7;
    if (SURV.stamina <= 0 && !SURV.exhaust) { SURV.exhaust = true; HUD.toast('⚡ 跑不动了！喘口气再冲刺', '#ff8a5c'); }
  } else {
    SURV.sprintT = Math.max(0, SURV.sprintT - dt);
    if (SURV.sprintT <= 0) SURV.stamina = Math.min(100, SURV.stamina + 20 * dt);
    if (SURV.exhaust && SURV.stamina >= 30) SURV.exhaust = false;
  }

  // 饿到 0 → 慢慢掉血
  if (SURV.hunger <= 0) {
    SURV.starveT += dt;
    if (SURV.starveT >= 5) { SURV.starveT = 0; survDamage(1, '🍖 饿得头晕…生命 -1（按 E 吃东西 / 去采浆果打猎吧）', false); }
  } else SURV.starveT = 0;

  // 火堆：火苗跳动 + 火边缓慢回血
  if (SURV.fires.length) {
    let near = false;
    for (const f of SURV.fires) {
      f.t += dt;
      const fl = 1 + Math.sin(f.t * 9.3) * 0.14 + Math.sin(f.t * 23.1) * 0.07;
      f.flame.scale.set(fl, 0.85 + fl * 0.3, fl); f.flame2.scale.set(fl, 0.8 + fl * 0.35, fl);
      if (Math.hypot(f.x - P.x, f.z - P.z) < 4.2) near = true;
    }
    if (near && SURV.hp < SURV.maxHp && SURV.hunger > 20) SURV.hp = Math.min(SURV.maxHp, SURV.hp + 0.7 * dt);
  }

  // 瞄准状态合法性
  if (FW.aim && (FW.state !== 'ground' && FW.state !== 'air')) FW.aim = false;

  survUpdateHud();
}

window.SURV = SURV;
window.SURV_RECIPES = SURV_RECIPES;
window.updateSurvival = updateSurvival;
window.updateArrows = updateArrows;
window.survDamage = survDamage;
window.survCanSprint = survCanSprint;
window.survOnTreeHit = survOnTreeHit;
window.survSwingGather = survSwingGather;
window.survOnKill = survOnKill;
window.survNearFire = survNearFire;
window.survCraft = survCraft;
window.survEat = survEat;
window.survQuickEat = survQuickEat;
window.survEquipWeapon = survEquipWeapon;
window.survClearFires = survClearFires;
window.renderSurvBag = renderSurvBag;
window.bowFire = bowFire;
window.survSetCamp = survSetCamp;