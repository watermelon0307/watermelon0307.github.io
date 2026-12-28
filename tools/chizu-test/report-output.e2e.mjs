import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';
import {readSlides} from '../../chizu/fmt/pptx-read.mjs';
import {fromXLSX} from '../../chizu/calc/xlsx.mjs';
import {Book} from '../../chizu/calc/book.mjs';
import {unzip,toText} from '../../chizu/fmt/zip.mjs';

await withBrowser(async({open,browser})=>{
  const p=await open({path:'/chizu/money.html#/ledger/library?template=shops&from=2026-09-03&to=2026-09-10',size:'small'});
  p.setDefaultTimeout(40000);
  await p.waitForSelector('.le-report-data');
  const id=await p.evaluate(async()=>{
    const [L,{settings}]=await Promise.all(['modules/ledger/data','core/settings'].map(n=>import('/chizu/'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{type:'cash',title:'私房零錢',now:2000});
    const e=L.save({title:'週記本',note:'私人筆記',account:a.id,shop:'=SUM(100,2)',category:'shop',date:'2026-09-04',amount:88.65});
    L.save({title:'便條紙',account:a.id,shop:'松林 <b>書房</b>',category:'study',date:'2026-09-06',amount:91});
    L.save({title:'前期',shop:'過期商家',date:'2026-08-30',amount:900});
    return e.id;
  });
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  const show=async()=>{
    await btn('匯出其他格式').click();
    await p.getByText('匯出報表',{exact:true}).waitFor();
  };
  const tab=async name=>p.getByRole('tab',{name,exact:true}).click();
  const get=async ext=>{
    const result=p.waitForEvent('download');
    await btn('匯出').click();
    const file=await result;
    assert.ok(file.suggestedFilename().endsWith('.'+ext));
    const bytes=await readFile(await file.path());
    await p.getByRole('dialog').last().waitFor({state:'detached'});
    return bytes;
  };
  await show();assert.deepEqual(await overflow(p),[]);
  const bytes=await get('xlsx'),data=fromXLSX(new Uint8Array(bytes));
  assert.deepEqual(data.sheets.map(s=>s.name),['報表','說明']);
  const parts=unzip(new Uint8Array(bytes));
  const xml=toText(parts['xl/worksheets/sheet1.xml']);
  assert.match(xml,/orientation="landscape" fitToWidth="1" fitToHeight="0"/);
  assert.match(toText(parts['xl/worksheets/sheet2.xml']),/orientation="portrait" fitToWidth="1" fitToHeight="0"/);
  assert.match(toText(parts['xl/workbook.xml']),/name="_xlnm\.Print_Titles" localSheetId="0">報表!\$1:\$1/);
  const sheet=new Book(data).sheet(0);
  assert.equal(sheet.styleAt(0,2).align,'right');
  assert.equal(sheet.styleAt(1,4).align,'center');
  assert.doesNotMatch(xml,/<f[ >]/);
  assert.match(xml,/88\.65/);
  const serialized=JSON.stringify(data.sheets);
  assert.match(serialized,/SUM\(100,2\)/);
  assert.doesNotMatch(serialized,/私房零錢|私人筆記|過期商家|expense_/);
  await show();await tab('JSON');
  const file=JSON.parse((await get('json')).toString());
  assert.equal(file.rows.length,2);assert.equal(file.title,'常去的商家');
  assert.equal(file.range,'2026-09-03 – 2026-09-10');
  assert.ok(file.rows.some(r=>r.includes(88.65)&&r.includes('CNY')));
  assert.doesNotMatch(JSON.stringify(file),/私房零錢|私人筆記|過期商家|expense_|ledger\//);
  await show();await tab('PPTX');
  await p.waitForSelector('.le-ppt .cz-slide-preview');
  await btn('下一頁').click();
  assert.match(await p.locator('.le-ppt .cz-slide-preview').textContent(),/松林 <b>書房<\/b>/);
  assert.equal(await p.locator('.le-ppt .cz-slide-preview b').count(),0);
  await btn('下一頁').click();
  assert.deepEqual(await overflow(p),[]);
  const deck=readSlides(await get('pptx'));
  assert.equal(deck.length,3);
  assert.match(deck[2].body,/88\.65/);
  assert.match(deck[2].body,/CNY/);
  assert.doesNotMatch(JSON.stringify(deck),/私房零錢|私人筆記|過期商家|expense_|ledger\//);
  await show();await tab('PDF');
  // 無頭 Firefox 會停在原生列印視窗。只接手最後的系統呼叫，內容仍由正式流程產生。
  const firefox=browser.browserType().name()==='firefox';
  if(firefox)await p.evaluate(()=>{
    function watch({target}){
      if(!target.matches?.('iframe[title="列印用"]'))return;
      document.removeEventListener('load',watch,true);
      target.contentWindow.print=()=>{target.dataset.printed=document.title;};
    }
    document.addEventListener('load',watch,true);
  });
  await btn('列印／存成 PDF').click();
  // 從外層讀取同源文件，不必在列印頁內執行腳本，同時檢查沙盒限制。
  await p.waitForFunction(()=>!!document.querySelector('iframe[title="列印用"]')?.contentDocument?.querySelector('.money-print'));
  const printed=await p.evaluate(()=>{
    const frame=document.querySelector('iframe[title="列印用"]');
    const report=frame.contentDocument.querySelector('.money-print');
    return {text:report.innerText,bold:report.querySelectorAll('b').length,
      rows:report.querySelectorAll('tbody tr').length,sandbox:[...frame.sandbox].sort()};
  });
  assert.deepEqual(printed.sandbox,['allow-modals','allow-same-origin']);
  assert.match(printed.text,/松林 <b>書房<\/b>/);
  assert.doesNotMatch(printed.text,/私房零錢|私人筆記|過期商家/);
  assert.equal(printed.bold,0);
  assert.equal(printed.rows,2);
  await p.getByRole('dialog').last().waitFor({state:'detached'});
  if(firefox)assert.equal(await p.locator('iframe[title="列印用"]').getAttribute('data-printed'),'常去的商家');
  await show();
  await p.evaluate(async id=>{
    const {store}=await import('/chizu/core/store.mjs');
    store.update(id,{amount:35});
  },id);
  await p.getByText('報表或權限已變動，請重新確認後再匯出。').waitFor();
  assert.equal(await btn('匯出').count(),0);
  await p.keyboard.press('Escape');
  await p.getByRole('dialog').last().waitFor({state:'detached'});
  // 手機版關閉面板會回退一筆歷史。透過正式路由切換，避免與尚未完成的返回競爭。
  await p.evaluate(async()=>{
    const {go}=await import('/chizu/core/router.mjs');
    go('#/ledger/library?template=categories&from=2026-09-03&to=2026-09-10');
  });
  await p.getByText('支出分類占比',{exact:true}).first().waitFor();
  await show();
  const categories=new Book(fromXLSX(new Uint8Array(await get('xlsx')))).sheet(0);
  assert.equal(categories.value('D1'),'占比 (%)');
  const rate=categories.value('D2');
  assert.equal(rate,Number((100*91/(91+35)).toFixed(6)));
  assert.equal(categories.styleAt(1,3).num,'0.0');
  assert.equal(categories.texts('D2:D2')[0][0],rate.toFixed(1));
  assert.deepEqual(p.errors,[]);
});
