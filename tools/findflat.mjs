import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
const pg=await b.newPage({viewport:{width:400,height:300}});
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(800);
const r=await pg.evaluate(()=>{
  const res=[];
  for(let x=-860;x<=360;x+=60) for(let z=260;z<=1240;z+=60){
    if(Math.hypot(x-120,z-975)<180) continue; // 小镇
    if(Math.hypot(x+520,z-650)<250) continue; // 当前湖影响区
    const h0=terrainH(x,z); let mx=0,mn=1e9,skip=false;
    for(const [dx,dz] of [[140,0],[-140,0],[0,140],[0,-140],[100,100],[-100,-100],[100,-100],[-100,100],[210,0],[-210,0],[0,210],[0,-210]]){
      const px=x+dx,pz=z+dz;
      if(Math.abs(px)>1420||Math.abs(pz)>1420){skip=true;break;}
      const h=terrainH(px,pz); mx=Math.max(mx,Math.abs(h-h0)); mn=Math.min(mn,h);
    }
    if(skip) continue;
    res.push([+mx.toFixed(0), x, z, +h0.toFixed(0)]);
  }
  res.sort((a,b)=>a[0]-b[0]);
  return res.slice(0,12);
});
console.log(JSON.stringify(r));
await b.close();
