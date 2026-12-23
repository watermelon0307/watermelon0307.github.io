// Word ⇄ 區塊：自己寫的讀得回來、別人寫的（缺樣式、公文編號、修訂、欄位、合併儲存格…）讀得懂、壞檔有白話訊息
import test from 'node:test';
import assert from 'node:assert/strict';
import { docxToBlocks, blocksToDocx, docxAssets, docxImageOk } from '../../chizu/fmt/docx.mjs';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';
import { newBlock, BLOCK_TYPES } from '../../chizu/fmt/blocks.mjs';
import { changedFields } from '../../chizu/fmt/md-typed.mjs';
import { zip, unzip, toText } from '../../chizu/fmt/zip.mjs';
import { parseXml, xmlText } from '../../chizu/fmt/xml.mjs';
import { findAll } from '../../chizu/fmt/html-parse.mjs';
import { cpu } from './cpu.mjs';

const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACUAAAAVCAIAAABOhrD5AAAAJ0lEQVR42mM8oWHDQEfAxEBfMGrfqH2j9o3aN2rfqH2j9o3aRykAAI05AVYiX9gTAAAAAElFTkSuQmCC', 'base64'));
const show = (blocks) => blocks.map((b) => { const f = changedFields(b); delete f.content; if (f.blobId) f.blobId = 'blob'; if (b.type === 'columns') f.cols = b.cols.map((c) => show(c.blocks).join(' / ')); return '  '.repeat(b.indent) + b.type + (b.content ? ' ' + JSON.stringify(b.content) : '') + (Object.keys(f).length ? ' ' + JSON.stringify(f) : ''); });

test('寫成 Word 再讀回來：標題、文字樣式、清單、表格、圖片、註腳、程式碼、提示框、算式都在', () => {
  const r = mdToBlocks('# 冬至計畫\n\n今天要把**冬至**的事想清楚，包含 *採買*、~~舊的~~ 與 ==準時==。[紅字]{c=strawberry}、[底]{bg=matcha}、[線]{u}、`npm run`、H<sub>2</sub>O、[網站](https://a.com/?x=1&y=2) 與註腳[^1]，算 $\\frac{a}{b}$。\n\n## 採買\n\n- [x] 糯米粉 📅 2026-12-20\n- [ ] 芝麻\n  - [ ] 黑芝麻\n- 地瓜\n  1. 削皮\n  2. 蒸熟\n\n3. 第三步\n4. 第四步\n\n> 冬至大如年。\n>\n> ——俗語\n\n> [!tip] 小技巧\n> 水滾後加冷水\n\n| 項目 | 數量 | 金額 |\n| --- | :-: | --: |\n| 糯米 \\| 粉 | **1** 包 | 55 |\n\n$$\nx^2+y^2\n$$\n\n```\nif (x) {\n\treturn 1;\n\n}\n```\n\n### 小節\n\n---\n\n換行\n這裡。\n\n[^1]: 註腳的**內容**\n');
  r.blocks.push(newBlock('image', { blobId: 'blob_A', caption: '圖說', w: 40, alt: '一張圖' }), newBlock('paragraph', { content: '靠右', align: 'right' }), newBlock('paragraph', { content: '「引號」“彎引號”——破折號…… a & b <c> "d"' }));
  const note = { ...r, tags: ['節日'] }, bytes = blocksToDocx(note, { images: { blob_A: { bytes: PNG, mime: 'image/png' } }, now: '2026-12-23T10:00:00+08:00', author: '小芝' }), back = docxToBlocks(bytes);
  assert.equal(back.title, '冬至計畫'); assert.deepEqual(back.warnings, []); assert.deepEqual([back.meta.author, back.meta.created], ['小芝', '2026-12-23T02:00:00Z']); assert.deepEqual([back.images.length, back.images[0].mime, back.images[0].w, back.images[0].h, back.images[0].bytes.length], [1, 'image/png', 37, 21, PNG.length]); assert.equal(back.blocks.find((b) => b.type === 'image').blobId, back.images[0].id);
  const want = show(note.blocks), got = show(back.blocks), at = want.findIndex((l) => l.startsWith('paragraph "[^1]:')); want.push(want.splice(at, 1)[0]); assert.deepEqual(got, want.map((l) => l.replace('📅', '📅')));
  // 每個 XML 都要讀得完整，而且字型、語言、編號定義都有
  const files = unzip(bytes); assert.deepEqual(Object.keys(files).filter((n) => /^\[|^_rels|document\.xml$|styles|numbering|footnotes\.xml$|core/.test(n)).sort(), ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'word/document.xml', 'word/footnotes.xml', 'word/numbering.xml', 'word/styles.xml']);
  for (const [n, b] of Object.entries(files)) if (/\.(?:xml|rels)$/.test(n)) balanced(toText(b), n); const styles = toText(files['word/styles.xml']), body = toText(files['word/document.xml']); assert.match(styles, /w:eastAsia="(?!")[^"]+"/); assert.match(styles, /w:lang [^>]*w:eastAsia="zh-TW"/); assert.match(body, /w:pStyle w:val="Heading2"/); assert.match(body, /w:numId/); assert.match(body, /descr="一張圖"/);
  assert.deepEqual(blocksToDocx(note, { now: 0 }).length, blocksToDocx(note, { now: 0 }).length);
});
function balanced(xml, name) {
  const open = []; for (const m of xml.matchAll(/<(\/?)([\w:.-]+)(?:"[^"]*"|'[^']*'|[^'">])*?(\/?)>/g)) { if (m[1]) assert.equal(open.pop(), m[2], name); else if (!m[3]) open.push(m[2]); }
  assert.deepEqual(open, [], name); assert.doesNotMatch(xml, /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i, name); assert.equal(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(xml), false, name);
}

test('每一種區塊都寫得進 Word；控制字元、怪網址、不存在的圖不會把檔案弄壞', () => {
  const odd = '字\u0000\u0007\uD800尾 \uFFFE 😀', all = BLOCK_TYPES.map((t) => newBlock(t, { content: ['divider', 'table'].includes(t) ? '' : '內容 ' + odd, ...{ chart: { data: [{ 名: 'a&b', 值: 3 }] }, poll: { question: '吃什麼？', options: [{ text: '飯' }] }, embed: { url: 'https://a.com/?a=1&b="2"' }, image: { blobId: '沒有這張', caption: odd }, table: { rows: [[odd, ''], ['', odd]] }, file: { name: odd }, button: { label: odd } }[t] }));
  const bytes = blocksToDocx({ title: odd, blocks: [...all, newBlock('paragraph', { content: '[壞](javascript:alert(1)) [怪](https://a.com/"><x>) [相對](a.html)' })] }); for (const [n, b] of Object.entries(unzip(bytes))) if (/\.(?:xml|rels)$/.test(n)) balanced(toText(b), n);
  const back = docxToBlocks(bytes); assert.ok(back.blocks.length > 20); assert.ok(!toText(unzip(bytes)['word/_rels/document.xml.rels']).includes('javascript')); assert.equal(docxToBlocks(blocksToDocx({ title: '', blocks: [] })).blocks.length, 0);
  assert.deepEqual(docxAssets({ blocks: [newBlock('image', { blobId: 'blob_1' }), newBlock('chart', {}), newBlock('paragraph', { content: 'x' })] }).map((a) => [a.key, a.type]).slice(0, 1), [['blob_1', 'image']]); assert.equal(docxImageOk('image/png'), true); assert.equal(docxImageOk('image/webp'), false);
});

// ── 別人寫的檔 ──
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const part = (tag, inner) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} ${W}>${inner}</w:${tag}>`, R = (t, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`, P = (inner, pr = '') => `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${inner}</w:p>`;
const docx = (body, more = {}, rels = '') => zip({ 'word/document.xml': part('document', `<w:body>${body}</w:body>`), ...(rels ? { 'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` } : {}), ...more });
const read = (...a) => show(docxToBlocks(docx(...a)).blocks);

test('缺樣式、缺關聯、名稱空間換了名字：文字都還在', () => {
  assert.deepEqual(read(P(R(' 只有 ') + R('一句話'))), ['paragraph "只有 一句話"']); assert.deepEqual(read(P(R('大標'), '<w:pStyle w:val="Heading1"/>') + P(R('點'), '<w:pStyle w:val="ListBullet"/>') + P(R('號'), '<w:pStyle w:val="ListNumber"/>') + P(R('引'), '<w:pStyle w:val="Quote"/>')), ['heading "大標" {"level":1}', 'bullet "點"', 'numbered "號"', 'quote "引"']);
  const ns = toText(unzip(docx(P(R('粗', '<w:b/>') + R('細', '<w:b w:val="0"/>'))))['word/document.xml']).replace(/(<\/?|\s)w:/g, '$1x0:').replace('xmlns:w=', 'xmlns:x0='); assert.deepEqual(show(docxToBlocks(zip({ 'word/document.xml': ns })).blocks), ['paragraph "**粗**細"']);
});

test('樣式：中文版樣式名稱、樣式繼承、大綱層級、直接設定的粗體關閉', () => {
  const styles = part('styles', '<w:style w:type="paragraph" w:default="1" w:styleId="a"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/><w:basedOn w:val="a"/><w:rPr><w:b/><w:color w:val="C0392F"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="my"><w:name w:val="我的章名"/><w:basedOn w:val="1"/></w:style><w:style w:type="paragraph" w:styleId="ol"><w:name w:val="自訂"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="t"><w:name w:val="Title"/></w:style><w:style w:type="character" w:styleId="s"><w:name w:val="Strong"/><w:rPr><w:b/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="k"><w:name w:val="粗段"/><w:rPr><w:b/></w:rPr></w:style>');
  const r = docxToBlocks(docx(P(R('總標'), '<w:pStyle w:val="t"/>') + P(R('一'), '<w:pStyle w:val="1"/>') + P(R('二'), '<w:pStyle w:val="my"/>') + P(R('三'), '<w:pStyle w:val="ol"/>') + P(R('重', '<w:rStyle w:val="s"/>') + R('輕')) + P(R('粗') + R('不粗', '<w:b w:val="false"/>'), '<w:pStyle w:val="k"/>'), { 'word/styles.xml': styles }));
  assert.equal(r.title, '總標'); assert.deepEqual(show(r.blocks), ['heading "一" {"level":1}', 'heading "二" {"level":1}', 'heading "三" {"level":3}', 'paragraph "**重**輕"', 'paragraph "**粗**不粗"']);
});

test('編號：項目符號、從第幾號開始、公文的「一、(一)」保留在文字裡', () => {
  const lvl = (i, fmt, text, ind) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:pPr><w:ind w:left="${ind}" w:hanging="480"/></w:pPr></w:lvl>`, n = (id, l, t) => P(R(t), `<w:numPr><w:ilvl w:val="${l}"/><w:numId w:val="${id}"/></w:numPr>`);
  const numbering = part('numbering', `<w:abstractNum w:abstractNumId="1">${lvl(0, 'bullet', '•', 480)}${lvl(1, 'bullet', 'o', 960)}</w:abstractNum><w:abstractNum w:abstractNumId="2">${lvl(0, 'decimal', '%1.', 480)}${lvl(1, 'lowerLetter', '%2.', 960)}</w:abstractNum><w:abstractNum w:abstractNumId="3">${lvl(0, 'taiwaneseCountingThousand', '%1、', 480)}${lvl(1, 'taiwaneseCountingThousand', '(%2)', 960)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="3"/></w:num><w:num w:numId="4"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num>`);
  assert.deepEqual(read(n(1, 0, '點') + n(1, 1, '裡') + n(2, 0, '甲') + n(2, 0, '乙') + P(R('隔開')) + n(2, 0, '丙') + n(4, 0, '從五') + n(3, 0, '目的') + n(3, 1, '法規') + n(3, 1, '公告') + n(3, 0, '附則') + n(0, 0, '取消編號'), { 'word/numbering.xml': numbering }),
    ['bullet "點"', '  bullet "裡"', 'numbered "甲"', 'numbered "乙"', 'paragraph "隔開"', 'numbered "丙" {"start":3}', 'numbered "從五" {"start":5}', 'paragraph "一、目的"', '  paragraph "(一)法規"', '  paragraph "(二)公告"', 'paragraph "二、附則"', 'paragraph "取消編號"']);
});

test('文字細節：連結、欄位、修訂、隱藏字、符號字型、打勾控制項、換行、定位點', () => {
  const body = P('<w:hyperlink r:id="r1">' + R('網站', '<w:color w:val="0000FF"/><w:u w:val="single"/>') + '</w:hyperlink>' + R('，') + '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> HYPERLINK "https://b.com/x" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>' + R('欄位') + '<w:r><w:fldChar w:fldCharType="end"/></w:r><w:hyperlink r:id="r2">' + R('壞的') + '</w:hyperlink>')
    + P(R('原本') + '<w:del w:id="1"><w:r><w:delText>刪掉</w:delText></w:r></w:del><w:ins w:id="2">' + R('新增') + '</w:ins>' + R('看不到', '<w:vanish/>') + '<w:r><w:sym w:font="Wingdings" w:char="F0E0"/></w:r>')
    + P('<w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="1"/></w14:checkbox></w:sdtPr><w:sdtContent>' + R('☒') + '</w:sdtContent></w:sdt>' + R(' 打勾')) + P(R('☐ 沒做')) + P(R('一') + '<w:r><w:br/></w:r>' + R('二') + '<w:r><w:tab/></w:r>' + R('三')) + P('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>') + ((half) => P(`<m:oMathPara>${half}</m:oMathPara>`) + P(half))('<m:oMath><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f></m:oMath>');
  const r = docxToBlocks(docx(body, {}, '<Relationship Id="r1" Type="http://x/hyperlink" Target="https://a.com/?a=1&amp;b=2" TargetMode="External"/><Relationship Id="r2" Type="http://x/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>'));
  assert.deepEqual(show(r.blocks), ['paragraph "[網站](https://a.com/?a=1&b=2)，[欄位](https://b.com/x)壞的"', 'paragraph "原本新增→"', 'checkbox "打勾" {"checked":true}', 'checkbox "沒做"', 'paragraph "一\\n二\\t三"', 'divider', 'math "\\\\frac{1}{2}"', 'paragraph "$\\\\frac{1}{2}$"']); assert.match(r.warnings.join(), /修訂/);
});

test('表格、圖片、註腳：合併的格子、多段的格子、放錯副檔名的圖、沒有的圖', () => {
  const C = (t, pr = '') => `<w:tc><w:tcPr>${pr}</w:tcPr>${t}</w:tc>`, T = (rows) => `<w:tbl><w:tblPr/>${rows.map((r) => `<w:tr>${r.join('')}</w:tr>`).join('')}</w:tbl>`;
  assert.deepEqual(read(T([[C(P(R('兩欄')), '<w:gridSpan w:val="2"/>'), C(P(R('C'), '<w:jc w:val="right"/>'))], [C(P(R('兩列')), '<w:vMerge w:val="restart"/>'), C(P(R('甲')) + P(R('乙'))), C(P(R('右'), '<w:jc w:val="right"/>'))], [C(P(''), '<w:vMerge/>'), C(T([[C(P(R('內')))]])), C(P(''))]])), ['table {"rows":[["兩欄","","C"],["兩列","甲\\n乙","右"],["兩列","內",""]],"header":false,"align":[null,null,"right"]}']);
  const pic = (id, w) => `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${w}" cy="900000"/><wp:docPr id="1" name="圖" descr="貓"/><a:graphic><a:graphicData><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="${id}"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const r = docxToBlocks(docx(P(pic('p1', 2700000)) + P(R('圖 1'), '<w:pStyle w:val="Caption"/>') + P(pic('p9', 1)) + P(R('註') + '<w:r><w:footnoteReference w:id="2"/></w:r>'), { 'word/media/image1.jpg': PNG, 'word/footnotes.xml': part('footnotes', `<w:footnote w:type="separator" w:id="0">${P('')}</w:footnote><w:footnote w:id="2">${P(R('說明', '<w:b/>'))}</w:footnote>`) }, '<Relationship Id="p1" Type="http://x/image" Target="media/image1.jpg"/><Relationship Id="p9" Type="http://x/image" Target="media/none.png"/>'), { newId: (k) => k + '_固定' });
  assert.equal(r.images[0].mime, 'image/png', '看內容，不看副檔名'); assert.equal(r.images[0].id, 'blob_固定'); const [img, , ...rest] = r.blocks.length === 4 ? r.blocks : [r.blocks[0], null, ...r.blocks.slice(1)]; assert.deepEqual([img.blobId, img.alt, img.caption], ['blob_固定', '貓', '圖 1']); assert.ok(img.w > 30 && img.w < 60); assert.deepEqual(show(rest), ['paragraph "註[^1]"', 'paragraph "[^1]: **說明**"']);
});

test('打不開的檔：說得出是什麼、該怎麼辦', () => {
  const says = (b, re) => assert.throws(() => docxToBlocks(b), (e) => e.name === 'DocxError' && re.test(e.message), String(re));
  says(new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1]), /舊版的 \.doc/); says(new TextEncoder().encode('{\\rtf1 abc}'), /RTF/); says(new TextEncoder().encode('隨便的文字'), /不是 Word/); says(zip({ 'a.txt': 'x' }), /找不到 Word 的內文/); says(zip({ 'xl/workbook.xml': '<x/>' }), /Excel/); says(zip({ 'ppt/presentation.xml': '<x/>' }), /PowerPoint/);
  const whole = blocksToDocx({ title: '甲', blocks: [newBlock('paragraph', { content: '乙' })] }); says(whole.slice(0, whole.length >> 1), /不完整/); assert.equal(xmlText(findAll(parseXml('<a><b>1</b><b>2</b></a>'), 'b')[1]), '2');
});

test('一百頁的 Word 三秒內讀寫完', () => {
  const blocks = Array.from({ length: 6000 }, (_, i) => newBlock(['paragraph', 'bullet', 'numbered', 'heading', 'checkbox'][i % 5], { content: `第 ${i} 段，雨下了一整夜，**巷口**的燈還亮著，[書店](https://a.com/${i})的門半掩。` }));
  const t = cpu(), back = docxToBlocks(blocksToDocx({ title: '長', blocks })), ms = cpu() - t; assert.equal(back.blocks.length, blocks.length); assert.equal(back.blocks[4000].content, blocks[4000].content); assert.ok(ms < 3000, Math.round(ms) + ' ms');
});
