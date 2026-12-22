#!/usr/bin/env node
/* 相簿自動收／補收（os/album-auto.js、GET /api/album/pictures）：真的 App、拋棄式資料、只連本機
   PLAYWRIGHT_MODULE=… node tools/check/album-auto.e2e.mjs ；SHOTS=資料夾、SIZE=ipad／small、TONE=night */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const ipad=process.env.SIZE==='ipad',tone=process.env.TONE||'mist',dir=process.env.SHOTS;
if(dir)mkdirSync(dir,{recursive:true});
await withAngel(async page=>{
  const setup=await page.evaluate(async tone=>{
    localStorage.setItem('warmth.ui.tone',tone);
    const app=YWVecMemApp,db=app.db;db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,nickname:'小滿',adult:true});
    angelAdd('shen',{relation:'朋友'});db.run("UPDATE characters SET name='沈硯' WHERE id='shen'");
    let hue=0;
    window.pic=async()=>{const c=document.createElement('canvas');c.width=c.height=240;const g=c.getContext('2d'),h=(hue+=47)%360,b=g.createLinearGradient(0,0,240,240);b.addColorStop(0,`hsl(${h},55%,72%)`);b.addColorStop(1,`hsl(${(h+60)%360},45%,45%)`);g.fillStyle=b;g.fillRect(0,0,240,240);g.fillStyle='#fff9';g.beginPath();g.arc(60+hue%120,80,34,0,7);g.fill();
      const blob=await new Promise(r=>c.toBlob(r,'image/png')),f=new FormData();f.append('file',blob,'p.png');
      const r=await fetch('/api/upload',{method:'POST',body:f});const j=await r.json();if(!r.ok)throw Error(JSON.stringify(j));return j.url;};
    const conv='c_test',t0=Date.now()-40*864e5;let n=0;
    db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','','[\"shen\"]','{}',?,?)",conv,t0,Date.now());
    window.msg=(o)=>{const id='m_t'+(++n);db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)",id,conv,o.s||'user',o.k||'text',o.c||'嗯',JSON.stringify(o.m||{}),o.at||t0+n*1000);return id;};
    const u={old:await pic(),ta:await pic(),sticker:await pic(),gone:await pic(),recalled:await pic(),screen:await pic(),drawn:await pic()};
    msg({k:'image',c:u.old});
    msg({s:'shen',m:{action:{type:'photo',image:u.ta},avatar:u.sticker},c:'給你看'});
    msg({s:'shen',k:'sticker',c:u.sticker});
    msg({k:'image',c:u.recalled,m:{recalled:true}});
    const del=msg({k:'image',c:u.gone});db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),del);
    for(let i=0;i<4300;i++)msg({});   // 遠超過最近 100 則，也超過一段 4000 則
    const scr=msg({k:'image',c:u.screen});localStorage.setItem('yw.screen.pending',JSON.stringify([{id:scr,conv}]));
    db.run("INSERT INTO ai_photos(id,character_id,message_id,url,caption,created_at) VALUES('ph_1','shen',NULL,?,'窗邊的盆栽',?)",u.drawn,t0);
    return {u,conv};
  },tone);
  const nav=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Album.html'));
    let a;for(let i=0;i<100&&!(a=page.frames().find(x=>x.url().includes('/Album.html')));i++)await page.waitForTimeout(100);
    await a.waitForFunction(()=>window.WarmthAlbum&&window.WarmthAlbumAuto&&document.querySelector('#al-nav button'));return a;};
  const a=await nav();
  const rows=()=>a.evaluate(async()=>(await WarmthAlbum.all()).map(p=>({id:p.id,o:p.origin,ai:p.ai,priv:p.priv,del:!!p.del,src:p.src,name:p.name,at:p.at})));
  const shot=async n=>{if(dir){await page.waitForTimeout(900);await page.screenshot({path:dir+'/'+n+(ipad?'-ipad':process.env.SIZE==='small'?'-small':'')+(tone==='night'?'-night':'')+'.png'});}};
  await a.waitForTimeout(1600);
  assert.equal((await rows()).length,0,'預設不會自己收');
  // 1) 打開前先講清楚
  await a.locator('#al-nav button',{hasText:'管理'}).click();
  const sw=a.getByRole('switch',{name:'自動收進相簿'});
  await sw.waitFor();await shot('xi7-manage');
  await sw.click();
  await a.getByText('你刪掉的不會再收回來').waitFor();
  assert.equal((await a.evaluate(()=>WarmthAlbumAuto.state())).on,false);
  await shot('xi7-explain');
  await a.getByRole('button',{name:'打開',exact:true}).click();
  await a.waitForFunction(async()=>(await WarmthAlbumAuto.state()).on);
  // 2) 補收以前的（4000 多則以前）
  await a.locator('.sheet').waitFor({state:'detached'});
  await a.getByRole('button',{name:/補收以前的圖/}).click();
  await a.getByRole('button',{name:'開始收'}).click();
  await a.getByText(/收進 3 張/).first().waitFor({timeout:30000}).catch(async e=>{console.log('sheet:',await a.locator('.sheet').allInnerTexts(),await a.evaluate(()=>WarmthAlbumAuto.state()),await rows());throw e;});
  await shot('xi7-done');
  let r=await rows();
  const o=k=>'chat:'+setup.u[k];
  assert.deepEqual(r.map(x=>x.o).sort(),[o('old'),o('ta'),o('drawn')].sort(),'貼圖、收回、刪掉、螢幕畫面都不收');
  assert.deepEqual([r.find(x=>x.o===o('old')).ai,r.find(x=>x.o===o('ta')).ai,r.find(x=>x.o===o('drawn')).ai],[false,true,true]);
  await a.getByRole('button',{name:'好',exact:true}).click();await a.locator('.sheet').waitFor({state:'detached'});
  // 3) 私密的維持私密、永久刪掉的不會再回來；上鎖時也一樣
  await a.evaluate(async([old,ta])=>{const db=WarmthAlbum,id=async x=>(await db.all()).find(p=>p.origin===x).id;
    if(!await db.setLock('4826'))throw Error('pin');
    const i=await id(old);await db.patch([i],p=>{p.priv=true;});
    const j=await id(ta);await db.trash([j]);await db.destroy([j]);db.lock();},[o('old'),o('ta')]);
  let again=await a.evaluate(()=>WarmthAlbumAuto.run({all:true,chat:true,drawn:true}));
  assert.deepEqual([again.got,again.gone],[0,1]);
  r=await rows();
  assert.equal(r.filter(x=>x.o===o('old')).length,1);assert.equal(r.find(x=>x.o===o('old')).priv,true);
  assert.ok(!r.some(x=>x.o===o('ta')));
  // 4) 新的聊天圖片、AI 畫的圖自動進來（只收打開之後的）
  await page.evaluate(async()=>{const n=await pic(),d=await pic();window.newOnes=[n,d];msg({k:'image',c:n,at:Date.now()});
    YWVecMemApp.db.run("INSERT INTO ai_photos(id,character_id,message_id,url,caption,created_at) VALUES('ph_2','shen',NULL,?,'傍晚的街道',?)",d,Date.now());
    YWVecMemApp.now=()=>new Date();});
  await a.evaluate(()=>location.reload());await page.waitForTimeout(400);
  for(let i=0;i<60;i++){await a.waitForTimeout(300);if((await a.evaluate(async()=>window.WarmthAlbumAuto?(await WarmthAlbum.all()).length:0).catch(()=>0))===4)break;}
  const fresh=await page.evaluate(()=>window.newOnes.map(x=>'chat:'+x));
  r=await rows();if(!fresh.every(x=>r.some(p=>p.o===x)))console.log(fresh,r,await a.evaluate(()=>WarmthAlbumAuto.state()));assert.ok(fresh.every(x=>r.some(p=>p.o===x&&!p.priv)));
  // 5) 要收回以前刪掉的，得自己按
  again=await a.evaluate(()=>WarmthAlbumAuto.run({all:true,back:true,chat:true,drawn:true}));
  assert.equal(again.got,1);assert.ok((await rows()).some(x=>x.o===o('ta')));
  await a.waitForFunction(()=>document.querySelectorAll('#al-tabs [data-id]').length>=3);
  await shot('xi7-photos');
  // 從雲端下載回來的那份沒有來源：不能又多一張；也不能說成「你刪掉的」。原檔不見了要照實算
  await a.evaluate(async x=>{const db=WarmthAlbum,p=(await db.all()).find(p=>p.origin===x);await db.patch([p.id],p=>{p.origin='';});},o('ta'));
  await page.evaluate(()=>{msg({k:'image',c:'/uploads/u_nothere0000.png'});});
  again=await a.evaluate(()=>WarmthAlbumAuto.run({all:true,chat:true,drawn:true}));
  assert.deepEqual([again.got,again.lost],[0,1]);
  again=await a.evaluate(()=>WarmthAlbumAuto.run({all:true,chat:true,drawn:true}));
  assert.deepEqual([again.got,again.lost],[0,1]);
  // 6) 關掉之後就不收
  await a.evaluate(()=>WarmthAlbumAuto.set({on:false}));
  await page.evaluate(async()=>{msg({k:'image',c:await pic(),at:Date.now()});});
  await a.evaluate(()=>location.reload());await page.waitForTimeout(3000);
  assert.equal((await rows()).length,5);
  // 路由只讀、不列其他東西
  const raw=await page.evaluate(()=>api('album/pictures'));
  assert.ok(raw.items.every(m=>m.kind!=='sticker'));
  const tip=await page.evaluate(async()=>[(await api('album/pictures?since='+(Date.now()-864e5))).next,(await api('album/pictures?since=1')).next]);
  assert.equal(tip[0],0,'更早的都不符合時間就不再翻');assert.ok(tip[1]>0,'還有符合的要繼續翻');
  console.log('album-auto e2e: OK '+tone+(ipad?' ipad':' phone'));
},ipad?{width:820,height:1180}:process.env.SIZE==='small'?{width:320,height:640}:{width:390,height:844});
