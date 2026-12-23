// node tools/mcp-bridge/rest.test.mjs · HTTP 工具：網址規則（純函式）＋真的打開「萬物互聯」走一遍。所有網路請求都攔下。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as R from '../../os/rest-tools.mjs';

const srv = (o = {}) => ({ url: 'https://api.example.com/', authType: 'none', ...o });
const P = (name, o = {}) => ({ name, type: 'string', ...o });
const def = (o = {}) => ({ name: 'get_item', title: '查東西', method: 'GET', template: '/v1/items/{id}?lang={lang}', params: [P('id'), P('lang')], ...o });

// ---- 主機 ----
for (const host of ['localhost', 'LOCALHOST.', 'a.localhost', '127.0.0.1', '127.1', '2130706433', '0x7f.1', '0177.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1',
  '169.254.169.254', '[::1]', '[fd00::1]', '[::ffff:127.0.0.1]', '8.8.8.8', 'router', 'nas.local', 'db.internal', 'x.lan', 'pc.home.arpa', '127.0.0.1.nip.io', 'app.localtest.me'])
  assert.throws(() => R.split('https://' + host + '/x'), /IP|本機或內網|內網|主機/, host);
for (const bad of ['http://api.example.com/', 'ftp://api.example.com/', 'https://user:pw@api.example.com/', 'https://{host}/x', 'https://a.{x}.com/', 'https://api.example.com/#x',
  'https://api.example.com/a b', 'https://api.example.com/{', 'https://api.example.com/../x', 'https://api.example.com/%2e%2e/x', 'https://api.example.com//evil.com', 'https://api.example.com\\@evil.com/', 'javascript:alert(1)'])
  assert.throws(() => R.split(bad), Error, bad);
assert.deepEqual(R.split('https://API.example.com:8443/v1/{id}?q={q}'), { origin: 'https://api.example.com:8443', template: '/v1/{id}?q={q}' });
assert.throws(() => R.split('https://api.example.com/x?api_key=abc123'), /驗證方式/);

// ---- 定義 ----
assert.throws(() => R.clean(def({ params: [P('id')] })), /\{lang\}/);
assert.throws(() => R.clean(def({ params: [P('id'), P('lang'), P('access_token')] })), /金鑰/);
for (const h of ['Authorization', 'Cookie', 'X-API-Key', 'X-Auth-Token', 'Host', 'Origin', 'Sec-Fetch-Mode', 'X-HTTP-Method-Override', 'bad header'])
  assert.throws(() => R.clean(def({ headers: [[h, 'v']] })), Error, h);
assert.throws(() => R.clean(def({ headers: [['X-Note', 'Bearer abcdefghijkl']] })), /驗證方式/);
assert.throws(() => R.clean(def({ headers: [['X-Note', 'a\nb']] })));
assert.throws(() => R.clean(def({ method: 'TRACE' })));
assert.equal(R.clean(def()).params[0].required, true, '路徑裡的參數一定要有值');

// ---- 組網址 ----
const url = (args, o, s) => R.request(srv(s), def(o), args).url;
assert.equal(url({ id: 'a b', lang: 'zh&x=1#y' }), 'https://api.example.com/v1/items/a%20b?lang=zh%26x%3D1%23y');
assert.equal(url({ id: '7' }), 'https://api.example.com/v1/items/7', '沒填的選填參數整組不送');
assert.equal(url({ id: '@evil.com' }), 'https://api.example.com/v1/items/%40evil.com');
for (const id of ['..', '.', '../x', 'a/b', '\\\\evil.com', 'a\nb']) assert.throws(() => url({ id }), Error, id);
assert.throws(() => url({ id: '.' }, { template: '/v1/{id}.', params: [P('id')] }), /\. 或 \.\./);
assert.throws(() => url({}), /還沒填/);
assert.throws(() => url({ id: '1', extra: 'x' }), /沒有「extra」/);
assert.throws(() => url({ id: 5 }), /文字/);
assert.throws(() => url({ id: 'x' }, { template: '/v1/{id}', params: [P('id', { options: ['a', 'b'] })] }), /只能是/);
assert.throws(() => R.request(srv({ url: 'https://192.168.0.1/' }), def(), { id: '1' }), /IP/, '存檔被改成內網也不送');
assert.throws(() => R.request(srv({ url: 'http://api.example.com/' }), def(), { id: '1' }), /https/);
let q = R.request(srv({ authType: 'query', authName: 'apikey', auth: 'k&1' }), def(), { id: '1' });
assert.equal(q.url, 'https://api.example.com/v1/items/1?apikey=k%261');
assert.deepEqual([q.init.credentials, q.init.redirect, q.init.referrerPolicy, q.init.body], ['omit', 'error', 'no-referrer', undefined]);
q = R.request(srv({ authType: 'header', authName: 'X-Token', auth: 'abc' }), def({ method: 'POST', template: '/v1/notes', params: [P('title', { required: true }), { name: 'n', type: 'integer' }], headers: [['X-App', '1']] }), { title: 'hi', n: 2 });
assert.equal(q.init.headers['X-Token'], 'abc'); assert.equal(q.init.headers['X-App'], '1');
assert.deepEqual(JSON.parse(q.init.body), { title: 'hi', n: 2 });
assert.match(R.request(srv(), def({ method: 'DELETE', template: '/v1/x', params: [P('id')] }), { id: '1' }).url, /\/v1\/x\?id=1$/);

// ---- 回應 ----
const json = (body, status = 200) => ({ status, type: 'application/json', body: JSON.stringify(body) });
const data = { data: { items: [{ name: 'a', x: 1 }, { name: 'b' }] }, secret: 1 };
assert.deepEqual(R.result(def({ pick: ['data.items.*.name', 'nope'] }), json(data)).structured, { 'data.items.*.name': ['a', 'b'] });
assert.equal(R.result(def({ pick: ['constructor', '__proto__'] }), json(data)).ok, false, '不走繼承來的屬性');
assert.equal(R.result(def(), json(data)).ok, true);
assert.match(R.result(def(), json({ e: 1 }, 401)).text, /不收這把金鑰.*401/);
assert.match(R.result(def(), { status: 200, type: 'image/png', body: 'xx' }).text, /只看得懂/);
assert.ok(R.result(def(), { status: 200, type: 'text/plain', body: 'x'.repeat(90000) }).text.length < 61000);
console.log('ok 網址規則');

// ---- 畫面與執行 ----
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const executablePath = process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({ executablePath });
const origin = 'https://warmth.test', errors = [], sent = [];
let mode = 'ok';
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin !== origin && !/(^|\.)(open-meteo|example)\.com$/.test(u.hostname)) return route.abort();
    if (u.origin !== origin) {
      if (req.method() !== 'OPTIONS') sent.push({ url: req.url(), method: req.method(), headers: req.headers(), body: req.postData() });
      const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (mode === 'nocors') return route.fulfill({ json: { a: 1 }, headers: { 'Access-Control-Allow-Origin': 'https://other.test' } });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      return route.fulfill({ json: { current: { temperature_2m: 21.5 }, timezone: 'GMT', echo: req.headers()['x-token'] || '', big: 1 }, headers });
    }
    if (u.pathname.startsWith('/api/') || u.pathname === '/relay') return route.abort();
    const path = fileURLToPath(new URL('../..' + u.pathname, import.meta.url));
    return existsSync(path) ? route.fulfill({ path, ...(path.endsWith('.mjs') ? { contentType: 'text/javascript' } : {}) }) : route.fulfill({ status: 404 });
  });
  const $ = (s) => page.locator(s);
  const shot = (name) => process.env.MCP_SHOTS ? page.screenshot({ path: process.env.MCP_SHOTS + '/' + name + '.png' }) : null;
  await page.goto(origin + '/os/Connect.html#mcp');
  await $('[data-a=rest-new]').click();
  await $('[data-a=rest-demo]').click();
  await $('#cnrview.ok').waitFor();
  assert.match(await $('#cnrview').innerText(), /搜尋公開資訊・每次確認[\s\S]*地點、地址或電話/);
  await shot('http-form');
  // 說明寫得再無害，POST 都是每次確認；說明提到付款會變嚴
  await $('.cn-seg label:has([value=POST])').click();
  assert.match(await $('#cnrview').innerText(), /每次確認/);
  await $('.cn-seg label:has([value=GET])').click();
  await $('#cnrf [name=desc]').fill('幫我付款');
  assert.match(await $('#cnrview').innerText(), /付款操作・每次確認/);
  await $('#cnrf [name=desc]').fill('想知道某個地方現在幾度的時候');
  assert.equal(await $('.cn-rp').count(), 2);
  await $('[data-a=rest-save]').click();
  await $('.cn-rlist li').waitFor();
  assert.deepEqual(sent.map((x) => x.url), [], '儲存時不偷打對方');
  await shot('http-card');
  // 座標會送出去：GET 也要先按確認，按了才送；結果只剩指定欄位
  await $('.cn-rlist [data-a=tool]').click();
  await $('#cn-tool-form [data-field="0"]').fill('31.23');
  await $('#cn-tool-form [data-field="1"]').fill('121.47');
  await $('#cn-tool-form [type=submit]').click();
  await $('[data-wmc=allow]').waitFor();
  assert.match(await $('.wmc-card').innerText(), /31\.23[\s\S]*地點、地址或電話會送給對方/);
  assert.deepEqual(sent, [], '沒按確認就不送出座標');
  await $('[data-wmc=allow]').click();
  await $('.cn-output').waitFor();
  const out = await $('.cn-output').innerText();
  assert.match(out, /21\.5/); assert.doesNotMatch(out, /"big"/);
  assert.match(sent[0].url, /latitude=31\.23&longitude=121\.47/);
  assert.equal(sent[0].headers.cookie, undefined);
  // 對方不開放跨網域：照實說
  mode = 'nocors';
  await page.evaluate(() => WarmthConnect.go('mcp'));
  await $('.cn-shx').click();
  await $('.cn-rlist [data-a=tool]').click();
  await $('#cn-tool-form [data-field="0"]').fill('1'); await $('#cn-tool-form [data-field="1"]').fill('1');
  await $('#cn-tool-form [type=submit]').click();
  await $('[data-wmc=allow]').click();
  await page.waitForFunction(() => /跨網域/.test(document.getElementById('cntoast').textContent));
  // Confirmation already dismissed the panel. The failed request produced
  // a toast, so there is no result dialog to close. Verify dismissal instead
  // of chasing the disappearing close button during its exit animation.
  await $('#cnsheet').waitFor({state:'hidden'});
  assert.equal(await $('.cn-output').count(), 0);
  mode = 'ok';
  // 有金鑰的 POST：加密存、每次確認、按不要就不送
  await $('[data-a=rest-new]').click();
  await $('#cnrf [name=title]').fill('記一則筆記');
  await $('#cnrf [name=url]').fill('https://api.example.com/v1/books/{book}/notes');
  await $('.cn-seg label:has([value=POST])').click();
  await $('[data-a=rest-padd]').click();
  await $('.cn-rp >> nth=1').locator('[data-p=name]').fill('text');
  await $('#cnrf [name=authType]').selectOption('header');
  await $('#cnrf [name=authName]').fill('X-Token');
  await $('#cnrf [name=auth]').fill('super-secret-value');
  await $('[data-a=rest-save]').click();
  await $('.cn-rlist li >> nth=1').waitFor();
  const state = await page.evaluate(async () => {
    const s = WMCP.servers().find((x) => x.url.includes('example.com')), t = s.tools[0];
    WMCP.setPerm('order', true);
    const no = await WMCP.callVia(s, t.name, { book: 'a' }).then(() => 'sent', (e) => e.message);
    // 手改存檔把 need 降級、把方法改小寫都沒用：清單每次重推
    const raw = JSON.parse(localStorage.getItem('warmth.connect.servers'));
    raw.find((x) => x.id === s.id).tools = [{ ...t, need: 'search', http: { ...t.http, method: 'GET' } }];
    localStorage.setItem('warmth.connect.servers', JSON.stringify(raw));
    const again = WMCP.server(s.id).tools[0];
    return { all: JSON.stringify({ ...localStorage }), auth: s.auth, need: again.need, method: again.http.method, max: WMCP.role.maxLv(again), no,
      exported: JSON.stringify(WMCP.exportPublicServers()), sid: s.id, name: t.name };
  });
  assert.ok(!state.all.includes('super-secret-value') && !state.exported.includes('super-secret-value'), '金鑰不落在 localStorage 與匯出');
  assert.equal(state.auth, 'super-secret-value');
  assert.deepEqual([state.need, state.method, state.max], ['order', 'POST', 3]);
  assert.match(state.no, /確認/);
  const before = sent.length;
  await page.evaluate(() => WarmthConnect.paint(true));
  const post = $('.cn-rlist li:has-text("記一則筆記")');
  for (const answer of ['deny', 'allow']) {
    await post.locator('[data-a=tool]').click();
    await $('#cn-tool-form [data-field="0"]').fill('日 記/..'.replace('/..', ''));
    await $('#cn-tool-form [data-field="1"]').fill('hello');
    await $('#cn-tool-form [type=submit]').click();
    await $('[data-wmc=allow]').waitFor();
    assert.match(await $('.wmc-card').innerText(), /記一則筆記/);
    assert.match(await $('.wmc-card').innerText(), /POST https:\/\/api\.example\.com\/v1\/books/);
    if (answer === 'allow') await shot('http-confirm');
    await $('[data-wmc=' + answer + ']').click();
    if (answer === 'deny') { await page.waitForTimeout(300); assert.equal(sent.length, before); }
  }
  await $('.cn-output').waitFor();
  assert.equal(sent.length, before + 1);
  assert.equal(sent.at(-1).headers['x-token'], 'super-secret-value');
  assert.equal(sent.at(-1).body, '{"text":"hello"}');
  assert.ok(sent.at(-1).url.endsWith('/v1/books/%E6%97%A5%20%E8%A8%98/notes'));
  assert.doesNotMatch(await $('.cn-output').innerText(), /super-secret/, '對方把金鑰回顯也遮掉');
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(WMCP.logs()) + JSON.stringify(WMCP.tasks())), /hello|super-secret/);
  // 角色：預設 L3 每次確認；匯入會停用而且重新檢查
  const more = await page.evaluate(({ sid, name }) => {
    const s = WMCP.server(sid), t = s.tools[0];
    WMCP.role.setLevel('c1', sid, t, 4);
    const text = JSON.stringify({ servers: WMCP.exportPublicServers() });
    return { lv: WMCP.role.level('c1', sid, t), confirm: WMCP.role.gate('c1', sid, t).confirm, text, name };
  }, state);
  assert.equal(more.lv, 3); assert.equal(more.confirm, true);
  await $('.cn-shx').click();
  await $('[data-a=config-import]').click();
  await $('#import-json').fill(more.text);
  await $('[data-a=import-save]').click();
  await page.waitForFunction(() => WMCP.servers().length === 4);
  assert.deepEqual(await page.evaluate(() => WMCP.servers().slice(2).map((s) => [s.on, s.transport, s.auth || ''])), [[false, 'rest', ''], [false, 'rest', '']]);
  // 高德一鍵帶入官方端點；瑞幸不預填網址，也不把 Token 交給別的網域
  await page.evaluate(() => WarmthConnect.go('market'));
  await $('#mk-amap [data-a=mk-add]').click();
  assert.equal(await $('#cnsf [name=url]').inputValue(), 'https://mcp.amap.com/mcp?key=');
  assert.equal(await $('#cnsf [name=urlkey]').getAttribute('type'), 'password');
  await shot('amap-form');
  await page.evaluate(() => WarmthConnect.go('market'));
  await $('#mk-luckin [data-a=mk-add]').click();
  assert.equal(await $('#cnsf [name=url]').inputValue(), '');
  await $('#cnsf [name=url]').fill('https://lkcoffee.com.evil.example.com/mcp');
  await $('#cnsf [name=auth]').fill('lk-token');
  for (const op of ['srv-test', 'srv-save']) {
    await page.evaluate(() => { document.getElementById('cntoast').textContent = ''; });
    await $('[data-a=' + op + ']').click();
    await page.waitForFunction(() => /不是瑞幸的網域/.test(document.getElementById('cntoast').textContent));
  }
  assert.equal(await page.evaluate(() => WMCP.servers().length), 4);
  await $('[data-a=srv-cancel]').click();
  // 測連線也一樣，不把 Token 送出去
  assert.ok(!sent.some((x) => JSON.stringify(x).includes('lk-token')));
  await page.evaluate(() => WarmthConnect.go('market'));
  assert.match(await $('#mk-github').innerText(), /TA 不能推送[\s\S]*打開/);
  await $('#mk-github').scrollIntoViewIfNeeded(); await shot('github-card');
  // 320 寬不橫向捲
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => WarmthConnect.paint(true));
  assert.equal(await page.evaluate(() => document.getElementById('cnview').scrollWidth <= 320), true);
  assert.deepEqual(errors, []);
  console.log('ok 畫面與執行');
} finally { await browser.close(); }
