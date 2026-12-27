// CSV／TSV：引號、換行、BOM、編碼、分隔符號、前面有 0 的編號、大檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sheet, decodeText, detectDelimiter, fromCSV, parseDelimited, toCSV, toDelimited } from '../../chizu/calc/sheet.mjs';
import * as plain from '../../chizu/calc/delimited.mjs';

const NOW = '2026-12-24T09:30:00+08:00';
const bytes = (...list) => Uint8Array.from(list);
const open = (input, options) => { const r = fromCSV(input, options); return { ...r, sheet: new Sheet(r.sheets[0], { now: NOW }) }; };

test('帳單和試算表共用分隔文字規則，匯出不執行商家欄位的算式', () => {
  for(const [name,fn] of Object.entries({decodeText,detectDelimiter,parseDelimited,toDelimited})){
    assert.equal(plain[name],fn);
  }
  const rows=[['收款方','用途','金額'],['=1+1','零用錢,\n交通',-125],['00123','「代付」',0]];
  const csv=plain.toDelimited(rows,',',{guard:true});
  assert.deepEqual(plain.parseDelimited('\uFEFF'+csv).rows,[rows[0],["'=1+1",rows[1][1],'-125'],['00123','「代付」','0']]);
});

test('重複的商家、日期與比例只在相同匯入設定內重用，編號欄與金額欄各自判斷', () => {
  const src='編號,金額,日期,商家,折扣\n007,7,12/24,車站,5%\n7,7,12/24,車站,5%';
  for(const year of [2026,2025]){
    const {sheet}=open(src,{year});
    assert.deepEqual(sheet.values('A2:E3'),['007','7'].map(id=>[id,7,`${year}-12-24`,'車站',0.05]));
    assert.equal(sheet.display('E3'),'5%');
  }
  assert.deepEqual(open(src,{text:true}).sheet.values('B3:E3'),[['7','12/24','車站','5%']]);
});

test('解析：引號、引號裡的換行與逗號、各種換行、沒收尾的引號', () => {
  assert.deepEqual(parseDelimited('a,"b,1","他說""好"""\r\n"兩\n行",,x\r\n').rows, [['a', 'b,1', '他說"好"'], ['兩\n行', '', 'x']]);
  assert.deepEqual(parseDelimited('a,b\rc,d\n\ne,f').rows, [['a', 'b'], ['c', 'd'], [''], ['e', 'f']]);
  assert.deepEqual(parseDelimited('a,b"c,d\n5\'10",x', { delimiter: ',' }).rows, [['a', 'b"c', 'd'], ['5\'10"', 'x']]); // 引號不在開頭就是普通字
  assert.deepEqual(parseDelimited('"a"x,b').rows, [['ax', 'b']]);
  const broken = parseDelimited('a,"沒收尾\nb,c');
  assert.equal(broken.broken, 1); // 幾個欄位的引號沒關好
  assert.deepEqual(broken.rows, [['a', '"沒收尾'], ['b', 'c']]);
  assert.deepEqual(parseDelimited('').rows, []);
  assert.deepEqual(parseDelimited('a,b\n"",""\n,\n').rows, [['a', 'b']]); // 最後的空白列去掉
});

test('自動偵測分隔符號', () => {
  for (const [text, want] of [['a,b,c\n1,2,3', ','], ['a\tb\n1\t2', '\t'], ['a;b;c\n1,5;2;3', ';'], ['a|b|c\n1|2|3', '|'], ['名稱,"說明;很長;的"\n米,"好;吃"', ','], ['只有一欄\n蘋果', ','], ['sep=;\na;b', ';'], ['日期\t金額\n2026/12/24\t1,200\n2026/12/25\t3,400', '\t'], ['a;b\n"x,y,z";1\n"p,q,r";2', ';']]) assert.equal(detectDelimiter(text), want, JSON.stringify(text));
});

test('編碼：UTF-8、BOM、UTF-16、Big5', () => {
  assert.deepEqual(decodeText(bytes(0xef, 0xbb, 0xbf, 0xe7, 0xb1, 0xb3)), { text: '米', encoding: 'utf-8' });
  assert.equal(decodeText(new TextEncoder().encode('品項,金額')).text, '品項,金額');
  assert.equal(decodeText(bytes(0xff, 0xfe, 0x73, 0x7c)).text, '米'); // UTF-16LE
  const big5 = decodeText(bytes(0xab, 0x7e, 0xb6, 0xb5, 0x2c, 0xaa, 0xf7, 0xc3, 0x42)); // 舊版 Excel 存出來的「品項,金額」
  assert.deepEqual([big5.text, big5.encoding], ['品項,金額', 'big5']);
});

test('匯入：數字、日期、編號、像算式的文字', () => {
  const { sheet: s, warnings } = open('﻿編號,品項,金額,日期,比例,備註\r\n001,米,"1,200",2026/12/24,5%,=1+1\r\n002,麵,NT$60,2026-12-25,12.5%,-\r\n010,"多行\n備註",-3.5,,,+886912345678\r\n', { name: '帳目' });
  assert.deepEqual(s.values('A2:D4'), [['001', '米', 1200, '2026-12-24'], ['002', '麵', 60, '2026-12-25'], ['010', '多行\n備註', -3.5, null]]);
  assert.deepEqual([s.display('C2'), s.display('E2'), s.value('E2'), s.display('E3')], ['1,200', '5%', 0.05, '12.5%']);
  assert.deepEqual([s.value('F2'), s.value('F3'), s.value('F4')], [2, '-', '+886912345678']); // 等號開頭跟 Excel 一樣當算式；電話不會變成數字
  assert.equal(s.name, '帳目');
  assert.deepEqual(warnings, []);
  assert.deepEqual(open('a,b\n1,2', { text: true }).sheet.values('A1:B2'), [['a', 'b'], ['1', '2']]);
  assert.equal(open('a\n=1+1', { text: true }).sheet.value('A2'), '=1+1');
  assert.equal(open('a\n="00123"').sheet.value('A2'), '00123');
  assert.equal(open('a\n=這不是算式').sheet.error('A2')?.code ?? null, '#NAME?');
  assert.match(open('a,b\n"沒收尾,1').warnings.join(), /引號/);
  assert.deepEqual(open('a\tb\n1\t2').delimiter, '\t');
  assert.deepEqual(open('').sheet.used, { rows: 0, cols: 0 });
});

test('匯出：要加引號的才加、BOM、範圍、只輸出看得到的、防算式注入', () => {
  const s = new Sheet({ cells: { A1: '品項', B1: '金額', A2: '米, 5 公斤', B2: 1200, A3: '他說"好"', B3: '=B2*2', A4: ' 有空白 ', B4: '2026-12-24', A5: "'=危險()", B5: 0.05 } }, { now: NOW });
  s.format('B2:B3', { num: '#,##0' }).format('B5', { num: '0%' });
  assert.equal(toCSV(s), '\ufeff品項,金額\r\n"米, 5 公斤","1,200"\r\n"他說""好""","2,400"\r\n" 有空白 ",2026/12/24\r\n=危險(),5%\r\n');
  assert.equal(toCSV(s, { as: 'value', bom: false, range: 'B2:B4', newline: '\n' }), '1200\n2400\n2026-12-24\n');
  assert.equal(toCSV(s, { delimiter: '\t', bom: false, range: 'A2:B2' }), '米, 5 公斤\t1,200\r\n');
  assert.equal(toCSV(s, { guard: true, bom: false, range: 'A5:B5' }), "'=危險(),5%\r\n");
  s.setFilter('A1:B5'); s.filterBy('A', { op: 'contains', value: '米' });
  assert.equal(toCSV(s, { visible: true, bom: false }), '品項,金額\r\n"米, 5 公斤","1,200"\r\n');
});

test('來回：匯出再匯入，內容一樣', () => {
  const texts = ['a', 'b"c', 'd,e', 'f\ng', ' h ', '', '中文', '001', "'x", '=1', '\t', 'x\r\ny', '"', '""', '1e5x'];
  const rows = Array.from({ length: 60 }, (_, r) => Array.from({ length: 5 }, (_, c) => texts[(r * 7 + c * 3 + r * c) % texts.length]));
  for (const delimiter of [',', '\t', ';', '|']) assert.deepEqual(parseDelimited(toDelimited(rows, delimiter), { delimiter }).rows, rows, JSON.stringify(delimiter));
});

test('大檔：十萬列在幾秒內讀完、寫完', () => {
  const line = Array.from({ length: 100000 }, (_, i) => `${i},"品項 ${i % 97}, 大",${(i * 1.25).toFixed(2)},2026-12-${String(i % 28 + 1).padStart(2, '0')}`).join('\r\n');
  const t = performance.now(), { sheets } = fromCSV(line), read = performance.now() - t;
  const s = new Sheet(sheets[0], { now: NOW }), t2 = performance.now(), out = toCSV(s, { bom: false, as: 'value' }), write = performance.now() - t2;
  assert.deepEqual([s.value('A100000'), s.value('B100000'), s.value('C100000')], [99999, `品項 ${99999 % 97}, 大`, 124998.75]);
  assert.equal(out.split('\r\n').length, 100001);
  assert.ok(read < 5000 && write < 5000, `讀 ${Math.round(read)} 毫秒、寫 ${Math.round(write)} 毫秒`);
});
