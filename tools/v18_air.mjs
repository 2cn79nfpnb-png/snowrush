import { chromium } from '/opt/vm/preinstall/npm-global/lib/node_modules/playwright/index.mjs';
const ROOT='/home/user/Doubao/chats/38462061430585602/SnowRush';
const b=await chromium.launch({ executablePath:'/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
const pg=await b.newPage(); pg.on('pageerror',e=>console.log('ERR',String(e).slice(0,200)));
await pg.goto('file://'+ROOT+'/dist/index.html',{waitUntil:'load',timeout:120000});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(500);
await pg.evaluate(()=>localStorage.setItem('snowrush_qual_v1','lite')); await pg.reload({waitUntil:'load'});
await pg.waitForSelector('#start',{state:'visible',timeout:120000}); await pg.waitForTimeout(700);
// 找一个凸坡/断崖：扫描地形曲率
console.log('CLIFFS', await pg.evaluate(()=>{
  const out=[]; for(let z=-1200; z<1200 && out.length<8; z+=37){ for(let x=-1200;x<1200;x+=37){
    const h0=terrainH(x,z), h1=terrainH(x+6,z), h2=terrainH(x+12,z), h3=terrainH(x+24,z), h4=terrainH(x+40,z);
    const d1=h1-h0, d2=h3-h0;
    if (d1 < -1.2 && d2 < d1*1.6 && h0 > 100) out.push([x,z,+h0.toFixed(0),+d1.toFixed(2),+d2.toFixed(2)]);
  } }
  return JSON.stringify(out);
}));
// 模拟：沿 x 前进冲出落差
console.log('LAUNCH', await pg.evaluate(()=>{
  const res=[];
  const spots=[[200,600],[450,300],[-300,500],[0,-200],[600,-400]];
  for(const [x,z] of spots){
    placePlayer(0); P.x=x; P.z=z; P.y=terrainH(x,z); P.yaw=Math.PI/2; P.vx=22; P.vz=0; P.speed=22; P.grounded=true; P.vyGround=0;
    let air=0, maxAlt=0, t=0;
    for(let i=0;i<180;i++){ updatePlayer(1/60); t+=1/60; if(!P.grounded){ air+=1/60; maxAlt=Math.max(maxAlt, P.y-(terrainH(P.x,P.z)+rampExtra(P.x,P.z))); } if(P.grounded && air>0.2) break; }
    res.push({x,z,air:+air.toFixed(2),maxAlt:+maxAlt.toFixed(2)});
  }
  return JSON.stringify(res);
}));
// 手动构造一个悬崖：把玩家放在一处陡降边缘并给速度
console.log('MANUAL', await pg.evaluate(()=>{
  placePlayer(0);
  // 找局部最陡下降
  let best=null;
  for(let z=-1400;z<1400;z+=11){ for(let x=-1400;x<1400;x+=11){
    const h0=terrainH(x,z), h1=terrainH(x+3.2,z);
    const d=h1-h0; if(!best || d<best.d) best={x,z,d};
  }}
  const {x,z}=best; P.x=x-6; P.z=z; P.y=terrainH(x-6,z); P.yaw=Math.PI/2; P.vx=20; P.vz=0; P.grounded=true; P.vyGround=0;
  const trace=[]; let air=0;
  for(let i=0;i<150;i++){ updatePlayer(1/60); if(!P.grounded) air+=1/60; if(i%6===0) trace.push([+P.x.toFixed(1),+P.y.toFixed(1),P.grounded?1:0,+P.vy.toFixed(1)]); if(P.grounded&&air>0.15) break; }
  return JSON.stringify({dropAcross3m:+best.d.toFixed(2),air:+air.toFixed(1),trace:trace.slice(0,10)});
}));
await b.close();
