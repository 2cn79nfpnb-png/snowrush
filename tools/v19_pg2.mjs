import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,220)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(400);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(700);
await pg.evaluate(()=>chooseMap('paraglide'));
await pg.tap('#btnStart'); await pg.waitForTimeout(600);
const sim = async (sec, pre, extra) => pg.evaluate(([sec,pre,extra])=>{
  if(pre) eval(pre);
  for(let i=0;i<Math.round(sec*60);i++){ updateParaglide(1/60); if(P.pgPhase==='landed'||P.pgPhase==='ground') break; }
  if(extra) eval(extra);
  for(let i=0;i<50;i++) updateSportCamera(1/30);
  HUD._slowT=0; HUD.update(0.016); 
  return {phase:P.pgPhase,x:+P.x.toFixed(1),y:+P.y.toFixed(1),z:+P.z.toFixed(1),sp:+P.pgSpeed.toFixed(1),vy:+P.vy.toFixed(2),climb:+(P.pgClimb||0).toFixed(2),ring:P.pgRing,score:G.score,agl:Math.round(P.y-terrainH(P.x,P.z))};
},[sec,pre,extra]);
// 起飞 + 8.2s 直线（应穿第 1 环）
console.log('A', JSON.stringify(await sim(0.7, 'P.jumpBufT=0.2;', null)));
console.log('B', JSON.stringify(await sim(8.0, null, 'G.paused=true')));
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v19_pg_ring0.png'});
await pg.evaluate(()=>{G.paused=false;});
console.log('C', JSON.stringify(await sim(10.0, null, null)));
console.log('D', JSON.stringify(await sim(9.0, null, 'G.paused=true')));
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v19_pg_ring2.png'});
await pg.evaluate(()=>{G.paused=false;});
// 飞到热气流上空：直接摆到热气流中心（高度稍低），测试盘旋爬升
console.log('E', JSON.stringify(await sim(1.0, 'P.x=W.pg.thermals[1].x-25; P.z=W.pg.thermals[1].z-30; P.y=W.pg.thermals[1].top-70; P.yaw=0.6; P.pgSpeed=11.4; KEYS.left=false; KEYS.right=false;', 'KEYS.left=true;')));
console.log('F', JSON.stringify(await sim(14.0, null, 'KEYS.left=false; G.paused=true;')));
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v19_pg_thermal.png'});
await pg.evaluate(()=>{G.paused=false;});
console.log('ERRS', errs.join(' | '));
await b.close();
