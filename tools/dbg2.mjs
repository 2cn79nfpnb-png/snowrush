import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402},deviceScaleFactor:1,isMobile:true,hasTouch:true });
const pg=await ctx.newPage();
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(1200);
await pg.tap('#btnStart'); await pg.waitForTimeout(1500);
const r=await pg.evaluate(async ()=>{
  placePlayer(1); P.yaw=0; P.vx=12; P.vz=0; // moving +x
  await new Promise(r=>setTimeout(r,250));
  const m=W.camera.matrixWorld.elements;
  const a=new THREE.Vector3(P.x+1,P.y+1.5,P.z).project(W.camera);
  const c=new THREE.Vector3(P.x+3,P.y+1.5,P.z).project(W.camera);
  const b2=new THREE.Vector3(P.x-3,P.y+1.5,P.z).project(W.camera);
  return {camRightX:+m[0].toFixed(2), camRightZ:+m[2].toFixed(2), ndc_plus1x:+a.x.toFixed(2), ndc_plus3x:+c.x.toFixed(2), ndc_minus3x:+b2.x.toFixed(2), yaw:+P.yaw.toFixed(2)};
});
console.log(JSON.stringify(r));
await b.close();
