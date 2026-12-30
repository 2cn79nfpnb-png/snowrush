// v3.6.0 build24 存档系统 v2 自测：v1 自动迁移、生存背包自动存盘/重载恢复、导出→清档→导入还原、v1 旧存档导入
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'dist/web');
const PORT = 8937;
const BASE = `http://127.0.0.1:${PORT}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {}; let fail = 0;
const ok = (n, c, extra) => { out[n] = (c ? 'PASS ' : 'FAIL ') + (extra !== undefined ? JSON.stringify(extra) : ''); if (!c) fail++; };

const web = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', WEB], { stdio: 'ignore' });
await sleep(900);
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 } });
const pg = await ctx.newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
// 种一份“旧版 v1 存档”：只有散落的设置键
await pg.addInitScript(() => { try { if (!localStorage.getItem('__seeded')) { localStorage.setItem('snowrush_best_v1', '4321'); localStorage.setItem('snowrush_qual_v1', 'lite'); localStorage.setItem('__seeded', '1'); } } catch (e) { } });
const boot = async () => { await pg.goto(BASE + 'index.html', { waitUntil: 'load', timeout: 180000 }); await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 }); await sleep(500); };

try {
  await boot();
  const m1 = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('snowrush_save_v2') || 'null'); return { s, best: localStorage.getItem('snowrush_best_v1'), hasSaveKey: typeof SAVE_KEY === 'string' && SAVE_KEY === 'snowrush_save_v2' }; });
  ok('v1AutoMigrated', !!m1.s && m1.s.ver === 2 && m1.s.migratedFrom === 1 && m1.best === '4321' && m1.hasSaveKey, { ver: m1.s && m1.s.ver, from: m1.s && m1.s.migratedFrom, best: m1.best });

  // 模拟游玩：改背包、拿弓、完成目标 → saveWrite
  await pg.evaluate(() => { SURV.inv.wood = 9; SURV.inv.stick = 4; SURV.inv.arrows = 12; SURV.hasBow = true; SURV_GOAL_STATE.done.firstTree = true; SURV.camp = { x: 12, z: -34, map: 'grass' }; saveWrite(); });
  const sv = await pg.evaluate(() => JSON.parse(localStorage.getItem('snowrush_save_v2')).surv);
  ok('survSaved', sv && sv.inv.wood === 9 && sv.inv.arrows === 12 && sv.hasBow === true && sv.goals.firstTree === true && sv.camp.x === 12, sv && { wood: sv.inv.wood, arrows: sv.inv.arrows, hasBow: sv.hasBow });

  // 重新载入：应从存档恢复
  await boot();
  const after = await pg.evaluate(() => ({ wood: SURV.inv.wood, arrows: SURV.inv.arrows, hasBow: SURV.hasBow, goal: !!SURV_GOAL_STATE.done.firstTree, camp: SURV.camp }));
  ok('survRestoredOnReload', after.wood === 9 && after.arrows === 12 && after.hasBow === true && after.goal === true && after.camp && after.camp.x === 12, after);

  // 导出 → 清档 → 导入还原
  const exp = await pg.evaluate(() => { const str = saveExportStr(); const o = JSON.parse(str); return { str, exportVer: o.exportVer, wood: o.save && o.save.surv && o.save.surv.inv.wood, hasQual: !!(o.settings && o.settings.snowrush_qual_v1) }; });
  ok('exportOk', exp.exportVer === 2 && exp.wood === 9 && exp.hasQual, { exportVer: exp.exportVer, wood: exp.wood, bytes: exp.str.length });
  const imp = await pg.evaluate(str => {
    localStorage.removeItem('snowrush_save_v2'); SURV.inv.wood = 0;
    const r = saveImportStr(str);
    const s = JSON.parse(localStorage.getItem('snowrush_save_v2') || 'null');
    return { r, wood: s && s.surv && s.surv.inv.wood, qual: localStorage.getItem('snowrush_qual_v1') };
  }, exp.str);
  ok('importV2Restores', imp.r.ok === true && imp.wood === 9 && imp.qual === 'lite', { ok: imp.r.ok, wood: imp.wood, qual: imp.qual });

  // v1 旧存档（扁平键值）导入
  const v1 = await pg.evaluate(() => {
    const r = saveImportStr(JSON.stringify({ snowrush_best_v1: '777', snowrush_qual_v1: '2k' }));
    const s = JSON.parse(localStorage.getItem('snowrush_save_v2') || 'null');
    return { r, from: s && s.migratedFrom, best: localStorage.getItem('snowrush_best_v1'), qual: localStorage.getItem('snowrush_qual_v1'), ver: s && s.ver };
  });
  ok('importV1Migrates', v1.r.ok === true && v1.ver === 2 && v1.best === '777' && v1.qual === '2k', { ok: v1.r.ok, best: v1.best, qual: v1.qual });
  const bad = await pg.evaluate(() => saveImportStr('not json {'));
  ok('importRejectsGarbage', bad.ok === false, bad);

  // 高级选项面板里出现「💾 导出 / 📥 导入」按钮
  const ui = await pg.evaluate(() => { HUD.buildOptRow(); const t = document.getElementById('optRow') ? document.getElementById('optRow').innerText : ''; return { hasExp: t.includes('💾 导出'), hasImp: t.includes('📥 导入'), hasArm: t.includes('ARM 芯片优化') }; });
  ok('uiButtons', ui.hasExp && ui.hasImp, ui);
  ok('noPageErrors', errs.length === 0, errs);
} catch (e) { fail++; out.exception = String(e && e.stack || e); }
await b.close(); web.kill('SIGKILL');
console.log(JSON.stringify(out, null, 1));
console.log(fail === 0 ? 'ALL PASS' : 'FAILED ' + fail);
process.exit(fail === 0 ? 0 : 1);
