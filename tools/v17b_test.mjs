import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,220)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(600);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','lite')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(900);
// ---------- 攀岩 ----------
await pg.tap('#mapRow .mapBtn[data-map="climb"]'); await pg.waitForTimeout(1200);
await pg.screenshot({path:ROOT+'/shots/v17_climb_title.png'});
await pg.tap('#btnStart'); await pg.waitForTimeout(1500);
console.log('CLIMB_START', await pg.evaluate(()=>JSON.stringify({sport:G.sport,x:+P.x.toFixed(1),y:+P.y.toFixed(2),z:+P.z.toFixed(1),topY:+W.climb.topY.toFixed(1)})));
console.log('CLIMB_STEP', await pg.evaluate(()=>{ KEYS.tuck=true; const y0=P.y; for(let i=0;i<120;i++) updateClimb(1/60); KEYS.tuck=false; const r1={dy:+(P.y-y0).toFixed(2),E:+P.climbE.toFixed(2)}; KEYS.left=true; const x0=P.x; for(let i=0;i<60;i++) updateClimb(1/60); KEYS.left=false; r1.dx=+(P.x-x0).toFixed(2); P.jumpBufT=0.3; const y1=P.y; const E1=P.climbE; for(let i=0;i<60;i++) updateClimb(1/60); r1.jump=+(P.y-y1).toFixed(2); r1.jumpE=+(E1-P.climbE).toFixed(2); return JSON.stringify(r1); }));
// 爬到半山腰摆拍
await pg.evaluate(()=>{ P.y = W.climb.baseY + 46; P.x = W.climb.cx - 4; P.climbE = 0.72; KEYS.tuck=true; KEYS.left=true; for(let i=0;i<6;i++) updateClimb(1/60); KEYS.tuck=false; KEYS.left=false; for(let i=0;i<80;i++) updateSportCamera(1/30); HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v17_climb_mid.png'}); await pg.evaluate(()=>{ G.paused=false; });
// 低体力回锚点
console.log('CLIMB_STAMINA', await pg.evaluate(()=>{ P.y = W.climb.baseY + 30; P.climbE = 0.001; KEYS.tuck=true; for(let i=0;i<5;i++) updateClimb(1/60); KEYS.tuck=false; return JSON.stringify({y:+(P.y-W.climb.baseY).toFixed(1),E:+P.climbE.toFixed(2)}); }));
await pg.evaluate(()=>{ P.y = W.climb.topY - 0.8; KEYS.tuck=true; for(let i=0;i<40;i++) updateClimb(1/60); KEYS.tuck=false; });
console.log('CLIMB_TOP', await pg.evaluate(()=>JSON.stringify({done:P.climbDone,y:+P.y.toFixed(1),score:G.score,best:G.best.climb})));
await pg.evaluate(()=>{ for(let i=0;i<80;i++) updateSportCamera(1/30); HUD.update(0.016); G.paused=true; }); await pg.waitForTimeout(1400); await pg.screenshot({path:ROOT+'/shots/v17_climb_top.png'}); await pg.evaluate(()=>{ G.paused=false; });
// 暂停菜单切图到翼装
await pg.evaluate(()=>HUD.openPause()); await pg.waitForTimeout(500);
console.log('PAUSE_HAS_MAPROW', await pg.evaluate(()=>document.querySelectorAll('#pMapRow .pBtn').length));
await pg.screenshot({path:ROOT+'/shots/v17_pause_map.png'});
await pg.tap('#pMapRow .pBtn[data-map="wingsuit"]'); await pg.waitForTimeout(1500);
console.log('TO_WING', await pg.evaluate(()=>JSON.stringify({sport:G.sport,started:G.started,paused:G.paused,x:+P.x.toFixed(0),y:+P.y.toFixed(0),z:+P.z.toFixed(0),deckY:+W.wing.deckY.toFixed(0)})));
// ---------- 翼装：确定性步进 ----------
console.log('WING_LAUNCH', await pg.evaluate(()=>{ P.jumpBufT=0.3; const r={}; for(let i=0;i<10;i++) updateWingsuit(1/60); r.fly=P.wsFly; r.sp=+P.speed.toFixed(1); r.vy=+P.vy.toFixed(1); return JSON.stringify(r); }));
console.log('WING_GLIDE', await pg.evaluate(()=>{ let minAlt=1e9; KEYS.tuck=true; for(let i=0;i<180;i++){ updateWingsuit(1/60); minAlt=Math.min(minAlt,P.y-terrainH(P.x,P.z)); } KEYS.tuck=false; return JSON.stringify({fly:P.wsFly,sp:+P.speed.toFixed(1),y:+P.y.toFixed(0),z:+P.z.toFixed(0),alt:Math.round(P.y-terrainH(P.x,P.z)),minAlt:Math.round(minAlt),rings:P.wsRing}); }));
console.log('WING_DIVE', await pg.evaluate(()=>{ let minAlt=1e9; KEYS.brake=true; for(let i=0;i<120;i++){ updateWingsuit(1/60); minAlt=Math.min(minAlt,P.y-terrainH(P.x,P.z)); } KEYS.brake=false; return JSON.stringify({fly:P.wsFly,sp:+P.speed.toFixed(1),pitch:+P.wsPitch.toFixed(2),alt:Math.round(P.y-terrainH(P.x,P.z)),minAlt:Math.round(minAlt),landed:P.wsLanded}); }));
console.log('WING_BOOST', await pg.evaluate(()=>{ KEYS.boost=true; KEYS.tuck=true; const s0=P.speed; for(let i=0;i<90;i++) updateWingsuit(1/60); KEYS.boost=false; KEYS.tuck=false; return JSON.stringify({dsp:+(P.speed-s0).toFixed(1),sp:+P.speed.toFixed(1),fly:P.wsFly,alt:Math.round(P.y-terrainH(P.x,P.z))}); }));
// 穿环（自动对准航线飞 25 秒）
console.log('WING_RINGS', await pg.evaluate(()=>{ placeForSport(); P.jumpBufT=0.3; for(let i=0;i<6;i++) updateWingsuit(1/60); let t=0; KEYS.tuck=false; KEYS.brake=false;
  for(let i=0;i<60*40 && P.wsFly;i++){ const r=W.wsRings.find(r=>!r.got); if(r){ const dy=r.y-P.y, dz=r.z-P.z, dx=r.x-P.x; const dist=Math.hypot(dx,dz); let want=Math.atan2(dx,dz); let d=want-P.yaw; while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2; if(d>0) KEYS.left=true; else KEYS.right=true; KEYS.tuck = dy > -4; KEYS.brake = dy < -16; } updateWingsuit(1/60); t++; }
  KEYS.left=KEYS.right=KEYS.tuck=KEYS.brake=false; return JSON.stringify({rings:P.wsRing+'/'+W.wsRings.length,fly:P.wsFly,landed:P.wsLanded,sec:+(t/60).toFixed(1),score:G.score,alt:Math.round(P.y-terrainH(P.x,P.z))}); }));
// 摆拍：起飞台 + 飞行
await pg.evaluate(()=>{ placeForSport(); applySportVisual(); for(let i=0;i<120;i++) updateSportCamera(1/30); HUD.update(0.016); G.paused=true; }); await pg.waitForTimeout(1500); await pg.screenshot({path:ROOT+'/shots/v17_wing_platform.png'}); await pg.evaluate(()=>{ G.paused=false; });
await pg.evaluate(()=>{ P.jumpBufT=0.3; for(let i=0;i<4;i++) updateWingsuit(1/60); KEYS.tuck=true; for(let i=0;i<330;i++) updateWingsuit(1/60); KEYS.tuck=false; for(let i=0;i<100;i++) updateSportCamera(1/30); HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1500); await pg.screenshot({path:ROOT+'/shots/v17_wing_fly.png'}); await pg.evaluate(()=>{ G.paused=false; });
// 落地测试：安全 vs 摔
console.log('WING_LAND', await pg.evaluate(()=>{ placeForSport(); P.wsFly=true; P.speed=20; P.wsPitch=0.0; P.y=terrainH(P.x+20, P.z+30)+2.0; P.x+=20; P.z+=30; for(let i=0;i<30;i++) updateWingsuit(1/60); return JSON.stringify({fly:P.wsFly,landed:P.wsLanded,score:G.score}); }));
console.log('WING_CRASH', await pg.evaluate(()=>{ placeForSport(); P.wsFly=true; P.speed=55; P.wsPitch=0.3; P.x+=20; P.z+=40; P.y=terrainH(P.x,P.z)+1.8; for(let i=0;i<8;i++) updateWingsuit(1/60); return JSON.stringify({fly:P.wsFly,landed:P.wsLanded,y:+P.y.toFixed(0),wy:+W.wing.y.toFixed(0)}); }));
// 回雪地确认雪上模式未坏
console.log('BACK_SNOW', await pg.evaluate(()=>{ chooseMap('snow'); return JSON.stringify({sport:G.sport,map:G.map,x:+P.x.toFixed(0),z:+P.z.toFixed(0),y:+P.y.toFixed(0),vis:P.model.root.visible}); }));
await pg.waitForTimeout(1600); await pg.screenshot({path:ROOT+'/shots/v17_back_snow.png'});
console.log('ERRS', errs.join(' | '));
await b.close();
