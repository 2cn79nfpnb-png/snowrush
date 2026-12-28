import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const pg=await b.newPage(); pg.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,300)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(500);
await pg.evaluate(()=>{ localStorage.setItem('snowrush_qual_v1','lite'); }); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(600);
await pg.evaluate(()=>{ chooseMap('wingsuit'); G.started=true; document.getElementById('start').style.display='none'; });
console.log('RINGS', await pg.evaluate(()=>JSON.stringify(W.wsRings.map(r=>({x:Math.round(r.x),y:Math.round(r.y),z:Math.round(r.z),alt:Math.round(r.y-terrainH(r.x,r.z))})))));
console.log('LANDTRACE', await pg.evaluate(()=>{ placeForSport(); P.wsFly=true; P.speed=20; P.wsPitch=0; P.x+=20; P.z+=30; const gy0=terrainH(P.x,P.z); P.y=gy0+2.0; const tr=[]; for(let i=0;i<30;i++){ updateWingsuit(1/60); if(i%4===0) tr.push([+P.y.toFixed(2),+terrainH(P.x,P.z).toFixed(2),+P.speed.toFixed(1),+P.wsPitch.toFixed(2),P.wsFly?1:0,P.wsLanded?1:0]); } return JSON.stringify({gy0:+gy0.toFixed(1),fly:P.wsFly,landed:P.wsLanded,tr}); }));
// 自动驾驶逐环追踪
console.log('AUTO', await pg.evaluate(()=>{ placeForSport(); P.jumpBufT=0.3; for(let i=0;i<3;i++) updateWingsuit(1/60); const log=[]; let lastRing=0;
  for(let i=0;i<60*40 && P.wsFly;i++){ const r=W.wsRings.find(r=>!r.got); if(r){ const dy=r.y-P.y, dx=r.x-P.x, dz=r.z-P.z; const dist=Math.hypot(dx,dz); let d=Math.atan2(dx,dz)-P.yaw; while(d>Math.PI)d-=6.2832; while(d<-Math.PI)d+=6.2832;
      KEYS.left = d>0.03; KEYS.right = d<-0.03;
      // 期望下滑角：让航线指向环（考虑下沉）
      const wantPitch = Math.max(-0.42, Math.min(0.30, Math.atan2(dy + 2.2*dist/Math.max(P.speed,15), dist)));
      KEYS.tuck = P.wsPitch > wantPitch + 0.04; KEYS.brake = P.wsPitch < wantPitch - 0.04;
    } updateWingsuit(1/60);
    if(P.wsRing!==lastRing){ lastRing=P.wsRing; log.push('ring'+lastRing+'@'+(i/60).toFixed(1)+'s alt'+(P.y-terrainH(P.x,P.z)).toFixed(0)); }
    if(i%120===0) log.push('t'+(i/60).toFixed(0)+' alt'+(P.y-terrainH(P.x,P.z)).toFixed(0)+' sp'+P.speed.toFixed(0)+' fly'+(P.wsFly?1:0));
  }
  KEYS.left=KEYS.right=KEYS.tuck=KEYS.brake=false;
  return JSON.stringify({rings:P.wsRing,fly:P.wsFly,landed:P.wsLanded,log}); }));
await b.close();
