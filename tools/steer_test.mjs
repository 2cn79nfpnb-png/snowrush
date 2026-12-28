import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402},deviceScaleFactor:1,isMobile:true,hasTouch:true });
const pg=await ctx.newPage();
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000});
await pg.waitForTimeout(1200);
await pg.tap('#btnStart'); await pg.waitForTimeout(2000);
// 键盘 D：给初速度沿 yaw 向前
await pg.evaluate(()=>{ placePlayer(1); P.vx=Math.sin(P.yaw)*14; P.vz=Math.cos(P.yaw)*14; window._x0=P.x; window._z0=P.z; window._y0=P.yaw; });
await pg.keyboard.down('KeyD'); await pg.waitForTimeout(700); await pg.keyboard.up('KeyD');
const r1=await pg.evaluate(()=>{ const m=W.camera.matrixWorld.elements; const rx=m[0], rz=m[2]; // camera right x,z
  const dpx=P.x-window._x0, dpz=P.z-window._z0; return {dyaw:+(P.yaw-window._y0).toFixed(3), moveDotRight:+(dpx*rx+dpz*rz).toFixed(2), dpx:+dpx.toFixed(2)}; });
console.log('KEY_D', JSON.stringify(r1));
// 触屏左摇杆向右拖
const r2=await pg.evaluate(async ()=>{
  placePlayer(1); P.vx=Math.sin(P.yaw)*14; P.vz=Math.cos(P.yaw)*14;
  const x0=P.x, z0=P.z, y0=P.yaw;
  const pad=document.getElementById('padL'); const rc=pad.getBoundingClientRect();
  const cx=rc.left+rc.width*0.5, cy=rc.top+rc.height*0.55;
  pad.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:7,pointerType:'touch',clientX:cx,clientY:cy}));
  pad.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:7,pointerType:'touch',clientX:cx+40,clientY:cy}));
  await new Promise(r=>setTimeout(r,700));
  const m=W.camera.matrixWorld.elements; const rx=m[0], rz=m[2];
  const dpx=P.x-x0, dpz=P.z-z0;
  pad.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7,pointerType:'touch',clientX:cx+40,clientY:cy}));
  return {dyaw:+(P.yaw-y0).toFixed(3), moveDotRight:+(dpx*rx+dpz*rz).toFixed(2), steer:+TOUCH.steerAnalog.toFixed(2)};
});
console.log('JOY_RIGHT', JSON.stringify(r2));
await b.close();
