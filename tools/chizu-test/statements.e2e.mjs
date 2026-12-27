import assert from 'node:assert/strict';
import { withBrowser,overflow } from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const db=fn=>p.evaluate(`Promise.all(['modules/ledger/statements','modules/ledger/io','modules/ledger/columns','modules/ledger/data','core/store','modules/ledger/layouts'].map(k=>import('/chizu/'+k+'.mjs'))).then(([B,I,C,L,{store:S},P])=>(${fn})({B,I,C,L,S,P}))`);
  const result=await db(async({B,I,C,L,S,P})=>{
    const parse=async (name,text)=>{
      const rows=await B.statement(new File([text],name));
      return I.toEntries(rows.slice(1),C.mapFields(rows[0]),rows.profile);
    };
    const fail=[];
    for(const t of P.layouts){
      const keys=Object.keys(t.match),head=Object.values(t.match).map(x=>[].concat(x)[0]);
      const cells=keys.map(k=>({title:'新書',shop:'書店',reference:'001',date:'2026-12-26',type:'支出',amount:'290',debit:'290',currency:'TWD'})[k]||'');
      const result=await parse('test.csv',[head.join(','),cells.join(',')].join('\n'));
      if(result.bad||result.out[0]?.amount!==290||result.out[0]?.title!=='新書')fail.push([t.label,result.problems,result.out[0]?.title]);
    }
    const apple=await parse('expenses.csv','Transaction Date,Clearing Date,Description,Merchant,Category,Type,Amount (USD),Purchased By\n12/03/2026,12/05/2026,shop,bookstore,Shop,Purchase,15.90,A\n12/05/2026,12/06/2026,shop,bookstore,Shop,Credit,-2.90,A\n12/06/2026,12/06/2026,payment,bank,,Payment,-300,A');
    const euro=await parse('konto.csv','Buchungstag;Verwendungszweck;Betrag;Währung\n26.12.2026;Notebook;-21,59;EUR');
    const camt=await parse('account.xml','<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Ntry><NtryRef>X1</NtryRef><Amt Ccy="TWD">300</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-12-23</Dt></BookgDt><NtryDtls><TxDtls><RltdPties><Cdtr><Nm>商店</Nm></Cdtr></RltdPties></TxDtls></NtryDtls></Ntry><Ntry><Sts>PDNG</Sts></Ntry></Stmt></BkToCstmrStmt></Document>');
    const pay=await parse('checkout.csv','取引日,出金金額（円）,入金金額（円）,通貨,取引先,取引番号\n2026/12/23,220,,USD,購物,DD\n2026/12/23,,500,,收入,EE');
    const bills=await parse('orders.json',JSON.stringify([{date:'2026-12-26',title:'退款',amount:100,type:'退款','原交易編號':'ORDER-1','交易編號':'A2'},
      {date:'2026-12-23',title:'測試用品',amount:500,type:'支出','交易編號':'ORDER-1'}]));
    const batch=I.saveBatch(bills.out),original=L.pick({type:'out'})[0];
    const refunded=L.refunded(original.id),net=L.total(L.pick()).out;
    const undo=I.undoBatch(batch),remaining=L.pick().length;
    const book=S.create('lbook',{title:'旅行購物',me:'a',members:[{id:'a',name:'我'}],solo:true,count:false,currency:'TWD'});
    const x=I.saveBatch(bills.out.map(o=>({...o,bookId:book.id})));
    const single=L.pick({book:book.id});
    S.create('moneyday',{bookId:book.id,date:single[1].date,stories:[{id:single[1].id,text:'出門'}]});
    return {fail,layoutCount:P.layouts.length,apple:apple.out.map(x=>[x.type,x.amount,x.currency,!!x.refundOf]),bad:apple.bad,
      pay:pay.out.map(x=>[x.currency,x.amount,x.type]),euro:euro.out[0],camt:camt.out,
      refunded,net,undo,remaining,size:single.length,removed:I.undoBatch(x)};
  });
  assert.deepEqual(result.fail,[]);assert.equal(result.layoutCount>=50,true);
  assert.deepEqual(result.apple,[['out',15.90,'USD',false],['in',2.9,'USD',true]]);assert.equal(result.bad,1);
  assert.deepEqual(result.pay,[['JPY',220,'out'],['JPY',500,'in']]);
  assert.equal(result.euro.amount,21.59);assert.equal(result.euro.currency,'EUR');
  assert.equal(result.camt.length,1);assert.equal(result.camt[0].title,'商店');
  assert.deepEqual([result.refunded,result.net,result.undo,result.remaining,result.size,result.removed],[100,400,2,0,2,1]);
  console.log('✓',result.layoutCount,'組相容欄位、Apple Card、PayPay、歐式小數、camt、同批退款、手帳及撤銷');
  const upload=async text=>{
    const event=p.waitForEvent('filechooser');
    await p.getByRole('button',{name:'匯入帳單',exact:true}).first().click();
    await (await event).setFiles({name:'帳單.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
    await p.waitForSelector('.le-import');
  };
  const file='日期,名稱,金額,收支,交易編號,原交易編號\n2026/12/24,文具,200,支出,Q123,\n2026/12/25,退款,70,退款,Q124,Q123';
  await upload(file);
  const view=p.locator('.le-import');
  assert.equal(await db(({L})=>L.pick().length),0);
  assert.match(await view.innerText(),/已配對 1 筆/);
  await view.getByRole('button',{name:'放進 2 筆'}).click();
  await view.waitFor({state:'hidden'});
  assert.equal(await db(({L})=>L.total(L.pick()).out),130);
  await upload(file);
  assert.match(await view.innerText(),/疑似重複 2 筆/);
  assert.equal(await view.getByRole('button',{name:'放進 0 筆'}).isDisabled(),true);
  assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
  console.log('✓ 匯入前預覽與確認、再次上傳自動排除');
});
