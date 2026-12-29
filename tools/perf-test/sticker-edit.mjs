// Real sticker endpoints, SQLite transactions and editing controls in a
// disposable chat. No model call and no live account.
import assert from 'node:assert/strict';

export async function createCategory(page) {
  return page.evaluate(async()=>{
    const r=await fetch('/api/sticker-cats',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'校園'})});
    if(!r.ok)throw Error(await r.text());
    return (await r.json()).id;
  });
}
export async function checkEdit(page,chat,st,cat) {
  assert.ok(cat);
  const id=st.id;
  const snapshot=()=>page.evaluate(id=>{
    const db=YWVecMemApp.db;
    return {...db.get("SELECT name,COALESCE(meaning,'') AS meaning,cat_id AS catId FROM stickers_ai WHERE id=?",id),
      off:db.getSetting('stickers_off',[]).includes(id)};
  },id);
  const sheet=chat.locator('.sp-ed');
  const open=async()=>{
    await chat.locator('.sp-mgr [data-grid] [data-id="'+id+'"]').click();
    await sheet.locator('[data-n]').waitFor();
  };
  const name=sheet.locator('[data-n]'), meaning=sheet.locator('[data-m]'), save=sheet.locator('[data-x=save]');
  const waitClose=()=>sheet.waitFor({state:'detached'});
  await page.evaluate(()=>{
    const db=YWVecMemApp.db, original=window.fetch;
    window.stickerChecks={requests:[],original};
    window.fetch=async function(url,init) {
      const path=new URL(url.url||url,location.href).pathname;
      if(!/^\/api\/stickers\//.test(path) || init?.method!=='PUT' && init?.method!=='POST')
        return original.apply(this,arguments);
      const entry={method:init.method,path,body:JSON.parse(init.body)};
      stickerChecks.requests.push(entry);
      const r=await original.apply(this,arguments);
      entry.status=r.status;
      return r;
    };
    // The fixture has its own disposable database. Use a normal trigger
    // because the SQLite export cycle discards temporary tables/triggers.
    // Exercise a failure in the second write, after the name and category.
    db.raw.exec("CREATE TRIGGER test_setting_error BEFORE INSERT ON settings WHEN NEW.key='stickers_off' BEGIN SELECT RAISE(ABORT,'test write error'); END");
  });
  const record=()=>page.evaluate(()=>stickerChecks.requests);
  const before=await snapshot();
  await open();
  await name.fill('新名字');
  await meaning.fill('在花園散步');
  await sheet.locator('[data-c]').selectOption(cat);
  await sheet.locator('[data-on]').evaluate(x=>x.click());
  const busy=await save.evaluate(b=>{
    const form=b.closest('.sp-ed');
    b.click();
    b.click();
    b.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    return [form.getAttribute('aria-busy'),b.disabled,form.querySelector('[data-m]').disabled];
  });
  assert.deepEqual(busy,['true',true,true]);
  await page.waitForFunction(()=>stickerChecks.requests[0]?.status);
  console.log('Failed save',JSON.stringify((await record()).map(r=>[r.path.split('/').pop(),r.status])),await snapshot());
  assert.deepEqual((await record()).map(r=>r.status),[500]);
  await sheet.locator('[data-problem]').waitFor({state:'visible'});
  assert.deepEqual(await snapshot(),before,'settings failure must roll back the complete edit');
  assert.equal(await name.inputValue(),'新名字');
  assert.equal(await meaning.inputValue(),'在花園散步');
  assert.equal(await sheet.locator('[data-c]').inputValue(),cat);
  assert.equal(await sheet.locator('[data-on]').isChecked(),false);
  assert.equal(await save.isEnabled(),true);
  await page.evaluate(()=>YWVecMemApp.db.raw.exec('DROP TRIGGER test_setting_error'));
  await save.click();
  await waitClose();
  const saved=await snapshot();
  assert.deepEqual(saved,{name:'新名字',meaning:'在花園散步',catId:cat,off:true});
  const requests=await record();
  assert.deepEqual(requests.map(r=>r.status),[500,200]);
  assert.deepEqual(requests[0].body,requests[1].body);
  const request=(method,path,body)=>page.evaluate(async ({method,path,body})=>{
    const r=await stickerChecks.original.call(window,path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    return r.status;
  },{method,path,body});
  const path='/api/stickers/'+encodeURIComponent(id);
  const update=body=>request('PUT',path+'/changes',body);
  assert.equal(await update(requests[1].body),200);
  assert.deepEqual(await snapshot(),saved,'retry must be idempotent');
  assert.equal(await update({changes:{name:'表情2',off:false},expected:{name:saved.name,off:true}}),400);
  assert.equal(await update({changes:{catId:'absent',off:false},expected:{catId:cat,off:true}}),404);
  assert.equal(await update({changes:{off:'true'},expected:{off:true}}),400);
  assert.equal(await update({changes:{meaning:'test'},expected:{}}),400);
  assert.deepEqual(await snapshot(),saved);
  console.log('PASS one write request, duplicate clicks blocked, SQLite rollback, same-request retry, invalid inputs');
  // An older client edits a different field. Keep it without a conflict.
  await open();
  await name.fill('校園花園');
  assert.equal(await request('PUT',path+'/edit',{meaning:'外部用途'}),200);
  await save.click();
  await waitClose();
  assert.deepEqual(await snapshot(),{...saved,name:'校園花園',meaning:'外部用途'});
  assert.deepEqual((await record()).at(-1).body,{changes:{name:'校園花園'},expected:{name:saved.name}});
  // Concurrent edits to the same field require review and a second Save.
  await open();
  await name.fill('自己的新名字');
  assert.equal(await request('PUT',path+'/edit',{name:'另一個名字',meaning:'更新的用途'}),200);
  await save.click();
  await sheet.locator('[data-x=keep]').waitFor({state:'visible'});
  assert.equal(await name.inputValue(),'自己的新名字');
  assert.equal(await save.isEnabled(),false);
  assert.match(await sheet.locator('[data-message]').textContent(),/另一/);
  assert.equal((await snapshot()).name,'另一個名字');
  await sheet.locator('[data-x=keep]').click();
  assert.equal(await name.inputValue(),'自己的新名字');
  assert.equal(await meaning.inputValue(),'更新的用途');
  assert.equal((await snapshot()).name,'另一個名字');
  await save.click();
  await waitClose();
  await open();
  await name.fill('草稿');
  assert.equal(await request('PUT',path+'/edit',{name:'最新名稱'}),200);
  await save.click();
  await sheet.locator('[data-x=use]').click();
  assert.equal(await name.inputValue(),'最新名稱');
  await save.click();
  await waitClose();
  assert.deepEqual((await record()).map(r=>r.status),[500,200,200,409,200,409]);
  const final={...saved,name:'最新名稱',meaning:'更新的用途'};
  assert.deepEqual(await snapshot(),final);
  // Other chat cases use ?from=intro to simulate the return from the
  // sign-in screen. A direct refresh without that query needs a signed-in
  // session for this same local fixture. External traffic is blocked.
  await page.evaluate(()=>{
    const {id}=JSON.parse(localStorage.getItem('yowen_session'));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id},
      access_token:'local-test',refresh_token:'local-test',expires_at:Math.floor(Date.now()/1000)+3600}));
    sessionStorage.setItem('warmth.notice.shown','1');
  });
  const reload=await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(reload.status(),200);
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && !!window.YWVecMemApp,null,{timeout:45000});
  assert.deepEqual(await snapshot(),final);
  console.log('PASS stale field protection, both conflict choices, no-op save, unrelated edits retained across reload');
}
