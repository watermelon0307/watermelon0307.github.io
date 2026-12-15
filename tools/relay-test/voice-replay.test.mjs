// Pass a previous llm/index.ts as the sole argument to measure its behavior
// against the same disposable SQL ledger used for the current handler.
import {strict as assert} from 'node:assert';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {voiceFixture} from './voice-fixture.mjs';
const factory=process.argv[2] ? (await import(pathToFileURL(process.argv[2]).href)).makeHandler : undefined;
const {db,uid,state,speak,balance}=await voiceFixture(factory);
try {
  async function entries(kind) {
    const result=await db.query('select count(*)::int n from public.warmth_coin_tx where user_id=$1 and kind=$2',[uid,kind]);
    return result.rows[0].n;
  }
  const id=randomUUID(),statuses=[];
  for(let i=0;i<2;i++) {
    const r=await speak(id);
    statuses.push(r.status);
    await r.arrayBuffer();
  }
  const attempts={statuses,charges:await entries('voice'),provider:state.speech};
  assert.equal(statuses[0],200);
  state.mode='open';
  const refund={};
  for(const reason of ['disconnect','cancel']) {
    const before=await entries('refund');
    const r=await speak();
    assert.equal(r.status,200);
    const reader=r.body.getReader();
    assert.deepEqual([...(await reader.read()).value],[1,2]);
    if(reason==='disconnect') {
      state.controller.error(Error('interrupt'));
      await reader.read().catch(()=>{});
    } else await reader.cancel();
    refund[reason]=(await entries('refund'))-before;
  }
  console.log(JSON.stringify({attempts,refund,initial:5000,remaining:await balance()}));
  if(!factory) {
    assert.deepEqual(attempts,{statuses:[200,409],charges:1,provider:1});
    assert.deepEqual(refund,{disconnect:1,cancel:1});
    assert.equal(await balance(),4750);
  }
} finally {await db.close();}
