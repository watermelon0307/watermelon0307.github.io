// Isolated Unix socket, no users or wallets outside this process.
// The old route includes the snapshot and the same debit rollup if needed.
// It omits the additional subscription and payment queries of /usage.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withPostgres} from './postgres-fixture.mjs';

await withPostgres(['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
                    '20261228_warmth_daily_coins','20270107_warmth_voice_reservations','20270327_warmth_wallet_summary'],
  async db=>{
    const user=randomUUID(),other=randomUUID();
    await db.query('insert into auth.users(id) values($1),($2)',[user,other]);
    await db.query('insert into public.warmth_wallets(user_id,coins,bonus) values($1,5000,0)',[user]);
    await db.query(`insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,note,created_at)
      select (case when i<=10000 then $1 else $2 end)::uuid,1,i,'grant','note:'||i,
      '歷史紀錄',now()-(100001-i)*interval '10 minutes' from generate_series(1,100000)i`,[user,other]);
    await db.query("insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,note) values($1,-100,5000,'chat','recent','本日紀錄')",[user]);
    await db.query('analyze public.warmth_coin_tx');
    await db.query('set role service_role');
    const snapshot='select public.warmth_wallet_snapshot($1,40) value';
    const today="select to_json(public.warmth_rc_since($1,date_trunc('day',now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')) value";
    const summary='select public.warmth_wallet_summary($1,$2) value';
    const value=async(q,params)=>(await db.query(q,params)).rows[0].value;
    const rows=[];
    for(let round=0;round<90;++round) {
      const reverse=round%4===1||round%4===2;
      for(const day of [false,true])for(const compact of [reverse,!reverse]){
        const at=performance.now();
        const w=compact?await value(summary,[user,day]):await value(snapshot,[user]);
        const spent=day?(compact?w.rcToday:await value(today,[user])):null;
        const ms=performance.now()-at;
        assert.equal(w.balance.coins,5000);
        assert.equal(spent,day?100:null);
        if(!compact)assert.equal(w.tx.length,40);
        else assert.equal('tx' in w,false);
        if(round>=10)rows.push({day,compact,ms});
      }
    }
    for(const day of [false,true])for(const compact of [false,true]){
      const times=rows.filter(x=>day===x.day&&compact===x.compact).map(x=>x.ms).sort((a,b)=>a-b);
      const p=q=>Number(times[Math.ceil(times.length*q)-1].toFixed(3));
      console.log(JSON.stringify({day,compact,runs:times.length,p50:p(.5),p95:p(.95),max:p(1)}));
    }
  });
