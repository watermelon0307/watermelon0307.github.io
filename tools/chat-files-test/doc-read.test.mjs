// os/doc-read.js 的 xlsx、文字、編碼讀取（不開瀏覽器）：node tools/chat-files-test/doc-read.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const root = new URL('../../', import.meta.url), fflate = createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');
const ctx = { console, TextDecoder, Uint8Array, Promise, String, URL, setTimeout, fflate, location: { href: 'http://x/os/a' }, document: { currentScript: null } };
ctx.window = ctx; vm.createContext(ctx); vm.runInContext(readFileSync(new URL('os/doc-read.js', root), 'utf8'), ctx);
const file = (name, b) => ({ name, type: '', size: b.length, arrayBuffer: async () => Uint8Array.from(b).buffer });
const read = (name, b) => ctx.YWDocRead.text(file(name, b)), text = async (name, b) => { const r = await read(name, b); return typeof r === 'string' ? r : r.text; };
const zip = (o) => fflate.zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fflate.strToU8(v)])));

const book = zip({
  'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="旅費 &amp; 雜支" sheetId="1" r:id="rId1"/><sheet name="第二頁" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>項目</t></si><si><r><t>金</t></r><r><t>額</t></r></si><si><t>車票</t></si></sst>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><f>1000+490</f><v>1490</v></c></row></sheetData></worksheet>',
  'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>備註</t></is></c><c r="B1" t="b"><v>1</v></c></row></sheetData></worksheet>'
});
const x = await text('旅費.xlsx', book);
assert.match(x, /旅費 & 雜支/); assert.match(x, /項目\s+金額/); assert.match(x, /車票\s+1490/); assert.match(x, /第二頁[\s\S]*備註/); assert.doesNotMatch(x, /1000\+490/);
assert.match(await text('a.py', Buffer.from('print("嗨")\r\n')), /print\("嗨"\)/);
assert.match(await text('g.txt', Buffer.from([0xc4, 0xe3, 0xba, 0xc3])), /你好/);   // GBK：大陸舊檔案常見
for (const [n, b] of [['x.bin', Buffer.from([0, 1, 2, 3, 0, 0, 5, 6])], ['a.xls', Buffer.from('x')], ['壞.xlsx', Buffer.from('PK 不是壓縮檔')]]) await assert.rejects(() => read(n, b), (e) => /[一-鿿]/.test(e.message), n + ' 要照實說讀不到');
console.log('✓ doc-read：xlsx 多工作表、共用字串、公式結果、GBK、讀不到的檔案');
