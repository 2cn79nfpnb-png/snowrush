import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,220)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
await pg.evaluate(()=>{ localStorage.setItem('snowrush_qual_v1','lite'); });
await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
await pg.tap('#mapRow .mapBtn[data-map="climb"]'); await pg.waitForTimeout(900);
console.log('TITLE_CLIMB', await pg.evaluate(()=>JSON.stringify({map:G.map,sport:G.sport,x:+P.x.toFixed(1),y:+P.y.toFixed(1),z:+P.z.toFixed(1),climb:!!W.climb,topY:+(W.climb?W.climb.topY:0).toFixed(1)})));
await pg.tap('#btnStart'); await pg.waitForTimeout(1800);
await pg.screenshot({path:ROOT+'/shots/v17_climb_1.png'});
// 键盘 W 向上爬 1.4s + 空格抓跳
const c0=await pg.evaluate(()=>P.y);
await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2600); await pg.keyboard.up('KeyW');
await pg.keyboard.press('Space'); await pg.waitForTimeout(700);
const c1=await pg.evaluate(()=>({y:+P.y.toFixed(1), E:+P.climbE.toFixed(2), x:+P.x.toFixed(1)}));
console.log('CLIMB_MOVE', JSON.stringify({y0:+c0.toFixed(1), ...c1}));
await pg.screenshot({path:ROOT+'/shots/v17_climb_2.png'});
// 直接拉到顶附近测试登顶
await pg.evaluate(()=>{ P.y = W.climb.topY - 3; });
await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2600); await pg.keyboard.up('KeyW');
console.log('CLIMB_TOP', await pg.evaluate(()=>JSON.stringify({done:P.climbDone,y:+P.y.toFixed(1),topY:+W.climb.topY.toFixed(1),score:G.score,best:G.best.climb})));
await pg.waitForTimeout(600); await pg.screenshot({path:ROOT+'/shots/v17_climb_3_top.png'});
// 回标题切翼装
await pg.evaluate(()=>{ HUD.openPause(); }); await pg.waitForTimeout(300);
await pg.tap('#btnTitle'); await pg.waitForTimeout(600);
await pg.tap('#mapRow .mapBtn[data-map="wingsuit"]'); await pg.waitForTimeout(900);
await pg.tap('#btnStart'); await pg.waitForTimeout(1800);
await pg.screenshot({path:ROOT+'/shots/v17_wing_1_platform.png'});
console.log('WING_PLAT', await pg.evaluate(()=>JSON.stringify({sport:G.sport,x:+P.x.toFixed(0),y:+P.y.toFixed(0),z:+P.z.toFixed(0),rings:W.wsRings.length,terrain:+terrainH(P.x,P.z).toFixed(0)})));
await pg.keyboard.press('Space'); await pg.waitForTimeout(400);
await pg.keyboard.down('KeyS'); await pg.waitForTimeout(1500); await pg.keyboard.up('KeyS');
console.log('WING_FLY', await pg.evaluate(()=>JSON.stringify({fly:P.wsFly,sp:+P.speed.toFixed(1),vy:+P.vy.toFixed(1),pitch:+P.wsPitch.toFixed(2),y:+P.y.toFixed(0),z:+P.z.toFixed(0),alt:Math.round(P.y-terrainH(P.x,P.z))})));
await pg.waitForTimeout(700); await pg.screenshot({path:ROOT+'/shots/v17_wing_2_fly.png'});
// 把玩家瞬移到第一个金环上，测试穿环
await pg.evaluate(()=>{ const r=W.wsRings[0]; P.x=r.x; P.y=r.y; P.z=r.z-2; P.wsFly=true; P.speed=30; P.yaw=0; });
await pg.waitForTimeout(600);
console.log('WING_RING', await pg.evaluate(()=>JSON.stringify({ring:P.wsRing,score:G.score,got0:W.wsRings[0].got})));
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v17_wing_3.png'});
console.log('ERRS', errs.join(' | '));
await b.close();
