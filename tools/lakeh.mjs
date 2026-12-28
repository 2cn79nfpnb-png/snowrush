import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const pg=await b.newPage({viewport:{width:400,height:300}});
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
const r=await pg.evaluate(()=>{
  const out={};
  for(const d of [0,60,118,150,180,230,260,300,360]){
    out['z+'+d]=[+terrainH(-520,650+d).toFixed(0), +terrainH(-520,650-d).toFixed(0)];
    out['x+'+d]=[+terrainH(-520+d,650).toFixed(0), +terrainH(-520-d,650).toFixed(0)];
  }
  return out;
});
console.log(JSON.stringify(r));
await b.close();
