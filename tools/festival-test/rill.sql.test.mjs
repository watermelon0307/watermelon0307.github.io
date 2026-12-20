// PostgreSQL scratch socket only. Exercise a live show created before the upgrade.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {stage,uuid,review,script,publish,catalog,approve,schedule} from './db.mjs';
import {desk} from '../quill-test/db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
await desk(async db=>{
  const {pg,host,editor,viewer,other,rival,scalar}=db;
  const {book,id,tabs,read,act,leave}=await stage(db);
  await pg.query(sql('20270129_warmth_stage_cues'));
  for(const user of [host,editor,viewer,other,rival])await read(user);
  await act(host,1,'start');await act(viewer,2,'mark',null,'star');
  const before=await read(viewer);
  const install=()=>pg.query(sql('20270203_warmth_rill'));
  await install();await install();
  const after=await read(viewer);
  assert.deepEqual(before.frames,after.frames);
  assert.deepEqual(after.totals.marks,[1,0,0,0]);
  const test=(u,rev,op,line,o={})=>u.call('festival_air',o.pid??u.pid,id,o.tab??tabs.get(u),rev,o.key??uuid(),op,
    line,o.move??0,o.score??0,o.sky??0,o.ai??false,o.confirm??true);
  const cast=(a,...args)=>test(a,rev,'cast',...args);
  const request=(a,...args)=>test(a,rev,'request',...args);
  let rev=after.rev;
  const discard=async(p,re)=>assert.rejects(p,re);
  assert.equal(await scalar("has_function_privilege('anon','public.warmth_link_festival_air(uuid,uuid,uuid,bigint,uuid,text,int,int,int,int,boolean,boolean)','execute')"),false);
  await discard(viewer.c.query('select signals from warmth_air_private.frames'),/permission denied/);
  await discard(viewer.c.query('select request_no from warmth_air_private.responses'),/permission denied/);
  await discard(cast(viewer,0),/ACCESS/);await discard(request(host,0),/ACCESS/);
  await discard(request(viewer,0),/CHANGED/);
  await discard(cast(host,0,{pid:viewer.pid}),/ACCESS/);
  await discard(cast(host,0,{tab:tabs.get(viewer)}),/SEAT/);
  for(const [line,o] of [[-1],[24],[0,{move:4}],[0,{score:3}],[0,{sky:3}],[0,{confirm:false}],[null]])
    await discard(cast(host,line,o),/INPUT/);
  await discard(cast(host,8),/REQUEST/);
  console.log('✓ Repeated migration, existing marks, moderator boundary, identity, seat and catalog validation');
  const key=uuid(),p={key,tab:tabs.get(host),move:3,score:2,sky:2,ai:true};
  const [a,b]=await Promise.all([cast(host,4,p),cast(editor,4,p)]);
  assert.notEqual(a.duplicate,b.duplicate);assert.equal(a.revision,++rev);
  await discard(test(host,2,'cast',3,p),/CHANGED/);
  await discard(act(host,2,'next',null,'',key),/CHANGED/);
  const frame=(await read(viewer)).frames[0];
  assert.equal(frame.signals.length,1);
  const {at,...motion}=frame.signals[0];
  assert.ok(Date.parse(at)>=Date.parse(frame.at));
  assert.deepEqual(motion,{line:4,move:3,score:2,sky:2,ai:true});
  await discard(cast(host,1),/BUSY/);
  for(const o of [{move:1},{score:1},{sky:1},{ai:true},{confirm:false}])await discard(request(viewer,1,o),/INPUT/);
  for(const line of [-2,8])await discard(request(viewer,line),/INPUT/);
  const nonce=uuid(),q={key:nonce,tab:tabs.get(viewer)};
  const replies=await Promise.all([request(viewer,0,q),request(other,0,q)]);
  assert.notEqual(replies[0].duplicate,replies[1].duplicate);
  await discard(request(viewer,1,q),/CHANGED/);
  await request(rival,1);
  const reply=await read(host);
  assert.deepEqual(reply.totals.requests,[1,1,0,0,0,0,0,0]);
  assert.deepEqual(reply.totals.marks,[1,0,0,0]);
  assert.equal(reply.frames[0].requested,null);
  assert.equal((await read(other)).frames[0].requested,0);
  await request(viewer,-1);assert.equal((await read(host)).totals.requests[0],0);
  await pg.query('insert into public.warmth_link_blocks(user_id,blocked_id) values($1,$2)',[host.pid,rival.pid]);
  await discard(request(rival,1),/ACCESS/);
  assert.equal((await read(host)).totals.requests[1],0);
  const rewind=()=>pg.query("update warmth_air_private.frames set signals=(select jsonb_agg(z||jsonb_build_object('at',(z->>'at')::timestamptz-interval '11 seconds') order by n) from jsonb_array_elements(signals) with ordinality a(z,n)) where premiere=$1 and signals is not null",[id]);
  await rewind();
  await discard(cast(host,8),/REQUEST/);await discard(cast(host,10),/REQUEST/);
  console.log('✓ One delivery per nonce, guest privacy, aggregates, withdrawal, blocked requests and stale replies');
  await request(other,7);
  await cast(host,23);rev++;
  for(let i=0;i<2;i++){await rewind();await cast(host,1);rev++;}
  await rewind();await discard(cast(host,2),/FULL/);
  await act(host,rev++,'next');
  const branch=await read(other);
  assert.equal(branch.frames[0].signals.length,4);
  assert.deepEqual(branch.frames[0].counts.requests,[0,0,0,0,0,0,0,1]);
  assert(!('requested' in branch.frames[0])&&!('signals' in branch.frames[1]));
  assert.equal(+await scalar('(select count(*) from warmth_air_private.responses where premiere=$1)',id),0);
  await cast(editor,7);rev++;
  await act(viewer,rev,'vote',1);
  await request(viewer,3);
  await act(viewer,rev,'mark',null,'clap');
  const mine=await read(viewer,1);
  assert.equal(mine.frames[0].requested,3);assert.equal(mine.mine.vote,1);assert.equal(mine.mine.mark,'clap');
  await leave(viewer);
  await discard(request(viewer,-1),/SEAT/);
  await act(host,rev++,'next',1);
  await act(host,rev++,'end');
  await discard(cast(host,1),/PHASE/);
  const replay=await read(viewer);
  assert.equal(replay.frames[1].signals[0].line,7);
  assert.equal(replay.frames[1].counts.requests[3],1);
  for(const forbidden of [viewer.uid,viewer.pid,rival.pid,host.pid,tabs.get(viewer),'requested','燈塔亮了','角色設定'])
    assert(!JSON.stringify(replay).includes(forbidden));
  await review(host,book);
  await discard(read(viewer),/ACCESS/);
  await discard(test(host,2,'cast',4,p),/ACCESS/);
  console.log('✓ Four clips per line, next-frame cleanup, sealed counts, choices, author withdrawal & revocation');
});

await desk(async({host,editor,viewer,other,pg,scalar})=>{
  await pg.query(sql('20270129_warmth_stage_cues'));
  await pg.query(sql('20270203_warmth_rill'));
  const doc=script();
  const first=doc.scenes[0];
  first.lines=Array.from({length:16},(_,i)=>({...first.lines[0],text:'潮水，第'+(i+1)+'次。'}));
  await publish(host,doc);
  const [book]=(await catalog(host,true)).items;
  await approve(scalar,book);
  const {id}=await schedule(host,book);
  const tabs=new Map([host,editor,viewer,other].map(x=>[x,uuid()]));
  const read=x=>x.call('festival_state',id,tabs.get(x),0,false);
  const run=q=>pg.query(q,[id]);
  const rows=name=>scalar('(select count(*)::int from warmth_air_private.'+name+' where premiere=$1)',id);
  let rev=1;
  const act=op=>host.call('festival_act',id,tabs.get(host),rev,uuid(),op,null,'',true);
  const cast=(x=host)=>x.call('festival_air',x.pid,id,tabs.get(x),rev,uuid(),'cast',1,0,1,2,false,true);
  const ask=(line,x=viewer)=>x.call('festival_air',x.pid,id,tabs.get(x),rev,uuid(),'request',line,0,0,0,false,true);
  const rewind=()=>run("update warmth_air_private.frames set signals=jsonb_set(signals,'{-1,at}',to_jsonb(clock_timestamp()-interval '11 seconds')) where premiere=$1 and signals is not null");
  for(const x of tabs.keys())assert((await read(x)).enrolled);
  rev=(await act('start')).revision;
  const collision=await Promise.allSettled([cast(),cast(editor)]);
  assert.equal(collision.filter(x=>x.status==='fulfilled').length,1);
  assert.match(collision.find(x=>x.status==='rejected').reason.message,/CHANGED/);
  rev++;
  for(let n=0;n<12;n++)await ask(n%8);
  await assert.rejects(ask(0),/LINK_RATE/);
  assert.equal((await read(other)).frames[0].requested,3);
  const parallel=await Promise.allSettled([ask(1,other),act('next')]);
  assert.equal(parallel[1].status,'fulfilled');
  // Other is a second connection for the same viewer with the same budget.
  assert.match(parallel[0].reason.message,/CHANGED|LINK_RATE/);
  rev++;
  assert.equal((await read(host)).frames[0].counts.requests[3],1);
  await rewind();
  await run("update warmth_air_private.premieres set started=now()-interval '3 hours'+interval '5 seconds' where id=$1");
  await assert.rejects(cast(),/PHASE/);
  await run("update warmth_air_private.premieres set started=now()-interval '15 minutes' where id=$1");
  // 1 in frame 1, then 11 x 4, then 3. One space is still available
  // in the current frame when the show-wide cap must block the next cast.
  for(let frame=2;frame<=13;frame++){
    for(let k=0;k<(frame===13?3:4);k++){
      await rewind();
      rev=(await cast()).revision;
    }
    if(frame<13)rev=(await act('next')).revision;
  }
  await rewind();await assert.rejects(cast(),/FULL/);
  await pg.query("update public.warmth_link_rate set at=clock_timestamp()-interval '2 minutes' where user_id=$1 and what='festival_request'",[viewer.pid]);
  await ask(7);
  await run("update warmth_air_private.premieres set started=now()-interval '3 hours' where id=$1");
  await assert.rejects(ask(-1),/PHASE/);
  const ended=await Promise.all([read(host),read(editor),read(viewer)]);
  for(const view of ended){
    assert.equal(view.phase,'ended');
    assert.equal(view.frames.flatMap(f=>f.signals).length,48);
    assert.equal(view.frames.at(-1).counts.requests[7],1);
    assert(!JSON.stringify(view).includes('"requested"'));
  }
  assert.equal(await rows('watch'),0);
  assert.equal(await rows('responses'),0);
  await run("update warmth_air_private.receipts set at=now()-interval '8 days' where premiere=$1");
  const before=await rows('receipts');
  await schedule(host,book);
  assert.equal(await rows('receipts'),before-13);
  console.log('✓ Conflicting directors, per-profile rate, 48/show, timed seal on three connections and guest receipt expiry');
});
