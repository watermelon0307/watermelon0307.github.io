import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readInvoiceReport,readInvoiceFile} from '../../chizu/modules/ledger/invoice-file.mjs';
import {receiptGroups} from '../../chizu/modules/ledger/receipt-model.mjs';

const main=(id,amount='315',date='1151201',status='開立',shop='商店')=>
  `M|手機條碼|/ABC1234|${date}|12345675|${shop}|${id}|${amount}|${status}|`;
const detail=(id,amount,title)=>`D|${id}|${amount}|${title}|`;
test('電子發票先收到品項也能對回表頭，保留民國與西元日期，不記載具、卡號',()=>{
  const result=readInvoiceReport('\uFEFF'+[
    '表頭=M|載具名稱|載具號碼|發票日期|商店統編|商店店名|發票號碼|總金額|發票狀態|',
    detail('CD-11112222','215','紙袋'),main('cd11112222'),
    main('EF33334444','NT$ 1,300.00','2027-01-02 18:23','開立','卡片 1111 2222 3333 4444'),
    detail('CD11112222','100','筆記本'),main('AB11223344','８０元','１１３年２月２９日'),
  ].join('\r\n'));
  assert.deepEqual(result.rows.map(r=>[r.invoice,r.date,r.amount,r.items.length]),[
    ['CD11112222','2026-12-01',315,2],['EF33334444','2027-01-02',1300,0],['AB11223344','2024-02-29',80,0]
  ]);
  assert.doesNotMatch(JSON.stringify(result),/ABC1234|3333 4444/);
  assert.equal(result.invalid,0);
});
test('同號資料相同只算一次，重複匯出的品項不加倍，有衝突或作廢不入帳',()=>{
  const x=[main('AB11112222'),detail('AB11112222','315','文具')];
  const {rows,...counts}=readInvoiceReport([
    ...x,...x,main('AB33334444'),main('AB33334444','50'),
    main('CD33334444','50','1151201','已作廢'),main('CD33334444','50'),
    detail('EF11112222','300','未對到主檔'),detail('AB11112222','12,34','金額錯誤'),
    main('AB11113333','12,34'),main('AB11114444','10','1150229'),
    main('AB11115555','-3'),main('AB11116666','0.05'),main('0')
  ].join('\n'));
  assert.deepEqual(counts,{invalid:5,omitted:2,repeated:1,cancelled:1,conflicts:1});
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].items,[{name:'文具',amount:315,n:1}]);
  assert.deepEqual(readInvoiceFile(''),[]);
});
test('大量發票不截斷，未來日期照片保留原本的入帳日',()=>{
  const rows=readInvoiceFile(Array.from({length:901},(_,i)=>main('XY'+String(i).padStart(8,'0'))).join('\n'));
  assert.equal(rows.length,901);
  assert.equal(rows.at(-1).invoice,'XY00000900');
  const {groups}=receiptGroups({rows:[{amount:45,date:'2027-01-03'}]},1,
    {today:'2026-12-26',base:'TWD',guess:()=>''});
  assert.equal(groups[0][0].date,'2027-01-03');
});
