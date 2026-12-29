// Markdown ⇄ 區塊：每種寫法讀成什麼、寫回去再讀一樣、第二次寫出來一字不差、看不懂的原文保留
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mdToBlocks, blocksToMd, splitRow } from '../../chizu/fmt/md.mjs';
import { newBlock, toBlocks, walk, blocksToText, BLOCK_TYPES, sameInline, inlineTokens, listNumbers, hiddenIds, outline, cloneBlocks, mapAssets } from '../../chizu/fmt/blocks.mjs';
import { changedFields } from '../../chizu/fmt/md-typed.mjs';

// 區塊寫成一行一個好比對：縮排 種類 "內容" {和預設值不同的欄位}
const show = (blocks) => blocks.map((b) => {
  const f = changedFields(b), cols = b.type === 'columns' ? ' [' + b.cols.map((c) => c.w + ':' + show(c.blocks).join(' / ')).join(' | ') + ']' : '';
  delete f.content; if (cols) delete f.cols;
  return '  '.repeat(b.indent) + b.type + (b.content ? ' ' + JSON.stringify(b.content) : '') + cols + (Object.keys(f).length ? ' ' + JSON.stringify(f) : '');
});
const read = (md, opts) => show(mdToBlocks(md, opts).blocks);
const check = (table) => { for (const [md, ...want] of table) assert.deepEqual(read(md), want, JSON.stringify(md)); };

test('標題、段落、清單、待辦', () => {
  assert.equal(mdToBlocks('# 標題\n\n一段').title, '標題'); assert.deepEqual(read('# 標題\n\n一段\n接著 \n\n## 小標 ##'), ['paragraph "一段\\n接著"', 'heading "小標"']);
  assert.deepEqual(read('# 標題\n\n一段', { keepTitle: true }), ['heading "標題" {"level":1}', 'paragraph "一段"']); assert.equal(mdToBlocks('標題一\n===\n\n標題二\n---').title, '標題一');
  check([
    ['- 一\n  - 二\n    - 三\n- 四\n\n1. 甲\n2. 乙\n   1. 丙\n\n5. 從五開始', 'bullet "一"', '  bullet "二"', '    bullet "三"', 'bullet "四"', 'numbered "甲"', 'numbered "乙"', '  numbered "丙"', 'numbered "從五開始"'],
    ['* 星\n+ 加\n- 減', 'bullet "星"', 'bullet "加"', 'bullet "減"'], ['1. 甲\n  - 兩格縮排\n\t- Tab', 'numbered "甲"', '  bullet "兩格縮排"', '    bullet "Tab"'],
    ['- [ ] 待辦\n- [x] 做完 📅 2026-12-24\n- [/] 一半\n  - [ ] 裡面\n1. [ ] 有編號', 'checkbox "待辦"', 'checkbox "做完" {"checked":true,"due":"2026-12-24"}', 'checkbox "一半" {"mark":"/"}', '  checkbox "裡面"', 'checkbox "有編號" {"ordered":1}'],
    ['- 第一段\n\n  第二段\n\n  ```js\n  x\n  ```\n- 下一項', 'bullet "第一段"', '  paragraph "第二段"', '  code "x" {"lang":"js"}', 'bullet "下一項"'], ['1986. 那年\n\n- \n- 有字', 'numbered "那年" {"start":1986}', 'bullet', 'bullet "有字"'],
    ['第一行  \n第二行\\\n第三行', 'paragraph "第一行\\n第二行\\n第三行"'], ['#沒空格\n\n#標籤 開頭', 'paragraph "#沒空格"', 'paragraph "#標籤 開頭"'], ['***\n\n---\n\n* * *', 'divider', 'divider', 'divider'], ['　　全形空白開頭', 'paragraph "　　全形空白開頭"'], ['&copy; &amp; &#39;', 'paragraph "© & \'"']
  ]);
});

test('引用、提示框、收合、程式碼、數學', () => check([
  ['> 引用\n> 兩行\n>\n> 第二段', 'quote "引用\\n兩行\\n\\n第二段"'], ['> 一\n> > 二\n> - 三', 'quote "一"', '  quote "二"', '  bullet "三"'],
  ['> [!note] 標題\n> 內容\n\n> [!warning]\n> 小心', 'callout "**標題**\\n內容"', 'callout "小心" {"tone":"warn"}'], ['> [!question]- 收著\n> - 清單', 'toggle "收著" {"open":false,"callout":"question"}', '  bullet "清單"'], [':::tip\n提示\n:::', 'callout "提示" {"tone":"tip"}'],
  ['```js title="a"\nlet a = 1;\n\n```\n\n~~~\n```\n~~~\n\n````md\n```\n````', 'code "let a = 1;\\n" {"lang":"js","meta":"title=\\"a\\""}', 'code "```"', 'code "```" {"lang":"md"}'], ['```\n沒關起來\n\n還在', 'code "沒關起來\\n\\n還在"'], ['    縮排\n      碼\n\n段落', 'code "縮排\\n  碼"', 'paragraph "段落"'],
  ['```calc\n1+2\n```\n\n```mermaid\ngraph TD\nA-->B\n```\n\n```mindmap\n根\n  枝\n```', 'calc "1+2"', 'diagram "graph TD\\nA-->B"', 'mindmap "根\\n  枝"'], ['$$\nx^2\n$$\n\n$$y$$\n\n行內 $a$', 'math "x^2"', 'math "y"', 'paragraph "行內 $a$"']
]));

test('表格、圖片、嵌入、註腳、參照連結、HTML、區塊代號', () => {
  check([
    ['| 左 | 中 | 右 |\n|:--|:-:|--:|\n| a \\| b | **粗** | |\n| 少一格 |', 'table {"rows":[["左","中","右"],["a | b","**粗**",""],["少一格","",""]],"align":["left","center","right"]}'], ['無|頭\n-|-\n1|2|多', 'table {"rows":[["無","頭",""],["1","2","多"]],"align":[null,null,null]}'], ['| a |\n| - |\n下一行', 'table {"rows":[["a"]],"align":[null]}', 'paragraph "下一行"'],
    ['![說明](a.png)\n\n![說明|60%](a.png "題")\n\n[![圖](a.png)](https://b.com)\n\n![[圖.png|300]]', 'image {"caption":"說明","url":"a.png"}', 'image {"caption":"題","w":60,"url":"a.png","alt":"說明"}', 'image {"caption":"圖","url":"a.png","href":"https://b.com"}', 'image {"w":42,"url":"圖.png","px":300,"wiki":true}'],
    ['文字 ![](b.png) 中間', 'paragraph "文字 ![](b.png) 中間"'], ['![[錄音.mp3]]\n\n![[報告.pdf]]\n\n![[筆記#標題]]', 'audio {"title":"錄音.mp3","url":"錄音.mp3","wiki":true}', 'file {"name":"報告.pdf","url":"報告.pdf","wiki":true}', 'paragraph "![[筆記#標題]]"'],
    ['文字[^1]\n\n[^1]: 註腳\n    第二行', 'paragraph "文字[^1]"', 'paragraph "[^1]: 註腳\\n第二行"'], ['[a][r] [r] [沒有][x]\n\n[r]: https://a.com "題"', 'paragraph "[a](https://a.com \\"題\\") [r](https://a.com \\"題\\") [沒有][x]"'],
    ['<div align="center">\n<b>粗</b>\n</div>\n\n<details>\n<summary>展開</summary>\n\n內容\n\n</details>\n\n<!-- 註解 -->\n\n<hr>', 'raw "<div align=\\"center\\">\\n<b>粗</b>\\n</div>" {"format":"html"}', 'toggle "展開" {"open":false}', '  paragraph "內容"', 'raw "<!-- 註解 -->" {"format":"html"}', 'divider'], ['%%\n註解\n%%\n\n中 %%間%% 文', 'raw "%%\\n註解\\n%%" {"format":"markdown"}', 'paragraph "中 %%間%% 文"'],
    ['段落 ^abc\n\n- 項目 ^x-1\n\n| a |\n|---|\n\n^tbl', 'paragraph "段落" {"anchor":"abc"}', 'bullet "項目" {"anchor":"x-1"}', 'table {"rows":[["a"]],"align":[null],"anchor":"tbl"}'],
    ['<iframe src="https://www.youtube.com/embed/x" height="300"></iframe>', 'embed {"url":"https://www.youtube.com/embed/x","h":300}'], ['<!-- chizu:columns {"w":[60,40]} -->\n\n左\n\n<!-- chizu:col -->\n\n- 右\n\n<!-- chizu:end -->', 'columns [60:paragraph "左" | 40:bullet "右"]'], ['<!-- chizu {"color":"taro"} -->\n段落\n\n字 <!-- chizu {"align":"center"} -->', 'paragraph "段落" {"color":"taro"}', 'paragraph "字" {"align":"center"}']
  ]);
  assert.deepEqual(splitRow('| a \\| b | c |'), ['a | b', 'c']);
});

test('開頭的屬性：讀得到、改一欄只動那一行、看不懂的原樣寫回', () => {
  const md = '---\ntitle: 甲\ntags: [a, b]   # 註解\ndate: 2026-12-24\n---\n\n內文\n', d = mdToBlocks(md);
  assert.equal(d.title, '甲'); assert.deepEqual(d.frontmatter, { title: '甲', tags: ['a', 'b'], date: '2026-12-24' }); assert.equal(blocksToMd(d), md);
  assert.equal(blocksToMd({ ...d, frontmatter: { ...d.frontmatter, tags: ['a', 'c'] } }), md.replace('[a, b]', '[a, c]')); assert.equal(blocksToMd({ ...d, title: '乙' }), md.replace('甲', '乙'));
  const broken = '---\na: [1\nb: 2\n---\n內文\n', b = mdToBlocks(broken); assert.match(b.warnings[0], /看不懂/); assert.ok(blocksToMd(b).startsWith('---\na: [1\nb: 2\n---\n'));
  assert.deepEqual(read('---\n\n只是分隔線\n\n---'), ['divider', 'paragraph "只是分隔線"', 'divider']); assert.equal(mdToBlocks('---\n---\n內文').frontmatterText, '');
});

// 意思一樣就好：別的軟體會看錯的地方（例如沒配對的 <an-link>）寫檔時會補跳脫，字串不同、看起來一樣
function sameBlocks(a, b) {
  assert.equal(b.length, a.length);
  a.forEach((x, i) => {
    const y = b[i], texts = (k) => [k.content, k.caption, ...(k.rows || []).flat()].map((s) => String(s ?? '')), rest = (k) => { const f = changedFields(k); delete f.content; delete f.caption; if (f.rows) f.rows = f.rows.map((r) => r.length); return JSON.stringify([k.type, k.indent, f]); };
    assert.equal(rest(y), rest(x)); const p = texts(x), q = texts(y); p.forEach((s, j) => assert.ok(['code', 'math', 'raw', 'calc', 'diagram'].includes(x.type) ? s === q[j] : sameInline(inlineTokens(s), inlineTokens(q[j])), JSON.stringify([s, q[j]])));
  });
}
const SAMPLE = readFileSync(new URL('../../HANDOVER.md', import.meta.url), 'utf8');
test('往返：寫出來再讀一樣，第二次寫出來一字不差；看不懂的一字不改', () => {
  const doc = '# 冬至計畫\n\n今天要把**冬至**的事想清楚，包含 *採買*、~~舊的~~ 與 ==準時==。[紅字]{c=strawberry}、[底]{bg=matcha}、[線]{u}、`npm run`、H<sub>2</sub>O、[[採買|清單]] #節日/冬至 與註腳[^1]。\n\n## 採買\n\n- [x] 糯米粉 📅 2026-12-20\n- [ ] 芝麻\n  - [ ] 黑芝麻\n\n> [!tip] 小技巧\n> 水滾後加冷水\n\n> [!info]- 收起來\n> 裡面\n\n| 項目 | 金額 |\n| --- | ---: |\n| 糯米 \\| 粉 | 55 |\n\n![湯圓|60%](https://a.com/x.jpg)\n\n<section class="x">\n  <p>沒見過的</p>\n</section>\n\n%%\n只給自己看\n%%\n\n[^1]: 註腳的**內容**\n';
  assert.equal(blocksToMd(mdToBlocks(doc)), doc, '照我們排版寫的檔案，來回一字不差');
  for (const flavor of ['chizu', 'obsidian']) for (const src of [doc, SAMPLE]) { const one = mdToBlocks(src), a = blocksToMd(one, { flavor }), two = mdToBlocks(a), b = blocksToMd(two, { flavor }); assert.equal(b, a); assert.equal(two.blocks.length, one.blocks.length); if (flavor === 'chizu') sameBlocks(one.blocks, two.blocks); }
  for (const raw of ['<section class="x">\n  <p>沒見過的</p>\n</section>', '%%\n只給自己看\n%%', '<!-- 留言 -->', '[r]: https://沒有人用.com']) { assert.equal(mdToBlocks(raw).blocks[0].type, 'raw', raw); assert.equal(blocksToMd(mdToBlocks('前\n\n' + raw + '\n\n後')), '前\n\n' + raw + '\n\n後\n'); }
});

test('給別的軟體看的版本：顏色、底線、區塊引用換成大家都懂的寫法', () => {
  const md = (blocks, opts) => blocksToMd({ blocks }, { flavor: 'obsidian', ...opts });
  assert.equal(md([newBlock('paragraph', { content: '[紅]{c=strawberry}[底]{bg=matcha}[線]{u}' })]).replace(/#[0-9a-f]{6}/gi, '#…'), '<span style="color:#…">紅</span><span style="background-color:#…">底</span><u>線</u>\n');
  assert.match(md([newBlock('paragraph', { content: '整段', color: 'sea' })]), /^<span style="color:#[0-9a-f]{6}">整段<\/span>/i);
  const target = newBlock('paragraph', { content: '被引用' }); assert.equal(md([target, newBlock('paragraph', { content: `見 ((${target.id}))` })]), `被引用 ^${target.id.replace('b_', 'b-')}\n\n見 [[#^${target.id.replace('b_', 'b-')}]]\n`);
  assert.equal(md([newBlock('image', { blobId: 'blob_1', w: 50, caption: '圖' })], { asset: () => '附件/a b.png' }), '![[附件/a b.png|圖|360]]\n');
  const back = mdToBlocks(md([newBlock('paragraph', { content: '[紅]{c=strawberry}字' })])); assert.deepEqual(show(back.blocks), ['paragraph "<span style=\\"color:#' + /#(\w{6})/.exec(back.blocks[0].content)[1] + '\\">紅</span>字"']); assert.equal(inlineTokens(back.blocks[0].content)[0].color, 'strawberry');
});

test('![[嵌入]] 接到筆記庫裡的物件', () => {
  const vault = { resolve: (name) => (name === '圖.png' ? { kind: 'file', blobId: 'blob_A' } : name === '雨夜' ? { kind: 'note', id: 'note_1' } : null) };
  assert.deepEqual(read('![[圖.png]]\n\n![[雨夜]]\n\n![[雨夜#^abc]]\n\n![[沒有]]', { vault }), ['image {"blobId":"blob_A","wiki":true}', 'ref {"to":"note_1","view":"full","target":"雨夜"}', 'synced {"to":"note_1","blockId":"abc","target":"雨夜"}', 'paragraph "![[沒有]]"']);
});

test('AI 常寫的 \\( \\) 與 \\[ \\]：要開 tex 才算數學，程式碼裡的不動', () => {
  assert.deepEqual(read('設 \\(x\\)，則\\[ x^2 \\]成立\n\n\\[\n\\frac{a}{b}\n= c\n\\]\n\n`\\(x\\)`\n\n```\n\\[ a \\]\n```\n\n> \\[\n> z\n> \\]\n\n\\(100\\)元', { tex: true }), ['paragraph "設 $x$，則$$x^2$$成立"', 'math "\\\\frac{a}{b}\\n= c"', 'paragraph "`\\\\(x\\\\)`"', 'code "\\\\[ a \\\\]"', 'quote', '  math "z"', 'paragraph "100元"']);
  assert.deepEqual(read('\\[不是數學\\]'), ['paragraph "\\\\[不是數學\\\\]"']);
});

// ── 亂數區塊樹 ──
let seed = 20261223;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)], maybe = (p, o) => (rnd() < p ? o : {});
const BITS = ['一般文字', '**重點**', '**「引號」**', '*斜*', '# 井號', '- 減號', '1. 數字', '2) 括', '> 大於', '~~~', '---', '===', '|a|b|', '--- | ---', 'a | b', '<div>', '<b>粗</b>', '$x^2$', '[x]: http://a.com', '[^1]', '[ ] 框', '[!note] 提示', ':::info', '\\', '^abc', ' ', '\n', '\n', '\n\n', 'https://a.com', 'my_file_name', '&amp;', 'C#', '#標籤', '[[a|b]]', '((b_abcd1234))', '[字]{c=taro}', '`碼`', '2*3*4', '😀', '「', '」', '，', '[', ']', '(', ')', '![圖](a.png)', '    四格', '\t', '~~刪~~', '<br>', '--', '+', '*', '#', '1.'];
const words = () => { let s = '字'; for (let n = 1 + Math.floor(rnd() * 4); n--;) s += pick(BITS) + (rnd() < 0.3 ? ' ' : ''); return s; };
const FIELDS = {
  heading: () => ({ level: 1 + Math.floor(rnd() * 6), content: words() }), callout: () => ({ tone: pick(['note', 'tip', 'warn', 'idea', 'quote']), content: words() }), checkbox: () => ({ content: words(), checked: rnd() < 0.5, ...maybe(0.3, { due: '2026-12-24' }) }), numbered: () => ({ content: words(), ...maybe(0.15, { start: 7 }) }), toggle: () => ({ content: words(), open: rnd() < 0.5 }),
  code: () => ({ lang: pick(['', 'js', 'calc', 'mermaid']), content: pick(['let a = 1;', 'a\n\nb', '```\nx\n```', '~~~', '', '  縮排\n\ttab', '<!-- chizu:end -->']) }), math: () => ({ content: pick(['x^2', 'a\n\nb', '$$', '']) }), calc: () => ({ content: '1+2\n3' }), mindmap: () => ({ content: '根\n  枝' }), diagram: () => ({ content: 'A --> B' }), terminal: () => ({ content: 'ls' }), json: () => ({ content: '{"a":1}' }), divider: () => ({}),
  table: () => { const w = 1 + Math.floor(rnd() * 3); return { rows: Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => Array.from({ length: w }, () => (rnd() < 0.2 ? '' : words()))), align: Array.from({ length: w }, () => pick([null, 'left', 'right', 'center'])) }; }, image: () => ({ url: pick(['a.png', 'https://a.com/b c.jpg', '圖 (1).png']), caption: pick(['', '說明', '圖|3', '[括]']), w: pick([100, 50, 33]) }), gallery: () => ({ items: [{ url: 'a.png', caption: '一' }] }),
  audio: () => ({ url: 'a.mp3', title: '錄音' }), video: () => ({ url: 'v.mp4', title: '片' }), file: () => ({ blobId: 'blob_2', name: '報告.pdf', size: 10, mime: 'application/pdf' }), embed: () => ({ url: 'https://www.youtube.com/embed/x?a=1&b="2"' }), ref: () => ({ to: 'note_1' }), synced: () => ({ to: 'note_1', blockId: 'b_abcdefgh' }), dataview: () => ({ source: { kind: 'task' }, view: 'board' }), chart: () => ({ data: [{ 名: 'a|b', 值: 3 }] }), button: () => ({ label: '按--我>', action: { tool: 'x', args: { a: '-->' } } }), poll: () => ({ question: '吃什麼？', options: [{ text: '# 飯', votes: 2 }] }), form: () => ({ formId: 'f1' }), timer: () => ({ seconds: 95 }), ai: () => ({ mode: 'qa', prompt: '問', result: '答\n\n二' }), ink: () => ({ strokes: [[1, 2]] }), model3d: () => ({ blobId: 'blob_3' }), raw: () => ({ format: 'html', content: '<div class="x">\n  <p>hi</p>\n</div>' }),
  columns: (d) => ({ cols: Array.from({ length: 2 }, () => ({ w: 50, blocks: d ? tree(d - 1, 3) : [] })) })
};
function tree(depth, max = 7) { const out = []; let ind = 0; for (let n = 1 + Math.floor(rnd() * max); n--;) { ind = rnd() < 0.35 ? Math.min(6, ind + 1) : rnd() < 0.4 ? Math.max(0, ind - 1) : ind; const type = rnd() < 0.6 ? pick(['paragraph', 'bullet', 'numbered', 'checkbox', 'quote', 'callout', 'toggle', 'heading']) : pick(BLOCK_TYPES); out.push(newBlock(type, { ...(FIELDS[type]?.(depth) || { content: words() }), indent: ind, ...maybe(0.05, { color: 'taro' }), ...maybe(0.04, { anchor: 'mark-' + Math.floor(rnd() * 99) }) })); } return out; }

test('亂數組出來的筆記：每種區塊都不丟，第二次寫出來一字不差', { timeout: 50000 }, () => {
  assert.deepEqual(BLOCK_TYPES.filter((t) => !FIELDS[t] && !['paragraph', 'bullet', 'quote'].includes(t)), [], '每一種區塊都要測到');
  for (let i = 0; i < 2500; i++) {
    const blocks = tree(1), flavor = i % 4 ? 'chizu' : 'obsidian', one = blocksToMd({ title: '測試', blocks }, { flavor }), back = mdToBlocks(one), two = blocksToMd(back, { flavor }), three = blocksToMd(mdToBlocks(two), { flavor });
    assert.equal(three, two, one); assert.equal(back.title, '測試');
    const count = (list) => { const m = {}; walk(list, (b) => { if (!/^(?:paragraph|raw|image|math|heading|quote|bullet)$/.test(b.type)) m[b.type] = (m[b.type] || 0) + 1; }); return m; };
    if (flavor === 'chizu') assert.deepEqual(count(back.blocks), count(blocks), one);
  }
});

test('區塊工具：修外來資料、編號、收合、大綱、複製、換附件', () => {
  const b = toBlocks([{ type: 'paragraph', content: 5 }, { type: '沒有這種', content: 'x' }, null, '一行字', { type: 'heading', level: 99, content: '大' }, { type: 'table', rows: 'x' }, { type: 'bullet', indent: -3, content: '甲' }, { type: 'columns', cols: [{ blocks: [{ type: 'paragraph', content: '欄' }] }] }]);
  for (const x of b) { assert.match(x.id, /^b_[a-z0-9]{8}$/); assert.ok(x.indent >= 0 && x.indent <= 6); } blocksToMd(b); blocksToText(b); assert.ok(blocksToText(b).includes('欄'));
  const list = [newBlock('numbered', { content: '甲' }), newBlock('numbered', { content: '裡', indent: 1 }), newBlock('numbered', { content: '乙' }), newBlock('paragraph', { content: '隔開' }), newBlock('numbered', { content: '丙' })], n = listNumbers(list); assert.deepEqual(list.map((x) => n.get(x.id)), [1, 1, 2, undefined, 1]);
  const t = [newBlock('toggle', { content: '收', open: false }), newBlock('paragraph', { content: '藏', indent: 1 }), newBlock('paragraph', { content: '露' })]; assert.deepEqual([...hiddenIds(t)], [t[1].id]);
  assert.deepEqual(outline([newBlock('heading', { level: 2, content: '**一**' }), newBlock('paragraph'), newBlock('heading', { level: 3, content: '二' })]).map((h) => [h.level, h.text]), [[2, '一'], [3, '二']]);
  const p = newBlock('paragraph', { content: '甲' }), c = cloneBlocks([p, newBlock('paragraph', { content: `((${p.id}))` })]); assert.notEqual(c[0].id, p.id); assert.equal(c[1].content, `((${c[0].id}))`);
  assert.equal(mapAssets([newBlock('image', { url: 'asset:a.png' })], () => ({ blobId: 'blob_9' }))[0].blobId ?? mapAssets([newBlock('image', { url: 'asset:a.png' })], () => 'blob_9')[0].blobId, 'blob_9');
  assert.ok(sameInline(inlineTokens('a'), inlineTokens('a')));
  assert.equal(blocksToText(mdToBlocks('## 標題\n\n- [ ] **買**菜\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n%%藏%%').blocks), '標題\n買菜\na\tb\n1\t2');
});

test('奇怪的輸入不會壞、不會卡', () => {
  for (const s of ['', '\n\n\n', null, undefined, '\u0000', '\uFEFF# a', '- '.repeat(3000), '> '.repeat(3000) + 'x', '#'.repeat(5000), '|'.repeat(5000) + '\n' + '|-'.repeat(2500) + '|', '```'.repeat(2000), '<div>'.repeat(3000), '[a]: '.repeat(3000), '$$\n'.repeat(3001), '  '.repeat(5000) + 'x', '- a\n'.repeat(1).repeat(8000), '<!-- chizu:columns {"w":[1]} -->\n'.repeat(400), '<details>\n'.repeat(1500), '<!-- chizu {"type":"columns","cols":5} -->', '<!-- chizu {"indent":"x","type":"nope"} -->', '<!-- chizu {"__proto__":{"a":1}} -->\n字']) {
    const t = performance.now(), d = mdToBlocks(s), out = blocksToMd(d), ms = performance.now() - t; assert.equal(typeof out, 'string'); assert.ok(ms < 2500, `${String(s).slice(0, 20)}… ${Math.round(ms)} ms`);
  }
  assert.equal({}.a, undefined);
});

test('1 MB 的 Markdown 在 300 毫秒內讀完', () => {
  const part = '## 第一節\n\n雨下了一整夜，巷口的燈還亮著。**書店**的門半掩，裡面有人翻書的聲音，看 [[另一則|筆記]] 與 [網站](https://example.com)。\n\n- 第一項 #標籤\n  - 裡面\n- [ ] 待辦\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nThe quick brown fox jumps over the lazy dog, again and again, until the page is full.\n\n';
  const big = part.repeat(Math.ceil(1048576 / new TextEncoder().encode(part).length)), times = [];
  assert.ok(new TextEncoder().encode(big).length >= 1048576);
  for (let i = 0; i < 4; i++) { const t = performance.now(); mdToBlocks(big); times.push(performance.now() - t); }
  assert.ok(Math.min(...times) < 300, times.map(Math.round).join('、') + ' ms');
});

test('僅含特殊空格的縮排行仍會往下讀，也保留引用內的原文', () => {
  for (const ws of ['\u3000', '\u00a0', '\u2003', '\u2029']) {
    const direct = mdToBlocks('    ' + ws + '\n\n下一段', { segments: true });
    assert.deepEqual(direct.blocks.map(b => b.content), [ws, '下一段']);
    assert.ok(direct.segments.list.every(s => s.from < s.to));
    const nested = mdToBlocks('> \t\t' + ws + '\n\n> 第一句\n>\n> 第二句');
    assert.deepEqual(nested.blocks.map(b => [b.type, b.content]), [['quote', ''], ['code', '\t' + ws], ['quote', '第一句\n\n第二句']]);
  }
});

test('表格保留全形空格、跳脫與後置連結，補齊短列而不共用儲存格', () => {
  const blanks = ' '.repeat(25000);
  assert.deepEqual(splitRow('| \t甲' + blanks + '乙\t | 　項目  | \\|\\| |'), ['甲' + blanks + '乙', '　項目', '||']);
  const [task, table] = mdToBlocks('- [ ] 讀書 📅 2026-12-30\n\n| 大小 | 連結 |\n| :-- | --: |\n| 小\\|大 | [說明][x] |\n| 測試 |\n| 測試 |\n\n[x]: https://example.org').blocks;
  assert.equal(task.content, '讀書');
  assert.equal(task.due, '2026-12-30');
  assert.deepEqual(table.align, ['left', 'right']);
  assert.deepEqual(table.rows, [['大小','連結'], ['小|大','[說明](https://example.org)'], ['測試',''], ['測試','']]);
  table.rows[2][1] = '新內容';
  assert.equal(table.rows[3][1], '');
});

test('長引用中的段落按順序合併，代號、巢狀清單與下一段各自保留', () => {
  const main = Array.from({ length: 2000 }, (_, i) => '段落 ' + (i+1));
  const src = '> ' + main.join('\n>\n> ') + ' ^tail\n>\n> - 清單\n> - 另外\n\n最後一段';
  const [quote, first, second, next] = mdToBlocks(src).blocks;
  assert.equal(quote.content, main.join('\n\n'));
  assert.equal(quote.anchor, 'tail');
  assert.deepEqual([first, second, next].map(b => [b.type, b.indent, b.content]),
    [['bullet', 1, '清單'], ['bullet', 1, '另外'], ['paragraph', 0, '最後一段']]);
});

test('大型表格不把整張表展開成函式參數，最後一列能正常匯入再讀回', () => {
  const rows = 140000;
  const [table] = mdToBlocks('| 名稱 |\n| --- |\n' + '| 甲 |\n'.repeat(rows) + '| 末列 |').blocks;
  assert.equal(table.rows.length, rows + 2);
  assert.deepEqual(table.rows.at(-1), ['末列']);
  assert.deepEqual(newBlock('table', table).rows.at(-1), ['末列']);
});
