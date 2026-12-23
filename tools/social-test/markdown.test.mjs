// Markdown 與公式（os/social/markdown.mjs、tex.mjs）：別人寫的字不會變成程式、不會把手機卡住、每一塊知道自己是第幾行。
//   node --test tools/social-test/markdown.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// ---------- 夠用的假 DOM：只記得建了什麼節點。碰到 innerHTML 就丟出錯誤 ----------
class Node { constructor(type) { this.nodeType = type; this.childNodes = []; this.parentNode = null; } get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((x) => x.textContent).join(''); } }
class Text extends Node { constructor(v) { super(3); this.nodeValue = v; } }
class El extends Node {
  constructor(tag) { super(1); this.nodeName = tag.toUpperCase(); this.attrs = {}; this.on = {}; const set = new Set(); this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c) }; this.style = { setProperty() {}, removeProperty() {} }; this.set = set; }
  get className() { return [...this.set].join(' '); }
  setAttribute(k, v) { this.attrs[k] = v; } removeAttribute(k) { delete this.attrs[k]; } getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(k, f) { this.on[k] = f; }
  append(...n) { for (const x of n) { this.childNodes.push(typeof x === 'string' ? new Text(x) : x); } }
  set innerHTML(_) { throw new Error('不能用 innerHTML'); } set outerHTML(_) { throw new Error('不能用 outerHTML'); } insertAdjacentHTML() { throw new Error('不能用 insertAdjacentHTML'); }
}
globalThis.document = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), createTextNode: (v) => new Text(String(v)), styleSheets: [], head: { append() {} }, documentElement: new El('html') };
const { md, line, parse, plain, outline, refs, isRich, tex, inline, safeURL } = await import('../../os/social/markdown.mjs');

const all = (list, out = []) => { for (const x of [].concat(list)) { out.push(x); all(x.childNodes, out); } return out; };
const tags = (list) => all(list).filter((x) => x.nodeType === 1).map((x) => x.nodeName);
const text = (list) => [].concat(list).map((x) => (typeof x === 'string' ? x : x.textContent)).join('');
const links = (list) => all(list).filter((x) => x.nodeName === 'A' && x.attrs.href);
const quick = (name, fn, ms = 900) => { const t = performance.now(); const r = fn(); const d = performance.now() - t; assert.ok(d < ms, `${name}：${Math.round(d)}ms`); return r; };

test('HTML 只是字，不會變成標籤', () => {
  const evil = '<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n<iframe src="https://a.b"></iframe> <svg onload=1> <b onclick=1>x</b>';
  const n = md(evil); assert.ok(!tags(n).some((t) => /^(SCRIPT|IMG|IFRAME|SVG|B|OBJECT|STYLE)$/.test(t)));
  assert.ok(text(n).includes('<script>alert(1)</script>') && text(n).includes('onerror=alert(1)'));
  for (const x of all(n)) if (x.nodeType === 1) for (const k in x.attrs) assert.ok(!/^on/i.test(k));
});
test('連結只收 https；帳號密碼、別的協定、假的網址文字都擋', () => {
  for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'http://example.com', 'file:///etc/passwd', 'vbscript:x', '//evil.example', 'https://user:pw@example.com/', 'https://localhost/', ' java\tscript:1', 'blob:https://a.b/c', '&#106;avascript:1']) assert.equal(links(md(`[點我](${u})`)).length, 0, u);
  const [ok] = links(md('[說明](https://example.com/a_(b)?q=1#x "標題")')); assert.equal(ok.attrs.href, 'https://example.com/a_(b)?q=1#x'); assert.match(ok.attrs.rel, /noopener/); assert.match(ok.attrs.rel, /noreferrer/);
  assert.match(text(md('[https://bank.example.com](https://evil.example.net/login)')), /evil\.example\.net/);   // 看到的和去的不一樣：寫出真的
  assert.equal(links(md('看 https://example.com/x_y，很好。(https://example.com/z)')).map((a) => a.attrs.href).join(' '), 'https://example.com/x_y https://example.com/z');
  assert.equal(safeURL('https://例子.測試/路徑').startsWith('https://xn--'), true); assert.equal(safeURL('nope'), '');
  assert.equal(links(md('[[另一頁]]')).length, 0);
});
test('外面的圖不會自動載入；自己的圖才放', () => {
  const far = md('![小貓](https://example.com/cat.png)'); assert.ok(!tags(far).includes('IMG')); assert.equal(links(far)[0].attrs.href, 'https://example.com/cat.png');
  assert.ok(tags(md('![小貓](https://example.com/cat.png)', { remote: true })).includes('IMG'));
  const own = md('![小貓](pic:1)', { img: (s) => (s === 'pic:1' ? 'data:image/png;base64,AAAA' : null) }); assert.ok(tags(own).includes('IMG'));
  assert.ok(!tags(md('![x](javascript:1)')).includes('IMG'));
});
test('一般打字不會被當成格式', () => {
  for (const s of ['a_b_c_d', '5*3*2=30', '$5 和 $10', '價錢$5，$6', '100~200', 'C# 與 F#', '1 < 2 & 3 > 2', 'snake_case_name', '2024.12.23 開會', '＊注意', 'x ** y', '-_-', '^_^']) { const n = parse(s); assert.ok(n.length === 1 && n[0].t === 'p' && n[0].c.every((x) => typeof x === 'string'), s + ' → ' + JSON.stringify(n)); }
  assert.ok(!isRich('¯\\_(ツ)_/¯')); assert.ok(!isRich('謝謝你~~今天好開心~~')); assert.ok(!isRich('嗨\n今天如何？ https://example.com/a')); assert.ok(isRich('**重點**')); assert.ok(isRich('- 牛奶\n- 蛋')); assert.ok(isRich('$x^2$'));
  assert.deepEqual(inline('謝謝你~~今天好開心~~', { chat: true }), ['謝謝你~~今天好開心~~']);
  assert.deepEqual(parse('標題文字\n---').map((b) => b.t), ['p', 'hr']);   // 不會把前一行變成大標題
});
test('中文旁邊的粗體、斜體、巢狀', () => {
  const kind = (s) => inline(s).filter((x) => typeof x !== 'string').map((x) => x.t).join('');
  assert.equal(kind('中文**粗體**中文'), 'b'); assert.equal(kind('**「引號」**接著字'), 'b'); assert.equal(kind('他說**「好」**，然後*走了*。'), 'bi'); assert.equal(kind('==螢光==和~~刪除~~'), 'ms');
  const [x] = inline('**粗*斜*粗**'); assert.equal(x.t, 'b'); assert.equal(x.c[1].t, 'i'); const [y] = inline('***都有***'); assert.equal(y.t + y.c[0].t, 'ib');
  assert.deepEqual(inline('**沒收尾 *一半'), ['**沒收尾 *一半']); assert.deepEqual(inline('\\*不是\\*'), ['*不是*']);
});
test('清單、勾選、引用、提示框', () => {
  const [l] = parse('- [x] 做好了\n- [ ] 還沒\n  - 裡面\n    1. 更裡面\n- 普通'); assert.equal(l.items.length, 3); assert.deepEqual(l.items.map((x) => x.on), [true, false, null]); assert.equal(l.items[1].kids[1].items[0].kids[1].num, true);
  const hits = []; const n = md('- [x] 甲\n- [ ] 乙', { task: (...a) => hits.push(a) }); const box = all(n).filter((x) => x.attrs?.role === 'checkbox'); assert.equal(box.length, 2); box[1].__p.on.click({}); assert.deepEqual(hits, [[1, true, 1]]);
  assert.equal(parse('3. 三\n4. 四')[0].start, 3); assert.equal(parse('- 甲\n\n- 乙')[0].items.length, 2); assert.equal(parse('- 甲\n* 乙').length, 2);
  assert.equal(parse('> 一\n> > 二')[0].kids[1].kids[0].t, 'p'); const [c] = parse('> [!warning] 小心\n> 內容'); assert.equal(c.kind, 'warning'); assert.equal(c.kids[0].c[0], '內容');
});
test('表格：對齊、少的補空、多的丟掉、很長也排得完', () => {
  const [t] = parse('| 名字 | 錢 |\n|:-:|--:|\n| 甲 | 1 | 多的 |\n| [[頁|字]] |\n| a \\| b | x<br>y |'); assert.deepEqual(t.align, ['center', 'right']); assert.equal(t.rows[0].length, 2); assert.equal(t.rows[1][0][0].label, '字'); assert.deepEqual(t.rows[2][0], ['a | b']); assert.equal(t.rows[2][1][1].t, 'br');
  const wide = '| ' + Array.from({ length: 20 }, (_, i) => '欄' + i).join(' | ') + ' |', long = wide + '\n|' + '---|'.repeat(20) + '\n' + (wide + '\n').repeat(500);
  const n = quick('500 列 × 20 欄', () => md(long), 2500); assert.equal(tags(n).filter((x) => x === 'TD').length, 10000); assert.ok(n[0].className.includes('md-tbl'));
  assert.equal(parse('沒有 | 表格\n只是一條線')[0].t, 'p');
});
test('每一塊知道自己是第幾行到第幾行，接起來就是原文', () => {
  const src = '# 標題\n\n第一段\n第二行\n\n- 一\n- 二\n\n  還是二\n\n```js\nlet a\n\n```\n> 引用\n接著\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n$$\nx\n$$\n---\n![圖](pic:1)\n\n[^1]: 註\n結尾'; const L = src.split('\n'), T = parse(src);
  let at = 0; for (const b of T) { assert.ok(b.from >= at && b.to > b.from, JSON.stringify(b)); for (let i = at; i < b.from; i++) assert.equal(L[i].trim(), ''); at = b.to; } for (let i = at; i < L.length; i++) assert.equal(L[i].trim(), '');
  assert.deepEqual(T.map((b) => b.t), ['h', 'p', 'list', 'code', 'quote', 'table', 'math', 'hr', 'fig', 'note', 'p']);
});
test('目錄、提到的頁與圖、純文字', () => {
  const s = '# 一 **粗**\n\n## 二\n\n[[甲]] [[乙#段落|顯示]] ![圖](pic:9) ![[照片.png]] #標籤 [x](https://a.example/b)\n\n> [[引用裡的]]\n\n- [[清單裡的]]\n\n`[[不算]]`';
  assert.deepEqual(outline(s).map((x) => [x.level, x.text, x.n]), [[1, '一 粗', 0], [2, '二', 1]]);
  const r = refs(s); assert.deepEqual(r.pages.map((x) => x.name), ['甲', '乙', '引用裡的', '清單裡的']); assert.equal(r.pages[1].at, '段落'); assert.deepEqual(r.pics.map((x) => x.src), ['pic:9', '照片.png']); assert.deepEqual(r.tags, ['標籤']); assert.deepEqual(r.urls, ['https://a.example/b']);
  assert.equal(plain('# 標題\n\n**粗** [連](https://a.example) `碼` $x^2$'), '標題 粗 連 碼 x^2'); assert.equal(plain('一二三四五六', 4), '一二三四…'); assert.equal(plain('![](pic:1)'), '〔圖片〕');
});
test('一堆沒收尾的符號、很深的巢狀：都很快、不會爆', () => {
  const N = 40000;
  for (const s of ['*', '**', '_', '`', '``` ', '[', '![', ']', '$', '$$ ', '\\', '<', '<u>', '~~', '==', '&', '|', '[[', '(', 'https://', '#', '*a ', '**a', '_a ', '`a', '[a](', '![a](', '<u>a', '\\(', '\\[a', '[a](<', '|[[a', '$a', '~~a ', '[^', '> ', '- ', '1. ', '#a ', ' \n', '\n> ', '\n- ', '\n|-|', '*_~=`[$<', '**_a_']) quick(JSON.stringify(s) + '×' + N, () => parse(s.repeat(N), { tags: true }), 1500);
  quick('引用一萬層', () => md('>'.repeat(10000) + ' 底')); quick('清單兩千層', () => parse(Array.from({ length: 2000 }, (_, i) => '  '.repeat(i) + '- x').join('\n')), 3000);
  quick('括號一萬層', () => inline('['.repeat(10000) + ']'.repeat(10000))); quick('粗斜交錯', () => inline('**a *b '.repeat(4000) + ' c* d**'.repeat(4000)), 2500);
  quick('二十萬字', () => plain('這是一段普通的字，沒有特別的東西。'.repeat(12000)), 1500);
  const deep = (n, d = 0) => (n.nodeType !== 1 ? d : Math.max(d, ...n.childNodes.map((c) => deep(c, d + 1)))); assert.ok(deep(md('>'.repeat(500) + ' x')[0]) < 40);
});
test('公式：看得懂的排好，看不懂的原樣印，亂打也不會壞', () => {
  assert.equal(tex('a^2 + b_1').attrs.role, 'math'); assert.match(tex('\\alpha\\le\\beta').textContent, /α≤β/); assert.match(tex('\\frac{1}{2}').textContent, /12/); assert.match(tex('\\foo').textContent, /\\foo/);
  assert.match(tex('\\text{如果 } x').textContent, /如果 /); assert.match(tex('\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}').textContent, /1234/);
  for (const s of ['', '^', '_', '^^^^', '{', '}', '{{{{', '}}}}', '\\frac', '\\frac{', '\\sqrt[', '\\left(', '\\right)', '\\begin{matrix}', '\\begin{nope}', '\\end{matrix}', '\\\\', '&&&', "''''", '\\text{', '\\hat', '\\not', '\\left\\left\\left', '\\binom', '%x', '\\'.repeat(9), 'x^{y^{z^{w}}}']) assert.ok(tex(s, { display: true }), s);
  for (const s of ['{', '\\frac{', '\\sqrt{', '\\left(', '^{', '\\hat', '\\begin{matrix}', 'a&\\\\', '\\text{\\', "'"]) quick('公式 ' + s, () => tex(s.repeat(5000)), 400);
  assert.ok(!tags(tex('\\text{<img src=x onerror=1>}')).includes('IMG'));
  assert.equal(line('$x$ 和 $5').length, 2);
});
