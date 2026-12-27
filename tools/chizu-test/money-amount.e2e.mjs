// 金額欄和轉帳手續費分開輸入，先打其他欄位時初始焦點不能跳回本金。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'desktop'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{
    const [L,F,A,{settings}]=await Promise.all(['modules/ledger/data','modules/ledger/form','modules/ledger/accounts','core/settings']
      .map(x=>import('/chizu/'+x+'.mjs')));
    settings.set('ledger.currency','CNY');
    L.setRate('USD',7);
    const a=L.saveAcc(null,{type:'bank',title:'日常儲蓄',now:1200,currency:'CNY',bank:{issuer:'日常儲蓄',last4:'6288'}});
    const b=L.saveAcc(null,{type:'fx',title:'旅行美元',now:0,currency:'USD'});
    Object.assign(window,{L,F,A,a,b});
    F.openEntry({type:'move',title:'旅行換匯',account:a.id,to:b.id,amount:710,currency:'CNY',targetAmount:100});
  });
  const entry=p.locator('.le-add');
  const fee=entry.getByRole('textbox',{name:'轉帳手續費'}),amount=entry.getByRole('textbox',{name:'金額',exact:true});
  await fee.focus();
  await p.waitForTimeout(250);
  assert.ok(await fee.evaluate(el=>document.activeElement===el));
  await p.keyboard.type('2');
  assert.equal(await fee.inputValue(),'2');
  assert.equal(await amount.inputValue(),'710');
  assert.equal(await entry.getByRole('button',{name:'幣別',exact:true}).innerText(),'¥');
  await entry.getByText(/轉出合計 ¥712/).waitFor();
  await fee.fill('2e2');
  await entry.getByText('請核對手續費。',{exact:true}).waitFor();
  await entry.locator('[type=submit]').click();
  assert.equal(await p.evaluate(()=>L.pick().length),0);
  await fee.fill('２');
  const preview=entry.getByText(/轉出合計 ¥712/);
  for(const text of ['1e3','USD 710','10-','100++2','-71','710.001']){
    await amount.fill(text);
    await entry.locator('[type=submit]').click();
    assert.equal(await p.evaluate(()=>L.pick().length),0,text);
  }
  await amount.fill('¥1,200 − 490');
  await preview.waitFor();
  await entry.locator('[type=submit]').click();
  await entry.waitFor({state:'detached'});
  assert.deepEqual(await p.evaluate(()=>{
    const move=L.pick({type:'move'})[0];
    return [move.amount,L.feeOf(move.id).amount,move.targetAmount,L.balance(a),L.balance(b),L.total(L.pick()).out];
  }),[710,2,100,488,100,2]);
  const limits=await p.evaluate(()=>{
    const c=L.saveAcc(null,{title:'校正測試',currency:'CNY',now:-1e12});
    let caught=false;
    try{L.saveAcc(c.id,{now:1e12});}catch{caught=true;}
    const result=[caught,L.balance(c),L.pick({account:c.id}).length];
    A.openAccount(a.id);
    return result;
  });
  assert.deepEqual(limits,[true,-1e12,0]);
  const editor=p.locator('.cz-sheet .le-form');
  const cash=editor.getByRole('textbox',{name:'現在有多少',exact:true});
  await cash.fill('');
  assert.ok(await editor.locator('[type=submit]').isDisabled());
  await cash.fill('−¥400 + 500');
  await editor.getByRole('switch',{name:'藏起餘額'}).click();
  await editor.getByRole('button',{name:'恢復原餘額'}).click();
  await editor.locator('[type=submit]').click();
  await editor.waitFor({state:'detached'});
  assert.deepEqual(await p.evaluate(()=>[L.balance(a),L.accOf(a.id).hide,L.pick().length,L.fmt(20,'JPY')]),[488,true,2,'JPY 20']);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 轉帳不搶焦點、內文不誤刪符號、幣別與金額精度、校正上限和恢復餘額');
});
