import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,220)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(400);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
// 选滑翔伞地图（标题界面）
console.log('SEL', await pg.evaluate(()=>{ chooseMap('paraglide'); return JSON.stringify({map:G.map,rideBox:getComputedStyle(document.getElementById('rideBox')).display,note:document.getElementById('sportNote').textContent,tag:document.getElementById('tagLine').textContent.slice(0,20)}); }));
await pg.waitForTimeout(1500);
await pg.evaluate(()=>{ for(let i=0;i<60;i++) updateTitleScene(1/30); G.paused=true; });
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v19_pg_title.png'});
await pg.evaluate(()=>{G.paused=false;});
// 开始
await pg.tap('#btnStart'); await pg.waitForTimeout(900);
await pg.evaluate(()=>{ for(let i=0;i<45;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v19_pg_ground.png'});
await pg.evaluate(()=>{ G.paused=false; P.jumpBufT=0.2; for(let i=0;i<30;i++) updateParaglide(1/60); // run phase
  updateSportCamera(0.5); G.paused=true; });
await pg.waitForTimeout(1200); await pg.screenshot({path:ROOT+'/shots/v19_pg_run.png'});
// 飞行：模拟 8 秒
const fly = await pg.evaluate(()=>{ G.paused=false; let n=0; for(let i=0;i<60*9;i++){ updateParaglide(1/60); n++; if(P.pgPhase==='fly' && P.pgT>1.1) break; }
  for(let i=0;i<40;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true;
  return JSON.stringify({phase:P.pgPhase, x:+P.x.toFixed(1),y:+P.y.toFixed(1),z:+P.z.toFixed(1), sp:+P.pgSpeed.toFixed(1), vy:+P.vy.toFixed(2), ring:P.pgRing, seat:+P.pgSeat.toFixed(2)}); });
console.log('FLY', fly);
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v19_pg_fly.png'});
await b.close();
console.log('ERRS', errs.join(' | '));
