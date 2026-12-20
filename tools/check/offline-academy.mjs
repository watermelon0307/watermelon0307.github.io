// A real v1 study card, a previously visited Japanese course and no English
// course file. None of the old UI scripts may leak into the new exam window.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

let original;
const files=['os/Academy.html','os/academy.js','os/academy-index.js','os/academy-data.js','os/academy.css',
  'os/academy/questions.js','os/academy/ja.json','os/academy/exam.mjs','os/academy/exam.css',
  'os/academy/attempts.mjs','os/academy/core.mjs','os/shared/uuid.mjs','os/shared/markup.mjs'];
async function visit(page,lang){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(lang=>WarmthOS.nav('Academy.html#'+lang,{}),lang);
  const f=page.frameLocator('.wos-win.top.ready[data-page="Academy"] iframe');
  await f.locator('#acroot').waitFor();
  return s=>f.locator(s);
}
const card=q=>q('.ac-stage .fr .w').textContent();
export async function prepare(page,old) {
  await page.addLocatorHandler(page.locator('.ywt-hint.on'),async hint=>{
    await hint.getByRole('button',{name:'知道了',exact:true}).click();
  });
  const q=await visit(page,'en');
  await q('[data-a=ch][data-v=en-life]').first().click();
  await q('[data-a=cards][data-v=new]').click();
  await q('#acrate [data-a=flip]').click();await q('[data-a=rate][data-v="2"]').click();
  original=await card(q);
  assert.ok(original);
  await q('#acroot').evaluate(()=>WarmthAcademy.loadBank('ja').then(b=>b.q.length));
  await page.waitForFunction(async old=>{
    for(const key of ['/os/Academy.html','/os/academy/ja.json']){
      if(!await caches.match(key,{cacheName:'yw-pages-'+old})&&
          !await caches.match(key,{cacheName:'yw-shell-'+old}))return false;
    }
    return true;
  },old);
  await page.evaluate(()=>__yuwenLocal.flush());
}
export async function rollback(page) {
  const q=await visit(page,'en');
  await q('[data-a=resume]').click();
  assert.equal(await card(q),original);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
}
export async function verify(page,build,boot) {
  const actual=await page.evaluate(async({files,build})=>{
    const cache=await caches.open('yw-shell-'+build),out={};
    for(const key of await cache.keys())if(/\/api\/|\/rest\/|\/academy\/(?!ja)[a-z]{2}\.json/.test(key.url))
      throw Error('unexpected entry '+new URL(key.url).pathname);
    for(const path of files){
      const r=await cache.match('/'+path);if(!r)throw Error('missing '+path);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      out[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return out;
  },{build,files});
  for(const [path,hash] of Object.entries(actual)){
    const data=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hash,createHash('sha256').update(data).digest('hex'),path);
  }
  const q=await visit(page,'en');
  await q('[data-a=starter]').click();await q('[data-a=resume]').click();
  assert.equal(await card(q),original);
  await boot();
  const j=await visit(page,'ja');
  await j('[data-a=exam]').click();
  await j('[name=size]').selectOption('6');
  await j('[data-exam=begin]').click();await j('[data-exam=choose]').first().click();
  await j('[data-exam=choose][aria-pressed=true]').waitFor();
  await j('[data-exam=flag]').click();await j('.flag').waitFor();
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  const qa=await visit(page,'ja/exam');
  await qa('[data-exam=open]').first().click();
  await qa('[data-exam=jump][data-key="0"]').first().click();
  assert.equal(await qa('[data-exam=choose][aria-pressed=true]').count(),1);
  assert.ok(await qa('[data-exam=flag].flag').isVisible());
  await qa('[data-exam=check]').click();await qa('[data-exam=confirm]').click();
  await qa('[data-exam=drill]').waitFor();
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  return {checked:files.length,resumed:true,closed:true};
}
