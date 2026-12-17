// Two isolated browser profiles exercise the production cloud controller.
// Only the network, account and local file service are fixtures. No external
// accounts, paid services, user files or database resets are involved.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud,mockCloud} from './local-cloud.mjs';

const {browser,context,base,srv}=await localBrowser();
const owner='00000000-0000-4000-8000-000000000001';
const results={},errors=[];

const slot='sqlite:main';
const sync=p=>p.evaluate(()=>YWCloud.syncNow().then(()=>YWCloud.status()));
const status=p=>p.evaluate(()=>YWCloud.status());
const peek=p=>p.evaluate(key=>new TextDecoder().decode(__yuwenLocal.files.get(key)),slot);
const setData=(p,value)=>p.evaluate(([key,text])=>{
  __yuwenLocal.files.set(key,new TextEncoder().encode(text));
  __yuwenDirty(key);
},[slot,value]);
const control=(p,id)=>p.locator('#ywcl [data-a="'+id+'"]').last();
async function confirm(p,id){
  await control(p,id).click();
  await control(p,'yes').click();
}
const fixture=async(db,text='base')=>{
  const c=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const p=await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  const pause=await mockCloud(c,base,db);
  await p.goto(base+'/sync-test');
  await p.evaluate(([base,account,key,text])=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base};
    window.YWIdn={scope:'origin',account,isCurrent:()=>true};
    window.YowenID={accessToken:async()=>'.'+btoa(JSON.stringify({sub:YWIdn.account}))+'.'};
    const bytes=new TextEncoder().encode(text);
    window.__yuwenLocal={
      files:new Map([[key,bytes]]),flush:async()=>{},put:async(k,v)=>__yuwenLocal.files.set(k,v),
      restoreFiles:async files=>{
        const data=new Map(files);
        sessionStorage.setItem('restored',new TextDecoder().decode(data.get(key)));
        __yuwenLocal.files=data;
      }
    };
    localStorage.setItem('warmth.cloud.on',account);
  },[base,owner,slot,text]);
  await p.addScriptTag({url:base+'/yw-cloud-save.js'});
  return {p,pause};
};
async function run(label,fn){
  const before=new Set(browser.contexts());
  let timeout;
  console.log('checking',label);
  try {
    await Promise.race([fn(),new Promise((_,fail)=>{
      timeout=setTimeout(()=>fail(Error('Operation exceeded per-case deadline')),18000);
    })]);
    results[label]='pass';
  }
  catch(e){results[label]='fail';console.log(label,e.message.slice(0,210));}
  finally{
    clearTimeout(timeout);
    for(const c of browser.contexts())if(!before.has(c)){
      await c.unrouteAll({behavior:'ignoreErrors'});
      await c.close();
    }
  }
}
try {
  await run('first sign-in needs consent before any uploads',async()=>{
    const db=cloud(),{p}=await fixture(db);
    await p.evaluate(()=>{
      localStorage.removeItem('warmth.cloud.on');
      document.dispatchEvent(new Event('yowen:authenticated'));
    });
    await p.waitForFunction(()=>YWCloud.status().on || document.querySelector('#ywclt.in [data-a="t-on"]'),
      null,{timeout:11500});
    assert.equal((await status(p)).on,false);
    assert.equal(db.uploads,0);
    await p.locator('#ywclt [data-a="t-on"]').click();
    await control(p,'enable').waitFor();
    assert.match(await p.locator('#ywcl').innerText(),/AI.*(?:金鑰|key)/i);
    assert.equal(db.commits,0);
    await control(p,'later').click();
    await setData(p,'only on this device');
    assert.equal((await sync(p)).on,false);
    assert.equal(db.uploads,0);
    await p.evaluate(()=>YWCloud.open());
    await control(p,'toggle').click();
    await control(p,'enable').waitFor();
    assert.equal((await status(p)).on,false);
    if(process.env.CONSENT_SHOT)await p.screenshot({path:process.env.CONSENT_SHOT});
    await control(p,'enable').click();
    await p.waitForFunction(()=>YWCloud.status().cloud?.rev===1);
    assert.equal(db.commits,1);
    assert.equal((await status(p)).on,true);
  });
  await run('sign-out during list',async()=>{
    const db=cloud(),a=await fixture(db);
    assert.equal((await sync(a.p)).state,'idle');
    const hold=a.pause('warmth_save_list');
    const old=sync(a.p);await hold.entered();
    await a.p.evaluate(()=>document.dispatchEvent(new Event('yowen:logout')));
    hold.resume();await old;
    const current=await status(a.p);
    assert.deepEqual([current.state,current.cloud],['signedout',null]);
  });
  await run('pause the writer during upload',async()=>{
    const db=cloud(),a=await fixture(db);
    const hold=a.pause('summary');
    const old=sync(a.p);await hold.entered();
    await a.p.evaluate(()=>document.dispatchEvent(new Event('yw:writer-paused')));
    hold.resume();await old;
    const current=await status(a.p);
    assert.deepEqual([current.state,current.cloud,db.commits],['signedout',null,0]);
  });
  await run('lost commit receipt',async()=>{
    const db=cloud(),a=await fixture(db);
    await sync(a.p);
    await setData(a.p,'new row');
    db.loseReceipt=true;
    assert.equal((await sync(a.p)).state,'error');
    const next=await sync(a.p);
    assert.deepEqual([next.state,db.commits,db.meta.rev],['idle',2,2]);
    assert.equal(await a.p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.cloud.sync')).rev),2);
  });
  await run('initial version collision limit',async()=>{
    const db=cloud(),a=await fixture(db);
    db.conflicts=3;
    const next=await sync(a.p);
    assert.deepEqual([db.commits,next.state],[2,'error']);
  });
  await run('two devices with simultaneous changes',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await sync(a.p);await sync(b.p);
    assert.equal(db.commits,1);
    await setData(a.p,'draft A');await setData(b.p,'draft B');
    const hold=a.pause('warmth_save_list');
    const racing=sync(a.p);await hold.entered();
    assert.equal((await sync(b.p)).state,'idle');
    hold.resume();
    assert.equal((await racing).state,'wait');
    assert.equal(await peek(a.p),'draft A');
    assert.equal(await peek(b.p),'draft B');
    assert.equal(db.meta.rev,2);
    await a.p.evaluate(()=>YWCloud.open());
    await control(a.p,'later').click();
    await sync(a.p);
    await confirm(a.p,'use-local');
    await a.p.waitForFunction(()=>YWCloud.status().cloud?.rev===3 && YWCloud.status().state==='idle');
    assert.equal(db.meta.rev,3);
  });
  for(const phase of ['before confirmation','while fetching manifest','during download','auto download']){
    await run('local edit '+phase,async()=>{
      const db=cloud(),a=await fixture(db),b=await fixture(db);
      await sync(a.p);await sync(b.p);
      let downloads=0;
      a.p.on('request',req=>{
        if(req.method()==='GET' && new URL(req.url()).pathname.startsWith('/storage/v1/object/'))downloads++;
      });
      if(phase!=='auto download')await setData(a.p,'A');
      await setData(b.p,'B');await sync(b.p);
      if(phase==='auto download'){
        const hold=a.pause('download');
        const saving=sync(a.p);
        await hold.entered();
        await setData(a.p,'A2');
        hold.resume();await saving;
      }else{
        assert.equal((await sync(a.p)).state,'wait');
        if(phase==='before confirmation')await setData(a.p,'A2');
        const h=phase==='during download'?a.pause('download'):
          phase==='while fetching manifest'?a.pause('warmth_save_get'):null;
        await confirm(a.p,'use-cloud');
        if(h){await h.entered();await setData(a.p,'A2');h.resume();}
      }
      await a.p.waitForFunction(()=>(!window.YWCloud && sessionStorage.getItem('restored')!==null) ||
        (window.YWCloud?.status().state==='wait'&&document.querySelector('#ywcl.in [data-a="use-cloud"]')));
      assert.equal(await a.p.evaluate(()=>sessionStorage.getItem('restored')),null,'restore superseded a newer local edit');
      assert.equal(await peek(a.p),'A2');
      if(phase==='while fetching manifest')assert.equal(downloads,0,'local edit already requires confirmation');
      assert.equal(db.meta.rev,2);
      assert.ok(await control(a.p,'use-cloud').isVisible());
    });
  }
  await run('remote edit before confirmation',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await sync(a.p);await sync(b.p);
    await setData(a.p,'A');await setData(b.p,'B');await sync(b.p);
    assert.equal((await sync(a.p)).state,'wait');
    await setData(b.p,'B2');await sync(b.p);
    await confirm(a.p,'use-cloud');
    await a.p.waitForFunction(()=>(!window.YWCloud && sessionStorage.getItem('restored')!==null) ||
      (window.YWCloud?.status().state==='wait'&&document.querySelector('#ywcl.in [data-a="use-cloud"]')));
    assert.equal(await a.p.evaluate(()=>sessionStorage.getItem('restored')),null,'unconfirmed revision was restored');
    assert.equal(await peek(a.p),'A');
    await confirm(a.p,'use-cloud');
    await a.p.waitForFunction(()=>!window.YWCloud && sessionStorage.getItem('restored')==='B2');
  });
  await run('cancelled session cannot authorize a new user',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await sync(a.p);await sync(b.p);
    await setData(a.p,'A');await setData(b.p,'B');await sync(b.p);
    assert.equal((await sync(a.p)).state,'wait');
    await control(a.p,'use-local').click();
    assert.ok(await control(a.p,'yes').isVisible());
    await a.p.evaluate(()=>{
      document.dispatchEvent(new Event('yw:owner-leaving'));
      YWIdn.account='00000000-0000-4000-8000-000000000002';
    });
    const left=await a.p.evaluate(()=>[YWCloud.status().state,YWCloud.status().cloud,!!document.querySelector('#ywcl.in'),!!document.querySelector('#ywcl [data-a=yes]')]);
    assert.deepEqual(left,['signedout',null,false,false]);
    assert.equal(db.commits,2);
  });
  await run('disable while automatic download is pending',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await sync(a.p);await sync(b.p);
    await setData(b.p,'B');await sync(b.p);
    const hold=a.pause('download');
    await a.p.evaluate(()=>{
      YWCloud.syncNow().then(()=>{window.idleAfterSync=true;});
    });
    await hold.entered();
    await a.p.evaluate(()=>YWCloud.disable());
    hold.resume();
    await a.p.waitForFunction(()=>window.idleAfterSync || !window.YWCloud);
    assert.equal(await a.p.evaluate(()=>sessionStorage.getItem('restored')),null);
    assert.equal((await status(a.p)).state,'off');
    assert.equal(await peek(a.p),'base');
  });
  await run('automatic restore retains an undo copy',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    // System colour is a shared, device-local preference. Imported data
    // may change a synced theme, but must not replace this device's choice.
    await a.p.evaluate(()=>localStorage.setItem('warmth.ui.tone','mint'));
    await b.p.evaluate(()=>localStorage.setItem('warmth.ui.tone','aero'));
    await sync(a.p);await sync(b.p);
    await setData(b.p,'newest');await sync(b.p);
    await a.p.evaluate(()=>{YWCloud.syncNow();});
    await a.p.waitForFunction(()=>!window.YWCloud && sessionStorage.getItem('restored')==='newest');
    await a.p.waitForLoadState('domcontentloaded');
    const saved=await a.p.evaluate(()=>new Promise((ok,reject)=>{
      const r=indexedDB.open('warmth-cloud-undo');
      r.onerror=()=>reject(r.error);
      r.onsuccess=()=>{
        const db=r.result;
        const get=db.transaction(db.objectStoreNames[0]).objectStore(db.objectStoreNames[0]).get('last');
        get.onsuccess=()=>{db.close();ok([get.result.uid,get.result.scope,new TextDecoder().decode(get.result.files[0][1])]);};
        get.onerror=()=>reject(get.error);
      };
    }));
    assert.deepEqual(saved,[owner,'origin','base']);
    assert.equal(await a.p.evaluate(()=>localStorage.getItem('warmth.ui.tone')),'mint');
  });
  for(const guarded of [true,false]){
    await run('stale delete on '+(guarded?'versioned':'legacy')+' service',async()=>{
      const db=cloud();
      db.guarded=guarded;
      const a=await fixture(db),b=await fixture(db);
      await sync(a.p);await sync(b.p);
      await a.p.evaluate(()=>YWCloud.open());
      await control(a.p,'del').click();
      await setData(b.p,'fresh revision');await sync(b.p);
      assert.equal(db.meta.rev,2);
      await control(a.p,'yes').click();
      await a.p.waitForFunction(()=>['off','error'].includes(YWCloud.status().state));
      assert.equal(db.deletes,0);
      assert.equal((await status(a.p)).state,'error');
      assert.equal(db.meta.rev,2);
      assert.equal(db.checked,guarded?2:0);
      assert.equal(await peek(a.p),'base');
    });
    await run('confirmed delete on '+(guarded?'versioned':'legacy')+' service',async()=>{
      const db=cloud();
      db.guarded=guarded;
      const a=await fixture(db);
      await sync(a.p);
      await a.p.evaluate(()=>YWCloud.open());
      await confirm(a.p,'del');
      await a.p.waitForFunction(()=>YWCloud.status().state==='off');
      assert.equal(db.deletes,1);
      assert.equal(db.checked,guarded?1:0);
      assert.equal(db.meta,null);
      assert.equal(await peek(a.p),'base');
    });
  }
  await run('rate limit survives edits, manual retry and reconnect; lost receipt is reconciled',async()=>{
    const db=cloud(),a=await fixture(db);
    await sync(a.p);
    const initial=db.lists;
    await setData(a.p,'second');
    const limitedAt=Date.now();
    db.limited=true;
    assert.equal((await sync(a.p)).state,'error');
    await setData(a.p,'third');
    await a.p.evaluate(()=>window.dispatchEvent(new Event('online')));
    await sync(a.p);
    assert.equal(db.lists,initial+1,'no early retry');
    db.loseReceipt=true;
    await a.p.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith('/warmth_save_commit_version'),timeout:10000});
    assert.ok(Date.now()-limitedAt>=6000,'Retry-After is a lower bound');
    await a.p.waitForFunction(()=>YWCloud.status().state==='error' && YWCloud.status().cloud?.rev===1);
    await a.p.evaluate(()=>window.dispatchEvent(new Event('online')));
    await a.p.waitForFunction(()=>YWCloud.status().cloud?.rev===2 && YWCloud.status().state==='idle',null,{timeout:4000});
    assert.deepEqual([db.meta.rev,db.commits],[2,2]);
    assert.equal(await peek(a.p),'third');
  });
  await run('guard failure never sends an unchecked deletion',async()=>{
    const db=cloud(),a=await fixture(db);
    await sync(a.p);
    db.failGuard=true;
    await a.p.evaluate(()=>YWCloud.open());
    await confirm(a.p,'del');
    await a.p.waitForFunction(()=>['off','error'].includes(YWCloud.status().state));
    assert.deepEqual([db.deletes,db.checked,db.meta?.rev],[0,1,1]);
    assert.equal((await status(a.p)).on,true);
  });
  await run('new revision during download',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await sync(a.p);await sync(b.p);
    await setData(b.p,'remote 2');await sync(b.p);
    const hold=a.pause('download');
    await a.p.evaluate(()=>{
      YWCloud.syncNow().then(()=>{window.idleAfterSync=true;});
    });
    await hold.entered();
    await setData(b.p,'remote 3');await sync(b.p);
    hold.resume();
    await a.p.waitForFunction(()=>window.idleAfterSync || !window.YWCloud);
    const state=await a.p.evaluate(()=>window.YWCloud?.status());
    assert.deepEqual([state?.state,state?.cloud?.rev],['wait',3]);
    assert.equal(await peek(a.p),'base');
  });
  await run('recreated slot with identical revision',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db,'fresh B');
    await sync(a.p);
    await setData(a.p,'unpublished A');
    const hold=a.pause('warmth_save_list');
    const pending=sync(a.p);
    await hold.entered();
    db.meta=null;
    await sync(b.p);
    const keep=db.meta.manifest.sig;
    hold.resume();
    const state=await pending;
    assert.deepEqual([state.state,db.meta.rev,db.meta.manifest.sig],['wait',1,keep]);
    assert.equal(await peek(a.p),'unpublished A');
  });
  await run('a newly created slot requires confirmation even for an unchanged device',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db,'new slot');
    await sync(a.p);
    await setData(a.p,'important edit');
    await sync(a.p);
    const updated=db.meta.updated_at;
    db.meta=null;
    await sync(b.p);
    db.meta.updated_at=new Date(Date.parse(updated)+1000).toISOString();
    const outcome=await sync(a.p);
    assert.deepEqual([outcome.state,outcome.cloud.rev],['wait',1]);
    assert.equal(await peek(a.p),'important edit');
    assert.equal(await a.p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.cloud.sync')).rev),2);
    await confirm(a.p,'use-cloud');
    await a.p.waitForFunction(()=>!window.YWCloud && sessionStorage.getItem('restored')==='new slot');
  });
  await run('old or invalid cloud clocks cannot supersede an accepted version',async()=>{
    const db=cloud(),a=await fixture(db);
    await sync(a.p);
    const installed=await a.p.evaluate(()=>localStorage.getItem('warmth.cloud.sync'));
    const original=db.meta.updated_at;
    for(const clock of ['not-a-date',new Date(Date.parse(original)-1).toISOString()]){
      db.meta.updated_at=clock;
      const outcome=await sync(a.p);
      assert.deepEqual([outcome.state,outcome.cloud?.at],['error',original]);
      assert.equal(await a.p.evaluate(()=>localStorage.getItem('warmth.cloud.sync')),installed);
    }
  });
  await run('a delayed write receipt cannot replace a newer receipt from another tab',async()=>{
    const db=cloud(),a=await fixture(db);
    await sync(a.p);
    await setData(a.p,'not the latest');
    const hold=a.pause('warmth_save_commit_version');
    const pending=sync(a.p);
    await hold.entered();
    try{
      await a.p.evaluate(()=>{
        const key='warmth.cloud.sync',record=JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key,JSON.stringify({...record,rev:3,sig:'other tab',updated:new Date().toISOString()}));
      });
    } finally {hold.resume();}
    const outcome=await pending;
    assert.equal(outcome.state,'error');
    assert.notEqual(outcome.cloud?.rev,2);
    assert.equal(await a.p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.cloud.sync')).rev),3);
  });
  await run('new local preference after display',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await sync(a.p);await sync(b.p);
    await setData(a.p,'private');await setData(b.p,'remote');await sync(b.p);
    assert.equal((await sync(a.p)).state,'wait');
    // The same document receives no storage event for its own write.
    await a.p.evaluate(()=>localStorage.setItem('warmth.theme','mint'));
    await confirm(a.p,'use-cloud');
    await a.p.waitForFunction(()=>!window.YWCloud || document.querySelector('#ywcl.in [data-a="use-cloud"]'));
    assert.equal(await a.p.evaluate(()=>localStorage.getItem('warmth.theme')),'mint');
    assert.equal(await peek(a.p),'private');
  });
  await run('invalid metadata does not erase the baseline',async()=>{
    const db=cloud(),a=await fixture(db);
    await sync(a.p);
    const saved=await a.p.evaluate(()=>localStorage.getItem('warmth.cloud.sync'));
    db.badList=[{}];
    const result=await sync(a.p);
    assert.deepEqual([result.on,result.state],[true,'error']);
    assert.equal(await a.p.evaluate(()=>localStorage.getItem('warmth.cloud.sync')),saved);
  });
  await run('stop during local replacement',async()=>{
    const db=cloud(),a=await fixture(db),b=await fixture(db);
    await a.p.evaluate(()=>localStorage.setItem('warmth.theme','aero'));
    await b.p.evaluate(()=>localStorage.setItem('warmth.theme','aero'));
    await sync(a.p);await sync(b.p);
    await b.p.evaluate(()=>localStorage.setItem('warmth.theme','lagoon'));
    await setData(b.p,'newer');await sync(b.p);
    await a.p.evaluate(()=>{
      __yuwenLocal.restoreFiles=async(_files,replace,signal)=>{
        window.staged=localStorage.getItem('warmth.theme');
        if(!replace || !signal)throw Error('no transactional cancellation');
        await new Promise((_,reject)=>signal.addEventListener('abort',()=>{
          window.stopped=true;
          reject(signal.reason);
        },{once:true}));
      };
      YWCloud.syncNow().then(()=>{window.finished=true;});
    });
    await a.p.waitForFunction(()=>window.staged==='lagoon');
    await a.p.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
    await a.p.waitForFunction(()=>window.finished);
    assert.deepEqual(await a.p.evaluate(()=>[window.stopped,YWCloud.status().state,localStorage.getItem('warmth.theme')]),
      [true,'signedout','aero']);
    assert.equal(await peek(a.p),'base');
  });
  console.log(JSON.stringify(results));
  if(process.env.SYNC_OUT)writeFileSync(process.env.SYNC_OUT,JSON.stringify({results,errors},null,2));
  assert.deepEqual(errors,[]);
  assert.ok(Object.values(results).every(v=>v==='pass'));
} finally {await context.close();await browser.close();srv.close();}
