import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:874,height:402},deviceScaleFactor:1,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
await pg.tap('#mapRow .mapBtn[data-map="climb"]'); await pg.waitForTimeout(500);
await pg.tap('#btnStart'); await pg.waitForTimeout(1500);
const log = await pg.evaluate(()=>new Promise(res=>{
  const arr=[]; let n=0;
  KEYS.tuck=true;
  const t0=performance.now();
  function tick(){
    arr.push([Math.round(performance.now()-t0), +G.time.toFixed(3), +P.y.toFixed(2), KEYS.tuck?1:0, TOUCH.brake?1:0, TOUCH.tuck?1:0, +P.climbE.toFixed(3), G.paused?1:0]);
    if(++n<14) setTimeout(tick,100); else { KEYS.tuck=false; res(JSON.stringify(arr)); }
  }
  setTimeout(tick,100);
}));
console.log(log);
console.log('errs', errs.join('|'));
await b.close();
