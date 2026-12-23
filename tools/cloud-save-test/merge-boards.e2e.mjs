// Real local sign-ins, cloud saves, Storage downloads, SQLite and OS routes.
// The test fixture only accepts a disposable loopback account.
import assert from 'node:assert/strict';
import {createAccount,withDevices} from './live-devices.mjs';
const mode=process.argv[2]||'merge';
const api=(d,path,body)=>d.page.evaluate(async({path,body})=>{
  const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!r.ok)throw Error('API '+path+' '+r.status);
  return r.json();
},{path,body});
const enabled=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state;});
const sync=d=>d.page.evaluate(async()=>{await YWCloud.syncNow();return YWCloud.status().state;});
const read=(d,desk='d1')=>api(d,'core/widgets?desk='+desk);
const put=(d,revision,items,desk='d1')=>api(d,'core/widgets',{op:'layout',desk,revision,items});
const writes=d=>d.requests.filter(x=>x.path.includes('/rpc/warmth_save_commit')||
  (x.path.includes('/storage/')&&!['GET','HEAD','OPTIONS'].includes(x.method)));
const held=d=>d.page.evaluate(()=>!!localStorage.getItem('warmth.cloud.review'));
const top=d=>d.page.locator('#ywcm');
const button=(d,key)=>top(d).locator('[data-do="'+key+'"]');
const action=(d,key)=>button(d,key).click();
const pick=(d,key,side)=>top(d).locator('input[name="'+key+'"][value="'+side+'"]').click();
const here='draft',cloud='saved';
const card=(kind,size='m')=>({kind,size});
const local=[card('clock'),card('tasks'),card('stage')];
const other=[card('tasks'),card('clock','l'),card('agenda'),card('files')];
const approved=[card('tasks'),card('clock','l'),card('files'),card('stage')];
const quiet=[card('month','s')];
const extra=[card('clock'),card('month','s')];
const secret='只在桌機的散步清單',phoneOnly='只在手機的展覽';
async function fits(d){
  assert(await top(d).evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1&&
    el.getBoundingClientRect().x>=-1&&el.getBoundingClientRect().right<=innerWidth+1&&
    el.getBoundingClientRect().height<=innerHeight+1),'dialog does not fit');
  const text=await top(d).textContent();
  assert(!text.includes(secret)&&!text.includes(phoneOnly),'task text in layout comparison');
}
async function ready(d){
  const target=top(d);
  await target.locator('#ywcm-desk,[role="alert"]').first().waitFor({timeout:40000});
  if(await target.locator('[role="alert"]').count())throw Error('comparison failed '+await target.locator('[role="alert"]').textContent());
  await fits(d);
}
async function compare(d){
  await d.click('compare-boards');await ready(d);
}
async function decide(d){
  assert(await button(d,'review').isDisabled());
  await pick(d,'clock',cloud);
  await pick(d,'files',cloud);
  await pick(d,'agenda',here);
  assert(await button(d,'review').isDisabled());
  await pick(d,'order',cloud);
  assert(await button(d,'review').isEnabled());
  await fits(d);
}
const account=await createAccount();
await withDevices(async open=>{
  const a=await open(account.first);
  await api(a,'todos',{title:secret});
  assert.equal((await put(a,0,other)).board.revision,1);
  await put(a,0,extra,'d2');
  await api(a,'core/widgets',{op:'display',desk:'d1',revision:1,source:'files',before:false,enable:true,confirm:true});
  if(mode==='removed'){
    // Pre-existing saved desk directory after d2 was removed. Its old
    // widget record remains in SQLite. The local user still has d2.
    await a.page.evaluate(()=>{
      const {owner}=WarmthOS.widgetContext();
      localStorage.setItem('warmth.vdesk.v1.'+encodeURIComponent(owner),JSON.stringify({
        v:1,active:'d1',desks:[{id:'d1',name:'雲端桌面名稱'},{id:'d3',name:'新桌面'}]
      }));
    });
  }
  assert.equal(await enabled(a),'idle');
  const rev=(await a.status()).cloud.rev;
  assert(rev>0);
  const auth=await account.signIn();
  assert.notEqual(account.first.access_token,auth.access_token);
  const phone=!['desktop','wide'].includes(mode);
  const b=await open(auth,{phone,width:phone?390:1220,name:'隨身手機'});
  await api(b,'todos',{title:phoneOnly});
  await put(b,0,local);
  await put(b,0,quiet,'d2');
  await api(b,'core/widgets',{op:'display',desk:'d1',revision:1,source:'tasks',before:false,enable:true,confirm:true});
  const before=await read(b);
  assert.equal(before.board.revision,1);
  assert(before.allowed.tasks&&!before.allowed.files);
  assert.equal(await enabled(b),'wait');
  assert.equal((await b.status()).cloud.rev,rev);
  await b.shot('start');
  const dialog=top(b),select=dialog.locator('#ywcm-desk');
  const alert=dialog.getByRole('alert');
  const untouched=async()=>{
    assert.deepEqual((await read(b)).board,before.board);
    assert.deepEqual((await read(b,'d2')).board.items,quiet);
    assert(!await held(b));
    assert.deepEqual(writes(b),[]);
  };
  if(mode==='layout'||mode==='wide'){
    for(const [lang,clock] of [['zh-Hant','時鐘'],['zh-Hans','时钟'],['ja','時計'],['ko','시계'],['en','Clock']]){
      await b.page.evaluate(code=>localStorage.setItem('warmth.lang',code),lang);
      await compare(b);
      assert.equal(await dialog.getAttribute('lang'),lang);
      assert.equal(await dialog.locator('.board-query legend').first().textContent(),clock);
      await decide(b);
      for(const stage of ['compare','confirm']){
        if(stage==='confirm')await action(b,'review');
        for(const [width,height] of [[320,568],[740,355],[768,1024],[1240,770]]){
          await b.page.setViewportSize({width,height});
          const issues=await dialog.evaluate(async node=>{
            await document.fonts.ready;
            await new Promise(run=>requestAnimationFrame(()=>requestAnimationFrame(run)));
            const rect=node.getBoundingClientRect(),foot=node.querySelector('footer').getBoundingClientRect();
            const overflow=[];
            if(rect.x< -1||rect.right>innerWidth+1||rect.top< -1||rect.bottom>innerHeight+1)overflow.push('dialog');
            if(foot.top<rect.top-1||foot.bottom>rect.bottom+1)overflow.push('actions');
            for(const el of node.querySelectorAll('button,select,label,legend,fieldset,.pane,.board-preview,.row,footer')){
              if(el.scrollWidth>el.clientWidth+1)overflow.push(el.tagName+' '+el.className);
            }
            return overflow;
          });
          assert.deepEqual(issues,[],[lang,stage,width].join(' '));
          await fits(b);
        }
      }
      await action(b,'revise');await action(b,'back');
    }
    await untouched();
    console.log('✓ 40 multilingual phone, landscape, tablet and desktop layouts');
    return;
  }
  if(mode==='removed'){
    await compare(b);
    assert.deepEqual(await select.locator('option').evaluateAll(options=>options.map(x=>x.value)),['d1']);
    assert(!(await dialog.textContent()).includes('雲端桌面名稱'));
    await decide(b);await action(b,'review');
    await b.page.evaluate(()=>YWCloud.disable());
    await dialog.waitFor({state:'detached'});
    await untouched();
    console.log('✓ omitted deleted cloud desktops and remote labels, closing sync released the preview');
    return;
  }
  if(mode==='local'){
    await compare(b);await decide(b);
    await api(b,'todos',{title:'新待辦'});
    assert(await button(b,'review').isEnabled());
    await put(b,1,extra,'d2');
    await alert.waitFor();
    await action(b,'retry');await ready(b);
    await select.selectOption('d2');
    assert(await button(b,'review').isDisabled());
    assert.equal(await dialog.locator('input').count(),0);
    await action(b,'back');
    assert(!await held(b));assert.deepEqual(writes(b),[]);
    console.log('✓ unrelated change retained choices, changed desk invalidated preview and retry recognized matching layout');
    return;
  }
  if(mode==='cancel'){
    const reached=Promise.withResolvers(),release=Promise.withResolvers(),closed=Promise.withResolvers();
    let n=0;
    b.intercept=async(route,path)=>{
      if(route.request().method()!=='GET'||!path.includes('/object/authenticated/')||++n!==2)return false;
      const r=await route.fetch();
      reached.resolve();
      await release.promise;
      try{await route.fulfill({response:r});}catch{/* the request was cancelled */}
      finally{await r.dispose();closed.resolve();}
      return true;
    };
    try{
      await b.click('compare-boards');
      await reached.promise;
      await b.page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
    }finally{release.resolve();}
    await closed.promise;
    await untouched();
    b.intercept=null;
    await compare(b);await action(b,'back');
    await untouched();
    console.log('✓ cancelled during download, no late reopen or merge, retry available');
    return;
  }
  if(mode==='corrupt'){
    for(const target of [1,2]){
      let n=0;
      b.intercept=async(route,path)=>{
        if(route.request().method()!=='GET'||!path.includes('/object/authenticated/')||++n!==target)return false;
        const r=await route.fetch();
        const bytes=await r.body();
        bytes[20]^=19;
        await route.fulfill({response:r,body:bytes});
        await r.dispose();
        return true;
      };
      await b.click('compare-boards');
      await alert.waitFor();
      assert.equal(n,target);
      assert.equal(await select.count(),0);
      await action(b,'back');await untouched();
    }
    console.log('✓ altered settings and altered SQLite both stopped before comparison');
    return;
  }
  if(mode==='cloud'){
    await compare(b);await decide(b);await action(b,'review');
    await put(a,1,[...other,card('receipts')]);
    assert.equal(await sync(a),'idle');
    assert((await a.status()).cloud.rev>rev);
    await action(b,'add');await alert.waitFor();
    assert.match(await alert.innerText(),/存檔已變更/);
    await b.shot('stale');
    await untouched();
    await action(b,'retry');await ready(b);
    assert.equal(await dialog.locator('input:checked').count(),0);
    assert.equal(await dialog.locator('[name=receipts]').count(),2);
    await action(b,'back');await untouched();
    console.log('✓ newer upload after review prevented local write and cleared old choices');
    return;
  }
  if(mode==='during'||mode==='offline'){
    await compare(b);await decide(b);await action(b,'review');
    if(mode==='offline'){
      b.offline=true;
      await action(b,'add');
      await alert.waitFor({timeout:46000});
      b.offline=false;
      await untouched();
      await action(b,'retry');await ready(b);await action(b,'back');await untouched();
      console.log('✓ offline at final confirmation, no write, online retry succeeds');
      return;
    }
    const arrived=Promise.withResolvers(),release=Promise.withResolvers();
    let n=0;
    b.intercept=async(route,path)=>{
      if(!path.endsWith('/rpc/warmth_save_list')||++n!==1)return false;
      const r=await route.fetch();
      arrived.resolve();await release.promise;
      try{await route.fulfill({response:r});}finally{await r.dispose();}
      return true;
    };
    const moved=[...local].reverse();
    try{
      await action(b,'add');await arrived.promise;
      await put(b,1,moved);
    }finally{release.resolve();}
    await alert.waitFor();
    assert.match(await alert.innerText(),/存檔已變更/);
    assert.deepEqual((await read(b)).board,{id:'d1',revision:2,items:moved});
    assert(!await held(b));assert.deepEqual(writes(b),[]);
    console.log('✓ local edit during final cloud head check retained, no save or upload');
    return;
  }
  if(mode==='hold'){
    await compare(b);await decide(b);await action(b,'review');
    await b.page.evaluate(()=>{
      const orig=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(this===localStorage&&k==='warmth.cloud.review')throw new DOMException('No space','QuotaExceededError');
        return orig.call(this,k,v);
      };
    });
    await action(b,'add');await alert.waitFor();
    assert.match(await alert.innerText(),/空間/);
    await untouched();
    console.log('✓ failed sync hold prevented layout commit');
    return;
  }
  assert(['merge','desktop'].includes(mode));
  await compare(b);
  assert.equal(await select.locator('option').count(),2);
  await b.shot('compare');
  await decide(b);
  await dialog.locator('.board-preview').scrollIntoViewIfNeeded();
  await b.shot('choices');
  await select.selectOption('d2');
  assert(await button(b,'review').isDisabled());
  await pick(b,'clock',here);
  assert(await button(b,'review').isDisabled());
  await select.selectOption('d1');
  assert(await button(b,'review').isEnabled());
  await action(b,'review');
  await fits(b);
  await b.shot('review');
  await action(b,'revise');
  await action(b,'back');
  assert.deepEqual((await read(b)).board,before.board);
  assert(!await held(b));
  assert.deepEqual(writes(b),[]);
  console.log('✓ two logins and two desks, matching revision numbers, opt-in choices, revise and cancel');
  await compare(b);await decide(b);await action(b,'review');
  await action(b,'add');
  await dialog.locator('.count,[role=alert]').first().waitFor({timeout:36000});
  if(await dialog.locator('[role=alert]').count())throw Error('save '+await dialog.locator('[role=alert]').textContent());
  await fits(b);
  await b.shot('done');
  await action(b,'back');
  assert(await held(b));
  await b.click('later');
  await b.page.reload({waitUntil:'domcontentloaded'});
  await b.ready();
  await b.page.waitForFunction(()=>YWCloud.status().state==='wait');
  assert.equal(await sync(b),'wait');
  const after=await read(b);
  assert.deepEqual(after.board,{id:'d1',items:approved,revision:2});
  assert.deepEqual((await read(b,'d2')).board.items,quiet);
  assert.deepEqual(after.allowed,before.allowed);
  assert.equal(after.shortcut,before.shortcut);
  assert(await held(b));
  assert.deepEqual(writes(b),[]);
  assert.deepEqual((await read(a)).board.items,other);
  assert.equal((await a.status()).cloud.rev,rev);
  assert.deepEqual(await b.page.evaluate(()=>YWVecMemApp.db.all('SELECT title FROM todos').map(x=>x.title)),[phoneOnly]);
  console.log('✓ accepted only the reviewed size, extra card and order, held sync, durable reload, grants and other desk unchanged');
});
