// Disposable local wallet, real SQLite, no external provider, keys or real funds.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async (page,base)=>{
  await page.evaluate(()=>{
    const app=YWVecMemApp, db=app.db;
    angelAdd('river',{proactiveOff:true});
    angelAdd('pines',{proactiveOff:true});
    db.setSetting('wallet_user',1000);
    db.setSetting('yw:voiceMessages',false);
    app.llm.get=()=>({name:'recording',stream:async(input,emit)=>{
      if(input.purpose&&!['chat','reply'].includes(input.purpose))return '{}';
      sim.calls++; emit('測試已收到。'); return '測試已收到。';
    }});
    window.sendTransfer=async(opId,extra={},short=false)=>{
      const response=await fetch('/api/life/wallet/transfer'+(short?'?view=receipt':''),{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({characterId:'river',amount:12,note:'測試備註',opId,...extra})
      });
      const result=await response.json().catch(()=>null);
      return {status:response.status,again:result?.again===true,user:result?.user,receipt:result?.transferId,
              keys:Object.keys(result||{}).sort()};
    };
    window.transfers=()=>({
      user:db.getSetting('wallet_user'),
      river:db.get("SELECT wallet FROM characters WHERE id='river'").wallet,
      pines:db.get("SELECT wallet FROM characters WHERE id='pines'").wallet,
      booked:db.get("SELECT count(*) n FROM pay_tx WHERE kind='b9_transfer'").n,
      wallet:db.get("SELECT count(*) n FROM wallet_tx WHERE kind='transfer' AND direction='to_char'").n,
      bubbles:db.all("SELECT meta FROM messages WHERE sender='user' AND kind='action'")
        .filter(m=>JSON.parse(m.meta).action?.type==='transfer').length
    });
  });
  const state=()=>page.evaluate(()=>transfers());
  const after=n=>({user:1000-12*n,river:200+12*n,pines:200,booked:n,wallet:n,bubbles:n});
  assert.deepEqual(await state(),after(0));
  const result=await page.evaluate(()=>Promise.all(Array.from({length:20},()=>sendTransfer('virtual-order-0001',{},true))));
  const counts=await state();
  console.log('transfer storm',JSON.stringify({requests:result.length,first:result[0].status,...counts}));
  assert.deepEqual(counts,after(1));
  assert.ok(result.every(r=>r.status===200&&r.user===988&&r.receipt===result[0].receipt));
  assert.equal(result.filter(r=>r.again).length,19);
  assert.ok(result[0].receipt);
  assert.deepEqual(result[0].keys,['again','transferId','user']);
  await page.waitForFunction(()=>sim.calls>0,null,{timeout:15000});
  assert.equal(await page.evaluate(()=>sim.calls),1);
  const conflicts=await page.evaluate(()=>Promise.all([
    sendTransfer('virtual-order-0001',{characterId:'pines'}),
    sendTransfer('virtual-order-0001',{amount:13}),
    sendTransfer('virtual-order-0001',{note:'別筆'}),
    sendTransfer('bad'),
    sendTransfer(42),
    sendTransfer('virtual-order-invalid',{amount:-1}),
    sendTransfer('virtual-order-invalid',{amount:1e25}),
    sendTransfer('virtual-order-invalid',{amount:99999})
  ]));
  assert.deepEqual(conflicts.map(r=>r.status),[409,409,409,400,400,400,400,400]);
  assert.deepEqual(await state(),after(1));
  // Interrupt each distinct ledger write, including the final action bubble.
  // No notification, model job, successful receipt, or partial debit may escape.
  for(const table of ['pay_tx','wallet_tx','messages']){
    const failed=await page.evaluate(async table=>{
      const app=YWVecMemApp,db=app.db;
      let published=0;
      const un=app.bus.subscribe(ev=>{if(ev.type==='message'&&ev.message?.meta?.action?.type==='transfer')published++});
      db.run("CREATE TRIGGER interrupt_transfer BEFORE INSERT ON "+table+" BEGIN SELECT RAISE(ABORT,'test write unavailable'); END");
      try{
        const r=await sendTransfer('virtual-order-0002');
        return {status:r.status,published};
      }finally{db.run("DROP TRIGGER interrupt_transfer");if(typeof un==='function')un()}
    },table);
    assert.ok(failed.status>=500,table+' must not report success');
    assert.equal(failed.published,0);
    assert.deepEqual(await state(),after(1));
  }
  assert.equal(await page.evaluate(()=>sim.calls),1);
  const retry=await page.evaluate(()=>sendTransfer('virtual-order-0002'));
  assert.equal(retry.status,200);
  assert.ok(retry.keys.includes('characters')&&retry.keys.includes('tx')&&retry.keys.includes('currency'));
  assert.deepEqual(await state(),after(2));
  const repeat=await page.evaluate(()=>sendTransfer('virtual-order-0001',{},true));
  assert.equal(repeat.user,976,'a replay cannot overwrite a newer balance');
  assert.equal(repeat.receipt,result[0].receipt);
  assert.equal(repeat.again,true);
  assert.deepEqual(await state(),after(2));
  const legacy=await page.evaluate(()=>sendTransfer(undefined));
  assert.equal(legacy.status,200);
  assert.deepEqual(await state(),after(3));
  const schema=await page.evaluate(async()=>{
    const r=await fetch('/api/life/wallet?view=balance');
    const response=await r.json();
    return [r.status,Object.keys(response).sort(),response.user];
  });
  assert.deepEqual(schema,[200,['currency','user'],964]);
  await page.evaluate(()=>window.__yuwenLocal.flush());
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady,null,{timeout:45000});
  const reopened=await page.evaluate(async()=>{
    const app=YWVecMemApp,db=app.db;
    let calls=0;
    app.llm.get=()=>({stream(){calls++;throw Error('unexpected request')}});
    const r=await fetch('/api/life/wallet/transfer?view=receipt',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({characterId:'river',amount:12,note:'測試備註',opId:'virtual-order-0001'})
    });
    const data=await r.json();
    return [r.status,data.again,data.user,db.get("SELECT count(*) n FROM wallet_tx WHERE kind='transfer'").n,calls];
  });
  assert.deepEqual(reopened,[200,true,964,3,0]);
  console.log('✓ 20 次同單轉帳只記一次。不同內容不共用收據，三處交易失敗完整回滾，舊版仍能讀寫。');
});
