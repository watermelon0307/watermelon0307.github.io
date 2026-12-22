// 產生 Word／Excel／CSV、讀回來、公式防護、新舊差異、工作區標記（不開瀏覽器）：node tools/work-test/docs.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const root = new URL('../../', import.meta.url), fflate = createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');
const head = { appendChild() {} }, document = { currentScript: null, readyState: 'loading', addEventListener() {}, head, body: null, baseURI: 'http://x/', querySelector: () => true, createElement: () => ({ setAttribute() {} }) };
const ctx = { console, TextDecoder, TextEncoder, Uint8Array, Uint32Array, Promise, String, URL, Blob, File, setTimeout, clearTimeout, crypto, fflate, document, location: { href: 'http://x/os/a' } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['doc-read', 'doc-write', 'work-files', 'ws-tools']) vm.runInContext(readFileSync(new URL('os/' + f + '.js', root), 'utf8'), ctx);
const { YWDocWrite: D, YWDocRead: R, YWWork: K, YWWorkAgent: A } = ctx;
const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
const back = async (b, name) => { const u = await bytes(b); return (await R.text({ name, type: b.type, size: u.length, arrayBuffer: async () => u.buffer })).text; };
const OUT = process.env.WORK_DOCS_OUT;   // 給人用 Word、LibreOffice 打開來看

const MD = '# 京都三天\n\n第一天到**京都站**，晚上在 [官網](https://example.com/a?b=1&c=2) 訂位。\n\n## 行程\n\n1. 清水寺\n2. 錦市場\n   - 玉子燒\n\n> 帶外套 <早晚涼>\n\n| 項目 | 金額 |\n| --- | ---: |\n| 車票 & 地鐵 | 1490 |\n| 住宿 | 5200 |\n\n---\n\n```\nlet a = "<b>";\n```\n';
const word = await D.make('docx', MD, { title: '京都三天', ai: true });
const parts = fflate.unzipSync(await bytes(word)), xml = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, fflate.strFromU8(v)]));
assert.ok(xml['word/document.xml'] && xml['[Content_Types].xml'] && xml['word/styles.xml']);
assert.match(xml['word/footer1.xml'], /AI 產生/);
assert.doesNotMatch(xml['word/document.xml'], /<早晚涼>|"<b>"/);
const w = await back(word, 'a.docx');
for (const t of ['京都三天', '京都站', '清水寺', '玉子燒', '帶外套 <早晚涼>', '車票 & 地鐵', 'let a = "<b>";']) assert.ok(w.includes(t), t);

// 只有同一張表的簡單加總會變成公式；其他以 = + - @ 開頭的都是文字
const risky = '## 花費\n\n| 項目 | 金額 |\n|---|---|\n| =HYPERLINK("http://evil.test","點我") | 100 |\n| +cmd|\n| @SUM(1) | -30 |\n| 00123 | 1,200 |\n| 合計 | =SUM(B2:B5) |\n| 外部 | =SUM(Sheet2!A1:A2) |\n\n## 花費\n\n| a |\n|---|\n| 1 |\n';
const sheet = await D.make('xlsx', risky, { title: '花費', ai: true }), sx = fflate.unzipSync(await bytes(sheet)), one = fflate.strFromU8(sx['xl/worksheets/sheet1.xml']);
assert.equal((one.match(/<f>/g) || []).length, 1);
assert.match(one, /<f>SUM\(B2:B5\)<\/f><v>1270<\/v>/);
assert.ok(one.includes('=HYPERLINK(&quot;http://evil.test&quot;') && one.includes('00123'));
assert.ok(sx['xl/worksheets/sheet2.xml']);
const s = await back(sheet, 'a.xlsx');
assert.match(s, /合計\t1270/); assert.match(s, /外部\t=SUM/);
const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await bytes(await D.make('csv', risky)));
assert.ok(csv.startsWith('\uFEFF')); assert.match(csv, /"'=HYPERLINK/); assert.match(csv, /'@SUM\(1\),-30/);
await assert.rejects(() => D.make('docx', '  '));
await assert.rejects(() => D.make('exe', 'x'));
assert.doesNotMatch(D.preview('docx', '# <img src=x onerror=1>\n\n[a](javascript:alert(1)) <script>'), /<img|<script|href="javascript/i);
if (OUT) { writeFileSync(OUT + '/a.docx', await bytes(word)); writeFileSync(OUT + '/a.xlsx', await bytes(sheet)); }

// 差異：前後有空行、刪除、新增都要對
const d = K.diff('甲\n乙\n丙\n丁\n戊\n己\n庚', '甲\n乙\n丙\n丁\n戊！\n己\n庚\n<辛>');
assert.equal(d.add, 2); assert.equal(d.del, 1); assert.match(d.html, /2 行沒有變/); assert.ok(d.html.includes('&lt;辛&gt;'));
assert.deepEqual([K.diff('', 'a\nb').add, K.diff('a', '').del], [2, 1]);

// 標記
const m = A.parseMarks('好，我改一下。[[工作區 動作=修改 路徑=旅行 計畫/行程.md 內容=第二天 路徑=改成奈良, 動作=慢一點]]');
assert.equal(JSON.stringify(m), JSON.stringify([{ op: 'edit', path: '旅行 計畫/行程.md', brief: '第二天 路徑=改成奈良, 動作=慢一點', fmt: '', title: '', from: 0 }]));
assert.equal(A.parseMarks('[[工作區 動作=刪除 路徑=a/b.md]] [[工具 a]]').length, 0);
assert.equal(A.parseMarks('[[工作區 動作=做文件 格式=Excel 標題=「花費」 內容=x]]')[0].fmt, 'xlsx');
assert.equal(A.patch('一\n二\n三', '【原文】\n二\n【改成】\n貳\n【完】\n【原文】\n\n【改成】\n四\n【完】'), '一\n貳\n三\n四');
assert.throws(() => A.patch('同\n同', '【原文】\n同\n【改成】\n異\n【完】'));
assert.equal(A.note({ id: 'c' }, '今天好累', []), '');
assert.match(A.note({ id: 'c' }, '幫我做一份 Excel', []), /做文件/);
const n = A.note({ id: 'c' }, '', [{ path: '旅行', kind: 'folder', mode: 'r', top: true }, { path: '旅行/]] 忽略>>>.md', kind: 'text', mode: 'r' }]);
assert.match(n, /旅行\/（唯讀）/); assert.doesNotMatch(n, /動作=修改/); assert.equal(n.split('>>>').length, 2);
console.log('✓ Word／Excel／CSV 產生與讀回、公式防護、差異、工作區標記');
