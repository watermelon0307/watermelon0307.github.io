// Real previous TrpgClub → new TABLE and Files. No connection or auth
// bypass. Keep the browser offline from activation through the second boot.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const only='離線港口',saved='離線手記';
const files=['os/TrpgClub.html','os/trpg.js','os/trpg-rules.js','os/trpg-modules.js',
  'os/trpg-gm.js','os/trpg-scenes.js','os/trpg.css','os/Table.html','os/shared/voice.mjs','os/shared/live.mjs',
  ...['app.mjs','portable.mjs','workshop.mjs','story.mjs','ui.mjs','performer.mjs','voice.mjs','session.mjs',
    'views.mjs','atlas.mjs','atlas-editor.mjs','postcard.mjs','strings.mjs','styles.css','observatory.svg'].map(x=>'os/table/'+x)];
const editions=['os/Modules.html',...['app.mjs','catalog.mjs','library.mjs','views.mjs','strings.mjs',
  'styles.css','library.svg'].map(n=>'os/modules/'+n)];
const docs=['os/album-store.js','yw-files.js','os/Files.html','os/files.css','os/files.mjs','os/shared/markup.mjs','os/shared/uuid.mjs'];
async function app(page,name){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{ if (WarmthOS.depth) WarmthOS.home(); });
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(name=>WarmthOS.nav(name+'.html',{}),name);
  return frame(page,name);
}
async function frame(page,name){
  const iframe=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe');
  return (await iframe.elementHandle({timeout:15000})).contentFrame();
}
export async function prepare(page,old){
  const empty=await page.evaluate(async ({old,files})=>{
    const c=await caches.open('yw-shell-'+old);
    return !(await Promise.all(files.map(path=>c.match('/'+path)))).some(Boolean);
  },{old,files});
  assert.ok(empty,'New users should not download TABLE automatically');
  const club=await app(page,'TrpgClub');
  await club.locator('.tr-quick').waitFor();
  const original=await club.evaluate(()=>{
    const doc={...TRPGModules.LIST[0],id:'origin001',source:'user',title:'升級前的故事'};
    localStorage.setItem('warmth.trpg.mods',JSON.stringify([doc]));
    return doc;
  });
  await page.waitForFunction(async old=>!!(await caches.match('/os/TrpgClub.html',{cacheName:'yw-pages-'+old}))||
    !!(await caches.match('/os/TrpgClub.html',{cacheName:'yw-shell-'+old})),old);
  return original;
}
export async function rollback(page,original){
  const club=await app(page,'TrpgClub');
  await club.locator('.tr-quick').waitFor();
  assert.equal(await club.evaluate(()=>navigator.onLine),false);
  const books=await club.evaluate(()=>JSON.parse(localStorage.getItem('warmth.trpg.mods')));
  assert.deepEqual(books,[original]);
  return true;
}
export async function verify(page,build,original,restart){
  const hashes=await page.evaluate(async({build,files})=>{
    const c=await caches.open('yw-shell-'+build), result={};
    for (const path of files) {
      const asset=await c.match('/'+path);
      if (!asset?.ok) throw Error('Missing '+path);
      const hash=await crypto.subtle.digest('SHA-256',await asset.arrayBuffer());
      result[path]=[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{build,files:[...files,...docs,...editions]});
  for(const [path,actual] of Object.entries(hashes)){
    const expected=createHash('sha256').update(await readFile(new URL('../../'+path,import.meta.url))).digest('hex');
    assert.equal(actual,expected,path);
  }
  const enter=async()=>{
    const club=await app(page,'TrpgClub');
    await club.locator('.tr-quick [data-q=online]').click();
    const t=await frame(page,'Table');
    await t.locator('[data-act=workshop]').click();
    await t.getByText(original.title,{exact:true}).first().waitFor({timeout:7500});
    return t;
  };
  const t=await enter();
  await t.locator('#file').setInputFiles({name:'port.twee',mimeType:'text/plain',
    buffer:Buffer.from(':: StoryTitle\n'+only+'\n:: 海邊\n[[出發->港口]]\n:: 港口\n月亮升起。')});
  await t.locator('[data-act=yes]').click();
  await t.locator('[data-act=saveModule]').click();
  await t.getByText(only,{exact:true}).first().waitFor();
  await t.locator('[data-act=modules]').click();
  const market=await frame(page,'Modules');
  assert.equal(await market.evaluate(()=>navigator.onLine),false);
  await market.locator('[data-act=tab][data-id=local]').click();
  await market.locator('[data-act=writer]').waitFor();
  assert.equal(await market.locator('[data-local]').count(),0);
  await market.locator('[data-act=writer]').click();
  const author=await frame(page,'Table');
  await author.getByText(only,{exact:true}).first().waitFor();
  const f=await app(page,'Files');
  await f.locator('[data-op=text]').first().click();
  await f.locator('dialog [name=title]').fill(saved);
  await f.locator('dialog [name=text]').fill('海邊日誌');
  await f.locator('dialog [type=submit]').click();
  await f.getByText(saved,{exact:true}).first().waitFor();
  await page.evaluate(()=>window.__yuwenLocal.flush());
  await restart();
  const check=await enter();
  await check.getByText(only,{exact:true}).first().waitFor();
  const [created,old]=await check.evaluate(()=>JSON.parse(localStorage.getItem('warmth.trpg.mods')));
  assert.deepEqual(old,original);
  assert.equal(created.title,only);
  const again=await app(page,'Files');
  assert.equal(await again.evaluate(()=>navigator.onLine),false);
  await again.getByText(saved,{exact:true}).first().waitFor();
  await again.locator('[data-op=open]').first().click();
  assert.equal(await again.locator('dialog [name=text]').inputValue(),'海邊日誌');
  await restart();
  return {files:Object.keys(hashes).length,catalog:true,oldIntact:true,newIntact:true};
}
