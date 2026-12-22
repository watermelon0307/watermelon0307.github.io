import assert from 'node:assert/strict';
import {desk,script,note,uuid,offer,state,act,history,propose,list} from './db.mjs';
import '../../yw-stage.js';

await desk(async({a,b,pg,query,scalar,connect})=>{
  const {id}=await offer(a,b);
  const either=await Promise.allSettled([act(b,id,1,'join'),act(b,id,1,'join')]);
  assert.equal(either.filter(o=>o.status==='fulfilled').length,1);
  const doc=script();
  const changed=async(path,old,value)=>{
    const start=await state(a,id);
    await propose(a,id,start.revision,path,old,value);
    const x=await state(b,id);
    assert.equal(x.changes[0].path,path);
    assert.equal(x.changes[0].mine,false);
    const race=await Promise.allSettled([act(b,id,x.tick,'accept',x.changes[0].id),
      act(b,id,x.tick,'accept',x.changes[0].id)]);
    assert.equal(race.filter(o=>o.status==='fulfilled').length,1);
    const fresh=await state(a,id);
    assert.equal(fresh.revision,start.revision+1);
    assert.equal(fresh.tick,start.tick+2);
    assert.notEqual(fresh.digest,x.digest);
    assert.equal(fresh.changes.length,0);
    YWStage.script(fresh.body,true);
  };
  await assert.rejects(propose(a,id,1,'part.0','','秘密備註'),/FIELD/);
  await assert.rejects(propose(a,id,1,'role.0.0','','missing'),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'feeling.0.0','happy','missing'),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'set.0','coast','https://example.invalid/'),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'caption.0.0','向海走','搭電車'),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'to.0.1','s3','s1'),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'to.0.1','s3','s2'),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'name.0',doc.roles[0].name,'🌿'.repeat(17)),/SCRIPT/);
  await assert.rejects(propose(a,id,1,'line.0.0',doc.scenes[0].lines[0].text,'🎨'.repeat(301)),/SCRIPT/);
  await changed('title','海岸原稿','潮聲');
  await changed('name.0',doc.roles[0].name,'秋島');
  await changed('scene.0','潮汐','月光');
  await changed('set.0','coast','twilight');
  await changed('line.0.0',doc.scenes[0].lines[0].text,'月亮靠近山林。');
  await changed('role.0.0','','r1');
  await changed('feeling.0.0','happy','shy');
  await changed('caption.0.0','向海走','去燈塔');
  const result=await state(b,id);
  assert.equal(result.title,'潮聲');assert.equal(result.body.roles[0].name,'秋島');
  assert.equal(result.body.roles[0].part,'');
  assert.deepEqual(result.body.scenes[0].lines[0],{role:'r1',feeling:'shy',text:'月亮靠近山林。'});
  for(let i=0;i<14;i++){
    await propose(b,id,result.revision,'title','潮聲','選稿 '+i);
    const x=await state(a,id);
    await act(a,id,x.tick,'reject',x.changes[0].id);
  }
  const page=await history(a,id),rest=await history(a,id,page.next);
  assert.equal(page.items.length,20);assert.equal(rest.items.length,2);assert.equal(rest.next,null);
  assert.equal(new Set([...page.items,...rest.items].map(e=>e.id)).size,22);
  const last=await state(a,id);
  assert.equal(last.digest,result.digest);
  await pg.query("update warmth_studio_private.projects set updated_at=now()-interval '31 days' where id=$1",[id]);
  assert.equal((await state(a,id,last.tick)).phase,'expired');
  assert.equal((await state(b,id)).body,undefined);
  await assert.rejects(history(a,id),/ACCESS/);
  await assert.rejects(act(a,id,last.tick,'close'),/CHANGED/);
  await assert.rejects(propose(a,id,last.revision,'title','潮聲','再見'),/ACCESS/);
  // A rejected statement can reach node-postgres before ReadyForQuery.
  // Drain the transaction on this connection before requiring another
  // session's nonblocking cleanup to observe an unlocked row.
  await a.c.query('select 1');
  const {id:no}=await offer(a,b,note());
  assert.equal(await scalar('(select count(*)::int from warmth_studio_private.edits where project=$1)',id),0);
  await act(b,no,1,'decline');
  assert.equal((await state(a,no)).phase,'declined');
  const {id:late}=await offer(a,b,note());
  await pg.query("update warmth_studio_private.projects set updated_at=now()-interval '26 hours',created_at=now()-interval '26 hours' where id=$1",[late]);
  await assert.rejects(act(b,late,1,'join'),/CHANGED/);
  await b.c.query('select 1');
  // Test both states deterministically: while another transaction owns
  // this row the sweep skips it, but neither participant can read it.
  const locker=await connect();
  await locker.query('begin');
  try{
    await locker.query('select id from warmth_studio_private.projects where id=$1 for update',[late]);
    await pg.query('select warmth_studio_private.sweep()');
    assert.equal(await scalar('(select body is not null from warmth_studio_private.projects where id=$1)',late),true);
    for(const user of [a,b]){
      const locked=await state(user,late);
      assert.equal(locked.phase,'expired');assert.equal(locked.body,undefined);
      assert.equal(locked.title,'');
    }
  }finally{
    await locker.query('rollback');
  }
  // A subsequent real invitation must reclaim it once unlocked.
  const {id:early}=await offer(a,b,note());
  await act(a,early,1,'close');
  assert.equal((await list(b,'archive')).items.length,4);
  const kept=await query("select * from warmth_studio_private.projects where body is not null or title<>'' or digest<>''");
  assert.equal(kept.length,0);
  console.log('8 manuscript field classes, two simultaneous approvals, 22 history entries, declined, cancelled and expired desks with physical cleanup verified.');
});
