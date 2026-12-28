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
await pg.tap('#btnStart'); await pg.waitForTimeout(500);
await pg.evaluate(()=>{ G.paused = true; });
const res = await pg.evaluate(()=>{
  const log=[]; let t=0, prevRing=0, mode='trim', modeT=0;
  const R=W.pg.rings, LX=W.pg.landX, LZ=W.pg.landZ, tanLand=terrainH(LX,LZ)+1.2;
  function ap(dt){
    TOUCH.steerAnalog=0; TOUCH.boost=false; TOUCH.grab=false;
    const idx=R.findIndex(r=>!r.got);
    let A,B,isRing=true;
    if(idx>=0){ B=R[idx]; A=idx===0?{x:W.pg.x,z:W.pg.z}:R[idx-1]; }
    else { isRing=false; B={x:LX,z:LZ,y:tanLand}; A=R[R.length-1]; }
    let ux=B.x-A.x, uz=B.z-A.z; const L=Math.hypot(ux,uz)||1; ux/=L; uz/=L;
    const dl=Math.hypot(LX-P.x,LZ-P.z), agl=P.y-terrainH(P.x,P.z);
    if(!isRing && dl<48){
      if(P.y > terrainH(P.x,P.z) + 8.5){ TOUCH.grab=true; TOUCH.steerAnalog=-0.95; return; }   // 螺旋下降烧高度
    }
    const s=clamp((P.x-A.x)*ux+(P.z-A.z)*uz+34,0,L), cx=A.x+ux*s, cz=A.z+uz*s;
    const err=angDiff(Math.atan2(cx-P.x, cz-P.z), P.yaw);
    TOUCH.steerAnalog=-clamp(err*2.4,-1,1);
    if(!isRing && dl<48) return;
    // 高度通道：与配平下滑梯度比较（带滞回）
    const hd=Math.max(25, Math.hypot(B.x-P.x, B.z-P.z));
    const need=(P.y-(B.y-2.0))/hd;       // 需要下滑的梯度（正=需要下降）
    const sp=P.pgSpeed||11.4;
    const gTrim=0.55/sp + sp*0.0092;     // 0.1535
    if(need>gTrim+0.004) { mode='up'; TOUCH.boost=true; }
    else if(need<gTrim-0.008 && Math.abs(TOUCH.steerAnalog)<0.45) { mode='dn'; TOUCH.grab=true; }
    else mode='trim';
  }
  P.jumpBufT=0.2;
  for(let i=0;i<60*200;i++){
    ap(1/60); updateParaglide(1/60); t+=1/60;
    if((P.pgRing||0)!==prevRing){ prevRing=P.pgRing||0; log.push(`穿第 ${prevRing} 环 @${t.toFixed(1)}s y=${P.y.toFixed(0)}`); }
    if(P.pgPhase==='fly' && i%600===0) log.push(`${t.toFixed(0)}s ring${P.pgRing} (${P.x.toFixed(0)},${P.y.toFixed(0)},${P.z.toFixed(0)}) yaw${P.yaw.toFixed(2)} sa${TOUCH.steerAnalog.toFixed(2)} sp${P.pgSpeed.toFixed(1)} ${mode} next(${R.filter(r=>!r.got).slice(0,1).map(r=>r.x.toFixed(0)+','+r.y.toFixed(0)+','+r.z.toFixed(0)).join('')})`);
    if(P.pgPhase==='landed'||P.pgPhase==='ground') break;
  }
  TOUCH.steerAnalog=0; TOUCH.boost=false; TOUCH.grab=false;
  for(let i=0;i<50;i++) updateSportCamera(1/30);
  HUD._slowT=0; HUD.update(0.016);
  const ar=document.getElementById('altTxt').getBoundingClientRect();
  return {log, phase:P.pgPhase, ring:P.pgRing, score:G.score, t:+t.toFixed(1), x:+P.x.toFixed(1), y:+P.y.toFixed(1), z:+P.z.toFixed(1),
    dl:Math.round(Math.hypot(P.x-LX,P.z-LZ)), alt:document.getElementById('altTxt').textContent, altRect:[Math.round(ar.left),Math.round(ar.top),Math.round(ar.width),Math.round(ar.height)]};
});
console.log(res.log.join('\n'));
console.log('RES', JSON.stringify({phase:res.phase,ring:res.ring,score:res.score,t:res.t,x:res.x,y:res.y,z:res.z,dl:res.dl,alt:res.alt,altRect:res.altRect}));
await pg.waitForTimeout(1500); await pg.screenshot({path:ROOT+'/shots/v19_pg_landed.png'});
console.log('ERRS', errs.join(' | '));
await b.close();
