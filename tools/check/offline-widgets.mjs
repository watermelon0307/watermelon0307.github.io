// An already visited board must remain useful after an interrupted upgrade.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const files=['yw-widgets.js','os/Widgets.html','os/shared/markup.mjs',
  ...['cards.mjs','view.mjs','strings.mjs','panel.css'].map(x=>'os/widgets/'+x)];
const title='私人離線待辦·QA42';
const home=async page=>{
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
};
async function board(page){
  await home(page);
  await page.evaluate(()=>WarmthOS.nav('Widgets.html'));
  const el=await page.locator('.wos-win.top.ready[data-page=Widgets] iframe').elementHandle({timeout:16000});
  const frame=await el.contentFrame();
  await quiet(frame);
  return frame;
}
const quiet=frame=>frame.waitForFunction(()=>document.querySelector('#panel[aria-busy=false] #grid article'));
const flush=page=>page.evaluate(async()=>{
  await __yuwenLocal.flush();return YWVecMemApp.db.getSetting('core.widgets.v1');
});
export async function prepare(page,old){
  await page.evaluate(text=>{
    YWVecMemApp.db.run('INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)',
      'wd-offline',text,'Private body',Date.now()+2e6,'me',Date.now());
  },title);
  const frame=await board(page);
  await frame.locator('[data-do=edit]').click();
  await frame.locator('[data-size-of=tasks]').selectOption('l');
  await frame.locator('[data-do=save]').click();await quiet(frame);
  await frame.locator('[data-do=allow][data-kind=tasks]').click();
  await frame.locator('dialog [data-do=grant]').click();await quiet(frame);
  await frame.getByText(title,{exact:true}).waitFor();
  const original=await flush(page);
  assert.equal(original.boards[0].revision,1);
  assert.ok(!JSON.stringify(original).includes(title));
  await page.waitForFunction(async id=>{
    for(const prefix of ['yw-shell-','yw-pages-']){
      const c=await caches.open(prefix+id);
      if(await c.match('/os/Widgets.html'))return true;
    }
    return false;
  },old,{timeout:13000});
  await home(page);
  return original;
}
export async function verify(page,build,original,restart,serverDown=false){
  assert.deepEqual(await flush(page),original);
  assert.equal(await page.evaluate(()=>navigator.onLine),serverDown);
  const hashes=await page.evaluate(async({files,build,title})=>{
    const result={},cache=await caches.open('yw-shell-'+build);
    for(const path of files){
      const file=await cache.match('/'+path);
      if(!file?.ok)throw Error('Missing '+path);
      const bytes=await file.arrayBuffer();
      if(new TextDecoder().decode(bytes).includes(title))throw Error('Leaked '+path);
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      result[path]=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{files,build,title});
  for(const path of files){
    const bytes=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hashes[path],createHash('sha256').update(bytes).digest('hex'),path);
  }
  // Before visiting Widgets, open the newly updated page controls cold.
  // This exercises both the embedded folder handler and the lazy page module.
  await home(page);
  const launcher=page.frames().find(f=>f.url().includes('/os/Home.dc.html'));
  await launcher.waitForFunction(()=>window.WOS?.instance()?.pressFolder && document.querySelector('#hmroot'));
  const geometry=()=>launcher.evaluate(()=>WOS.instance().deskImage(WOS.instance().state));
  const before=await geometry();
  await launcher.evaluate(()=>WOS.instance().setState({edit:true}));
  await launcher.locator('#hm-pages').click();
  await launcher.locator('.dk-pages .dk-pg').first().waitFor();
  await page.keyboard.press('Escape');
  await launcher.locator('.dk-pages').waitFor({state:'detached'});
  await launcher.locator('.hm-edit .ebd').click();
  assert.equal(await geometry(),before);
  const frame=await board(page);await frame.getByText(title,{exact:true}).waitFor();
  await frame.locator('#lock').click();
  await frame.locator('[data-do=deny][data-kind=tasks]').click();await quiet(frame);
  await frame.locator('[data-do=edit]').click();
  await frame.locator('[data-do=before][data-kind=tasks]').click();
  await frame.locator('[data-do=save]').click();await quiet(frame);
  const updated=await flush(page);
  assert.equal(updated.boards[0].revision,2);
  assert.deepEqual(updated.boards[0].items[2],{kind:'tasks',size:'l'});
  await restart();
  const next=await board(page);
  assert.deepEqual(await flush(page),updated);
  assert.equal(await next.getByText(title,{exact:true}).count(),0);
  assert.equal(await next.locator('article').nth(2).getAttribute('data-id'),'tasks');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT title FROM todos WHERE id='wd-offline'").title),title);
  await home(page);await restart();
  return {files:files.length,reordered:true,hidden:true,retained:true};
}
