// A local manuscript remains reviewable without any publication request.
// The worker may cache the application, never stage state or ballots.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {visuals,rehearse} from './offline-cues.mjs';
import {script} from '../festival-test/story.mjs';

const id=randomUUID();
const files=['os/Festival.html',...['app.mjs','views.mjs','scene.mjs','copy.mjs','session.mjs','strings.mjs','styles.css',
  'rill.mjs','rill-control.mjs','rill-views.mjs','rill-player.mjs','rill-score.mjs','shoal.mjs'].map(n=>'os/festival/'+n)];
const shared=['yw-stage.js','os/stage/cues.mjs','os/stage/showcase.mjs','os/stage/cues.css','os/stage/ambience.mjs','os/stage/figures.mjs',
  'os/link-api.js','os/shared/live.mjs','os/shared/markup.mjs','os/shared/uuid.mjs','os/air/music.mjs',
  'os/air/program.mjs','os/air/session.mjs','os/stage/cast.mjs','os/stage/media.mjs','os/stage/backdrop.mjs','os/stage/strings.mjs'];
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Festival.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Festival"] iframe');
  await f.locator('.poster').waitFor();
  return f;
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Festival.html'),old),false);
  const f=await visit(page),local=script();
  local.roles[0].part='PRIVATE_552';
  await f.locator('#main').evaluate((el,body)=>el.ownerDocument.defaultView.WOS.api('/api/core/stage',{body}),
    {id,cast:[],script:local,visual:visuals(),rev:0,version:0,title:'離線演出的星光'});
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.waitForFunction(async old=>!!await caches.match('/os/Festival.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/Festival.html',{cacheName:'yw-shell-'+old}),old);
}
export async function rollback(page,updated=false){
  const calls=[];
  const sent=r=>{if(r.url().includes('warmth_link_'))calls.push(r.method());};
  page.on('request',sent);
  try{
    const f=await visit(page);
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await f.locator('[data-act=local]').first().click();
    await f.locator('[data-act=preview][data-id="'+id+'"]').click();
    const body=await f.locator('dialog[open] .book').innerText();
    assert.match(body,/站前的貓/);assert.doesNotMatch(body,/PRIVATE_552/);
    assert.equal(await f.locator('[data-act=vote],[data-act=show]').count(),0);
    if(updated)await rehearse(f);
    await f.locator('dialog[open] [data-act=close]').first().click();
    if(updated){
      await f.locator('#top [data-act=back]').click();
      await f.locator('[data-act=rill-sample]').click();
      const tv=f.locator('#sheet .tide-tv');
      await tv.locator('[data-slogan]').filter({hasText:'潮汐信箱'}).waitFor();
      await tv.locator('[data-act=rill-audio]').click();
      await tv.locator('[data-act=rill-audio][aria-pressed=true]').waitFor();
      await f.locator('[data-act=rill-change][data-id="sky.2"]').click();
      await tv.locator('[data-credit]').filter({hasText:'雨港'}).waitFor();
      assert.equal(await f.locator('[data-act=rill-ai],[data-act=rill-cast]').count(),0);
      await f.locator('dialog[open] [data-act=close]').first().click();
    }
    assert.deepEqual(calls,[]);
  }finally{page.off('request',sent);}
}
export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({build,files})=>{
    const cache=await caches.open('yw-shell-'+build),result={};
    for(const key of await cache.keys())if(/\/api\/|\/rest\/|warmth_link_/.test(new URL(key.url).pathname))throw Error('Unexpected private cache entry');
    for(const path of files){
      const r=await cache.match('/'+path);
      if(!r)throw Error('missing asset '+path);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      result[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{build,files:[...files,...shared]});
  for(const [path,hash] of Object.entries(hashes)){
    const body=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hash,createHash('sha256').update(body).digest('hex'),path);
  }
  await rollback(page,true);
  await boot();
  await rollback(page,true);
  return {checked:Object.keys(hashes).length};
}
