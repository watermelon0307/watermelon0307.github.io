// XLSX：讀 openpyxl 與 LibreOffice 真的存出來的檔案、存了再讀回來都一樣、壞掉的檔案有白話訊息。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Book, ImportError, Sheet, fromXLSX, toXLSX } from '../../chizu/calc/sheet.mjs';
import { fflate } from '../../chizu/calc/xlsx-read.mjs';
import { parseXml } from '../../chizu/calc/xml.mjs';

const NOW = '2026-12-24T09:30:00+08:00';
const book = (data) => new Book(data, { now: NOW });
const unzip = (bytes) => Object.fromEntries(Object.entries(fflate.unzipSync(bytes)).map(([k, v]) => [k, new TextDecoder().decode(v)]));
const pack = (files) => fflate.zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new TextEncoder().encode(v)])));
/** 只有一張工作表的最小檔案；body 是 <worksheet> 裡的內容。 */
const minimal = (body, more = {}) => pack({
  '_rels/.rels': '<Relationships><Relationship Id="r1" Type="x/officeDocument" Target="/xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="S" sheetId="1" r:id="r1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Type="x/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="x/styles" Target="styles.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet xmlns:r="r">${body}</worksheet>`, ...more
});

for (const [who, sheetName] of [['openpyxl', "'第二張'"], ['LibreOffice', '第二張']]) test(`讀 ${who} 存的檔案：內容、算式、日期、樣式、設定`, () => {
  const data = fromXLSX(Uint8Array.from(Buffer.from(sample(who), 'base64'))), b = book(data), [s, t, hidden] = b.sheets;
  assert.deepEqual([b.sheets.map((x) => x.name), hidden.hidden, t.color, data.warnings], [['帳目', '第二張', '藏起來'], true, '#336699', []]);
  assert.deepEqual(s.values('A1:F4'), [['品項', '數量', '單價', '小計', '日期', '比例'], ['蘋果 & <梨>', 3, 25.5, 76.5, '2026-12-24', 0.05], ['多行\n文字', 10, 1200, 12000, '2026-12-25T15:30:00', 0.125], [' 前後空白 ', -2, 0.1, -0.2, '08:30', null]]);
  assert.deepEqual(s.texts('C2:F4'), [['NT$25.50', '76.5', '2026/12/24', '5.0%'], ['NT$1,200.00', '12000', '2026-12-25 15:30', '12.5%'], ['NT$0.10', '-0.2', '08:30', '']]);
  assert.deepEqual(s.values('A6:A10').flat(), [true, '#DIV/0!', '001', '25.5元', 49]); // 布林、錯誤、文字編號、查找、跨表加名稱
  assert.deepEqual([s.get('D2'), s.get('D5'), s.get('A10'), b.toJSON().names], ['=B2*C2', '=SUM(D2:D4)', `=${sheetName}!A1*稅率`, { 稅率: `=${sheetName}!$A$1` }]);
  const { font, ...head } = s.style('A1');
  assert.deepEqual(head, { b: 1, color: '#9C0006', bg: '#FFC7CE', align: 'center', valign: 'middle', wrap: 1, border: { b: 'thin #00FF00' } });
  const j = s.toJSON();
  assert.deepEqual([j.merges, j.freeze, j.hide, j.widths, j.heights, j.notes, j.links], [['B7:D8'], { rows: 1, cols: 1 }, { cols: ['C'] }, { A: 210 }, { 1: 44 }, { A1: '這是註解' }, { A2: 'https://example.com/a?b=1&c=2' }]);
  assert.deepEqual(j.cond, [{ range: 'B2:B4', op: '<', value: 0, style: { color: '#FF0000' } }, { range: 'C2:C4', op: 'scale', points: [{ at: 'min', color: '#FFFFFF' }, { at: 'max', color: '#63BE7B' }] }, { range: 'A2:A4', op: 'formula', formula: '=$B2>5', style: { bg: '#FFFF00' } }]);
  assert.deepEqual(j.rules, [{ range: 'F5:F9', type: 'list', values: ['開', '關'], soft: true }, { range: 'B2:B4', type: 'integer', op: 'between', value: 1, value2: 99, message: '填 1 到 99', soft: true, blank: false }]);
  assert.deepEqual([j.filter, [1, 2, 3].map((r) => s.isHidden(r))], [{ range: 'A1:F4', cols: { B: { show: ['3', '10'] } } }, [false, false, true]]);
  s.set('B2', 4); // 讀進來之後是活的
  assert.deepEqual([s.value('D2'), s.value('D5')], [102, 12101.8]);
});

const full = () => {
  const b = book({ sheets: [{ name: '家計簿' }, { name: "O'Brien 表" }, { name: '藏起來', hidden: true, color: '#336699' }] }), [s, t] = b.sheets;
  s.setMany('A1', [['日期', '項目', '分類', '金額', '占比', '備註'], ['2026/12/1', '早餐', '餐飲', 'NT$65', '=D2/SUM($D$2:$D$6)', '好吃 & <便宜> "讚"'], ['2026/12/2', '捷運', '交通', 40, '=D3/SUM($D$2:$D$6)', ' 前後空白 '], ['2026/12/3', '晚餐', '餐飲', '1,280', '=D4/SUM($D$2:$D$6)', '兩行\n文字'], ['2026/12/4', '電影', '娛樂', 330, '=D5/SUM($D$2:$D$6)', "'=不是算式"], ['2026/12/5 15:30', '房租', '居住', 12000.5, '=D6/SUM($D$2:$D$6)', "'0912345678"]]);
  s.set('A8', '15:30').set('A9', '25:30').set('A10', 'TRUE').set('A11', '=1/0').set('A12', '=A2+7').set('A13', "'2026/12/24").set('A14', '1900-01-02').set('A15', '1900-01-01').set('A16', '1900-03-01');
  s.set('H1', '=UNIQUE(C2:C6)').set('I1', '=SUMIF($C$2:$C$6,H1#,$D$2:$D$6)').set('J1', '=XLOOKUP("晚餐",B2:B6,D2:D6,"沒有")').set('J2', '=LET(x,D2,y,D3,x+y)').set('J3', "=SUM('O''Brien 表'!A1:A3)*2").set('J4', '=SUM(D2:D3*2)').set('J5', '=TEXTJOIN("、",TRUE,B2:B4)').set('J7', '=稅率*100').set('J8', '=10 % 3').set('J9', '=D2>1 and not D3>50').set('J11', '=SUM(D2:D6)').set('J13', '=-2^2').set('J15', '=2-(3-1)').set('J16', '="他說""好"""&"_xlfn.啊"').set('K1', '=MAP(D2:D4,LAMBDA(v,v*2))').set('K5', '=STDEV.S(D2:D6)');
  t.setMany('A1', [[1, 'x'], [2, 'y'], [3, 'z']]);
  b.setName('稅率', "='O''Brien 表'!$A$2");
  s.format('A1:F1', { b: true, bg: '#FFF4CC', align: 'center', border: { b: 'medium #888888' } }).format('E2:E6', { num: '0.0%' }).format('F4', { wrap: true, i: true, color: '#C0392B', size: 14, font: 'Arial', align: 'left', indent: 2 }).format('B:B', { bg: '#EEF6FF' }).format('7:7', { b: true, u: true, s: true });
  s.merge('A20:C21');
  s.freeze(1, 2).setWidth('F', 200).setHeight('1', 40).hide('G').hide('30:31').setLink('B5', 'https://example.com/?a=1&b=2').setLink('B6', "#'O''Brien 表'!A1").setNote('B2', '第一行\n第二行 <3');
  return b;
};
test('依工作表指定單頁寬和重印表頭，保留篩選、頁籤色與預設匯出', () => {
  const b = full();
  b.sheet(1).setFilter('A1:B3');
  const plain = unzip(toXLSX(b));
  const bytes = toXLSX(b, { printSheets: [null, { landscape: true, repeatHeader: true }, {}] });
  const files = unzip(bytes), sheet = i => files['xl/worksheets/sheet' + i + '.xml'];
  assert.equal(sheet(1), plain['xl/worksheets/sheet1.xml']);
  assert.doesNotMatch(plain['xl/workbook.xml'], /Print_Titles/);
  assert.match(files['xl/workbook.xml'], /_xlnm\._FilterDatabase/);
  assert.match(files['xl/workbook.xml'], /name="_xlnm\.Print_Titles" localSheetId="1">'O''Brien 表'!\$1:\$1<\/definedName>/);
  assert.equal(files['xl/workbook.xml'].match(/Print_Titles/g).length, 1);
  assert.match(sheet(2), /<pageSetUpPr fitToPage="1"\/>/);
  assert.match(sheet(2), /<pageMargins [^>]*\/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"\/>/);
  assert.match(sheet(3), /<sheetPr><tabColor rgb="FF336699"\/><pageSetUpPr fitToPage="1"\/><\/sheetPr>/);
  assert.match(sheet(3), /orientation="portrait" fitToWidth="1" fitToHeight="0"/);
  assert.deepEqual(fromXLSX(bytes), fromXLSX(toXLSX(b)));
});
test('存成 xlsx 再讀回來：每一格的值和畫面都一樣，設定也都在', () => {
  const a = full(), b = book(fromXLSX(toXLSX(a)));
  for (const s of a.sheets) { const t = b.find(s.name); assert.deepEqual([t.values('A1:M22'), t.texts('A1:M22'), t.hidden, t.color], [s.values('A1:M22'), s.texts('A1:M22'), s.hidden, s.color]); }
  const x = a.sheets[0], y = b.sheets[0], p = x.toJSON(), q = y.toJSON();
  for (const k of ['widths', 'heights', 'merges', 'freeze', 'hide', 'links', 'notes']) assert.deepEqual(q[k], p[k], k);
  for (const ref of ['A1', 'B1', 'F1', 'E3', 'F4', 'B7', 'D7', 'B40']) assert.deepEqual(y.style(ref), x.style(ref), ref);
  assert.deepEqual([y.get('F5'), y.get('F6'), y.get('A13'), y.get('H1'), y.get('J3'), y.get('J8'), y.get('J16')], ["'=不是算式", '0912345678', '2026/12/24', '=UNIQUE(C2:C6)', "=SUM('O''Brien 表'!A1:A3)*2", '=MOD(10,3)', '="他說""好"""&"_xlfn.啊"']);
  assert.deepEqual(b.toJSON().names, a.toJSON().names);
});

test('條件格式、驗證、篩選存了再讀', () => {
  const s = new Sheet({ cells: { A1: '品項', B1: '金額', C1: '日期', A2: '#蘋果', B2: 5, C2: '2026-12-24', A3: 'a*b', B3: 50, C3: '2026-12-01', A4: '梨', B4: 500, C4: '2025-01-01' } }, { now: NOW }), red = { color: '#FF0000' };
  const cond = [{ op: 'contains', value: '#' }, { op: 'notContains', value: '*' }, { op: 'starts', value: 'a*' }, { op: 'ends', value: '"' }, { op: 'between', value: 1, value2: 9, stop: true }, { op: '>=', value: '=$B$2' }, { op: 'formula', formula: '=$B2>10' }, { op: 'blank' }, { op: 'notError' }, { op: 'duplicate' }, { op: 'top', value: 10, percent: true }, { op: 'below' }, { op: 'date', value: 'thisMonth' }];
  for (const rule of cond) s.addCondition('A2:C4', { ...rule, style: red });
  s.addCondition('B2:B4', { op: 'bar', color: '#7AA7F0', min: 0, only: true }).addCondition('B2:B4', { op: 'icons', set: '4lights', at: ['25%', '50%', 80], reverse: true }).addCondition('B2:B4', { op: 'scale', points: [{ at: 'min', color: '#FFFFFF' }, { at: 'p50', color: '#FFEB84' }, { at: 100, color: '#63BE7B' }] });
  const rules = [['A2:A9', { type: 'list', values: ['開', '關'], message: '選一個' }], ['B2:B9', { type: 'number', op: '>=', value: 0 }], ['C2:C9', { type: 'date', op: 'between', value: '2026-01-01', value2: '=TODAY()', soft: true }], ['D2', { type: 'time', op: '<', value: '12:30' }], ['D3', { type: 'length', op: '<=', value: 10, blank: false }], ['D4', { type: 'formula', formula: '=LEN(D4)<5' }], ['D5', { type: 'list', source: '=$A$2:$A$4', arrow: false }], ['D6', { type: 'checkbox' }]];
  for (const [range, rule] of rules) s.setRule(range, rule);
  const back = new Sheet(fromXLSX(toXLSX(s)).sheets[0], { now: NOW });
  assert.deepEqual(back.conditions().slice(3), s.conditions().slice(3));
  assert.deepEqual(back.conditions()[0].points, s.conditions()[0].points);
  assert.deepEqual([back.conditions()[1].at, back.conditions()[1].reverse, back.conditions()[2].min, back.conditions()[2].only], [['25%', '50%', 80], true, 0, true]);
  assert.deepEqual(back.ruleList(), s.ruleList());
  for (const ref of ['A2', 'A3', 'A4', 'B2', 'B4', 'C2', 'C3', 'C4']) assert.deepEqual([back.look(ref).color, back.look(ref).bg], [s.look(ref).color, s.look(ref).bg], ref);
});

test('篩選：每一種條件存了再讀，看得到的列都一樣', () => {
  const cells = { A1: '品項', B1: '日期', C1: '金額', A2: 'a*b', B2: '2026-12-24T15:30', C2: 5, A3: '蘋果?', B3: '2026-11-02T10:00', C3: 50, A4: '~波浪', B4: '2025-12-31', C4: 500, A5: '#重要', B5: null, C5: 7 };
  const seen = (s) => [1, 2, 3, 4].filter((r) => !s.isHidden(r)).map((r) => r + 1).join();
  for (const [col, how, want] of [['A', { op: 'contains', value: '*' }, '2'], ['A', { op: 'notContains', value: '?' }, '2,4,5'], ['A', { op: 'starts', value: '~' }, '4'], ['A', { op: 'ends', value: '?' }, '3'], ['A', { op: '=', value: 'a*b' }, '2'], ['A', { show: ['#重要', 'a*b'] }, '2,5'], ['A', { hide: ['#重要'] }, '2,3,4'], ['B', { show: ['2025/12/31', ''] }, '4,5'], ['B', { op: 'between', value: '2026-01-01', value2: '2026-12-24' }, '2,3'], ['B', { op: 'date', value: 'thisMonth' }, '2'], ['B', { op: 'date', value: 'past' }, '3,4'], ['B', { op: 'notBlank' }, '2,3,4'], ['B', { any: [{ op: '=', value: '2025-12-31' }, { op: 'blank' }] }, '4,5'], ['C', { all: [{ op: '>', value: 5 }, { op: '<', value: 500 }] }, '3,5'], ['C', { top: 2 }, '3,4'], ['C', { bottom: 50, percent: true }, '2,5']]) {
    const s = new Sheet({ cells }, { now: NOW });
    s.setFilter('A1:C5').filterBy(col, how);
    assert.equal(seen(s), want, JSON.stringify(how));
    assert.equal(seen(new Sheet(fromXLSX(toXLSX(s)).sheets[0], { now: NOW })), want, `存檔後 ${JSON.stringify(how)}`);
  }
});

test('檔案裡的細節：是非屬性的各種寫法、共用算式、日期勾選篩選、1904 日期、注音', () => {
  const read = (body, more) => { const d = fromXLSX(minimal(body, more)); return { d, s: new Sheet(d.sheets[0], { now: NOW }), j: d.sheets[0] }; };
  const { s, j } = read(`<sheetPr/><sheetViews><sheetView><pane ySplit="2" topLeftCell="A3" state="frozenSplit"/></sheetView></sheetViews><cols><col min="1" max="1" width="20" customWidth="false" hidden="0"/><col min="2" max="2" width="20" customWidth="true"/><col min="3" max="16384" width="9" hidden="true"/></cols>
    <sheetData><row r="1" ht="30" customHeight="false"><c r="A1" t="inlineStr"><is><t>日期</t><rPh sb="0" eb="1"><t>ㄖˋ</t></rPh></is></c><c t="str"><v>名_x000D_稱</v></c></row>
    <row r="2" ht="30" customHeight="1" hidden="false"><c r="A2" s="1"><v>46380</v></c><c r="B2"><f t="shared" ref="B2:B4" si="0">$A2*2+B$1</f><v>1</v></c></row><row r="3"><c r="A3" s="1"><v>46388</v></c><c r="B3"><f t="shared" si="0"/><v>1</v></c></row><row><c s="1"><v>46023.5</v></c><c r="B4"><f t="shared" si="0"/></c><c r="D4"><f>[1]外部!A1</f><v>9</v></c><c r="E4"><f>Table1[金額]</f><v>8</v></c><c r="F4"><f>BESSELJ(1,2)</f><v>0.11</v></c><c r="G4"><f>1+</f><v>7</v></c><c r="H4"><f>_xlfn.CONCAT("_xlfn.",A1)</f></c><c r="I4" t="e"><v>#N/A</v></c><c r="J4" t="b"><v>1</v></c></row></sheetData>
    <autoFilter ref="A1:B4"><filterColumn colId="0"><filters blank="0"><dateGroupItem year="2026" month="12" dateTimeGrouping="month"/><dateGroupItem year="2026" month="1" day="1" hour="12" dateTimeGrouping="hour"/></filters></filterColumn></autoFilter>`,
  { 'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="yyyy\\-mm\\-dd;@"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="170"/></cellXfs></styleSheet>' });
  assert.deepEqual([j.freeze, j.widths, j.heights], [{ rows: 2 }, { B: 140 }, { 2: 40 }]);
  assert.ok(!s.at('A1') || j.hide.cols[0].startsWith('C:'), '第三欄之後都藏起來');
  assert.deepEqual([s.value('A1'), s.value('B1'), s.value('A2'), s.display('A3'), s.value('A4')], ['日期', '名\n稱', '2026-12-24', '2027-01-01', '2026-01-01T12:00:00']);
  assert.deepEqual([s.get('B2'), s.get('B3'), s.get('B4')], ['=$A2*2+B$1', '=$A3*2+B$1', '=$A4*2+B$1']);
  assert.deepEqual(s.values('D4:J4').flat(), [9, 8, 0.11, 7, '_xlfn.日期', '#N/A', true]); // 算不了的留下檔案裡的數字
  assert.deepEqual([j.filter.cols.A, [1, 2, 3].map((r) => s.isHidden(r))], [{ any: [{ op: 'between', value: '2026-12-01', value2: '2026-12-31' }, { op: 'between', value: '2026-01-01T12:00:00', value2: '2026-01-01T12:59:59' }] }, [false, true, false]]);
  const lost = fromXLSX(minimal('<sheetData><row r="1"><c r="A1"><f>[1]外部!A1</f><v>9</v></c><c r="B1"><f>BESSELJ(1,2)</f><v>1</v></c></row></sheetData><autoFilter ref="A1:B2"><filterColumn colId="0"><colorFilter dxfId="0"/></filterColumn></autoFilter>'));
  assert.match(lost.warnings.join('\n'), /用到別的檔案.*S!A1[\s\S]*用到這裡沒有的函式.*S!B1|A 欄的篩選方式這裡沒有/);
  const old = minimal('<sheetData><row r="1"><c r="A1" s="1"><v>0</v></c></row></sheetData>', { 'xl/workbook.xml': '<workbook xmlns:r="r"><workbookPr date1904="true"/><sheets><sheet name="S" r:id="r1"/></sheets></workbook>', 'xl/styles.xml': '<styleSheet><cellXfs><xf/><xf numFmtId="14"/></cellXfs></styleSheet>' });
  assert.equal(fromXLSX(old).sheets[0].cells.A1, '1904-01-01');
});

test('寫出來的檔案：零件齊全、每一份 XML 都完整、新函式有加前綴、展開範圍有標示', () => {
  const warnings = [], b = full();
  b.sheets[0].set('J12', '=QUARTER(A2)');
  const files = unzip(toXLSX(b, { warnings })), sheet = files['xl/worksheets/sheet1.xml'], types = files['[Content_Types].xml'];
  for (const [name, text] of Object.entries(files)) { assert.ok(parseXml(text).name, name); assert.ok(types.includes(`PartName="/${name}"`) || types.includes(`Extension="${name.split('.').pop()}"`), `${name} 沒有登記種類`); }
  for (const [name, text] of Object.entries(files).filter(([k]) => k.endsWith('.rels'))) for (const [, target] of text.matchAll(/Target="([^"]+)"(?! TargetMode)/g)) {
    const dir = name.replace(/_rels\/[^/]+$/, ''), path = target[0] === '/' ? target.slice(1) : new URL(target, `http://x/${dir}`).pathname.slice(1);
    assert.ok(files[path], `${name} 連到不存在的 ${target}`);
  }
  assert.match(sheet, /<c r="H1"[^>]* cm="1"[^>]*><f t="array" ref="H1:H4">_xlfn\.UNIQUE\(C2:C6\)<\/f>/);
  assert.match(sheet, /_xlfn\.LET\(_xlpm\.x,D2,_xlpm\.y,D3,_xlpm\.x\+_xlpm\.y\)/);
  assert.match(sheet, /_xlfn\.MAP\(D2:D4,_xlfn\.LAMBDA\(_xlpm\.v,_xlpm\.v\*2\)\)/);
  assert.ok(files['xl/metadata.xml'].includes('fDynamic="1"'));
  assert.match(warnings.join(), /1 格用到 Excel 沒有的函式.*J12/);
  assert.ok(sheet.indexOf('<sheetViews') < sheet.indexOf('<cols') && sheet.indexOf('<cols') < sheet.indexOf('<sheetData') && sheet.indexOf('<sheetData') < sheet.indexOf('<mergeCells') && sheet.indexOf('<mergeCells') < sheet.indexOf('<hyperlinks')); // 順序錯了 Excel 會說檔案損毀
});

test('打不開的檔案：說明原因', () => {
  const fails = (bytes, pattern) => assert.throws(() => fromXLSX(bytes), (e) => e instanceof ImportError && pattern.test(e.message));
  fails(new TextEncoder().encode('a,b\n1,2'), /不是 Excel 檔.*CSV/);
  fails(Uint8Array.of(0xD0, 0xCF, 0x11, 0xE0), /密碼|\.xls/);
  fails(toXLSX(full()).slice(0, 900), /不完整|損壞/);
  fails(new Uint8Array(0), /不是 Excel 檔/);
  fails(pack({ 'word/document.xml': '<document/>' }), /Word/);
  fails(pack({ 'ppt/presentation.xml': '<p/>' }), /簡報/);
  fails(pack({ 'a.txt': 'x' }), /沒有工作表/);
  assert.deepEqual(fromXLSX(minimal('')).sheets[0].cells, {});
  assert.deepEqual(Object.keys(fromXLSX(minimal('<sheetData><row r="1"><c r="A1"><v>1</v></c><c r="B1"><v>2')).sheets[0].cells), ['A1', 'B1']); // 被截斷的零件，讀得到的還是讀
});

test('大檔：十萬格寫出、讀回都在幾秒內', () => {
  const cells = {};
  for (let r = 1; r <= 20000; r++) { cells[`A${r}`] = r; cells[`B${r}`] = `品項 ${r % 500}`; cells[`C${r}`] = `=A${r}*2`; cells[`D${r}`] = '2026-12-24'; cells[`E${r}`] = r / 7; }
  const s = new Sheet({ cells }, { now: NOW }), t = performance.now(), bytes = toXLSX(s), write = performance.now() - t, t2 = performance.now(), back = fromXLSX(bytes).sheets[0].cells, read = performance.now() - t2;
  assert.deepEqual([back.A20000, back.B20000, back.C20000, back.D20000, back.E20000], [20000, '品項 0', '=A20000*2', '2026-12-24', 20000 / 7]);
  assert.ok(write < 8000 && read < 8000, `寫 ${Math.round(write)} 毫秒、讀 ${Math.round(read)} 毫秒`);
});

/** openpyxl 3.1 與 LibreOffice 24.2 存出來的同一份檔案（拿掉佈景主題與文件資訊，其他原封不動）。 */
function sample(who) {
  return {
    openpyxl: `UEsDBBQAAAAIAAAAmF1pzRiigQUAAFoPAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDEueG1srVdtk9o2EP7eX+E6nUtycz3bkl95mzngmN40mdyEJv0sQIDnZMuRBRz99V1JxhjO5NJp/AGk1Wr17KPVatXbcfFUrimV1nPG8rJvr6UsOo5T
ztc0I+UtL2gOI0suMiKhK1ZOWQhKFnpSxhzkuqGTkTS3Bz0texSDHt9Ilub0UVjlJsuI2A8p47u+7dkHwed0tZZK4Ax6BVnRKZVfikcBPae2skgzmpcpzy1Bl337zutMPFdN0BpfU7orG21LuTLj/El1HhZ927WV6Zxaz9OCpXoxa39sSl58
oEs5ooz17SGyLTKX6ZY+woy+PeNS8kyDBMiSSJAtBf+H5np9yigoA7BCa4Mpo9oyZiyplS6PVusYAAbQnaLqW+W3XdOifGu2DwRM9P4A3zNS0hFnf6cLue7bsW0t6JJsmPzMd3/QivNA2ZtzVupfa2d0sWtb800JcKrJgCBLc/NPnqu9UhPW
6WJBzUA118MX5uJqLtYumDU14DGRZNATfGcJra2A4dpKDRW2cK40NB1m2/p2mqvgmkoBoykYlIOrN8gLk6h79QbHiRd1e46E5dSYM68sDF+1ECRRqCxEGLVaGL2OIcE+WEBuhJI2C+NXLeAg1F4EGIdtFu5ftRC6caAwhDhpxTB51UIUusYL
HOIzCw5sWL1rqN4cdNEY9rFn4ATI71pXJCvgl0ktihLUvVrJ1t0yJlVS2Q5wz9k29wFpD5oaKLgNTpXGCt1yMETXI9RzlkrpVOHeWMENK36IY/dUa2K0/IaWe+se1zohBNeE4Mvsothz1Q77MXj/iw67xFN0YBzjViqaEL0zfCP8ggsPMvIZ
F9hwga9HuJ0LYyU448K7Df0gxvrzz3jBLbx46AIxoHbMGQeO/HaO1D3UKQsyh+wIF01JxZbaA0udLjdMFFG+H2oGPRyoOMUuwOtabcw14f2OzpjzXzAHHpwR5xvi/OuR306cMRKeGAFYXnj8ojPm/DPmXrAVHCgaB3r56ZeP78aoM/bfn2M4
mRbWzBo4MxMN7cpRrRzpNTzH/a7xuNaPL4S263rfyRVJPT/R63398OnTn18e39k/mCLsmzvUGfk3+GZy92F6/15r2SpJxS7u2t/F7rnHW8TVq79V0RNgpLOc58Y6qiDvd9/+euddq0GEVRpGSRAF3XbjTuMaIxvJJymTVBwrFR06WgbX8SbL
Lbj8VFXiHc7CcANXf67KFKtc892h69XzSmvGSP5kChkjsraEVZdpU2CqIqeaVrfMwtA94hv0MipWusYoAdEmry7ZWmocGEadcaxtHtXV3Z8vUlW8EGbqDZnmq0OVMkSdofJ5vvy8YdSS+wIO8BwmPpS2VYiUi1TutftQUgoiOewHo2X515rk
UKU8Lw8lmyo1N4wMVEBWTaBdW9UlRAuGV6CNVOi8gMYZF9M5YbQJT99p9YiasuXVBKhndAHUkJDnqiTisPGrGRzu6nshDvHwPhoeiqDa/P/zC47E3Qu/6LPKmqpqbvqFa4q9BsW/DZE6XMF/YXoBEf+VsBT+YawOIkXc6dAB5SToTBIT42PB
izHfHYP+IS828iPAhRdALbwXgoumkDB4PAzNWVB1i/aTpaU8uuINVCaJEVyhN6qBQ19nhcNozzkFdwmsieKfBRa6VI33VaaCiizoWp65yXy3ayXJwZfdmqsw1LpTuWdKREQOfDdPy4zKHaV502mv6WLVQoMkqcWoxfMzARzsNaAQkNCfmm3z
IOyIH3kS8uUyndMxn2/gxSbNm1BQZuyv0wJSQBWx0OikEIbiYWGeNc211UPwIxGrFOKKwYsJGLyNoCoR5jVgOvDY0mFgnk4mocJ7lAqlAONLzuWhAwswuiLz/ViQnTo5P9kn7QrJ9+U2Y9qb+jk9+BdQSwMEFAAAAAgAAACYXXtei5OiAAAA
7QAAABgAAAB4bC9jb21tZW50cy9jb21tZW50MS54bWxFjT0OwjAMRq8S5QC4MDCgNBIjEpeIWpdUIj+KjdSRY8DMABsH4D6o3IJIaWF7z5/tTzXBOfRMYnBHT7W0zHEDQI1FZ2gRIvqcdCE5w1nTASgmNC1ZRHZHWFXVGpzpvdTKnNiGRDNo
hwomnCGHU+O+J/6JSNjVcruUoqzt2lpWUpA1EQtrxTjkA9af8/V9eY6P13i/KcgjKAlMv/5UKmYj/QVQSwMEFAAAAAgAAACYXZrNsz3aAAAARAIAACMAAAB4bC93b3Jrc2hlZXRzL19yZWxzL3NoZWV0MS54bWwucmVsc7WSu27CQBBFf8Xa
IqUHU6QATBpTUKSJ+IHJemyv2Jd2N8b8fQYZY5AoaOjmzuPoFLP5IY1JORs75WM2GG1jKbqU/Aogyo4Mxtx5sjxpXDCYOIYWPMojtgTLxeITwj1DbDf3zOxw9vQK0TWNklQ5+WfIpidg6JgUtLJHkR0wtJRGbGQuDWi8plw6A/j1WxYfnNey
XE6r365mi92QKFjUItvXpQj7uhDwNl12uYzibAuDvnWnosgZPPrcDt7n1BtdBTwp2z5a1WNzlr5uFXk/2aE9x0tgOXh4mu0/UEsDBBQAAAAIAAAAmF27F+BoVQEAAEoCAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDIueG1sXVLbboMwDP2V
KB+wUCroWgFS16naHiZVnbY9BzAXNcEsScv293Noi9AeUGznHPsch2RAc7INgGM/WnU25Y1z/UYIWzSgpX3AHjq6qdBo6Sg1tbC9AVmOJK1EGASx0LLteJaMtYPJEifzHSo0zNR5yvf75TKO12susgTPTrUdHAyzZ62l+X0ChUPKF/xeOLZ1
43yB0L2s4R3cR38wlImpf9lq6GyLHTNQpXy72GxDjx8Bny0MdhYz7zFHPPnktUx54KWCgsL5DpKOC+xAKd+IZHzfevJppCfO43v3/bgV8pJLC2T4qy1dk/JHzkqo5Fm5Iw4vcPMTTQKfpZNZYnBgxvvMksIHfjbh/B4v2SoRF5pY0Ee4CRxO
4JCEpnw1oyzjKIz+0cRsnt/lmzR121mmoCJe8LCKODNXfdfEYT++RY7OoR7Dhh4bjAfQfYXo7olfz/T7ZH9QSwMEFAAAAAgAAACYXZWeJQ4TAQAAzAEAABgAAAB4bC93b3Jrc2hlZXRzL3NoZWV0My54bWxNUV1PwyAU/SuEHzA6k6lZ2ibb
jNEHk2ZGfWbrbUsG3Aq3Vv+9QNdmT5xzPw7nQD6iu/gOgNiv0dYXvCPqt0L4cwdG+hX2YEOnQWckBepa4XsHsk5LRou7LLsXRirLyzzVKlfmOJBWFirH/GCMdH970DgWfM3nwlG1HcWCKPNetvAO9NFXLjCxqNTKgPUKLXPQFHy33u7SfBr4
VDD6G8xikhPiJZLXuuBZNAQazhQVZDh+4ABaR6Fg4/uqyZcr4+ItntWfU/aQ5SQ9HFB/qZq6gj9yVkMjB01HHF/gmmezGHySJGe5Ccecb9K1ynqmoQnj2ephw5mbdidC2Kd3OiERmgS78Nzg4kDoN4g0k2h9+cDyH1BLAwQUAAAACAAAAJhd
RBDDmHEDAADEDwAADQAAAHhsL3N0eWxlcy54bWzdV99v0zAQ/lciD3hiS9pAmoymEkRUQgKExB54dRuntWQnwXFHu78eX5zlx+ZDG6IvpGpj39333fl8Pm/LRp8E+75nTHtHKcomJXut62vfb7Z7JmlzVdWsNJqiUpJqM1U7v6kVo3kDICn8
eRBEvqS8JKtleZBrqRtvWx1KnZJFL/Ls61Oekln0hniWLqtylpKTeS6lvMxz4jvt32L23v5ayuumQXDRFPfq56HS777evLCDi9cXF8FVECDgxRRsLF8ilvHj8HwpfXQ5Cb4cWI8btQimqN7U73K+WhZVOaR+TqzAcFHJvFsqUpJRwTeKA6qg
kouTFc9BsK1EpTxt9tyQz0DS3Fn1zM6gHDoeyctKtb6tB/u76cwHNrXbpGS9TrLAlMjIvn1BwFyIPuCQWMFqWVOtmSrXZtJiWuEjldeNb061iXin6Gk2f0ueDGgqwXNwucvGsa7X2SL72NKMoD1p+zKRbyqVMzVJthWtloIV2sAV3+3hrava
B6XWlTSDnNNdVdJ2YfeI4Q1GXnsiU6L37YmaZDII4EssGIxHLN3ABLdlQnwHkh9FH+HMUB2LUUG15VT2Q7Osbmhp7AQcjdks94g2/itar+a3lf5wMCso2zmcR/ZNsYIf2/mx6P1j7LOBfT5mN3Ja1+L0XvBdKZld+5Mdrpb0HuftK8XvjDco
6q0RMEW8W6Y0344lvxStb9hRd4XvH4sHMXdt6Gw56frPGfkXZ+ZPzsu/CM4c/5t/ze93p2x0lCcHuZd60NtT8hXuBTFQeJsDF5qX3WzP85yVj86zoc+PxaSH5VC9tkdvp13RdPBg3MFbS2v+tD67edhn+07m7LMtNfyaKDXdmD9RJlkwq8pZ
QQ9C3/TKlAzjLyznB5n0Vt8g+Z3VMP4MPXoW9ReW8cXLnB1ZnnVTE+0o7KB7APBQY5fk1mCYoZ27/GBsGMZeD5gfTPN/rScO8NjiAI8tDtxsGCZGMRbl0mTtB/PjxiTmca80ScIwirCMZpkzggzLWxTB180WoyuNIswPeHpervHdxivkz3UQ
B8+vkPiZ1Wtz+rxcg8adN0AkiXu3MT+AwHYBqx3w7/YDNeXGhCHsKhYbdoJxTZJgGqhFd41GEZKdCD7u/cFOSRgmSYRi3BGEIaaB04hrsAggBkwThu3l+OA+8u/vKX/4v331G1BLAwQUAAAACAAAAJhdl4q7HMAAAAATAgAACwAAAF9yZWxz
Ly5yZWxznZK5bsMwDEB/xdCeMAfQIYgzZfEWBPkBVqIP2BIFikWdv6/apXGQCxl5PTwS3B5pQO04pLaLqRj9EFJpWtW4AUi2JY9pzpFCrtQsHjWH0kBE22NDsFosPkAuGWa3vWQWp3OkV4hc152lPdsvT0FvgK86THFCaUhLMw7wzdJ/Mvfz
DDVF5UojlVsaeNPl/nbgSdGhIlgWmkXJ06IdpX8dx/aQ0+mvYyK0elvo+XFoVAqO3GMljHFitP41gskP7H4AUEsDBBQAAAAIAAAAmF28mbl5xQEAAO0DAAAPAAAAeGwvd29ya2Jvb2sueG1stZPNahRBEMdfZWwW9pbe3cSAy86CGKIB0WBC
rqFnuiZTpLtr6O7NxtzVi+gxh7xADsGLBEXEp0nYPIbdM8w6MUG85NRdVT3/+tXHTOZkDzOiw+RYK+NSVnpfjTl3eQlauBWqwIRIQVYLH0x7wF1lQUhXAnit+GgwWOdaoGHTSau1bXnXIA+5RzLBGR17CHP3Jx7N5AgdZqjQv01ZfVfAEo0G
NZ6ATNmAJa6k+QuyeELGC7WTW1IqZcMmsAfWY37HvRMhd0Xmao8X2RsRQFK2PgiCBVrn6xe1vgiMRxAeN9bM0yYqD3ZDeHhuaVahOYgyoQreKaPuQ3s2TRzb/2kjFQXmsEH5TIPxTR8tqAhoXImVY4kRGlJ2/f3r4uxLLChk2JJNcT5QdVpl
xxgCdkvWfA/Hsri4uPrx8frnZQdn9A+c0cPi3Jx+vrn8dvXrfQdndYlTopRgOjSr9fDaiUko0IB8FZRuW22t5+8Wnz6waX9ZdP9R72lvOOGdt/d9uH+sjF7ZX66PyIQLTVEUF7TFDDvW8MV5TvvNkJsE495mb+2vLPw2bVDKt20Sj3ojRmuP
h0/CSs+UehZ8r81LErLd1vZPm/4GUEsDBBQAAAAIAAAAmF27bOrsugAAABoDAAAaAAAAeGwvX3JlbHMvd29ya2Jvb2sueG1sLnJlbHPFkzkOgzAQRa+CfACGJUkRAVUa2ogLWDAsYrHlmShw+xAowFKKNIjK+mP5/VeMoyd2khs1UN1ocsa+
GygWNbO+A1BeYy/JVRqH+aZUppc8R1OBlnkrK4TA825g9gyRRHumk00a/yGqsmxyfKj81ePAP8DwVqalGpGFk0lTIccCxm4bEyyH785k4aRFLExa+ALOFgosoeB8odASCg8UIp46pM1mzVb95cB6nt/i1r7EdWgvyfXrANZXSD5QSwMEFAAA
AAgAAACYXX1uFoA9AQAAxwUAABMAAABbQ29udGVudF9UeXBlc10ueG1sxZTPbsIwDMZfpep1ogEm7TABl7HrxmEvkKUujcg/xQbK289pVw4IuiGQuDRt7e/7OXba2dchAGaNNQ7neU0UXoVAVYOVWPgAjiOVj1YSP8a1CFJt5BrEdDx+Eco7
AkcjSh75YraESm4NZe8Nv0bt3TyPYDDP3rrExJrnMgSjlSSOi50rTyijX0LByjYHax3wiRNycZaQIpcBl3W7Qd2ZwnxVaQWlV1vLkoL1yyj32q0T4HMHMeoSspWM9CEt24nGCKSDASyaG1kYIsgSawCypuhM+5ZcIBOPELrr5GZ+azME5MxV
9AH5SES4HtfPPKlHgY0gkh7e4pHI1jfvD9KxKKH8J5vbu/dx084DRbtM7jzjo/8fdShvkxr7m3vX0ftf2Y7pg9pxWsfzA+v49n5z7y8/rYWV2vV80f6/Fz9QSwECFAMUAAAACAAAAJhdac0YooEFAABaDwAAGAAAAAAAAAAAAAAAgAEAAAAA
eGwvd29ya3NoZWV0cy9zaGVldDEueG1sUEsBAhQDFAAAAAgAAACYXXtei5OiAAAA7QAAABgAAAAAAAAAAAAAAIABtwUAAHhsL2NvbW1lbnRzL2NvbW1lbnQxLnhtbFBLAQIUAxQAAAAIAAAAmF2azbM92gAAAEQCAAAjAAAAAAAAAAAAAACA
AY8GAAB4bC93b3Jrc2hlZXRzL19yZWxzL3NoZWV0MS54bWwucmVsc1BLAQIUAxQAAAAIAAAAmF27F+BoVQEAAEoCAAAYAAAAAAAAAAAAAACAAaoHAAB4bC93b3Jrc2hlZXRzL3NoZWV0Mi54bWxQSwECFAMUAAAACAAAAJhdlZ4lDhMBAADM
AQAAGAAAAAAAAAAAAAAAgAE1CQAAeGwvd29ya3NoZWV0cy9zaGVldDMueG1sUEsBAhQDFAAAAAgAAACYXUQQw5hxAwAAxA8AAA0AAAAAAAAAAAAAAIABfgoAAHhsL3N0eWxlcy54bWxQSwECFAMUAAAACAAAAJhdl4q7HMAAAAATAgAACwAA
AAAAAAAAAAAAgAEaDgAAX3JlbHMvLnJlbHNQSwECFAMUAAAACAAAAJhdvJm5ecUBAADtAwAADwAAAAAAAAAAAAAAgAEDDwAAeGwvd29ya2Jvb2sueG1sUEsBAhQDFAAAAAgAAACYXbts6uy6AAAAGgMAABoAAAAAAAAAAAAAAIAB9RAAAHhs
L19yZWxzL3dvcmtib29rLnhtbC5yZWxzUEsBAhQDFAAAAAgAAACYXX1uFoA9AQAAxwUAABMAAAAAAAAAAAAAAIAB5xEAAFtDb250ZW50X1R5cGVzXS54bWxQSwUGAAAAAAoACgCjAgAAVRMAAAAA`,
    LibreOffice: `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`
  }[who];
}
