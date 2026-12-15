// Local, isolated PostgreSQL. Never connect to a real wallet or voice service.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db=new PGlite();
const query=(sql,params=[])=>db.query(sql,params).then(x=>x.rows[0]);
const val=(sql,params)=>query(sql,params).then(x=>x?.result);
const migrate=async name=>db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
const a=randomUUID(), b=randomUUID(), empty=randomUUID();
try {
  await db.exec(`create schema auth;
    create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create role anon;
    create role authenticated;
    create role service_role;
    insert into auth.users(id) values ('${a}'),('${b}'),('${empty}');`);
  for (const name of ['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota','20261228_warmth_daily_coins']) {
    await migrate(name);
    console.log('✓',name);
  }
  await db.query(`insert into public.warmth_wallets(user_id,coins,bonus,daily,daily_day)
    values($1,5000,300,120,(now() at time zone 'Asia/Taipei')::date), ($2,3000,0,0,null)`,[a,b]);
  const ledger=(user=a)=>query('select coins,bonus,daily from public.warmth_wallets where user_id=$1',[user]);
  const debit=(user=a)=>val("select count(*)::int result from public.warmth_coin_tx where user_id=$1 and amount<0 and kind='voice'",[user]);
  const credits=(user=a)=>val("select count(*)::int result from public.warmth_coin_tx where user_id=$1 and kind='refund'",[user]);
  const spent=(user=a)=>val("select public.warmth_rc_since($1,now()-'1 hour'::interval) result",[user]);
  const key=randomUUID(), ref='voice:'+key;
  if (process.argv.includes('--baseline')) {
    const charge=()=>val("select public.warmth_coins_spend($1,250,'voice',$2,'測試',300,now()-'1 hour'::interval) result",[a,'voice:'+randomUUID()]);
    await charge();const second=await charge();
    console.log(JSON.stringify({dailyCap:300,acceptedSecond:second.ok,amount:5000-(await ledger()).coins}));
  } else {
    for (let i=0;i<2;i++) await migrate('20270107_warmth_voice_reservations');
    const reserve=({user=a,id=key,amount=250,chars=2,daily=3,cap=300}={})=>
      val('select public.warmth_voice_begin($1,$2,$3,$4,$5,$6) result',[user,id,amount,chars,daily,cap]);
    const finish=(id,ok,user=a)=>val('select public.warmth_voice_finish($1,$2,$3) result',[user,id,ok]);
    const expire=(id,user=a)=>db.query("update public.warmth_voice_reservations set deadline=now()-'1 minute'::interval where user_id=$1 and request_id=$2",[user,id]);
    const recover=(user=a)=>val('select public.warmth_voice_recover($1) result',[user]);
    for (const role of ['anon','authenticated','service_role']) {
      for(const spec of ['warmth_wallet_snapshot(uuid,integer)','warmth_cash_periods(uuid,timestamptz,timestamptz)','warmth_rc_since(uuid,timestamptz)','warmth_voice_begin(uuid,uuid,bigint,integer,integer,bigint)',
        'warmth_voice_finish(uuid,uuid,boolean)','warmth_voice_recover(uuid)']){
        assert.equal(await val("select has_function_privilege($1,$2,'execute') result",[role,'public.'+spec]),role==='service_role');
      }
      if(role!=='service_role') assert.equal(await val(
        "select has_table_privilege($1,'public.warmth_voice_reservations','select,insert,update,delete') result",[role]),false);
    }
    assert.equal(await val("select relrowsecurity result from pg_class where relname='warmth_voice_reservations'"),true);
    for (const invalid of [{chars:0},{chars:801},{amount:0},{daily:null},{id:null},{user:null}]) {
      await assert.rejects(reserve(invalid),/VOICE_INVALID/);
    }
    assert.equal((await reserve({user:empty})).ok,false);
    await db.query(`insert into public.warmth_orders(code,user_id,kind,sku,title,amount_cny,status,method,created_at)
      select 'batch'||n,$1,'item','test','test',0.01,'paid','manual',now() from generate_series(1,1100) n`,[a]);
    await db.query(`insert into public.warmth_orders(code,user_id,kind,sku,title,amount_cny,status,method,created_at)
      values ('pending',$1,'item','test','test',3,'pending','manual',now()),
        ('previous',$1,'item','test','test',7,'paid','manual',now()-interval '2 days'),
        ('stale',$1,'item','test','test',9,'pending','manual',now()-interval '40 minutes'),
        ('cancel',$1,'item','test','test',5,'cancelled','manual',now()),
        ('coins',$1,'item','test','test',1,'paid','coins',now()),
        ('other',$2,'item','test','test',2,'paid','manual',now())`,[a,b]);
    const cash=user=>val("select public.warmth_cash_periods($1,now()-interval '1 day',now()-interval '30 days') result",[user]);
    assert.deepEqual(await cash(a),{day_cny:14,month_cny:21});
    assert.deepEqual(await cash(b),{day_cny:2,month_cny:2});
    console.log('✓ 逾千筆用量、有效待處理紀錄、已取消、過期、虹幣、其他帳號分開計算');
    const snapshot=(id,limit=200)=>val("select public.warmth_wallet_snapshot($1,$2) result",[id,limit]);
    assert.deepEqual((await snapshot(empty)).tx,[]);
    assert.equal((await snapshot(empty)).balance.coins,0);
    assert.equal((await snapshot(a)).balance.coins,5000);
    await assert.rejects(snapshot(null),/WALLET_INVALID/);
    const initial=await ledger();
    const pair=await Promise.all([reserve(),reserve()]);
    assert.equal(pair.filter(x=>x.ok).length,1);
    assert.equal(pair.find(x=>x.ok).remaining,1);
    assert.equal(pair.find(x=>!x.ok).dup,true);
    assert.equal(await debit(),1);
    assert.equal(await val("select amount result from public.warmth_coin_tx where user_id=$1 and ref=$2",[a,ref]),-250);
    assert.deepEqual(await ledger(),{coins:4750,bonus:50,daily:0});
    assert.equal(await spent(),250);
    assert.equal((await reserve({id:randomUUID()})).quota,true);
    assert.equal((await reserve({id:randomUUID(),daily:100})).cap,true);
    assert.equal((await val("select public.warmth_coins_spend($1,100,'chat','chat:limit','測試',300,null) result",[a])).cap,true);
    assert.equal((await val("select public.warmth_qpack_buy($1,1,100,'pack:limit','測試',300,null) result",[a])).cap,true);
    await db.query("insert into public.warmth_caps(user_id,caps) values($1,'{\"day_rc\":300}'::jsonb)",[a]);
    assert.equal((await reserve({id:randomUUID(),daily:100,cap:null})).cap,true);
    assert.equal((await reserve({id:randomUUID(),daily:100,cap:4000})).cap,true);
    assert.equal((await val("select public.warmth_qpack_buy($1,1,100,'pack:late','測試',null,null) result",[a])).cap,true);
    await db.query('delete from public.warmth_caps where user_id=$1',[a]);
    assert.equal((await finish(key,false,b)).state,'missing');
    assert.equal((await reserve({user:b})).ok,true);
    assert.equal((await finish(key,true,b)).state,'complete');
    assert.equal((await finish(key,false,b)).state,'complete');
    assert.equal((await ledger(b)).coins,2750);
    assert.equal(await credits(b),0);
    const undone=await Promise.all([finish(key,false),finish(key,false),finish(key,true)]);
    assert.equal(undone.filter(x=>x.dup).length,2);
    assert.ok(undone.every(x=>x.state==='returned'));
    assert.equal((await reserve()).state,'returned');
    assert.equal(await credits(),1);
    assert.deepEqual(await ledger(),initial);
    assert.equal(await spent(),0);
    const stale=randomUUID();
    assert.equal((await reserve({id:stale})).remaining,1);
    assert.deepEqual(await recover(),{released:0,pending:1});
    await expire(stale);
    assert.deepEqual(await recover(),{released:1,pending:0});
    assert.deepEqual(await recover(),{released:0,pending:0});
    assert.equal(await credits(),2);
    assert.deepEqual(await ledger(),initial);
    assert.equal((await finish(stale,true)).state,'returned');
    const retry=randomUUID();
    await reserve({id:retry}); await expire(retry);
    const next=randomUUID();
    assert.equal((await reserve({id:next})).ok,true);
    assert.equal((await finish(retry,true)).state,'returned');
    assert.equal((await finish(next,true)).state,'complete');
    assert.equal((await finish(next,false)).state,'complete');
    await db.query("update public.warmth_voice_reservations set started_at=now()-'8 days'::interval where user_id=$1",[a]);
    assert.equal((await reserve({id:next})).state,'archived');
    assert.equal(await val('select count(*)::int result from public.warmth_voice_reservations where user_id=$1',[a]),0);
    assert.equal(await debit(),4);
    assert.equal((await ledger()).coins,4750);
    // Cancellation on a later day must not credit expired tokens into a
    // newly claimed daily balance or reduce the new day's spending guard.
    const old=randomUUID();
    await db.query("update public.warmth_wallets set bonus=220,daily=100,daily_day=(now() at time zone 'Asia/Taipei')::date where user_id=$1",[b]);
    assert.ok((await reserve({id:old,user:b,daily:100,cap:0})).ok);
    await db.query("update public.warmth_coin_tx set created_at=now()-'2 days'::interval where user_id=$1 and ref=$2",[b,'voice:'+old]);
    await db.query("update public.warmth_wallets set coins=coins+17,bonus=17,daily=17 where user_id=$1",[b]);
    assert.equal((await finish(old,false,b)).state,'returned');
    assert.deepEqual(await ledger(b),{coins:2667,bonus:137,daily:17});
    assert.equal(await spent(b),250);
    // An error after spending must roll back the reserve and the ledger together.
    const prior=await ledger();
    await db.exec(`create function reject_test_row() returns trigger language plpgsql as $$ begin raise exception 'INJECTED'; end $$;
      create trigger t_test before insert on public.warmth_voice_reservations for each row execute function reject_test_row()`);
    await assert.rejects(reserve({id:randomUUID(),cap:0}),/INJECTED/);
    assert.deepEqual(await ledger(),prior);
    assert.equal(await debit(),4);
    await db.exec('drop trigger t_test on public.warmth_voice_reservations');
    console.log('✓ 語音權限、帳號、重複請求、每日字數、語音與跨功能上限、結算、每日虹幣跨日到期、異常回復、交易回滾');
  }
} catch(e){console.error(e.stack?.slice(0,1300));process.exitCode=1;}
finally {await db.close();}
