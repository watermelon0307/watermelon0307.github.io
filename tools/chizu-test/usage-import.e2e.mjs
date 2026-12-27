// 成本都先進專案的待確認。試算不能跟著一般帳單批次寫入。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/costs',size:'phone',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await b('開新專案').waitFor();
  const scope=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {startBook}=await import('/chizu/modules/ledger/project-book.mjs');
    const {settings}=await import('/chizu/core/settings.mjs');
    settings.set('ledger.currency','USD');
    const id=store.create('project',{title:'小金庫設計'}).id;
    const book=startBook(id);
    const a=L.saveAcc(null,{title:'隨身',type:'cash',now:450});
    location.hash='#/ledger/costs?id='+id;
    return {id,book:book.id,a:a.id};
  });
  const sheet=p.locator('.le-usage'),report=sheet.locator('.le-usage-total');
  const area=sheet.getByRole('textbox',{name:'或貼上用量表'});
  const price=name=>sheet.getByRole('textbox',{name:'voice USD '+name});
  const input=['date,model,input_tokens,output_tokens,input_cached_tokens,cost,currency,feature,tier,coins,api_key',
    '2026-12-21,voice,1000000,200000,250000,,USD,語音,基礎,20,不得寫入',
    '2026-12-22,chat,100,20,2,1.004,USD,聊天,進階,7,不得寫入',
    '2026-12-22,chat,100,20,2,1.004,USD,聊天,進階,7,不得寫入',
    '2026-12-22,chat,700,40,1,.001,USD,聊天,進階,3,不得寫入',
    '2026-02-29,skip,700,40,1,.001,USD,聊天,進階,3,不得寫入'].join('\n');
  const preview=async()=>{
    await b('匯入模型用量').click();
    await area.fill(input);await b('預覽用量',sheet).click();
    await report.waitFor();
  };
  const fill=async()=>{
    await price('一般輸入').fill('2');
    await price('輸出').fill('10');
    await price('快取').fill('0.4');
  };
  const close=async()=>{await b('取消',sheet).click();await sheet.waitFor({state:'hidden'});};
  const status=()=>p.evaluate(async scope=>{
    const R=await import('/chizu/modules/ledger/review-data.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {projectEntries}=await import('/chizu/modules/ledger/project-book.mjs');
    return {pending:R.pending(),book:projectEntries({id:scope.id}),cash:L.balance(L.accOf(scope.a)),personal:L.pick({}).length};
  },scope);
  await preview();
  assert.match(await sheet.innerText(),/1 列未帶入/);
  assert.match(await report.innerText(),/已選 1 筆/);
  assert.match(await report.innerText(),/1\.01/);
  await sheet.getByRole('checkbox',{name:'計入重複列'}).click();
  assert.match(await report.innerText(),/2\.01/);
  await sheet.getByRole('checkbox',{name:'計入重複列'}).click();
  await fill();
  assert.match(await report.innerText(),/已選 2 筆/);
  assert.match(await report.innerText(),/4\.61/);
  await sheet.getByRole('tab',{name:'按月'}).click();
  assert.match(await report.innerText(),/4\.61/);
  await close();
  assert.deepEqual(await status(),{pending:[],book:[],cash:450,personal:0});
  await b('匯入模型用量').click();
  const pick=p.waitForEvent('filechooser');
  await b('選擇檔案',sheet).click();
  await (await pick).setFiles({name:'用量.csv',mimeType:'text/csv',buffer:Buffer.from(input)});
  await fill();assert.deepEqual(await overflow(p),[]);
  await b('送到待確認',sheet).click();
  await sheet.waitFor({state:'hidden'});
  const before=await status();
  assert.equal(before.pending.length,2);assert.equal(before.book.length,0);assert.equal(before.cash,450);
  assert.ok(before.pending.every(r=>r.bookId===scope.book&&r.projectId===scope.id&&!r.account));
  assert.doesNotMatch(JSON.stringify(before),/不得寫入|api_key/);
  const voice=before.pending.find(e=>e.cost.model==='voice'),chat=before.pending.find(e=>e.cost.model==='chat');
  assert.deepEqual([chat.amount,chat.cost.input,chat.cost.output,chat.cost.coins],[1.01,800,60,10]);
  assert.deepEqual([voice.amount,voice.cost.cache,voice.cost.feature],[3.6,250000,'語音']);
  const guarded=await p.evaluate(async({voice,chat})=>{
    const {post}=await import('/chizu/modules/ledger/review-data.mjs');
    let blocked=false;
    try{post([voice.id,chat.id]);}catch(e){blocked=e.message.includes('待核對');}
    post([chat.id]);
    return blocked;
  },{voice,chat});
  assert.ok(guarded);
  await preview();await fill();
  assert.match(await report.innerText(),/已選 0 筆/);
  assert.equal(await b('送到待確認',sheet).isDisabled(),true);
  await close();
  await p.evaluate(()=>{location.hash='#/ledger/review';});
  await p.getByText('試算費用，請核對實際帳單',{exact:true}).waitFor();
  await p.locator('.le-usage-breakdown summary').click();
  assert.match(await p.locator('.le-usage-breakdown').innerText(),/250000/);
  await b('確認入帳').click();
  await b('確認新增交易').click();
  await p.locator('.le-usage-breakdown').waitFor({state:'hidden'});
  const done=await status();
  assert.deepEqual([done.book.length,done.personal,done.pending.length,done.cash],[2,0,0,450]);
  assert.equal(done.book.find(e=>e.cost.model==='voice').amount,3.6);
  // 草稿一經核對就分屬各自的入帳批次，撤回舊的匯入不能刪掉新確認的交易。
  const removed=await p.evaluate(async id=>{
    const I=await import('/chizu/modules/ledger/io.mjs');
    const batches=I.batches();
    return [I.undoBatch(id),...batches.map(b=>I.undoBatch(b.id))];
  },voice.batchId);
  assert.deepEqual(removed,[0,1,1]);
  assert.deepEqual(await status(),{pending:[],book:[],cash:450,personal:0});
  await p.evaluate(id=>{location.hash='#/ledger/costs?id='+id;},scope.id);
  await preview();
  await p.evaluate(async id=>{
    const {store}=await import('/chizu/core/store.mjs');
    store.update(id,{archived:true});
  },scope.id);
  await sheet.waitFor({state:'hidden'});
  assert.deepEqual(await status(),{pending:[],book:[],cash:450,personal:0});
  assert.deepEqual(p.errors,[]);
  console.log('✓ 專案用量貼上、檔案、估算、重複、雙重核對、撤銷、封存和個人帳本隔離');
});
