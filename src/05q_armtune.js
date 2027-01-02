/* =====================================================================
 * XTREME v3.6 — ARM 芯片 & 手机专版优化（05q_armtune）
 *   · 探测 GPU：Mali / Immortalis / Adreno / Xclipse / PowerVR / Apple GPU（ARM 系芯片的 GPU）
 *   · 读取安卓壳 SnowRushNative.deviceInfo()：SoC / 核心数 / 内存 / 低内存标记 / 刷新率 / ABI
 *   · 给「自动」画质算出手机档位（高 / 中 / 省）：
 *       像素比上限与像素宽度上限、草丛格数 / 每格密度 / 基础密度、阴影隔帧刷新、
 *       PCF 类型（硬/软）、FXAA 开关、泛光模糊轮数、各向异性过滤
 *   · 桌面浏览器 / 软件渲染（SwiftShader、llvmpipe）不启用，行为与之前一致
 * ===================================================================== */
const ARM_TUNE = {
  ready: false, mobile: false, enabled: false, software: false, native: false,
  gpu: '', gpuVendor: 'unknown', gpuLabel: '', gpuTier: 1,
  soc: '', model: '', arch: '', cores: 0, ramGB: 0, lowRam: false, hz: 0,
  tier: '', tierN: 1, tierLabel: '', summary: '', settings: null, _sf: 0,
};
window.ARM_TUNE = ARM_TUNE;

/* 三档手机配置：高（旗舰）/ 中（主流）/ 省（入门、老机） */
const ARM_TIERS = {
  high: { label: '高', prCap: 1.75, widthCap: 1920, shadow: 1024, grassBase: 1.00, grassGrid: 3, grassPer: 250, shadowEvery: 1, fxaa: true,  bloomIters: 2, pcfSoft: true,  aniso: 8 },
  mid:  { label: '中', prCap: 1.50, widthCap: 1680, shadow: 1024, grassBase: 0.70, grassGrid: 2, grassPer: 200, shadowEvery: 2, fxaa: true, bloomIters: 1, pcfSoft: false, aniso: 4 },
  low:  { label: '省', prCap: 1.25, widthCap: 1440, shadow: 1024, grassBase: 0.45, grassGrid: 2, grassPer: 120, shadowEvery: 3, fxaa: true, bloomIters: 1, pcfSoft: false, aniso: 2 },
};
window.ARM_TIERS = ARM_TIERS;

/* 按 GPU 名字给 ARM 系芯片分档：0 省 / 1 中 / 2 高；软件渲染单独标记 */
function armClassifyGpu(str) {
  const s = String(str || '').toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|swangle|basic render|software/.test(s)) return { vendor: 'software', tier: 0, label: '软件渲染' };
  if (/immortalis/.test(s)) {
    const m = s.match(/immortalis[^0-9]*(\d{3})/);
    return { vendor: 'arm-mali', tier: 2, label: 'Immortalis' + (m ? '-G' + m[1] : '') };
  }
  if (/mali-t\d/.test(s)) return { vendor: 'arm-mali', tier: 0, label: 'Mali-T（老架构）' };
  let m = s.match(/mali[^a-z0-9]*(?:g)?(\d{2,3})/);
  if (m) {
    const n = +m[1];
    const t = n >= 700 ? 2 : (n >= 600 || (n >= 70 && n < 100)) ? 1 : 0;
    return { vendor: 'arm-mali', tier: t, label: (n >= 100 ? 'Mali-' : 'Mali-G') + n };
  }
  m = s.match(/adreno[^0-9]*(\d{3}[a-z]?)/);
  if (m) {
    const n = parseInt(m[1], 10);
    const t = n >= 700 ? 2 : n >= 600 ? 1 : 0;
    return { vendor: 'qualcomm-adreno', tier: t, label: 'Adreno ' + m[1].toUpperCase() };
  }
  m = s.match(/xclipse[^0-9]*(\d{3})/);
  if (m) return { vendor: 'samsung-xclipse', tier: 2, label: 'Xclipse ' + m[1] };
  if (/apple/.test(s)) return { vendor: 'apple', tier: 2, label: 'Apple GPU' };   // v3.10.1：iOS 常报 "Apple GPU" / "Apple A18 Pro GPU" / "Apple M4"，统一按苹果 GPU 认（高档）
  if (/powervr/.test(s)) return { vendor: 'imagination-powervr', tier: /dxt|gt7[2-9]|gx6/.test(s) ? 1 : 0, label: 'PowerVR' };
  if (/geforce|rtx|radeon|\bintel\b|arc a|nvidia|amd/.test(s)) return { vendor: 'desktop', tier: 2, label: 'PC GPU' };
  return { vendor: 'unknown', tier: 1, label: '' };
}
window.armClassifyGpu = armClassifyGpu;

/* CPU / 内存分档：低内存小机器 0，普通 1，8 核 + 大内存 2 */
function armDeviceTier(o) {
  const cores = o.cores || 0, ramGB = o.ramGB || 0;
  if (o.lowRam) return 0;
  if (cores > 0 && cores <= 4) return 0;
  if (ramGB > 0 && ramGB < 3.5) return 0;
  if (ramGB > 0 && ramGB < 6) return 1;
  if (cores > 0 && cores <= 6) return 1;
  if (cores >= 8 && (ramGB <= 0 || ramGB >= 6)) return 2;
  return 1;
}
window.armDeviceTier = armDeviceTier;

/* 用一张临时 WebGL 上下文读 GPU 名字（拿完立刻释放，不占显存） */
function armProbeGpu() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return String(r || '');
  } catch (e) { return ''; }
}

/* 启动时调用一次：汇总设备信息 → 分档 → 套用 */
function armTuneBoot() {
  const ov = window.__ARM_TUNE_OVERRIDE__ || {};
  let dev = {};
  try {
    if (window.SnowRushNative && window.SnowRushNative.deviceInfo) {
      dev = JSON.parse(window.SnowRushNative.deviceInfo() || '{}') || {};
    }
  } catch (e) { dev = {}; }
  const ua = navigator.userAgent || '';
  ARM_TUNE.mobile = ov.mobile !== undefined ? !!ov.mobile
    : (!!dev.native || (navigator.maxTouchPoints || 0) > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || !!(navigator.userAgentData && navigator.userAgentData.mobile));
  ARM_TUNE.native = !!dev.native;
  ARM_TUNE.model = dev.model || '';
  ARM_TUNE.soc = dev.soc || dev.hardware || '';
  ARM_TUNE.arch = dev.abi || (dev.abis && dev.abis[0]) || '';
  ARM_TUNE.hz = dev.hz || 0;
  ARM_TUNE.lowRam = ov.lowRam !== undefined ? !!ov.lowRam : !!dev.lowRam;
  ARM_TUNE.cores = ov.cores || dev.cores || navigator.hardwareConcurrency || 0;
  ARM_TUNE.ramGB = ov.ramGB || (dev.ramMB ? +(dev.ramMB / 1024).toFixed(1) : (navigator.deviceMemory || 0));

  const gpu = ov.gpu || ARM_TUNE.gpu || armProbeGpu();
  ARM_TUNE.gpu = gpu;
  let cls = armClassifyGpu(gpu);
  // v3.10.1：iPhone / iPad（含 iPadOS 桌面版 UA）即使读不到 GPU 名，也按 Apple GPU 高档处理
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  if (isIOS && (cls.vendor === 'unknown' || cls.vendor === 'apple')) cls = { vendor: 'apple', tier: 2, label: 'Apple GPU' };
  ARM_TUNE.isIOS = isIOS;
  ARM_TUNE.gpuVendor = cls.vendor;
  ARM_TUNE.gpuTier = cls.tier;
  ARM_TUNE.gpuLabel = cls.label || String(gpu).slice(0, 48);
  ARM_TUNE.software = cls.vendor === 'software';
  ARM_TUNE.ready = true;

  if (!ARM_TUNE.mobile || ARM_TUNE.software) {
    ARM_TUNE.enabled = false; ARM_TUNE.settings = null; ARM_TUNE.tier = ''; ARM_TUNE.tierLabel = ''; ARM_TUNE.summary = '';
    return ARM_TUNE;
  }
  let devTier = armDeviceTier({ cores: ARM_TUNE.cores, ramGB: ARM_TUNE.ramGB, lowRam: ARM_TUNE.lowRam });
  // v3.10.1：Apple GPU（iPhone / iPad）直接按高档——iOS 的 navigator.hardwareConcurrency 只报性能核数（常是 4 或 6），
  // 以前被当成了"4 核入门机 / 6 核主流机"，iPhone 16 Pro 都被压到"省/中"档
  if (cls.vendor === 'apple' && !ARM_TUNE.lowRam) devTier = 2;
  // v3.10.1：旗舰 GPU + 8 核以上直接给高档（安卓 Chrome 的 deviceMemory 常只报 4GB，不能因此把 Adreno 7xx 旗舰压成中档）
  if (cls.vendor !== 'desktop' && cls.vendor !== 'unknown' && cls.tier === 2 && ARM_TUNE.cores >= 8 && !ARM_TUNE.lowRam) devTier = 2;
  const gpuTier = (cls.vendor === 'desktop' || cls.vendor === 'unknown') ? 1 : cls.tier;
  const n = clamp(Math.min(gpuTier, devTier), 0, 2);
  ARM_TUNE.tierN = n;
  ARM_TUNE.tier = n >= 2 ? 'high' : n === 1 ? 'mid' : 'low';
  ARM_TUNE.settings = Object.assign({}, ARM_TIERS[ARM_TUNE.tier]);
  ARM_TUNE.tierLabel = ARM_TUNE.settings.label;
  ARM_TUNE.enabled = true;
  ARM_TUNE.summary = (ARM_TUNE.gpuLabel || 'GPU') + (ARM_TUNE.cores ? ' · ' + ARM_TUNE.cores + '核' : '')
    + (ARM_TUNE.ramGB ? ' · ' + Math.round(ARM_TUNE.ramGB) + 'GB' : '') + ' → ' + ARM_TUNE.tierLabel + '档'
    + (ARM_TUNE.arch ? ' · ' + ARM_TUNE.arch : '');
  armTuneApply();
  return ARM_TUNE;
}
window.armTuneBoot = armTuneBoot;

/* 把档位应用到各子系统（画质档 / 性能守护 / 阴影 / 后处理） */
function armTuneApply() {
  if (window.armTuneOnRenderer && window.W && W.renderer) armTuneOnRenderer(W.renderer);
  if (window.onQualityChanged) onQualityChanged();
  else if (window.perfApply) perfApply();
  if (window.armTunePostParams) armTunePostParams();
  if (window.applyShadowQuality) applyShadowQuality();
  if (window.applyResolution) applyResolution();
}
window.armTuneApply = armTuneApply;

/* 测试 / 调试用：强制指定 GPU、核心数、内存等，重新分档并立即生效 */
window.armTuneSimulate = function (opts) {
  window.__ARM_TUNE_OVERRIDE__ = Object.assign({}, window.__ARM_TUNE_OVERRIDE__ || {}, opts || {});
  ARM_TUNE._sf = 0;
  armTuneBoot();
  return {
    enabled: ARM_TUNE.enabled, tier: ARM_TUNE.tier, tierLabel: ARM_TUNE.tierLabel,
    vendor: ARM_TUNE.gpuVendor, summary: ARM_TUNE.summary,
    settings: ARM_TUNE.settings ? Object.assign({}, ARM_TUNE.settings) : null,
  };
};

/* initWorld 建好 renderer 后调用：选出阴影过滤方式（软/硬 PCF）；运行中切档也会重编译受光材质 */
window.armTuneOnRenderer = function (renderer) {
  if (!ARM_TUNE.enabled || !ARM_TUNE.settings) return;
  try {
    const want = ARM_TUNE.settings.pcfSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (renderer.shadowMap.type === want) return;
    renderer.shadowMap.type = want;
    if (typeof W !== 'undefined' && W && W.scene && W.scene.traverse) {
      W.scene.traverse(o => { if (o && o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m) m.needsUpdate = true; } });
    }
  } catch (e) { }
};

/* 后处理参数：只在「自动」画质 + ARM 优化开启时生效；手动档位照旧全开 FXAA / 两轮泛光 */
window.armTunePostParams = function () {
  if (typeof POST === 'undefined' || !POST.ok) return;
  const on = (typeof G !== 'undefined' && G.quality === 'auto') && ARM_TUNE.enabled && ARM_TUNE.settings;
  POST.useFxaa = on ? !!ARM_TUNE.settings.fxaa : true;
  POST.bloomIters = on ? (ARM_TUNE.settings.bloomIters || 2) : 2;
};

/* 阴影隔帧刷新：省（3 帧一更）→ 中（2 帧一更）→ 高（每帧） */
window.armShadowTick = function () {
  if (typeof W === 'undefined' || !W.renderer) return;
  const s = ARM_TUNE.enabled ? ARM_TUNE.settings : null;
  const every = s ? (s.shadowEvery | 0) : 1;
  const sm = W.renderer.shadowMap;
  if (every <= 1) { sm.autoUpdate = true; return; }
  sm.autoUpdate = false;
  sm.needsUpdate = ((ARM_TUNE._sf++ % every) === 0);
};
window.armShadowReset = function () { ARM_TUNE._sf = 0; };

/* 各向异性过滤上限：高 8 / 中 4 / 省 2；未启用时用原值 */
window.armAnisoCap = function (def) {
  if (ARM_TUNE.enabled && ARM_TUNE.settings) return ARM_TUNE.settings.aniso;
  return def;
};
