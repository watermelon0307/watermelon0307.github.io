// Measure the lifetime of pending message IDs inside the real draft store.
// A receipt must release its own key, not a newer peer's copy. No model,
// server mutation or persistent profile is used in this fixture.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
import {localBrowser} from './browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser();
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    localStorage.setItem('yowen_session',JSON.stringify({id:'writer'}));
    const get=Storage.prototype.getItem;
    window.storageReads=0;
    Storage.prototype.getItem=function(key){
      if(this===localStorage)storageReads++;
      return get.call(this,key);
    };
  });
  await page.goto(base+'/os/Settings.dc.html#device',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WOS?.draftOwner()==='writer');
  const report=await page.evaluate(async()=>{
    const who=WOS.draftOwner(), samples=[];
    const isOp=k=>typeof k==='string'&&k.startsWith('yw.tabDraft.')&&k.includes('"outgoing"');
    const maps=new Set(),set=Map.prototype.set;
    const store=WOS.draftStore('outgoing',4000);
    await store.ready;
    Map.prototype.set=function(k,value){
      if(isOp(k))maps.add(this);
      return set.call(this,k,value);
    };
    const held=()=>Array.from(maps,m=>Array.from(m.keys()).filter(isOp).length).reduce((a,b)=>a+b,0);
    try{
      let id;
      for(const local of [false,true]){
        if(WOS.localDrafts(local)!==local)throw Error('draft preference');
        const n=192,start=performance.now();
        storageReads=0;
        for(let i=0;i<n;i++){
          id=WOS.beginMessage('尚未確認的內容 '+i);
          if(!id)throw Error('missing operation');
          WOS.confirmMessage(id,who);
        }
        samples.push({local,n,ms:Math.round(performance.now()-start),reads:storageReads/n,held:held()});
        if(WOS.draftRecovery().items.some(item=>item.kind==='outgoing'))throw Error('stale outbox');
      }
      // Unavailable storage must not allocate an unreachable in-memory
      // entry for every retry. The actual composer stays intact.
      const put=Storage.prototype.setItem;
      let failed=0;
      Storage.prototype.setItem=function(k,v){
        if(String(k).includes('"outgoing"'))throw new DOMException('test','QuotaExceededError');
        return put.call(this,k,v);
      };
      try {
        for(let i=0;i<12;i++)if(WOS.beginMessage('請保留輸入內容')===null)failed++;
      } finally { Storage.prototype.setItem=put; }
      const leaked=held();
      const pending=WOS.beginMessage('收據還沒回來');
      WOS.confirmMessage(pending,'not-writer');
      const retained=store.get(pending);
      WOS.confirmMessage(pending,who);
      const ack=store.get(pending);
      // Same ID now belongs to a different draft version. A late duplicate
      // receipt must not erase it even once the original ID is released.
      if(!store.saveNow(pending,'保留其他分頁版本'))throw Error('peer write');
      WOS.confirmMessage(pending,who);
      const peer=store.get(pending);
      const prior=window.YWIdn;
      window.YWIdn={isCurrent:()=>false};
      let inactive;
      try { inactive=WOS.beginMessage('錯誤身分'); }
      finally {window.YWIdn=prior;}
      const oversized=WOS.beginMessage('字'.repeat(4001));
      return {samples,failed,leaked,retained,ack,peer,inactive,oversized};
    }finally{Map.prototype.set=set;}
  });
  console.log(JSON.stringify(report));
  assert.equal(report.retained,'收據還沒回來');
  assert.equal(report.ack,'');
  assert.equal(report.peer,'保留其他分頁版本');
  assert.equal(report.inactive,null);
  assert.equal(report.oversized,null);
  assert.equal(report.failed,12);
  assert.equal(report.leaked,0,'a rejected send has no reachable operation ID');
  for(const {held,reads} of report.samples){
    assert.equal(held,0,'completed operations must not accumulate');
    assert.ok(reads<50,'avoid re-reading identity or consent in the same lookup');
  }
}finally{await browser.close();srv.close();}

// Exercise the actual composer. Only fail writes for the message backup,
// so the draft remains restorable and no send is acknowledged by mistake.
await withAngel(async page=>{
  const id=await page.evaluate(async()=>{
    angelAdd('sky',{age:29});angelAdd('wind',{age:26});
    const c=await api('conversations',{members:['sky','wind'],title:'紙飛機'});
    await api('conversations/'+c.id,{settings:{speakMode:'mention'}},'PUT');
    WarmthOS.nav('Group.html',{});
    return c.id;
  });
  const win=page.locator('.wos-win.top.ready[data-page="Group"] iframe');
  const f=await (await win.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(id=>window.GR?.S.groups.some(g=>g.id===id),id);
  assert.ok(await f.evaluate(id=>GR.openGroup(id),id));
  for(const local of [false,true]){
    const text='留在輸入框 '+(local?'本機':'分頁');
    assert.equal(await f.evaluate(on=>WOS.localDrafts(on),local),local);
    await f.locator('#gdraft').fill(text);
    const recovered=await f.evaluate(async id=>{
      const count=GR.S.msgs.length,put=Storage.prototype.setItem;
      const n=()=>top.YWVecMemApp.db.get('SELECT COUNT(*) AS n FROM messages WHERE conversation_id=?',id).n;
      const rows=n();
      let refused=0;
      Storage.prototype.setItem=function(k,v){
        if(String(k).includes('"outgoing"')){
          refused++;
          throw new DOMException('fixture','QuotaExceededError');
        }
        return put.call(this,k,v);
      };
      try { await GR.send(); }
      finally { Storage.prototype.setItem=put; }
      return {
        tried:refused>0,same:GR.S.msgs.length===count && n()===rows,
        draft:WOS.draftStore('group',4000).get(id),text:document.getElementById('gdraft').value
      };
    },id);
    assert.deepEqual(recovered,{tried:true,same:true,draft:text,text});
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ blocked storage keeps the text and group draft without posting');
});
