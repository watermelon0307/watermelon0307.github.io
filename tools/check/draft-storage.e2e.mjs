// 在隔離的兩個分頁驗證舊版 IndexedDB 與跨分頁開關。沒有真實帳號及聊天資料。
import assert from 'node:assert/strict';
import {dormantDraftTests} from './draft-dormant.mjs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const ctx = await browser.newContext({serviceWorkers:'block',locale:'zh-TW'});
  const errors = [];
  ctx.on('page', p => p.on('pageerror', e=>errors.push(e.message)));
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    const path = resolve(root,'.'+url.pathname);
    if (req.method() !== 'GET' || url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root)+sep)) return route.abort();
    if (url.pathname === '/seed') return route.fulfill({contentType:'text/html', body:'<!doctype html><title>草稿測試</title>'});
    try { await route.fulfill({path}); } catch { await route.abort(); }
  });
  const first = await ctx.newPage(), second = await ctx.newPage();
  await first.goto('https://warmth.test/seed');
  await first.evaluate(async () => {
    localStorage.setItem('yowen_session',JSON.stringify({id:'reader'}));
    const db = await new Promise((resolve,reject)=>{
      const req = indexedDB.open('yw-drafts',1);
      req.onupgradeneeded = () => req.result.createObjectStore('d');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve,reject) => {
      const tx = db.transaction('d','readwrite');
      for (const [uid,kind,id,v,days] of [
        ['reader','direct','a','舊版私聊',1], ['reader','group','a','舊版群聊',2],
        ['reader','direct','b','已過期',8], ['other','direct','a','另一個人的草稿',1]
      ]) tx.objectStore('d').put({v,at:Date.now()-days*86400000},'yw.tabDraft.'+JSON.stringify([uid,kind,id]));
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error);
    });
    db.close();
  });
  const open = async (p,reload=false) => {
    if(reload)await p.reload();
    else await p.goto('https://warmth.test/os/Settings.dc.html#device');
    await p.evaluate(async () => {
      window.chat = WOS.draftStore('direct',300);
      window.group = WOS.draftStore('group',2000);
      await chat.ready;
      window.readDisk = async () => new Promise((resolve,reject) => {
        const req = indexedDB.open('yw-drafts',1);
        req.onsuccess = () => {
          const db = req.result;
          const rows = db.transaction('d').objectStore('d').getAll();
          rows.onsuccess = () => { resolve(rows.result.map(r=>r.v).sort()); db.close(); };
          rows.onerror = () => reject(rows.error);
        };
        req.onerror = () => reject(req.error);
      });
    });
  };
  await open(first);
  await open(second);
  assert.deepEqual(await first.evaluate(()=>[WOS.localDrafts(),chat.get('a'),group.get('a'),chat.get('b')]),
    [false,'舊版私聊','舊版群聊','']);
  const disk = async p => p.evaluate(()=>readDisk());
  const initial = ['舊版私聊','舊版群聊','另一個人的草稿'].sort();
  assert.deepEqual(await disk(first),initial);
  const pressure=await first.evaluate(()=>{
    const key=(kind,id)=>'yw.tabDraft.'+JSON.stringify(['reader',kind,id]);
    const read=(kind,id)=>sessionStorage.getItem(key(kind,id));
    // Fill only this disposable tab's sessionStorage. No profile or disk files.
    const reserve='warmth.test.reserve';
    let lo=0,hi=6*1024*1024,full=false;
    while(hi-lo>16){
      const mid=Math.floor((lo+hi)/2);
      try{sessionStorage.setItem(reserve,'x'.repeat(mid));lo=mid;}
      catch(e){if(e.name!=='QuotaExceededError')throw e;hi=mid;full=true;}
    }
    try {
      chat.set('retry','重試'.repeat(70));
      chat.set('retry','改寫'.repeat(70));
      chat.set('elsewhere','舊視窗'.repeat(70));
      group.set('retry','群組'.repeat(800));
      group.set('clear','會清除'.repeat(100));
      group.set('clear','');
      const warning=Array.from(document.querySelectorAll('.wos-toast')).some(e=>e.textContent.includes('關閉前請先複製文字'));
      const buffered=chat.get('retry')==='改寫'.repeat(70) && group.get('retry')==='群組'.repeat(800);
      const noPartial=read('direct','retry')===null && read('group','retry')===null;
      sessionStorage.removeItem(reserve);
      sessionStorage.setItem(key('direct','elsewhere'),'另一個視窗');
      const previous=window.YWIdn;
      window.YWIdn={isCurrent:()=>false};
      window.dispatchEvent(new Event('focus'));
      const isolated=read('direct','retry')===null&&read('group','retry')===null;
      window.YWIdn=previous;
      window.dispatchEvent(new Event('focus'));
      const recovered=read('direct','retry')==='改寫'.repeat(70) && read('group','retry')==='群組'.repeat(800);
      const newer=read('direct','elsewhere')==='另一個視窗';
      const cleared=read('group','clear')===null;
      return {full,warning,buffered,noPartial,isolated,recovered,newer,cleared};
    } finally { sessionStorage.removeItem(reserve); }
  });
  assert.deepEqual(pressure,{full:true,warning:true,buffered:true,noPartial:true,isolated:true,recovered:true,newer:true,cleared:true});
  console.log('✓ 只有隔離分頁滿額，提示、暫存、恢復、切帳號及保留新版本',JSON.stringify(pressure));
  assert.equal(await first.evaluate(()=>{
    chat.set('abc','分頁私聊');
    group.set('abc','分頁群聊');
    return WOS.draftStore('direct',300).get('abc')==='分頁私聊' &&
      WOS.draftStore('group',2000).get('abc')==='分頁群聊';
  }),true);
  assert.deepEqual(await second.evaluate(()=>[chat.get('abc'),group.get('abc')]),['','']);
  assert.deepEqual(await disk(first),initial);
  await first.reload();
  await first.evaluate(async () => { await WOS.draftStore('direct',300).ready; });
  assert.equal(await first.evaluate(()=>WOS.draftStore('direct',300).get('abc')),'分頁私聊');
  await first.evaluate(()=>WOS.draftStore('direct',300).saveNow('a','取代舊版'));
  await second.waitForFunction(()=>chat.get('a') === '');
  await second.waitForFunction(async()=>!(await readDisk()).includes('舊版私聊'));
  assert.equal(await second.evaluate(()=>group.get('a')),'舊版群聊');
  const toggle=second.locator('[data-wos=localdraft]');
  await toggle.waitFor({state:'attached',timeout:6000});
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  // The writer is synchronous. A separate renderer can still see its old
  // Storage area until its storage event, so assert both boundaries.
  const changes=['direct','group'].flatMap(kind=>['open','write','resume','clear','withdraw'].map(step=>({
    kind,step,key:'handover-'+kind+'-'+step
  })));
  await second.evaluate(rows=>{
    window.openComposers=rows.map(({kind,step,key})=>{
      const store=WOS.draftStore(kind,kind==='group'?2000:300);
      if(step!=='write')store.get(key);
      if(step!=='open')store.set(key,'分頁原文');
      return store;
    });
    const key='yw.localDraft."reader".yw.tabDraft.'+JSON.stringify(['reader','direct','share']);
    window.receivedDraft=false;
    addEventListener('storage',e=>{
      if(e.storageArea===localStorage && e.key===key && e.newValue) window.receivedDraft=true;
    });
  },changes);
  assert.deepEqual(await first.evaluate(rows=>{
    const enabled=WOS.localDrafts(true);
    const writers={direct:WOS.draftStore('direct',300),group:WOS.draftStore('group',2000)};
    for(const {key,kind} of rows)writers[kind].set(key,'本機 '+key);
    WOS.draftStore('direct',300).set('share','同意後保存');
    const key='yw.localDraft."reader".yw.tabDraft.'+JSON.stringify(['reader','direct','share']);
    return [enabled,WOS.draftStore('direct',300).get('share'),JSON.parse(localStorage.getItem(key)).text];
  },changes),[true,'同意後保存','同意後保存']);
  await second.waitForFunction(()=>window.receivedDraft,undefined,{timeout:4000});
  assert.equal(await second.evaluate(()=>chat.get('share')),'同意後保存');
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  const result=await second.evaluate(rows=>rows.map(({kind,key,step},i)=>{
    const store=openComposers[i];
    if(step!=='clear')store.set(key,'修訂 '+key);
    const cleared=step==='clear'||step==='withdraw';
    if(cleared)store.set(key,'');
    const mine=()=>WOS.draftRecovery().items.filter(r=>r.kind===kind && r.preview()?.local==='本機 '+key);
    const affected=mine();
    const row=affected[0];
    if(affected.length!==1)return {key,found:affected.length};
    const [local,tab]=[row.preview().local,row.preview().tab];
    const takeTab=step==='resume';
    if(row.conflict)row.resolve(takeTab?'tab':'local');
    const check=WOS.draftStore(kind,kind==='group'?2000:300).get(key);
    return {key,before:local==='本機 '+key,copy:tab===(cleared?null:'修訂 '+key),
      conflict:row.conflict,after:check===(takeTab?'修訂 ':'本機 ')+key,
      again:WOS.draftRecovery().items.some(r=>r.conflict && r.kind===kind &&
        ['本機 '+key,'修訂 '+key].includes(r.preview()?.local))};
  }),changes);
  assert.deepEqual(result,changes.map(({step,key})=>({
    key,before:true,copy:true,conflict:!['clear','withdraw'].includes(step),after:true,again:false
  })));
  assert.equal(await second.evaluate(()=>WOS.draftRecovery().items.some(r=>r.conflict)),false);
  console.log('✓ 啟用跨分頁保存時，私聊與群聊保留兩端修改，清空不覆蓋另一端',result.length);
  await first.waitForFunction(()=>['direct','group'].every(kind=>{
    const key='handover-'+kind+'-resume';
    return WOS.draftRecovery().items.some(r=>r.kind===kind&&r.preview()?.local==='修訂 '+key);
  }),undefined,{timeout:4000});
  await open(second,true);
  assert.deepEqual(await second.evaluate(rows=>[
    WOS.draftRecovery().items.some(r=>r.conflict),
    ...rows.map(({key,kind,step})=>(kind==='direct'?chat:group).get(key)===(step==='resume'?'修訂 ':'本機 ')+key)
  ],changes),[false,...changes.map(()=>true)]);
  await first.evaluate(()=>WOS.localDrafts(false));
  await second.waitForFunction(async()=>group.get('a') === '' && (await readDisk()).length === 1);
  assert.deepEqual(await disk(second),['另一個人的草稿']);
  await second.waitForFunction(()=>!WOS.localDrafts() &&
    document.querySelector('[data-wos=localdraft]')?.getAttribute('aria-pressed')==='false',undefined,{timeout:4000});
  assert.equal(await second.evaluate(()=>chat.get('share')),'');
  assert.equal(await first.evaluate(()=>WOS.draftStore('direct',300).get('a')),'取代舊版');
  await second.reload();
  assert.deepEqual(await second.evaluate(async()=>{
    const a = WOS.draftStore('direct',300);
    await a.ready;
    return [a.get('a'),a.get('abc'),a.get('share'),WOS.draftStore('group',2000).get('a')];
  }),['','','','']);
  const purge=await second.evaluate(()=>{
    // Keep key order stable until a removal, then vary it. Do not assume a
    // browser's specific ordering of localStorage.key(i) after a mutation.
    const own='yw.localDraft."reader".', other='yw.localDraft."reader-2".';
    const rows=()=>Array.from({length:localStorage.length},(_,i)=>localStorage.key(i));
    WOS.localDrafts(true);
    const d=WOS.draftStore('direct',300),g=WOS.draftStore('group',2000);
    for(let i=0;i<80;i++){
      (i%2?g:d).set('detach-'+i,'草稿'+i);
      if(i%2)localStorage.setItem(other+i,'其他帳號');
      if(i%3)localStorage.setItem('test.elsewhere.'+i,'其他資料');
    }
    const before=rows().filter(k=>k.startsWith(own)&&!k.endsWith('.enabled')).length;
    const key=Storage.prototype.key;
    let calls=0;
    try{
      Storage.prototype.key=function(i){
        if(this!==localStorage||i>=this.length)return key.call(this,i);
        calls++;
        const n=this.length;
        return key.call(this,(i+n*n*37%83)%n);
      };
      WOS.localDrafts(false);
    }finally{
      Storage.prototype.key=key;
    }
    const after=rows().filter(k=>k.startsWith(own)).length;
    const preserved=rows().filter(k=>k.startsWith(other)&&localStorage.getItem(k)==='其他帳號').length;
    const unrelated=rows().filter(k=>k.startsWith('test.elsewhere.')&&localStorage.getItem(k)==='其他資料').length;
    WOS.localDrafts(true);
    const leaked=Array.from({length:80},(_,i)=>(i%2?g:d).get('detach-'+i)).filter(Boolean).length;
    WOS.localDrafts(false);
    return {before,after,preserved,unrelated,leaked,read:calls>0};
  });
  assert.deepEqual(purge,{before:80,after:0,preserved:40,unrelated:53,leaked:0,read:true});
  console.log('✓ 跨分頁開關與順序變動時清除，包括再次開啟',JSON.stringify(purge));
  await dormantDraftTests(first,second);
  assert.deepEqual(errors,[]);
  console.log('✓ 舊稿相容與七天期限、分頁重新整理、未開啟時不寫 IndexedDB、兩分頁隔離、開關清理及其他帳號保留');
} finally { await browser.close(); }
