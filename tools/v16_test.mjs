import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,300)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(1200);
await pg.evaluate(()=>{ localStorage.setItem('snowrush_qual_v1','2k'); });
await pg.tap('#btnStart'); await pg.waitForTimeout(1800);
// 1) 摇杆右推 -> yaw 应减小（屏幕右转）
const r1=await pg.evaluate(async ()=>{
  placePlayer(1); P.vx=Math.sin(P.yaw)*10; P.vz=Math.cos(P.yaw)*10; const y0=P.yaw;
  const pad=document.getElementById('padL'); const rc=pad.getBoundingClientRect();
  const cx=rc.left+rc.width*0.5, cy=rc.top+rc.height*0.55;
  pad.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',clientX:cx,clientY:cy}));
  pad.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',clientX:cx+40,clientY:cy}));
  await new Promise(r=>setTimeout(r,600));
  const out={steerAnalog:+TOUCH.steerAnalog.toFixed(2), steer:+P.steer.toFixed(2), dyaw_joy:+(P.yaw-y0).toFixed(3)};
  pad.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',clientX:cx+40,clientY:cy}));
  return out;
});
console.log('JOY_RIGHT', JSON.stringify(r1));
await pg.evaluate(()=>{ placePlayer(1); P.vx=Math.sin(P.yaw)*10; P.vz=Math.cos(P.yaw)*10; window._y0=P.yaw; });
await pg.keyboard.down('KeyD'); await pg.waitForTimeout(500); await pg.keyboard.up('KeyD');
console.log('KEY_D', await pg.evaluate(()=>JSON.stringify({dyaw:+(P.yaw-window._y0).toFixed(3), steer:+P.steer.toFixed(2)})));
// 2) 雪圈 + 截图
await pg.evaluate(()=>{ G.ride='tube'; P.modelRide=null; rebuildRiderModel(true); placePlayer(1); });
await pg.waitForTimeout(1600);
await pg.screenshot({path:ROOT+'/shots/v16_tube.png'});
// 3) 人形正面特写（手动渲染一帧导出 dataURL）
const data=await pg.evaluate(()=>{
  const m=P.model.root; P.yaw=0; m.rotation.set(0,0,0); m.position.set(P.x,P.y,P.z); m.visible=true;
  const oldPost=POST.enabled; POST.enabled=false;
  W.camera.fov=38; W.camera.updateProjectionMatrix();
  W.camera.position.set(P.x+1.15, P.y+1.25, P.z+2.35); W.camera.lookAt(P.x, P.y+1.0, P.z);
  W.renderer.setPixelRatio(1); W.renderer.setSize(700,820,false);
  W.renderer.render(W.scene, W.camera);
  const url=W.renderer.domElement.toDataURL('image/png');
  W.renderer.setSize(window.innerWidth, window.innerHeight, false); POST.enabled=oldPost; W.camera.fov=66; W.camera.updateProjectionMatrix();
  return url;
});
fs.writeFileSync(ROOT+'/shots/v16_rider_front.png', Buffer.from(data.split(',')[1],'base64'));
// 4) 冰湖
await pg.evaluate(()=>{ G.ride='board'; P.modelRide=null; rebuildRiderModel(true); placePlayer(4); });
await pg.waitForTimeout(1800);
await pg.screenshot({path:ROOT+'/shots/v16_lake.png'});
const r4=await pg.evaluate(()=>{ const tH=terrainH(LAKE.x,LAKE.z); return {terrainAtLake:+tH.toFixed(1), LAKE_Y:LAKE.y, lakeF_c:+lakeF(LAKE.x,LAKE.z).toFixed(2), hasLake:!!W.lake, ramps:W.ramps.length, gy:+P.y.toFixed(1), pz:+P.z.toFixed(0)}; });
console.log('LAKE', JSON.stringify(r4));
// 5) 任务与雪圈/墨屏
const r5=await pg.evaluate(()=>{ startMission('ice'); const a={mis:MIS.id, limit:MIS.limit, bar:!document.getElementById('missionBar').classList.contains('hidden')}; HUD.endMission(null);
  G.quality='ink'; G.maxFPS=0; G._inkCap=false; onQualityChanged(); const ink={cap:G.maxFPS, cls:document.documentElement.classList.contains('ink')};
  G.quality='2k'; onQualityChanged(); const back={cap:G.maxFPS};
  return {a, ink, back, rides:RIDE_ORDER.join(','), hasTube:!!RIDES.tube}; });
console.log('MISC', JSON.stringify(r5), 'ERRS', errs.join('|'));
await b.close();
