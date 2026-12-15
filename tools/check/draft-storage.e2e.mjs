// 在隔離的兩個分頁驗證舊版 IndexedDB 與跨分頁開關。沒有真實帳號及聊天資料。
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const ctx = await browser.newContext({serviceWorkers:'block'});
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
  const open = async p => {
    await p.goto('https://warmth.test/os/Settings.dc.html#device');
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
  await first.evaluate(()=>{
    chat.saveNow('abc','分頁私聊');
    group.saveNow('abc','分頁群聊');
  });
  assert.deepEqual(await second.evaluate(()=>[chat.get('abc'),group.get('abc')]),['','']);
  assert.deepEqual(await disk(first),initial);
  await first.reload();
  await first.evaluate(async () => { await WOS.draftStore('direct',300).ready; });
  assert.equal(await first.evaluate(()=>WOS.draftStore('direct',300).get('abc')),'分頁私聊');
  await first.evaluate(()=>WOS.draftStore('direct',300).saveNow('a','取代舊版'));
  await second.waitForFunction(()=>chat.get('a') === '');
  await second.waitForFunction(async()=>!(await readDisk()).includes('舊版私聊'));
  assert.equal(await second.evaluate(()=>group.get('a')),'舊版群聊');
  await first.evaluate(()=>{
    WOS.localDrafts(true);
    WOS.draftStore('direct',300).set('share','同意後保存');
  });
  assert.equal(await second.evaluate(()=>chat.get('share')),'同意後保存');
  await first.evaluate(()=>WOS.localDrafts(false));
  await second.waitForFunction(async()=>group.get('a') === '' && (await readDisk()).length === 1);
  assert.deepEqual(await disk(second),['另一個人的草稿']);
  assert.equal(await second.evaluate(()=>chat.get('share')),'');
  assert.equal(await first.evaluate(()=>WOS.draftStore('direct',300).get('a')),'取代舊版');
  await second.reload();
  assert.deepEqual(await second.evaluate(async()=>{
    const a = WOS.draftStore('direct',300);
    await a.ready;
    return [a.get('a'),a.get('abc'),a.get('share'),WOS.draftStore('group',2000).get('a')];
  }),['','','','']);
  assert.deepEqual(errors,[]);
  console.log('✓ 舊稿相容與七天期限、分頁重新整理、未開啟時不寫 IndexedDB、兩分頁隔離、開關清理及其他帳號保留');
} finally { await browser.close(); }
