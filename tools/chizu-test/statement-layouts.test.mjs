import test from 'node:test';
import assert from 'node:assert/strict';
import { ofx,qif,mt940 } from '../../chizu/modules/ledger/bank-files.mjs';
import { statement,table } from '../../chizu/modules/ledger/statements.mjs';
import { mapFields,numIn,dateIn } from '../../chizu/modules/ledger/columns.mjs';
import { layouts,layoutOf } from '../../chizu/modules/ledger/layouts.mjs';
import { matchRefunds,undoable } from '../../chizu/modules/ledger/link-refunds.mjs';

test('相容匯出欄位以欄名配對，順序可以調換，雙欄收支不被總額欄搶走',()=>{
  assert.ok(layouts.length>=50);
  const seen=new Set();
  for(const t of layouts){
    const fields=Object.entries(t.match).reverse();
    const names=fields.map(([,n])=>[].concat(n)[0]);
    const sig=names.slice().sort().join('|');
    assert.ok(!seen.has(sig),t.label);seen.add(sig);
    const head=['說明欄',...names,'帳戶總餘額'];
    const preset=layoutOf(head);
    assert.equal(preset?.label,t.label,t.label);
    const m=mapFields(head);
    for(const [i,[k]] of fields.entries())assert.equal(m[k],i+1,t.label+' '+k);
    const used=Object.values(m).filter(n=>n>=0);
    assert.equal(new Set(used).size,used.length,t.label);
    if(t.match.debit)assert.equal(m.amount,-1);
  }
  assert.equal(layoutOf(['日期','收款金額','對方']),null);
});
test('OFX 1 與 2、QFX，讀取交易編號但不帶入帳號',()=>{
  const old=ofx('OFXHEADER:100\n<OFX><STMTRS><CURDEF>USD\n<ACCTID>00000044<BANKTRANLIST><STMTTRN><DTPOSTED>20261226100000.000[-8:PST]<TRNAMT>-13.25<FITID>B44<NAME>School &amp; paper</STMTTRN></BANKTRANLIST></STMTRS></OFX>');
  assert.deepEqual(old[1].slice(0,6),['2026-12-26 10:00','School & paper','-13.25','USD','支出','B44']);
  assert.ok(!JSON.stringify(old).includes('00000044'));
  const xml=ofx('<?xml version="1.0"?><OFX><CCSTMTRS><CURDEF>JPY</CURDEF><STMTTRN><TRNTYPE>REFUND</TRNTYPE><DTPOSTED>20261105</DTPOSTED><TRNAMT>550</TRNAMT><NAME>電器</NAME></STMTTRN></CCSTMTRS></OFX>');
  assert.deepEqual(xml[1].slice(0,5),['2026-11-05','電器','550','JPY','退款']);
  assert.throws(()=>ofx('<STMTTRN><CORRECTACTION>DELETE'),/更正/);
});
test('QIF 略過非帳單段落，分攤不會重複入帳',()=>{
  const out=qif("!Account\nNname\n^\n!Type:Bank\nD12/26'26\nT-1,050.20\nP書局\nSone\n$-550.00\nStwo\n$-500.20\n^\nD12/27/2026\nT530\nL[帳戶]\n^\n");
  assert.equal(out.length,3);assert.equal(out[2][4],'轉帳');
  assert.equal(numIn(out[1][2]),-1050.2);assert.equal(dateIn(out[1][0],out.profile.order),'2026-12-26');
});
test('MT940 多帳戶區塊、借貸、沖銷及非標準列',()=>{
  const out=mt940(':20:DAY\n:60F:C261201EUR0,00\n:61:2612261226D90,50NTRFNONREF//T1\n:86:文具店\n:61:261227RD24,00NTRFNONREF\n:20:NEXT\n:60M:C261228USD0,\n:61:261228C100,00NTRFPAY\n');
  assert.deepEqual(out[1].slice(0,6),['20261226','文具店','90.50','EUR','支出','T1']);
  assert.equal(out[2][4],'退款');assert.equal(out[3][3],'USD');assert.throws(()=>mt940(':61:AB'));
});
test('JSONL、UTF-16、外文銀行檔、千分位與訂單狀態',async()=>{
  const out=await statement(new File(['{"title":"1","date":"2026/12/24","amount":12}\n{"title":"2","date":"2026/12/25","amount":22}'],'orders.ndjson'));
  assert.equal(out.length,3);
  const text='\uFEFF交易日\t取引先\t出金金額（円）\t入金金額（円）\t取引番号\n2026/12/26\t公車\t290\t\tA1'.replace('交易日','取引日');
  const jp=await statement(new File([Buffer.from(text,'utf16le')],'paypay.tsv'));
  assert.equal(jp.profile.currency,'JPY');assert.equal(mapFields(jp[0]).debit,2);
  assert.equal(numIn("1'230.30-"),-1230.3);assert.equal(numIn("4'7"),null);
  const t=table([['Date','Description','Debit','Credit','Status'],['2026/12/26','A',10,'','pending'],['2026/12/27','B',8,'','completed']]);
  assert.equal(t.length,2);assert.equal(t.skipped,1);
});
test('只連到唯一的原交易，超退要核對，同批退款可撤銷，手帳和其他批次退款保留',()=>{
  const item={id:'A',type:'out',reference:'OLD',amount:100,date:'2026-12-12',currency:'TWD',batchId:'batch1',version:1};
  const back={id:'B',type:'in',refundOf:'external',originalRef:'OLD',amount:60,date:'2026-12-19',currency:'TWD',version:1,batchId:'batch1'};
  const next={...back,id:'C'};
  const result=matchRefunds([back,item,next]);assert.equal(result.linked.get(back),item);assert.ok(result.over.has(next));
  assert.equal(matchRefunds([back],[item,{...item,id:'D'}]).linked.size,0);
  for(const change of [{bookId:'A'},{currency:'USD'},{date:'2026-12-01'}])assert.equal(matchRefunds([{...back,...change}],[item]).linked.size,0);
  const matched={...back,refundOf:item.id};
  const manual=matchRefunds([matched,next],[item]);
  assert.equal(manual.linked.get(matched),item);
  assert.ok(manual.over.has(next));
  assert.equal(matchRefunds([{...matched,bookId:'B'}],[item]).linked.size,0);
  assert.equal(matchRefunds([matched],[item,{...matched,id:'X'}]).over.size,1);
  assert.ok(undoable([item,matched])(item));
  assert.ok(!undoable([item,{...matched,batchId:'batch2'}])(item));
  assert.ok(!undoable([item,matched],[],[{stories:[{id:item.id}]}])(item));
  assert.ok(!undoable([item],[{expenseId:item.id}])(item));
});
