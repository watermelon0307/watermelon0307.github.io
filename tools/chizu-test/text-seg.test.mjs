// 斷詞、斷句、字數、語言。人工切好的標準答案當對照；有沒有內建斷詞（Intl.Segmenter）兩條路都測。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { words, tokens, sentences, sentenceSpans, stats, language, useBuiltinSegmenter } from '../../chizu/text/seg.mjs';
import { fold } from '../../chizu/text/hans.mjs';
import { CORPUS } from './text-corpus.test.mjs';

const DIR = new URL('../../chizu/text/', import.meta.url);
const both = (name, fn) => { for (const on of [true, false]) test(`${name}（${on ? '有' : '沒有'}內建斷詞）`, () => { if (useBuiltinSegmenter(on) || !on) fn(on); useBuiltinSegmenter(true); }); };

// 人工切好的句子
const GOLD = [
  '我 今天 去 全聯 買 了 牛奶', '週五 前 把 簡報 寄給 客戶', '粒線體 是 細胞 的 能量 工廠', '老師 說 期末 報告 要 寫 三千字', '下雨 了 所以 沒 帶 傘',
  '這個 專案 的 時程 太 趕', '我們 明天 早上 開會 討論 預算', '他 把 房租 匯 給 房東', '通貨膨脹 讓 物價 上漲', '小明 在 圖書館 讀書',
  '冰箱 裡 還 有 雞蛋', '這 本 書 很 好看', '她 想 學 日文', '請 大家 準時 出席', '昨天 晚上 睡 得 很 好'
];
const cuts = (list) => { const out = new Set(); let at = 0; for (const w of list) { at += w.length; out.add(at); } return out; };

both('中文斷詞和人工答案的切點一致九成以上', () => {
  let hit = 0, mine = 0, gold = 0;
  for (const line of GOLD) {
    const want = line.split(' '), a = cuts(want), b = cuts(words(want.join('')));
    for (const c of b) if (a.has(c)) hit++;
    mine += b.size; gold += a.size;
  }
  const f1 = 2 * hit / (mine + gold);
  assert.ok(f1 >= 0.9, `F1 ${f1.toFixed(3)}`);
});

both('每個詞的位置都對得回原文，合起來不漏字', () => {
  for (const d of CORPUS) {
    let last = 0;
    for (const t of tokens(d.text, { spaces: true })) {
      assert.equal(d.text.slice(t.from, t.to), t.text);
      assert.ok(t.from >= last, d.id);
      assert.match(d.text.slice(last, t.from), /^#?$/); // 標籤的 # 不算在詞裡
      last = t.to;
    }
    assert.equal(last, d.text.length, d.id);
  }
});

both('網址、信箱、數字、表情、英文縮寫各自是一個詞', () => {
  const type = (s) => tokens(s).map((t) => `${t.text}/${t.type}`);
  assert.deepEqual(type('看 https://example.com/a?b=1。'), ['看/word', 'https://example.com/a?b=1/url', '。/punct']);
  assert.deepEqual(type('寄到 amy@example.org，謝謝').filter((t) => t.includes('@')), ['amy@example.org/email']);
  assert.deepEqual(type('3.14 1,234,567 14:30 62%'), ['3.14/num', '1,234,567/num', '14:30/num', '62%/num']);
  assert.deepEqual(type('👨‍👩‍👧‍👦👍🏽🇹🇼'), ['👨‍👩‍👧‍👦/emoji', '👍🏽/emoji', '🇹🇼/emoji']);
  assert.deepEqual(type('C++ Node.js don’t'), ['C++/latin', 'Node.js/latin', 'don’t/latin']);
  assert.deepEqual(type('#讀書 筆記 #a/b').filter((t) => t.endsWith('/tag')), ['讀書/tag', 'a/b/tag']);
  assert.deepEqual(type('全形ＡＢＣ１２３'), ['全形/word', 'ＡＢＣ１２３/latin']);
});

test('斷句：引號、括號、小數點、縮寫、清單都不會切錯', () => {
  assert.deepEqual(sentences('他說：「我不去。」然後走了。真的嗎？真的！'), ['他說：「我不去。」', '然後走了。', '真的嗎？', '真的！']);
  assert.deepEqual(sentences('Pi is 3.14. Dr. Lin said hi. OK?'), ['Pi is 3.14.', 'Dr. Lin said hi.', 'OK?']);
  assert.deepEqual(sentences('- 牛奶\n- 雞蛋\n\n下一段。'), ['牛奶', '雞蛋', '下一段。']);
  assert.deepEqual(sentences('等等……再說。'), ['等等……再說。']);
  assert.deepEqual(sentences(''), []);
  for (const d of CORPUS) for (const s of sentenceSpans(d.text)) assert.equal(d.text.slice(s.from, s.to).replace(/\s*\n\s*/g, ' '), s.text);
});

test('字數：中文算字、英文算單字，表情算一個，空白不算', () => {
  const s = stats('你好，世界。Hello world!\n\n第二段 123 👨‍👩‍👧‍👦');
  assert.deepEqual([s.words, s.sentences, s.paragraphs, s.readMinutes], [11, 3, 2, 1]);
  assert.equal(stats('👨‍👩‍👧‍👦').chars, 1);
  assert.deepEqual(stats(''), { chars: 0, words: 0, sentences: 0, paragraphs: 0, readMinutes: 0 });
  assert.equal(stats('字'.repeat(1350)).readMinutes, 3);
});

test('語言判斷：40 篇語料全對，混寫看主要語言', () => {
  for (const d of CORPUS) assert.equal(language(d.text), d.lang, d.id);
  assert.equal(language('今天用 React 寫了一個 component，但 state 一直跑掉'), 'zh-Hant');
  assert.equal(language('这个软件怎么用'), 'zh-Hans');
  assert.equal(language('今日はとても暑いです'), 'ja');
  assert.equal(language('오늘 날씨가 좋아요'), 'ko');
  assert.equal(language('12345 !!!'), 'other');
});

test('折疊：繁簡日同字、全形半形、大小寫視為相同，而且長度不變', () => {
  assert.equal(fold('會議資料庫'), fold('会议资料库'));
  assert.equal(fold('ＡＢｃ１２'), 'abc12');
  for (const d of CORPUS) assert.equal(fold(d.text).length, d.text.length);
});

test('怪輸入不會壞：null、只有符號、很長的一行、孤立的代理字元', () => {
  for (const x of [null, undefined, 123, '', ' \n\t', '。。。！！！', '\ud83d', '\u0000a', '((((']) assert.ok(Array.isArray(words(x)), String(x));
  const long = '這是一段沒有標點的文字'.repeat(4000), t = performance.now();
  assert.ok(words(long).length > 10000);
  assert.ok(performance.now() - t < 3000);
});

test('檔案規矩：詞庫 60 KB 以內、不用 lookbehind、沒有外部網址以外的依賴', () => {
  assert.ok(readFileSync(new URL('lexicon.mjs', DIR)).length <= 60 * 1024);
  for (const name of readdirSync(DIR).filter((f) => f.endsWith('.mjs'))) {
    const src = readFileSync(new URL(name, DIR), 'utf8');
    assert.doesNotMatch(src, /\(\?<[=!]/, `${name} 用了 lookbehind，iOS 16.2 會整個載不起來`);
    assert.ok(src.split('\n').length <= 900, `${name} 太長`);
    for (const m of src.matchAll(/(?:from|import\()\s*'([^']+)'/g)) assert.match(m[1], /^\.\.?\//, `${name} import 了 ${m[1]}`);
    assert.doesNotMatch(src, /\bDate\.now\(|new Date\(\)|Math\.random\(|localStorage|document\./, `${name} 應該是純函式`);
  }
});
both('同批重複內容的文字、位置與詞類跟逐筆分詞一致',()=>{
  const cutsByRun=new Map();
  for(const s of ['聚會記錄，咖啡三十元。','12:03，聚會記錄，咖啡三十元。','聚會記錄，咖啡三十元。聚會記錄','2026.12 喝咖啡、在家辦公','東京で楽しかったです。','喝咖啡、在家辦公','小林·一誠，東京で楽しかったです。']){
    assert.deepEqual(tokens(s,{cutsByRun}),tokens(s));
    assert.deepEqual(tokens(s,{spaces:true,cutsByRun}),tokens(s,{spaces:true}));
  }
  assert.ok(cutsByRun.size>0);
});

test('短詞與跨段長文的字形轉換一致，保留全形、重音和代理對的原位置', () => {
  const body = 'ＨèＬｌＯ芝芝🧀報銷軟體-１２３／ＡB'.repeat(260);
  const all = fold(body);
  assert.equal(all.length, body.length);
  for (let len = 1; len <= 10; len++) {
    const parts = [];
    for (let at = 0; at < body.length; at += len) parts.push(fold(body.slice(at, at + len)));
    assert.equal(parts.join(''), all);
  }
});
