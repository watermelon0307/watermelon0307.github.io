// Use the live SQLite backend on loopback. Only synthetic records are written.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const files=['os/Workspace.html','os/workspace.js','os/workspace.css','os/skin/Workspace.css',
  'os/todo-core.js','os/mood-store.js','os/album-store.js'];
const title='圖書館還書',first='帶著借書證',second='還書後整理筆記';

async function home(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
}
async function enter(page){
  await home(page);
  await page.evaluate(()=>WarmthOS.nav('Workspace.html',{}));
  const doc=page.locator('.wos-win.top.ready iframe[src*="Workspace.html"]');
  const frame=await (await doc.elementHandle({timeout:20000})).contentFrame();
  await frame.waitForFunction(()=>document.querySelector('[data-block="todos"] .ws-cb') &&
    document.querySelector('[data-a="share"][data-k="todos"]:not([disabled])') &&
    !document.querySelector('#ws .ws-wait'),null,{timeout:20000});
  return frame;
}
async function scratch(frame,value){
  await frame.fill('#ws-s',value);
  await frame.locator('#ws-s').blur();
  await frame.waitForFunction(value=>JSON.parse(localStorage.getItem('warmth.workspace.v1')||'{}').scratch===value,value);
}
async function state(frame){
  return frame.evaluate(async({title,first,second})=>{
    const db=window.top.YWVecMemApp.db;
    const rows=db.all('SELECT id,done_at FROM todos WHERE title=? AND created_by=?',title,'user');
    const access=await WOS.api('/api/life/share');
    const own=JSON.parse(localStorage.getItem('warmth.workspace.v1')||'{}');
    const pins=own.pins?.filter(p=>p.type==='todo'&&p.ref===rows[0]?.id)||[];
    const text=document.querySelector('#ws-s')?.value;
    return {offline:!navigator.onLine,todos:rows.length,done:!!rows[0]?.done_at,pinned:pins.length,
      visible:document.querySelector('[data-block="pins"]')?.innerText.includes(title),
      shared:access.todos,shareSwitch:document.querySelector('[data-a="share"][data-k="todos"]')?.getAttribute('aria-checked'),
      scratch:own.scratch!==text?'mismatch':text===first?'initial':text===second?'updated':'absent'};
  },{title,first,second});
}
const start={offline:true,todos:1,done:false,pinned:1,visible:true,shared:false,shareSwitch:'false',scratch:'initial'};
export async function prepare(page,old){
  const before=await page.evaluate(async old=>!!await caches.match('/os/Workspace.html',{cacheName:'yw-shell-'+old}),old);
  assert.equal(before,false,'background warm-up must not fetch the workspace for new users');
  const frame=await enter(page);
  await frame.fill('#ws-td-in',title);
  await frame.click('[data-f="todo"] .ws-add-b');
  await frame.waitForFunction(title=>[...document.querySelectorAll('[data-block="todos"] .ws-td-t')].some(e=>e.textContent===title),title);
  await frame.locator('[data-block="todos"] .ws-td').filter({hasText:title}).locator('[data-a="pin-todo"]').click();
  await scratch(frame,first);
  const toggle=frame.locator('[data-a="share"][data-k="todos"]');
  if(await toggle.getAttribute('aria-checked')==='true')await toggle.click();
  await frame.waitForFunction(()=>document.querySelector('[data-a="share"][data-k="todos"][aria-checked="false"]:not([disabled])'));
  await page.evaluate(()=>window.__yuwenLocal.flush());
  const result=await state(frame);
  assert.deepEqual(result,{...start,offline:false});
  await page.waitForFunction(async({old,files})=>{
    for(const file of files){
      const found=await Promise.all(['yw-shell-','yw-pages-'].map(prefix=>caches.match('/'+file,{cacheName:prefix+old})));
      if(!found.some(r=>r?.ok))return false;
    }
    return true;
  },{old,files});
  await home(page);
  return result;
}
export async function rollback(page){
  const current=await state(await enter(page));
  assert.deepEqual(current,start);
  await home(page);
  return current;
}
export async function verify(page,build,restart){
  const expectedFiles=[...files,'yw-todo.js','os/todo-editor.css','os/Settings.dc.html','os/settings-hub.js'];
  const hashes=await page.evaluate(async({build,files})=>{
    const cache=await caches.open('yw-shell-'+build);
    const values={};
    for(const path of files){
      const file=await cache.match('/'+path);
      if (!file?.ok)throw Error('missing workspace dependency '+path);
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      values[path]=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
    }
    return values;
  },{build,files:expectedFiles});
  for(const path of expectedFiles)assert.equal(hashes[path],createHash('sha256').update(await readFile(new URL('../../'+path,import.meta.url))).digest('hex'),path);
  const frame=await enter(page);
  const before=await state(frame);
  assert.deepEqual(before,start);
  await scratch(frame,second);
  // Flow Calendar can create more open items before this check. Exercise
  // both controls for the pinned item without also toggling its neighbours.
  const otherItems=f=>f.evaluate(title=>window.top.YWVecMemApp.db.all(
    'SELECT id,done_at FROM todos WHERE title<>? ORDER BY id',title),title);
  const untouched=await otherItems(frame);
  // Leave the actual SQLite PUT and IndexedDB write intact. Hold the
  // request first so even the fastest browser sees an unresolved toggle.
  await frame.evaluate(() => {
    const original=WOS.api;
    const held=window.qaTask={puts:0};
    const proceed=new Promise(resolve=>{ held.release=resolve; });
    WOS.api=async function(path,opts){
      if(opts?.method==='PUT' && path.startsWith('/api/todos/')){
        held.puts++;
        await proceed;
      }
      return original.apply(this,arguments);
    };
    held.restore=()=>{WOS.api=original;};
  });
  const pin=frame.locator('[data-block="pins"] .ws-td').filter({hasText:title}).locator('[data-a="todo-tog"]');
  const selected=await pin.getAttribute('data-id');
  assert(selected);
  await pin.click();
  await frame.waitForFunction(()=>window.qaTask.puts>0);
  const pending=await frame.evaluate(selected=>{
    const controls=[...document.querySelectorAll('[data-a="todo-tog"]')];
    const boxes=controls.filter(b=>b.dataset.id===selected);
    const free=controls.filter(b=>b.dataset.id!==selected).every(b=>!b.disabled&&!b.hasAttribute('aria-busy'));
    for(const el of boxes)el.click();
    return {puts:qaTask.puts,free,boxes:boxes.map(b=>[
      b.disabled,b.getAttribute('aria-checked'),b.getAttribute('aria-busy')
    ])};
  },selected);
  assert.deepEqual(pending,{puts:1,free:true,boxes:Array(2).fill([true,'false','true'])});
  await frame.evaluate(()=>{qaTask.restore();qaTask.release();});
  await frame.waitForFunction(selected=>[...document.querySelectorAll('[data-block="pins"] [data-a="todo-tog"][aria-checked="true"]:not(:disabled)')]
    .some(b=>b.dataset.id===selected),selected);
  // No explicit flush here. Success in the UI must survive a fresh session.
  await restart();
  const reopened=await enter(page);
  const after=await state(reopened);
  assert.deepEqual(await otherItems(reopened),untouched);
  assert.deepEqual(after,{...start,done:true,scratch:'updated'});
  await home(page);
  return {before,after,hashes};
}
