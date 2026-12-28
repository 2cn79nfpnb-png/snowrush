import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(500);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(900);
await pg.tap('#btnStart'); await pg.waitForTimeout(1500);
// 雪地：山顶向下滑一段，看远景与地平线
await pg.evaluate(()=>{ placePlayer(0); P.yaw=Math.PI*0.15; P.vx=0; P.vz=0; for(let i=0;i<60;i++){ KEYS.tuck=true; updatePlayer(1/60); } KEYS.tuck=false; for(let i=0;i<70;i++) updateCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1600); await pg.screenshot({path:ROOT+'/shots/v18_snow_horizon.png'}); await pg.evaluate(()=>{G.paused=false;});
// 翼装平台（高海拔看远景）
await pg.evaluate(()=>{ HUD.openPause(); }); await pg.waitForTimeout(250); await pg.tap('#pMapRow .pBtn[data-map="wingsuit"]'); await pg.waitForTimeout(800);
await pg.evaluate(()=>{ for(let i=0;i<100;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1600); await pg.screenshot({path:ROOT+'/shots/v18_wing_horizon.png'}); await pg.evaluate(()=>{G.paused=false;});
// 攀岩：检查载具区是否隐藏
console.log('CLIMB_UI', await pg.evaluate(()=>{ chooseMap('climb'); return JSON.stringify({rideBox:getComputedStyle(document.getElementById('rideBox')).display, note:getComputedStyle(document.getElementById('sportNote')).display, noteTxt:document.getElementById('sportNote').textContent.slice(0,20), tag:document.getElementById('tagLine').textContent.slice(0,16), pRide:getComputedStyle(document.getElementById('pRideBox')).display}); }));
await pg.evaluate(()=>{ HUD.openPause(); }); await pg.waitForTimeout(400);
await pg.screenshot({path:ROOT+'/shots/v18_climb_pause.png'});
await b.close();
