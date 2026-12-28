import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(500);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
await pg.tap('#mapRow .mapBtn[data-map="climb"]'); await pg.waitForTimeout(1400);
await pg.screenshot({path:ROOT+'/shots/v17c_climb_title.png'});
await pg.tap('#btnStart'); await pg.waitForTimeout(1400);
await pg.evaluate(()=>{ P.y = W.climb.baseY + 52; P.x = W.climb.cx - 3; P.climbE = 0.72; P.climbT = 14.2; KEYS.tuck=true; KEYS.left=true; for(let i=0;i<8;i++) updateClimb(1/60); KEYS.tuck=false; KEYS.left=false; for(let i=0;i<90;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1800); await pg.screenshot({path:ROOT+'/shots/v17c_climb_mid.png'}); await pg.evaluate(()=>{ G.paused=false; });
await pg.evaluate(()=>{ P.y = W.climb.topY - 0.6; KEYS.tuck=true; for(let i=0;i<30;i++) updateClimb(1/60); KEYS.tuck=false; for(let i=0;i<90;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1800); await pg.screenshot({path:ROOT+'/shots/v17c_climb_top.png'}); await pg.evaluate(()=>{ G.paused=false; });
await pg.evaluate(()=>{ chooseMap('wingsuit'); });
await pg.waitForTimeout(400);
await pg.evaluate(()=>{ placeForSport(); applySportVisual(); P.jumpBufT=0.3; for(let i=0;i<4;i++) updateWingsuit(1/60); KEYS.tuck=true; for(let i=0;i<330;i++) updateWingsuit(1/60); KEYS.tuck=false; for(let i=0;i<100;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1800); await pg.screenshot({path:ROOT+'/shots/v17c_wing_fly.png'}); await pg.evaluate(()=>{ G.paused=false; });
// 标题翼装
await pg.evaluate(()=>{ HUD.openPause(); }); await pg.waitForTimeout(300); await pg.tap('#btnTitle'); await pg.waitForTimeout(1400);
await pg.screenshot({path:ROOT+'/shots/v17c_wing_title.png'});
// 平地上落地：安全 vs 摔
console.log('LAND_SAFE', await pg.evaluate(()=>{ G.started=true; document.getElementById('start').style.display='none'; chooseMap('wingsuit'); const x=-40, z=1400, gy=terrainH(x,z); P.x=x; P.z=z; P.y=gy+2.0; P.wsFly=true; P.speed=20; P.wsPitch=-0.15; P.yaw=0; const s0=G.score; for(let i=0;i<80 && P.wsFly;i++) updateWingsuit(1/60); return JSON.stringify({gy:+gy.toFixed(0),landed:P.wsLanded,fly:P.wsFly,dScore:G.score-s0}); }));
console.log('LAND_CRASH', await pg.evaluate(()=>{ placeForSport(); applySportVisual(); const x=-40, z=1400, gy=terrainH(x,z); P.x=x; P.z=z; P.y=gy+1.6; P.wsFly=true; P.speed=50; P.wsPitch=0.25; P.yaw=0; for(let i=0;i<6;i++) updateWingsuit(1/60); return JSON.stringify({landed:P.wsLanded,onPlatform:Math.abs(P.y-W.wing.y)<1}); }));
console.log('ERRS', errs.join('|'));
await b.close();
