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
    innerWidth: 400, innerHeight: 800, setInterval() {}, clearTimeout, setTimeout: (fn, ms) => setTimeout(fn, ms).unref() });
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
console.log('診斷舊紀錄、錯誤、Promise、模型設定脫敏及去重與上限通過');
