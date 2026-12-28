import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402}, deviceScaleFactor:2, isMobile:true, hasTouch:true, userAgent:'Mozilla/5.0 (Linux; Android 12; Onyx Boox Note) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36' });
const pg=await ctx.newPage();
const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000});
await pg.waitForTimeout(1500);
// UA 含 Onyx Boox -> 应自动进入墨水屏档
const auto=await pg.evaluate(()=>({q:G.quality, inkClass:document.documentElement.classList.contains('ink'), buf:[gFPS.bufW,gFPS.bufH], maxFPS:G.maxFPS, W_ink:W.ink, shadow:W.sun.castShadow, post:(typeof POST!=='undefined')?POST.enabled:null, forest:W.forestMeshes?W.forestMeshes.map(m=>m.count).join(','):null}));
console.log('AUTO', JSON.stringify(auto));
await pg.screenshot({path:ROOT+'/shots/ink_01_start.png'});
await pg.tap('#btnStart'); await pg.waitForTimeout(3200);
await pg.screenshot({path:ROOT+'/shots/ink_02_play.png'});
const play=await pg.evaluate(()=>({buf:[gFPS.bufW,gFPS.bufH], hz:gFPS.hz, maxFPS:G.maxFPS, css:document.documentElement.className, snowVis:W.snow?W.snow.pts.visible:null}));
console.log('PLAY', JSON.stringify(play));
await pg.tap('#bPause'); await pg.waitForTimeout(800);
await pg.screenshot({path:ROOT+'/shots/ink_03_pause.png'});
// 切回 2K 验证墨水屏样式撤掉、帧率上限还原
const back=await pg.evaluate(()=>{ G.quality='2k'; onQualityChanged(); return {inkClass:document.documentElement.classList.contains('ink'), maxFPS:G.maxFPS, buf:[gFPS.bufW,gFPS.bufH], shadow:W.sun.castShadow, post:POST.enabled, forest:W.forestMeshes.map(m=>m.count).join(',')}; });
console.log('BACK2K', JSON.stringify(back), 'ERRS', errs.join('|'));
await b.close();
