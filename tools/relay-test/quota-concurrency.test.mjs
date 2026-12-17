// Real conflicting transactions on private PostgreSQL. The fixture creates
// a new cluster on a Unix socket with no network listener or persistent data.
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {withPostgres} from './postgres-fixture.mjs';

const prior=process.env.QUOTA_PRIOR==='1';
const next='20270110_warmth_quota_receipts';
const migrations=['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
  '20261228_warmth_daily_coins','20261233_warmth_charge_reuse','20270107_warmth_voice_reservations'];
if(!prior)migrations.push(next);
await withPostgres(migrations,async(admin,connect)=>{
  const uid=randomUUID(),other=randomUUID(),count=12,bucket='d:2027-01-01';
  const rows=async(sql,args=[])=>(await admin.query(sql,args)).rows;
  const one=async(sql,args=[])=>(await rows(sql,args))[0];
  await rows('insert into auth.users(id) values ($1),($2)',[uid,other]);
  const monitor=await connect();
  const clients=await Promise.all(Array.from({length:count},async()=>{
    const c=await connect();
    await c.query('set role service_role');
    return c;
  }));
  const ids=clients.map(c=>c.processID);
  assert.equal(new Set(ids).size,count);
  const consume=async(c,id,cost=5,limit=100,pack=true,user=uid)=>
    (await c.query("select public.warmth_consume2($1,$2,'chat',$3,$4,'d:2027-01-',2000,$5,$6) q",
      [user,bucket,cost,limit,id,pack])).rows[0].q;
  const settle=async(c,id,cost)=>(await c.query('select public.warmth_settle($1,$2) q',[id,cost])).rows[0].q;
  const usage=async()=>one(
    'select used,balance from warmth_usage join warmth_qpacks using(user_id) where user_id=$1 and bucket=$2',[uid,bucket]);
  const reset=async(used,pack)=>{
    await rows("insert into warmth_usage(user_id,bucket,cat,used) values($1,$2,'chat',$3) on conflict(user_id,bucket,cat) do update set used=excluded.used",[uid,bucket,used]);
    await rows("insert into warmth_qpacks(user_id,balance) values($1,$2) on conflict(user_id) do update set balance=excluded.balance",[uid,pack]);
  };
  // Release the barrier only when all twelve server processes are blocked.
  // Monitoring runs outside the transaction, so each read sees current locks.
  async function race(fn,id){
    await rows('begin');
    let work;
    try{
      if(id)await rows('select 1 from warmth_charges where id=$1 for update',[id]);
      else await rows("select 1 from warmth_usage where user_id=$1 and bucket=$2 and cat='chat' for update",[uid,bucket]);
      work=Promise.allSettled(clients.map(fn));
      const until=Date.now()+6000;
      let waits=0;
      do{
        const q=await monitor.query("select count(*)::int n from pg_stat_activity where pid=any($1::int[]) and wait_event_type='Lock'",[ids]);
        waits=q.rows[0].n;
      }while(waits<count&&Date.now()<until);
      assert.equal(waits,count);
    }finally{await rows('rollback');}
    return work;
  }
  const table=[];
  for(const [id,used,pack,source] of [
    ['regular',0,15,'day'],['last-day',99,15,'day'],['last-pack',100,5,'pack'],['pack',100,100,'pack']
  ]){
    await reset(used,pack);
    const raced=await race(c=>consume(c,id));
    const accepted=raced.filter(r=>r.status==='fulfilled'&&r.value.ok);
    const receipts=accepted.map(r=>r.value);
    const result={
      id,accepted:accepted.length,duplicates:receipts.filter(v=>v.dup).length,
      declined:raced.filter(r=>r.status==='fulfilled'&&!r.value.ok).length,
      databaseErrors:raced.filter(r=>r.status==='rejected').map(r=>r.reason.code)
    };
    table.push(result);
    console.log(JSON.stringify(result));
    if(prior)continue;
    assert.equal(result.accepted,count);
    assert.equal(result.duplicates,count-1);
    assert.ok(receipts.every(v=>v.src===source));
    assert.deepEqual(await usage(),{used:used+(source==='day'?5:0),balance:pack-(source==='pack'?5:0)});
    assert.deepEqual(await one("select count(*)::int n,sum(cost)::int cost from warmth_charges where id=$1",[id]),{n:1,cost:5});
    const responses=await race(c=>settle(c,id,1),id);
    assert.ok(responses.every(r=>r.status==='fulfilled'&&r.value.ok&&r.value.cost===1));
    assert.equal(responses.reduce((sum,r)=>sum+r.value.back,0),4);
    assert.deepEqual(await usage(),{used:used+(source==='day'?1:0),balance:pack-(source==='pack'?1:0)});
    if(source==='pack')assert.deepEqual(await one(
      "select count(*)::int n,sum(amount)::int net from warmth_qpack_tx where user_id=$1 and ref=$2",[uid,id]),{n:2,net:-1});
  }
  if(prior){
    console.log('Pre-migration contention recorded');
    return;
  }
  // Distinct messages still compete for the last two daily credits and three
  // pack credits. A refusal does not create an empty receipt.
  await reset(98,3);
  const unique=await race((c,i)=>consume(c,'independent-'+i,1));
  assert.equal(unique.filter(r=>r.value?.src==='day').length,2);
  assert.equal(unique.filter(r=>r.value?.src==='pack').length,3);
  assert.equal(unique.filter(r=>r.value?.ok===false).length,7);
  assert.deepEqual(await usage(),{used:100,balance:0});
  const invoices=await rows("select id,src from warmth_charges where id like 'independent-%'");
  assert.equal(invoices.length,5);
  for(const {id} of invoices){
    const refunds=await race(c=>settle(c,id,0),id);
    assert.equal(refunds.filter(r=>r.value?.back===1).length,1);
    assert.equal(refunds.filter(r=>r.status==='rejected').length,0);
  }
  assert.deepEqual(await usage(),{used:98,balance:3});
  const mismatch=await consume(clients[0],'regular',1,100,true,other);
  assert.deepEqual(mismatch,{ok:false,conflict:true});
  assert.equal((await rows("select user_id from warmth_usage where user_id=$1",[other])).length,0);
  // Reapplying the same migration must preserve receipts and grants.
  await admin.query(await readFile(new URL('../../supabase/migrations/'+next+'.sql',import.meta.url),'utf8'));
  assert.equal((await consume(clients[0],'regular')).dup,true);
  assert.deepEqual(await usage(),{used:98,balance:3});
  // Two gateway requests can straddle midnight. Give the earlier call the
  // last monthly unit, but keep its transaction open while the next one
  // checks the new day. A daily row lock alone cannot protect the total.
  const second='d:2027-01-02',feb='d:2027-02-01';
  const atDate=async(c,date,id,pack=false,user=uid)=>
    (await c.query("select public.warmth_consume2($1,$2,'chat',1,100,$3,99,$4,$5) q",
      [user,date,date.slice(0,10),id,pack])).rows[0].q;
  await clients[0].query('begin');
  let later,blocked=false,done=false;
  try{
    const last=await atDate(clients[0],bucket,'last-monthly');
    assert.ok(last.ok && last.src==='day' && last.month===99);
    later=atDate(clients[1],second,'next-day').finally(()=>{done=true;});
    const limit=Date.now()+6000;
    while(!done&&!blocked&&Date.now()<limit){
      const result=await monitor.query(
        "select $1=any(pg_blocking_pids($2)) as blocked",[clients[0].processID,clients[1].processID]);
      blocked=result.rows[0].blocked;
    }
    // Other months and other owners must remain independent.
    await clients[2].query("set statement_timeout='3s'");
    assert.equal((await atDate(clients[2],feb,'february')).src,'day');
    assert.equal((await atDate(clients[2],second,'other-owner',false,other)).src,'day');
  }finally{await clients[0].query('commit');}
  const nextDay=await later;
  console.log('Month boundary',JSON.stringify({blocked,accepted:nextDay.ok,month:nextDay.month}));
  assert.equal(nextDay.ok,false);
  assert.equal(nextDay.month,99);
  assert.equal(blocked,true);
  assert.equal((await atDate(clients[1],second,'next-pack',true)).src,'pack');
  assert.equal((await atDate(clients[1],second,'last-monthly')).dup,true);
  assert.deepEqual(await usage(),{used:99,balance:2});
  // A delayed final receipt must adjust the original date only.
  assert.equal((await settle(clients[3],'last-monthly',0)).back,1);
  assert.deepEqual(await usage(),{used:98,balance:2});
  const freed=await atDate(clients[1],second,'next-day');
  assert.ok(freed.ok && freed.src==='day' && freed.used===1 && freed.month===99);
  assert.equal((await settle(clients[3],'next-pack',0)).back,1);
  assert.deepEqual(await usage(),{used:98,balance:3});
  assert.deepEqual(await rows("select bucket,used from warmth_usage where user_id=$1 and cat='chat' order by bucket",[uid]),
    [{bucket,used:98},{bucket:second,used:1},{bucket:feb,used:1}]);
  const fn="public.warmth_consume2(uuid,text,text,integer,integer,text,integer,text,boolean)";
  for(const who of ['anon','authenticated','service_role']){
    const state=await one('select has_function_privilege($1,$2,\'EXECUTE\') granted',[who,fn]);
    assert.equal(state.granted,who==='service_role');
  }
  console.log('✓ 12 concurrent connections, one debit per receipt, one adjustment, midnight, monthly caps, owner isolation, grants and repeat migration');
});
