// Exercise the real authenticated watch code with delayed, out-of-order
// transport responses. No production server, application or account data.
import assert from 'node:assert/strict';
import {sandbox,deferred,response} from './guest-fixture.mjs';

async function fixture(){
  const {win,doc,load,tasks,advance}=sandbox();
  const classes=new Set(), calls=[], sockets=new Set(), delivered=[], changed=[], errors=[];
  doc.documentElement={classList:{contains:k=>classes.has(k)}};
  win.YowenID={
    mode:'supabase',session:()=>({id:'alice'}),accessToken:async()=>'test',
    provider:async()=>({watchFriends:cb=>{sockets.add(cb);return ()=>sockets.delete(cb);}})
  };
  win.fetch=async(url,options)=>{
    const name=url.split('warmth_link_')[1], args=JSON.parse(options.body);
    if(name==='delivered'){delivered.push(...args.p_ids);return response(true);}
    const next=deferred();
    calls.push({name,args,signal:options.signal,answer:next.resolve,finish(n){
      const values={rooms:{rooms:[{id:'room',title:String(n)}]},requests:{incoming:[n]},
        messages:{messages:[{sender:'bob',room:'room',kind:'text',id:n}],rev:n}};
      next.resolve(response(values[name]));
    }});
    return next.promise;
  };
  load('link-api');
  const api=win.WarmthLink;
  const room=api.watchRoom('room',{first:0,after:10,
    onMessages:rows=>changed.push('m'+rows[0].id),onError:e=>errors.push(e.code)});
  const list=api.watchList(r=>changed.push('r'+r.rooms[0].title+'-'+r.requests.incoming[0]),e=>errors.push(e.code));
  await advance(0);
  assert.equal(calls.length,3);
  function toggle(kind,hide){
    if(kind==='net'){
      win.navigator.onLine=!hide;
      win.dispatchEvent(new Event(hide?'offline':'online'));
    }else if(kind==='tab'){
      doc.hidden=hide;
      doc.dispatchEvent(new Event('visibilitychange'));
    }else if(kind==='page'){
      const e=new Event(hide?'pagehide':'pageshow');
      Object.defineProperty(e,'persisted',{value:true});
      win.dispatchEvent(e);
    }else{
      const covered=kind==='covered', cls='wos-'+kind;
      if(hide) classes.add(cls); else classes.delete(cls);
      doc.dispatchEvent(new Event(covered?(hide?'wos:covered':'wos:uncovered'):(hide?'wos:hidden':'wos:shown')));
    }
  }
  return {doc,calls,tasks,advance,errors,room,list,sockets,delivered,changed,toggle,
    stop(){room.stop();list.stop();},hint(){for(const cb of sockets)cb('room');}};
}

for(const kind of ['tab','covered','parked','page','net']){
  const f=await fixture();
  const {calls,toggle,advance,tasks,changed,delivered,errors,room,list}=f;
  toggle(kind,true);
  const signals=calls.filter(x=>x.signal?.aborted).length;
  for(let j=0;j<16;j++){f.hint();list.now();room.now();}
  await advance(200);
  calls.slice(0,3).forEach(call=>call.finish(11));
  await advance(65000);
  const during={signals,reads:calls.length,timers:tasks.size,cursor:room.after(),
    renders:changed.length,acks:delivered.length};
  console.log(kind,during);
  if(process.env.LINK_WATCH_BEFORE){f.stop();continue;}
  assert.deepEqual(during,{signals:3,reads:3,timers:0,cursor:10,renders:0,acks:0});
  toggle(kind,false);
  await advance(150);
  assert.equal(f.sockets.size,2);
  assert.equal(calls.length,6);
  assert.equal(calls.slice(3).find(c=>c.name==='messages').args.p_after,10);
  calls.slice(3).forEach(call=>call.finish(12));
  await advance(300);
  assert.deepEqual(changed.sort(),['m12','r12-12']);
  assert.deepEqual(delivered,[12]);
  assert.deepEqual(errors,[]);
  assert.equal(room.after(),12);
  assert.equal(calls.length,6);
  f.stop();toggle(kind,true);toggle(kind,false);
  await advance(65000);
  assert.equal(calls.length,6);
  assert.equal(tasks.size,0);
  assert.equal(f.sockets.size,0);
}
if(!process.env.LINK_WATCH_BEFORE){
  const f=await fixture();
  f.toggle('covered',true);
  f.toggle('parked',true);
  f.toggle('parked',false);
  await f.advance(65000);
  assert.equal(f.calls.length,3);
  f.toggle('covered',false);
  await f.advance(150);
  const second=f.calls.slice(3);
  assert.equal(second.length,3);
  second.forEach(c=>c.finish(14));
  await f.advance(100);
  f.calls.slice(0,3).forEach(c=>c.finish(13));
  await f.advance(100);
  assert.deepEqual(f.changed.sort(),['m14','r14-14']);
  f.stop();
  assert.equal(f.tasks.size,0);
}
if(!process.env.LINK_WATCH_BEFORE){
  for(const mode of ['partial','hung','logout']){
    const f=await fixture();
    const {room,calls,advance,tasks,changed,errors}=f;
    room.stop();
    if(mode==='logout') f.doc.dispatchEvent(new Event('yowen:logout'));
    if(mode==='partial') calls.find(c=>c.name==='rooms').answer(response(null));
    await advance(mode==='hung'?30001:100);
    assert.deepEqual(changed,[]);
    assert.ok(calls.every(c=>c.signal.aborted), mode);
    calls.forEach(c=>c.finish(25));
    await advance(100);
    assert.deepEqual(changed,[]);
    if(mode==='logout'){
      assert.deepEqual(errors,[]);
      assert.equal(tasks.size,0);
    }else{
      assert.deepEqual(errors,[mode==='hung'?'NET':'HTTP']);
      await advance(20000);
      assert.deepEqual(calls.slice(3).map(c=>c.name).sort(),['requests','rooms']);
      for(const c of calls.slice(3))c.finish(26);
      await advance(100);
      assert.deepEqual(changed,['r26-26']);
    }
    f.stop();
    assert.equal(tasks.size,0);
  }
}
if(!process.env.LINK_WATCH_BEFORE){
  // A large, continuously active group must not starve the room list by
  // moving its scheduled refresh into the future on every notification.
  const f=await fixture();
  f.room.stop();
  f.calls.forEach(c=>c.finish(12));
  await f.advance(100);
  for(let i=0;i<40;i++){f.hint();await f.advance(25);}
  assert.equal(f.calls.length,5,'continuous activity should have started one read');
  f.calls.slice(3).forEach(c=>c.finish(13));
  await f.advance(130);
  assert.equal(f.calls.length,7,'one follow-up for events during the read');
  f.calls.slice(5).forEach(c=>c.finish(14));
  await f.advance(1500);
  assert.deepEqual(f.changed,['r12-12','r13-13','r14-14']);
  f.stop();
  assert.equal(f.tasks.size,0);
}
