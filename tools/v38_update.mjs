// v3.8.0 build26 自带更新：版本注入 / 网页版检查更新（有新版本/已最新/旧版本/网络失败）/ 点击按钮 / 安卓回调路径 / 原生桥调度
import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8942;
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'dist', 'web')], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } };

let mock = { versionCode: 999, versionName: '9.9.9', size: 3200000, apkUrl: 'https://example.com/x.apk', sha256: '0'.repeat(64), notes: 'test', pageUrl: '' };
let mode = 'json';

const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 420 }, serviceWorkers: 'block' });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', e => errs.push(String(e)));
await pg.route('**/update/latest.json*', route => {
  if (mode === '500') return route.fulfill({ status: 500, body: 'err' });
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) });
});
await pg.addInitScript(() => { try { localStorage.setItem('snowrush_qual_v1', 'lite'); } catch (e) { } });
await pg.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded', timeout: 180000 });

// 1) 版本号构建注入 + 暂停菜单版本区
await pg.waitForFunction(() => window.UPD && window.APP_VERSION, null, { timeout: 120000 });
const v = await pg.evaluate(() => ({ av: { ...APP_VERSION }, verTxt: document.getElementById('verTxt').textContent, hasUpdBox: !!document.getElementById('updBox'), hasBtn: !!document.getElementById('btnUpdate'), updState: document.getElementById('updState').textContent }));
const CUR = v.av;
ok('版本号由构建注入（name/code 与构建一致）', /^\d+\.\d+\.\d+$/.test(CUR.name) && CUR.code >= 26, CUR);
ok('暂停菜单版本区存在并显示当前版本', v.hasUpdBox && v.hasBtn && v.verTxt.indexOf('v' + CUR.name) >= 0 && v.verTxt.indexOf(String(CUR.code)) >= 0, v);

// 2) 自动检查：启动约 2.6s 后静默检查，mock 999 应发现新版本并弹横幅
await pg.waitForFunction(() => UPD._st === 'found', null, { timeout: 30000 }).catch(() => { });
const auto = await pg.evaluate(() => ({ st: UPD._st, ban: document.getElementById('updBanner').style.display, banTxt: document.getElementById('updBanTxt').textContent, btn: document.getElementById('btnUpdate').textContent, state: document.getElementById('updState').textContent, info: UPD._info }));
ok('自动检查发现新版本 v9.9.9', auto.st === 'found' && auto.info && auto.info.versionCode === 999 && auto.info.hasUpdate === true, auto);
ok('发现新版显示横幅与按钮', auto.ban === 'flex' && /v9\.9\.9/.test(auto.banTxt) && /立即更新/.test(auto.btn), auto);
ok('暂停菜单状态显示有新版本', /有新版本/.test(auto.state) && /v9\.9\.9/.test(auto.state), auto);

// 3) 同版本 → 已是最新
mock = { versionCode: CUR.code, versionName: CUR.name, size: 3200000 };
await pg.evaluate(() => { UPD.check(false); });
await pg.waitForFunction(() => UPD._st === 'latest', null, { timeout: 15000 }).catch(() => { });
const lat = await pg.evaluate(() => ({ st: UPD._st, ban: document.getElementById('updBanner').style.display, state: document.getElementById('updState').textContent, btn: document.getElementById('btnUpdate').textContent }));
ok('同版本 → 已是最新', lat.st === 'latest' && lat.state === '已是最新' && lat.ban === 'none' && /检查更新/.test(lat.btn), lat);

// 4) 旧版本清单（当前版本号 - 1）→ 已是最新
mock = { versionCode: CUR.code - 1, versionName: '0.0.1' };
await pg.evaluate(() => { UPD.check(false); });
await pg.waitForFunction(() => UPD._st === 'latest', null, { timeout: 15000 }).catch(() => { });
ok('旧版本清单不提示更新', await pg.evaluate(() => UPD._st === 'latest' && UPD._info.hasUpdate === false));

// 5) 网络失败 → error 状态
mode = '500';
await pg.evaluate(() => { UPD.check(false); });
await pg.waitForFunction(() => UPD._st === 'error', null, { timeout: 15000 }).catch(() => { });
const er = await pg.evaluate(() => ({ st: UPD._st, state: document.getElementById('updState').textContent, ban: document.getElementById('updBanner').style.display }));
ok('网络失败 → 错误状态并显示原因', er.st === 'error' && /失败/.test(er.state) && er.ban === 'none', er);
mode = 'json';

// 6) 真实点击暂停菜单「检查更新」按钮（打开暂停层后点击）
mock = { versionCode: 998, versionName: '9.8.8', size: 3300000 };
await pg.evaluate(() => { document.getElementById('pause').classList.remove('hidden'); });
await pg.click('#btnUpdate');
await pg.waitForFunction(() => UPD._st === 'found' && UPD._info.versionCode === 998, null, { timeout: 15000 }).catch(() => { });
const clk = await pg.evaluate(() => ({ st: UPD._st, ban: /v9\.8\.8/.test(document.getElementById('updBanTxt').textContent), btn: document.getElementById('btnUpdate').textContent }));
ok('点击「检查更新」按钮触发检查并提示新版', clk.st === 'found' && clk.ban && /立即更新/.test(clk.btn), clk);
await pg.evaluate(() => { document.getElementById('pause').classList.add('hidden'); });

// 7) 安卓回调路径：__onUpdateInfo / __onUpdateProgress / __onUpdateInstalled
await pg.evaluate(() => { window.__onUpdateInfo(JSON.stringify({ ok: true, hasUpdate: true, versionCode: 30, versionName: '3.9.0', size: 3100000, notes: 'n' })); });
const n1 = await pg.evaluate(() => ({ st: UPD._st, stTxt: document.getElementById('updState').textContent, ban: document.getElementById('updBanner').style.display }));
ok('原生回调 hasUpdate → found + 横幅', n1.st === 'found' && /v3\.9\.0/.test(n1.stTxt) && n1.ban === 'flex', n1);

await pg.evaluate(() => {
  // 先伪造原生桥让 startUpdate 走下载分支
  window.SnowRushNative = { checkUpdate() { (window.__calls = window.__calls || []).push('check'); }, downloadUpdate() { (window.__calls = window.__calls || []).push('download'); } };
  document.getElementById('updBanBtn').click();
});
const n2 = await pg.evaluate(() => ({ st: UPD._st, calls: window.__calls || [], banTxt: document.getElementById('updBanTxt').textContent }));
ok('点横幅「立即更新」→ 调原生 downloadUpdate 进入下载态', n2.st === 'downloading' && n2.calls.includes('download') && /正在下载更新/.test(n2.banTxt), n2);

await pg.evaluate(() => { window.__onUpdateProgress(JSON.stringify({ pct: 42.4, got: 1300000, total: 3100000 })); });
const n3 = await pg.evaluate(() => ({ st: UPD._st, banTxt: document.getElementById('updBanTxt').textContent, stTxt: document.getElementById('updState').textContent, btnTxt: document.getElementById('btnUpdate').textContent, btnDis: document.getElementById('btnUpdate').disabled }));
ok('下载进度回调渲染 42%', /42%/.test(n3.banTxt) && /42%/.test(n3.stTxt) && /42%/.test(n3.btnTxt) && n3.btnDis === true, n3);

await pg.evaluate(() => { window.__onUpdateProgress(JSON.stringify({ pct: 100, done: true })); window.__onUpdateInstalled(JSON.stringify({ launched: true })); });
const n4 = await pg.evaluate(() => ({ st: UPD._st, banTxt: document.getElementById('updBanTxt').textContent }));
ok('安装器拉起回调 → 安装态提示', n4.st === 'installing' && /安装器/.test(n4.banTxt), n4);

await pg.evaluate(() => { window.__onUpdateInfo(JSON.stringify({ ok: false, msg: '下载失败，请稍后重试（校验不一致）' })); });
const n5 = await pg.evaluate(() => ({ st: UPD._st, stTxt: document.getElementById('updState').textContent, ban: document.getElementById('updBanner').style.display }));
ok('原生失败回调 → error 状态展示原因', n5.st === 'error' && /校验不一致/.test(n5.stTxt) && n5.ban === 'none', n5);

// 8) 原生桥 check 调度
await pg.evaluate(() => { window.__calls = []; UPD._st = 'idle'; UPD.check(false); });
const n6 = await pg.evaluate(() => ({ st: UPD._st, calls: window.__calls || [] }));
ok('原生桥 check 调度', n6.st === 'checking' && n6.calls.includes('check'), n6);

// 9) 已下载完成后的状态按钮禁用/恢复在 reset 后检查一次
await pg.evaluate(vc => { window.__onUpdateInfo(JSON.stringify({ ok: true, hasUpdate: false, versionCode: vc.code, versionName: vc.name })); }, CUR);
const n7 = await pg.evaluate(() => ({ st: UPD._st, btnDis: document.getElementById('btnUpdate').disabled, btn: document.getElementById('btnUpdate').textContent }));
ok('无更新回调恢复按钮可用', n7.st === 'latest' && n7.btnDis === false && /检查更新/.test(n7.btn), n7);

// 10) 「安装未知应用」未授权 → 保持可点状态 + 一键继续安装
await pg.evaluate(() => {
  window.__onUpdateInfo(JSON.stringify({ ok: true, hasUpdate: true, versionCode: 30, versionName: '3.9.0', size: 3100000 }));
  window.__onUpdateInfo(JSON.stringify({ ok: false, msg: '请在系统设置里允许「安装未知应用」后再点更新' }));
});
const n8 = await pg.evaluate(() => ({ st: UPD._st, ban: document.getElementById('updBanner').style.display, banTxt: document.getElementById('updBanTxt').textContent, banBtn: document.getElementById('updBanBtn').textContent, state: document.getElementById('updState').textContent, btn: document.getElementById('btnUpdate').textContent }));
ok('未授权安装 → 保留更新状态并提示去设置授权', n8.st === 'found' && n8.ban === 'flex' && /安装未知应用/.test(n8.banTxt) && /继续安装/.test(n8.banBtn) && /安装未知应用/.test(n8.state) && /继续安装/.test(n8.btn), n8);
await pg.evaluate(() => { window.__calls = []; document.getElementById('updBanBtn').click(); });
const n9 = await pg.evaluate(() => ({ st: UPD._st, calls: window.__calls || [], hint: UPD._permitHint }));
ok('授权回来点「继续安装」→ 再次调 downloadUpdate（原生复用已校验的包直接安装）', n9.st === 'downloading' && n9.calls.includes('download') && n9.hint === '', n9);

ok('无页面报错', errs.length === 0, errs.slice(0, 3));

await b.close(); srv.kill();
console.log(`\n== v38_update: ${pass} PASS / ${fail} FAIL ==`);
process.exit(fail ? 1 : 0);
