// Exercise the real app while the browser network is disconnected.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {screen} from '../knowledge-test/screen.mjs';

const assets=['os/Knowledge.html',...['app.mjs','art.mjs','core.mjs','document.mjs','graph.mjs',
  'search.mjs','sources.mjs','strings.mjs','styles.css','views.mjs'].map(n=>'os/knowledge/'+n)];
const shared=['os/shared/markup.mjs','os/shared/uuid.mjs','os/shared/private-model.mjs'];
let id;
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Knowledge.html',{}));
  const ui=screen(page);
  await ui.btn('new').waitFor();
  return ui;
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Knowledge.html'),old),false);
  const {act,q,put,send,write}=await visit(page);
  await act('new');await put('name','島嶼記事');await send('create');
  await write('小島的風','窗邊的信箋');
  await act('back');id=await q('button.book').first().getAttribute('data-id');
  assert.ok(id);
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.waitForFunction(async({files,old})=>{
    const a=await caches.open('yw-shell-'+old),b=await caches.open('yw-pages-'+old);
    return (await Promise.all(files.map(async path=>!!(await a.match('/'+path)||await b.match('/'+path))))).every(Boolean);
  },{files:assets,old});
}
async function check(page,n){
  const ui=await visit(page),{act,q,search}=ui;
  await act('open',id);
  assert.equal(await q('.node').count(),n);
  await search('窗邊');
  assert.equal(await q('.hit').count(),n);
  assert.match(await q('#page').innerText(),/信箋/);
  return ui;
}
export const rollback=page=>check(page,1);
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
  const {write}=await check(page,1);
  await write('窗邊的歌','另一封信');
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  await check(page,2);
  return {checked:Object.keys(hashes).length};
}
