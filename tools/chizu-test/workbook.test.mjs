import test from 'node:test';
import assert from 'node:assert/strict';
import {Book,toXLSX} from '../../chizu/calc/sheet.mjs';
import {fflate} from '../../chizu/calc/xlsx-read.mjs';
import {statement} from '../../chizu/modules/ledger/statements.mjs';
import {readUsageFile} from '../../chizu/modules/ledger/usage-model.mjs';
import {workbookPages} from '../../chizu/modules/ledger/workbook.mjs';

const headers={A1:'交易日期',B1:'商家',C1:'金額',D1:'交易編號',E1:'備註'};
const december={name:'十二月',cells:{...headers,A2:'2026-12-08',B2:'甜點,工房',C2:'=90+60',D2:'003780',E2:'第一行\n第二行'}};
const november={name:'十一月',cells:{...headers,A2:'2026-11-09',B2:'車站',C2:60,D2:'001206'}};
const hidden={name:'不公開',hidden:true,cells:{...headers,A2:'2026-11-05',B2:'私人',C2:300}};
const file=(...sheets)=>new File([toXLSX(new Book({sheets},{now:'2026-12-27T08:00:00+08:00'}))],'帳單.xlsx');

test('多張交易工作表只處理指定的一張，保留商家、換行、前置零及顯示的公式結果',async()=>{
  const book=file(november,hidden,december);
  await assert.rejects(statement(book),/有多張交易工作表/);
  const rows=await statement(book,{choose:pages=>{
    assert.deepEqual(pages.map(p=>p.name),['十一月','十二月']);
    return pages[1].read();
  }});
  assert.deepEqual(rows,[Object.values(headers),['2026/12/8','甜點,工房','150','003780','第一行\n第二行']]);
  assert.equal(await statement(book,{choose:()=>null}),null);
});

test('單張可見帳單直接預覽，隱藏工作表、列和欄都不進入欄位對應',async()=>{
  const show={...december,cells:{...december.cells,A3:'2026-12-09',B3:'不應匯入',C3:180}};
  const b=new Book({sheets:[show,hidden]});
  b.sheets[0].hide('3:3').hide('D:D');
  const rows=await statement(new File([toXLSX(b)],'選取.xlsx'),{choose:()=>assert.fail('不應顯示選單')});
  assert.deepEqual(rows,[['交易日期','商家','金額','備註'],['2026/12/8','甜點,工房','150','第一行\n第二行']]);
  assert.doesNotMatch(JSON.stringify(rows),/不公開|不應匯入|003780|私人/);
});

test('選擇以前不整理交易。只保留有資料的欄位及來源列號，空白表可改選',async()=>{
  const book=file({name:'封面',cells:{}},{name:'明細',cells:{A1:'日期',AJ1:'金額',A6000:'2026-12-23',AJ6000:20}});
  const called=[];
  const pages=workbookPages(new Uint8Array(await book.arrayBuffer()),(rows,lines)=>{called.push(lines);return rows;});
  assert.deepEqual(called,[]);
  assert.deepEqual(pages[1].read(),[['日期','金額'],['2026/12/23','20']]);
  assert.deepEqual(called,[[1,6000]]);
  assert.deepEqual(pages[0].read(),[]);
});

test('沒有互動畫面時可辨識包含說明頁的唯一帳單，不替使用者選擇無法判斷的頁面',async()=>{
  const intro={name:'說明',cells:{A1:'請核對交易'}};
  const rows=await statement(file(intro,november));
  assert.equal(rows[1][1],'車站');
  await assert.rejects(statement(file(intro,{name:'附註',cells:{}})),/選擇要匯入/);
  assert.throws(()=>file(hidden),/可見的工作表/);
  const parts=fflate.unzipSync(new Uint8Array(await file(november).arrayBuffer()));
  const path='xl/workbook.xml';
  parts[path]=new TextEncoder().encode(new TextDecoder().decode(parts[path]).replace('<sheet ','<sheet state="veryHidden" '));
  await assert.rejects(statement(new File([fflate.zipSync(parts)],'隱藏.xlsx')),/可見的工作表/);
});

test('第一張隱藏時，匯出和重新開啟都指向第一張可見的工作表',async()=>{
  const bytes=new Uint8Array(await file(hidden,december).arrayBuffer());
  const parts=fflate.unzipSync(bytes),xml=path=>new TextDecoder().decode(parts[path]);
  assert.match(xml('xl/workbook.xml'),/activeTab="1"/);
  assert.doesNotMatch(xml('xl/worksheets/sheet1.xml'),/tabSelected="1"/);
  assert.match(xml('xl/worksheets/sheet2.xml'),/tabSelected="1"/);
  assert.deepEqual(workbookPages(bytes,rows=>rows).map(p=>p.name),['十二月']);
});

test('多工作表的專案用量按原始 Excel 列號顯示錯誤與重複，不會混入未選取的資料',async()=>{
  const page={name:'用量',cells:{A1:'日期',B1:'模型',C1:'輸入 Token',D1:'輸出 Token',
    A4:'2026-12-20',B4:'小模型',C4:200,D4:70,
    A6:'日期不明',B6:'小模型',C6:200,D6:70,
    A8:'2026-12-20',B8:'小模型',C8:200,D8:70}};
  const book=file(hidden,november,page);
  await assert.rejects(readUsageFile(book),/一張可見/);
  assert.equal(await readUsageFile(book,{choose:()=>null}),null);
  const report=await readUsageFile(book,{choose:pages=>pages[1].read()});
  assert.equal(report.repeats,1);
  assert.deepEqual(report.rows.map(r=>[r.line,r.model,r.input,r.output]),[[4,'小模型',200,70],[8,'小模型',200,70]]);
  assert.deepEqual(report.errors.map(r=>r.line),[6]);
});

test('合併後才配對跨月退款，保留原支出、略過已取消交易，不納入隱藏頁',async()=>{
  const head={A1:'日期',B1:'名稱',C1:'收支',D1:'金額',E1:'交易編號',F1:'原交易編號',G1:'交易狀態'};
  const old={name:'消費',cells:{...head,A2:'2026-11-29',B2:'背包',C2:'支出',D2:350,E2:'A01',G2:'已退款'}};
  const now={name:'退款',cells:{...head,A2:'2026-12-02',B2:'背包退款',C2:'退款',D2:350,E2:'R01',F2:'A01',
    A3:'2026-12-05',B3:'鞋子',C3:'支出',D3:170,E3:'A02',G3:'取消'}};
  const rows=await statement(file(old,hidden,now),{choose:(pages,combine)=>combine(pages)});
  assert.deepEqual(rows.map(r=>r[4]),['交易編號','A01','R01']);
  assert.deepEqual(rows.slice(1).map(r=>r.excelSource),['消費 第 2 列','退款 第 2 列']);
  assert.equal(rows.skipped,1);
});

test('預覽用的工作表名遮蔽卡號，使用原列號且不寫入 JSON，重選時不重複加上幣別',async()=>{
  const sheet={name:'帳戶 1234567812345678',cells:{A1:'日期',B1:'交易對方',C1:'金額',D1:'付款方式',A9:'2026-11-26',B9:'文具店',C9:152,D9:'零錢'}};
  const pagesFile=file({name:'封面',cells:{}},sheet);
  const batch=await statement(pagesFile,{choose:pages=>{
    assert.doesNotMatch(pages[1].name,/12345678/);
    assert.equal(pages[1].read()[1].length,5);
    return pages[1].read();
  }});
  assert.equal(batch[1].length,5);
  assert.match(batch[1].excelSource,/帳戶 .* 第 9 列/);
  assert.doesNotMatch(batch[1].excelSource,/12345678/);
  assert.doesNotMatch(JSON.stringify(batch),/帳戶|excelSource/);
});

test('不同工作表不靠欄位位置猜測格式，沒有標題或順序不一致就停止合併',async()=>{
  const combine=(pages,merge)=>merge(pages);
  const swapped={name:'其他',cells:{...december.cells,B1:'金額',C1:'商家'}};
  await assert.rejects(statement(file(november,swapped),{choose:combine}),/順序不同/);
  await assert.rejects(statement(file(november,{name:'說明',cells:{A1:'使用說明'}}),{choose:combine}),/合併前/);
  const rows=await statement(file(november,december),{choose:combine});
  assert.deepEqual(rows.map(r=>r[1]),['商家','車站','甜點,工房']);
});
