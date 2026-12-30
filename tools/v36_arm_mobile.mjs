// v3.6 ARM 芯片 / 手机专版优化 自测
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const ARGS = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'];
const URL = 'file://' + ROOT + '/dist/index.html';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ARGS });
const errs = [];
const hook = (pg, tag) => {
  pg.on('pageerror', e => errs.push(tag + ' PAGEERROR: ' + String(e).slice(0, 300)));
  pg.on('console', m => { if (m.type() === 'error') errs.push(tag + ' console: ' + m.text().slice(0, 200)); });
};
const out = {};
// 无头容器 hardwareConcurrency 很小，会触发「弱机 → 低配极简」；测试里显式存 auto 档（真实手机 8 核不会）
const initAuto = () => { try { localStorage.setItem('snowrush_qual_v1', 'auto'); } catch (e) { } };


// ---------- A) 手机模拟（SwiftShader 软件渲染）：识别为软件渲染 → 不启用 ARM 档，沿用 v3.5 手机保守档 ----------
{
  const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true });
  await ctx.addInitScript(initAuto);
  const pg = await ctx.newPage(); hook(pg, 'A');
  await pg.goto(URL, { waitUntil: 'load', timeout: 180000 });
  await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
  out.softwareFallback = await pg.evaluate(() => {
    const q = qualityProfile();
    return { mobile: ARM_TUNE.mobile, software: ARM_TUNE.software, enabled: ARM_TUNE.enabled, shadow: q.shadow, name: q.name, pr: +q.pr.toFixed(2) };
  });

  // GPU 名字分档单测
  out.classify = await pg.evaluate(() => {
    const cases = ['Mali-G720 MC12', 'Mali-G78 MP14', 'Mali-G57 MC2', 'Mali-G52', 'Mali-G610 MC6', 'Mali-400 MP2', 'Mali-T860',
      'Immortalis-G925 MC12', 'Adreno (TM) 830', 'Adreno (TM) 750', 'Adreno (TM) 642L', 'Adreno (TM) 610', 'Adreno (TM) 505',
      'Xclipse 940', 'Apple GPU', 'PowerVR GE8320', 'ANGLE (NVIDIA GeForce RTX 4070 Direct3D11)', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))'];
    return cases.map(c => { const r = armClassifyGpu(c); return c.slice(0, 28) + ' => ' + r.vendor + '/' + r.tier + '/' + r.label; });
  });

  // 三档模拟 + 画质 / 后处理 / 阴影隔帧
  out.tiers = await pg.evaluate(() => {
    const snap = () => {
      const q = qualityProfile();
      return {
        enabled: ARM_TUNE.enabled, tier: ARM_TUNE.tier, title: q.name, shadow: q.shadow,
        pr: +RES.pr.toFixed(2), pcf: W.renderer.shadowMap.type, fxaa: POST.useFxaa, iters: POST.bloomIters,
        aniso: armAnisoCap(8), every: ARM_TUNE.settings && ARM_TUNE.settings.shadowEvery, shadowSize: W.sun.shadow.mapSize.x,
      };
    };
    const r = {};
    r.high = armTuneSimulate({ gpu: 'Mali-G720 MC12', cores: 8, ramGB: 12 }); r.highSnap = snap();
    const ticksHigh = []; for (let i = 0; i < 3; i++) { armShadowTick(); ticksHigh.push(W.renderer.shadowMap.autoUpdate); }
    r.ticksHigh = ticksHigh;

    armTuneSimulate({ gpu: 'Mali-G52 MC2', cores: 8, ramGB: 4 });
    r.low = { tier: ARM_TUNE.tier, title: qualityProfile().name }; r.lowSnap = snap();
    const ticksLow = []; for (let i = 0; i < 4; i++) ticksLow.push(armShadowTick());   // 返回 undefined → 用 needsUpdate 读
    armShadowReset();
    const seqLow = []; for (let i = 0; i < 4; i++) { armShadowTick(); seqLow.push(W.renderer.shadowMap.needsUpdate); }
    r.lowAutoUpdate = W.renderer.shadowMap.autoUpdate; r.seqLow = seqLow;

    armTuneSimulate({ gpu: 'Mali-G78 MP14', cores: 8, ramGB: 8 });
    r.mid = { tier: ARM_TUNE.tier }; r.midSnap = snap();
    armShadowReset();
    const seqMid = []; for (let i = 0; i < 4; i++) { armShadowTick(); seqMid.push(W.renderer.shadowMap.needsUpdate); }
    r.seqMid = seqMid;

    // 未知 GPU → 中档保守；核心太少 / 老机 → 降到省档
    armTuneSimulate({ gpu: 'Weird GPU', cores: 8, ramGB: 12 }); r.unknownTier = ARM_TUNE.tier;
    armTuneSimulate({ gpu: 'Mali-G720 MC12', cores: 4, ramGB: 3 }); r.weakTier = ARM_TUNE.tier;
    armTuneSimulate({ gpu: 'ANGLE (NVIDIA GeForce RTX 4070 Direct3D11)', mobile: true, cores: 8, ramGB: 16 }); r.desktopGpuTier = ARM_TUNE.tier;
    armTuneSimulate({ gpu: 'Immortalis-G925 MC12', cores: 8, ramGB: 12 }); r.immortalisTier = ARM_TUNE.tier;
    r.updatedAt = Date.now();
    return r;
  });

  // 草丛档位 + 性能守护在 ARM 省档下的联动
  out.grass = await pg.evaluate(() => {
    armTuneSimulate({ gpu: 'Mali-G57 MC2', cores: 8, ramGB: 4 });
    initGrassCarpet();
    const per = GRASS_CARPET.chunks[0].userData.per;
    const snap = () => ({ lv: PERF.level, n: GRASS_CARPET.chunks.length, per, grass: GRASS_CARPET.chunks[0].count, shadow: W.sun.shadow.mapSize.x, cast: W.sun.castShadow, cap: PERF.shadowCap });
    perfGuardSet(0); const l0 = snap();
    perfGuardSet(1); const l1 = snap();
    perfGuardSet(2); const l2 = snap();
    perfGuardSet(3); const l3 = snap();
    perfGuardSet(0); const l0b = snap();
    return { l0, l1, l2, l3, l0b };
  });
  await ctx.close();
}

// ---------- B) 安卓壳桥（SnowRushNative.deviceInfo）+ 旗舰 ARM 档位启动 ----------
{
  const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true });
  await ctx.addInitScript(initAuto);
  await ctx.addInitScript(() => {
    window.SnowRushNative = {
      deviceInfo: () => JSON.stringify({ native: true, sdk: 34, model: 'Pixel 9', hardware: 'qcom', soc: 'SM8750', cores: 8, ramMB: 12288, lowRam: false, maxHeapMB: 256, hz: 120, abi: 'arm64-v8a', abis: ['arm64-v8a', 'armeabi-v7a'], w: 2400, h: 1080, density: 420 }),
    };
    window.__ARM_TUNE_OVERRIDE__ = { gpu: 'Adreno (TM) 750' };
  });
  const pg = await ctx.newPage(); hook(pg, 'B');
  await pg.goto(URL, { waitUntil: 'load', timeout: 180000 });
  await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
  await pg.waitForTimeout(3000);
  out.nativeBoot = await pg.evaluate(() => {
    const q = qualityProfile();
    const note = document.getElementById('armNote');
    const fps = (document.getElementById('fpsPanel') || {}).textContent || '';
    return {
      enabled: ARM_TUNE.enabled, tier: ARM_TUNE.tier, native: ARM_TUNE.native, soc: ARM_TUNE.soc, arch: ARM_TUNE.arch,
      cores: ARM_TUNE.cores, ramGB: ARM_TUNE.ramGB, hz: ARM_TUNE.hz, vendor: ARM_TUNE.gpuVendor,
      summary: ARM_TUNE.summary, qname: q.name, pr: +RES.pr.toFixed(2), shadow: W.sun.shadow.mapSize.x, pcf: W.renderer.shadowMap.type,
      fxaa: POST.useFxaa, iters: POST.bloomIters, note: note ? note.textContent : '', fpsHasArm: fps.includes('自动·ARM高'),
    };
  });
  out.grassHigh = await pg.evaluate(() => {
    initGrassCarpet();
    perfGuardSet(0);
    return { chunks: GRASS_CARPET.chunks.length, per: GRASS_CARPET.chunks[0].userData.per, base: ARM_TUNE.settings.grassBase, count: GRASS_CARPET.chunks[0].count };
  });
  await ctx.close();
}

// ---------- C) 低内存小机器：走低配极简档 ----------
{
  const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { window.__ARM_TUNE_OVERRIDE__ = { gpu: 'Mali-G52 MC2', mobile: true, cores: 4, ramGB: 3, lowRam: true }; });
  const pg = await ctx.newPage(); hook(pg, 'C');
  await pg.goto(URL, { waitUntil: 'load', timeout: 180000 });
  await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
  out.lowRamBoot = await pg.evaluate(() => ({ quality: G.quality, tier: ARM_TUNE.tier, enabled: ARM_TUNE.enabled, q: qualityProfile().name, shadow: qualityProfile().shadow, lowRam: ARM_TUNE.lowRam }));
  await ctx.close();
}

// ---------- D) 桌面浏览器：完全不启用 ARM 档，保持原样 ----------
{
  const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(initAuto);
  const pg = await ctx.newPage(); hook(pg, 'D');
  await pg.goto(URL, { waitUntil: 'load', timeout: 180000 });
  await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
  out.desktop = await pg.evaluate(() => {
    const q = qualityProfile();
    initGrassCarpet();
    return { mobile: ARM_TUNE.mobile, enabled: ARM_TUNE.enabled, qname: q.name, shadow: q.shadow, pr: +q.pr.toFixed(2), chunks: GRASS_CARPET.chunks.length, per: GRASS_CARPET.chunks[0].userData.per, pcf: W.renderer.shadowMap.type, fxaa: POST.useFxaa, iters: POST.bloomIters, note: !!document.getElementById('armNote') };
  });
  await ctx.close();
}

out.errs = errs.slice(0, 8);
console.log(JSON.stringify(out, null, 1));
await b.close();
