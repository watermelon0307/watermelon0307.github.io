// Compare recent-ledger reads for a returning account. The account's
// 10,000 entries precede another account's 90,000 newer records.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {withPostgres} from './postgres-fixture.mjs';
const a='10450000-0000-4000-8000-000000000001',b='99850000-0000-4000-8000-000000000002';
const [old,active]=process.argv.includes('--reverse')?[a,b]:[b,a];
await withPostgres(['20261202_warmth_billing'],async db=>{
  await db.query('insert into auth.users(id) values ($1),($2)',[old,active]);
  await db.query(`insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,note,created_at)
    select case when n<=10000 then $1::uuid else $2::uuid end,1,n,'grant','test:'||n,'test',
      now()-(100000-n)*interval '1 hour' from generate_series(1,100000)n`,[old,active]);
  await db.query('vacuum analyze public.warmth_coin_tx');
  const sql=`select amount,bonus,balance,kind,ref,note,created_at from public.warmth_coin_tx
    where user_id=$1 order by id desc limit 200`;
  // Extract the production query, including its account guard and ordering.
  const sqlFile=await readFile(new URL('../../supabase/migrations/20270107_warmth_voice_reservations.sql',import.meta.url),'utf8');
  const body=sqlFile.match(/select amount, bonus, balance, kind, ref, note, created_at[\s\S]*?order by id desc limit greatest\(.*\)/);
  assert.ok(body);
  const byKey=body[0].replaceAll('p_user','$1').replaceAll('p_limit','200');
  async function read(query,user=old) {
    const {rows}=await db.query(query,[user]);
    assert.equal(rows.length,200);
    const last=user===old ? 10000 : 100000;
    assert.deepEqual(rows.map(r=>Number(r.balance)),Array.from({length:200},(_,i)=>last-i));
    const samples=[];
    let plan;
    for (let i=-5;i<50;i++) {
      const result=await db.query('explain (analyze,buffers,format json) '+query,[user]);
      const stats=result.rows[0]['QUERY PLAN'][0];
      if (i<0) continue;
      const scans=t=>[t,...(t.Plans||[]).flatMap(scans)];
      const scan=scans(stats.Plan).filter(t=>t['Index Name']).at(-1) || stats.Plan.Plans[0];
      plan={scan:scan['Node Type'],index:scan['Index Name'],removed:scans(stats.Plan).reduce((n,t)=>n+(t['Rows Removed by Filter']||0),0),
        blocks:stats.Plan['Shared Hit Blocks']+stats.Plan['Shared Read Blocks']};
      samples.push(stats['Execution Time']);
    }
    const sorted=[...samples].sort((a,b)=>a-b);
    const p=q=>sorted[Math.ceil(sorted.length*q)-1];
    return {plan,durationMs:{p50:p(.5),p95:p(.95),p99:p(.99)},samples};
  }
  const before=await read(sql),activeBefore=await read(sql,active);
  const ddl=await readFile(new URL('../../supabase/sql/wallet-recent-index.sql',import.meta.url),'utf8');
  await db.query(ddl);
  await db.query(ddl);
  const indexed=await read(sql);
  const after=await read(byKey),activeAfter=await read(byKey,active);
  const size=Number((await db.query("select pg_relation_size('public.warmth_wallet_recent') size")).rows[0].size);
  console.log(JSON.stringify({warmup:5,n:50,rows:100000,returning:10000,limit:200,size,before,indexed,after,activeBefore,activeAfter}));
  assert.ok(after.plan.removed<1000,JSON.stringify(after.plan));
});
