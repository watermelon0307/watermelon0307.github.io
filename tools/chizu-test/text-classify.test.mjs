// 分類建議：有把握的才高分，每個建議都要說得出理由。
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../../chizu/text/classify.mjs';
import { CORPUS } from './text-corpus.test.mjs';

const FOLDERS = { work: '工作', life: '生活', diary: '日記', reading: '閱讀', study: '學習', travel: '旅行', health: '健康', idea: '靈感', money: '理財', fun: '娛樂', create: '創作' };
const names = Object.entries(FOLDERS).map(([id, name]) => ({ id, name }));
const doc = (id) => CORPUS.find((d) => d.id === id).text;

test('每個候選都有分數與理由，分數由高到低、在 0 到 1 之間', () => {
  const list = classify(doc('meeting-homepage'), names);
  assert.equal(list.length, names.length);
  assert.equal(list[0].id, 'work');
  assert.ok(list.every((x, i) => x.score >= 0 && x.score <= 1 && typeof x.why === 'string' && (!i || x.score <= list[i - 1].score)));
  assert.ok(list[0].why.length > 0);
});

test('只有資料夾名稱也分得出來', () => {
  for (const [id, want] of [['trip-kyoto', 'travel'], ['bio-mitochondria', 'study'], ['finance-november', 'money'], ['diary-rain', 'diary'], ['workout-log', 'health'], ['recipe-noodles', 'life']]) assert.equal(classify(doc(id), names)[0].id, want, id);
});

test('名稱看不出意思時靠樣本：放過類似筆記的資料夾會排前面', () => {
  const samples = (ids) => ids.map(doc), odd = [{ id: 'a', name: '第一箱', samples: samples(['recipe-noodles', 'howto-pourover']) }, { id: 'b', name: '第二箱', samples: samples(['bio-mitochondria', 'chem-acid']) }, { id: 'c', name: '第三箱', samples: samples(['meeting-homepage', 'standup']) }];
  assert.equal(classify('番茄炒蛋：先把蛋炒到半熟盛起，番茄切塊炒軟，加鹽、糖、少許水，最後把蛋倒回鍋裡。', odd)[0].id, 'a');
  assert.equal(classify('光合作用在葉綠體進行，分成光反應與暗反應，產生葡萄糖和氧氣。', odd)[0].id, 'b');
  assert.equal(classify('週會：確認首頁時程，阿哲這週完成測試，客戶下週驗收。', odd)[0].id, 'c');
});

test('樣本可以是字串或筆記物件', () => {
  const text = '跑步五公里，配速六分半，膝蓋有點痠。';
  const a = classify(text, [{ id: 'x', name: '甲', samples: ['深蹲 60kg 五組，跑步三公里'] }, { id: 'y', name: '乙', samples: ['買牛奶、雞蛋'] }]);
  const b = classify(text, [{ id: 'x', name: '甲', samples: [{ title: '重訓紀錄', text: '深蹲 60kg 五組，跑步三公里', tags: ['運動'] }] }, { id: 'y', name: '乙', samples: [{ title: '採買', text: '買牛奶、雞蛋' }] }]);
  assert.equal(a[0].id, 'x');
  assert.equal(b[0].id, 'x');
});

test('同一段文字出現在兩個資料夾時各自保留標題，下一篇重新計算相似度', () => {
  const first = { title: '行程', text: '東京交通與住宿' }, second = { title: '行程\n東京交通與住宿' };
  const trip = '東京住宿與交通', bill = '下個月要繳的水電費與電話帳單';
  const folders = [{ id: 'a', name: '甲', samples: [first] }, { id: 'b', name: '乙', samples: [second] }, { id: 'c', name: '丙', samples: [bill] }];
  const result = classify(trip, folders);
  assert.deepEqual(result.map((r) => r.id), ['a', 'b', 'c']);
  assert.equal(result[0].score, result[1].score);
  assert.ok(result[0].why.includes('〈行程〉'));
  assert.ok(result[1].why.includes('〈行程\n東京交通與住宿〉'));
  assert.equal(classify(bill, folders)[0].id, 'c');
  assert.deepEqual(classify(trip, folders), result);
});

test('看不出來就低分；沒有候選、空白內容不會壞', () => {
  assert.ok(classify('嗯', names)[0].score < 0.5);
  assert.deepEqual(classify('隨便', []), []);
  assert.equal(classify('', names).length, names.length);
  assert.ok(classify('', names).every((x) => x.score < 0.5));
  assert.equal(classify(null, [{ id: 'x' }]).length, 1);
});

// 用處理器時間而不是牆上時鐘：同一台機器同時在跑別的東西時才不會誤判
const cpuMs = (run) => { const from = process.cpuUsage(); run(); const u = process.cpuUsage(from); return Math.round((u.user + u.system) / 1000); };
test('二十個資料夾、每個二十四份樣本，第二次以後 100 毫秒內', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ id: i, name: '資料夾' + i, samples: Array.from({ length: 24 }, (_, k) => CORPUS[(i * 5 + k) % 40].text.slice(k * 3, 400)) }));
  classify(doc('clinic'), many);
  const ms = cpuMs(() => classify(doc('standup'), many));
  assert.ok(ms < 100, `${ms} 毫秒`);
});
