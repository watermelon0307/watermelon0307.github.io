// Private PostgreSQL connections, synthetic accounts and no network.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {withPostgres} from './postgres-fixture.mjs';

const migration='20270327_warmth_wallet_summary';
await withPostgres(['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
                    '20261228_warmth_daily_coins','20270107_warmth_voice_reservations',migration],
  async (db,connect)=>{
    const result=async(c,sql,params=[])=> (await c.query(sql,params)).rows[0].value;
    const who=randomUUID(),other=randomUUID(),expired=randomUUID(),active=randomUUID();
    await db.query('insert into auth.users(id) values($1),($2)',[who,other]);
    await db.query('insert into public.warmth_wallets(user_id,coins,bonus) values($1,5000,0),($2,90,0)',[who,other]);
    const read=(client,owner=who,day=true)=>result(client,
      'select public.warmth_wallet_summary($1,$2) value',[owner,day]);
    const reserve=(client,request)=>result(client,
      'select public.warmth_voice_begin($1,$2,250,1,500,null) value',[who,request]);
    await db.query(await readFile(new URL('../../supabase/migrations/'+migration+'.sql',import.meta.url),'utf8'));
    for(const role of ['anon','authenticated','service_role']) {
      const allowed=await result(db,`select has_function_privilege($1,
        'public.warmth_wallet_summary(uuid,boolean)','EXECUTE') value`,[role]);
      assert.equal(allowed,role==='service_role');
    }
    await assert.rejects(read(db,null),/WALLET_INVALID/);
    const secondary=await read(db,other,false);
    assert.equal(secondary.balance.coins,90);
    assert.equal(secondary.rcToday,null);
    await db.query(`insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,created_at)
      values($1,-12,5000,'chat','older',
        (date_trunc('day',now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')-interval '1 second')`,[who]);
    assert.equal((await read(db)).rcToday,0,'Taipei day boundary');
    assert.equal((await reserve(db,expired)).ok,true);
    assert.equal((await read(db)).rcToday,250);
    await db.query("update public.warmth_voice_reservations set deadline=now()-interval '1 minute' where request_id=$1",[expired]);
    const clients=await Promise.all(Array.from({length:12},()=>connect()));
    const monitor=await connect();
    const ids=clients.map(c=>c.processID);
    assert.equal(new Set(ids).size,12);
    await db.query('begin');
    await db.query('select user_id from public.warmth_wallets where user_id=$1 for update',[who]);
    // All twelve sessions wait for the same wallet. Reads may see either
    // side of the new debit, never a mixture or a double refund.
    const jobs=Promise.all(clients.map((client,i)=>i===6?reserve(client,active):read(client)));
    try {
      let waiting=0;
      const until=Date.now()+10000;
      do {
        waiting=await result(monitor,"select count(*)::int value from pg_stat_activity where pid=any($1) and wait_event_type='Lock'",[ids]);
      } while(waiting<12 && Date.now()<until);
      assert.equal(waiting,12);
      assert.equal((await read(monitor,other)).balance.coins,90);
    } finally {await db.query('commit');}
    const rows=await jobs;
    assert.equal(rows.splice(6,1)[0].ok,true);
    for(const item of rows) {
      assert.ok([0,250].includes(item.rcToday));
      assert.equal(item.balance.coins+item.rcToday,5000);
      assert.deepEqual(Object.keys(item).sort(),['balance','rcToday']);
    }
    const final=await read(db);
    assert.deepEqual([final.balance.coins,final.rcToday],[4750,250]);
    assert.equal(await result(db,"select count(*)::int value from public.warmth_coin_tx where user_id=$1 and kind='refund'",[who]),1);
    assert.equal((await reserve(db,active)).ok,false);
    assert.deepEqual(await read(db),final);
    console.log('✓ Wallet summary · 12 blocked sessions, 1 expiry, 1 debit, unrelated balance isolated');
  });
