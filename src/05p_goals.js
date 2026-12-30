/* =====================================================================
 * 极限运动模拟器 XTREME — 05p 生存目标 / 成就（v3.5）
 *   · 第一次砍树、割草、造箭、造弓、猎到猎物、射中猎物、生火、烤肉、做鱼竿、钓鱼、营地过夜
 *   · 每达成一个：加分 + 弹提示 + 背包「生存目标」打勾
 * ===================================================================== */

const SURV_GOALS = [
  { id: 'firstTree', name: '砍倒第一棵树', desc: '对着大树挥砍，砍倒它', score: 150 },
  { id: 'fiber', name: '割草采纤维', desc: '对着草地挥砍割草', score: 80 },
  { id: 'craftArrow', name: '做出箭矢', desc: '背包合成「箭矢 ×4」', score: 100 },
  { id: 'craftBow', name: '做出木弓', desc: '背包合成「木弓」', score: 150 },
  { id: 'firstKill', name: '猎到第一只猎物', desc: '挥砍 / 射箭 / 开车撞倒一只猎物', score: 200 },
  { id: 'bowHit', name: '弯弓射中猎物', desc: '用木弓射中一只猎物', score: 150 },
  { id: 'fire', name: '生起第一堆火', desc: '背包合成「火堆」', score: 100 },
  { id: 'cook', name: '第一顿熟食', desc: '在火堆旁把生肉 / 生鱼烤熟', score: 120 },
  { id: 'fishRod', name: '做好鱼竿', desc: '背包合成「鱼竿」', score: 120 },
  { id: 'fish', name: '钓到第一条鱼', desc: '湖边抛竿，咬钩时及时收竿', score: 200 },
  { id: 'sleep', name: '在营地过夜', desc: '黄昏 / 夜晚在火堆旁按 F 睡到清晨', score: 150 },
];
const SURV_GOAL_STATE = { done: {} };

function survGoalDoneCount() { return Object.keys(SURV_GOAL_STATE.done).length; }
function survGoal(id) {
  const g = SURV_GOALS.find(x => x.id === id); if (!g) return false;
  if (SURV_GOAL_STATE.done[id]) return false;
  SURV_GOAL_STATE.done[id] = true;
  G.score = (G.score || 0) + g.score;
  const n = survGoalDoneCount();
  HUD.toast(`🏆 达成目标：${g.name} · +${g.score} 分（${n}/${SURV_GOALS.length}）`, '#ffd23f');
  if (window.sfxDing) sfxDing(980, 0.4);
  if (window.SURV) SURV.stats.goals = n;
  return true;
}
function renderSurvGoals(mkRow) {
  const n = survGoalDoneCount();
  const undone = SURV_GOALS.filter(g => !SURV_GOAL_STATE.done[g.id]);
  let txt = `已完成 ${n}/${SURV_GOALS.length}`;
  if (undone.length) txt += ' · 下一个：' + undone.slice(0, 3).map(g => `○ ${g.name}（${g.score} 分）`).join(' · ');
  else txt = `全部 ${SURV_GOALS.length} 个目标都完成了！你就是这片草原的主人 🎉`;
  mkRow('🏆', '生存目标', txt, []);
}

window.SURV_GOALS = SURV_GOALS;
window.SURV_GOAL_STATE = SURV_GOAL_STATE;
window.survGoal = survGoal;
window.renderSurvGoals = renderSurvGoals;
