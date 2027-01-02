/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 00 核心工具 / 噪声 / 地形函数
 * 原创游戏，从零编写
 * ===================================================================== */
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (cur, tgt, lambda, dt) => cur + (tgt - cur) * (1 - Math.exp(-lambda * dt));
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const angDiff = (a, b) => wrapA(a - b);
const approach = (cur, tgt, step) => (cur < tgt ? Math.min(cur + step, tgt) : Math.max(cur - step, tgt));
const rnd = (a, b) => a + Math.random() * (b - a);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 确定性值噪声 ---------- */
function hash2(ix, iz) {
  let n = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
function fbm(x, z, oct = 4) {
  let s = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, z * f); n += amp; amp *= 0.5; f *= 2.03; }
  return s / n;
}

/* ---------- 世界常量 ---------- */
const WORLD = 1536;          // 半边长（米）
const LAKE = { x: -340, z: 1130, r: 112, y: 1.0 };   // 镜冰湖：可漂移的冰面（小镇西南平原）
function lakeF(x, z) {
  const d = Math.hypot(x - LAKE.x, z - LAKE.z);
  return 1 - smoothstep(LAKE.r - 10, LAKE.r + 26, d);
}
const SUMMIT = { x: -60, z: -620 };
const VILLAGE = { x: 120, z: 975 };
const GRAV = 9.81;
/* v3.10：三座新雪峰（可滑雪 · 直接从峰顶滑下）—— 落星峰 / 白鹿峰 / 望北峰
 *   bx/bz = 高斯隆起中心；x/z = 网格实测的峰顶（局部最高点，出生点即站这儿）；yaw = 实测最陡下坡朝向 */
const SNOW_PEAKS = [
  { name: '落星峰', bx: 920, bz: 700, amp: 250, sig: 300, x: 904, z: 324, yaw: -1.047 },
  { name: '白鹿峰', bx: -930, bz: 640, amp: 270, sig: 270, x: -923, z: 387, yaw: 1.484 },
  { name: '望北峰', bx: 60, bz: -1120, amp: 225, sig: 280, x: 68, z: -1088, yaw: -0.611 },
];
function peakBump(x, z, cx, cz, amp, sig) {
  const dx = x - cx, dz = z - cz;
  return amp * Math.exp(-(dx * dx + dz * dz) / (2 * sig * sig));
}

/* ---------- 地形高度函数（解析式，物理与网格共用） ---------- */
function terrainH_snow(x, z) {
  const t = clamp((1000 - z) / 1650, 0, 1);              // 0=山脚 1=山顶
  let h = 640 * Math.pow(t, 1.28);
  // 主峰
  h += 115 * Math.exp(-((x + 60) * (x + 60) + (z + 620) * (z + 620)) / (2 * 400 * 400));
  // 东山 / 西山 两座副峰
  h += 155 * Math.exp(-((x - 780) * (x - 780) + (z + 240) * (z + 240)) / (2 * 320 * 320));
  h += 135 * Math.exp(-((x + 800) * (x + 800) + (z + 120) * (z + 120)) / (2 * 310 * 310));
  // v3.10：三座新雪峰（落星峰 / 白鹿峰 / 望北峰），峰顶平缓可站、四周 27° 左右长坡一路滑到山脚
  for (let i = 0; i < SNOW_PEAKS.length; i++) { const pk = SNOW_PEAKS[i]; h += peakBump(x, z, pk.bx, pk.bz, pk.amp, pk.sig); }
  // 山脊 / 碗状雪谷
  const m = smoothstep(0.03, 0.42, t);
  const n1 = fbm(x * 0.0011 + 11.3, z * 0.0011 - 4.7, 4);          // 0..1
  const rid = 1 - Math.abs(2 * fbm(x * 0.0019 - 7.1, z * 0.0019 + 2.9, 3) - 1); // 0..1
  h += (n1 - 0.5) * 135 * m + (rid - 0.55) * 78 * m;
  // 中尺度雪包（让地形更"可玩"）
  h += (fbm(x * 0.006 + 3.3, z * 0.006 + 8.1, 3) - 0.5) * 22 * m;
  // 山脚小镇整平
  const dV = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  const vf = 1 - smoothstep(90, 290, dV);
  h = lerp(h, 7, vf * 0.97);
  // 镜冰湖：把这一片压成平坦冰盆，四周自然形成滑入的碗沿
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  const lf = 1 - smoothstep(LAKE.r - 6, LAKE.r + 150, dl);
  h = lerp(h, LAKE.y, lf);
  // 滑翔伞降落草坪：靶圈一带整平成一块平缓草甸（周围保留碗沿，落点好判断）
  const dG = Math.hypot(x - 250, z - 610);
  if (dG < 125) {
    const gf = 1 - smoothstep(46, 125, dG);
    h = lerp(h, 140 + (x - 250) * 0.03 - (z - 610) * 0.02, gf);
  }
  // 世界边缘外：收拢
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 1486) h = lerp(h, 16, smoothstep(1486, 1528, edge));   // v3.10：衔接带收窄到最外 50 m（v3.7 的 160 m 平环从地面看像一圈突兀的浅蓝"墙"），三图边界仍等高无缝
  return h;
}
/* 地形分发：草原 / 森林 / 雪山（其余模式共用雪山地形） */
function terrainH(x, z) {
  if (G.map === 'grass') return terrainH_grass(x, z);
  if (G.map === 'forest') return terrainH_forest(x, z);
  return terrainH_snow(x, z);
}
function terrainGrad(x, z) {
  const e = 1.6;
  return [
    (terrainH(x + e, z) - terrainH(x - e, z)) / (2 * e),
    (terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e),
  ];
}
function terrainNormal(x, z) {
  const e = 1.6;
  const gx = (terrainH(x + e, z) - terrainH(x - e, z)) / (2 * e);
  const gz = (terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e);
  const l = Math.hypot(gx, 1, gz);
  return [-gx / l, 1 / l, -gz / l];
}

/* ---------- 雪道（用于压雪上色、避树、任务） ---------- */
const TRAILS = [
  { name: '云顶大道', color: '#43d17a', pts: [[-30, -640], [0, -450], [55, -250], [100, 0], [122, 300], [122, 650], [120, 925]] },
  { name: '云海道', color: '#3f9bf0', pts: [[-70, -600], [-250, -420], [-420, -200], [-380, 60], [-230, 300], [-70, 560], [50, 850], [110, 950]] },
  { name: '松林道', color: '#3f9bf0', pts: [[10, -620], [185, -480], [365, -320], [520, -120], [480, 120], [345, 360], [245, 620], [150, 900]] },
  { name: '黑钻陡坡', color: '#1b1f27', pts: [[-55, -560], [-95, -420], [-155, -260], [-60, -80], [45, 120], [92, 400], [118, 800]] },
  { name: '东山道', color: '#43d17a', pts: [[705, -230], [565, -60], [430, 180], [330, 420], [225, 700], [140, 930]] },
  { name: '西山雪沟', color: '#3f9bf0', pts: [[-760, -110], [-580, 60], [-430, 250], [-280, 480], [-60, 720], [80, 920]] },
];
function distToSeg(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / l2;
  t = clamp(t, 0, 1);
  const qx = a[0] + dx * t, qz = a[1] + dz * t;
  return Math.hypot(px - qx, pz - qz);
}
function trailDist(x, z) {
  let best = 1e9, bi = -1;
  for (let i = 0; i < TRAILS.length; i++) {
    const p = TRAILS[i].pts;
    for (let j = 0; j < p.length - 1; j++) {
      const d = distToSeg(x, z, p[j], p[j + 1]);
      if (d < best) { best = d; bi = i; }
    }
  }
  return { d: best, i: bi };
}

/* ---------- 雪具 / 载具 参数 ---------- */
const RIDE_ORDER = ['ski', 'board', 'sled', 'skate', 'moto', 'tube'];
const RIDES = {
  ski: {
    name: '双板', emoji: '⛷', desc: '高速刻滑，转弯最利落',
    maxSpeed: 48, turnRate: 2.55, grip: 11.0, gravityScale: 1.02, drag0: 0.020, drag1: 0.0022, brake: 10.5,
    carveSlow: 0.012, jumpV: 6.4, chargeV: 4.6, boost: 1.0, accel: 3.2, airCtrl: 1.0, radius: 0.9,
  },
  board: {
    name: '单板', emoji: '🏂', desc: '侧身换刃，花式手感最好',
    maxSpeed: 42, turnRate: 2.15, grip: 7.6, gravityScale: 1.0, drag0: 0.022, drag1: 0.0024, brake: 11.5,
    carveSlow: 0.014, jumpV: 6.1, chargeV: 4.4, boost: 1.0, accel: 2.2, airCtrl: 1.15, radius: 0.9,
  },
  sled: {
    name: '雪橇', emoji: '🛷', desc: '直线狂飙，转弯全靠胆量',
    maxSpeed: 58, turnRate: 1.25, grip: 4.0, gravityScale: 1.10, drag0: 0.014, drag1: 0.0018, brake: 8.0,
    carveSlow: 0.004, jumpV: 4.2, chargeV: 2.0, boost: 1.0, accel: 1.2, airCtrl: 0.6, radius: 1.05, stick: 1.45,
  },
  skate: {
    name: '滑板', emoji: '🛹', desc: '蹬雪加速，飘移 Ollie 翻板',
    maxSpeed: 38, turnRate: 2.35, grip: 5.8, gravityScale: 1.0, drag0: 0.028, drag1: 0.0026, brake: 12.0,
    carveSlow: 0.010, jumpV: 5.8, chargeV: 4.2, boost: 1.05, accel: 4.8, airCtrl: 1.1, radius: 0.85,
  },
  moto: {
    name: '雪地摩托', emoji: '🏍', desc: '有油门就不怕平路，爬坡神器 · 极速 250 km/h',
    maxSpeed: 69.5, turnRate: 1.7, grip: 8.5, gravityScale: 1.0, drag0: 0.018, drag1: 0.0020, brake: 12.0,
    carveSlow: 0.004, jumpV: 5.0, chargeV: 2.2, boost: 1.0, accel: 9.5, airCtrl: 0.8, radius: 1.2, engine: true, stick: 1.75,
  },
  tube: {
    name: '雪圈', emoji: '🛟', desc: '充气雪圈，原地打转、漂移最丝滑',
    maxSpeed: 52, turnRate: 2.2, grip: 2.6, gravityScale: 1.12, drag0: 0.016, drag1: 0.0019, brake: 7.2,
    carveSlow: 0.002, jumpV: 4.0, chargeV: 1.8, boost: 1.0, accel: 1.1, airCtrl: 0.55, radius: 1.0,
  },
};
const OUTFITS = [
  { jacket: 0xff5a36, pants: 0x1c2a4a, helmet: 0xf2f4f8, board: 0xffd23f },
  { jacket: 0x22c3a6, pants: 0x22262e, helmet: 0xf6f6f6, board: 0xff7b54 },
  { jacket: 0x8a5cf6, pants: 0x2b2140, helmet: 0xffe066, board: 0x33d1ff },
  { jacket: 0x2f7df6, pants: 0xe9edf5, helmet: 0x1b1f27, board: 0xff4d6d },
  { jacket: 0xffd23f, pants: 0x3a2f22, helmet: 0xff5a36, board: 0x7b5cff },
];

/* ---------- 全局运行时状态 ---------- */
const G = {
  started: false, paused: false,
  time: 0, dt: 0,
  ride: 'ski', outfit: 0,
  quality: 'auto',      // auto | 2k | 1.5k | low
  maxFPS: 0,            // 0=不限
  fg: { on: false, mul: 2 },   // 帧生成：on 开关 / mul 2× 或 3×（两个真帧之间插几帧）
  showFPS: true,
  anime: true,          // v3.9：动漫渲染（深度描边 + 赛璐璐色阶 + 暖亮冷暗调色）
  timeOfDay: 1,         // 0清晨 1正午 2黄昏 3极光夜
  weather: 1,           // 0晴 1小雪 2大雪
  soundOn: true,
  score: 0, combo: 0, comboTimer: 0,
  mission: null,
  map: 'snow', sport: 'snow',   // map: snow | climb | wingsuit
  best: {},
  spawnAt: 0,           // 0 山顶 1 公园 2 山脚
};
const KEYS = Object.create(null);
const TOUCH = { left: 0, right: 0, jump: false, brake: false, tuck: false, grab: false, boost: false, spin: 0, flip: 0, trick: false };
let IS_TOUCH = false;