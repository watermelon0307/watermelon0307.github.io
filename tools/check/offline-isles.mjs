// Local maps use the real profile. The cached game does not store remote
// presence, badges, leases, private coordinates or signed account responses.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const assets=['os/Isles.html',...['app.mjs','art.mjs','atlas.mjs','chart.mjs','harbor.svg','palette.mjs',
  'render.mjs','session.mjs','strings.mjs','styles.css','views.mjs'].map(n=>'os/isles/'+n)];
const spatial=['os/isles/spatial.mjs','os/isles/landscape.mjs','vendor/three/three.min.js'];
const shared=['os/link-api.js','os/shared/markup.mjs','os/shared/uuid.mjs','os/shared/live.mjs'];
let used3D=false;
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Isles.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Isles"] iframe');
  const q=s=>f.locator(s),idle=()=>q('#isles[aria-busy=false]').waitFor();
  const act=async(x,id)=>{
    await idle();
    await q((x==='jump'?'#sheet ':'')+'[data-act="'+x+'"]'+(id==null?'':'[data-id="'+id+'"]')).first().click();
    await idle();
  };
  await q('[data-act=solo]').waitFor();
  return {act,q};
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Isles.html'),old),false);
  const {act,q}=await visit(page);
  await act('dress');await act('cap',3);await act('coat',1);await act('outfit');
  await act('solo');await q('#world canvas').waitFor();
  used3D=await q('#world canvas').evaluate(c=>!!c.getContext('webgl2'));
  await act('dest');await act('jump',1);await act('light',1);
  assert.equal(await q('.progress i.on').count(),1);
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.waitForFunction(async({files,old})=>{
    const a=await caches.open('yw-shell-'+old),b=await caches.open('yw-pages-'+old);
    return (await Promise.all(files.map(async path=>!!(await a.match('/'+path)||await b.match('/'+path))))).every(Boolean);
  },{files:[...assets,...(used3D?spatial:[])],old});
}
async function check(page,n){
  const {act,q}=await visit(page);
  assert.equal(await q('.progress i.on').count(),n);
  assert.match(await q('.identity').textContent(),/松石 · 星星冠/);
  await act('solo');
  await q('#world canvas').waitFor();
  assert.equal(await q('.progress i.on').count(),n);
  return act;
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
  },{files:[...assets,...shared,...(used3D?spatial:[])],build});
  for(const [path,digest] of Object.entries(hashes)){
    const bytes=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,path);
  }
  const act=await check(page,1);
  await act('dest');await act('jump',4);await act('light',4);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  await check(page,2);
  return {checked:Object.keys(hashes).length,used3D};
}
