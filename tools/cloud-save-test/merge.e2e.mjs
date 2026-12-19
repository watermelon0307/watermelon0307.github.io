// Browser integration against disposable Auth, PostgREST and Storage.
// The network harness is restricted to localhost in live-devices.mjs.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createAccount,withDevices} from './live-devices.mjs';
const who=await createAccount();
const item=randomUUID(), extra=randomUUID();
const title='街燈與貓',original='第四章',mobile='手機的版本';
const cloud='桌機的版本 <img src=x onerror=alert(1)>',later='桌機剛存好的另一版';
const api=(d,path,body,method=body?'POST':'GET')=>d.page.evaluate(async({path,body,method})=>{
  const r=await fetch('/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw Error('Local API error '+path+' '+r.status);
  return r.json();
},{path,body,method});
const file=(d,data)=>api(d,'core/files',data);
const create=(d,id,title,text)=>file(d,{id,op:'create',kind:'text',title,text});
const edit=(d,rev,text)=>file(d,{id:item,op:'edit',rev,text});
const on=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state;});
const sync=d=>d.page.evaluate(async()=>{await YWCloud.syncNow();return YWCloud.status().state;});
const off=d=>d.page.evaluate(()=>YWCloud.disable());
const local=d=>d.page.evaluate(()=>{
  const db=YWVecMemApp.db;
  const files=db.get("SELECT 1 FROM sqlite_schema WHERE name='os_documents'")?
    db.all('SELECT id,title,body,rev FROM os_documents ORDER BY title'):[];
  const tasks=db.all('SELECT id,title,done_at,due_at,note FROM todos ORDER BY title');
  return {files,tasks,held:!!localStorage.getItem('warmth.cloud.review')};
});
const cloudWrites=d=>d.requests.filter(r=>r.path.includes('/rpc/warmth_save_commit')).length;
const top=d=>d.page.locator('#ywcm');
const action=(d,key)=>top(d).locator('[data-do="'+key+'"]').click();
const row=(d,title)=>top(d).locator('article').filter({hasText:title});
const select=(d,title)=>row(d,title).getByRole('checkbox').check();
const expanded=async(d,title)=>{
  const e=row(d,title);
  await e.locator('summary').click();
  await e.locator('.panels .copy').first().waitFor();
  return e.locator('.panels .copy').allTextContents();
};
const ready=async d=>{
  await top(d).locator('article,[role=alert],#ywcm-count').first().waitFor();
  const error=top(d).locator('[role=alert]');
  if(await error.count())throw Error('comparison failed: '+await error.textContent());
  await fits(d);
};
async function fits(d){
  const ok=await top(d).evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().x>=0&&
    el.getBoundingClientRect().width<=innerWidth&&el.getBoundingClientRect().height<=innerHeight+1);
  assert(ok,'dialog outside viewport');
}
async function compare(d){
  await d.click('compare');
  await ready(d);
}
async function confirm(d){
  await action(d,'review');
  await fits(d);
  await action(d,'add');
  await top(d).locator('[data-do=back]').waitFor();
}
async function resume(d){
  await d.page.reload({waitUntil:'domcontentloaded'});
  await d.ready();
}
async function inspectError(d,match){
  const error=top(d).getByRole('alert');
  await error.waitFor();
  assert.match(await error.innerText(),match);
}
await withDevices(async open=>{
  const a=await open(who.first);
  await create(a,item,title,original);
  const task=await api(a,'todos',{title:'還書',note:'圖書館',due:'2030-01-31T10:30:00Z'});
  assert(task.id&&task.dueAt);
  assert.equal(await on(a),'idle');
  const initial=(await a.status()).cloud.rev;
  assert.equal(initial,1);
  const same=await who.signIn();
  assert.notEqual(same.access_token,who.first.access_token);
  const b=await open(same,{width:320,phone:true,name:'隨身手機'});
  assert.equal(await on(b),'wait');
  await compare(b);
  assert.equal(await top(b).locator('article').count(),2);
  await b.shot('first');
  await action(b,'back');
  assert.equal((await local(b)).files.length,0);
  assert.equal(cloudWrites(b),0);
  console.log('first sign-in, preview, cancel OK');
  const before=await b.page.evaluate(()=>performance.timeOrigin);
  for(let n=0;n<3;n++) {
    await b.click('use-cloud');
    await b.click('yes');
    const event=await b.page.waitForFunction(start=>{
      if(performance.timeOrigin!==start)return 'reload';
      if(document.querySelector('#ywcl.in [data-review-changed]'))return 'changed';
      if(window.YWCloud?.status().state==='error')return 'error';
    },before,{timeout:36000});
    const state=await event.jsonValue().catch(()=>'reload');
    if(state==='reload')break;
    assert.equal(state,'changed');
    assert.equal((await local(b)).files.length,0);
    assert.equal(cloudWrites(b),0);
    console.log('initial settings changed, new explicit restore review requested');
  }
  await b.page.waitForFunction(()=>window.YWCloud?.status().cloud?.rev>=1 &&
    ['idle','pending'].includes(YWCloud.status().state),null,{timeout:36000});
  await b.ready();
  assert.equal((await local(b)).files[0].body,original);
  b.offline=true;
  await edit(b,1,mobile);
  await api(b,'todos/'+task.id,{note:'放書包'},'PUT');
  await create(b,randomUUID(),'手機便箋','只留在手機上');
  await b.page.evaluate(()=>__yuwenLocal.flush());
  console.log('whole cloud restore and offline changes OK');
  await off(a);
  await edit(a,1,cloud);
  await api(a,'todos/'+task.id,{done:true},'PUT');
  await create(a,extra,'車票','未勾選');
  assert.equal(await on(a),'idle');
  const rev=(await a.status()).cloud.rev;
  assert(rev>1);
  await off(a);
  b.offline=false;
  assert.equal(await sync(b),'wait');
  assert.equal(cloudWrites(b),0);
  await compare(b);
  await top(b).locator('[data-filter=diff]').click();
  assert.equal(await top(b).locator('article').count(),2);
  const sides=await expanded(b,title);
  assert.deepEqual(sides,[cloud,mobile]);
  assert.equal(await top(b).locator('img').count(),0);
  await select(b,title);
  await b.shot('two-sides');
  await top(b).locator('[data-filter=task]').click();
  await select(b,'還書');
  await action(b,'review');
  await fits(b);
  await b.shot('before');
  await off(a);
  await edit(a,2,later);
  assert.equal(await on(a),'idle');
  const head=(await a.status()).cloud.rev;
  assert(head>rev);
  await off(a);
  await action(b,'add');
  await inspectError(b,/存檔已變更/);
  assert.equal((await local(b)).held,false);
  assert.equal((await local(b)).files.length,2);
  await action(b,'retry');
  await ready(b);
  assert.equal(await top(b).locator('input:checked').count(),0);
  assert.deepEqual(await expanded(b,title),[later,mobile]);
  console.log('new cloud revision stopped a stale approval OK');
  await select(b,title);
  await select(b,'還書');
  await action(b,'review');
  await api(b,'todos/'+task.id,{note:'請放側袋'},'PUT');
  await action(b,'add');
  await inspectError(b,/存檔已變更/);
  assert.equal((await local(b)).held,false);
  assert.equal(cloudWrites(b),0);
  await action(b,'retry');
  await ready(b);
  assert.deepEqual(await expanded(b,'還書'),['圖書館','請放側袋']);
  console.log('a local edit invalidated the second approval OK');
  await select(b,title);
  await select(b,'還書');
  await confirm(b);
  assert.match(await top(b).innerText(),/已儲存/);
  await b.shot('after');
  await action(b,'back');
  const added=await local(b);
  assert(added.held);
  assert.equal(added.files.length,3);
  assert(!added.files.some(r=>r.id===extra));
  assert.equal(added.files.find(r=>r.id===item).body,mobile);
  assert.equal(added.files.find(r=>r.title===title+' (r'+head+')').body,later);
  assert.equal(added.tasks.length,2);
  assert.equal(added.tasks.find(r=>r.id===task.id).note,'請放側袋');
  const second=added.tasks.find(r=>r.id!==task.id);
  assert.equal(second.due_at,task.dueAt);
  assert(second.done_at);
  await b.click('later');
  await resume(b);
  await b.page.waitForFunction(()=>window.YWCloud?.status().state==='wait');
  assert.deepEqual(await local(b),added);
  assert.equal(await sync(b),'wait');
  assert.equal(cloudWrites(b),0);
  await compare(b);
  assert.equal(await top(b).locator('article').count(),1);
  assert.equal(await row(b,'車票').count(),1);
  await action(b,'back');
  assert.equal((await a.status()).cloud.rev,head);
  console.log('durable selective merge, dates, replay guard and review hold after reload OK');
  await b.click('use-local');
  await b.click('yes');
  async function settle() {
    return b.page.waitForFunction(()=>YWCloud.status().state==='idle'&&YWCloud.status().cloud.rev>1 ||
      document.querySelector('#ywcl.in [data-a=use-local]') || YWCloud.status().state==='error',null,{timeout:18000});
  }
  await settle();
  if ((await b.status()).state==='wait') {
    // Boot may finish a setting change between preview and whole-save
    // confirmation. Check data again before a separate approval.
    assert.equal(cloudWrites(b),0);
    assert.equal(await b.page.locator('#ywcl.in [data-review-changed]').count(),1);
    assert.deepEqual(await local(b),added);
    console.log('full-save basis changed on boot, reviewing again');
    await b.click('use-local');
    await b.click('yes');
    await settle();
  }
  assert.equal((await b.status()).state,'idle');
  assert.equal(cloudWrites(b),1);
  assert(b.requests.some(r=>r.path.endsWith('warmth_save_commit_version')));
  assert(!(await local(b)).held);
  assert.equal((await b.status()).cloud.rev,head+1);
  await b.page.evaluate(()=>YWCloud.history());
  await b.page.locator('#ywcl [data-a=hist-pick]').first().waitFor();
  assert((await b.page.locator('#ywcl [data-a=hist-pick]').count())>=1);
  console.log('explicit second confirmation created a new version and retained history OK');
  const stranger=await createAccount();
  const key=await a.page.evaluate(()=>YWIdn.scope||'origin');
  const location=a.requests.find(r=>r.method==='POST'&&r.path.includes('/object/warmth-saves/')).path;
  const outsider=await fetch(a.api+location.replace('/object/','/object/authenticated/'),{
    method:'GET',headers:{authorization:'Bearer '+stranger.first.access_token,apikey:process.env.LOCAL_ANON_KEY}});
  assert([400,401,403,404].includes(outsider.status));
  const foreign=await fetch(a.api+'/rest/v1/rpc/warmth_save_get',{method:'POST',
    headers:{authorization:'Bearer '+stranger.first.access_token,apikey:process.env.LOCAL_ANON_KEY,
      'content-type':'application/json'},body:JSON.stringify({p_scope:key})});
  assert(foreign.ok);
  assert(!await foreign.text().then(text=>text.trim()&&JSON.parse(text)));
  console.log('another authenticated account receives neither manifest nor private object OK');
});
