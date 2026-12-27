// 同一頁長按的批量、匯入、待確認和範本都要留在原帳本。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small'});
  p.setDefaultTimeout(25000);
  p.on('pageerror',e=>console.log(e.message));
  await p.waitForSelector('.le-wallet');
  const seed=await p.evaluate(async()=>{
    window.walletDepartures=[];
    new MutationObserver(changes=>{
      for(const {target} of changes){
        if(target.matches('.cz-sheet-w.is-out'))window.walletDepartures.push(target.inert);
      }
    }).observe(document.body,{attributes:true,attributeFilter:['class'],subtree:true});
    const [L,P,R,{store:S},{settings}]=await Promise.all(['modules/ledger/data','modules/ledger/project-book','modules/ledger/read','core/store','core/settings'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{type:'cash',title:'日常現金',now:2100});
    const b=L.saveAcc(null,{type:'bank',currency:'CNY',title:'旅行帳戶',now:800});
    const project=S.create('project',{title:'插畫委託'});
    const book=P.startBook(project.id);
    const travel=S.create('lbook',{title:'出差',currency:'CNY',solo:true,count:true,me:'a',members:[{name:'我',id:'a'}]});
    const shared=S.create('lbook',{title:'合宿',currency:'TWD',count:true,me:'a',owner:'a',members:[{name:'我',id:'a'},{name:'小安',id:'b'}]});
    settings.set('ledger.account',a.id);
    const amounts=R.readMany('早餐 18 元、午餐 ¥35、地鐵 10、車票 NT$150、買書 800日圓、軟體 10美元','CNY');
    settings.set('ledger.currency','CNY');
    const natural=R.readMany('今天午餐120元，搭車45元，買了一杯65元的奶茶。');
    settings.set('ledger.currency','TWD');
    return {a:a.id,b:b.id,project:project.id,book:book.id,travel:travel.id,shared:shared.id,
      currency:amounts.map(r=>r.currency||'CNY'),natural:natural.map(r=>[r.amount,r.currency||'CNY'])};
  });
  assert.deepEqual(seed.currency,['CNY','CNY','CNY','TWD','JPY','USD']);
  assert.deepEqual(seed.natural,[[120,'CNY'],[45,'CNY'],[65,'CNY']]);
  const state=()=>p.evaluate(async a=>{
    const [L,{store:S}]=await Promise.all(['modules/ledger/data','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    return {cash:L.balance(S.get(a)),rows:S.all('expense'),templates:S.all('moneytemplate'),pending:S.all('moneydraft')};
  },seed.a);
  const btn=(label,root=p)=>root.getByRole('button',{name:label,exact:true}).first();
  const go=async(id,title)=>{
    await p.evaluate(id=>{location.hash='#/ledger/book/'+id;},id);
    await p.locator('.le h1').filter({hasText:title}).first().waitFor();
    await p.locator('.le-acts').first().waitFor();
  };
  const menu=async()=>{
    // 關閉中的前一本選單仍可短暫留在 DOM。只操作目前接受輸入的選單。
    const active=p.locator('.cz-sheet-w:not(.is-out) .cz-menu, .cz-pop:not(.is-out) .cz-menu');
    await p.locator('.le-fab').press('ArrowDown');
    await active.waitFor();
    return active;
  };
  const choice=async label=>(await menu()).getByText(label,{exact:true}).click();
  const text=async value=>{
    await choice('AI 記帳');
    const box=p.locator('.le-smart input').first();
    await box.fill(value);await box.press('Enter');
    await p.waitForSelector('.le-bat');
  };
  const close=async()=>p.locator('.le-bat').waitFor({state:'detached'});
  await go(seed.book,'插畫委託');
  await text('紙張 120，畫筆 80');
  assert.match(await p.locator('.le-bat').innerText(),/插畫委託.*TWD/);
  assert.equal(await p.locator('.le-bat').getByLabel('帳戶').count(),0);
  assert.equal((await state()).rows.length,0);
  await btn('確認記帳').click();await close();
  await choice('交易範本');await btn('新增範本').click();
  await p.getByRole('textbox',{name:'交易名稱'}).fill('雲端代管');
  await p.getByRole('switch',{name:'保留金額'}).click();
  await p.getByLabel('範本金額').fill('55');
  await btn('儲存範本').click();
  await btn('套用範本 · 雲端代管').click();await p.locator('.le-add').waitFor();
  await btn('記下來').click();
  await p.locator('.le-add').waitFor({state:'detached'});
  await go(seed.book,'插畫委託');
  const [fc]=await Promise.all([p.waitForEvent('filechooser'),choice('匯入帳單')]);
  await fc.setFiles({name:'單據.csv',mimeType:'text/csv',buffer:Buffer.from('日期,名稱,支出,分類\n2026-01-02,紙膠帶,65,其他')});
  await p.locator('.le-preview').waitFor();
  assert.match(await p.locator('.cz-sheet').last().innerText(),/明細只記入專案/);
  await btn('放進 1 筆').click();await p.locator('.le-preview').waitFor({state:'detached'});
  const s=await state();
  assert.equal(s.rows.length,4);assert.equal(s.cash,2100);
  assert.equal(s.templates.length,1);
  for(const o of [...s.rows,...s.templates]){
    assert.equal(o.projectId,seed.project);assert.equal(o.bookId,seed.book);assert.ok(!o.account);
  }
  await go(seed.travel,'出差');
  await text('午餐 18 元、買書 NT$150');
  await btn('存到待確認').click();await close();
  const pending=(await state()).pending;
  assert.deepEqual(pending.map(r=>r.currency).sort(),['CNY','TWD']);
  assert.ok(pending.every(o=>o.bookId===seed.travel&&!o.projectId));
  assert.equal((await state()).cash,2100);
  await text('外出車費 30');
  await p.evaluate(async id=>{
    const {store}=await import('/chizu/core/store.mjs');
    store.update(id,{archived:true});
  },seed.travel);
  await close();
  // 封存使兩張面板同時失效，保留空殼會讓下一個返回動作把人帶到上一個帳本。
  await p.locator('.cz-sheet-w').first().waitFor({state:'detached'});
  const leaving=await p.evaluate(()=>window.walletDepartures);
  assert.ok(leaving.length>0&&leaving.every(Boolean));
  assert.equal((await state()).rows.length,4);
  await go(seed.shared,'合宿');
  const m=await menu();
  await p.locator('.le-fab').press('ArrowDown');
  assert.equal(await m.count(),1);
  assert.match(await m.innerText(),/記一筆分帳/);
  assert.doesNotMatch(await m.innerText(),/交易範本|AI 記帳/);
  await p.keyboard.press('Escape');await m.waitFor({state:'detached'});
  await p.evaluate(b=>{location.hash='#/ledger/acc/'+b;},seed.b);
  await p.locator('.le h1').filter({hasText:'旅行帳戶'}).first().waitFor();
  await text('短途車票 20');
  await btn('確認記帳').click();await close();
  const after=await state(),e=after.rows.find(o=>o.amount===20);
  assert.equal(after.cash,2100);assert.equal(e.account,seed.b);assert.equal(e.currency,'CNY');
  assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
});
