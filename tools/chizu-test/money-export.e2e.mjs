import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/security',size:'small'});
  p.setDefaultTimeout(40000);
  await p.waitForSelector('.le-security');
  assert.match(await p.locator('.le-security').innerText(),/未連接銀行/);
  const checks=await p.evaluate(async()=>{
    const [E,L,S,T,P,I]=await Promise.all(['modules/ledger/export','modules/ledger/data','core/store','core/time','modules/ledger/project-book','modules/ledger/import-model'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{title:'個人帳戶',type:'bank',now:9999,bank:{last4:'6258',issuer:'測試'}});
    const b=P.startBook(S.store.create('project',{title:'外包'}).id);
    L.save({title:'日常開銷',shop:'便利店',amount:24,account:a.id,tags:['紀錄'],category:'food'});
    L.save({bookId:b.id,title:'設備費',amount:120,category:'dev'});
    L.saveSub(null,{as:'sub',type:'out',start:T.today(),amount:300,currency:'TWD',title:'私人訂閱',every:{unit:'month',n:1}});
    const rows=L.pick({book:b.id});
    const book=await E.toBook(rows,{omitAccounts:true,extra:true});
    const doc=await E.toBook(L.pick(),{extra:true});
    const raw=E.ledgerJSON(rows,{omitAccounts:true});
    const [head,...body]=(await import('/chizu/modules/ledger/columns.mjs')).jsonRows(raw);
    const map=(await import('/chizu/modules/ledger/columns.mjs')).mapFields(head);
    const linked=I.toEntries(body,map,{bookId:b.id}).out;
    return [book.sheets.map(x=>x.name),doc.sheets.map(x=>x.name),JSON.parse(raw).transactions.map(x=>x.名稱),
      linked.length,linked[0]?.title,linked[0]?.amount,linked[0]?.account,linked[0]?.projectId===b.financeProject];
  });
  assert.deepEqual(checks,[['明細','每月','分類'],['明細','每月','分類','帳戶','固定收支'],['設備費'],1,'設備費',120,null,true]);
  assert.deepEqual(await overflow(p),[]);
  const openExport=()=>p.locator('.le-security button').filter({hasText:'匯出帳單'}).click();
  await openExport();
  await p.getByRole('tab',{name:'JSON',exact:true}).click();
  const download=p.waitForEvent('download');
  await p.getByRole('button',{name:'匯出',exact:true}).last().click();
  const file=await download;
  assert.match(file.suggestedFilename(),/\.json$/);
  const json=await readFile(await file.path(),'utf8');
  assert.doesNotMatch(json,/6258|9999|私人訂閱|設備費|blob_/);
  assert.equal(JSON.parse(json).transactions[0].店家,'便利店');
  const hide=p.getByRole('switch',{name:'隱藏金額和憑證',exact:true});
  await hide.click();
  assert.equal(await hide.getAttribute('aria-checked'),'true');
  await openExport();
  await p.getByText(/匯出檔會包含實際金額/).first().waitFor();
  assert.equal(await p.getByRole('button',{name:'匯出',exact:true}).count(),0);
  assert.deepEqual(p.errors,[]);
});
