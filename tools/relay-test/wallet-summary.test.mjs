// Real reservations and rollups in an isolated database. No outbound I/O.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {voiceFixture} from './voice-fixture.mjs';

const {db,uid,state,send,balance,speak,receipt,expire}=await voiceFixture();
const endpoint='/wallet?summary=1';
try {
  const query=async (path=endpoint,init)=>{
    state.trace=[];
    const response=await send(path,init);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    assert.equal(response.status,200);
    const text=await response.text();
    return {data:JSON.parse(text),bytes:Buffer.byteLength(text),trace:state.trace};
  };
  const fields={coins:5000,bonus:0,paid:5000,daily:0,dailyDay:null};
  const ops=['rpc/warmth_wallet_summary'];
  state.trace=[];
  assert.equal((await send(endpoint,{headers:{}})).status,401);
  assert.deepEqual(state.trace,[]);
  // Make transaction notes large enough to catch a hidden legacy fallback.
  await db.query(`insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,note)
    select $1,1,4900+n,'grant','ref:'||n,'只在明細顯示' from generate_series(1,100)n`,[uid]);
  const full=await query('/wallet?limit=40');
  assert.equal(full.data.tx.length,40);
  const small=await query(endpoint+'&limit=200&user_id='+randomUUID());
  assert.deepEqual(small.trace,ops);
  assert.deepEqual(small.data,fields);
  assert.ok(small.bytes<full.bytes/10);
  // One reservation past its deadline. A balance check must recover it,
  // then compute today's usage after the refund, even on a cold badge.
  const id=randomUUID();
  state.lostBegin=true;
  assert.equal((await speak(id)).status,503);
  assert.equal(await balance(),4750);
  const day=endpoint+'&today=1';
  const pending=await query(day);
  assert.equal(pending.data.coins,4750);
  assert.equal(pending.data.rcToday,250);
  await expire(id);
  const recovered=await query(day);
  assert.deepEqual(recovered.data,{...fields,rcToday:0});
  assert.deepEqual(recovered.trace,ops);
  assert.equal(await receipt(id),'returned');
  assert.equal(await balance(),5000);
  const merged=(await query('/wallet?limit=200&today=1')).data;
  assert.equal(merged.coins,5000);
  assert.equal(merged.rcToday,0);
  assert.equal(merged.tx.length,102);
  // The compact view must also expire yesterday's daily credit.
  await db.query(`update public.warmth_wallets set coins=5110,bonus=110,daily=100,
    daily_day=(now() at time zone 'Asia/Taipei')::date-1 where user_id=$1`,[uid]);
  const expired=(await query(day)).data;
  assert.deepEqual([expired.coins,expired.bonus,expired.paid,expired.daily,expired.rcToday],[5010,10,5000,0,0]);
  state.unavailable='warmth_wallet_summary';
  state.trace=[];
  assert.equal((await send(day)).status,503);
  assert.deepEqual(state.trace,ops,'unavailable must not fall back to a second read');
  state.unavailable=null;
  for(const broken of [{},{balance:{coins:5000,bonus:-1,daily:0}},
                      {balance:{coins:50,bonus:1,daily:10}},{balance:{coins:"0",bonus:0,daily:0}}]){
    state.badSummary=broken;
    assert.equal((await send(day)).status,503);
  }
  state.badSummary={balance:expired,rcToday:-1};
  assert.equal((await query(day)).data.rcToday,null);
  state.badSummary=null;
  state.missing='warmth_wallet_summary';
  const old=await query(day);
  assert.deepEqual(old.data,expired);
  assert.deepEqual(old.trace,[...ops,'rpc/warmth_wallet_snapshot','rpc/warmth_rc_since']);
  const retry=await query(day);
  assert.deepEqual(retry.data,expired);
  assert.deepEqual(retry.trace,old.trace.slice(1));
  state.unavailable='warmth_rc_since';
  assert.deepEqual((await query(day)).data,{...expired,rcToday:null});
  state.unavailable='warmth_wallet_snapshot';
  assert.equal((await send(day)).status,503);
  state.missing='warmth_wallet_snapshot';
  state.unavailable='warmth_wallet_view';
  state.trace=[];
  assert.equal((await send(day)).status,503);
  assert.deepEqual(state.trace,['rpc/warmth_wallet_snapshot','rpc/warmth_wallet_view']);
  state.unavailable=null;
  assert.deepEqual((await query(day)).data,expired,'pre-snapshot version retains daily expiry');
  assert.equal(state.speech,0);
  console.log('Wallet bytes',{statement:full.bytes,balance:small.bytes,withDay:recovered.bytes});
} finally { await db.close(); }
