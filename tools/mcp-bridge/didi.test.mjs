// No real accounts, GPS, orders or network. Run the actual browser, vault, tool router and approval UI.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const origin = 'https://warmth.test',
  backend = 'https://project.test',
  secret = 'personal+/&=example';
const page = await browser.newPage({
  viewport: { width: 375, height: 812 },
  hasTouch: true,
  isMobile: true,
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
});
const $ = (selector) => page.locator(selector);
page.setDefaultTimeout(5500);
const errors = [],
  requests = [],
  calls = [];
page.on('pageerror', (e) => errors.push(e.message));
const tool = (name, required = [], annotations = {}) => ({
  name,
  annotations,
  inputSchema: {
    type: 'object',
    required,
    additionalProperties: false,
    properties: Object.fromEntries(required.map((k) => [k, { type: 'string' }])),
  },
});
const tools = [
  tool('maps_textsearch', ['city', 'keywords']),
  tool('maps_direction_transit', ['origin', 'destination', 'city']),
  tool('taxi_estimate', ['from_lng', 'from_lat', 'from_name', 'to_lng', 'to_lat', 'to_name']),
  tool('maps_direction_walking', [], { readOnlyHint: false }),
  ...[
    'taxi_create_order',
    'taxi_cancel_order',
    'taxi_query_order',
    'taxi_get_driver_location',
    'taxi_generate_ride_app_link',
    'wyc_new_order',
    'unlisted',
  ].map((x) => tool(x, [], { readOnlyHint: true })),
];
const load = async (id) => {
  await page.evaluate(
    (id) =>
      localStorage.setItem(
        'yowen_supabase_auth_v1',
        JSON.stringify({ user: { id }, access_token: 'old.user.token' }),
      ),
    id,
  );
  await page.reload();
  await page.evaluate(() => WMCPVault.ready);
};
const submit = async () => $('#cn-didi [type=submit]').click();
const dismiss = async () => {
  await $('.cn-shx').click();
  await $('#cnsheet').waitFor({ state: 'hidden' });
};
const connect = async () => $('[data-a=didi]').click();
async function plan(mode) {
  await $('#cn-didi [name=city]').fill('北京市');
  await $('#cn-didi [name=start]').fill('地點甲');
  await $('#cn-didi [name=end]').fill('地點乙');
  await submit();
  await $('#cn-didi [name=from]').selectOption('1');
  await $('#cn-didi [name=to]').selectOption('0');
  await $('#cn-didi [name=mode]').selectOption(mode);
  assert.equal(await $('#cn-didi [name=mode] option').count(), 2);
  assert.match(await $('[data-detail=from]').textContent(), /116.25,39.72/);
  assert.equal(calls.at(-1).name, 'maps_textsearch');
}
try {
  await page.addInitScript((backend) => {
    window.YOWEN_AUTH_CONFIG = { supabaseUrl: backend, supabasePublishableKey: 'public' };
    window.YowenID = { accessToken: async () => 'fresh.user.token' };
  }, backend);
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin === backend) {
      const headers = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'apikey,authorization,content-type',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      };
      if (req.method() !== 'POST') return route.fulfill({ headers, json: { ok: true } });
      const body = req.postDataJSON(),
        rpc = body.rpc;
      requests.push({ body, url: req.url(), auth: req.headers().authorization });
      const key = new URL(body.url).searchParams.get('key');
      if (key === 'bad-key') return route.fulfill({ headers, json: { ok: false, status: 403 } });
      if (!rpc.id) return route.fulfill({ headers, json: { ok: true, status: 202 } });
      let result = {};
      if (rpc.method === 'initialize')
        result = { protocolVersion: '2025-06-18', serverInfo: { name: 'DiDi' }, capabilities: { tools: {} } };
      if (rpc.method === 'tools/list') result = { tools: key === 'no-query' ? tools.slice(3) : tools };
      if (rpc.method === 'tools/call') {
        const p = rpc.params;
        calls.push(p);
        if (p.name === 'maps_textsearch') {
          const start = p.arguments.keywords === '地點甲';
          const matches = [
            {
              display_name: p.arguments.keywords,
              address: '<img src=x onerror=alert()>',
              location: { lng: start ? 116.21 : 116.32, lat: 39.7 },
            },
          ];
          if (start)
            matches.push({ display_name: '甲二號', address: '第 2 站', location: { lng: 116.25, lat: 39.72 } });
          result = { content: [{ type: 'text', text: JSON.stringify(matches) }] };
        } else if (p.name === 'taxi_estimate') {
          result = {
            content: [{ type: 'text', text: '預估' }],
            structuredContent: {
              traceId: 'no-log',
              items: [{ productName: '測試車型', priceText: '測試價格' }],
            },
          };
        } else result = { content: [{ type: 'text', text: JSON.stringify({ line: '測試路線' }) }] };
      }
      return route.fulfill({
        headers,
        json: { ok: true, status: 200, rpc: { jsonrpc: '2.0', id: rpc.id, result } },
      });
    }
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
    const local = fileURLToPath(new URL('../..' + url.pathname, import.meta.url));
    return existsSync(local)
      ? route.fulfill({ path: local, ...(local.endsWith('.mjs') ? { contentType: 'text/javascript' } : {}) })
      : route.fulfill({ status: 404 });
  });
  await page.goto(origin + '/os/Connect.html#market/didi');
  await connect();
  await $('#cn-didi [name=key]').fill(secret);
  await submit();
  await $('#cn-didi [role=status]').filter({ hasText: '登入' }).waitFor();
  assert.equal(requests.length, 0);
  await load('A');
  await page.evaluate(() => WarmthConnect.go(''));
  await connect();
  const key = $('#cn-didi [name=key]');
  for (const [input, why] of [
    ['bad-key', '拒絕存取'],
    ['no-query', '沒有開放'],
  ]) {
    await key.fill(input);
    await submit();
    await $('#cn-didi [role=status]').filter({ hasText: why }).waitFor();
    assert.equal(await key.inputValue(), '');
    assert.equal(await page.evaluate(() => WMCP.servers().length), 0);
  }
  await key.fill(secret);
  await submit();
  await $('#cn-didi [name=city]').waitFor();
  assert.deepEqual(
    await page.evaluate(() => WMCP.tools().map((t) => t.name)),
    tools.slice(0, 3).map((t) => t.name),
  );
  assert(await page.evaluate(() => WMCP.servers()[0].vaultRef && !WMCP.servers()[0].url.includes('?')));
  assert.deepEqual(
    await page.evaluate(async () => {
      const s = WMCP.servers()[0];
      return Promise.all(
        [
          WMCP.rpc(s, 'tools/call', { name: 'taxi_create_order' }, { confirmed: true }),
          WMCP.rpc(s, 'tools/call', { name: 'maps_textsearch', arguments: {} }),
          WMCP.rpc({ ...s, url: 'https://elsewhere.invalid/' }, 'initialize', {}),
          WMCP.direct(s, 'tools/list', {}),
          WMCP.rpc(s, 'prompts/get', {}),
        ].map((p) =>
          p.then(
            () => false,
            () => true,
          ),
        ),
      );
    }),
    [true, true, true, true, true],
  );
  assert.equal(calls.length, 0);
  assert.equal(
    await page.evaluate(async () => {
      window.__wc = { base: 'https://elsewhere.invalid/' };
      try {
        await WMCP.rpc(WMCP.servers()[0], 'tools/list', {});
        return false;
      } catch (e) {
        return e.message.includes('轉送服務');
      } finally {
        delete window.__wc;
      }
    }),
    true,
  );
  await plan('taxi_estimate');
  assert.equal(await $('#cn-didi img').count(), 0);
  await submit();
  await page.getByText('測試價格').waitFor();
  assert.deepEqual(calls.at(-1).arguments, {
    from_name: '甲二號',
    from_lng: '116.25',
    from_lat: '39.72',
    to_name: '地點乙',
    to_lng: '116.32',
    to_lat: '39.7',
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await dismiss();
  await connect();
  await plan('maps_direction_transit');
  await submit();
  await $('.cn-output').filter({ hasText: '測試路線' }).waitFor();
  assert.deepEqual(calls.at(-1).arguments, {
    origin: '116.25,39.72',
    destination: '116.32,39.7',
    city: '北京市',
  });
  assert(
    requests.every(
      (r) =>
        r.url === backend + '/functions/v1/mcp' &&
        !r.body.auth &&
        r.auth === 'Bearer fresh.user.token' &&
        r.body.url.startsWith('https://mcp.didichuxing.com/mcp-servers?key='),
    ),
  );
  assert.equal(requests.at(-1).body.url.split('?key=')[1], encodeURIComponent(secret));
  await dismiss();
  await connect();
  await $('#cn-didi [name=city]').fill('北京市');
  await $('#cn-didi [name=start]').fill('地點甲');
  await page.evaluate(() => {
    const old = YowenID.accessToken;
    YowenID.accessToken = () =>
      new Promise((resolve) => {
        window.releaseAccess = async () => {
          YowenID.accessToken = old;
          resolve(await old());
        };
      });
  });
  const beforeCancel = calls.length;
  await submit();
  await page.waitForFunction(() => window.releaseAccess !== undefined);
  await dismiss();
  await page.evaluate(() => window.releaseAccess());
  assert.equal(calls.length, beforeCancel);
  await page.addScriptTag({ url: origin + '/os/mcp-agent.js' });
  assert(await page.evaluate(() => YWMcpAgent.route('A', '滴滴出行').filter((x) => x.confirm).length === 3));
  await connect();
  await plan('taxi_estimate');
  const previous = calls.length;
  await page.evaluate(() => WMCP.setPerm('search', false));
  await submit();
  await $('#cn-didi [role=status]').filter({ hasText: '還沒開放' }).waitFor();
  assert.equal(calls.length, previous);
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  for (const value of [secret, encodeURIComponent(secret), '116.25', '甲二號', 'no-log'])
    assert(!stored.includes(value));
  await load('B');
  assert.equal(await page.evaluate(() => WMCP.servers().length), 0);
  await load('A');
  assert.equal(await page.evaluate(() => WMCP.servers()[0].auth), secret);
  assert.deepEqual(errors, []);
  console.log(
    'OK DiDi consent, relay, vault, account isolation, POIs, price, directions, privilege boundaries',
  );
} catch (e) {
  console.error((await $('#cnsheet').textContent()).slice(0, 280), errors);
  throw e;
} finally {
  await browser.close();
}
