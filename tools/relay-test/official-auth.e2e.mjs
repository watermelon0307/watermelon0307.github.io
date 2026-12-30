// 實際載入兩個前端接頭。Supabase SDK 與 Gateway 只在此瀏覽器內提供測試回應。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const scripts = new Map(await Promise.all(['yowen-supabase.js', 'yw-official.js'].map(async name =>
    ['/' + name, await readFile(new URL('../../' + name, import.meta.url), 'utf8')])));
  const calls = [];
  let scenario = '';
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== 'https://warmth.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><script src="/yowen-supabase.js"></script><script src="/yw-official.js"></script>' });
    if (scripts.has(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: scripts.get(url.pathname) });
    if (!url.pathname.endsWith('/chat/completions')) return route.fulfill({ json: { ready: false } });
    const auth = request.headers().authorization, body = request.postData();
    const id = request.headers()['x-request-id'];
    calls.push({ auth, body, id });
    if (scenario === 'paid' && calls.length === 1) return route.fulfill({ status: 402, json: { error: { code: 'quota' }, warmth: { pay: {} } } });
    const ok = auth === 'Bearer fresh-a' && scenario !== 'denied';
    return route.fulfill({ status: ok ? 200 : 401, json: ok ? { ok: true } : { error: { code: 'auth' } } });
  });
  await page.addInitScript(() => {
    const key = 'yowen_supabase_auth_v1';
    window.sign = (token, id = 'a') => token ? localStorage.setItem(key, JSON.stringify({ access_token: token, user: { id } })) : localStorage.removeItem(key);
    const session = () => JSON.parse(localStorage.getItem(key));
    sign('old-a');
    window.YOWEN_AUTH_CONFIG = { supabaseUrl: location.origin, supabasePublishableKey: 'test' };
    window.refreshes = 0;
    window.expiredEvents = 0;
    window.prompts = 0;
    window.mode = 'first';
    window.YWLen = { get: () => 'short', modeFor: () => window.mode, ask: async () => { prompts++; return true; } };
    addEventListener('yw-official-auth', () => expiredEvents++);
    let provider;
    const sdk = { auth: {
      getSession: async () => ({ data: { session: session() } }),
      refreshSession: async () => {
        refreshes++;
        await new Promise(resolve => { window.finishRefresh = resolve; });
        if (window.refreshError) throw window.refreshError;
        if (window.missingResult) return { data: {} };
        if (window.reportedError) return { error: window.reportedError };
        if (session()?.user.id === 'a') sign('fresh-a');
        return { data: { session: session() } };
      }
    } };
    window.YowenID = { provider: () => provider ||= YowenSupabaseAuth.create({ ...YOWEN_AUTH_CONFIG, createClient: () => sdk }),
      accessToken: () => YowenID.provider().accessToken() };
    window.chat = async (id, asRequest = false, signal) => {
      const url = new URL('/functions/v1/llm/v1/chat/completions', location.href);
      const init = { method: 'POST', signal, headers: { 'x-request-id': id, 'content-type': 'application/json' },
        body: JSON.stringify({ warmth: { k: 'chat' }, messages: [{ content: '測試原文' }] }) };
      const response = await (asRequest ? fetch(new Request(url, init)) : fetch(url, init));
      return { status: response.status, code: (await response.json()).error?.code };
    };
  });
  async function start(name) {
    scenario = name;
    calls.length = 0;
    await page.goto('https://warmth.test');
  }
  const refreshing = () => page.waitForFunction(() => typeof window.finishRefresh === 'function');
  for (const [name, error, status, code] of [
    ['斷線', { name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, 503, 'auth_unavailable'],
    ['服務故障', { status: 503, code: 'refresh_token_not_found' }, 503, 'auth_unavailable'],
    ['服務限流', { status: 429 }, 503, 'auth_unavailable'],
    ['工作階段已撤銷', { status: 400, code: 'refresh_token_not_found' }, 401, 'auth'],
    ['換證回應缺少資料', null, 503, 'auth_unavailable']
  ]) {
    await start(name);
    await page.evaluate(error => {
      if (error?.name) window.refreshError = error;
      else if (error) window.reportedError = error;
      else window.missingResult = true;
      window.result = chat('single');
    }, error);
    await refreshing();
    await page.evaluate(() => finishRefresh());
    assert.deepEqual(await page.evaluate(() => result), { status, code });
    assert.equal(await page.evaluate(() => expiredEvents), Number(status === 401));
    assert.equal(calls.length, 1);
    console.log(name + '的回應與登入提示正確');
  }

  await start('parallel');
  await page.evaluate(() => { window.result = Promise.all([chat('one'), chat('two', true)]); });
  await refreshing();
  await page.waitForFunction(() => refreshes === 1);
  await page.evaluate(() => { window.mode = 'later'; finishRefresh(); });
  assert.deepEqual((await page.evaluate(() => result)).map(r => r.status), [200, 200]);
  assert.equal(await page.evaluate(() => refreshes), 1);
  for (const id of ['one', 'two']) {
    const pair = calls.filter(c => c.id === id);
    assert.deepEqual(pair.map(c => c.auth), ['Bearer old-a', 'Bearer fresh-a']);
    assert.equal(pair[0].body, pair[1].body);
    if (id === 'one') assert.equal(JSON.parse(pair[1].body).warmth.pay, 'first');
  }
  console.log('兩個請求共用一次換證；各自保留 Request、付款選擇、原文與編號');

  await start('denied');
  await page.evaluate(() => { window.result = chat('denied'); });
  await refreshing();
  await page.evaluate(() => finishRefresh());
  assert.deepEqual(await page.evaluate(() => result), { status: 503, code: 'gateway_auth' });
  assert.equal(await page.evaluate(() => expiredEvents), 0);
  assert.equal(calls.length, 2);
  console.log('Gateway 再次拒絕新憑證時停止重送');

  for (const next of ['b', null]) {
    await start('switch');
    await page.evaluate(() => { window.result = chat('private'); });
    await refreshing();
    await page.evaluate(next => { sign(next, next); finishRefresh(); }, next);
    assert.deepEqual(await page.evaluate(() => result), { status: 409, code: 'session_changed' });
    assert.equal(calls.length, 1);
    assert.equal(await page.evaluate(() => expiredEvents), 0);
    console.log((next ? '換帳號' : '登出') + '之後停止上一個帳號的重送');
  }

  await start('abort');
  await page.evaluate(() => {
    window.control = new AbortController();
    window.result = chat('abort', true, control.signal).catch(error => error.name);
  });
  await refreshing();
  assert.equal(await page.evaluate(() => { control.abort(); return result; }), 'AbortError');
  await page.evaluate(() => finishRefresh());
  assert.equal(calls.length, 1);
  console.log('取消等待換證的請求可立即返回，原文沒有重送');

  await start('leave-refresh');
  await page.evaluate(()=>{ window.result=chat('leave-refresh').catch(error=>error.name); });
  await refreshing();
  assert.equal(await page.evaluate(()=>{
    dispatchEvent(new Event('pagehide'));
    dispatchEvent(new Event('pageshow'));
    finishRefresh();
    return result;
  }),'AbortError');
  assert.equal(calls.length,1,'a prior visit must not replay on return');

  await start('leave-token');
  await page.evaluate(()=>{
    const original=YowenID.accessToken;
    YowenID.accessToken=()=>new Promise(resolve=>{
      window.resumeToken=()=>{ YowenID.accessToken=original; resolve('old-a'); };
    });
    window.result=chat('leave-token').catch(error=>error.name);
  });
  await page.waitForFunction(()=>typeof window.resumeToken==='function');
  assert.equal(await page.evaluate(()=>{
    dispatchEvent(new Event('pagehide'));
    dispatchEvent(new Event('pageshow'));
    resumeToken();
    return result;
  }),'AbortError');
  assert.equal(calls.length,0,'a late credential cannot start a new request');
  console.log('離頁後才完成的憑證查詢與換證都不會送出舊請求');

  await start('paid');
  await page.evaluate(() => { window.result = chat('paid'); });
  await refreshing();
  await page.evaluate(() => finishRefresh());
  assert.equal((await page.evaluate(() => result)).status, 200);
  assert.equal(await page.evaluate(() => prompts), 1);
  assert.deepEqual(calls.map(c => JSON.parse(c.body).warmth.pay), ['first', 'once', 'once']);
  assert.equal(calls[1].body, calls[2].body);
  assert.deepEqual(errors, []);
  console.log('同意單次付款後遇到 401，保留同一次授權及內容');
} finally {
  await browser.close();
}
