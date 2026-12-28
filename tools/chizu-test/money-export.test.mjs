import assert from 'node:assert/strict';
import test from 'node:test';
import {ledgerBook} from '../../chizu/modules/ledger/export-sheet.mjs';
import {Book} from '../../chizu/calc/book.mjs';
import {fromXLSX,toXLSX} from '../../chizu/calc/xlsx.mjs';
import {unzip,toText} from '../../chizu/fmt/zip.mjs';

test('帳單和報表的 Excel 保留原始文字，金額和比率仍可計算',()=>{
  const labels=['2026','00123','1234567890123456789','0123.00','1e12','88%','+1','-5','1/4',
    '2026-12-26','12:34',' true ','#N/A',"'起司",'=SUM(1,2)','  =1+1','＝１＋２','+3*4'];
  const cells=[['名稱','金額','比率'],...labels.map(label=>[label,123.45,0.75])];
  const source=ledgerBook([{name:'明細',cells}]);
  const bytes=toXLSX(source);
  const xml=toText(unzip(bytes)['xl/worksheets/sheet1.xml']);
  assert.doesNotMatch(xml,/<f[ >]/);
  const result=new Book(fromXLSX(bytes)).sheet(0);
  for(const [index,label] of labels.entries()){
    const row=index+2;
    assert.equal(result.value('A'+row),label);
    assert.equal(result.value('B'+row),123.45);
    assert.equal(result.value('C'+row),0.75);
  }
});
