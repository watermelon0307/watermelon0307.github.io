// Same disposable DB, account, 240 rows and handler calls for both builds.
// The optional argument is a local checkout of the earlier llm/index.ts.
import {strict as assert} from 'node:assert';
import {pathToFileURL} from 'node:url';
import {voiceFixture} from './voice-fixture.mjs';
const factory=process.argv[2] ? (await import(pathToFileURL(process.argv[2]).href)).makeHandler : undefined;
const {db,state,uid,send}=await voiceFixture(factory);
try {
  await db.query(`insert into public.warmth_coin_tx(user_id,amount,balance,kind,ref,note)
    select $1,1,4760+n,'grant','test:'||n,'測試' from generate_series(1,240)n`,[uid]);
  const samples=[];
  let endpoints;
  for(let i=-5;i<50;i++) {
    state.trace=[];
    const start=performance.now();
    const res=await send('/wallet?limit=200');
    const w=await res.json();
    const elapsed=performance.now()-start;
    assert.equal(res.status,200);
    assert.equal(w.coins,5000);
    assert.equal(w.tx.length,200);
    assert.equal(w.tx[0].balance,5000);
    assert.equal(w.tx.at(-1).balance,4801);
    if (i<0) continue;
    if (!endpoints) endpoints=state.trace.sort();
    else assert.deepEqual(state.trace.sort(),endpoints);
    samples.push(Number(elapsed.toFixed(3)));
  }
  const sorted=[...samples].sort((a,b)=>a-b);
  const p=q=>sorted[Math.ceil(q*sorted.length)-1];
  console.log(JSON.stringify({
    node:process.version, database:'PGlite',warmup:5,returned:200,n:samples.length,
    durationMs:{p50:p(.50),p95:p(.95),p99:p(.99)},calls:endpoints.length,endpoints,samples
  }));
} finally { await db.close(); }
