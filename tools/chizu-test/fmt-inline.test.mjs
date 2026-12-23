// 行內 Markdown：中文旁邊的粗體、使用者打的符號不被吃掉、token 寫回文字再讀回來要一樣
import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineTokens, inlineText, tokensToInline, tokensText, inlineRuns, sameInline } from '../../chizu/fmt/blocks.mjs';

// token 樹寫成一行好比對：粗體("重點") → bold("重點")
const show = (list) => list.map((k) => (k.t === 'text' ? JSON.stringify(k.text) : k.children ? `${k.t}${k.color ? ':' + k.color : ''}${k.href ? '→' + k.href : ''}(${show(k.children)})` : `${k.t}<${[k.target, k.src, k.heading && '#' + k.heading, k.block && '^' + k.block, k.alias && '=' + k.alias, k.w && 'w' + k.w, k.h && 'h' + k.h, k.display && 'D', ['code', 'math', 'image'].includes(k.t) && k.text].filter(Boolean).join('|')}>`)).join(' ');
const check = (table) => { for (const [text, want] of table) assert.equal(show(inlineTokens(text)), want, text); };

test('中文旁邊的粗體、斜體', () => check([
  ['這是**重點**，', '"這是" bold("重點") "，"'], ['**「引號」**', 'bold("「引號」")'], ['這是**「引號」**後面', '"這是" bold("「引號」") "後面"'], ['他說**「好。」**然後走了', '"他說" bold("「好。」") "然後走了"'],
  ['***粗斜***字', 'italic(bold("粗斜")) "字"'], ['**粗*斜*粗**中文', 'bold("粗" italic("斜") "粗") "中文"'], ['中文*斜***粗**字', '"中文" italic("斜") bold("粗") "字"'], ['價格*不含稅*，長**寬**高', '"價格" italic("不含稅") "，長" bold("寬") "高"'],
  ['~~刪除~~==螢光==', 'strike("刪除") mark("螢光")'], ['**a**b**c**', 'bold("a") "b" bold("c")'], ['Hyper**T**ext', '"Hyper" bold("T") "ext"'], ['**粗\n跨行**', 'bold("粗" br<> "跨行")'], ['「**（註）**」', '"「" bold("（註）") "」"']
]));

test('使用者打的符號原樣留著', () => {
  for (const s of ['my_file_name', '__init__.py 和 _private_', 'C# 和 F#', '#1 名', '5 * 3 * 2', '2*3*4', 'a*b*c', 'src/*.js 和 lib/*.ts', '(*^▽^*)', '(*´∀｀*)', '*_*', '/*註解*/', 'a==b||c==d', 'a == b && c == d', '花了$100元，找$5塊', 'NT$20,000 和 US$6', '$PATH:$HOME', '#FFD66B', 'a#b', '今天#沒空格', 'List<String>', '1 < 2 > 0', 'a<b>c', '((a+b)*c)', '[[1,2],[3,4]]', '[a]] ]b[ [[]]', '[文字](javascript:alert(1))', '[x](data:text/html,1)', '**未關閉 *也未', '`沒關', '100%% 真的 100%%', 'x^2 與 y_1', '~波浪~', '[不]{foo}', '^_^', '3 > 2', 'AT&T &amp', '- 不是清單', '。。。***。。。'])
    assert.equal(show(inlineTokens(s)), JSON.stringify(s), s);
});

test('每一種語法', () => check([
  ['`a*b*c` `` a`b ``', 'code<a*b*c> " " code<a`b>'], ['$x^2$ 與 $$\\frac12$$', 'math<x^2> " 與 " math<D|\\frac12>'], ['面積$長 \\times 寬$', '"面積" math<長 \\times 寬>'],
  ['[文字](https://a.com "說明")', 'link→https://a.com("文字")'], ['[**粗**連[內]{u}](https://b.com)', 'link→https://b.com(bold("粗") "連" underline("內"))'], ['[a](x(1)y)', 'link→x(1)y("a")'], ['[a](</x y>)', 'link→/x y("a")'], ['![說明|200x100](a.png)', 'image<a.png|w200|h100|說明>'],
  ['[[筆記]] [[筆記#標題|顯示]] [[筆記#^abc]] [[#本頁]]', 'wiki<筆記> " " wiki<筆記|#標題|=顯示> " " wiki<筆記|^abc> " " wiki<#本頁>'], ['![[圖.png|300]]![[筆記#段]]', 'embed<圖.png|w300> embed<筆記|#段>'], ['((b_ab12cd34))', 'blockref<b_ab12cd34>'],
  ['#標籤 (#學校/數學) #100天', 'tag<標籤> " (" tag<學校/數學> ") " tag<100天>'], ['[底]{u}[紅]{c=strawberry}[全]{u c=taro bg=sea}', 'underline("底") color:strawberry("紅") underline(color:taro(bg:sea("全")))'],
  ['請看https://a.com/起司，謝謝', '"請看" link→https://a.com/起司("https://a.com/起司") "，謝謝"'], ['(https://a.com/b_(c))。', '"(" link→https://a.com/b_(c)("https://a.com/b_(c)") ")。"'], ['www.a.com 寄到foo@bar.com吧', 'link→https://www.a.com("www.a.com") " 寄到" link→mailto:foo@bar.com("foo@bar.com") "吧"'], ['<https://x.com><a@b.com>', 'link→https://x.com("https://x.com") link→mailto:a@b.com("a@b.com")'],
  ['H<sub>2</sub>O x<sup>2</sup><kbd>Ctrl</kbd>', '"H" sub("2") "O x" sup("2") kbd("Ctrl")'], ['<u>底</u><mark>螢</mark><span style="color:red">紅</span>', 'underline("底") mark("螢") color:strawberry("紅")'], ['第一<br>第二\n第三', '"第一" br<> "第二" br<> "第三"'], ['<b>粗<i>斜</i></b>', 'bold("粗" italic("斜"))'],
  ['註[^1]^[直接 *寫*]', '"註" footnote<1> footnote("直接 " italic("寫"))'], ['\\*不是\\* \\# \\[a\\]', '"*不是* # [a]"'], ['前%%藏%%後<!-- c -->', '"前" comment<> "後" comment<>']
]));

test('純文字：看得到的才算', () => {
  assert.equal(inlineText('**重點** [[筆記#標題|顯示]] ![圖](a.png) `碼` #標籤 註[^1]%%藏%% H<sub>2</sub>O'), '重點 顯示 圖 碼 #標籤 註 H2O');
  assert.equal(inlineText('沒有語法'), '沒有語法'); assert.equal(inlineText(null), ''); assert.equal(tokensText(inlineTokens('甲**乙*丙*** 丁')), '甲乙丙 丁'); assert.deepEqual(inlineTokens(''), []);
});

test('一段一段的樣式（編輯器用）', () => {
  const runs = inlineRuns(inlineTokens('一**二*三***[四](https://a.com)')).map((r) => [r.text, [...r.marks.keys()].join('+')]);
  assert.deepEqual(runs, [['一', ''], ['二', 'bold'], ['三', 'bold+italic'], ['四', 'link']]);
  assert.ok(sameInline([wrap('bold', [T('a')]), wrap('bold', [T('b')])], inlineTokens('**ab**')), '看起來一樣就算一樣'); assert.ok(!sameInline(inlineTokens('**a**'), inlineTokens('*a*')));
});

// ── 往返 ──
const MARKS = ['bold', 'italic', 'strike', 'mark', 'underline', 'color', 'bg', 'sub', 'sup', 'kbd', 'link'];
const wrap = (m, children) => ({ t: m, children, ...(m === 'color' ? { color: 'taro' } : m === 'bg' ? { color: 'matcha' } : m === 'link' ? { href: 'https://a.com/x(1)' } : {}) });
const T = (text) => ({ t: 'text', text });
const again = (tokens) => { const s = tokensToInline(tokens), back = inlineTokens(s); return sameInline(tokens, back) ? null : `${JSON.stringify(tokens).slice(0, 300)} → ${JSON.stringify(s)}`; };

test('所有樣式組合 × 各種前後文，寫出去讀回來都一樣', { timeout: 50000 }, () => {
  const around = [['', ''], ['這是', '，後面'], ['這是', '後面'], ['abc', 'def'], ['a ', ' b'], ['1', '2'], ['(', ')'], ['*', '*'], ['「', '」'], ['x.', '.y'], ['~', '~'], ['=', '='], ['[', ']'], ['a**', '**b'], ['`', '`'], ['$', '$'], ['#', '#'], ['\\', '\\']];
  const inner = ['重點', '「引號」', 'word', '(b)', '3', '*', 'a*b', '_x_', ' 前後空白 ', '`', ']', '\\', '$5', '！', '#1', 'https://q.com', 'a\nb', '<b>x</b>', '&amp;'];
  let n = 0;
  for (let mask = 0; mask < 1 << MARKS.length; mask++) {
    const list = MARKS.filter((_, i) => mask & (1 << i)), full = list.length <= 2;
    around.forEach(([a, b], i) => { if (!full && (mask + i) % 3) return; for (const x of full ? inner : [inner[(mask * 7 + i) % inner.length]]) { n++; assert.equal(again([T(a), ...list.reduceRight((c, m) => [wrap(m, c)], [T(x)]), T(b)]), null); } });
  }
  assert.ok(n > 30000);
});

const random = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
test('隨機的 token 樹、隨機的字串：寫出去讀回來一樣，再寫一次不會變', () => {
  const rnd = random(20261223), pick = (a) => a[Math.floor(rnd() * a.length)];
  const words = ['重點', '「引號」', 'word', '(b)', '3', '*', '_x_', ' ', '前 後', '`', ']', '[', '\\', '$5', '！', '#1', '#標', 'https://q.com', '\n', '<b>x</b>', '&amp;', '**', '~~', '==', '$', '((b_ab))', '[[', ']]', '![', '^[', '%%', '{u}', 'a@b.co', '<', '|', '😀', '，', '.', '-', 'C#'];
  const leaf = () => pick([{ t: 'code', text: pick(['x', 'a`b', '``', ' y ']) }, { t: 'math', text: '\\frac{1}{2}' }, { t: 'math', text: 'a+b', display: true }, { t: 'wiki', target: '筆記', alias: '顯示', heading: '標題' }, { t: 'tag', target: 'a/b' }, { t: 'br' }, { t: 'footnote', target: '1' }, { t: 'blockref', target: 'b_12ab' }, { t: 'image', src: 'a b.png', text: '圖|3', w: 300 }, { t: 'embed', target: '圖.png' }, { t: 'link', href: 'https://z.com/a', auto: true, text: 'https://z.com/a' }]);
  const tree = (depth) => Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => { const r = rnd(); return depth && r < 0.45 ? wrap(pick(MARKS), tree(depth - 1)) : r < 0.6 ? leaf() : T(pick(words) + (rnd() < 0.5 ? pick(words) : '')); });
  for (let i = 0; i < 12000; i++) assert.equal(again(tree(3)), null);
  const bits = ['*', '**', '_', '~~', '==', '`', '``', '$', '$$', '[', ']', '(', ')', '{u}', '{c=taro}', '(https://a.com)', '[[', ']]', '|', '#', '\\', '<b>', '</b>', '<u>', '</u>', '!', '^', '%%', ' ', '\n', 'a', 'b1', '中', '，', '「', '.', '2', '&lt;', 'https://b.com', '@', '((b_x1))', '<!-- c -->', '😀', ':', '/'];
  for (let i = 0; i < 25000; i++) { let s = ''; for (let j = 2 + Math.floor(rnd() * 14); j--;) s += pick(bits); const a = inlineTokens(s), out = tokensToInline(a), b = inlineTokens(out); assert.ok(sameInline(a, b), JSON.stringify([s, out])); assert.equal(tokensToInline(b), out, s); }
});

test('很長、很怪的輸入不會卡住', () => {
  for (const s of ['*'.repeat(20000), '['.repeat(20000), '**a '.repeat(6000), '[a]('.repeat(6000), '`'.repeat(9000) + 'a', '<b>'.repeat(5000), '$a'.repeat(9000), '![['.repeat(7000), '~~=='.repeat(5000), 'https://'.repeat(4000), '%%'.repeat(9001), '((b_'.repeat(6000), '[^'.repeat(9000), '\\'.repeat(20001), '_a_'.repeat(7000), '#'.repeat(20000)]) {
    const t = performance.now(); inlineTokens(s); const ms = performance.now() - t; assert.ok(ms < 1500, `${s.slice(0, 8)}… 花了 ${Math.round(ms)} ms`);
  }
});
