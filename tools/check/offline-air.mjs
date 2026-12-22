// Signed-out Air users can still open a previously visited app after a
// worker roll-back. Never invent a show, stage a message or cache live data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const files=['os/Air.html','os/link-api.js','os/shared/live.mjs','os/shared/markup.mjs','os/shared/uuid.mjs',
  'os/stage/cast.mjs',...['app.mjs','program.mjs','views.mjs','session.mjs','strings.mjs','styles.css','music.mjs','poll.mjs','dusk.svg']
  .map(path=>'os/air/'+path)];

async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Air.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Air"] iframe');
  await f.locator('#paper .panel.empty').waitFor({timeout:12500});
  const configured=await page.evaluate(()=>Boolean(window.YOWEN_AUTH_CONFIG?.supabaseUrl));
  assert.match(await f.locator('#paper').innerText(),configured?/登入/:/尚未開放/);
  assert.equal(await f.locator('#paper [data-act=account]').count(),configured?1:0);
  assert.equal(await f.locator('.slot,#comment,[data-act=create],[data-act=desk],[data-act=cast],.duet').count(),0);
}
export async function prepare(page,old){
  await visit(page);
  await page.waitForFunction(async old=>!!await caches.match('/os/Air.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/Air.html',{cacheName:'yw-shell-'+old}),old);
}
export async function rollback(page){
  const calls=[];
  const watch=r=>{if(/\/rpc\/|warmth_link_|\/rest\/|\/functions\//.test(r.url()))calls.push(new URL(r.url()).pathname);};
  page.on('request',watch);
  try{
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await visit(page);
    assert.deepEqual(calls,[]);
  }finally{page.off('request',watch);}
}
export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({files,build})=>{
    const cache=await caches.open('yw-shell-'+build),out={};
    for(const k of await caches.keys()){
      const c=await caches.open(k);
      for(const r of await c.keys()){
        if(/\/rest\/|\/functions\/|warmth_link_|\/api\/(link|ai)\//.test(new URL(r.url).pathname))
          throw Error('Unexpected server data in cache');
      }
    }
    for(const path of files){
      const r=await cache.match('/'+path);
      if(!r)throw Error('Missing Air asset '+path);
      const sum=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      out[path]=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
    }
    return out;
  },{files,build});
  for(const [k,v] of Object.entries(hashes)){
    const src=await readFile(new URL('../../'+k,import.meta.url));
    assert.equal(createHash('sha256').update(src).digest('hex'),v,k);
  }
  await rollback(page);
  await boot();
  await rollback(page);
  return {checked:files.length};
}
