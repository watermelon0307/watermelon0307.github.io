// 說完之後變成什麼：重點、決定、待辦、日程、心智圖（離線規則），還有朗讀前把文件的字接好。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byRules, isPast } from '../../chizu/modules/voice/digest.mjs';
import { byRules as mind, titleOf } from '../../chizu/modules/voice/outline.mjs';
import { isLink, rejoin } from '../../chizu/modules/voice/source.mjs';

const ctx = { now: '2026-12-23T10:00:00+08:00', tz: 'Asia/Taipei', prefs: { defaultDuration: 60 } }, sort = async (text, at) => byRules({ text, at: at || (() => undefined) }, ctx), names = (l) => l.map((x) => x.title || x.text);
const MEETING = '小安：今天先把下個月的活動定下來，小安負責場地，我來處理報名表，週五以前弄好。\n阿哲：最後決定辦在一月二十號，那預算呢，要不要再加一點？\n小安：預算先不加，不夠再說。海報這週五以前要送印，阿哲你可以幫忙聯絡印刷廠嗎？\n阿哲：可以，我明天打電話。下週三下午兩點我們再開一次會確認進度。';

test('會議：誰要做什麼、什麼時候以前，都從說的話裡找', async () => {
  const d = await sort(MEETING), find = (w) => d.tasks.find((t) => t.title.includes(w)); assert.equal(d.by, 'rules'); assert.equal(find('場地').who, '小安'); assert.equal(find('報名表').due, '2026-12-25'); assert.equal(find('報名表').who, '小安'); assert.equal(find('打電話').due, '2026-12-24'); assert.equal(find('打電話').who, '阿哲'); assert.equal(find('海報').due, '2026-12-25');
  assert.ok(!d.tasks.some((t) => /先把下個月/.test(t.title)), '開場白不是待辦');
});
test('會議：說定的才算決定，還在問的不算；約好的時間變成日程', async () => {
  const d = await sort(MEETING); assert.deepEqual(names(d.decisions), ['辦在一月二十號']); assert.equal(d.events.length, 1); assert.deepEqual([d.events[0].date, d.events[0].start], ['2026-12-30', '14:00']);
});
test('同一句話不會在摘要、決定、重點、日程裡重複出現', async () => { const d = await sort(MEETING), said = [d.summary, ...names(d.decisions)].join('\n'); for (const p of d.points) { assert.ok(!said.includes(p.text), p.text); assert.ok(!/再開一次會/.test(p.text), p.text); } });
test('在講已經發生的事，不會變成日程', async () => {
  assert.ok(isPast('今天跟小安聊了十二月的市集')); assert.ok(isPast('早上開完了會')); assert.ok(!isPast('明天下午三點開會')); assert.ok(!isPast('今天下午三點要去看牙醫')); const d = await sort('今天跟小安聊了十二月的市集，海報這週五以前要送印。'); assert.deepEqual(d.events, []); assert.deepEqual(names(d.tasks), ['海報要送印']);
});
test('每一項都帶著第幾秒，可以跳回去聽', async () => {
  const d = await sort(MEETING, (pos) => pos); assert.ok(d.tasks.every((t) => Number.isFinite(t.t))); const call = d.tasks.find((t) => t.title.includes('打電話')); assert.ok(MEETING.slice(call.t, call.t + 12).includes('可以') || MEETING.slice(call.t).startsWith('我明天'), MEETING.slice(call.t, call.t + 12));
});
test('沒有要做的事就是空的，不硬湊', async () => { const d = await sort('起司放在室溫半小時再吃，香味才會出來。硬質的可以切薄一點。'); assert.deepEqual([d.tasks, d.events, d.decisions], [[], [], []]); });
// 短短一句走 parseSchedule、說了一段走這裡：「記得帶…」兩邊都要是那件日程的準備事項，不能一邊是準備事項、一邊變成沒有日期的待辦
test('說了一段：同一句裡的「記得帶…」掛在那件日程底下，不另外變成沒有日期的待辦', async () => {
  const { parseSchedule } = await import('../../chizu/nl/index.mjs'), steps = (e) => (e.checklist || []).map((c) => c.title), own = (d) => d.tasks.filter((t) => !t.step).map((t) => [t.title, t.due]);
  const a = await sort('明天下午三點開會，記得帶設計稿。另外週五要交報告'), one = parseSchedule('明天下午三點開會，記得帶設計稿', ctx).items;
  assert.deepEqual([one.length, one[0].kind, steps(one[0])], [1, 'event', ['設計稿']], '短句本來就是這樣讀');
  assert.deepEqual([a.events.length, a.events[0].title, a.events[0].date, a.events[0].start, steps(a.events[0])], [1, '開會', '2026-12-24', '15:00', ['設計稿']]); assert.deepEqual(own(a), [['交報告', '2026-12-25']]);
  const b = await sort('明天去看牙醫，記得帶健保卡。回來再整理房間'); assert.deepEqual([b.events[0].title, steps(b.events[0])], ['去看牙醫', ['健保卡']]); assert.ok(!own(b).some(([t]) => /健保卡/.test(t)), JSON.stringify(own(b)));
  const c = await sort('下週三下午三點跟小安開會，記得帶設計稿和報價單。我來處理報名表，週五以前弄好。'); assert.deepEqual(steps(c.events[0]), ['設計稿', '報價單']); assert.deepEqual(own(c), [['處理報名表', '2026-12-25']]);
  // 會議紀要、錄音的筆記只看待辦：那一件還在待辦裡，只是標了 step
  assert.deepEqual(a.tasks.filter((t) => t.step).map((t) => t.title), ['帶設計稿']);
});
test('說了一段：別的句子裡的「記得帶…」、沒有日程的「記得…」還是自己一件待辦', async () => {
  const a = await sort('明天下午三點開會。記得帶設計稿'); assert.deepEqual(a.events[0].checklist, []); assert.deepEqual(a.tasks.map((t) => [t.title, !!t.step]), [['帶設計稿', false]]);
  const b = await sort('海報這週五以前要送印，記得帶樣張去印刷廠。另外要訂便當'); assert.deepEqual(b.events, []); assert.ok(b.tasks.length > 0 && b.tasks.every((t) => !t.step), JSON.stringify(b.tasks));
  const c = await sort('下週三下午兩點開會，記得帶筆電。週五下午要去拿海報，記得帶收據。'), by = Object.fromEntries(c.events.map((e) => [e.title, (e.checklist || []).map((x) => x.title)])); assert.deepEqual(by['開會'], ['筆電'], JSON.stringify(by));
});
// 讀短句的規則把「帶上」當成一個動詞，「帶上課的講義」只剩「課的講義」：說了一段時準備事項的字要照原話，藏起來的那件待辦和它是同一件
test('說了一段：準備事項的字照原話，不會少一個字', async () => {
  const steps = (e) => (e.checklist || []).map((c) => c.title), hid = (d) => d.tasks.filter((t) => t.step).map((t) => t.title), own = (d) => d.tasks.filter((t) => !t.step).map((t) => t.title);
  const a = await sort('明天早上九點上課，記得帶上課的講義。另外要買牛奶'); assert.deepEqual([a.events[0].title, steps(a.events[0]), hid(a), own(a)], ['上課', ['上課的講義'], ['帶上課的講義'], ['買牛奶']]);
  for (const [said, want] of [['下週三下午兩點再開一次會，記得帶上次的會議紀錄。就這樣', '上次的會議紀錄'], ['明天下午面試，記得帶上禮拜印好的履歷。另外要買牛奶', '上禮拜印好的履歷'], ['明天早上九點上課，記得帶上學期的課本。好', '上學期的課本'], ['明天下午三點開會，別忘了帶上雨傘。就這樣', '雨傘']]) {
    const d = await sort(said); assert.deepEqual(steps(d.events[0]), [want], said); assert.equal(hid(d).length, 1, said); assert.ok(hid(d)[0].includes(want), `${said}：${hid(d)}`);
  }
  const b = await sort('明天下午三點開會，記得準備簡報，也要帶名片、筆電。好'); assert.deepEqual(steps(b.events[0]), ['簡報', '名片', '筆電']); assert.deepEqual(own(b), []);
});
// 以前整句的 checklist 照單全收：「我來訂會議室」同時在日程的準備事項和待辦裡，「記得繳電費」變成跟客戶開會的準備事項
test('說了一段：「我來…」「某人負責…」「記得＋別的事」不是準備事項，只在待辦出現一次', async () => {
  const steps = (e) => (e.checklist || []).map((c) => c.title), own = (d) => d.tasks.filter((t) => !t.step).map((t) => [t.title, t.who || '']), all = (d) => [...d.events.flatMap((e) => steps(e)), ...d.tasks.map((t) => t.title)].join('｜'), times = (s, w) => s.split(w).length - 1;
  const a = await sort('明天下午三點開會，記得帶設計稿，我來訂會議室。就這樣'); assert.deepEqual(steps(a.events[0]), ['設計稿']); assert.deepEqual(own(a), [['訂會議室', '']]); assert.equal(times(all(a), '訂會議室'), 1, all(a));
  const b = await sort('下週三下午兩點再開一次會，記得帶上次的會議紀錄，阿哲負責訂會議室。'); assert.deepEqual(steps(b.events[0]), ['上次的會議紀錄']); assert.deepEqual(own(b), [['負責訂會議室', '阿哲']]); assert.equal(times(all(b), '訂會議室'), 1, all(b));
  const c = await sort('明天下午三點開會，小安負責帶零食，我來帶投影機，記得帶設計稿。好'); assert.deepEqual(steps(c.events[0]), ['設計稿'], '有人名、有「我來」的就算是帶東西，也是那個人的待辦'); assert.deepEqual(own(c).map((x) => x[0]), ['負責帶零食', '帶投影機']);
  // 聽寫常常沒有句號：一長串裡只有「記得帶筆電」跟著開會
  const d = await sort('下週三下午兩點要跟客戶開會，記得帶筆電，然後記得繳電費，回家記得倒垃圾'); assert.deepEqual([d.events.length, steps(d.events[0])], [1, ['筆電']]); assert.deepEqual(own(d).map((x) => x[0]), ['繳電費', '倒垃圾']);
});

const lines = (o) => o.split('\n').map((l) => [/^ */.exec(l)[0].length / 2, l.replace(/^ *- /, '')]);
test('心智圖：說「首先、另外、最後」，每一件是一條主枝', () => {
  const m = mind('今天跟小安聊了十二月的市集，首先是攤位我們決定租兩格，另外海報這週五以前要送印，最後是人手要找兩個人來幫忙。'), l = lines(m.outline); assert.equal(m.title, '十二月的市集'); assert.deepEqual(l[0], [0, '十二月的市集']); assert.equal(l.filter(([d]) => d === 1).length, 3); assert.match(l[1][1], /攤位/);
});
test('心智圖：一口氣數好幾樣，變成底下的項目', () => { const l = lines(mind('露營要準備什麼。首先要帶帳篷、睡袋和水。另外吃的有吐司、起司和水果。最後記得看天氣。').outline), under = l.filter(([d]) => d === 2).map(([, t]) => t); for (const w of ['帳篷', '睡袋', '水', '吐司', '起司', '水果']) assert.ok(under.includes(w), `${w}：${JSON.stringify(l)}`); });
test('心智圖：空的、只有一句的也畫得出來', () => { assert.equal(mind('').outline, ''); assert.equal(lines(mind('買牛奶').outline)[0][1], '買牛奶'); });

test('取名字：開頭說了在談什麼就用那個，沒說就用第一句', () => { for (const [t, w] of [['今天先把下個月的活動定下來，小安負責場地。', '下個月的活動'], ['小安：我們來討論一下預算。', '預算'], ['我們今天先看主城的進度。模型大概做完八成。', '主城的進度']]) assert.equal(titleOf(t), w); assert.ok(!/。/.test(titleOf('設計稿已經畫好了。週五前會做完。'))); assert.ok(titleOf('說說看').length > 1); });
test('PDF 一行一行斷開的字接回去，段落還是分開', () => {
  assert.equal(rejoin('起司放在室溫半小時再吃，香味才會\n出來。硬質的起司可以切得比較薄一\n點，軟的用湯匙挖。\n\n第二段從這裡開始，說的是怎麼保存\n起司。'), '起司放在室溫半小時再吃，香味才會出來。硬質的起司可以切得比較薄一點，軟的用湯匙挖。\n\n第二段從這裡開始，說的是怎麼保存起司。'); assert.equal(rejoin('Keep the cheese away from strong\nsmells and eat it soon.'), 'Keep the cheese away from strong smells and eat it soon.');
});
test('貼一個網址就是要唸那個網頁', () => { assert.ok(isLink(' https://example.com/a?b=1 ')); assert.ok(!isLink('看看 https://example.com 這個')); assert.ok(!isLink('買牛奶')); });
