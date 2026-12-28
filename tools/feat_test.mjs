import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
pg.on('pageerror', e => console.log('PAGEERR', e.message));
await pg.goto('file:///home/user/Doubao/chats/38462061430585602/SnowRush/dist/index.html');
await pg.waitForSelector('#start', { state: 'visible', timeout: 120000 });
await pg.waitForTimeout(1500);
await pg.tap('#btnStart');
await pg.waitForTimeout(2500);
const r = await pg.evaluate(async () => {
  const out = {};
  out.touchClass = document.body.className;
  const bb = document.getElementById('bBoost');
  out.bBoost = bb ? getComputedStyle(bb).display + ' ' + bb.getBoundingClientRect().right.toFixed(0) + ',' + bb.getBoundingClientRect().bottom.toFixed(0) : null;
  out.camZone = getComputedStyle(document.getElementById('camZone')).display;
  // 1) boost via touch button pointerdown
  bb.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 91, pointerType: 'touch', clientX: 500, clientY: 300 }));
  await new Promise(r => setTimeout(r, 900));
  out.boostT_afterDown = P.boostT;
  out.boostE_afterDown = P.boostE;
  out.spd_boost = P.speed;
  bb.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 91, pointerType: 'touch' }));
  await new Promise(r => setTimeout(r, 600));
  out.boostE_afterUp = P.boostE;
  // 2) camera joystick via camZone synthetic drag
  const cz = document.getElementById('camZone');
  const rect = cz.getBoundingClientRect();
  const x0 = rect.left + rect.width * 0.55, y0 = rect.top + rect.height * 0.55;
  cz.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 92, pointerType: 'touch', clientX: x0, clientY: y0 }));
  for (let i = 1; i <= 8; i++) cz.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 92, pointerType: 'touch', clientX: x0 + i * 7, clientY: y0 + i * 2 }));
  await new Promise(r => setTimeout(r, 300));
  out.lookYaw = +CAM.lookYaw.toFixed(3); out.lookPitch = +CAM.lookPitch.toFixed(3);
  out.joyR_on = document.getElementById('joyRBase').className;
  cz.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 92, pointerType: 'touch', clientX: x0 + 56, clientY: y0 + 16 }));
  await new Promise(r => setTimeout(r, 2500));
  out.lookYaw_afterRelease = +CAM.lookYaw.toFixed(3);
  // 3) keyboard shift boost
  // 4) lite quality
  const bufBefore = gFPS.bufW + 'x' + gFPS.bufH;
  G.quality = 'lite'; onQualityChanged();
  await new Promise(r => setTimeout(r, 800));
  out.lite_buf = bufBefore + ' -> ' + gFPS.bufW + 'x' + gFPS.bufH;
  out.lite_flags = { lite: W.lite, shadow: W.sun.castShadow, post: POST.enabled, forest: W.forestMeshes ? W.forestMeshes.map(m => m.count + '/' + m.userData.fullCount).join(' ') : null, snowLow: !!ASSETS.snowLow, pineLow: !!ASSETS.pineLow, mapLow: W.terrainU.uSnowMap.value === ASSETS.snowLow };
  await new Promise(r => setTimeout(r, 1500));
  out.lite_fps = gFPS.hz;
  await new Promise(r => setTimeout(r, 600));
  out.lite_fps2 = gFPS.hz;
  G.quality = '2k'; onQualityChanged();
  await new Promise(r => setTimeout(r, 800));
  out.back_2k = { buf: gFPS.bufW + 'x' + gFPS.bufH, shadow: W.sun.castShadow, post: POST.enabled, forest: W.forestMeshes.map(m => m.count).join(','), mapHi: W.terrainU.uSnowMap.value === ASSETS.snow };
  out.boostBar = document.getElementById('boostFill').style.width;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await pg.screenshot({ path: '/home/user/Doubao/chats/38462061430585602/SnowRush/shots/lite_play.png' });
await b.close();
