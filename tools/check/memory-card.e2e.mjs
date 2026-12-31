// Local SQLite and real canvas. Hold PNG callbacks after encoding to
// simulate an identity, memory or visibility change during export.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(50000);
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, now=new Date(Date.now());
    now.setDate(13);
    const t=now.getTime();
    for (const id of ['archiveA','archiveB'])
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom','同名',?,?,?)",
        id,JSON.stringify({proactiveOff:true}),t,t);
    db.tx(()=>{
      const add=(id,who,txt,rank,at)=>db.run("INSERT INTO memories(id,character_id,kind,content,importance,source,created_at) VALUES(?,?,'event',?,?,'user',?)",
        id,who,txt,rank,at);
      for(let i=1;i<=4;i++)
        add('post'+i,'archiveA','片段'+i+' '+('一同到海邊散步。✨ 👩‍🔬 海の光。별빛 e\u0301 ').repeat(380),5-i,t+i);
      add('omit','archiveA','較早同分',1,t-5);
      add('other','archiveB','別的角色',5,t+6);
    });
    sessionStorage.setItem('warmth.memory.char','archiveA');
    WarmthOS.nav('Memory.html',{});
  });
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Memory"]'));
  const hall=page.frames().find(f=>f.url().includes('/os/Memory.html'));
  await hall.waitForFunction(()=>!window.MM?.S.loading && MM.S.cid==='archiveA' && MM.S.active.length===5);
  await hall.evaluate(()=>{
    const ctrl=window.pics={measures:0,text:[],encodes:0,files:[],state:'hold',urls:[],revoked:[],jobs:[]};
    const card=c=>c.width===1080 && c.height===1350;
    const p=CanvasRenderingContext2D.prototype, measure=p.measureText, fill=p.fillText;
    p.measureText=function(...a){if(card(this.canvas))ctrl.measures++;return measure.apply(this,a);};
    p.fillText=function(text,x,y,...args){
      if(card(this.canvas))ctrl.text.push([text,x,y,measure.call(this,text).width]);
      return fill.call(this,text,x,y,...args);
    };
    const proto=HTMLCanvasElement.prototype,get=proto.getContext,encode=proto.toBlob;
    proto.getContext=function(...args){
      if(card(this)){
        if(ctrl.state==='null')return null;
        if(ctrl.state==='throw')throw Error('no 2d context');
      }
      return get.apply(this,args);
    };
    proto.toBlob=function(callback,...args){
      if(!card(this))return encode.call(this,callback,...args);
      ctrl.encodes++;
      if(ctrl.state==='error')throw Error('codec unavailable');
      if(ctrl.state==='empty'){callback(null);return;}
      return encode.call(this,blob=>{
        if(ctrl.state==='hold')ctrl.jobs.push(()=>callback(blob));
        else callback(blob);
      },...args);
    };
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=blob=>{
      const link=create(blob);
      if(blob?.type==='image/png')ctrl.urls.push(link);
      return link;
    };
    URL.revokeObjectURL=link=>{ctrl.revoked.push(link);return revoke(link);};
    document.addEventListener('click',e=>{
      const link=e.target.closest('a[download]');
      if(!link?.download.endsWith('.png'))return;
      ctrl.files.push(link.download);
      if(ctrl.state!=='go')e.preventDefault();
    });
    MM.go('time');
  });
  const button=hall.locator('[data-m=tlcard]');
  const press=()=>button.evaluate(el=>el.click());
  const hold=()=>hall.waitForFunction(()=>pics.jobs.length>0);
  const release=()=>hall.evaluate(()=>pics.jobs.shift()());
  const output=()=>hall.evaluate(()=>[pics.files.length,pics.urls.length]);
  await press();
  await hold();
  const {text,measures}=await hall.evaluate(()=>({text:pics.text,measures:pics.measures}));
  const body=text.filter(([,x])=>x===130);
  const last=Math.max(...body.map(([,x,y])=>y));
  console.log('Time card',measures,'measurements, last line',last,body.map(([s])=>s.slice(0,4)).join(' '));
  assert.ok(last<1240 && body.length===16);
  assert.ok(measures<=260);
  assert.deepEqual(body.filter(([s])=>s.startsWith('片段')).map(([s])=>s.slice(0,3)),['片段1','片段2','片段3','片段4']);
  assert.equal(body.filter(([s])=>s.endsWith('…')).length,4);
  assert.ok(body.every(([s,x,y,w])=>w<=821 && !/\u200d(?:…)?$|^\p{Mark}/u.test(s)));
  const busy=()=>button.evaluate(b=>[b.disabled,b.getAttribute('aria-busy')]);
  assert.deepEqual(await busy(),[true,'true']);
  await press();
  assert.equal(await hall.evaluate(()=>pics.encodes),1);
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  await release();
  assert.deepEqual(await output(),[0,0]);
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await hall.waitForFunction(()=>!MM.S.loading);
  assert.deepEqual(await busy(),[false,null]);

  const state=v=>hall.evaluate(v=>{pics.text=[];pics.state=v;},v);
  for (const v of ['throw','null','empty','error']) {
    await state(v);
    await press();
    assert.deepEqual(await busy(),[false,null],v);
    assert.deepEqual(await output(),[0,0]);
    assert.match(await hall.locator('#mtoast').textContent(),/無法製作/);
  }
  await state('hold');
  await press();
  await hold();
  const change=async()=>{
    await page.evaluate(()=>{
      const {db,bus}=YWVecMemApp;
      db.run("UPDATE memories SET content='更新內容' WHERE id='post1'");
      bus.publish({type:'memory_change',characterId:'archiveA'});
    });
    await hall.waitForFunction(()=>MM.byId('post1')?.content==='更新內容' && !MM.S.loading);
  };
  await change();
  await release();
  assert.deepEqual(await output(),[0,0],'stale export after an edit');

  // Timelines skip locked records without losing the original or
  // changing its lock. Check the fallback winner for an equal score.
  await hall.evaluate(()=>{
    localStorage.setItem('warmth.mem.meta.archiveA',JSON.stringify({locks:{post2:true}}));
    pics.text=[];
  });
  await press();
  await hold();
  const lines=await hall.evaluate(()=>pics.text.map(t=>t[0]).join(' '));
  assert.ok(!lines.includes('片段2') && lines.includes('較早同分') && lines.includes('更新內容'));
  await hall.evaluate(()=>localStorage.setItem('warmth.mem.meta.archiveA',JSON.stringify({locks:{post1:true}})));
  await release();
  assert.deepEqual(await output(),[0,0],'new lock ignored during export');
  await hall.evaluate(()=>localStorage.removeItem('warmth.mem.meta.archiveA'));

  // Changing to a namesake via the real selector must cancel the old file,
  // even when the new character is already making another card.
  await press();
  await hold();
  const choose=async id=>{
    await hall.locator('[data-m=who]').first().click();
    await hall.locator('[data-m=pick-char][data-id='+id+']').click();
    await hall.waitForFunction(id=>MM.S.cid===id && !MM.S.loading,id);
  };
  await choose('archiveB');
  await hall.evaluate(()=>MM.openMem('other'));
  const single=hall.locator('[data-m=card]');
  await single.click();
  await hall.waitForFunction(()=>pics.jobs.length===2);
  await release();
  assert.deepEqual(await output(),[0,0]);
  assert.ok(await single.isDisabled());
  await hall.locator('.mm-pull').click();
  await release();
  assert.deepEqual(await output(),[0,0],'dismissed detail still exported');

  await choose('archiveA');
  await hall.evaluate(()=>MM.go('time'));
  await state('go');
  const gotFile=page.waitForEvent('download');
  await button.click();
  const download=await gotFile;
  const png=await readFile(await download.path());
  assert.match(download.suggestedFilename(),/紀念卡-同名-.+\.png/);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),1080);
  assert.equal(png.readUInt32BE(20),1350);
  assert.ok(png.length>12000);
  await hall.waitForFunction(()=>pics.revoked.includes(pics.urls[0]));
  assert.deepEqual(await output(),[1,1]);
  assert.equal(await hall.locator('a[download]').count(),0);
  console.log('PNG bytes',png.length);
  await state('hold');
  await press();
  await hold();
  await hall.evaluate(()=>{
    const stale=WOS.isCurrentProfile;
    WOS.isCurrentProfile=()=>false;
    try {pics.jobs.shift()();} finally {WOS.isCurrentProfile=stale;}
  });
  assert.deepEqual(await output(),[1,1],'inactive profile');
  assert.deepEqual(await busy(),[false,null]);
  const original=await page.evaluate(()=>YWVecMemApp.db.get("SELECT content FROM memories WHERE id='post3'").content);
  assert.equal(original,'片段3 '+('一同到海邊散步。✨ 👩‍🔬 海の光。별빛 e\u0301 ').repeat(380));
  console.log('✓ card clipping, locks, stale callbacks, cancellation, retries and PNG download');
},{width:390,height:844});
