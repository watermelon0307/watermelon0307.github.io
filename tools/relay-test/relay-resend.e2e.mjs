// 模型請求的自動重送（index.app.js 的 complete）：
// 轉送那一層已經講明原因的錯誤不重送——限流、逾時、伺服器錯誤時請求可能已經送到模型，再送一次會被算兩次；
// 登入過期、轉送沒部署時再送也一樣。一般的斷線（沒有說明原因）照舊隔一下再試一次。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  });
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.YWVecMemApp?.llm && typeof window.ywFx === 'function', null, {timeout: 60000});

  const got = await page.evaluate(async () => {
    const real = window.ywFx, out = {};
    const run = async (name, fail) => {
      let calls = 0;
      window.ywFx = () => {
        calls++;
        return calls === 1 ? Promise.reject(fail()) : Promise.resolve(new Response('{"choices":[{"message":{"content":"好"}}]}', {status: 200, headers: {'content-type': 'application/json'}}));
      };
      const model = YWVecMemApp.llm.create({kind: 'openai', apiKey: 'k', baseUrl: 'https://relay-resend.test/v1'}, 'm-' + name);
      let error = null, status = 0;
      try { status = (await model.complete(16, {messages: [{role: 'user', content: 'hi'}]})).status; } catch (e) { error = {relay: e.ywRelay || '', message: String(e.message || e)}; }
      out[name] = {calls, status, error};
    };
    try {
      for (const kind of ['rate', 'timeout', 'server', 'auth', 'missing', 'noconf']) await run(kind, () => Object.assign(new Error(kind), {ywRelay: kind}));
      await run('unreachable', () => Object.assign(new Error('unreachable'), {ywRelay: 'unreachable'}));
      await run('plain', () => new TypeError('Failed to fetch'));
    } finally { window.ywFx = real; }
    return out;
  });

  for (const kind of ['rate', 'timeout', 'server', 'auth', 'missing', 'noconf']) {
    assert.equal(got[kind].calls, 1, `${kind}：不該自動重送`);
    assert.equal(got[kind].error?.relay, kind, `${kind}：原本的錯誤要照樣丟出`);
  }
  console.log('✓ 轉送層講明原因的錯誤（限流、逾時、伺服器錯誤、登入過期、沒部署、讀不到設定）只送一次');
  for (const kind of ['unreachable', 'plain']) {
    assert.equal(got[kind].calls, 2, `${kind}：一般斷線照舊再試一次`);
    assert.equal(got[kind].status, 200);
  }
  console.log('✓ 一般斷線照舊隔一下再試一次並成功');

  // 「這個端點不送用量參數」的記號只留七天：暫時的 500 被誤記之後會自己恢復。
  const quirk = await page.evaluate(() => {
    const llm = YWVecMemApp.llm, key = 'llm:no-stream-usage', id = 'https://relay-resend.test/v1|m-quirk', day = 864e5, out = {};
    out.none = llm.quirks.noStreamUsage(id);
    llm.quirks.setNoStreamUsage(id);
    out.fresh = llm.quirks.noStreamUsage(id);
    out.model = llm.create({kind: 'openai', apiKey: 'k', baseUrl: 'https://relay-resend.test/v1'}, 'm-quirk').streamUsage;
    llm.db.setSetting(key, {...llm.db.getSetting(key, {}), [id]: Date.now() - 8 * day});
    out.old = llm.quirks.noStreamUsage(id);
    out.healed = llm.create({kind: 'openai', apiKey: 'k', baseUrl: 'https://relay-resend.test/v1'}, 'm-quirk').streamUsage;
    llm.quirks.setNoStreamUsage(id);
    out.again = llm.quirks.noStreamUsage(id);
    return out;
  });
  assert.deepEqual(quirk, {none: false, fresh: true, model: false, old: false, healed: true, again: true});
  console.log('✓ 不送用量參數的記號七天後過期，過期後可以重新記');
} finally {
  await made.browser.close();
  made.srv.close();
}
