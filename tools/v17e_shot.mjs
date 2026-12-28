import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const ctx=await b.newContext({ viewport:{width:900,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true });
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(500);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','2k')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
await pg.tap('#mapRow .mapBtn[data-map="climb"]'); await pg.waitForTimeout(1200);
await pg.tap('#btnStart'); await pg.waitForTimeout(1400);
await pg.evaluate(()=>{  });

await pg.evaluate(()=>{ P.y = W.climb.topY - 0.6; KEYS.tuck=true; for(let i=0;i<30;i++) updateClimb(1/60); KEYS.tuck=false; for(let i=0;i<90;i++) updateSportCamera(1/30); HUD._slowT=0; HUD.update(0.016); G.paused=true; });
await pg.waitForTimeout(1800); await pg.screenshot({path:ROOT+'/shots/v17e_climb_top.png'});
console.log('TOP', await pg.evaluate(()=>JSON.stringify({done:P.climbDone,score:G.score,best:G.best.climb})));
console.log('ERRS', errs.join('|'));
await b.close();
