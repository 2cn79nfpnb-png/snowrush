import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const pg=await b.newPage(); await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000});
console.log(await pg.evaluate(()=>{
  const out=[]; for(const dz of [0,20,40,60,80,100,140,200,300,450,600]) out.push(dz+':'+Math.round(terrainH(-40,-600+dz)));
  const out2=[]; for(const dx of [-60,-30,0,30,60]) out2.push(dx+':'+Math.round(terrainH(-40+dx,-600+300)));
  return JSON.stringify({profile:out.join(' '),lateral:out2.join(' '),peak:Math.round(terrainH(-40,-600))});
}));
await b.close();
