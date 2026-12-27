// 首頁只標一次主幣別，外幣帳戶仍要能辨認。用固定日期核對日均可用與上期切換。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T10:00:00+08:00',dark:true});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.le-wallet');
  // 深色模式的加號要沿用深色筆畫，避免黃底上又套用一般工具的黃色圖示。
  assert.ok(await p.locator('.le-favourites .is-add i').evaluate(el=>getComputedStyle(el).color===getComputedStyle(el.querySelector('.ic')).color));
  await p.evaluate(async()=>{
    const [L,{settings},H]=await Promise.all(['modules/ledger/data','core/settings','modules/ledger/home'].map(n=>import('/chizu/'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{title:'銀行帳戶',type:'bank',now:26910});
    L.saveAcc(null,{title:'信用帳戶',type:'card',now:-1500});
    L.save({type:'in',title:'薪資',category:'pay',amount:8500,account:a.id});
    L.save({title:'交通費',category:'trip',amount:5260,account:a.id});
    L.setBudget('all',7000);
    if(L.fmt(300)!=='¥300'||L.fmt(-4,'JPY')!=='−JPY 4'||L.plain(300)!=='CN¥300')throw Error('介面與匯出應分開格式化');
    if(H.homePrice(1,'JPY')!=='JPY 1'||H.homePrice(-5.49)!=='−¥5.49'||H.homePrice(4,'CNY',true)!=='¥••••')throw Error('幣別或隱藏金額錯誤');
  });
  const wallet=p.locator('.le-wallet'),summary=p.locator('.le-balance');
  await summary.getByText('日均可用 ¥348').waitFor();
  // 支出缺匯率時不能把未兌換部分當成 0。未換算的收入不改變支出預算。
  const foreign=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const row={title:'測試換算',amount:15,currency:'GBP'};
    const a=L.save({...row,type:'in',category:'pay'});
    const daily=L.budgetOf('all').daily;
    const b=L.save({...row,type:'out',category:'food'});
    return {ids:[a.id,b.id],daily};
  });
  assert.equal(foreign.daily,348);
  await summary.getByText('待核對匯率').waitFor();
  assert.doesNotMatch(await summary.locator('.le-budget-link').innerText(),/剩餘|日均可用|1,740/);
  await p.evaluate(async ids=>(await import('/chizu/core/store.mjs')).store.remove(ids),foreign.ids);
  await summary.getByText('日均可用 ¥348').waitFor();
  // 懸浮記帳鍵和可以捲動的內容之間留出間距，避免遮住最後一行按鈕。
  assert.ok(await p.locator('.le-bottom .le-fab').evaluate(el=>{
    const scroll=el.closest('.cz-page').querySelector('.cz-pb');
    return el.getBoundingClientRect().top-scroll.getBoundingClientRect().bottom>=4;
  }));
  assert.equal(await p.locator('.le h1').first().innerText(),'小金庫');
  assert.equal(await p.locator('.le .cz-lock').count(),0);
  const totals=await summary.innerText();
  for(const expected of ['CHEESE MONEY','2026.12','淨資產','¥28,650.00','¥30,150','¥1,500','剩餘 ¥1,740','¥5,260 / ¥7,000','日均可用 ¥348'])assert.ok(totals.includes(expected),totals);
  assert.equal((totals.match(/CNY/g)||[]).length,1);
  assert.doesNotMatch(await wallet.innerText(), /CN¥|我的小金庫|只存在這台裝置|本月|已使用|每天約/);
  assert.deepEqual(await overflow(p),[]);
  const click=name=>summary.getByRole('button',{name,exact:true}).click();
  assert.equal(await summary.locator('.le-due-short').innerText(),'款');
  assert.ok(await summary.getByRole('button',{name:'待付款 ¥1,500'}).isVisible());
  assert.doesNotMatch(totals,/收入|結餘|8,500|3,240/);
  await click('展開收支');
  assert.match(await summary.innerText(),/待付款/);
  assert.match(await summary.innerText(),/收入[\s\S]*¥8,500[\s\S]*支出[\s\S]*¥5,260[\s\S]*結餘[\s\S]*¥3,240/);
  const draft=wallet.getByRole('textbox',{name:'記一筆，用一句話'});
  await draft.fill('午餐 421');
  await click('遮住金額');
  assert.equal(await summary.locator('button.le-base-code').count(),0);
  const resume=wallet.getByRole('button',{name:'繼續記帳',exact:true});
  await resume.waitFor();
  assert.equal(await draft.inputValue(),'');
  await resume.click();
  assert.equal(await draft.inputValue(),'午餐 421');
  await draft.blur();
  await resume.waitFor();
  assert.equal(await draft.inputValue(),'');
  assert.doesNotMatch(await wallet.innerText(),/28,650|1,500|5,260|1,740|3,240|30,150|348/);
  await click('顯示金額');
  assert.equal(await draft.inputValue(),'午餐 421');
  await draft.fill('');
  await click('上個月');
  await summary.getByText('2026.11').waitFor();
  assert.doesNotMatch(await summary.innerText(),/淨資產|日均可用|28,650|本月|當月/);
  await click('下個月');
  await click('收起收支');
  await summary.getByText('2026.12').waitFor();
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.setBudget('all',5100);
  });
  await summary.getByText('超過 ¥160').waitFor();
  assert.doesNotMatch(await summary.innerText(),/日均可用/);
  await p.evaluate(()=>{location.hash='#/ledger/accounts';});
  const worth=p.locator('.le-worth');
  await worth.waitFor();
  const numbers=await worth.innerText();
  for(const value of ['淨資產','CNY','¥28,650','¥30,150','¥1,500'])assert.ok(numbers.includes(value),numbers);
  assert.doesNotMatch(numbers,/CN¥/);
  assert.doesNotMatch(await p.locator('.le-stack').innerText(),/CN¥/);
  await p.evaluate(()=>{location.hash='#/ledger/bank';});
  await p.waitForSelector('.le-carousel');
  const face=await p.locator('.le-carousel .le-cov').first().innerText();
  assert.match(face,/CNY/);
  assert.match(face,/¥30,150/);
  assert.doesNotMatch(face,/CN¥/);
  assert.equal(await p.locator('.le .cz-lock').count(),0);
  const allowance=()=>p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.setBudget('all',5262.79);
    const now=L.budgetOf('all'),last=L.budgetOf('all','2026-11');
    return [now.left,now.daily,now.days,last.day,last.days];
  });
  assert.deepEqual(await allowance(),[2.79,.55,5,null,0]);
  await p.clock.setFixedTime(new Date('2026-12-31T21:00:00+08:00'));
  assert.deepEqual(await allowance(),[2.79,2.79,1,null,0]);
  await p.evaluate(()=>location.hash='#/ledger');
  await p.locator('.le-allowance').getByText('日均可用 ¥2.79',{exact:true}).waitFor();
  await click('遮住金額');
  assert.equal(await summary.locator('button.le-base-code').count(),0);
  assert.doesNotMatch(await draft.getAttribute('placeholder'),/\d/);
  await draft.fill('午餐 421');
  await wallet.getByRole('button',{name:'記下來',exact:true}).tap();
  await p.waitForFunction(async()=>{const L=await import('/chizu/modules/ledger/data.mjs');return L.pick({}).some(e=>e.amount===421);});
  assert.doesNotMatch(await wallet.innerText(),/421|28,650/);
  assert.deepEqual(p.errors,[]);
  console.log('小金庫精簡金額、主幣與外幣、餘額遮罩、日均、月份切換及超支通過');
});
