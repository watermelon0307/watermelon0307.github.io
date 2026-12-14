// node tools/mcp-bridge/spotify.test.mjs — 手機版音樂頁 + WMCP，攔截所有網路。
// 需要 Playwright。可用 PLAYWRIGHT_MODULE、CHROMIUM_PATH 指定模組和瀏覽器。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const executablePath = process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  const errors = [], calls = [], origin = 'https://warmth.test';
  const song = { name: '<b>晴天</b>', artists: ['歌手甲', '歌手乙'], id: 'a123' };
  const replies = {
    get: JSON.stringify({ ...song, is_playing: false }), start: 'Playback starting.', pause: 'Playback paused.',
    skip: 'Skipped to next track.', add: 'Track added to queue.'
  };
  let bad = false;
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `
      <style>body{margin:0}</style><script src="/os/mcp.js"></script>
      <script>window.WarmthOS = {fetch: window.fetch.bind(window), music: {state:{}, on(fn){window.renderMusic=fn}}, nav(url){window.lastNav=url}}</script>
      <iframe style="border:0;width:100vw;height:100vh" src="/os/Music.dc.html"></iframe>` });
    if (url.pathname === '/mcp') {
      const rpc = req.postDataJSON();
      assert.equal(rpc.method, 'tools/call');
      calls.push(rpc.params);
      const text = bad ? 'Unexpected error occurred: No active device. example-secret' :
        rpc.params.name === 'SpotifySearch' ? JSON.stringify({ tracks: [song, { ...song, is_playable: false }] }) : replies[rpc.params.arguments.action];
      return route.fulfill({ json: { id: rpc.id, jsonrpc: '2.0', result: { content: [{ type: 'text', text }] } } });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    const path = fileURLToPath(new URL('../..' + url.pathname, import.meta.url));
    return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 });
  });

  await page.goto(origin);
  const frame = page.frameLocator('iframe'), box = frame.locator('.nspotify');
  const click = a => box.locator('[data-sp="' + a + '"]').first().click();
  const tab = src => frame.locator('.nsrc [data-src="' + src + '"]').click();
  const logs = () => page.evaluate(() => WMCP.logs());
  await tab('spotify');
  await click('market');
  assert.equal(await page.evaluate(() => lastNav), origin + '/os/Connect.html#market/spotify');
  await page.evaluate(() => {
    const tools = ['SpotifySearch', 'SpotifyPlayback', 'SpotifyQueue'].map(name => ({ name, need: WMCP.needOf({ name }) }));
    WMCP.setPerm('search', false);
    WMCP.putServer({ id: 'off', name: 'Spotify', on: false, tools });
    WMCP.putServer({ id: 'other', name: 'Spotify', on: true, tools: [{ name: 'search' }] });
    WMCP.putServer({ id: 'test', name: 'Spotify MCP', on: true, via: 'direct', url: location.origin + '/mcp', tools });
  });
  const input = box.locator('input');
  await input.fill('晴天');
  await page.evaluate(() => renderMusic());
  assert.equal(await input.inputValue(), '晴天');
  await input.press('Enter');
  assert.equal((await logs())[0].kind, 'blocked');
  assert.equal(calls.length, 0);
  await page.evaluate(() => WMCP.setPerm('search', true));
  await input.press('Enter');
  await box.locator('.sp-row').first().waitFor();
  assert.deepEqual(calls, [{ name: 'SpotifySearch', arguments: { query: '晴天', qtype: 'track', limit: 10 } }]);
  assert.match(await box.innerText(), /<b>晴天<\/b>.*\n歌手甲 \/ 歌手乙/);
  assert.ok(await box.locator('[data-sp="play"]').last().isDisabled());

  await click('play');
  assert.equal((await logs())[0].kind, 'blocked');
  assert.equal(calls.length, 1);
  await click('perms');
  assert.equal(await page.evaluate(() => lastNav), origin + '/os/Connect.html#perm');
  await page.evaluate(() => WMCP.setPerm('music', true));
  await click('play');
  await click('cancel');
  assert.equal((await logs())[0].kind, 'cancel');
  assert.equal(calls.length, 1);
  await click('play');
  await page.evaluate(() => WMCP.setPerm('music', false));
  await box.locator('[data-sp="yes"]').waitFor({ state: 'detached' });
  assert.equal(calls.length, 1);
  await page.evaluate(() => WMCP.setPerm('music', true));

  for (const [button, args] of [
    ['play', { action: 'start', spotify_uri: 'spotify:track:a123' }],
    ['pause', { action: 'pause' }], ['start', { action: 'start' }], ['skip', { action: 'skip' }],
    ['get', { action: 'get' }], ['add', { action: 'add', track_id: 'a123' }]
  ]) {
    const count = calls.length;
    await click(button);
    await box.locator('[data-sp="yes"]').waitFor();
    assert.equal(calls.length, count);
    await click('yes');
    await box.locator('input:enabled').waitFor();
    assert.equal(calls.length, count + 1);
    assert.deepEqual(calls.at(-1), { name: button === 'add' ? 'SpotifyQueue' : 'SpotifyPlayback', arguments: args });
    assert.ok((await logs())[0].ok);
  }
  bad = true;
  await input.press('Enter');
  await box.getByText(/請先在手機或電腦開啟 Spotify/).waitFor();
  assert.equal((await logs())[0].ok, false);
  assert.doesNotMatch(JSON.stringify(await logs()) + await box.innerText(), /example-secret/);
  await page.evaluate(() => WMCP.delServer('test'));
  await box.locator('[data-sp="market"]').waitFor();
  await tab('qq');
  await frame.locator('.nqq textarea').waitFor();
  await tab('netease');
  await frame.locator('.wos-ncm[data-plat=netease]').waitFor();
  await page.evaluate(() => { delete window.WMCP; });
  await tab('spotify'); // 舊版外殼沒有 WMCP 時由本頁載入
  await box.locator('[data-sp="market"]').waitFor();
  assert.ok(await box.evaluate(() => !!window.WMCP));
  assert.deepEqual(errors, []);
  console.log('Spotify 分頁、工具發現、搜尋、授權與確認、裝置控制、佇列、錯誤與平台切換通過。');
} finally {
  await browser.close();
}
