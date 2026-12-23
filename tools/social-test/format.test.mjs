// 聊天排版（os/link/format.mjs）：純文字一個字都不能被改掉，明確的排版才轉。
//   node --test tools/social-test/format.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
class Node { constructor(type) { this.nodeType = type; this.childNodes = []; } }
class El extends Node { constructor() { super(1); this.classList = { add() {}, remove() {}, contains() {} }; this.style = {}; } setAttribute() {} addEventListener() {} append() {} }
globalThis.document = { createElement: () => new El(), createElementNS: () => new El(), createTextNode: () => new Node(3), styleSheets: [], head: { append() {} }, documentElement: new El() };
const { shield, links, long, mathy } = await import('../../os/link/format.mjs');
const { parse } = await import('../../os/social/markdown.mjs');
const tree = (s) => parse(shield(s), { chat: true });
/** 把樹變回一串：[b:粗體] 這樣的樣子，好比對 */
const say = (l) => l.map((x) => (typeof x === 'string' ? x : x.t === 'br' ? '\n' : x.t === 'code' || x.t === 'tex' ? '[' + x.t + ':' + x.v + ']' : x.t === 'a' ? (x.auto ? x.href : '[a:' + say(x.c) + ']') : '[' + x.t + ':' + say(x.c) + ']')).join('');
const show = (s) => tree(s).map((b) => (b.t === 'p' ? say(b.c) : b.t === 'h' ? '#' + say(b.c) : b.t)).join('|');

const PLAIN = [
  '3*4*5', '3 * 4 * 5 = 60', '尺寸是長*寬*高', 'a*b*c', '2**3**2', '_name_', '__init__', 'snake_case_name', '@_haru_ 早安', 'file_name_v2.png',
  '(*´∀`*)', '好耶 (*´∀`*) 明天見 (*´∀`*)', '(*ω*)', '*^_^*', '*O*', '*\\(^o^)/*', '\\(^o^)/', '\\(^o^)/ 你來了 \\(^o^)/', '¯\\_(ツ)_/¯', '(`Д`)', 'ヽ(`Д`)ﾉ', '(`・ω・´)ゞ 收到 (`・ω・´)ゞ', '_(:3」∠)_', 'T_T T_T', '-_-', '^_^ ^_^',
  '>_<', '>///<', '>.<', '> <', '>w< 好可愛', '> 100 元的不要', '>>> 你看', '~~晚安~~', '謝謝你~~今天好開心~~', '好~~~~~', '~~~撒花~~~', '真的假的 ==你認真 ==', '==什麼鬼==', '= =',
  '1. 好', '3. 對\n5. 不行', '1. A\n1. B', '- 嗯', '-1', '+1\n+1', '# 好', '#1 推薦', '---', '***', '你這個***', '去**的，他**的', '他**，你**', 'f**k that s**t', '哈哈\n***\n哈哈',
  '$5 和 $10', 'US$100-$200', '賺$$ 花$$', '$TSLA$ 漲了', '($_$)', '$$$ 好貴 $$$', '[笑]', '[[好耶]]', '[注](備註)', '<br> 是換行', '&amp; 是什麼', '<u>底線</u>', 'it`s ok, that`s it', '* 注意', '5*3', '*1 *2',
  '14:00 - 16:00', '2026. 12. 23', '12. 聖誕夜前一天', 'A | B | C', '好|不好\n1|2', 'C:\\Users\\haru\\*', '10*10 的 *', '--', '- - -', '標題\n---', '「*」是星號'
];
test('純文字：' + PLAIN.length + ' 句一個字都不動', () => { for (const s of PLAIN) assert.equal(shield(s), null, s); });

test('明確的排版：', () => {
  const T = { '這是**重點**喔': '這是[b:重點]喔', '**重點**': '[b:重點]', '我說 *真的* 很累': '我說 [i:真的] 很累', '*抱抱*': '[i:抱抱]', '原價 ~~500~~ 300': '原價 [s:500] 300', '跑 `npm test`': '跑 [code:npm test]', '用`npm`裝': '用[code:npm]裝', '***一定要***': '[i:[b:一定要]]', '**粗 *斜* 粗**': '[b:粗 [i:斜] 粗]',
    '$x^2+1$ 等於': '[tex:x^2+1] 等於', '求 $\\frac{1}{2}$': '求 [tex:\\frac{1}{2}]', '設 $n$ 為整數': '設 [tex:n] 為整數', '看 [說明](https://a.com/b)': '看 [a:說明]', '**「好」**了': '[b:「好」]了', '**好！**你說': '[b:好！]你說' };
  for (const [s, want] of Object.entries(T)) { assert.ok(shield(s), s); assert.equal(show(s), want, s); }
});
test('區塊：標題、清單、勾選、引用、程式碼、表格、公式', () => {
  assert.equal(show('# 週末\n吃飯'), '#週末|吃飯'); assert.equal(show('要買：\n- 牛奶\n- 蛋'), '要買：|list'); assert.equal(show('1. 先\n2. 後\n然後回家'), 'list|然後回家');
  const l = tree('- [ ] 訂票\n- [x] 請假')[0]; assert.deepEqual(l.items.map((x) => x.on), [false, true]); assert.equal(tree('- [ ] 只有一件')[0].t, 'list');
  assert.equal(show('> 你說好的\n我記得'), 'quote|我記得'); assert.equal(show('>你說好的'), 'quote'); assert.equal(tree('```js\na * b * c\n```')[0].v, 'a * b * c');
  const t = tree('| 日期 | 誰 |\n|---|---|\n| 6/1 | _haru_ |'); assert.equal(t[0].t, 'table'); assert.equal(say(t[0].rows[0][1]), '_haru_'); assert.equal(tree('$$\nE=mc^2\n$$')[0].t, 'math'); assert.equal(show('上\n---\n下'), '上|hr|下');
  assert.equal(tree('1. a\n2. b\n   - c\n   - d\n3. e')[0].items.length, 3);
});
test('混在一起：排版旁邊的顏文字、算式、網址都還在', () => {
  assert.equal(show('**好耶** \\(^o^)/ ¯\\_(ツ)_/¯'), '[b:好耶] \\(^o^)/ ¯\\_(ツ)_/¯'); assert.equal(show('**尺寸** 3*4*5 _a_ [[x]] <u>y</u> &lt; $5'), '[b:尺寸] 3*4*5 _a_ [[x]] <u>y</u> &lt; $5');
  assert.equal(show('**看** https://a.com/x_y_z*1*'), '[b:看] https://a.com/x_y_z*1*'); assert.equal(show('- 3*4*5\n- (*´∀`*)').startsWith('list'), true); assert.equal(say(tree('- 3*4*5\n- (*´∀`*)')[0].items[1].kids[0].c), '(*´∀`*)');
  assert.equal(show('**a**\n>_<\n1. 好'), '[b:a]\n>_<\n1. 好');
});
test('很多沒收尾的符號不會卡住', () => { const t = Date.now(); for (const c of ['*', '**a', '`', '$', '[', '~~a', '> ', '- ', '|', '\\(']) shield(c.repeat(2000 / c.length)); assert.ok(Date.now() - t < 1500); });
test('網址與長度', () => {
  assert.deepEqual(links('看 https://a.com/b。好'), ['看 ', { href: 'https://a.com/b', text: 'https://a.com/b' }, '。好']); assert.deepEqual(links('https://a.com/(x).'), [{ href: 'https://a.com/(x)', text: 'https://a.com/(x)' }, '.']);
  assert.deepEqual(links('http://a.com javascript:alert(1) https://localhost'), ['http://a.com javascript:alert(1) https://localhost']); assert.deepEqual(links('https://a@b.com/x'), ['https://a@b.com/x']);
  assert.equal(long('好'.repeat(200)), false); assert.equal(long('好'.repeat(400)), true); assert.equal(long('a\n'.repeat(20)), true); assert.equal(mathy('5 和 '), false);
});

// 一行預覽（聊天列表、引用、收藏、書籤、提醒、訊息串）用的是 os/link-api.js 的 gist：同一批純文字也一個字都不能動
test('預覽：純文字不動，有排版的不露出記號', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../../os/link-api.js', import.meta.url), 'utf8')), from = src.indexOf('  function gist(s) {'), gist = new Function(src.slice(from, src.indexOf('\n  // ---------- 呼叫函式', from)) + '\nreturn gist;')();
  for (const s of PLAIN) assert.equal(gist(s), s, s);
  for (const [s, want] of [['**今天** 見', '今天 見'], ['今天**一定**要來', '今天一定要來'], ['## 行程\n- 早上集合\n- 中午吃飯', '行程 早上集合 中午吃飯'], ['- [ ] 買票 - [x] 訂房', '買票 訂房'], ['看這個 [連結](https://a.b/c) 喔', '看這個 連結 喔'], ['> 引用的話\n回覆', '引用的話 回覆'],
    ['| 項目 | 價錢 |\n| --- | ---: |\n| 布景 | 300 |', '項目 價錢 布景 300'], ['| 項目 | 價錢 | | --- | ---: | | 布景 | 300 |', '項目 價錢 布景 300'], ['| 項目 | 誰準備 | 價錢 | | --- |', '項目 誰準備 價錢'], ['說明 `npm i` 就好', '說明 npm i 就好'], ['這個 ~~不要~~ 要', '這個 不要 要'], ['說 *重點* 喔', '說 重點 喔'],
    ['```js\nconst a = 1\n```', 'const a = 1'], ['$$x = \\frac{a}{b}$$', '[公式]'], ['$$E = mc^2$$', 'E = mc^2'], ['大家注意 **這一次的活動真的真的非常非常重要所以請一定要準時到', '大家注意 這一次的活動真的真的非常非常重要所以請一定要準時到']]) assert.equal(gist(s).replace(/\s+/g, ' ').trim(), want, s);
  const t = Date.now(); for (const c of ['*', '**a', '`', '$', '[', '~~a', '> ', '- ', '|', '| a ', '# ']) gist(c.repeat(2000 / c.length)); assert.ok(Date.now() - t < 800, '很多記號不會卡住');
});
