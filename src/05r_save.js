/* =====================================================================
 * 极限运动模拟器 XTREME — 05r 存档系统 v2（v3.6.0 build24）
 *   · 旧版散落在 localStorage 的 v1 键 → 自动迁移进统一存档 snowrush_save_v2（旧键保持只读兼容）
 *   · 生存背包 / 武器 / 生存目标 / 营地在游戏进行中每 4 秒自动存盘，切后台/关页面再存一次
 *   · 高级选项里可「导出 / 导入」存档 JSON（导出文件也能把 v1 旧存档导入并自动迁移）
 * ===================================================================== */
const SAVE_VERSION = 2;
const SAVE_KEY = 'snowrush_save_v2';
const SAVE_V1_KEYS = ['snowrush_best_v1', 'snowrush_qual_v1', 'snowrush_fg_v1', 'snowrush_guard_v1', 'xtreme_mp_v1', 'snowrush_anime_v1'];
const SAVE = { last: '' };

function saveRead() {
  try { const o = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (o && o.ver === SAVE_VERSION && typeof o === 'object') return o; } catch (e) { }
  return null;
}
function saveMigrateV1() {
  // 旧版 v1：设置项散落在 5 个键里（旧代码继续直接读这些键，不破坏老版本回退兼容）
  let any = false;
  for (const k of SAVE_V1_KEYS) { try { if (localStorage.getItem(k) !== null) { any = true; break; } } catch (e) { } }
  return { ver: SAVE_VERSION, boot: Date.now(), migratedFrom: any ? 1 : 0, surv: null };
}
function saveSurvSnap() {
  try {
    return {
      inv: Object.assign({}, SURV.inv), hasBow: !!SURV.hasBow, hasRod: !!SURV.hasRod,
      weapon: (typeof FW !== 'undefined' && FW.weapon) || 'sword',
      goals: (typeof SURV_GOAL_STATE !== 'undefined' && SURV_GOAL_STATE.done) ? Object.assign({}, SURV_GOAL_STATE.done) : {},
      camp: SURV.camp ? { x: SURV.camp.x, z: SURV.camp.z, map: SURV.camp.map } : null,
      map: (typeof G !== 'undefined' && G.map) || 'snow',
    };
  } catch (e) { return null; }
}
function saveApplySurv(s) {
  if (!s || typeof s !== 'object') return;
  try {
    if (s.inv) for (const k of Object.keys(SURV.inv)) if (typeof s.inv[k] === 'number' && isFinite(s.inv[k])) SURV.inv[k] = Math.max(0, Math.floor(s.inv[k]));
    SURV.hasBow = !!s.hasBow; SURV.hasRod = !!s.hasRod;
    if (s.weapon && typeof FW !== 'undefined') { FW.weapon = String(s.weapon); FW.inv.sword = FW.inv.sword || true; if (window.footRefreshWeaponScale) footRefreshWeaponScale(); }
    if (s.goals && typeof SURV_GOAL_STATE !== 'undefined') { for (const k of Object.keys(SURV_GOAL_STATE.done)) delete SURV_GOAL_STATE.done[k]; Object.assign(SURV_GOAL_STATE.done, s.goals); }
    if (s.camp && typeof s.camp.x === 'number') SURV.camp = { x: s.camp.x, z: s.camp.z, map: s.camp.map || 'grass' };
  } catch (e) { }
}
function saveWrite() {
  try {
    const cur = saveRead() || saveMigrateV1();
    cur.ver = SAVE_VERSION; cur.surv = saveSurvSnap(); cur.savedAt = Date.now();
    const str = JSON.stringify(cur);
    if (str !== SAVE.last) { localStorage.setItem(SAVE_KEY, str); SAVE.last = str; }
  } catch (e) { }
}
function saveBoot() {
  try {
    let cur = saveRead();
    if (!cur) { cur = saveMigrateV1(); localStorage.setItem(SAVE_KEY, JSON.stringify(cur)); }
    if (cur.surv) saveApplySurv(cur.surv);
  } catch (e) { }
}
function saveExportStr() {
  const save = saveRead() || saveMigrateV1();
  save.surv = saveSurvSnap(); save.savedAt = Date.now();
  const settings = {};
  for (const k of SAVE_V1_KEYS) { try { const v = localStorage.getItem(k); if (v !== null) settings[k] = v; } catch (e) { } }
  return JSON.stringify({ app: 'XTREME', exportVer: 2, at: new Date().toISOString(), save, settings }, null, 1);
}
function saveImportStr(txt) {
  let o; try { o = JSON.parse(String(txt)); } catch (e) { return { ok: false, msg: '不是有效的 JSON 文件' }; }
  if (!o || typeof o !== 'object') return { ok: false, msg: '存档内容不对' };
  let save = (o.save && typeof o.save === 'object') ? o.save : o;
  let settings = (o.settings && typeof o.settings === 'object') ? o.settings : null;
  if (!save.ver || save.ver < 2) {
    // v1 旧存档：扁平键值（snowrush_* 键）或旧导出的散落结构 → 迁移成 v2
    const legacy = {};
    for (const k of SAVE_V1_KEYS) if (save[k] !== undefined && typeof save[k] !== 'object') legacy[k] = String(save[k]);
    if (!settings) settings = legacy;
    save = { ver: SAVE_VERSION, boot: Date.now(), migratedFrom: 1, surv: (save.surv && typeof save.surv === 'object') ? save.surv : null, savedAt: Date.now() };
  }
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    if (settings) for (const k of SAVE_V1_KEYS) { if (settings[k] !== undefined && typeof settings[k] !== 'object') localStorage.setItem(k, String(settings[k])); }
  } catch (e) { return { ok: false, msg: '写入存档失败：' + e.message }; }
  return { ok: true, msg: '存档已导入，即将重新载入…' };
}
window.saveRead = saveRead; window.saveWrite = saveWrite; window.saveBoot = saveBoot;
window.saveExportStr = saveExportStr; window.saveImportStr = saveImportStr; window.saveSurvSnap = saveSurvSnap;
window.SAVE_KEY = SAVE_KEY;

/* 启动读档 + 游戏进行中每 4 秒自动存盘 + 切后台 / 关页面时再存一次 */
try { saveBoot(); } catch (e) { }
setInterval(() => { try { if (window.G && G.started) saveWrite(); } catch (e) { } }, 4000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { saveWrite(); } catch (e) { } } });
window.addEventListener('pagehide', () => { try { saveWrite(); } catch (e) { } });
