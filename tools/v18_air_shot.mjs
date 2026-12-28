import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('ERR',String(e).slice(0,160)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(500);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
await pg.tap('#btnStart'); await pg.waitForTimeout(1200);
const info = await pg.evaluate(()=>{
  // 找一处陡降边（3m 内落差最大），从上方冲下去
  let best=null;
  for(let z=-1300;z<1300;z+=9){ for(let x=-1300;x<1300;x+=9){
    const h0=terrainH(x,z), h1=terrainH(x+2.6,z), h2=terrainH(x+6,z);
    const d=h1-h0, d2=h2-h0;
    if(d<-1.0 && d2 < d*1.4 && h0>120){ const s=(-d2); if(!best||s>best.s) best={x,z,s,d,d2,h:h0}; }
  }}
  placePlayer(0); P.x=best.x-10; P.z=best.z; P.y=terrainH(best.x-10,best.z); P.yaw=Math.PI/2; P.vx=26; P.vz=0; P.speed=26; P.grounded=true; P.vyGround=0;
  let air=0, frames=0, maxAlt=0, launch=null;
  for(let i=0;i<240;i++){ updatePlayer(1/60); frames++;
    if(!P.grounded){ if(!launch){ launch={y:+P.y.toFixed(1), vy:+P.vy.toFixed(1)}; } air+=1/60; maxAlt=Math.max(maxAlt, P.y-terrainH(P.x,P.z)); }
    if(air>0.55) break; }
  for(let i=0;i<40;i++) updateCamera(1/30);
  HUD._slowT=0; HUD.update(0.016); G.paused=true;
  return {drop:+best.d.toFixed(2), dropSpot:[best.x,best.z], launch, air:+air.toFixed(2), maxAlt:+maxAlt.toFixed(2), grounded:P.grounded};
});
console.log('AIR', JSON.stringify(info));
await pg.waitForTimeout(1600); await pg.screenshot({path:ROOT+'/shots/v18_air_launch.png'});
await b.close();
