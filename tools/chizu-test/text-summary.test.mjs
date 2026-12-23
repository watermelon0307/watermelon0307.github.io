// 摘要：只用原文的句子、照原文順序、位置點得回去；清單和短文說「不需要摘要」。
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../../chizu/text/summary.mjs';
import { plain } from '../../chizu/text/lines.mjs';
import { CORPUS } from './text-corpus.test.mjs';

const doc = (id) => CORPUS.find((d) => d.id === id).text, bare = (s) => plain(s).replace(/\s+/g, '');
const LONG = CORPUS.filter((d) => !d.brief), width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0); // 英文字母算半個字寬

test('三種長度：短的一兩句、重點三到五條、詳細不超過原文', () => {
  for (const d of LONG) {
    const short = summarize(d.text), points = summarize(d.text, { mode: 'points' }), detail = summarize(d.text, { mode: 'detail' });
    assert.ok(short.needed && width(short.text) <= 95 && short.points.length <= 2, `${d.id} ${width(short.text)} 字`);
    assert.ok(points.points.length >= 2 && points.points.length <= 5, `${d.id} ${points.points.length} 條`);
    assert.ok(detail.text.length <= d.text.length && detail.text.length >= short.text.length, d.id);
  }
});

test('每一句都來自原文，順序不變，來源位置一對一', () => {
  for (const d of LONG) for (const mode of ['short', 'detail', 'points']) {
    const s = summarize(d.text, { mode });
    assert.equal(s.points.length, s.sourceSpans.length, d.id);
    s.points.forEach((p, i) => { const [a, b] = s.sourceSpans[i]; assert.ok(bare(d.text.slice(a, b)).includes(bare(p).replace(/^…|…$/g, '').slice(0, 10)), `${d.id} ${p}`); });
    assert.deepEqual(s.sourceSpans.map((x) => x[0]), s.sourceSpans.map((x) => x[0]).sort((a, b) => a - b));
    assert.equal(new Set(s.points).size, s.points.length);
  }
});

test('該不該摘要：40 篇都判斷正確，不需要時說得出原因', () => {
  for (const d of CORPUS) {
    const s = summarize(d.text);
    assert.equal(s.needed, !d.brief, d.id);
    if (!s.needed) assert.ok(s.reason, d.id);
  }
  const list = summarize('- [x] 買菜\n- [ ] 寄信\n- [ ] 洗車\n- [ ] 繳電費\n- [ ] 訂車票');
  assert.equal(list.needed, false);
  assert.match(list.text, /共 5 項，完成 1 項/);
});

test('可以自己指定長度', () => {
  const text = doc('econ-inflation');
  for (const max of [40, 80, 160]) assert.ok(summarize(text, { mode: 'detail', max }).text.length <= max + 1, String(max));
  assert.ok(summarize(text, { mode: 'points', max: 2 }).points.length <= 2);
});

test('沒有句號的長句、全英文、程式碼、空白都不會壞', () => {
  const run = '今天早上開會的時候主管說要在月底前完成所有的測試報告，然後下午又說客戶那邊要改規格，所以我們只好重新排程，而且預算也不夠，最後決定先做最重要的登入功能，其他的延到下個月再說，希望大家可以幫忙一起確認時程';
  assert.ok(summarize(run + '。另外行銷部門想在一月推出新的活動頁面，需要設計師支援三天。客服那邊的教育訓練要改期。').text.length <= 100);
  const en = summarize('This is a note about our budget. The budget was cut by 20 percent this quarter. We must reduce travel costs. Marketing will move two events online. The final plan is due on Friday. Please send comments before Thursday. Thanks for reading this message and for your continued support of the team.');
  assert.ok(en.needed && en.text.length > 0);
  for (const x of ['', null, undefined, '好', '```js\nconst a = 1;\nconst b = 2;\n```', '| a | b |\n| --- | --- |\n| 1 | 2 |']) { const s = summarize(x); assert.equal(s.needed, false); assert.deepEqual(s.points.length, s.sourceSpans.length); }
});

// 用處理器時間而不是牆上時鐘：同一台機器同時在跑別的東西時才不會誤判
const cpuMs = (run) => { const from = process.cpuUsage(); run(); const u = process.cpuUsage(from); return Math.round((u.user + u.system) / 1000); };
test('三百段的長文 1.5 秒內', () => {
  const text = Array.from({ length: 300 }, (_, i) => `第 ${i} 段：專案進度討論，後端需要${i % 9 + 1}天完成付款流程，前端等設計稿。`).join('\n');
  let s;
  const ms = cpuMs(() => { s = summarize(text, { mode: 'detail' }); });
  assert.ok(s.text.length <= 330);
  assert.ok(ms < 1500, `${ms} 毫秒`);
});
