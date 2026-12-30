// Two isolated test pages. Recreate the legacy state where opt-in is off
// but draft keys remain. Inspect names only until an explicit positive choice.
import assert from 'node:assert/strict';

export async function dormantDraftTests(first,second){
  second.setDefaultTimeout(6500);
  await second.setViewportSize({width:320,height:686});
  const toggle=second.locator('[data-wos=localdraft]');
  const dialog=second.locator('dialog.yw-recovery[open]');
  const content=()=>dialog.innerText();
  const button=name=>dialog.getByRole('button',{name,exact:true});
  const count=()=>second.evaluate(()=>WOS.dormantDrafts()?.count??0);
  const seed=(p,n)=>p.evaluate(n=>{
    // An actual legacy v1 record. Never seed the enabled flag.
    for(let i=0;i<n;i++){
      const key='yw.tabDraft.'+JSON.stringify(['reader',i%2?'group':'direct','old-'+i]);
      const value={v:1,time:Date.now(),text:'舊稿隱私測試 '+i};
      value.check=WOS.draftChecksum(key,value.time,value.text);
      localStorage.setItem('yw.localDraft."reader".'+key,JSON.stringify(value));
    }
  },n);
  async function choose(name,yes){
    let msg;
    second.once('dialog',async d=>{
      msg=d.message();
      if(yes)await d.accept();
      else await d.dismiss();
    });
    await button(name).click();
    assert.match(msg,name==='保留並啟用'?/啟用.*筆舊紀錄/:/永久清除.*筆舊紀錄/);
    assert.doesNotMatch(msg,/舊稿隱私測試|old-\d/);
  }
  async function rowCount(n){
    await second.waitForFunction(n=>{
      const label=document.querySelector('[data-wos=localdraft] .rs')?.textContent||'';
      return n?label.includes('有 '+n+' 筆舊紀錄'):label.includes('已關閉')&&!label.includes('舊紀錄');
    },n);
  }
  await rowCount(0);
  // A 320px viewport scales the 390px canvas. A keyboard or a browser
  // locating the first row must not scroll the shell under the sticky bar
  // and reset it between pointerdown and pointerup. Only the list scrolls.
  const stationary=await toggle.evaluate(async row=>{
    const root=document.querySelector('#stroot'),body=document.body;
    const offsets=()=>[body.scrollTop,body.scrollLeft,root.scrollTop,root.scrollLeft];
    row.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
    const before=offsets();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const r=row.getBoundingClientRect();
    const bar=document.querySelector('.sh-bar').getBoundingClientRect();
    return [...before,...offsets(),r.top>=bar.bottom-1,row.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];
  });
  assert.deepEqual(stationary,[0,0,0,0,0,0,0,0,true,true]);
  await second.evaluate(()=>{
    const get=Storage.prototype.getItem;
    window.recordReads=0;
    window.endAudit=()=>{Storage.prototype.getItem=get;};
    Storage.prototype.getItem=function(k){
      if(this===localStorage && k.startsWith('yw.localDraft."reader".yw.tabDraft.'))recordReads++;
      return get.call(this,k);
    };
    WOS.draftStore('direct',300).set('tab-preserved','本頁的草稿');
  });
  await seed(first,3);
  await rowCount(3);
  assert.deepEqual(await second.evaluate(()=>[
    WOS.localDrafts(true),WOS.draftStore('direct',300).get('old-0'),
    JSON.stringify(WOS.dormantDrafts()),WOS.draftRecovery().items.some(r=>r.shared)
  ]),[false,'','{"count":3}',false]);
  await toggle.click();
  assert.match(await content(),/3 筆舊紀錄/);
  assert.doesNotMatch(await content(),/舊稿隱私測試|old-\d|本頁的草稿/);
  assert.ok(await dialog.evaluate(d=>d.clientWidth>=d.scrollWidth&&
    [...d.querySelectorAll('section,.rec-dormant,button')].every(e=>e.scrollWidth<=e.clientWidth+1)));
  if(process.env.DORMANT_SHOT)await second.screenshot({path:process.env.DORMANT_SHOT,animations:'disabled'});
  await choose('清除舊紀錄',false);
  await choose('保留並啟用',false);
  assert.equal(await count(),3);
  assert.equal(await second.evaluate(()=>WOS.localDrafts()),false);
  // Same page changes don't send a storage event. An older confirmation is
  // still unable to clear a key added after the prompt was prepared.
  await seed(second,4);
  await choose('清除舊紀錄',true);
  assert.match(await content(),/已變動|無法更新/);
  assert.equal(await count(),4);
  await second.evaluate(()=>{
    const remove=Storage.prototype.removeItem;
    window.endFault=()=>{Storage.prototype.removeItem=remove;};
    Storage.prototype.removeItem=function(k){
      if(this===localStorage && k.startsWith('yw.localDraft."reader".yw.tabDraft.'))throw Error('blocked');
      return remove.call(this,k);
    };
  });
  await choose('清除舊紀錄',true);
  assert.match(await content(),/無法更新/);
  assert.equal(await count(),4);
  await second.evaluate(()=>endFault());
  await choose('清除舊紀錄',true);
  assert.match(await content(),/已清除舊紀錄/);
  assert.deepEqual(await second.evaluate(()=>[
    WOS.localDrafts(),WOS.draftStore('direct',300).get('tab-preserved'),
    localStorage.getItem('yw.localDraft."reader-2".1'),recordReads
  ]),[false,'本頁的草稿','其他帳號',0]);
  assert.equal(await count(),0);
  await button('關閉').click();
  await rowCount(0);
  await seed(first,2);
  await rowCount(2);
  await toggle.click();
  await choose('保留並啟用',true);
  assert.equal(await second.evaluate(()=>WOS.localDrafts()),true);
  assert.ok(await second.evaluate(()=>recordReads>0));
  await second.evaluate(()=>endAudit());
  assert.doesNotMatch(await content(),/舊稿隱私測試/);
  const card=dialog.locator('article').filter({hasText:'本機'}).first();
  await card.getByRole('button',{name:'查看草稿'}).click();
  assert.match(await content(),/舊稿隱私測試/);
  await first.waitForFunction(()=>WOS.localDrafts()&&WOS.draftStore('direct',300).get('old-0')==='舊稿隱私測試 0');
  await first.evaluate(()=>WOS.localDrafts(false));
  await dialog.waitFor({state:'detached'});
  await rowCount(0);
  await second.reload();
  await rowCount(0);
  assert.deepEqual(await second.evaluate(()=>[
    WOS.localDrafts(),WOS.draftStore('group',2000).get('old-1'),
    WOS.draftStore('direct',300).get('tab-preserved')
  ]),[false,'','本頁的草稿']);
  // The normal settings switch can lose write access after a successful
  // opt-out. The flag must stay off and the row must show the remainder.
  async function switchMode(expected){
    let asked;
    second.once('dialog',async d=>{asked=d.message();await d.accept();});
    await toggle.click();
    assert.match(asked,expected);
  }
  await switchMode(/以明文/);
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await seed(second,3);
  await second.evaluate(()=>{
    let removals=0;
    const remove=Storage.prototype.removeItem;
    window.endFault=()=>{Storage.prototype.removeItem=remove;};
    Storage.prototype.removeItem=function(k){
      if(this===localStorage && k.startsWith('yw.localDraft."reader".yw.tabDraft.') && ++removals===2)throw Error('blocked');
      return remove.call(this,k);
    };
  });
  await switchMode(/關閉並清除/);
  await second.evaluate(()=>endFault());
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.equal(await count(),2);
  await rowCount(2);
  await toggle.click();
  await choose('清除舊紀錄',true);
  await button('關閉').click();
  await rowCount(0);
  assert.equal(await count(),0);
  await seed(first,1);
  await rowCount(1);
  assert.equal(await second.evaluate(()=>{
    const stale=WOS.dormantDrafts();
    localStorage.setItem('yowen_session',JSON.stringify({id:'another'}));
    let blocked=0;
    for(const fn of [stale.clear,stale.resume])try{fn();}catch{blocked++;}
    return blocked===2&&!WOS.dormantDrafts()&&!WOS.localDrafts(true);
  }),true);
  console.log('✓ 關閉保存後的舊紀錄，確認前不讀取，取消、狀態變更、清除失敗、重試、保留、撤權和跨帳號隔離，包含中途失敗');
}
