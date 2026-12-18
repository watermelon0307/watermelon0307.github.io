// The base build must contain Voyage. For first release exercise the old
// cache name with the real current page and real persistent profile.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const files=['os/Voyage.html',...['app.mjs','views.mjs','art.mjs','home.mjs','stops.mjs','voyage.css','strings.mjs'].map(n=>'os/voyage/'+n)];
const common=['yw-voyage.js','os/Dream.html','os/rating.js','os/shared/markup.mjs','os/shared/uuid.mjs'];
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home()});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Voyage.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Voyage"] iframe');
  await f.locator('#main[data-view=shelf]').waitFor();
  return f;
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Voyage.html'),old),false);
  const f=await visit(page);
  const action=x=>f.locator('[data-act="'+x+'"]').first().click();
  await action('new');
  await f.locator('#companion').selectOption('offline_char');
  await f.locator('#title').fill('斷線的月臺');
  await action('begin');
  await f.locator('[data-act=path][data-id=peak]').click();
  await action('choose');
  await f.locator('[data-act=card][data-id=peak00]').waitFor();
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.waitForFunction(async({files,old})=>{
    const one=await caches.open('yw-shell-'+old),two=await caches.open('yw-pages-'+old);
    return (await Promise.all(files.map(async path=>!!(await one.match('/'+path)||await two.match('/'+path))))).every(Boolean);
  },{old,files});
}
async function check(page,rev){
  const f=await visit(page);
  await f.locator('[data-act=open]').filter({hasText:'斷線的月臺'}).first().click();
  await f.locator('main[data-rev="'+rev+'"]').waitFor();
  await f.locator('[data-act=tab][data-id=album]').click();
  await f.locator('[data-act=card][data-id=peak00]').first().click();
  return f;
}
export const rollback=page=>check(page,1);
export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({build,files})=>{
    const c=await caches.open('yw-shell-'+build),result={};
    if(await c.match('/os/voyage/room3d.mjs'))throw Error('Fetched a 3D preview before use');
    for(const key of await c.keys())assertPublic(key.url);
    function assertPublic(url){if(new URL(url).pathname.includes('/api/'))throw Error('private entry in cache')}
    for(const path of files){
      const r=await c.match('/'+path);
      if(!r)throw Error('missing asset '+path);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      result[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{build,files:[...files,...common]});
  for(const [path,hash] of Object.entries(hashes)){
    const body=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hash,createHash('sha256').update(body).digest('hex'),path);
  }
  const f=await check(page,1);
  await f.locator('[data-act=edit]').click();
  await f.locator('#note').fill('旅途中離線寫下的短記');
  await f.locator('[data-act=note]').click();
  await f.locator('main[data-rev="2"]').waitFor();
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  const restored=await check(page,2);
  assert.equal(await restored.locator('blockquote').textContent(),'旅途中離線寫下的短記');
  await restored.locator('[data-act=remember]').click();
  const d=page.frameLocator('.wos-win.top.ready[data-page="Dream"] iframe');
  await d.locator('[data-s=append-trip]').waitFor();
  return {checked:Object.keys(hashes).length};
}
