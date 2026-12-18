// Deliberate network faults after successful local Storage reads. Real
// authentication, authorisation, data and signatures on both devices.
import {createAccount,withDevices} from './live-devices.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const account=await createAccount();
const enable=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state;});
const deferred=()=>{let deliver;const promise=new Promise(resolve=>deliver=resolve);return {promise,deliver};};
const body='長長的試閱內容，必須本人核對。'.repeat(216);
const titles=['星河與琉璃','秋日速寫','晨讀','夕照','排練','河岸','北方旅行','南方記事','西風','夏日午後','清晨','小日子'];
const inspect=d=>d.page.evaluate(()=> {
  const db=YWVecMemApp.db;
  return {
    held:!!localStorage.getItem('warmth.cloud.review'),
    docs:db.get("SELECT 1 FROM sqlite_schema WHERE name='os_documents'")?db.all('SELECT title FROM os_documents').map(r=>r.title):[],
    count:db.get("SELECT 1 FROM sqlite_schema WHERE name='os_merge_receipts'")?
      db.get('SELECT count(*) AS count FROM os_merge_receipts').count:0
  };
});
const empty={held:false,docs:[],count:0};
await withDevices(async open=>{
  const source=await open(account.first);
  const ids=await source.page.evaluate(async records=>{
    const keys=[];
    for(const data of records) {
      const response=await fetch('/api/core/files',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify(data)});
      if(response.status!==200)throw Error('local document error');
      keys.push(data.id);
    }
    return keys;
  },titles.map(title=>({id:randomUUID(),title,text:body,kind:'text',op:'create'})));
  assert.equal(ids.length,titles.length);
  assert.equal(await enable(source),'idle');
  await source.page.evaluate(()=>YWCloud.disable());
  const target=await open(await account.signIn(),{width:1024,lang:'en',name:'Writing desk'});
  const p=target.page,box=p.locator('#ywcm'),alert=box.getByRole('alert');
  const step=key=>box.locator('[data-do="'+key+'"]').click();
  const clear=async()=>assert.deepEqual(await inspect(target),empty);
  const confirm=async()=>{await step('review');await step('add');};
  const article=()=>box.locator('article').first();
  const bytesPath=path=>path.startsWith('/storage/v1/object/authenticated/');
  const commits=()=>target.requests.filter(r=>r.path.includes('/rpc/warmth_save_commit')).length;
  assert.equal(await enable(target),'wait');
  let corrupt=0;
  target.intercept=async(route,path)=>{
    if(!bytesPath(path))return false;
    const r=await route.fetch();
    assert.equal(r.status(),200);
    const data=await r.body();
    data[10]^=0xba;
    data[40]^=0xb2;
    corrupt++;
    await route.fulfill({response:r,body:data});
    return true;
  };
  await target.click('compare');
  await alert.waitFor();
  assert.match(await alert.innerText(),/could not be verified/);
  assert.equal(corrupt,1);
  await clear();
  const waiting=deferred(),release=deferred(),released=deferred();
  target.intercept=async(route,path)=>{
    if(!bytesPath(path))return false;
    const response=await route.fetch();
    waiting.deliver();
    await release.promise;
    try{await route.fulfill({response});}catch{/* Client has aborted the request. */}
    released.deliver();
    return true;
  };
  await step('retry');
  await waiting.promise;
  await p.keyboard.press('Escape');
  await box.waitFor({state:'detached'});
  release.deliver();
  await released.promise;
  await clear();
  target.intercept=null;
  console.log('corrupted download refused, escape cancelled a different verified download');
  await target.click('compare');
  await article().waitFor();
  assert.equal(await box.locator('article').count(),10);
  const first=article().getByRole('checkbox');
  await first.focus();
  await p.keyboard.press('Space');
  assert(await first.isChecked());
  const lead=await article().locator('bdi').first().textContent();
  await step('more');
  assert.equal(await box.locator('article').count(),2);
  const last=await article().locator('bdi').first().textContent();
  await article().getByRole('checkbox').check();
  await step('prev');
  assert(await first.isChecked());
  await step('review');
  assert.equal(await box.locator('article').count(),2);
  await step('revise');
  await article().locator('summary').click();
  await box.locator('.copy').waitFor();
  await target.shot('keyboard');
  assert((await box.innerText()).includes(last)===false);
  assert(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  // Abort exactly the second file creation. The receipt and the first file
  // are part of the same SQL transaction.
  await p.evaluate(()=>{
    const live=YWVecMemApp.db,original=live.run;
    let writes=0;
    live.run=function(sql,...data){
      if(sql.startsWith('INSERT INTO os_documents')&&++writes===2){
        live.run=original;
        throw new Error('out_of_space');
      }
      return original.apply(this,[sql,...data]);
    };
  });
  await confirm();
  await alert.waitFor();
  assert.match(await alert.innerText(),/not enough local space/);
  await clear();
  await step('retry');
  await article().waitFor();
  assert(!await first.isChecked());
  assert.equal(commits(),0);
  console.log('keyboard, pagination, revise and 2-file write rollback OK');
  await first.check();
  // Failed foreground flush after commit must not report a durable save.
  await p.evaluate(()=>{
    const local=__yuwenLocal,flush=local.flush;
    local.flush=function(){
      if(YWVecMemApp.db.get("SELECT 1 FROM sqlite_schema WHERE name='os_merge_receipts'")){
        local.flush=flush;
        return Promise.reject(new Error('storage interrupted'));
      }
      return flush();
    };
  });
  await confirm();
  await alert.waitFor();
  assert.match(await alert.innerText(),/write could not be verified/);
  assert.equal(await box.locator('[data-do=retry]').count(),0);
  assert.deepEqual(await inspect(target),{held:true,count:1,docs:[lead]});
  await p.evaluate(()=>__yuwenLocal.flush());
  await step('back');
  await target.click('compare');
  await article().waitFor();
  assert.equal(await box.locator('article').filter({hasText:lead}).count(),0);
  await step('more');
  assert.equal(await box.locator('article').count(),1);
  assert.equal(await box.locator('article').filter({hasText:lead}).count(),0);
  console.log('disk warning, explicit flush, no duplicate after reopening OK');
  await first.check();
  await step('review');
  await p.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  await box.waitFor({state:'detached'});
  assert.equal(await p.locator('#ywcl [data-a=compare]').count(),0);
  assert.equal(commits(),0);
  console.log('leaving profile during review removed content and consent OK');
});
