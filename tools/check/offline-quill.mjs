// A local manuscript remains reviewable without any invitation.
// The worker may cache the application, never collaboration data or invitations.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {visuals,rehearse} from './offline-cues.mjs';
import {wave,rate} from '../../os/quill/reel-mix.mjs';
import {script} from '../festival-test/story.mjs';

const id=randomUUID();
const carry=process.env.OFFLINE_CUT==='1';
let legacyId=null;
async function makeCard(f,title,caption){
  await f.locator('input[name=title]').fill(title);
  await f.locator('[data-cut=create] [type=submit]').click();
  await f.locator('[data-reel=title]').click();
  await f.locator('input[name=caption]').fill(caption);
  await f.locator('[data-cut=title] [type=submit]').click();
  await f.locator('[data-cut=clip] [name=caption]').waitFor();
}
const files=['os/Quill.html',...['app.mjs','views.mjs','document.mjs','session.mjs','strings.mjs','styles.css','tape.mjs','take-desk.mjs','take-player.mjs','take-source.mjs','take-mic.mjs',
  'joint-live.mjs','joint-model.mjs','joint-views.mjs','joint-player.mjs','joint-desk.mjs',
  'reel-desk.mjs','reel-views.mjs','reel-model.mjs','reel-media.mjs','reel-store.mjs','reel-play.mjs','reel-movie.mjs','reel-mix.mjs','reel-paint.mjs',
  'reel-compact.mjs','reel-webm.mjs','reel-verify.mjs'].map(n=>'os/quill/'+n)];
const shared=['os/stage/cues.mjs','os/stage/showcase.mjs','os/stage/cues.css','os/stage/ambience.mjs','os/stage/strings.mjs','os/stage/figures.mjs','os/stage/backdrop.mjs',
  'yw-stage.js','os/link-api.js','os/shared/live.mjs','os/shared/markup.mjs','os/shared/uuid.mjs','os/shared/link-room.mjs'];
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Quill"] iframe');
  await f.locator('.hero').waitFor();
  return f;
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Quill.html'),old),false);
  const f=await visit(page),local=script();
  local.roles[0].part='PRIVATE_783';
  await f.locator('#main').evaluate((el,body)=>el.ownerDocument.defaultView.WOS.api('/api/core/stage',{body}),
    {id,cast:[],script:local,visual:visuals(),rev:0,version:0,title:'離線創作的星光'});
  if(carry){
    await f.locator('[data-act=reel]').click();
    await makeCard(f,'上一版的剪接','CARRIED_CUT');
    await f.locator('[data-reel=back]').click();
    const button=f.locator('[data-reel=open]');
    await button.waitFor();
    legacyId=await button.getAttribute('data-value');
    assert.ok(legacyId);
    await f.locator('[data-reel=back]').click();
    await f.locator('.hero').waitFor();
  }
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.waitForFunction(async old=>!!await caches.match('/os/Quill.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/Quill.html',{cacheName:'yw-shell-'+old}),old);
}
export async function rollback(page,updated=false,again=false){
  const calls=[];
  const sent=r=>{if(r.url().includes('warmth_link_'))calls.push(r.method());};
  page.on('request',sent);
  try{
    const f=await visit(page);
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.equal(await f.locator('[data-act=joint],#joint').count(),0);
    await f.locator('[data-act=local]').first().click();
    await f.locator('[data-act=preview][data-id="'+id+'"]').click();
    const body=await f.locator('dialog[open] .book').textContent();
    assert.match(body,/站前的貓/);assert.doesNotMatch(body,/PRIVATE_783/);
    assert.equal(await f.locator('[data-act=propose],[data-act=friend],form[data-form=offer]').count(),0);
    if(updated)await rehearse(f);
    await f.locator('dialog[open] [data-act=close]').first().click();
    if(updated||carry){
      await f.locator('#top [data-act=back]').click();
      await f.locator('[data-act=reel]').click();
      const btn=k=>f.locator('[data-reel="'+k+'"]');
      await f.locator('form[data-cut=create]').waitFor();
      if(carry){
        await f.locator('[data-reel=open][data-value="'+legacyId+'"]').click();
        await f.locator('[data-cut=clip] [name=caption]').waitFor();
        assert.equal(await f.locator('[name=caption]').inputValue(),'CARRIED_CUT');
        await btn('back').click();
        await f.locator('form[data-cut=create]').waitFor();
        if(!updated){
          await btn('back').click();
          assert.deepEqual(calls,[]);
          return;
        }
      }
      if(!again)await makeCard(f,'離線剪接','PRIVATE_CUT');
      else await f.locator('article').filter({hasText:'離線剪接'}).locator('[data-reel=open]').click();
      await f.locator('[data-cut=clip] [name=caption]').waitFor();
      assert.equal(await f.locator('[name=caption]').inputValue(),'PRIVATE_CUT');
      if(updated){
        await btn('tab').and(f.locator('[data-value=layers]')).click();
        if(!again){
          const pcm=Float32Array.from({length:rate},(_,i)=>.15*Math.sin(2*Math.PI*440*i/rate));
          const [chooser]=await Promise.all([page.waitForEvent('filechooser'),f.locator('[data-reel=pick][data-value=layer]').click()]);
          page.once('dialog',d=>d.accept());
          await chooser.setFiles({name:'PRIVATE_CUT.wav',mimeType:'audio/wav',buffer:Buffer.from(await wave(pcm).arrayBuffer())});
          await f.locator('[data-cut=layer] [name=start]').fill('0.3');
          await f.locator('[data-cut=layer] [type=submit]').click();
          await f.locator('#reel-controls[aria-busy=false]').waitFor();
        }
        await f.locator('[data-cut=layer] [name=start]').waitFor();
        assert.equal(await f.locator('[data-cut=layer] [name=start]').inputValue(),'0.3');
        assert.equal(await btn('layer-select').count(),1);
        assert.equal(await btn('match').count(),0);
      }
      await btn('tab').and(f.locator('[data-value=output]')).click();
      if(updated){
        await btn('export').and(f.locator('[data-value=wave]')).click();
        const sound=f.locator('.reel-result [download$=".wav"]');
        await sound.waitFor();
        assert.deepEqual(await sound.evaluate(async el=>{
          const v=new Int16Array(await (await fetch(el.href)).arrayBuffer(),44);
          return [v.length,v.subarray(0,7200).every(n=>!n),v.subarray(7200,31200).some(n=>n>3200),v.subarray(31200).every(n=>!n)];
        }),[rate*3,true,true,true]);
      }
      await btn('export').and(f.locator('[data-value=movie]')).click();
      await f.locator('.reel-result [download$=".mov"]').waitFor();
      if(updated){
        await btn('export').and(f.locator('[data-value=compact]')).click();
        await f.locator('.reel-result [download$=".webm"]').waitFor();
      }
      await btn('back').click();
      await btn('open').first().waitFor();
      await btn('back').click();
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
  await rollback(page,true,true);
  return {checked:Object.keys(hashes).length};
}
