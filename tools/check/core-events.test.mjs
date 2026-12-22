import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import Events from '../../yw-events.js';
const D=864e5;
function fixture(t) {
  const raw=new DatabaseSync(':memory:');
  raw.exec('create table settings(key text primary key,value text)');
  t.after(()=>raw.close());
  const db={
    get:(q,...args)=>raw.prepare(q).get(...args),all:(q,...args)=>raw.prepare(q).all(...args),
    run:(q,...args)=>raw.prepare(q).run(...args),
    getSetting(k,base){const r=this.get('SELECT value FROM settings WHERE key=?',k);return r?JSON.parse(r.value):base;},
    setSetting(k,v){this.run('INSERT OR REPLACE INTO settings VALUES(?,?)',k,JSON.stringify(v));},
    tx(fn){raw.exec('BEGIN');try {const r=fn();raw.exec('COMMIT');return r;}catch(e){raw.exec('ROLLBACK');throw e;}}
  };
  const env={now:Date.UTC(2026,11,18,17),profile:true,deny:new Set(),delivered:[],changes:0};
  const host={db,now:()=>env.now,current:()=>env.profile,allowed:(topic,id)=>!env.deny.has(id),
    name:id=>'角色'+id,delivered:d=>env.delivered.push(d),changed:()=>env.changes++};
  const bus=Events.open(host);
  const policy=(source,on=true)=>bus.configure({source,on,revision:bus.list().policy.revision});
  const post=(actor='a',delay=0,ref='ref01')=>bus.post('life.day',{actor,ref,delay,text:'NEVER SHARE',payment:true});
  return {raw,db,host,env,bus,policy,post};
}

test('opt-in, domain allowlist, actor isolation, projection privacy and stale preferences',t=>{
  const {db,bus,post,policy,env}=fixture(t);
  assert.equal(post(),null);
  assert.equal(bus.latest(),null);
  for (const topic of ['mcp.execute','voice.pay','post.send','camera.allow','__proto__','constructor',''])
    assert.throws(()=>bus.post(topic,{actor:'a',ref:'1'}),/invalid_event/);
  policy('life');
  assert.throws(()=>bus.configure({source:'life',on:false,revision:0}),/policy_changed/);
  assert.equal(bus.post('memory.change',{actor:'a',ref:'memory1'}),null);
  const one=post(),two=post('b');
  assert.deepEqual(post(),{...one,duplicate:true});
  assert.notEqual(one.id,two.id);
  assert.equal(bus.drain().delivered,2);
  assert.equal(bus.drain().delivered,0);
  assert.deepEqual(bus.latest(),{topic:'life.day',at:env.now});
  env.deny.add('b');env.deny.add('a');assert.equal(bus.latest(),null);env.deny.clear();
  assert.deepEqual(env.delivered,[one,two].map(r=>({topic:'life.day',id:r.id})));
  assert.doesNotMatch(JSON.stringify(bus.list()),/ref01|NEVER|payment/);
  assert.doesNotMatch(JSON.stringify(db.all('SELECT * FROM core_events')),/NEVER|payment/);
  env.deny.add('a');
  assert.deepEqual(bus.list().items.map(x=>x.actor),['b']);
  assert.throws(()=>bus.history(one.id),/unavailable/);
  assert.throws(()=>bus.dispatch(one.id,2,'replay'),/unavailable/);
  bus.revoke('a');
  env.deny.clear();
  assert.equal(bus.list().items.length,1);
  assert.equal(db.get('SELECT count(*) n FROM core_audit').n,2);
  env.profile=false;
  for (const op of [post,()=>bus.list(),()=>bus.history(two.id),()=>bus.dispatch(two.id,2,'replay'),()=>bus.drain()])
    assert.throws(()=>op(),/profile_changed/);
});
test('delayed delivery, keyset paging, re-entry, compare-and-swap, replay and cancellation',t=>{
  const {env,host,policy,post,db,bus}=fixture(t);
  policy('life');policy('agenda');
  const a=post('a',500),b=post('b',300);
  const c=bus.post('agenda.change',{ref:'t1',delay:800});
  const first=bus.list({limit:2}),next=bus.list({before:first.before,limit:2});
  assert.deepEqual(first.items.map(r=>r.id),[c.id,b.id]);
  assert.deepEqual(next.items.map(r=>r.id),[a.id]);
  assert.equal(next.before,null);
  const reopened=Events.open(host);
  reopened.dispatch(a.id,1,'cancel');
  reopened.dispatch(b.id,1,'defer');
  assert.throws(()=>bus.dispatch(b.id,1,'cancel'),/revision/);
  assert.throws(()=>bus.dispatch(a.id,2,'retry'),/invalid_transition/);
  assert.throws(()=>bus.dispatch(b.id,2,'constructor'),/invalid_transition/);
  env.now+=1000;
  assert.equal(reopened.drain().delivered,1);
  bus.dispatch(c.id,2,'replay');
  assert.equal(bus.drain().delivered,1);
  assert.equal(db.get('SELECT count(*) n FROM core_activity').n,1);
  assert.deepEqual(bus.history(c.id).map(x=>x.op),['scheduled','delivered','replay','delivered']);
  policy('agenda',false);policy('agenda');
  assert.equal(bus.list({source:'agenda'}).items.length,0);
  assert.throws(()=>bus.history(c.id),/unavailable/);
  env.now+=600000;
  assert.equal(bus.drain().delivered,1);
  assert.equal(bus.list().items.find(r=>r.id===a.id).status,'cancelled');
  assert.equal(post('a').duplicate,true);
  assert.equal(db.get('SELECT count(*) n FROM core_activity').n,1);
});
test('failed receipt rolls back projection, bounded retries, resumable manual retry, revocation while waiting',t=>{
  const {raw,env,host,bus,policy,post,db}=fixture(t);
  policy('life');
  const a=post();
  raw.exec(`create trigger fail_receipt before insert on core_audit when new.op='delivered'
    begin select raise(ABORT, 'SENSITIVE_FAILURE');end`);
  for (const pause of [5000,30000,120000,0]) {
    assert.equal(Events.open(host).drain().failed,1);
    const r=bus.list().items[0];
    assert.equal(r.dueAt,env.now+pause);
    assert.equal(bus.drain().failed,0);
    assert.equal(db.get('select count(*) n from core_activity').n,0);
    env.now+=pause;
  }
  const r=bus.list().items[0];
  assert.equal(r.status,'failed');
  assert.equal(r.attempts,4);
  assert.equal(env.delivered.length,0);
  assert.doesNotMatch(JSON.stringify(bus.history(a.id)),/SENSITIVE/);
  raw.exec('DROP TRIGGER fail_receipt');
  bus.dispatch(a.id,r.revision,'retry');
  const b=post('b');
  env.deny.add('b');
  assert.deepEqual(bus.drain(),{delivered:1,failed:0,stopped:1});
  assert.equal(env.delivered.length,1);
  assert.equal(env.delivered[0].id,a.id);
  env.deny.clear();
  assert.equal(bus.list().items.find(r=>r.id===b.id).status,'cancelled');
  assert.equal(bus.history(b.id).at(-1).op,'revoked');
  assert.deepEqual(bus.latest(),{topic:'life.day',at:env.now});
  bus.revoke('a');
  assert.equal(bus.latest(),null);
  assert.equal(bus.drain().delivered,0);
});
test('unknown or malformed policy fails closed; old history expires; no orphan projections',t=>{
  const {bus,db,policy,env,post}=fixture(t);
  db.setSetting('core.permissions.v1',{life:'true'});
  assert.equal(post(),null);
  policy('life');
  const old=post();
  bus.drain();
  env.now+=31*D;
  assert.equal(bus.list().items.length,0);
  assert.throws(()=>bus.history(old.id),/unavailable/);
  for (let i=0;i<40;i++)post('a',0,'new'+i);
  assert.equal(db.get('SELECT count(*) n FROM core_activity').n,0);
  assert.equal(db.get('SELECT count(*) n FROM core_audit').n,40);
  assert.equal(bus.drain(4).delivered,4);
  assert.throws(()=>bus.drain(100),/limit/);
  assert.throws(()=>bus.list({source:'prototype'}),/filter/);
  assert.throws(()=>post('a',D+1),/invalid_event/);
  assert.throws(()=>post(''),/invalid_event/);
});

test('visit reference is internal, authorized, time-bounded and revision-specific',t=>{
  const {policy,bus,post,env,db}=fixture(t);
  policy('life');policy('social');
  const life=post('a');
  assert.throws(()=>bus.visit(life.id,1),/unavailable/);
  for(const topic of ['club.visit','world.visit']){
    const ref='event:special:4',original=env.now,actor='a';
    const {id}=bus.post(topic,{actor,ref});
    const view=()=>bus.visit(id,1);
    assert.deepEqual(view(),{actor,topic,ref});
    assert.ok(!JSON.stringify(bus.list()).includes(ref));
    assert.ok(!JSON.stringify(bus.history(id)).includes(ref));
    env.now-=1;
    for(const run of [view,()=>bus.history(id),()=>bus.dispatch(id,1,'deliver')])assert.throws(run,/unavailable/);
    env.now=original+30*D+1;
    assert.throws(view,/unavailable/);
    env.now=original;
    env.deny.add(actor);
    assert.throws(view,/unavailable/);
    env.deny.clear();
    bus.dispatch(id,1,'defer');
    assert.throws(view,/revision/);
    assert.deepEqual(bus.visit(id,2),{actor,topic,ref});
    assert.equal(db.get("SELECT count(*) n FROM core_audit WHERE event_id=?",id).n,2);
    policy('social',false);policy('social');
    assert.throws(()=>bus.visit(id,2),/unavailable/);
  }
});

test('a workspace selection opens the exact delivery across ties and pages, never replays, and rechecks visibility',t=>{
  const {db,bus,post,env,policy}=fixture(t);
  policy('life');
  const first=post('a'), second=post('b');
  bus.drain();
  for(let n=0;n<40;n++)post('n',180000,'ref'+n);
  assert.equal(bus.list().items.some(r=>r.id===second.id),false);
  let s;
  const pick=()=>bus.latest(row=>{s=row;});
  assert.deepEqual(pick(),{topic:'life.day',at:env.now});
  assert.equal(s.id,second.id);
  assert.equal(bus.focus(s).items[0].id,second.id);
  assert.deepEqual(bus.focus(s).items.map(r=>r.id),[second.id,first.id]);
  const old=s;
  bus.dispatch(second.id,2,'replay');bus.drain();
  assert.throws(()=>bus.focus(old),/revision/);
  pick();
  assert.throws(()=>bus.focus({...s,at:s.at-1}),/revision/);
  env.deny.add('b');
  assert.throws(()=>bus.focus(s),/unavailable/);
  pick();
  assert.equal(s.id,first.id);
  assert.equal(bus.focus(s).items[0].id,first.id);
  assert.equal(db.get('SELECT count(*) n FROM core_activity').n,2);
  assert.equal(db.get("SELECT count(*) n FROM core_audit WHERE op='replay'").n,1);
  policy('life',false);
  assert.throws(()=>bus.focus(s),/unavailable/);
});
test('memory resolution only accepts a live, matching receipt and keeps references out of the feed',t=>{
  const {bus,env,policy,post}=fixture(t);
  policy('life');policy('memory');
  const wrong=post();
  assert.throws(()=>bus.memory(wrong.id,1),/unavailable/);
  const actor='fox',ref='memory_private_7';
  const item=bus.post('memory.change',{actor,ref});
  assert.throws(()=>bus.visit(item.id,1),/unavailable/);
  assert.throws(()=>bus.memory(item.id,0),/revision/);
  env.deny.add(actor);
  assert.throws(()=>bus.memory(item.id,1),/unavailable/);
  env.deny.clear();
  bus.drain();
  assert.throws(()=>bus.memory(item.id,1),/revision/);
  assert.deepEqual(bus.memory(item.id,2),{actor,ref,createdAt:env.now});
  assert.doesNotMatch(JSON.stringify([bus.list(),bus.latest(),bus.history(item.id),env.delivered]),/memory_private/);
  const queued=bus.post('memory.change',{actor,ref:'memory_private_8',delay:3000});
  bus.dispatch(queued.id,1,'cancel');
  assert.throws(()=>bus.memory(queued.id,2),/unavailable/);
  env.profile=false;
  assert.throws(()=>bus.memory(item.id,2),/profile_changed/);
  env.profile=true;
  env.now-=100;
  assert.throws(()=>bus.memory(item.id,2),/unavailable/);
  env.now+=100;
  policy('memory',false);policy('memory');
  assert.throws(()=>bus.memory(item.id,2),/unavailable/);
});
