import {setup,act,read,offer,context,uuid} from './db.mjs';
import assert from 'node:assert/strict';
import {Cases,merge,takeLink,fault} from '../../os/casebook/session.mjs';
import test from 'node:test';

const params={
  offer:['actor','target','kind','story','nonce','confirm'],
  act:['game','actor','rev','nonce','op','value','confirm'],
  lookup:['nonce'],list:['solved','before'],state:['game','cursor'],history:['game','before'],peers:[]
};
const memory=()=>{const m=new Map();return {m,getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
async function connection(t,login,db=memory(),account=uuid()){
  const c={user:account,miss:false,rpcs:[],events:[]};
  const obj=new Cases({session:()=>({id:c.user}),ready:async()=>({state:'ok',me:{id:login.pid}}),listen:f=>{c.pulse=f;return ()=>{c.pulse=null;};},
    rpc:async(fn,data)=>{
      const method=fn.replace(/^casebook_/,'');
      c.rpcs.push(method);
      const fields=params[method].map(k=>'p_'+k);
      assert.deepEqual(Object.keys(data).sort(),fields.slice().sort());
      try{
        const value=await login.call(fn,...fields.map(k=>data[k]));
        if(c.miss===method){
          c.miss=null;
          throw fault('NET');
        }
        return value;
      }catch(e){
        const err=/LINK_[A-Z_]+/.exec(e.message);
        if(err)throw fault(err[0]);
        throw e;
      }
    }
  },()=>true,k=>c.events.push(k),db);
  c.s=obj;obj.resume();await obj.connect();t.after(()=>obj.close());return c;
}
test('read and write identity, sealed projection, lost receipt after reload, pause, resumption and actual revocation',t=>setup(async({a,b})=>{
  const u=await connection(t,a),store=memory(),v=await connection(t,b,store);
  const x=u.s,y=v.s;
  await x.open({solved:false});assert.deepEqual(x.data.items,[]);
  assert.ok((await x.peers()).some(p=>p.id===b.pid&&p.kind==='direct'));
  const {id}=await x.send('offer',{p_target:b.pid,p_kind:'direct',p_story:0});
  await x.open({id});await y.open({id});
  assert.equal(y.data.view,undefined);
  await y.act(y.data,'join');await x.refresh();
  await x.act(x.data,'start');await y.refresh();await x.refresh();
  const before=x.data;
  await x.act(x.data,'inspect',0);await y.refresh();await x.refresh();
  assert.equal(x.data.view.private.length,1);assert.equal(y.data.view.private.length,0);
  await assert.rejects(x.act(before,'publish',0),/CHANGED/);
  const unsafe=structuredClone(y.data);unsafe.view.private=x.data.view.private;
  assert.throws(()=>merge(null,unsafe,id),/NET/);
  assert.throws(()=>merge(x.data,before,id),/NET/);
  v.miss='act';await assert.rejects(y.act(y.data,'inspect',1),/NET/);
  assert.ok(y.pending?.args);
  const disk=JSON.parse(store.getItem('warmth.casebook.receipt'));
  assert.deepEqual(Object.keys(disk).sort(),['at','me','nonce']);
  assert(!JSON.stringify(disk).includes(id));
  y.pause();assert(!y.pending?.args&&!y.data&&!v.pulse);
  const w=await connection(t,b,store,v.user);
  assert(!w.s.pending.args);assert.equal((await w.s.lookup()).op,'inspect');
  assert.deepEqual(w.rpcs,['lookup']);
  assert.equal(store.m.size,0);
  await w.s.open({id});
  assert.equal(w.s.data.view.private[0].id,1);
  await x.refresh();await x.verify(x.data);await w.s.verify(w.s.data);
  await b.call('block',a.pid);
  await assert.rejects(x.verify(x.data),/ACCESS/);assert.equal(x.data,null);
  assert(u.events.includes('revoked'));
  await assert.rejects(w.s.refresh(),/ACCESS/);
  assert.equal(w.s.data,null);
}));
test('a concurrent step and even the step limit cannot block withdrawing a grant',()=>setup(async({a,b,pg})=>{
  const {id}=await offer(a,b,2);
  await act(b,id,1,'join');await act(a,id,2,'start');
  await act(a,id,3,'agree');await act(b,id,4,'agree');
  await act(b,id,5,'inspect',1);await context(a,id,6);
  await act(a,id,5,'withdraw');
  assert.equal((await read(a,id)).view.ai,false);
  await assert.rejects(act(a,id,6,'agree'),/CHANGED/);
  await act(a,id,7,'agree');
  await pg.query('update warmth_cases_private.sessions set rev=800 where id=$1',[id]);
  await assert.rejects(act(b,id,800,'publish',1),/LIMIT/);
  await act(b,id,8,'withdraw');
  await assert.rejects(context(a,id,801),/CONSENT/);
  await act(a,id,801,'close');
}));
test('short-lived room selection consumes exactly one own link and cannot carry commands',()=>{
  const db=memory(),user=uuid(),room=uuid(),at=Date.now();
  const save=item=>db.setItem('warmth.casebook.open',JSON.stringify({user,room,at,...item}));
  save({confirm:true,p_op:'join'});
  assert.deepEqual(takeLink(db,user),{room});
  assert.equal(takeLink(db,user),undefined);
  save({at:at-91000});assert.equal(takeLink(db,user),undefined);
  save({user:uuid()});assert.equal(takeLink(db,user),undefined);
});
test('unblocking in a group cannot resume grants, stale ballots or an in-flight answer',()=>setup(async({group,upgrade})=>{
  const {room,players:[a,b,c]}=await group(3);
  const {id}=await offer(a,room);
  await act(b,id,1,'join');await act(c,id,2,'join');await act(a,id,3,'start');
  await act(a,id,4,'agree');await act(b,id,5,'agree');await act(c,id,6,'agree');
  await context(a,id,7);
  await c.call('block',b.pid);
  await assert.rejects(context(a,id,7),/CONSENT/);
  await upgrade();
  await c.call('unblock',b.pid);
  for(const u of [a,b,c]){
    const d=await read(u,id);
    assert.equal(d.game.rev,8);
    assert(d.view.roster.every(p=>!p.approved&&!p.voted));
    await assert.rejects(context(u,id,7),/CONSENT/);
    await assert.rejects(context(u,id,8),/CONSENT/);
    await assert.rejects(act(u,id,7,'agree'),/CHANGED/);
  }
  await act(a,id,8,'agree');await act(b,id,9,'agree');await act(c,id,10,'agree');
  await context(c,id,11);
}));
test('expired projections disappear immediately. Subsequent activity releases cards, while a lost invitation stays idempotent',()=>setup(async({a,b,pg,query})=>{
  const key=uuid();
  const {id}=await offer(a,b,0,key);
  await act(b,id,1,'join');await act(a,id,2,'start');
  await act(a,id,3,'inspect',0);
  await pg.query("update warmth_cases_private.sessions set until_at=now()-interval '1 second' where id=$1",[id]);
  await assert.rejects(read(a,id),/ACCESS/);
  const newGame=await offer(a,b);
  assert.notEqual(newGame.id,id);
  const [old]=await query("select phase,marks,stamps,site,reason from warmth_cases_private.sessions where id=$1",[id]);
  assert.deepEqual(old,{phase:'closed',marks:null,stamps:null,site:null,reason:null});
  assert.deepEqual(await query("select seat from warmth_cases_private.seats where game=$1",[id]),[]);
  assert.deepEqual(await offer(a,b,0,key),{done:true,retired:true});
  assert.equal((await read(a,newGame.id)).game.phase,'lobby');
}));
