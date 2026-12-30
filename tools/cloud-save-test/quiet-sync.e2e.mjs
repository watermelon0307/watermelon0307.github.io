// The previous page can exit with unacknowledged local writes, even
// without a tap or a recorded activity time (e.g. a delayed operation).
// Keep the cloud receipt valid and the new page completely idle.
import assert from 'node:assert/strict';
import {createAccount,withDevices} from './live-devices.mjs';

const who=await createAccount();
await withDevices(async open=>{
  const phone=process.argv.includes('--webkit');
  const a=await open(who.first,{phone,width:phone?390:1180});
  const enter=async()=>{
    await a.page.goto(a.front+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await a.ready();
  };
  const hits=method=>a.requests.filter(r=>r.path.endsWith('/rpc/warmth_save_'+method) ||
    method==='commit' && r.path.endsWith('/rpc/warmth_save_commit_version')).length;
  await a.page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.setSetting('yw:initMode','none');
    db.run("INSERT INTO todos(id,title,created_by,created_at) VALUES('resume','初稿','user',?)",Date.now());
    await __yuwenLocal.flush();
  });
  await enter(); // settle one-time migrations before the receipt
  await a.page.evaluate(()=>YWCloud.enable());
  await a.page.waitForFunction(()=>YWCloud.status().cloud?.rev===1&&YWCloud.status().state==='idle',null,{timeout:30000});
  // Let the previous version’s independent history refresh drain first.
  // Exercise only the failed version check, not an unrelated background
  // cleanup request that WebKit can report as an error on navigation.
  await a.page.waitForLoadState('networkidle');
  a.intercept=async (route,path)=>{
    if(path!=='/rest/v1/rpc/warmth_save_list')return false;
    await route.abort('failed');
    return true;
  };
  const local=await a.page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.run("UPDATE todos SET title='上次離線的編輯' WHERE id='resume'");
    await __yuwenLocal.flush();
    return [YWCloud.status().state,db.get("SELECT title FROM todos WHERE id='resume'").title];
  });
  assert.deepEqual(local,['pending','上次離線的編輯']);
  await a.page.evaluate(()=>YWCloud.syncNow());
  assert.equal((await a.status()).state,'error');
  await a.page.goto(a.front+'/offline.html',{waitUntil:'domcontentloaded'});
  const commits=hits('commit');
  const lists=hits('list');
  a.intercept=null;
  await enter();
  await a.page.waitForFunction(()=>YWCloud.status().state==='idle' && !!YWCloud.status().cloud,null,{timeout:30000});
  assert(hits('list')>lists);
  const r=await a.page.evaluate(()=>{
    const title=YWVecMemApp.db.get("SELECT title FROM todos WHERE id='resume'")?.title;
    return {title,rev:YWCloud.status().cloud?.rev};
  });
  console.log('reopened',r);
  assert.equal(r.title,'上次離線的編輯');
  assert.equal(r.rev,2,'previous local edit was never checked');
  assert.equal(hits('commit'),commits+1);
  await a.page.evaluate(()=>YWCloud.syncNow());
  assert.equal(hits('commit'),commits+1,'checking again should not re-upload');
  console.log('✓ real receipt, offline edit survived exit and synced once on the next quiet startup');
});
