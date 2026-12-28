import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(300);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(600);
// 1 标题页
await pg.evaluate(()=>chooseMap('paraglide'));
await pg.waitForTimeout(1600);
await pg.screenshot({path:ROOT+'/shots/v19_pg_title.png'});
// 2 起飞台站姿
await pg.tap('#btnStart'); await pg.waitForTimeout(500);
await pg.evaluate(()=>{ G.paused=true; for(let i=0;i<40;i++) syncParaglideModel(0.016); for(let i=0;i<90;i++) updateSportCamera(1/30); CAM.lookYaw=0.35; for(let i=0;i<50;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); });
await pg.waitForTimeout(1400);
await pg.screenshot({path:ROOT+'/shots/v19_pg_ground.png'});
// 自动驾驶装进页面
await pg.evaluate(()=>{
  window.__t=0; window.__prevRing=0; window.__mode='trim';
  const R=W.pg.rings, LX=W.pg.landX, LZ=W.pg.landZ, tanLand=terrainH(LX,LZ)+1.2;
  window.__ap=function(dt){
    TOUCH.steerAnalog=0; TOUCH.boost=false; TOUCH.grab=false;
    const idx=R.findIndex(r=>!r.got);
    let A,B,isRing=true;
    if(idx>=0){ B=R[idx]; A=idx===0?{x:W.pg.x,z:W.pg.z}:R[idx-1]; }
    else { isRing=false; B={x:LX,z:LZ,y:tanLand}; A=R[R.length-1]; }
    let ux=B.x-A.x, uz=B.z-A.z; const L=Math.hypot(ux,uz)||1; ux/=L; uz/=L;
    const dl=Math.hypot(LX-P.x,LZ-P.z);
    if(!isRing && dl<48){ if(P.y>terrainH(P.x,P.z)+8.5){ TOUCH.grab=true; TOUCH.steerAnalog=-0.95; return; } }
    const s=clamp((P.x-A.x)*ux+(P.z-A.z)*uz+34,0,L), cx=A.x+ux*s, cz=A.z+uz*s;
    const err=angDiff(Math.atan2(cx-P.x,cz-P.z),P.yaw);
    TOUCH.steerAnalog=-clamp(err*2.4,-1,1);
    if(!isRing && dl<48) return;
    const hd=Math.max(25,Math.hypot(B.x-P.x,B.z-P.z));
    const need=(P.y-(B.y-2.0))/hd, sp=P.pgSpeed||11.4, gT=0.55/sp+sp*0.0092;
    if(need>gT+0.004){ TOUCH.boost=true; } else if(need<gT-0.008 && Math.abs(TOUCH.steerAnalog)<0.45){ TOUCH.grab=true; }
  };
  window.__to=function(tt){ while(window.__t<tt){ window.__ap(1/60); updateParaglide(1/60); window.__t+=1/60; if(P.pgPhase==='landed') break; } TOUCH.steerAnalog=0; TOUCH.boost=false; TOUCH.grab=false; for(let i=0;i<40;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); return {t:+window.__t.toFixed(1),ring:P.pgRing,phase:P.pgPhase,x:+P.x.toFixed(0),y:+P.y.toFixed(0),z:+P.z.toFixed(0),score:G.score}; };
  P.jumpBufT=0.2;
});
console.log('fly', JSON.stringify(await pg.evaluate(()=>__to(4.2))));
await pg.waitForTimeout(2600); await pg.screenshot({path:ROOT+'/shots/v19_pg_fly.png'});
console.log('ring3', JSON.stringify(await pg.evaluate(()=>__to(24.5))));
await pg.waitForTimeout(2600); await pg.screenshot({path:ROOT+'/shots/v19_pg_ring.png'});
console.log('ring7', JSON.stringify(await pg.evaluate(()=>__to(52.0))));
await pg.waitForTimeout(2600); await pg.screenshot({path:ROOT+'/shots/v19_pg_ring2.png'});
console.log('spiral', JSON.stringify(await pg.evaluate(()=>__to(97.0))));
await pg.waitForTimeout(2600); await pg.screenshot({path:ROOT+'/shots/v19_pg_spiral.png'});
console.log('end', JSON.stringify(await pg.evaluate(()=>__to(200))));
await pg.waitForTimeout(2800); await pg.evaluate(()=>{ HUD._slowT=0; HUD.update(0.016); }); await pg.waitForTimeout(1800); await pg.screenshot({path:ROOT+'/shots/v19_pg_landed.png'});
// 5 热气流盘旋（重新起飞后把伞放到热气流柱里绕圈）
console.log('thermal', JSON.stringify(await pg.evaluate(()=>{
  placeForSport(); applySportVisual();
  P.pgPhase='fly'; P.pgFlyT=2; const th=W.pg.thermals[1];
  P.x=th.x-16; P.z=th.z-26; P.y=terrainH(th.x,th.z)+150; P.yaw=0.72; P.pgSpeed=11.4; P.pgSeat=1;
  TOUCH.steerAnalog=0.55; TOUCH.grab=false; TOUCH.boost=false;
  for(let i=0;i<150;i++){ updateParaglide(1/60); }
  TOUCH.steerAnalog=0; for(let i=0;i<40;i++) updateSportCamera(1/30);
  HUD._slowT=0; HUD.update(0.016);
  return {x:+P.x.toFixed(0),y:+P.y.toFixed(0),z:+P.z.toFixed(0),climb:+(P.pgClimb||0).toFixed(2),vy:+P.vy.toFixed(2),alt:document.getElementById('altTxt').textContent};
})));
await pg.evaluate(()=>{ CAM.lookYaw=-0.42; CAM.lookPitch=0.18; for(let i=0;i<50;i++) updateSportCamera(1/30); });
await pg.waitForTimeout(2500); await pg.evaluate(()=>{ HUD._slowT=0; HUD.update(0.016); }); await pg.waitForTimeout(1200); await pg.screenshot({path:ROOT+'/shots/v19_pg_thermal.png'});
console.log('ERRS', errs.join(' | '));
await b.close();
