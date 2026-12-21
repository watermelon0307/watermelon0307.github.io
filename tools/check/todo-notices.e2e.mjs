// The actual local API, notification consumer and persisted preview preference.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  page.setDefaultTimeout(10000);
  const key='warmth.local.notify.v1';
  const list=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).list.filter(e=>e.kind==='todo'),key);
  const count=n=>page.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)||'null')?.list?.filter(e=>e.kind==='todo').length===n,[key,n]);
  await page.evaluate(()=>{
    angelAdd('editor');
    YWPreferences.save({notify:true,preview:'full'});
    sim.now=Math.max(sim.now,Date.now())+3600000;
    const {db,bus}=YWVecMemApp;
    window.addTask=id=>{
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)",
        id,'測試書單'+id,'不進預覽',sim.now+3600000,'editor',sim.now);
      bus.publish({type:'refresh',scope:'todos'});
    };
    window.changeTask=async(id,patch)=>{
      const row=(await api('todos/query',{view:'record',id})).todos[0];
      await api('todos/'+id,{revision:row.revision,...patch},patch?'PUT':'DELETE');
    };
    addTask('td_one');
  });
  await count(1);
  const first=(await list())[0];
  assert.equal(first.title,'測試書單td_one');
  assert(first.due>first.at);
  assert.doesNotMatch(JSON.stringify(first),/不進預覽/);
  await page.evaluate(()=>addTask('td_two'));
  await count(2);
  assert((await list()).every(e=>e.at===first.at));
  await page.evaluate(()=>changeTask('td_two',{title:'新標題',due:null}));
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).list.some(e=>e.title==='新標題'&&e.due===null),key);
  assert.equal((await list()).length,2);
  assert(await page.evaluate(()=>YWPreferences.save({preview:'name'})));
  assert.doesNotMatch(JSON.stringify(await list()),/新標題|測試書單|不進預覽/);
  await page.evaluate(()=>{addTask('td_three');addTask('td_four');});
  await count(4);
  assert((await list()).every(e=>e.priv&&!e.title&&!e.due));
  await page.evaluate(async()=>{
    YWPreferences.save({preview:'full'});
    await Promise.all([changeTask('td_one',{done:true}),changeTask('td_two',null)]);
  });
  await count(2);
  const kept=await list();
  assert(kept.every(e=>e.priv&&!e.title&&!e.due));
  assert.deepEqual(kept.map(e=>e.todoId).sort(),['td_four','td_three']);
  await page.evaluate(()=>{YWPreferences.save({notify:false});sim.now+=1000;addTask('td_off');});
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).todoAt===sim.now,key);
  await page.evaluate(()=>{YWPreferences.save({notify:true});addTask('td_next');});
  await count(3);
  assert(!(await list()).some(e=>e.todoId==='td_off'));
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Private notification metadata, equal timestamps, preview withdrawal, task edit and removal');
});
