// Use two actual documents. A stale form must never silently win over
// a different edit, even if the two updates share the same timestamp.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const close=p=>button(p,'關閉').click({position:{x:20,y:20}});
const today=p=>button(p,'記錄今天的心情').click();
const submit=p=>button(p,'記下來').click();
const write=async(p,text)=>{
  await p.locator('#mnote').fill(text);
  await p.locator('#mnote').dispatchEvent('change');
};
async function open(p){
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/os/Mood.dc.html',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.WOS?.instance?.()?.state?.ta?.st==='demo');
}
try{
  await open(page);
  const peer=await context.newPage();
  await open(peer);
  const day=await page.evaluate(()=>{const now=new Date();return [now.getFullYear(),now.getMonth(),now.getDate()];});
  const prior=await page.evaluate(([y,m,d])=>{const prev=new Date(y,m,d-1,12);return [prev.getFullYear(),prev.getMonth(),prev.getDate()];},day);
  const read=(p,d=day)=>p.evaluate(date=>YWMoodStore.get(...date),d);
  const seen=(p,note)=>p.waitForFunction(([day,note])=>WOS.instance().state.mine[day[2]]?.note===note,[day,note]);
  const waitDraft=(p,text)=>p.waitForFunction(text=>WOS.instance().state.note===text,text);
  const raw=p=>p.evaluate(()=>localStorage.getItem(YWMoodStore.KEY));
  const saveOther=async(text,d=day)=>{
    assert.equal(await peer.evaluate(({d,text})=>YWMoodStore.set(...d,{mood:2,note:text,lock:true}).ok,{d,text}),true);
  };
  await saveOther('前一天',prior);
  await page.waitForFunction(d=>YWMoodStore.get(...d)?.note==='前一天',prior);
  const original=await raw(page);
  await today(page);
  await button(page,'開心').click();
  await write(page,'保留文字');
  await waitDraft(page,'保留文字');
  await page.evaluate(()=>{
    const s=Storage.prototype, get=s.getItem, set=s.setItem;
    window.writes=0;
    s.getItem=function(k){
      if(k===YWMoodStore.KEY) throw new DOMException('read blocked','SecurityError');
      return get.call(this,k);
    };
    s.setItem=function(k,v){
      if(k.startsWith(YWMoodStore.KEY)) ++writes;
      return set.call(this,k,v);
    };
    window.recover=()=>{s.getItem=get;s.setItem=set;};
  });
  await submit(page);
  await page.getByRole('alert').filter({hasText:'暫時讀不到'}).waitFor();
  assert.equal(await page.locator('#mnote').inputValue(),'保留文字');
  assert.equal(await page.evaluate(()=>{recover();return writes;}),0);
  assert.equal(await raw(page),original);
  await submit(page);
  await seen(page,'保留文字');
  await seen(peer,'保留文字');
  assert.equal((await read(peer,prior)).note,'前一天');

  // Edit in a second document while our form is open.
  await today(page);
  await write(page,'待存草稿');
  await waitDraft(page,'待存草稿');
  await saveOther('別頁正本');
  await seen(page,'別頁正本');
  await submit(page);
  await page.getByRole('alert').filter({hasText:'紀錄已變更'}).waitFor();
  assert.equal(await page.locator('#mnote').inputValue(),'待存草稿');
  assert.equal((await read(page)).note,'別頁正本');
  await close(page);

  // Change to the same length and timestamp. An earlier reveal and the
  // first half of a delete confirmation must not apply to the new entry.
  const cell=page.locator('button[aria-label^="'+(day[1]+1)+' 月 '+day[2]+' 日"]');
  await cell.click();
  await button(page,'顯示上鎖的日記').click();
  await page.getByText('別頁正本',{exact:true}).waitFor();
  const arm=button(page,'刪除這天的紀錄'), confirm=button(page,'再按一次，刪掉這天的紀錄');
  await arm.click();
  await confirm.waitFor();
  const replace=p=>p.evaluate(d=>{
    const S=YWMoodStore, data=JSON.parse(localStorage.getItem(S.KEY));
    data.days[S.keyOf(...d)].note='新版內容';
    localStorage.setItem(S.KEY,JSON.stringify(data));
  },day);
  await replace(peer);
  await seen(page,'新版內容');
  await button(page,'顯示上鎖的日記').waitFor();
  await arm.waitFor();
  assert.ok(!await page.getByText('新版內容',{exact:true}).count());
  assert.ok(!await confirm.count());
  await arm.click();
  await confirm.waitFor();
  await page.evaluate(()=>document.dispatchEvent(new Event('wos:hidden')));
  await arm.waitFor();
  await page.waitForFunction(()=>!WOS.instance().state.delArm && !WOS.instance().state.reveal);
  await page.evaluate(()=>document.dispatchEvent(new Event('wos:shown')));
  await button(page,'顯示上鎖的日記').waitFor();
  await arm.click();
  await confirm.waitFor();
  // Same-document restores do not emit a storage event. The store must
  // check again on the second click, independently of the view.
  await page.evaluate(d=>{
    const S=YWMoodStore, data=JSON.parse(localStorage.getItem(S.KEY));
    data.days[S.keyOf(...d)].note='來自還原';
    localStorage.setItem(S.KEY,JSON.stringify(data));
  },day);
  await confirm.click();
  await page.getByRole('alert').filter({hasText:'紀錄已變更'}).waitFor();
  assert.equal((await read(page)).note,'來自還原');
  await seen(peer,'來自還原');
  await close(page);
  await today(page);
  await write(page,'兩筆合併');
  await page.evaluate(()=>document.dispatchEvent(new Event('wos:hidden')));
  await page.evaluate(()=>document.dispatchEvent(new Event('wos:shown')));
  assert.equal(await page.locator('#mnote').inputValue(),'兩筆合併');
  await saveOther('不同日期',prior);
  await page.waitForFunction(d=>YWMoodStore.get(...d)?.note==='不同日期',prior);
  await submit(page);
  await seen(peer,'兩筆合併');
  assert.equal((await read(peer,prior)).note,'不同日期');
  assert.equal((await read(peer)).lock,true);
  assert.deepEqual(errors,[]);
  console.log('✓ 保留未存文字、跨頁衝突提醒、上鎖與刪除重新確認、不同日期各自保存');
}finally{
  await browser.close();
  srv.close();
}
