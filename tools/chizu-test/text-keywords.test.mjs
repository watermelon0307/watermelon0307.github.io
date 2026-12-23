// 關鍵詞、標籤、標題。
import test from 'node:test';
import assert from 'node:assert/strict';
import { keywords, suggestTags, suggestTitle } from '../../chizu/text/keywords.mjs';
import { SearchIndex } from '../../chizu/text/search.mjs';
import { CORPUS, VAULT_TAGS } from './text-corpus.test.mjs';

const doc = (id) => CORPUS.find((d) => d.id === id).text, width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
const EMPTY = /^(?:這個|那個|我們|你們|他們|可以|沒有|就是|因為|所以|但是|今天|明天|昨天|時候|覺得|如果|一個|什麼|怎麼|the|and|this|that|with|have|is|are)$/i;

test('關鍵詞：不會抽出「這個、我們、可以」，分數由高到低，數量照指定', () => {
  for (const d of CORPUS) {
    const list = keywords(d.text, { top: 8 });
    assert.ok(list.length <= 8 && list.every((k, i) => k.word && k.score > 0 && k.score <= 1 && (!i || k.score <= list[i - 1].score)), d.id);
    assert.ok(list.every((k) => !EMPTY.test(k.word)), `${d.id} ${list.map((k) => k.word)}`);
    assert.ok(list.every((k) => d.text.includes(k.word)), d.id); // 照原文的寫法
  }
  assert.ok(keywords(doc('bio-mitochondria'), { top: 5 }).some((k) => k.word === '粒線體'));
});

test('關鍵詞：給了整個資料庫的統計，每篇都有的詞會退到後面', () => {
  const ix = new SearchIndex();
  for (let i = 0; i < 40; i++) ix.add(i, { text: `專案進度更新：${['設計稿', '測試', '合約', '預算'][i % 4]}完成了。` });
  const text = '專案進度更新：插畫委外的合約談好了，插畫下週交稿。', rank = (list, w) => list.findIndex((k) => k.word.includes(w));
  const plain = keywords(text), aware = keywords(text, { corpus: ix });
  assert.ok(rank(aware, '插畫') === 0, aware.map((k) => k.word).join());
  assert.ok(rank(aware, '進度') < 0 || rank(aware, '進度') >= rank(plain, '進度'));
});

test('標籤：優先沿用既有的，近義詞、包含關係都認得，新標籤標示 isNew', () => {
  const tags = (text, existing) => suggestTags(text, { existing }).map((t) => t.tag);
  assert.equal(tags('下週二和設計部開會，討論首頁改版的時程，會議要準備簡報。', ['會議紀錄', '旅行'])[0], '會議紀錄');
  assert.equal(tags(doc('japanese-grammar'), ['日文', '料理'])[0], '日文');
  assert.equal(tags('今天的日語課學了動詞變化，日語文法好難。', ['日文'])[0], '日文');
  assert.equal(tags(doc('trip-kyoto'), ['旅行/日本', '工作'])[0], '旅行/日本');
  assert.deepEqual(tags('首爾四天三夜：第一天到弘大逛街，飯店在明洞，機場快線一小時。', ['旅行/日本', '工作']), ['旅行']); // 不是日本，就放在上一層
  for (const d of CORPUS) for (const t of suggestTags(d.text, { existing: VAULT_TAGS })) { assert.equal(t.isNew, !VAULT_TAGS.includes(t.tag), t.tag); assert.ok(t.score > 0 && t.score <= 1 && !/\s|#/.test(t.tag), t.tag); }
  assert.ok(suggestTags(doc('chem-acid'), { existing: [] }).every((t) => t.isNew));
  assert.deepEqual(suggestTags('', { existing: ['工作'] }), []);
  assert.deepEqual(suggestTags(null), []);
});

test('標籤：書名、片名裡的字不算主題', () => {
  assert.ok(!suggestTags('看了《海街日記》，四姊妹的生活拍得很細膩，配樂也好。', { existing: ['日記', '電影'] }).some((t) => t.tag === '日記'));
});

test('標題：40 篇都是 4–20 字寬', () => {
  for (const d of CORPUS) { const t = suggestTitle(d.text); assert.ok(width(t) >= 2 && width(t) <= 20, `${d.id}「${t}」`); assert.doesNotMatch(t, /^[#\s*-]|\n|[，、：]$/, d.id); }
});

// [內文, 標題要符合]
const TITLES = [
  ['# 首頁改版會議 12/22\n出席：小安', /^首頁改版會議/], ['今天跟客戶開會，討論了新合約的付款條件和交期，對方希望延後兩週。', /合約.*會議|會議.*合約/], ['- 牛奶\n- 雞蛋\n- 吐司\n- 衛生紙', /採買|購物/],
  ['牙刷\n毛巾\n護照\n充電器\n外套\n雨傘', /6 項/], ['讀完《被討厭的勇氣》，覺得課題分離很有用。', /被討厭的勇氣/], ['量子糾纏是指兩個粒子的狀態互相關聯，不管距離多遠，量測一個就會影響另一個。', /^量子糾纏/], ['```js\nconst a = 1;\n```', /程式碼/],
  ['https://example.com/a/very/long/path', /example\.com/], ['會議時間：12/30 14:00\n出席：小美、阿哲\n討論：下一季的行銷預算\n決議：增加影音廣告', /行銷預算.*會議/], ['媽媽：\n我到台北了，一切都好。', /媽媽/], ['主旨：請假申請\n您好，我下週三想請一天特休。', /^請假申請$/],
  ['一定要記得的事：\n1. 繳房租\n2. 回覆房東\n3. 換濾心', /記得的事/], ['# \n\n內文第一句話。', /^內文第一句話$/], ['日記', /^日記$/]
];
test(`標題：第一行是標題就用它；會議、清單、心得、連結各有取法（${TITLES.length} 種）`, () => { for (const [text, want] of TITLES) assert.match(suggestTitle(text), want); });

test('標題：空白回空字串，不會丟錯', () => { for (const x of ['', '  \n\n', null, undefined]) assert.equal(suggestTitle(x), ''); });
