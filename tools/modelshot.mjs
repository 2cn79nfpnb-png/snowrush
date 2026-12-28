import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402},deviceScaleFactor:1,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('ERR',String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(1000);
await pg.evaluate(()=>{ localStorage.setItem('snowrush_qual_v1','2k'); G.quality='2k'; });
await pg.tap('#btnStart'); await pg.waitForTimeout(1500);
for (const ride of ['ski','tube']) {
  const data=await pg.evaluate(async (ride)=>{
    G.ride=ride; P.modelRide=null; rebuildRiderModel(true);
    placePlayer(3); P.vx=P.vz=0; P.speed=0;
    await new Promise(r=>setTimeout(r,500));
    const m=P.model.root; m.position.set(P.x,P.y,P.z); m.rotation.set(0,Math.PI+0.45,0); m.visible=true;
    const oldPost=POST.enabled, oldFov=W.camera.fov;
    POST.enabled=false; W.camera.fov=30; W.camera.updateProjectionMatrix();
    W.camera.position.set(P.x+2.4, P.y+1.35, P.z-3.6); W.camera.lookAt(P.x, P.y+0.95, P.z);
    const ow=W.renderer.domElement.width, oh=W.renderer.domElement.height, opr=RES.pr;
    W.renderer.setPixelRatio(1); W.renderer.setSize(640,760,false);
    W.renderer.render(W.scene, W.camera);
    const url=W.renderer.domElement.toDataURL('image/png');
    W.renderer.setPixelRatio(opr); W.renderer.setSize(window.innerWidth, window.innerHeight, false);
    POST.enabled=oldPost; W.camera.fov=oldFov; W.camera.updateProjectionMatrix();
    return url;
  }, ride);
  fs.writeFileSync(ROOT+'/shots/v16_model_'+ride+'.png', Buffer.from(data.split(',')[1],'base64'));
  console.log('saved', ride);
}
await b.close();
