import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {voiceFixture,speechPath} from './voice-fixture.mjs';
const {db,state,env,speak,send,receipt,balance,expire}=await voiceFixture();
const tick=setInterval(()=>{},1000);
try {
  const status=await (await send('/')).json();
  assert.equal(status.voiceReceipts,true); assert.equal(status.voiceRc,250);
  const pre=await send(speechPath,{method:'OPTIONS',headers:{origin:'https://watermelon0307.github.io'}});
  assert.match(pre.headers.get('access-control-allow-headers'),/x-warmth-voice-id/);
  assert.equal((await speak('bad id')).status,400);
  assert.equal((await speak(randomUUID(),{text:'  '})).status,400);
  assert.equal((await speak(randomUUID(),{text:'字'.repeat(801)})).status,400);
  state.capsFailed=true; assert.equal((await speak()).status,503); state.capsFailed=false;
  assert.equal(state.begin,0);
  const once=randomUUID();
  const [first,duplicate]=await Promise.all([speak(once),speak(once)]);
  const ok=first.ok?first:duplicate, dup=first.ok?duplicate:first;
  assert.equal(dup.status,409);
  assert.equal(dup.headers.get('x-warmth-voice-error'),'voice_duplicate');
  assert.equal(ok.headers.get('x-warmth-voice-id'),once);
  assert.equal(state.speech,1);
  assert.ok(!state.calls[0].headers.has('x-warmth-voice-id'));
  assert.equal(state.calls[0].path,'/v1/text-to-speech/Voicetest0123/stream');
  assert.deepEqual([...new Uint8Array(await ok.arrayBuffer())],[1,2,3,4]);
  assert.equal(await receipt(once),'complete');
  assert.equal(await balance(),4750);
  assert.equal((await speak(once,{text:'不同內容'})).status,409);
  assert.equal(state.speech,1);
  console.log('✓ 相同編號同步與事後重送只呼叫一次語音服務，只扣一次');
  for (const mode of ['open','cancel','abort','short','empty','bad','rate','wait','timed']) {
    const id=randomUUID(), signal=new AbortController();
    state.mode=['cancel','abort'].includes(mode)?'open':mode;
    env.WARMTH_VOICE_TIMEOUT_MS=mode==='wait'||mode==='timed'?'150':'90000';
    const prev=state.finish;
    const response=await speak(id,{signal:signal.signal});
    if (mode==='short') await assert.rejects(response.arrayBuffer());
    else if(state.mode==='open') {
      const reader=response.body.getReader();
      assert.deepEqual([...(await reader.read()).value],[1,2]);
      if (mode==='cancel') await reader.cancel();
      else {
        if (mode==='abort') signal.abort(); else state.controller.error(Error('provider disconnected'));
        await assert.rejects(reader.read());
      }
    } else {
      assert.equal(response.status,['wait','timed'].includes(mode)?504:mode==='rate'?503:502,mode);
    }
    for (let i=0;i<40 && await receipt(id)==='reserved';i++) await wait(15);
    assert.equal(await receipt(id),'returned',mode);
    assert.equal(await balance(),4750,mode);
    assert.equal(state.finish-prev,1,mode);
    assert.equal((await speak(id)).status,409);
  }
  console.log('✓ 首段後斷線、取消、請求中止、截斷、空音訊、格式異常、429、標頭與主體逾時均退回一次');
  env.WARMTH_VOICE_TIMEOUT_MS='90000';
  state.mode='timestamps'; state.lost=1;
  const timed=randomUUID();
  const response=await speak(timed,{path:'/with-timestamps'});
  assert.equal((await response.json()).audio_base64,'AQIDBA==');
  assert.equal(await receipt(timed),'complete');
  assert.equal(await balance(),4500);
  state.mode='bad'; state.lost=1;
  assert.equal((await speak(randomUUID(),{path:'/with-timestamps'})).status,502);
  assert.equal(await balance(),4500);
  const broken=randomUUID();
  state.offline=2;
  assert.equal((await speak(broken)).headers.get('x-warmth-voice-error'),'voice_pending');
  assert.equal(await receipt(broken),'reserved');
  assert.equal(await balance(),4250);
  await expire(broken);
  const wallet=await (await send('/wallet')).json();
  assert.deepEqual(wallet.voiceRecovery,{released:1,pending:0});
  assert.equal(wallet.coins,4500);
  assert.equal(wallet.tx[0].balance,wallet.coins);
  assert.deepEqual([wallet.paid,wallet.bonus,wallet.daily],[4500,0,0]);
  assert.equal(wallet.paidSkus,undefined);
  assert.equal(wallet.welcomeClaimed,undefined);
  state.unavailable='warmth_wallet_snapshot';
  assert.equal((await send('/wallet')).status,503);
  state.unavailable=null;
  state.missing='warmth_wallet_snapshot';
  const earlier=await (await send('/wallet')).json();
  assert.equal(earlier.voiceRecovery,null);
  assert.deepEqual([earlier.coins,earlier.tx.length,earlier.firsts,earlier.welcome],
                   [wallet.coins,wallet.tx.length,wallet.firsts,wallet.welcome]);
  state.missing=null;
  assert.equal(await receipt(broken),'returned');
  const lost=randomUUID();
  state.lostBegin=true;
  const calls=state.speech;
  assert.equal((await speak(lost)).status,503);
  assert.equal((await speak(lost)).status,409);
  assert.equal(state.speech,calls);
  await expire(lost);
  assert.equal((await (await send('/wallet')).json()).coins,4500);
  assert.equal((await (await send('/wallet')).json()).voiceRecovery.released,0);
  assert.equal(await balance(),4500);
  const usage=async()=> (await (await send('/limits')).json()).used;
  assert.deepEqual(await usage(),{day_rc:500,day_cny:0,month_cny:0});
  state.unavailable='warmth_cash_periods';
  assert.deepEqual(await usage(),{day_rc:500,day_cny:null,month_cny:null});
  state.unavailable='warmth_rc_since';
  assert.deepEqual(await usage(),{day_rc:null,day_cny:0,month_cny:0});
  state.unavailable=null;
  console.log('✓ 時間戳、結算回應遺失、退款暫時不可用、預留回應中斷、錢包核對與今日總額');
} finally {clearInterval(tick);await db.close();}
