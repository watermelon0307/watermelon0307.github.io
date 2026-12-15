// Exercise the real Gallery frame with delayed local responses, an interrupted
// role change, an incoming message and an unavailable archived character.
import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  const baseline=process.env.STATE_BASELINE==='1';
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    localStorage.setItem('warmth.gallery.intro','1');
    for(const [i,name] of ['拾月','日光','雲朵'].entries()){
      const id='room_'+i;
      const data=JSON.stringify({personality:{humor:20+i*30},persona:'這是測試專用的私有設定'});
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,1,1)",id,name,data);
    }
    sessionStorage.setItem('warmth.gallery.char','room_0');
    WarmthOS.nav('Gallery.html',{});
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>
    f.src.includes('Gallery.html')&&f.contentWindow?.IGX?.S?.snap?.characterId==='room_0'),null,{timeout:60000});
  const frame=page.frames().find(f=>f.url().includes('Gallery.html'));
  const result=await frame.evaluate(async before=>{
    const x=IGX,s=x.S,ws=WarmthState;
    const role=n=>x.chars().find(c=>c.id==='room_'+n);
    const api=WOS.api,observed=[];
    let unlock,ready;
    const released=new Promise(r=>unlock=r),waiting=new Promise(r=>ready=r);
    function record(label){
      const p={label,chosen:s.cid,rendered:s.snap?.characterId,stored:sessionStorage.getItem('warmth.gallery.char'),
        busy:document.querySelector('#igav').parentNode.getAttribute('aria-busy')==='true'};
      observed.push(p);
      return p;
    }
    const check=(ok,reason)=>{if(!ok)throw Error(reason+' '+JSON.stringify(observed))};
    if(!before)check(role(0)&&!role(0).data,'full character included');
    WOS.api=async function(path,...args){
      const result=await api.call(this,path,...args);
      if(path==='/api/characters/room_1/state'){ready();await released;}
      return result;
    };
    try{
      const slow=x.setChar(role(1));
      await waiting;
      const pending=record('pending');
      if(!before)check(pending.chosen==='room_0'&&pending.rendered==='room_0'&&pending.busy,'mixed while pending');
      await x.setChar(role(2));
      record('latest');
      unlock();
      await slow;
      const final=record('older completed last');
      check(final.chosen==='room_2'&&final.stored==='room_2'&&!final.busy,'selected role');
      check(final.rendered===(before?'room_1':'room_2'),'out of order result');
    }finally{unlock();WOS.api=api;}
    if(!before){
      WOS.api=function(path,...args){
        if(path==='/api/characters/room_1/state')return Promise.reject(Error('offline'));
        return api.call(this,path,...args);
      };
      try{
        const changed=await x.setChar(role(1));
        const failed=record('unavailable');
        check(changed===false&&failed.chosen===failed.rendered&&failed.chosen==='room_2'&&!failed.busy,'failed switch');
      }finally{WOS.api=api}
      await x.setChar(role(1));
      const again=record('retry');
      check(again.stored===again.chosen&&again.chosen===again.rendered&&again.chosen==='room_1','retry');
      const prior=s.snap;
      await x.archive.reopen({cid:'room_missing',at:Date.now(),v:prior.values.map(()=>19)});
      check(prior===s.snap&&!s.view,'missing role applied to another character');
      const a=record('missing archive');
      check(a.chosen===a.rendered&&a.chosen==='room_1','lost current role');
    }
    return observed;
  },baseline);
  const actions=[];
  if(!baseline){
    // Let the existing desktop event service deliver a local message. The
    // six-second callback must not be redirected to the next character.
    await page.evaluate(()=>YWVecMemApp.bus.publish({type:'message',message:{
      sender:'room_1',id:'room-event',conversationId:'gallery-test',content:'本機測試',createdAt:Date.now(),role:'assistant'
    }}));
    await frame.waitForFunction(()=>!!WOS.__igT,null,{timeout:16000});
    await frame.evaluate(async()=>{
      const x=IGX;
      const ok=await x.setChar(x.chars().find(r=>r.id==='room_2'));
      if(!ok)throw Error('unable to switch after message');
      x.S.hideName=true;
      x.settings.open();
    });
    const button=frame.locator('[data-g="dm-export"]');
    await button.waitFor({timeout:25000});
    const ready=page.waitForEvent('download',{timeout:32000});
    await button.click({timeout:25000});
    const file=await ready,raw=readFileSync(await file.path(),'utf8');
    const exported=JSON.parse(raw);
    assert.equal(exported.characterId,null);
    assert.ok(exported.snapshots.length>0);
    assert.equal(/room_[0-2]|日光|雲朵|拾月/.test(raw+file.suggestedFilename()),false);
    actions.push('download without role identifiers');
    const collected=await frame.evaluate(async()=>{
      const {S:s,hook:h}=IGX,ws=WarmthState;
      const who=i=>IGX.chars().find(c=>c.id==='room_'+i);
      const action=k=>document.querySelector('[data-g="dm-'+k+'"]');
      const done=[];
      function check(ok,name){if(!ok)throw Error(name);done.push(name)}
      const all=ws.readHistory,urls=URL.createObjectURL;
      let downloads=0;
      try{
        ws.readHistory=()=>Promise.reject(Error('read interrupted'));
        URL.createObjectURL=function(...a){downloads++;return urls.apply(this,a)};
        const button=action('export');
        await h['dm-export'](button);
        check(downloads===0&&!button.disabled,'no partial download');
      }finally{ws.readHistory=all;URL.createObjectURL=urls}
      const read=id=>ws.readHistory(id,0,Date.now()+1);
      const first=(await read('room_2')).length,second=(await read('room_1')).length;
      check(first>0&&second>0,'distinct stored histories');
      action('del').click();
      const cancelled=action('del-ok');
      action('cancel').click();
      await h['dm-del-ok'](cancelled);
      check((await read('room_2')).length===first,'cancelled confirmation');
      action('del').click();
      const stale=action('del-ok');
      await IGX.setChar(who(1));
      await h['dm-del-ok'](stale);
      check((await read('room_2')).length===first&&(await read('room_1')).length>=second,'stale confirmation');
      IGX.settings.open();
      await ws.event('room_1',{kind:'chat',capture:false});
      const n=(await read('room_1')).length;
      const del=IDBObjectStore.prototype.delete;
      let abort=false;
      try{
        IDBObjectStore.prototype.delete=function(...args){
          const q=del.apply(this,args);
          if(this.name==='snaps'&&!abort){abort=true;this.transaction.abort()}
          return q;
        };
        action('del').click();
        await h['dm-del-ok'](action('del-ok'));
      }finally{IDBObjectStore.prototype.delete=del}
      check(abort&&(await read('room_1')).length===n&&ws.events('room_1').length>0,'abort retained original');
      action('del').click();
      const submit=action('del-ok');
      await Promise.all([h['dm-del-ok'](submit),h['dm-del-ok'](submit)]);
      check((await read('room_1')).length===0&&ws.events('room_1').length===0,'single confirmed clear');
      check((await read('room_2')).length===first,'other role preserved');
      return done;
    });
    actions.push(...collected);
    await frame.waitForTimeout(6200);
    assert.equal(await frame.evaluate(()=>WarmthState.events('room_2').length),0);
    actions.push('delayed event not redirected');
  }
  assert.deepEqual(errors,[]);
  const report={engine:browser.version(),baseline,result,actions,errors};
  console.log('gallery',result,actions);
  if(process.env.STATE_OUT)writeFileSync(process.env.STATE_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
