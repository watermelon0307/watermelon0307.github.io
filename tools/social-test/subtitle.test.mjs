// 字幕讀取與整理。node --test tools/social-test/subtitle.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, paragraphs, pick, toNote, site, clock } from '../../os/mini/subtitle.mjs';
import { plain } from '../../os/social/markdown.mjs';
test('srt、vtt、ass、lrc、純文字', () => {
  assert.deepEqual(read('\ufeff1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>早安</i>\r\n大家\r\n\r\n2\r\n00:01:05,000 --> 00:01:07,000\r\n開始吧'), [{ s: 1.5, e: 3, t: '早安 大家' }, { s: 65, e: 67, t: '開始吧' }]);
  assert.deepEqual(read('WEBVTT\n\nNOTE x\n\nintro\n00:02.000 --> 00:04.000 align:start\n<v 阿落>A &amp; B</v>').map((x) => [x.s, x.t]), [[2, 'A & B']]);
  assert.deepEqual(read('1\n00:00:01,000 --> 00:00:02,000\n一\n2\n00:00:03,000 --> 00:00:04,000\n二').map((x) => x.t), ['一', '二'], '沒有空行也讀得出來');
  assert.deepEqual(read('Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\an8}一,二\\N三').map((x) => [x.s, x.t]), [[1, '一,二 三']]);
  assert.deepEqual(read('[00:12.3]第一句\n[01:00.0]第二句').map((x) => [x.s, x.t]), [[12.3, '第一句'], [60, '第二句']]); assert.deepEqual(read('0:05 開場\n接著說\n1:02:03 結尾').map((x) => [x.s, x.t]), [[5, '開場 接著說'], [3723, '結尾']]);
  assert.deepEqual(read('沒有時間的\n\n一段話'), [{ s: null, t: '沒有時間的' }, { s: null, t: '一段話' }]); assert.deepEqual(read(''), []);
  assert.equal(read('WEBVTT\n\n00:01.000 --> 00:02.000\nhello\n\n00:02.000 --> 00:04.000\nhello world').length, 1, '滾動的自動字幕');
});
test('併段、重點、變成筆記', () => {
  const talk = ['今天要講的是手沖咖啡', '首先水溫很重要，九十二度左右。', '水溫太高會苦，太低會酸。', '接著是研磨度。', '研磨度要像砂糖一樣粗細。', '記得每次都要秤咖啡粉。', '粉水比是一比十五。', '最後慢慢繞圈注水。', '注水的時候不要沖到濾紙。', '這樣咖啡就完成了。', '下次來聊聊豆子的產地。', '謝謝大家的收看喔。'], cues = talk.map((t, i) => ({ s: i * 20, e: i * 20 + 4, t }));
  assert.equal(paragraphs(cues).length, 12); assert.equal(paragraphs(cues.map((c, i) => ({ ...c, s: i * 4, e: i * 4 + 4 })))[0].t.startsWith('今天要講的是手沖咖啡，首先水溫'), true);
  const top = pick(cues); assert.ok(top.length >= 3 && top.length <= 10); assert.deepEqual([...top].sort((a, b) => a.s - b.s), top);
  const n = toNote({ cues }); assert.match(n.body, /^## 重點\n\n- \[\d\d:\d\d\]\(#t=\d+\) /); assert.match(n.body, /\[03:40\]\(#t=220\) 謝謝大家的收看喔。$/); assert.equal(n.cut, null); assert.equal(toNote({ cues, most: 300 }).cut > 0, true);
});
test('字幕裡的符號只當文字', () => { const t = '# 不是標題 [點我](https://x.com) <b>x</b> $a$ **粗**', { body } = toNote({ cues: [{ s: 1, t }] }); const t2 = plain(body); for (const k of ['# 不是標題', '[點我]', '$a$', '**粗**']) assert.ok(t2.includes(k), k); assert.equal(clock(3723), '1:02:03'); });
test('認得影片連結', () => {
  assert.deepEqual(site('https://www.youtube.com/watch?v=abcdefghijk&t=30s'), { url: 'https://www.youtube.com/watch?v=abcdefghijk&t=30s', site: 'youtube', vid: 'abcdefghijk', at: 30 }); assert.equal(site('https://youtu.be/abcdefghijk?si=x').vid, 'abcdefghijk'); assert.equal(site('https://youtube.com/shorts/abcdefghijk').vid, 'abcdefghijk'); assert.equal(site('https://www.youtube.com/@who').site, '');
  assert.deepEqual([site('https://www.bilibili.com/video/BV1xx411c7mD?p=2').vid, site('https://www.bilibili.com/video/BV1xx411c7mD?p=2').p], ['BV1xx411c7mD', 2]); assert.equal(site('https://youtube.com.evil.com/watch?v=abcdefghijk').site, ''); assert.equal(site('javascript:alert(1)'), null); assert.equal(site('http://youtu.be/abcdefghijk'), null);
});
