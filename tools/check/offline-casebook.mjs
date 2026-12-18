// The artwork, locations and rules remain readable after a disconnected
// upgrade. The offline page must not manufacture a room or persist a ballot.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const assets=['os/Casebook.html',...['app.mjs','art.mjs','casefiles.mjs','guide.mjs','session.mjs',
  'sheets.mjs','strings.mjs','styles.css','views.mjs'].map(n=>'os/casebook/'+n)];
const shared=['os/link-api.js',...['live','link-room','private-model','markup','uuid'].map(x=>'os/shared/'+x+'.mjs')];
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Casebook.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Casebook"] iframe');
  await f.locator('.stories').waitFor();
  assert.equal(await f.locator('button.poster').count(),3);
  return f;
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Casebook.html'),old),false);
  await visit(page);
  await page.waitForFunction(async old=>!!await caches.match('/os/Casebook.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/Casebook.html',{cacheName:'yw-shell-'+old}),old);
}
export async function rollback(page){
  const calls=[];
  const sent=r=>{if(/warmth_link_casebook|api\/core\/casebook/.test(r.url()))calls.push(r.method());};
  page.on('request',sent);
  try{
    const f=await visit(page);
    await f.locator('[data-act=story]').first().click();
    await f.locator('dialog[open] .plate').waitFor();
    assert.match(await f.locator('dialog').innerText(),/第七封潮信/);
    await f.locator('[data-act=dismiss]').click();
    await f.locator('[data-act=rules]').click();
    await f.locator('.rules').waitFor();
    assert.equal(await f.locator('.rules li').count(),3);
    assert.equal(await f.locator('.clue,[data-phase]').count(),0);
    assert.deepEqual(calls,[]);
  }finally{page.off('request',sent);}
}
export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({files,build})=>{
    const c=await caches.open('yw-shell-'+build),result={};
    for(const key of await c.keys())if(new URL(key.url).pathname.includes('/api/'))throw Error('private entry');
    for(const path of files){
      const r=await c.match('/'+path);
      if(!r)throw Error('missing '+path);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      result[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{files:[...assets,...shared],build});
  for(const [path,digest] of Object.entries(hashes)){
    const bytes=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,path);
  }
  await rollback(page);
  await boot();
  await rollback(page);
  return {checked:Object.keys(hashes).length};
}
