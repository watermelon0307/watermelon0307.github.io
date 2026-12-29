// Run the billing gateway against the actual PostgreSQL quota functions.
// No external credentials, model calls or real transactions are used.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {voiceFixture} from './voice-fixture.mjs';
import {makeHandler} from '../../supabase/functions/llm/index.ts';

const fields={
  warmth_consume2:['p_user','p_bucket','p_cat','p_cost','p_limit','p_month_prefix','p_month_limit','p_charge','p_pack'],
  warmth_settle:['p_charge','p_cost'],
  warmth_refund:['p_charge']
};
let fault='',scenario='',count=0,pack=false;
const actions=[];
const {db,send,uid,env,balance}=await voiceFixture((cfg,fixture)=>makeHandler(cfg,async(url,init)=>{
  const path=new URL(url).pathname;
  if(path.endsWith('/chat/completions')){
    count++;
    if(scenario==='malformed')return Response.json({choices:[]});
    if(scenario==='empty')return new Response('data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
    return new Response('offline',{status:502});
  }
  const fn=path.split('/').at(-1);
  if(!path.includes('/rpc/')||!Object.hasOwn(fields,fn))return fixture(url,init);
  const args=JSON.parse(init.body);
  // Test the real extra pack path with the free limit exhausted.
  if(pack && fn==='warmth_consume2')args.p_limit=0;
  actions.push({fn,...args});
  const params=fields[fn].map(k=>args[k]);
  const sql='select public.'+fn+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as result';
  const result=(await db.query(sql,params)).rows[0].result;
  if(fn==='warmth_consume2')return Response.json(result);
  // The DB did commit. The response received by the gateway may still be
  // missing, ambiguous or malformed. A second financial mutation is unsafe.
  if(fault==='lost')return new Response(null,{status:503});
  if(fault==='empty')return new Response(null,{status:204});
  if(fault==='missing')return Response.json({ok:false});
  if(fault==='short')return Response.json({ok:true,cost:0,back:0});
  if(fault==='invalid')return Response.json({ok:true,cost:null,back:actions[0].p_cost});
  return Response.json(result);
}));
try {
  await db.exec(await readFile(new URL('../../supabase/migrations/20270110_warmth_quota_receipts.sql',import.meta.url),'utf8'));
  env.WARMTH_CHAT_BILLING='quota';
  env.WARMTH_MODEL_BASIC='primary';
  env.WARMTH_MODEL_FALLBACK='';
  const summary=async()=> (await db.query(
    'select (select count(*)::int from warmth_charges where user_id=$1) as n, '+
    '(select coalesce(sum(used),0)::int from warmth_usage where user_id=$1) as used',[uid])).rows[0];
  await db.query('insert into warmth_qpacks(user_id,balance) values($1,80)',[uid]);
  const before=await summary(), coins=await balance();
  let id=0;
  for(scenario of ['offline','malformed','empty']){
    for(const kind of ['chat','summary','pack']){
      pack=kind==='pack';
      const k=pack?'chat':kind;
      for(fault of ['missing','short','invalid','empty','lost','']){
        actions.length=0;count=0;
        const label=[scenario,kind,fault||'confirmed'].join('/');
        const res=await send('/v1/chat/completions',{method:'POST',headers:{authorization:'Bearer user-test','content-type':'application/json'},
          body:JSON.stringify({messages:[{role:'user',content:'早安'}],warmth:{id:'quota-'+(++id),k,len:'story'},stream:scenario==='empty'})});
        const text=await res.text();
        assert.deepEqual(await summary(),before,label+' allowance not restored');
        assert.equal(await balance(),coins,label+' wallet changed');
        assert.ok(count===1 || (scenario==='offline' && count===2),label+' model attempts');
        assert.equal(actions.length,2,label+' unexpected billing mutation');
        const [held,returned]=actions;
        assert.equal(held.fn,'warmth_consume2');
        assert.equal(held.p_charge,returned.p_charge);
        const tx=await db.query('select amount from warmth_qpack_tx where user_id=$1 and ref=$2 order by id',[uid,held.p_charge]);
        assert.deepEqual(tx.rows.map(t=>t.amount),pack?[-held.p_cost,held.p_cost]:[],label+' extra pack ledger');
        assert.equal((await db.query('select balance from warmth_qpacks where user_id=$1',[uid])).rows[0].balance,80,label+' pack balance');
        if(scenario==='empty' && res.ok){
          assert.equal(res.headers.get('x-warmth-settle'),'1',label+' stream watched');
          assert.equal(text.trim().split('\n').at(-1),fault?': warmth-pending':': warmth-pts 0 '+held.p_cost+(pack?' pack':' day'),label);
        }else{
          const data=JSON.parse(text);
          assert.equal(data.warmth?.err?.billing,fault?'pending':'refunded',label);
          if(fault){
            assert.equal(res.headers.get('x-should-retry'),'false',label);
            assert.equal(data.warmth.err.retry,false,label);
            assert.notEqual(data.warmth.err.refunded,true,label);
          }
        }
        assert.equal(returned.fn,'warmth_settle',label);
        assert.equal(returned.p_cost,0);
      }
    }
  }
  console.log('✓',id,'quota receipts, one reservation, one reversal, unchanged usage and wallet');
} finally {await db.close();}
