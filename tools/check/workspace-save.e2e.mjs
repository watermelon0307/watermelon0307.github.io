// 真實瀏覽器分頁與帳號隔離儲存。只用回環伺服器和測試值，無雲端或模型請求。
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {page,context,browser,base,srv}=await localBrowser();
const errors=[], key='warmth.workspace.v1', bak=key+'.bak', J=JSON.stringify;
const pin={type:'todo',ref:'test-one',at:1,extra:'kept'};
const initial={v:1,pins:[pin],scratch:'初稿',layout:{hidden:['files'],position:4},updatedAt:1,extra:{future:true}};
const notice=()=>page.locator('#ws-note').textContent();
const field=()=>page.locator('#ws-s').inputValue();
// Chromium 可讓不同分頁的 localStorage 快取在不同程序生效。先向寫入端取到同步結果，仍要求另一分頁在期限內逐字一致。
// 寫入端若根本沒寫成功，下面比對預期值的斷言仍會失敗。故障測試時觀察用的是故障注入之前的讀取函式。
async function replicated(k) {
  const localText=await page.evaluate(k=>window.workTest?.read ? workTest.read(k) : localStorage.getItem(k),k);
  await peer.waitForFunction(([k,exact])=>localStorage.getItem(k)===exact,[k,localText],{timeout:3000});
  const peerText=await peer.evaluate(k=>localStorage.getItem(k),k);
  assert.equal(peerText,localText,'原分頁和其他分頁必須一致');
  return peerText;
}
const state=()=>replicated(key);
const value=async()=>JSON.parse(await state());
const backup=()=>replicated(bak);
const peer=await context.newPage();
const url=base+'/raw-workspace';
let passes=0;
function pass(name){console.log('✓ '+name);passes++;}
function local(kind,...args){return page.evaluate(([k,...a])=>window.workTest[k](...a),[kind,...args]);}
async function open(record=initial,previous=null,backupFault=''){
  await page.goto(url);
  await page.evaluate(()=>sessionStorage.clear());
  await peer.evaluate(({key,bak,text,previous})=>{
    localStorage.setItem(key,text);
    if(previous==null)localStorage.removeItem(bak);else localStorage.setItem(bak,previous);
  },{key,bak,text:typeof record==='string'?record:J(record),previous});
  await page.goto(base+'/os/Workspace.html'+(backupFault?'?fault='+backupFault:''),{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#ws-s',{state:'attached'});
  await page.evaluate(key=>{
    const read=Storage.prototype.getItem,write=Storage.prototype.setItem;
    let err='',writes=0,changes=0;
    window.addEventListener('storage',e=>{if(e.key===key)changes++;});
    Storage.prototype.getItem=function(k){
      if(k===key && err==='read')throw Error('simulated read failure');
      return read.call(this,k);
    };
    Storage.prototype.setItem=function(k,v){
      if(k===key){
        writes++;
        if(err==='quota')throw new DOMException('test','QuotaExceededError');
        if(err==='ignore')return;
      }
      return write.call(this,k,v);
    };
    const el=()=>document.getElementById('ws-s');
    window.workTest={
      read:k=>read.call(localStorage,k),
      hide:()=>dispatchEvent(new Event('pagehide')),
      blur:()=>el().dispatchEvent(new FocusEvent('focusout',{bubbles:true})),
      edit:text=>{el().value=text;el().dispatchEvent(new Event('input',{bubbles:true}));},
      error:kind=>{err=kind;},counts:()=>({writes,changes}),
      stale:text=>{write.call(localStorage,key,text);},
      note:()=>document.getElementById('ws-s-n').textContent
    };
  },key);
}
async function change(doc){
  const before=(await local('counts')).changes;
  await peer.evaluate(([k,data])=>localStorage.setItem(k,data),[key,J(doc)]);
  await page.waitForFunction(n=>workTest.counts().changes>n,before);
}
try{
  console.log('Browser',browser.version());
  page.on('pageerror',e=>errors.push(e.message));
  await context.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>test peer</title>'}));
  await peer.goto(url);
  await peer.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'test-workspace'})));
  await page.addInitScript(k=>{
    const fault=new URL(location.href).searchParams.get('fault');
    if(!fault)return;
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key===k){
        if(fault==='ignore')return;
        throw new DOMException('test','QuotaExceededError');
      }
      return write.call(this,key,value);
    };
  },bak);
  await open();
  assert.equal(await field(),initial.scratch);
  const newer={...initial,scratch:'另一頁的更新',updatedAt:2};
  await local('stale',J(newer));
  await local('blur');
  await local('hide');
  assert.equal((await local('counts')).writes,0);
  assert.equal(await state(),J(newer));
  pass('未編輯的舊頁失焦、離開都不寫入，不會覆蓋最新一份');

  await open();
  await page.evaluate(()=>{window.firstField=document.getElementById('ws-s');});
  await local('edit','正在輸入');
  const added={...initial,pins:[pin,{type:'note',ref:'test-note',at:2}]};
  await change(added);
  assert.equal(await field(),'正在輸入');
  assert.ok(await page.evaluate(()=>window.firstField===document.getElementById('ws-s')));
  await local('blur');
  await local('hide');
  const saved=await value();
  assert.deepEqual(saved,{...added,scratch:'正在輸入',updatedAt:saved.updatedAt});
  assert.ok(saved.updatedAt>1);
  assert.equal((await local('counts')).writes,1);
  pass('分頁改釘選不重建輸入框，失焦後只存一次，保留兩筆釘選和額外欄位');

  await open();
  await local('edit','未存的內容');
  await change(newer);
  await local('hide');
  assert.equal(await state(),J(newer));
  assert.equal(await field(),'未存的內容');
  assert.match(await local('note'),/另一個視窗/);
  // A debounced save may be followed by blur and pagehide before
  // the user reads the message. None should erase the conflict reason.
  await local('blur');
  await local('hide');
  assert.match(await local('note'),/另一個視窗/);
  assert.equal(await field(),'未存的內容');
  assert.equal(await state(),J(newer));
  await change({...newer,layout:{hidden:['mood','files']}});
  assert.equal(await field(),'未存的內容');
  await local('blur');
  assert.match(await local('note'),/另一個視窗/);
  assert.equal((await value()).scratch,newer.scratch);
  pass('分頁同時改隨手記，已存內容不被取代，未存的文字仍在原分頁');
  const held=key+'.draft';
  assert.ok(await page.evaluate(k=>!!sessionStorage.getItem(k),held));
  assert.equal(await peer.evaluate(k=>sessionStorage.getItem(k),held),null);
  assert.equal(await peer.evaluate(k=>localStorage.getItem(k),held),null);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await field(),'未存的內容');
  assert.match(await page.locator('#ws-s-n').textContent(),/未存草稿/);
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
  assert.equal((await value()).scratch,newer.scratch);
  await page.locator('#ws-s').fill('');
  assert.equal(await field(),newer.scratch);
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),held),null);
  await page.locator('#ws-s').fill('合併完成');
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
  assert.equal((await value()).scratch,'合併完成');
  pass('衝突草稿只有原分頁可取回，重開不覆寫，取回存檔後仍能另存修改');

  for(const kind of ['wrong-owner','bad-check','bad-json']){
    await open();
    const text=await page.evaluate(([held,kind])=>{
      const owner=kind==='wrong-owner'?'another-owner':WOS.draftOwner();
      const value='不應該讀取',time=Date.now();
      const check=WOS.draftChecksum(held,time,[owner,value]);
      const raw=kind==='bad-json'?'[truncated':JSON.stringify({v:1,time,owner,value,check:kind==='bad-check'?check+1:check});
      sessionStorage.setItem(held,raw);
      return raw;
    },[held,kind]);
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await field(),initial.scratch);
    assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),held),text);
    assert.equal(await state(),J(initial));
    pass('略過其他帳號或校驗失敗的暫存，保留原文 '+kind);
  }
  await open();
  await page.evaluate(held=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(this===sessionStorage && k===held)throw new DOMException('test','QuotaExceededError');
      return write.call(this,k,v);
    };
    workTest.error('quota');
    workTest.edit('不可遺失');
    workTest.hide();
  },held);
  assert.equal(await field(),'不可遺失');
  assert.match(await local('note'),/未能暫存/);
  assert.equal(await state(),J(initial));
  await local('error',''); await local('blur');
  assert.equal((await value()).scratch,'不可遺失');
  pass('本機與分頁都寫入失敗時不誤報成功，恢復後能再次儲存');

  await open();
  await change(newer);
  assert.equal(await field(),newer.scratch);
  await local('edit','新的內容');
  await peer.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).scratch==='新的內容',key);
  await local('hide');
  assert.equal((await local('counts')).writes,1);
  await local('edit','');
  await local('hide');
  assert.equal((await value()).scratch,'');
  pass('未編輯的分頁讀取最新文字，正常延遲儲存有效，也可以主動清空');

  for(const mode of ['read','quota','ignore']){
    await open();
    await local('error',mode);
    await local('edit','測試重試');
    await local('hide');
    assert.equal(await state(),J(initial));
    assert.equal(await backup(),null);
    assert.doesNotMatch(await local('note'),/已存$/);
    assert.equal(await field(),'測試重試');
    assert.ok(await page.evaluate(k=>!!sessionStorage.getItem(k),held));
    await local('error','');
    await local('blur');
    assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),held),null);
    const result=await value();
    assert.deepEqual(result,{...initial,scratch:'測試重試',updatedAt:result.updatedAt});
    pass('暫時失敗保留釘選、配置和輸入，恢復後可以再存 '+mode);
  }
  for(const [kind,text,prior,fault] of [
    ['future',J({...initial,v:2})],['pins',J({...initial,pins:[null]})],['scratch',J({...initial,scratch:{}})],
    ['hidden',J({...initial,layout:{hidden:'all'}})],['earlier','{broken','first backup'],
    ['backup-full','{broken',null,'quota'],['backup-dropped','{broken',null,'ignore']
  ]){
    await open(text,prior,fault);
    assert.doesNotMatch(await notice(),/已另存/);
    await local('edit','不得覆寫');
    await local('hide');
    await page.evaluate(()=>{
      document.getElementById('ws-arrange').click();
      document.querySelector('[data-a="arr"][data-k="mood"]').click();
    });
    assert.equal(await state(),text);
    assert.equal(await backup(),prior??null);
    assert.equal((await local('counts')).writes,0);
    pass('原文和舊備份受保護 '+kind);
  }
  await open('{broken');
  assert.equal(await backup(),'{broken');
  assert.match(await notice(),/已另存/);
  await local('edit','備份完成再寫');
  await local('hide');
  assert.equal((await value()).scratch,'備份完成再寫');
  assert.equal(await backup(),'{broken');
  assert.doesNotMatch(await notice(),/已另存/);
  pass('只在備份可逐字讀回時接受新的修改');
  await open();
  await page.evaluate(()=>{
    workTest.error('quota');
    workTest.edit('返回時不可重播');
    dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
  });
  assert.ok(await page.evaluate(k=>!!sessionStorage.getItem(k),held));
  await peer.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'another-owner'})));
  // yw-idn 的 sessionView 會對上一個帳號隱藏新帳號。只確認舊帳號已失效，且無法取得新身分。
  await page.waitForFunction(()=>WOS.isCurrentProfile()===false,null,{timeout:3000});
  assert.equal(await page.evaluate(()=>localStorage.getItem('yowen_session')),null);
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  assert.equal(await page.locator('#ws-s').count(),0);
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),held),null);
  assert.equal(await state(),J(initial));
  pass('返回快取頁面時已換帳號，清除未存草稿並阻止回放');
  await peer.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'test-workspace'})));
  await open();
  await page.evaluate(()=>{
    workTest.error('quota');
    workTest.edit('帳號 A 的文字');
    workTest.blur();
    workTest.error('');
    workTest.edit('帳號 A 的文字 2');
    localStorage.setItem('yowen_session',JSON.stringify({id:'test-different'}));
    document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'test-different'}}));
    workTest.hide();
  });
  assert.equal(await state(),J(initial));
  assert.equal((await local('counts')).writes,1);
  assert.equal(await page.locator('#ws-s').count(),0);
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),held),null);
  assert.equal(await peer.evaluate(()=>Object.keys(localStorage).some(k=>(localStorage.getItem(k)||'').includes('帳號 A 的文字'))),false);
  assert.deepEqual(errors,[]);
  pass('帳號切換後舊頁不再儲存或顯示原有輸入');
  console.log('workspace-save',passes);
} finally { await browser.close(); srv.close(); }
