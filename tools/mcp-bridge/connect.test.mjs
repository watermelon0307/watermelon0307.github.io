// node tools/mcp-bridge/connect.test.mjs · 真正開啟「萬物互聯」，攔下全部網路請求。
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SERVICES } from './services.mjs';
import { qqTools } from './qqbot.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const executablePath = process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const config = JSON.parse(readFileSync(new URL('../../os/cline.example.json', import.meta.url))).mcpServers;
const origin = 'https://warmth.test';
const browser = await chromium.launch({ executablePath });
const qr = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', reducedMotion: 'reduce', serviceWorkers: 'block' });
const errors = [], requests = [];
let qrMode = 'ok', releaseQR;
const $ = (s) => page.locator(s);
const click = (s) => $(s).click();
const go = (tab) => page.evaluate(tab => WarmthConnect.go(tab), tab);
const shot = (name) => process.env.MCP_SHOTS ? page.screenshot({path: process.env.MCP_SHOTS + '/' + name + '.png'}) : null;
page.setDefaultTimeout(5000);
page.on('pageerror', e => errors.push(e.message));
try {
  await page.addInitScript(() => { window.__wc = { base: location.origin + '/relay' }; });
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    const direct = url.hostname === 'localhost';
    if (direct || url.pathname === '/relay') {
      const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
      if (req.method() !== 'POST') return route.fulfill({ json: { ok: true }, headers });
      const body = req.postDataJSON(), rpc = direct ? body : body.rpc;
      requests.push({ rpc, direct, body, headers: req.headers() });
      const names = direct && url.port === '8791' ? ['fetch_meituan_content','smart_scroll','click_target','add_food_to_cart'] :
        direct && url.port === '8798' ? ['douyin_browser_login','check_login_status','search_videos'] :
        direct ? ['get_login_qrcode', 'publish_content', 'search_feeds'] :
        body.url.includes('didichuxing') ? ['wyc_estimate','wyc_new_order'] :
        ['campaign-calender','my-coupons','available-coupons','auto-bind-coupons','now-time-info'];
      const tools = direct && url.port === '8808' ? qqTools : names.map(name => ({ name, inputSchema: name === 'add_food_to_cart' ?
        { type: 'object', properties: {food_name: {type:'string'}}, required:['food_name'] } :
        name === 'wyc_new_order' ?
        { type: 'object', properties: {from_lng: {type:'string'}, product_category: {type:'array'}}, required:['from_lng','product_category'] } :
        { type: 'object', properties: {} } }));
      if (rpc.id == null) return route.fulfill({ status: 202, headers });
      if (rpc.params.name === 'get_login_qrcode' && qrMode !== 'ok') {
        if (qrMode === 'delayed') await new Promise(resolve => { releaseQR = resolve; });
        else return route.fulfill({json:{jsonrpc:'2.0',id:rpc.id,result:{isError:true,content:[{type:'text',text:'測試取碼失敗'}]}},headers});
      }
      const data = rpc.params.name === 'get_login_qrcode' ? [{ type: 'image', mimeType: 'image/png', data: qr }] :
        [{ type: 'text', text: '<b>測試結果</b>' }];
      const result = rpc.method === 'initialize' ? { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: '測試服務' } }
        : rpc.method === 'tools/list' ? { tools } : { content: data };
      const reply = { jsonrpc: '2.0', id: rpc.id, result };
      return route.fulfill({ json: direct ? reply : { ok: true, status: 200, session: 'sid', rpc: reply }, headers });
    }
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
    const path = fileURLToPath(new URL('../..' + url.pathname, import.meta.url));
    return existsSync(path) ? route.fulfill({path, ...(path.endsWith('.mjs') ? {contentType:'text/javascript'} : {})}) : route.fulfill({status:404});
  });
  await page.goto(origin + '/os/Connect.html#market');
  await $('#mk-mcd-mcp').waitFor();
  for (const id of ['fetcher', 'baidu', 'xiaohongshu', 'mt']) {
    assert.equal(await $('#mk-' + id + ' .cn-kit a[download]').getAttribute('href'), '../connect-local/warmth-connect.zip');
    assert.equal(await $('#mk-' + id + ' .cn-kit a[target]').getAttribute('href'), '../connect-local/#' + id);
  }
  assert.equal(await $('#mk-xhs .cn-kit').count(), 0);
  assert.equal(await $('#mk-cline a[download]').getAttribute('href'), 'cline.example.json');
  assert.equal(await $('#mk-cline [data-a=mk-add]').count(), 0);
  assert.equal(Object.keys(config).length, 10);
  assert.equal(config.horoscope, undefined);
  assert.equal(config.douyin, undefined);
  assert.equal(config.douyin2.url, 'http://localhost:8798/mcp');
  assert.equal(await $('#mk-horoscope').count(), 0);
  await shot('market');
  await go('food');
  assert.equal(await $('.cn-food .cn-kit a[target]').getAttribute('href'), '../connect-local/#mt');
  await click('.cn-food [data-a=mk-add]');
  assert.equal(await $('#cnsf [name=url]').inputValue(), 'http://localhost:8791/mcp');
  assert.equal(await $('#cnsf [name=via]').inputValue(), 'direct');
  assert.equal(await $('#cnsf [name=authType]').inputValue(), 'bearer');
  await $('#cnsf [name=auth]').fill('token-test');
  await click('[data-a=srv-test]');
  await $('#cntest .ok').waitFor();
  assert.ok(requests.at(-1).direct);
  assert.equal(requests.at(-1).headers.authorization, 'Bearer token-test');
  await click('[data-a=srv-save]');
  await page.waitForFunction(() => WMCP.servers().some(s => s.marketId === 'mt' && s.tools.length === 4));
  await go('market');
  assert.equal(await $('#mk-mt footer .cn-tag').innerText(), '已連接');
  for (const [k, entry] of Object.entries(config)) {
    const id = k === 'douyin2' ? 'dy2' : k;
    assert.equal(entry.type, 'streamableHttp');
    assert.equal(entry.disabled, true);
    assert.deepEqual(entry.autoApprove, []);
    if (SERVICES[k]) {
      assert.equal(entry.url, 'http://localhost:' + SERVICES[k].port + '/mcp');
      assert.equal(entry.headers.Authorization, 'Bearer YOUR_BRIDGE_TOKEN');
      assert.equal(await $('#mk-' + id + ' a').first().getAttribute('href'), SERVICES[k].repo);
    }
    await click('#mk-' + id + ' [data-a=mk-add]');
    if (['fetcher', 'baidu', 'xiaohongshu'].includes(id)) {
      assert.equal(await $('#cnsf .cn-kit a[download]').count(), 1);
      assert.match(await $('#cnsf').innerText(), /已就緒/);
    }
    const field = n => $('#cnsf [name=' + n + ']');
    assert.equal(await field('url').inputValue(), entry.url.replace('YOUR_API_KEY', ''));
    assert.equal(await field('via').inputValue(), SERVICES[k] ? 'direct' : 'relay');
    assert.equal(await field('authType').inputValue(), k === 'didi' ? 'none' : 'bearer');
    if (['mcd-mcp', 'didi', 'xiaohongshu', 'douyin2', 'telppa-qqbot'].includes(k)) {
      const key = k === 'didi' ? 'urlkey' : 'auth';
      assert.equal(await field(key).getAttribute('type'), 'password');
      const count = requests.length;
      await click('[data-a=srv-test]');
      await $('#cntest .no').waitFor();
      assert.equal(requests.length, count);
      await field(key).fill(k === 'didi' ? 'demo+/&=' : 'token-test');
      await click('[data-a=srv-test]');
      await $('#cntest .ok').waitFor();
      const batch = requests.slice(count);
      assert.deepEqual(batch.map(x => x.rpc.method), ['initialize','notifications/initialized','tools/list']);
      assert.equal(batch[0].rpc.params.protocolVersion, '2025-06-18');
      if (k === 'didi') {
        assert.equal(batch[0].body.url, 'https://mcp.didichuxing.com/mcp-servers?key=demo%2B%2F%26%3D');
        assert.equal(batch[0].body.auth, undefined);
      } else if (k === 'mcd-mcp') {
        assert.equal(batch[0].body.auth, 'Bearer token-test');
        assert.equal(batch[2].body.session, 'sid');
      } else assert.equal(batch[0].headers.authorization, 'Bearer token-test');
      await click('[data-a=srv-save]');
      assert.doesNotMatch(await $('#cnview').innerText(), /demo%|token-test/);
    } else await click('[data-a=srv-cancel]');
    await go('market');
  }
  assert.equal(await $('#mk-xiaohongshu footer .cn-tag').innerText(), '已連接');
  assert.equal(await $('#mk-dy2 footer .cn-tag').innerText(), '已連接');
  assert.notEqual(await $('#mk-dy footer .cn-tag').innerText(), '已連接');
  assert.notEqual(await $('#mk-xhs footer .cn-tag').innerText(), '已連接');
  assert.equal(await $('#mk-telppa-qqbot footer .cn-tag').innerText(), '已連接');
  for (const id of ['qq', 'qq-bot']) assert.notEqual(await $('#mk-' + id + ' footer .cn-tag').innerText(), '已連接');
  await $('#cnq').fill('telppa');
  assert.equal(await $('.cn-mk').count(), 1);
  await shot('qqbot');
  await $('#cnq').fill('xpzouying');
  assert.equal(await $('.cn-mk').count(), 1);
  await shot('xiaohongshu');
  await go('mcp');
  // 官方 QQ 的 MCP 入口與 Flow Studio 共存，AppSecret 不得送去握手或被存為記憶來源。
  await click('#cnview [data-p=qq]');
  await click('[data-a=qq-mcp]');
  assert.equal(await $('#cnsf [name=authType]').inputValue(), 'bearer');
  assert.equal(await $('#cnsf [name=memSrc]').isDisabled(), true);
  assert.equal(await $('#cnsf [name=memWrite]').isDisabled(), true);
  const beforeQQ = requests.length;
  await $('#cnsf [name=auth]').fill('not-an-mcp-token');
  await click('[data-a=srv-test]');
  assert.equal(await $('#cnsf [name=auth]').inputValue(), '');
  assert.equal(requests.length, beforeQQ);
  await click('[data-a=srv-cancel]');
  for (const id of ['mcd-mcp', 'didi', 'xiaohongshu']) {
    const sid = await page.evaluate(id => WMCP.servers().find(s => s.marketId === id).id, id);
    await click('.cn-mcp [data-a=srv-edit][data-sid="' + sid + '"]');
    const secret = $('#cnsf [name=' + (id === 'didi' ? 'urlkey' : 'auth') + ']');
    assert.ok(await secret.inputValue());
    if (id === 'xiaohongshu') await $('#cnsf [name=via]').selectOption('relay');
    else await $('#cnsf [name=url]').fill('https://other.example/mcp?key=');
    assert.equal(await secret.inputValue(), '');
    await click('[data-a=srv-cancel]');
  }
  const open = async (marketId, name) => {
    const sid = await page.evaluate(id => WMCP.servers().find(s => s.marketId === id).id, marketId);
    await click('.cn-mcp [data-a=srv][data-sid="' + sid + '"]');
    await click('#cnsheet [data-tool="' + name + '"]');
  };
  const submit = () => click('#cn-tool-form [type=submit]');
  const dismiss = () => click('.cn-shx');
  const calls = () => requests.filter(r => r.rpc.method === 'tools/call');
  await page.evaluate(() => WMCP.setPerm('cart', true));
  await open('mt', 'add_food_to_cart');
  await $('#cn-tool-form input').first().fill('紅燒牛肉麵');
  await submit();
  assert.match(await $('.wmc-warn').innerText(), /美團/);
  await click('[data-wmc=deny]');
  assert.equal(calls().length, 0);
  await page.evaluate(() => WMCP.setPerm('cart', false));
  await open('mcd-mcp', 'my-coupons');
  await submit();
  assert.equal(await $('.cn-output').innerText(), '<b>測試結果</b>');
  await dismiss();
  await page.evaluate(() => { WMCP.setPerm('account', true); WMCP.setPerm('order', true); });
  await open('mcd-mcp', 'auto-bind-coupons');
  await submit();
  assert.match(await $('.wmc-warn').innerText(), /所有目前可領/);
  await click('[data-wmc=deny]');
  assert.equal(calls().length, 1);
  await open('didi', 'wyc_new_order');
  await $('#cn-tool-form input').first().fill('116.123');
  await $('#cn-tool-form input').last().fill('["demo"]');
  await submit();
  assert.match(await $('.wmc-warn').innerText(), /叫車連結/);
  await click('[data-wmc=allow]');
  await $('.cn-output').waitFor();
  assert.deepEqual(calls().at(-1).rpc.params.arguments, {from_lng:'116.123', product_category:['demo']});
  await dismiss();
  await open('xiaohongshu','get_login_qrcode');
  await submit();
  await click('[data-wmc=allow]');
  await $('.cn-login').waitFor();
  assert.equal(await $('.cn-login').getAttribute('src'), 'data:image/png;base64,' + qr);
  assert.equal(calls().length, 3);
  await dismiss();
  await open('dy2','douyin_browser_login');
  assert.match(await $('#cn-tool-form').innerText(), /開啟電腦登入頁/);
  await submit();
  assert.match(await $('.wmc-warn').innerText(), /抖音 App/);
  await $('.cn-sheet').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await shot('douyin-confirm');
  await click('[data-wmc=deny]');
  assert.equal(calls().length, 3);
  await open('dy2','douyin_browser_login');
  await submit();
  await click('[data-wmc=allow]');
  await $('.cn-output').waitFor();
  assert.equal(calls().length, 4);
  assert.deepEqual(calls().at(-1).rpc.params, {name: 'douyin_browser_login', arguments: {}});
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(WMCP.logs()) + localStorage.getItem('warmth.mcp.calls')), /iVBOR|demo%2B|token-test|測試結果/);
  await dismiss();
  await page.evaluate(() => WMCP.setPerm('post', true));
  for (const decision of ['deny', 'allow']) {
    await open('telppa-qqbot', 'send_qqbot_message');
    await $('#cn-tool-form [data-field="0"]').fill('54321');
    await $('#cn-tool-form [data-field="1"]').fill('下午見');
    await submit();
    assert.match(await $('.wmc-to').innerText(), /54321/);
    assert.match(await $('.wmc-args').innerText(), /下午見/);
    assert.match(await $('.wmc-warn').innerText(), /QQ/);
    assert.equal(calls().length, 4);
    if (decision === 'deny') await shot('qqbot-confirm');
    await click('[data-wmc=' + decision + ']');
  }
  await $('.cn-output').waitFor();
  assert.equal(calls().length, 5);
  assert.deepEqual(calls().at(-1).rpc.params, { name: 'send_qqbot_message', arguments: { user_id: '54321', text: '下午見' } });
  await dismiss();
  await go('market');
  await $('#cnq').fill('');
  await $('.cn-wrap').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  for (const width of [320,390,768,1024]) {
    await page.setViewportSize({width, height: 844});
    assert.ok(await $('#cnview').evaluate(el => el.scrollWidth <= el.clientWidth + 1), '市集寬度 ' + width);
  }
  // 聊天裡的角色預設看不到 QQBot。單獨授權傳訊後，確認卡仍應完整顯示長訊息。
  await page.setViewportSize({width:390, height:844});
  // 私聊工具要核對對話成員和訊息 ID，拒絕後只回報本次沒做。
  await page.evaluate(() => {
    window.YWChatToolSource=m=>m.sender==='test' && m.conversationId==='test' && m.id==='qq-confirm-1' && {
      actor:'test',name:'測試角色',recall:true,remember:true,current:()=>true,
      reserve:()=>({id:'qq-approval',close(){}})
    };
  });
  await page.route(origin + '/api/conversations/test/action', r => r.fulfill({ json: {} }));
  await page.addScriptTag({url: origin + '/os/mcp-agent.js'});
  const message = '測試私訊'.repeat(50) + '最後一行';
  const available = await page.evaluate(text => {
    const s = WMCP.servers().find(s => s.marketId === 'telppa-qqbot');
    const tools = () => YWMcpAgent.avail('test').filter(x => x.sid === s.id).map(x => x.t.name);
    const before = tools();
    WMCP.role.setLevel('test', s.id, s.tools.find(t => t.name === 'send_qqbot_message'), 3);
    const args = JSON.stringify({user_id:'54321', text});
    YWMcpAgent.handleMessage({id:'qq-confirm-1', sender:'test', conversationId:'test', content:'[[工具 伺服器=' + s.name + ' 名稱=send_qqbot_message 參數=' + args + ']]'});
    return [before, tools()];
  }, message);
  assert.deepEqual(available, [[], ['send_qqbot_message']]);
  assert.equal(JSON.parse(await $('.ywm-pre').innerText()).text, message);
  const response = page.waitForResponse(origin + '/api/conversations/test/action');
  await click('.ywm-act [data-a=no]');
  const denied = (await response).request().postDataJSON();
  assert.equal(denied.expectedCharacter, 'test');
  assert.doesNotMatch(JSON.stringify(denied), /測試私訊|最後一行|54321/);
  assert.equal(calls().length, 5);
  // A failure must keep the upgrade path visible. Retrying requires a new confirmation.
  await go('mcp');
  qrMode = 'failed';
  await open('xiaohongshu','get_login_qrcode');
  await submit();
  await click('[data-wmc=allow]');
  await $('.cn-output.cn-err').waitFor();
  assert.match(await $('.cn-output').innerText(), /取碼失敗/);
  assert.equal(await $('.cn-login').count(),0);
  assert.equal(await $('#cnsheet a[download]').count(),1);
  qrMode = 'delayed';
  await click('#cnsheet [data-tool=get_login_qrcode]');
  await submit();
  assert.equal(calls().length,6);
  await click('[data-wmc=allow]');
  await $('#cn-qr-pending').waitFor();
  for (let i=0; !releaseQR && i<50; i++) await page.waitForTimeout(20);
  assert.ok(releaseQR);
  await click('.cn-sheet .cn-btn[data-a=sheet-x]');
  releaseQR();
  await $('#cn-qr-pending').waitFor({state:'detached'});
  assert.equal(await $('.cn-login').count(),0);
  assert.equal(calls().length,7);
  assert.deepEqual(errors, []);
  console.log('工具市集 10 份設定、Cline、憑證、工具探索、逐次確認、QR 顯示與版面測試通過。');
} finally { await browser.close(); }
