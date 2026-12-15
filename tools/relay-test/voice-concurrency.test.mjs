// PG_BIN must contain initdb and postgres. No existing database is touched.
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {withPostgres} from './postgres-fixture.mjs';

const migrations=['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
  '20261228_warmth_daily_coins','20270107_warmth_voice_reservations'];
await withPostgres(migrations,async(admin,connect)=>{
  const uid=randomUUID(), n=16;
  const rows=async(sql,values=[])=> (await admin.query(sql,values)).rows;
  await rows('insert into auth.users(id) values ($1)',[uid]);
  await rows('insert into public.warmth_wallets(user_id,coins,bonus) values($1,10000,200)',[uid]);
  await rows("insert into public.warmth_caps(user_id,caps) values($1,'{\"day_rc\":750}')",[uid]);
  const clients=await Promise.all(Array.from({length:n},async()=>{
    const c=await connect();
    await c.query('set role service_role');
    return c;
  }));
  const ids=clients.map(c=>c.processID);
  assert.equal(new Set(ids).size,n);
  const value=async(c,sql,args)=>(await c.query('select public.'+sql+' result',[uid,...args])).rows[0].result;
  const begin=(c,id)=>value(c,"warmth_voice_begin($1,$2,250,2,20000,null)",[id]);
  const finish=(c,id,ok)=>value(c,"warmth_voice_finish($1,$2,$3)",[id,ok]);
  const wallet=c=>value(c,"warmth_wallet_snapshot($1,200)",[]);
  const count=async(kind)=>(await rows(
    "select count(*)::int n from public.warmth_coin_tx where user_id=$1 and kind=$2",[uid,kind]))[0].n;
  // Prove contention at the database, not just concurrent JS promises. No
  // fixed sleeps. Release the blocker after all backend PIDs report a wait.
  const race=async fn=>{
    await rows("begin");
    await rows("select 1 from public.warmth_wallets where user_id=$1 for update",[uid]);
    const queries=Promise.allSettled(clients.map((c,i)=>fn(c,i)));
    let waiting=0;
    try {
      const deadline=Date.now()+5000;
      while (waiting<n && Date.now()<deadline) {
        await rows("select pg_stat_clear_snapshot()");
        waiting=(await rows(`select count(*)::int n from pg_stat_activity
          where pid=any($1::int[]) and wait_event_type='Lock'`,[ids]))[0].n;
      }
    } finally { await rows('rollback'); }
    const results=await queries;
    for (const r of results) if (r.status==='rejected') throw r.reason;
    assert.equal(waiting,n,'all clients must be blocked on the wallet');
    return results.map(r=>r.value);
  };
  const id=randomUUID();
  const attempted=await race(c=>begin(c,id));
  assert.equal(attempted.filter(t=>t.ok).length,1);
  assert.equal(attempted.filter(t=>t.dup).length,n-1);
  assert.equal(await count('voice'),1);
  const cancelled=await race(c=>finish(c,id,false));
  assert.equal(cancelled.filter(t=>!t.dup).length,1);
  assert.ok(cancelled.every(t=>t.state==='returned'));
  assert.equal(await count('refund'),1);
  const restored=await wallet(clients[0]);
  assert.equal(restored.balance.coins,10000);
  assert.equal(restored.balance.bonus,200);
  console.log('✓ 16 條連線同時重送，再同時取消，1 次預扣、1 次退回，贈送餘額一致');

  const requests=clients.map(()=>randomUUID());
  const all=await race((c,i)=>begin(c,requests[i]));
  const accepted=requests.filter((_,i)=>all[i].ok);
  assert.equal(accepted.length,3);
  assert.equal(all.filter(x=>x.cap).length,13);
  const cap=await wallet(clients[0]);
  assert.equal(cap.balance.coins,9250);
  assert.equal(cap.voiceRecovery.pending,3);
  console.log('✓ 16 個不同請求同時抵達，每日上限 750、每次 250，成功 3 次，其餘 13 次未扣款');

  const finished=await race((c,i)=>finish(c,accepted[0],i%2===0));
  assert.equal(finished.filter(t=>!t.dup).length,1);
  assert.equal(new Set(finished.map(t=>t.state)).size,1);
  const kept=finished[0].state==='complete';
  assert.ok(kept || finished[0].state==='returned');
  const left=10000-(kept?250:0);
  await rows(`update public.warmth_voice_reservations set deadline=now()-interval '1 minute'
    where user_id=$1 and state='reserved'`,[uid]);
  const snapshots=await race((c,i)=>i%2===0?wallet(c):finish(c,accepted[i%4===1?1:2],true));
  snapshots.forEach((v,i)=>{
    if (i%2) assert.equal(v.state,'returned');
    else {
      assert.equal(v.balance.coins,left);
      assert.equal(v.tx[0].balance,left);
      assert.equal(v.voiceRecovery.pending,0);
      assert.equal(v.month.out,10000-left);
    }
  });
  assert.equal(await count('voice'),4);
  assert.equal(await count('refund'),kept?3:4);
  assert.equal((await wallet(clients[0])).balance.coins,left);
  console.log('✓ 完成與取消競爭有唯一結果，逾時回收與遲到的完成通知不衝突，快照餘額與最後一筆相符');

  const more=clients.map(()=>randomUUID());
  const mixed=await race((c,i)=>i%2===0
    ?value(c,"warmth_coins_spend($1,250,'chat',$2,'test',null,null)",['chat:'+more[i]])
    :begin(c,more[i]));
  assert.equal(mixed.filter(t=>t.ok).length,kept?2:3);
  assert.equal((await wallet(clients[0])).balance.coins,9250);
  console.log('✓ 聊天與官方語音共用帳戶上限，並行扣款不超支');
});
