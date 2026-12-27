import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(35000);
  const when=s=>p.clock.setFixedTime(new Date(s+'T12:00:00+08:00'));
  await p.waitForSelector('.le-wallet');
  const upload=async text=>{
    const event=p.waitForEvent('filechooser');
    await p.getByRole('button',{name:'匯入帳單',exact:true}).first().click();
    await (await event).setFiles({name:'明細.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
    await p.waitForSelector('.le-import');
  };
  const view=p.locator('.le-import'),btn=name=>view.getByRole('button',{name,exact:true});
  const file='日期,名稱,金額,收支,交易編號,原交易編號\n2026/12/27,文具,200,支出,A1,\n2026/12/28,退款,70,退款,B2,A1';
  const state=()=>p.evaluate(async()=>{
    const [L,R,I]=await Promise.all(['data','review-data','io'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    return [L.pick({}).length,L.total(L.pick({})).out,R.pending().length,I.batches().map(b=>[b.count,b.waiting,b.remove.length])];
  });
  await upload(file);
  assert.match(await view.innerText(),/1 筆尚未到入帳日/);
  assert.match(await view.locator('footer').innerText(),/支出 .*200/);
  assert.deepEqual(await overflow(p),[]);
  await btn('放進 1 筆 · 保留 1 筆').click();
  await view.waitFor({state:'detached'});
  assert.deepEqual(await state(),[1,200,1,[[2,1,2]]]);
  await upload(file);
  assert.ok(await btn('放進 0 筆').isDisabled());
  assert.match(await view.innerText(),/疑似重複 2 筆/);
  await p.keyboard.press('Escape');await view.waitFor({state:'detached'});
  const rollback=await p.evaluate(async()=>{
    const [I,R]=await Promise.all(['io','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    let message;
    try{R.post([R.pending()[0].id]);}catch(e){message=e.message;}
    return [message,I.undoBatch(I.batches()[0].id)];
  });
  assert.match(rollback[0],/未來/);
  assert.equal(rollback[1],2);
  assert.deepEqual(await state(),[0,0,0,[]]);

  await upload(file);
  await btn('略過未來的交易').click();
  assert.ok(await btn('放進 1 筆').isEnabled());
  await p.keyboard.press('Escape');await view.waitFor({state:'detached'});
  await upload(file);
  await btn('放進 1 筆 · 保留 1 筆').click();
  await view.waitFor({state:'detached'});
  await when('2026-12-28');
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.deepEqual(await state(),[1,200,1,[[2,1,2]]]);
  const refund=await p.evaluate(async()=>{
    const [L,I,R]=await Promise.all(['data','io','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    const batch=I.batches()[0].id,e=L.pick({})[0];
    R.post([R.pending()[0].id]);
    const list=L.pick({});
    return [list.length,L.total(list).out,list[0].refundOf===e.id,I.undoBatch(batch)];
  });
  assert.deepEqual(refund,[2,130,true,0]);
  const edit=await p.evaluate(async()=>{
    const [L,I,R]=await Promise.all(['data','io','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    const batch=I.saveBatch([{type:'in',date:'2026-12-30',title:'稿費',currency:L.base(),amount:155}]),d=R.pending()[0];
    R.saveDraft(d.id,{note:'修改過的草稿'});
    return [I.undoBatch(batch),R.pending().length,L.total(L.pick({})).in];
  });
  assert.deepEqual(edit,[0,1,0]);
  assert.deepEqual(p.errors,[]);
  console.log('混合日期匯入、待確認去重、未到期禁止入帳、退款到期配對、批次撤銷與草稿修改保留通過');
});
