import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../../yw-diag.js', import.meta.url), 'utf8');
const secret = 'private-chat-value';
let value = JSON.stringify([{ m: 'TypeError: ' + secret, p: secret, s: 'https://example.test/store.js?key=' + secret, extra: secret }]);
const sessionStorage = { getItem: () => value, setItem: (_, data) => { value = data; } };
function load(globals = {}) {
  const listeners = {};
  const window = {
    caches: { keys: async () => ['yw-shell-test', secret] },
    YWCloud: { status: () => ({ state: 'wait', on: true, label: secret, cloud: { device: secret } }) },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    WarmthOS: { current: secret, fetch: async () => ({ json: async () => ({
      providers: [{ id: 1, name: secret, kind: secret, model: secret, baseUrl: 'https://' + secret + '.test' }], defaultId: 1
    }) }) },
    YWOfficial: { base: 'fixture', health: { at: 123, status: 503, problem: 'unavailable', raw: secret }, usage: { used: 1, limit: 7, cat: secret } }
  };
  runInNewContext(source, { window, sessionStorage, navigator: {}, document: { querySelector: () => ({ getAttribute: () => "test" }) },
    innerWidth: 400, innerHeight: 800, setInterval() {}, setTimeout: (fn, ms) => setTimeout(fn, ms).unref(), ...globals });
  return { diag: window.YWDiag, listeners };
}
const { diag, listeners } = load();
assert.ok(!value.includes(secret));
assert.equal(diag.errors[0].s, 'store.js');
listeners.error({ message: 'TypeError: ' + secret, filename: 'https://example.test/index.app.js?' + secret, lineno: 42 });
listeners.unhandledrejection({ reason: { message: secret, stack: 'error\n' + secret } });
for (let i = 0; i < 2; i++) diag.push({ p: 'Main', l: 12, m: 'ReferenceError: ' + secret });
assert.equal(load().diag.errors.at(-1).n, 2);
assert.equal(diag.errors.at(-1).p, 'Main');
diag.errors[0].m = secret;
const snapshot = await diag.snapshot();
assert.ok(!JSON.stringify(snapshot).includes(secret));
assert.deepEqual(JSON.parse(JSON.stringify(snapshot.services)), {
  gateway: 'unavailable', sync: 'wait', cache: 'present', voice: 'unknown', checkedAt: 123, http: 503, syncEnabled: true
});
assert.ok(!value.includes(secret));
for (let i = 0; i < 24; i++) diag.push({ m: secret, l: i });
assert.equal(diag.errors.length, 20);
value = '{}';
assert.equal(load().diag.errors.length, 0);

// 沒接住的 Promise 錯誤要記得出在哪個檔案第幾行：Chrome 是「at 函式 (網址:行:欄)」，Firefox／Safari 是「函式@網址:行:欄」。
// 存下來的仍然只有允許的檔名與行號；訊息那一行就算長得像網址也不能拿來用。
const rejection = load();
const where = stack => {
  rejection.listeners.unhandledrejection({ reason: { message: secret, stack } });
  const { m, s, l } = rejection.diag.errors.at(-1);
  return m + ' ' + s + ':' + l;
};
assert.equal(where('TypeError: ' + secret + '\n    at send (https://example.test/index.app.js:51234:17)\n    at async run (https://example.test/warmth-os.js:88:5)'), 'Promise index.app.js:51234');
assert.equal(where('Error: ' + secret + '\n    at https://example.test/warmth-os.js:77:3'), 'Promise warmth-os.js:77');
assert.equal(where('send@https://example.test/yw-official.js?v=' + secret + ':321:9\nrun@https://example.test/warmth-os.js:88:5'), 'Promise yw-official.js:321');
assert.equal(where('@capacitor://localhost/yw-cloud-save.js:64:11\nhttps://example.test/warmth-os.js:88:5'), 'Promise yw-cloud-save.js:64');
assert.equal(where('Error: ' + secret + ' https://example.test/store.js:4242:1\n    at f (https://example.test/index.app.js:7:1)'), 'Promise index.app.js:7');
assert.equal(where('Error: x\n    at f (https://example.test/' + secret + '.js:9:1)'), 'Promise :9');
assert.equal(where('error\n' + secret), 'Promise :0');
assert.equal(rejection.diag.errors.length, 7, '不同地方的 Promise 錯誤各記一筆');
// 原因不是 Error（Symbol、沒給、字串、讀堆疊會丟錯的物件）也要記到，只是沒有來源；跟上一筆同樣是沒有來源的 Promise，所以併成一筆。
for (const reason of [Symbol(secret), undefined, secret, { get stack() { throw new Error(secret); } }]) rejection.listeners.unhandledrejection({ reason });
assert.equal(rejection.diag.errors.length, 7);
assert.deepEqual((({ m, s, l, n }) => ({ m, s, l, n }))(rejection.diag.errors.at(-1)), { m: 'Promise', s: '', l: 0, n: 5 });
assert.ok(!value.includes(secret) && !value.includes('example.test') && !value.includes('capacitor'));
// 訊息裡只用 \r 或 U+2028 換行的長文字（^ 和 $ 也把它們當成行尾）不能讓找堆疊格的動作卡住畫面。
for (const end of ['\r', '\u2028']) {
  const started = performance.now();
  rejection.listeners.unhandledrejection({ reason: { stack: 'Error: ' + ('a row of text that is not a stack frame' + end).repeat(20000) } });
  assert.ok(performance.now() - started < 1000, '很長的訊息不該讓記錄錯誤卡住：' + Math.round(performance.now() - started) + ' ms');
}

// 同一個錯誤一直重複、或幾個錯誤輪流出現，都只佔一筆並累加次數；不能佔滿 20 筆，把最早那個真正的原因擠掉。
let now = 1_700_000_000_000;
class Clock extends Date { static now() { return now; } }
value = '[]';
const repeat = load({ Date: Clock });
const brief = list => Array.from(list, e => e.m + ' ' + e.s + ':' + e.l + ' ×' + e.n);   // Array.from：紀錄來自 vm 的另一個環境
const sourceUrl = 'https://example.test/index.app.js?' + secret;
repeat.diag.push({ m: 'ReferenceError: ' + secret, s: sourceUrl, l: 7, p: 'Main' });
for (let i = 0; i < 90; i++) { now += 1000; repeat.diag.push({ m: 'TypeError: ' + secret, s: sourceUrl, l: 99, p: 'Main' }); }
assert.deepEqual(brief(repeat.diag.errors), ['ReferenceError index.app.js:7 ×1', 'TypeError index.app.js:99 ×90']);
assert.equal(repeat.diag.errors.at(-1).t, now, '時間是最近一次發生的時間');
for (let i = 0; i < 30; i++) {
  now += 1000; repeat.diag.push({ m: '資源載入失敗', s: 'https://example.test/' + secret + '.webp', p: 'Main' });
  now += 1000; repeat.diag.push({ m: 'TypeError: ' + secret, s: sourceUrl, l: 99, p: 'Main' });
}
assert.deepEqual(brief(repeat.diag.errors), ['ReferenceError index.app.js:7 ×1', '資源載入失敗 :0 ×30', 'TypeError index.app.js:99 ×120']);
// 最近發生的排最後（外殼卡住時的提示、監控中心的「最近的錯誤」都從最後面看），存檔跟記憶體裡的同步一致，重新載入後接著累加。
now += 1000; repeat.diag.push({ m: 'ReferenceError: ' + secret, s: sourceUrl, l: 7, p: 'Main' });
const merged = ['資源載入失敗 :0 ×30', 'TypeError index.app.js:99 ×120', 'ReferenceError index.app.js:7 ×2'];
assert.deepEqual(brief(repeat.diag.errors), merged);
assert.deepEqual(brief(JSON.parse(value)), merged);
const reloaded = load({ Date: Clock });
now += 60000; reloaded.diag.push({ m: '資源載入失敗', p: 'Main' });
assert.deepEqual(brief(reloaded.diag.errors), ['TypeError index.app.js:99 ×120', 'ReferenceError index.app.js:7 ×2', '資源載入失敗 :0 ×31']);
// 不同畫面、不同行是不同的錯誤；超過 20 種時留最近的 20 種。
reloaded.diag.push({ m: '資源載入失敗', p: 'Notes' });
assert.equal(reloaded.diag.errors.length, 4);
for (let i = 0; i < 24; i++) { now += 1000; reloaded.diag.push({ m: 'RangeError: ' + secret, l: i }); }
assert.deepEqual(Array.from(reloaded.diag.errors, e => e.l), Array.from({ length: 20 }, (_, i) => i + 4));
assert.ok(!value.includes(secret) && !value.includes('example.test'));
console.log('診斷舊紀錄、錯誤、Promise（含出錯的檔案與行號）、模型設定脫敏、重複錯誤合併及上限通過');
