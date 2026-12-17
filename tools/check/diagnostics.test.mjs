import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../../yw-diag.js', import.meta.url), 'utf8');
const secret = 'private-chat-value';
let value = JSON.stringify([{ m: 'TypeError: ' + secret, p: secret, s: 'https://example.test/store.js?key=' + secret, extra: secret }]);
const sessionStorage = { getItem: () => value, setItem: (_, data) => { value = data; } };
function load() {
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
    innerWidth: 400, innerHeight: 800, setInterval() {}, setTimeout: (fn, ms) => setTimeout(fn, ms).unref() });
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
console.log('診斷舊紀錄、錯誤、Promise（含出錯的檔案與行號）、模型設定脫敏及去重與上限通過');
