// 在本機的虛構帳本驗證預覽修正、原列定位、重複檢查及私密資料界線。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {Book,toXLSX} from '../../chizu/calc/sheet.mjs';

const heading={A1:'交易日期',B1:'名稱',C1:'金額',D1:'幣別',E1:'匯率'};
const book=new Book({sheets:[{name:'出遊',cells:{...heading,
  A4:'待查 12:45',B4:'車票',C4:-65,D4:'TWD',
  A7:'2026-12-12',B7:'書店',C7:-600,D7:'TWD',
  A9:'2026-12-20',B9:'門票',C9:-180,D9:'TWD',
  A12:'2026-12-20',B12:'門票',C12:-181,D12:'TWD',
  A18:'2026-12-21',B18:'零用錢',C18:800,D18:'TWD'
}}]},{now:'2026-12-27T08:00:00+08:00'});
const file={name:'出遊試算.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(toXLSX(book))};
const csv=rows=>({name:'帳單.csv',mimeType:'text/csv',buffer:Buffer.from(rows.join('\n'))});

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const home=b('匯入帳單'),preview=p.locator('.le-imp'),fix=p.locator('.le-row-fix');
  const row=name=>preview.locator('.le-preview').filter({hasText:name});
  const checked=r=>r.getByRole('checkbox').getAttribute('aria-checked');
  const enter=(name,value)=>fix.getByRole('textbox',{name,exact:true}).fill(value);
  const apply=b('套用到預覽',fix);
  const activeMenu=p.locator('.cz-sheet-w:not(.is-out) .cz-menu, .cz-pop:not(.is-out) .cz-menu');
  const start=async input=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),home.click()]);
    await chooser.setFiles(input);
    await preview.waitFor();
  };
  const done=async(button=apply)=>{
    await button.click();
    await fix.waitFor({state:'detached'});
  };
  const saved=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return [...store.all('expense'),...store.all('moneydraft')];
  });
  const veil=async on=>{
    await p.evaluate(async v=>(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',v),on);
    if(on){
      await fix.waitFor({state:'detached'});
      await preview.waitFor({state:'detached'});
    }
  };
  await home.waitFor();
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {settings}=await import('/chizu/core/settings.mjs');
    const a=L.saveAcc(null,{title:'零錢',type:'cash',now:1000});
    settings.set('ledger.account',a.id);
  });
  await start(file);
  await preview.getByText('4 筆可預覽 · 疑似重複 0 筆').waitFor();
  await row('書店').getByRole('checkbox').click();
  await row('門票').first().locator('.cz-sel').click();
  await activeMenu.getByText('購物',{exact:true}).click();
  const openProblem=async text=>{
    await preview.locator('.le-fix-problem').filter({hasText:text}).getByRole('button').click();
    await fix.waitFor();
  };
  await preview.getByText('略過 1 列',{exact:true}).click();
  await openProblem('出遊 第 4 列');
  assert.equal(await apply.isDisabled(),true);
  await enter('日期','2026-02-29');
  await fix.getByText('無法判讀日期').waitFor();
  assert.equal(await apply.isDisabled(),true);
  await enter('日期','2026-12-11');
  await fix.getByText('2026-12-11 12:45 · TWD').waitFor();
  assert.deepEqual(await overflow(p),[]);
  await done();
  await preview.getByText('5 筆可預覽 · 疑似重複 0 筆').waitFor();
  assert.equal(await checked(row('書店')),'false');
  assert.equal(await row('門票').first().locator('.cz-sel span').innerText(),'購物');
  assert.match(await row('車票').innerText(),/出遊 第 4 列/);
  assert.deepEqual(await saved(),[]);
  const edit=async r=>{await r.locator('button.le-row-t').click();await fix.waitFor();};
  await edit(row('車票'));
  await enter('金額','-99');
  await done(b('取消',fix));
  assert.match(await row('車票').locator('.le-a').innerText(),/65/);
  await edit(row('車票'));
  await done(b('還原這列',fix));
  assert.equal(await row('車票').count(),0);
  assert.equal(await checked(row('書店')),'false');
  const toggle=preview.getByText('略過 1 列',{exact:true});
  if(!await preview.locator('.le-fix-problem').isVisible())await toggle.click();
  await openProblem('出遊 第 4 列');
  await enter('日期','2026-12-11');
  await done();
  await edit(row('門票').first());
  await enter('金額','-179');
  await done();
  assert.equal(await row('門票').first().locator('.cz-sel span').innerText(),'購物');
  await edit(row('門票').first());
  await done(b('還原這列',fix));
  assert.equal(await row('門票').first().locator('.cz-sel span').innerText(),'購物');
  await edit(row('門票').last());
  await enter('金額','0');
  assert.equal(await apply.isDisabled(),true);
  await enter('金額','-180');
  await done();
  await preview.getByText('5 筆可預覽 · 疑似重複 1 筆').waitFor();
  assert.equal(await checked(row('門票').last()),'false');
  assert.equal(await checked(row('零用錢')),'true');
  assert.equal(await preview.locator('.le-fix-flag').count(),2);
  assert.match(await preview.locator('footer').innerText(),/245.*800/s);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(await saved(),[]);
  await b('放進 3 筆',preview).click();
  await preview.waitFor({state:'detached'});
  const entries=await saved();
  assert.equal(entries.length,3);
  assert.deepEqual(entries.map(e=>e.amount).sort((a,b)=>a-b),[65,180,800]);
  assert.equal(entries.find(e=>e.amount===65).time,'12:45');
  assert.equal(entries.find(e=>e.amount===180).category,'shop');
  assert.equal(entries.find(e=>e.amount===800).type,'in');
  assert.doesNotMatch(JSON.stringify(entries),/待查|出遊|excelSource|edits|修正這列/);
  console.log('✓ 修正及還原日期、保留時刻及其他列的選擇和分類、重算收支與去重，僅確認後寫入');

  await start(csv(['交通支出','日期,名稱,支出,收入,幣別,匯率,交易狀態','2026-12-01,坐車,40,,TWD,,取消','',
    '2026-12-02,公車,50,70,USD,錯誤,','2026-12-04,車費,60,,TWD,,']));
  await preview.getByText('略過 2 列',{exact:true}).click();
  await openProblem('資料第 5 列 · 收支兩欄都有金額');
  await enter('收入欄','');
  await fix.getByText('無法判讀匯率').waitFor();
  await enter('匯率','30');
  await enter('幣別','ABC');
  await fix.getByText('無法辨識幣別').waitFor();
  await enter('幣別','USD');
  await done();
  assert.match(await row('公車').locator('.le-a').innerText(),/1,500/);
  await edit(row('公車'));
  await enter('支出欄','90');
  await veil(true);
  assert.deepEqual(await saved(),entries);
  await veil(false);
  await home.waitFor();
  assert.equal(await preview.count(),0);
  console.log('✓ 分欄帳單、幣別與匯率修正，切換隱藏金額會關閉編輯且不會留下交易');

  await start(csv(['日期,名稱,金額','2026-12-01,原有,90',...Array.from({length:55},(_,i)=>'未知,物品'+i+',120')]));
  await preview.getByText('略過 55 列',{exact:true}).click();
  await b('往後',preview).click();
  await b('往後',preview).click();
  await openProblem('資料第 57 列');
  await enter('日期','2026-12-05');
  await enter('金額','1234567812345678');
  await fix.getByText(/請移除完整卡號/).waitFor();
  assert.equal(await apply.isDisabled(),true);
  await enter('金額','-120');
  await done();
  await preview.getByText('2 筆可預覽 · 疑似重複 0 筆').waitFor();
  assert.match(await row('原有').innerText(),/支出/);
  assert.match(await row('物品54').innerText(),/支出/);
  assert.match(await preview.locator('footer').innerText(),/210/);
  await preview.getByText('對應資料欄位',{exact:true}).click();
  const decimal=preview.getByText('逗號表示小數點',{exact:true});
  await decimal.click();
  await b('取消',p.locator('.cz-ask')).click();
  await preview.getByText('2 筆可預覽 · 疑似重複 0 筆').waitFor();
  await decimal.click();
  await b('重新對應',p.locator('.cz-ask')).click();
  await preview.getByText('1 筆可預覽 · 疑似重複 0 筆').waitFor();
  assert.equal(await preview.locator('.le-fix-flag').count(),0);
  await veil(true);
  assert.deepEqual(await saved(),entries);
  await veil(false);
  console.log('✓ 略過清單第 3 頁仍可修正，單列正負號不反轉其餘交易，重新判讀前先確認');

  // 模擬專案已有全域匯率，這個常用值不應蓋掉原始支出的歷史匯率。
  await p.evaluate(async()=>{(await import('/chizu/modules/ledger/data.mjs')).setRate('USD',33);});
  await start(csv(['日期,名稱,金額,幣別,收支,交易編號,原交易編號,匯率',
    '2026-12-10,筆袋,20,USD,支出,S1,,30',
    '2026-12-11,部分退款,5,USD,退款,R1,S1,29',
    '2026-12-12,另筆退款,3,USD,退款,R2,S1,']));
  await preview.getByText(/已配對 2 筆原交易/).waitFor();
  assert.match(await row('另筆退款').locator('.le-a').innerText(),/90/);
  await edit(row('另筆退款'));
  await fix.getByText(/原單匯率/).waitFor();
  assert.match(await fix.locator('.le-fix-result').innerText(),/90/);
  await done(b('取消',fix));
  const rate=preview.getByPlaceholder('常用 33',{exact:true});
  await rate.fill('0');
  await preview.getByRole('alert').filter({hasText:'大於零的匯率'}).waitFor();
  assert.equal(await b('放進 3 筆',preview).isDisabled(),true);
  assert.equal(await b('存到待確認',preview).isDisabled(),true);
  await rate.fill('31');
  await row('另筆退款').locator('.le-a').getByText(/93/).waitFor();
  assert.match(await row('部分退款').locator('.le-a').innerText(),/145/);
  await rate.fill('');
  await row('另筆退款').locator('.le-a').getByText(/90/).waitFor();
  await edit(row('部分退款'));
  await enter('匯率','32');
  await done();
  assert.match(await row('部分退款').locator('.le-a').innerText(),/160/);
  assert.match(await preview.locator('footer').innerText(),/350/);
  await b('放進 3 筆',preview).click();
  await preview.waitFor({state:'detached'});
  const posted=(await saved()).filter(e=>e.currency==='USD');
  assert.equal(posted.length,3);
  assert.deepEqual(posted.map(e=>[e.amount,e.rate]).sort((a,b)=>a[0]-b[0]),[[3,30],[5,32],[20,30]]);
  assert.equal(posted.filter(e=>e.refundOf===posted.find(x=>x.amount===20).id).length,2);
  assert.equal(await p.evaluate(async rows=>(await import('/chizu/modules/ledger/data.mjs')).total(rows).out,posted),350);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 退款各自換算，缺少匯率才沿用原單，修正後預覽與入帳相符');

  await start(csv(['日期,名稱,金額,幣別,收支,交易編號,原交易編號,匯率',
    '2026-12-14,另家書局,12,USD,支出,S2,,28',
    '2026-12-15,首次退回,2,USD,退款,R3,S2,',
    '2026-12-16,第二次退回,1,USD,退款,R4,S2,34',
    '2026-12-17,另項消費,6,USD,支出,S3,,']));
  await row('另家書局').locator('.cz-sel').click();
  await activeMenu.getByText('購物',{exact:true}).click();
  await row('另家書局').locator('.cz-sel').getByText('購物',{exact:true}).waitFor();
  await row('另項消費').getByRole('checkbox').click();
  const reconcile=preview.getByText('先對帳，保留轉帳候選',{exact:true});
  await reconcile.click();
  await preview.getByText(/暫不入帳/).waitFor();
  assert.equal(await checked(row('另項消費')),'false');
  assert.match(await row('另家書局').locator('.cz-sel').innerText(),/購物/);
  assert.match(await row('首次退回').locator('.le-a').innerText(),/56/);
  assert.match(await preview.locator('footer').innerText(),/246/);
  await b('存到待確認',preview).click();
  await preview.waitFor({state:'detached'});
  const reviewed=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const R=await import('/chizu/modules/ledger/review-data.mjs');
    const drafts=R.pending();
    L.setRate('USD',36);
    const states=[...R.review(drafts).values()].map(x=>x.state).sort();
    if(states.join(',')!=='ready,refund,refund')return states;
    const saved=R.post(drafts.map(x=>x.id));
    return [drafts.length,L.total(saved).out,saved.map(e=>[e.amount,e.rate]).sort((a,b)=>a[0]-b[0])];
  });
  assert.deepEqual(reviewed,[3,246,[[1,34],[2,28],[12,28]]]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 切換先對帳不重選已排除的交易，常用匯率變動後仍按原單及退款列入帳');
});
