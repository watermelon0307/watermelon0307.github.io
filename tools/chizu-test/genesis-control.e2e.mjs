import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/genesis',size:'small'});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.gn');
  const proof=await p.evaluate(async()=>{
    const [G,D,{store:S},R,V]=await Promise.all(['modules/genesis/plan','modules/database/data','core/store','core/registry','modules/genesis/versions'].map(f=>import('/chizu/'+f+'.mjs')));
    const id=G.build(G.byRules('做一個植物日記')),cid=G.tablesOf(S.peek(id))[0].id;
    const x=D.addMany(cid,[{'名字':'盆栽甲'}]).ids[0];
    const run=(n,args={})=>R.tools.get(n).run(args,{source:'ai'});
    const rejects=async f=>{try{await f();return false;}catch{return true;}};
    const query=()=>run('find_records',{database:cid});
    const write=()=>run('update_record',{id:x,values:{'名字':'盆栽乙'}});
    const denied=[R.canLeave(S.peek(id)),R.canLeave(S.peek(x)),R.canLeave(S.peek(cid)),
      (await run('list_apps')).data.length,(await run('list_databases')).data.length,await rejects(query),await rejects(write)];
    const version=V.checkpoint(id,'第一版');
    S.update(id,{title:'花房',toolMode:'read'});
    const read=[(await query()).data.length,await rejects(write),R.canLeave(S.peek(x))];
    S.update(id,{toolMode:'write'});await write();
    G.addFields(cid,[['盆器顏色','text']]);
    const plan=V.restorePlan(id,version.id);
    V.restore(id,version.id,plan);
    const event=S.peek(id);
    const saved={name:event.title,mode:event.toolMode,record:S.peek(x).title,versions:event.designHistory.length,
      added:S.peek(cid).fields.some(f=>f.name==='盆器顏色'),exported:G.toFile(id)};
    for(let i=0;i<22;i++)S.update(id,{title:'花室 '+i});
    location.hash='#/genesis/'+id;
    return {denied,read,saved,count:S.peek(id).designHistory.length,id};
  });
  assert.deepEqual(proof.denied,[false,false,false,0,0,true,true]);
  assert.deepEqual(proof.read,[1,true,true]);
  const v=proof.saved;
  assert.equal(v.mode,'write');assert.equal(v.name,'植物日記');
  assert.ok(v.versions>=3);assert.equal(v.record,'盆栽乙');assert.equal(v.added,true);
  assert.doesNotMatch(v.exported,/toolMode|designHistory|盆栽乙/);
  assert.equal(proof.count,15);
  await p.waitForSelector('.gn-app');
  await p.locator('.cz-ph').getByRole('button',{name:'更多'}).click();
  await p.getByRole('menuitem',{name:'版本與工具權限'}).click();
  await p.getByLabel('版本名稱').fill('可取用的版本');
  await p.getByRole('button',{name:'保存設計版本'}).click();
  await p.getByText(/可取用的版本/).first().click();
  await p.getByRole('button',{name:'回復這一版'}).first().waitFor();
  assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
  console.log('✓ 應用與資料庫權限、回復版本保留資料與現有權限、版本上限、可視化控制');
});
