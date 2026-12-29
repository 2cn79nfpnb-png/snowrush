import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT = '/home/user/Doubao/chats/38462061430585602/ExtremeSports';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 400, height: 200 }, deviceScaleFactor: 1 });
const pg = await ctx.newPage();
await pg.goto('file://' + ROOT + '/dist/index.html', { waitUntil: 'load', timeout: 180000 });
await pg.waitForSelector('#start', { state: 'visible', timeout: 180000 });
await pg.waitForTimeout(300);
const out = await pg.evaluate(() => {
  const audit = (map) => {
    if (map === 'snow') chooseMap('snow'); else chooseMap(map);
    const cnt = {}; let meshes = 0, casters = 0, inst = 0, instTotal = 0;
    W.scene.traverseVisible(o => {
      if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return;
      meshes++; if (o.castShadow) casters++;
      if (o.isInstancedMesh) { inst++; instTotal += o.count; }
      const k = (o.isInstancedMesh ? 'Inst:' : '') + (o.geometry ? o.geometry.type : o.type) + (o.castShadow ? '*sh' : '');
      cnt[k] = (cnt[k] || 0) + 1;
    });
    return { meshes, casters, inst, instTotal, top: Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 12) };
  };
  const r = { grass: audit('grass'), forest: audit('forest'), snow: audit('snow') };
  return r;
});
for (const k in out) console.log(k, JSON.stringify(out[k]));
await b.close();
