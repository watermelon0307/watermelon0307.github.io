// Only the public game picker and instructions are available offline.
// Do not prepare a false offline friend list, account or game receipt.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const files=['os/Play.html',...['app.mjs','session.mjs','views.mjs','art.mjs','game.mjs','kitchen.mjs','kitchen-view.mjs','strings.mjs',
  'styles.css','valley.svg'].map(n=>'os/play/'+n)];
const shared=['os/link-api.js','os/shared/live.mjs','os/shared/markup.mjs','os/shared/uuid.mjs'];
async function visit(page,offline,current=false){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Play.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Play"] iframe');
  await f.locator('.hero').waitFor();
  const n=await f.locator('.trio .cover').count();
  if(current)assert.equal(n,4);
  else assert([3,4].includes(n));
  assert.equal(await page.evaluate(()=>!navigator.onLine),offline);
  await f.locator('[data-act="choose"][data-id='+(current?'kitchen':'canal')+']').click();
  assert.equal(await f.locator('dialog .level').count(),3);
  await f.locator('[data-act="dismiss"]').click();
  assert.equal(await f.locator('.match,.lobby').count(),0);
}
export async function prepare(page,old){
  const downloaded=await page.evaluate(async({old,files})=>{
    const cache=await caches.open('yw-shell-'+old);
    return (await Promise.all(files.map(path=>cache.match('/'+path)))).filter(Boolean).length;
  },{old,files});
  assert.equal(downloaded,0);
  await visit(page,false);
  await page.waitForFunction(async old=>!!(await caches.match('/os/Play.html',{cacheName:'yw-pages-'+old}))||
    !!(await caches.match('/os/Play.html',{cacheName:'yw-shell-'+old})),old);
}
export const rollback=page=>visit(page,true);
export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({build,files})=>{
    const cache=await caches.open('yw-shell-'+build);
    const keys=await cache.keys();
    const items={};
    for(const key of keys){
      const u=new URL(key.url);
      if(u.pathname.includes('/rpc/')||u.pathname.includes('/api/'))throw Error('private key in shell');
    }
    for(const path of files){
      const response=await cache.match('/'+path);
      if(!response)throw Error('missing asset '+path);
      const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
      items[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return items;
  },{build,files:[...files,...shared]});
  for(const [path,hash] of Object.entries(hashes)){
    const body=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hash,createHash('sha256').update(body).digest('hex'),path);
  }
  await visit(page,true,true);
  await boot();
  await visit(page,true,true);
  return {checked:Object.keys(hashes).length};
}
