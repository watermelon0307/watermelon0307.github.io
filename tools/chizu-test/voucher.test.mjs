import test from 'node:test';
import assert from 'node:assert/strict';
import {receiptsOf,findVouchers,ticketLines,purchases,voucherTable} from '../../chizu/modules/ledger/voucher-model.mjs';

const doc={date:'2026-12-27',type:'out',currency:'CNY',shop:'星河文具店',invoice:'AB-12345678'};
const a={...doc,paperKey:'paper_'+'X'.repeat(26),paperCount:2};
const book={...a,id:'a',amount:82,items:[{name:'素描本',amount:82,n:2}]};
const pen={...a,id:'b',amount:13,items:[{name:'橡皮擦',amount:13,n:1}]};
test('一張收據的兩項在收據庫只顯示一次，搜尋其中一件能看到完整實付',()=>{
  const cards=receiptsOf([book,pen,{...doc,invoice:null,title:'手動交易',amount:110}]);
  assert.equal(cards.length,1);assert.equal(cards[0].amount,95);
  assert.equal(findVouchers(cards,{query:'橡 皮'}).length,1);
  assert.equal(findVouchers(cards,{query:'ab-1234'}).length,1);
  assert.equal(findVouchers(cards,{mode:'photo'}).length,0);
  assert.equal(findVouchers(cards,{mode:'lines'}).length,1);
  assert.deepEqual(ticketLines(cards[0]).map(i=>[i.name,i.n,i.amount,i.full]),[['素描本',2,82,true],['橡皮擦',1,13,true]]);
  assert.equal(receiptsOf([book])[0].amount,82);
  assert.equal(receiptsOf([book,{...pen,account:'bank'}]).length,2);
});
test('同名品項的單價比較隔離不同帳本和幣別，跳過已退、差額、缺價和未核對的項目',()=>{
  const older={...doc,invoice:null,date:'2026-12-18',amount:128.5,items:[{name:' 素描本',amount:128.5,n:2}]};
  const rows=[book,pen,older,...[{amount:110},{currency:'USD'},{bookId:'other'},{secret:true},{type:'in'},
    {items:[{name:'素描本',n:1}]},{id:'returned'}].map(data=>({...older,...data}))];
  const cards=receiptsOf(rows),[first]=ticketLines(cards[0]);
  assert.deepEqual(purchases(cards,first,e=>e.id==='returned').map(p=>p.unit),[41,64.25]);
  assert.equal(purchases(cards,ticketLines(cards[2])[0]).length,0);
  const [l]=ticketLines({records:[{...older,items:[{name:'品項',n:1}]}]});
  assert.equal(l.amount,null);assert.equal(l.full,false);
});

test('日期或發票有無連字號都找得到，匯出兩行只計一次總額，不含憑證、備註或帳戶',()=>{
  const c=receiptsOf([book,pen].map(e=>({...e,receipt:'blob_private',note:'私密備註',account:'account-private'})));
  for(const query of ['AB12345678','ＡＢ－１２３４','202612','2026.12.27','2026/12/27']){
    assert.equal(findVouchers(c,{query}).length,1);
  }
  const rows=voucherTable(c);
  assert.deepEqual(rows.slice(1).map(row=>row.slice(6)),[[95,'素描本',2,82,41,'金額吻合'],['','橡皮擦',1,13,13,'金額吻合']]);
  assert.doesNotMatch(JSON.stringify(rows),/private|私密備註|12345678/);
  assert.equal(voucherTable(c,true)[1][4],doc.invoice);
});
