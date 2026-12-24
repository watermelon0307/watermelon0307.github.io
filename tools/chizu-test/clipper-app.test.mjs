// 剪藏在瀏覽器裡真的用一遍：書籤小程式把別的網站的內容交過來、畫線與批註、貼上、分頁組、別人傳來的假資料不會自己存。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const ARTICLE = `<!doctype html><html lang="zh-Hant"><head><title>雨水怎麼變成山泉｜山邊日報</title><meta property="og:site_name" content="山邊日報"><meta name="author" content="林小滿"><meta property="article:published_time" content="2026-03-02T08:00:00+08:00"></head><body><nav><a href="/">首頁</a><a href="/hot">熱門</a></nav><article><h1>雨水怎麼變成山泉</h1><p>山上的雨下來之後，不會馬上流走。大約三成滲進土裡，慢慢往下走。這個過程可能要好幾個月，也可能要幾十年。</p><h2>土壤是第一層濾網</h2><p id="pick">落葉和腐植土像海綿一樣，先把水留住，再一點一點放出來。因為水走得慢，泥沙會留在土裡。</p><figure><img src="/pic.png" alt="山泉"><figcaption>雨後第三天的泉口</figcaption></figure><blockquote>水走得愈慢，就愈乾淨。</blockquote><p>在台灣的中海拔山區，研究人員量到的平均停留時間是 4.2 年，比過去估計的久。這代表今天喝到的水，有一部分是好幾年前的雨。</p></article><aside>熱門文章</aside><footer>版權所有</footer><script>window.bad=1</script></body></html>`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const clipsOf = (p) => p.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.all('webclip').map((c) => ({ id: c.id, title: c.title, byline: c.byline, site: c.site, published: c.published, part: c.part, types: c.blocks.map((b) => b.type), images: c.blocks.filter((b) => b.type === 'image').map((b) => ({ blobId: b.blobId, url: b.url })), marks: c.marks }))));

test('剪藏：從別的網站剪、畫線、貼上、分頁組', { timeout: 200000 }, async (t) => withBrowser(async ({ open, url }) => {
  const app = await open({ size: 'desktop', path: '/chizu/#/clipper' }), ctx = app.context(); await app.waitForSelector('.cw-take');
  await ctx.route('https://news.test/**', (r) => (r.request().url().endsWith('.png') ? r.fulfill({ contentType: 'image/png', body: PNG }) : r.fulfill({ contentType: 'text/html; charset=utf-8', body: ARTICLE })));
  const code = await app.evaluate(() => import('/chizu/modules/clipper/bookmarklet.mjs').then((m) => decodeURIComponent(m.bookmarklet(m.homeUrl()).slice(11)))), site = await ctx.newPage(); await site.goto('https://news.test/water');

  await t.test('小程式把整篇連同圖片交過來，按了才存', async () => {
    const [pop] = await Promise.all([ctx.waitForEvent('page'), site.evaluate(code)]); await pop.waitForSelector('.cw-got p', { timeout: 15000 }); assert.equal((await clipsOf(app)).length, 0, '還沒按就不能存'); assert.equal(await pop.locator('.cw-catch input').first().inputValue(), '雨水怎麼變成山泉');
    await pop.locator('[role=switch]').click(); await pop.getByRole('button', { name: '存下來' }).click(); await pop.getByRole('button', { name: '打開來讀' }).waitFor({ timeout: 15000 }); await app.waitForTimeout(400); const [c] = await clipsOf(app);
    assert.deepEqual([c.title, c.byline, c.site, c.published], ['雨水怎麼變成山泉', '林小滿', '山邊日報', '2026-03-02']); assert.ok(c.types.includes('heading') && c.types.includes('quote') && c.types.includes('image')); assert.match(c.images[0].blobId, /^blob_/, '同一個網站的圖要存進來'); await pop.close();
  });
  await t.test('先選取再按，只剪那一段', async () => {
    await site.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('pick')); getSelection().removeAllRanges(); getSelection().addRange(r); }); const [pop] = await Promise.all([ctx.waitForEvent('page'), site.evaluate(code)]); await pop.waitForSelector('.cw-got p', { timeout: 15000 }); await pop.getByRole('button', { name: '存下來' }).click(); await pop.getByRole('button', { name: '打開來讀' }).waitFor(); await app.waitForTimeout(300); const c = (await clipsOf(app)).find((x) => x.part); assert.deepEqual(c.types, ['paragraph']); await pop.close();
  });
  await t.test('別的網站傳來的東西只顯示、不會自己存，裡面的程式也不會執行', async () => {
    const n = (await clipsOf(app)).length, evil = await ctx.newPage(); await evil.goto('https://news.test/evil'); const [pop] = await Promise.all([ctx.waitForEvent('page'), evil.evaluate((u) => { const w = open(u + '/chizu/#/clipper/catch'); addEventListener('message', (e) => { if (e.data?.chizu === 'ready') w.postMessage({ chizu: 'page', url: 'javascript:alert(1)', title: '<img src=x onerror=window.bad=1>', html: '<article><p>' + '假的內容一段一段。'.repeat(30) + '<img src=x onerror="window.bad=1"><a href="javascript:window.bad=1">點我</a></p></article>' }, '*'); }); }, url)]);
    await pop.waitForSelector('.cw-got p', { timeout: 15000 }); await pop.waitForTimeout(500); assert.equal(await pop.evaluate(() => window.bad), undefined); assert.equal((await clipsOf(app)).length, n); await pop.close(); await evil.close();
  });
  await t.test('畫線、寫批註、復原，重新打開還在', async () => {
    const id = (await clipsOf(app)).find((c) => !c.part).id; await app.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go('#/clipper/' + x)), id); await app.waitForSelector('.cw-body p'); await app.evaluate(() => { const p = document.querySelector('.cw-body p').firstChild, r = document.createRange(); r.setStart(p, 17); r.setEnd(p, 31); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await app.locator('.mk-bar').waitFor(); await app.locator('.mk-act', { hasText: '眉批' }).click(); await app.locator('.mk-pop textarea').fill('其他七成去哪裡了'); await app.locator('.mk-pop').getByRole('button', { name: '好', exact: true }).click(); await app.waitForTimeout(400); const c = (await clipsOf(app)).find((x) => x.id === id); assert.equal(c.marks.length, 1); assert.equal(c.marks[0].note, '其他七成去哪裡了'); assert.equal(await app.locator('mark[data-m]').first().textContent(), c.marks[0].text);
    await app.waitForSelector('.cw-mn'); await app.reload(); await app.waitForSelector('mark[data-m]'); assert.equal(await app.locator('mark[data-m]').first().textContent(), c.marks[0].text);
    const md = await app.evaluate((x) => Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/clipper/more.mjs')]).then(([s, m]) => m.marksMarkdown(s.store.peek(x))), id); assert.match(md, /\?mark=m_/); assert.match(md, /其他七成去哪裡了/);
  });
  await t.test('貼網址抓不到時說明原因，先存網址；貼上一整頁的內容能補進去', async () => {
    await app.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/clipper'))); await ctx.route('https://closed.test/**', (r) => r.abort()); await app.locator('.cw-take input').fill('https://closed.test/story/one'); await app.locator('.cw-take button').click(); await app.locator('.cw-stuck').waitFor({ timeout: 20000 }); await app.locator('.cw-stuck button').first().click(); await app.waitForTimeout(300); let c = (await clipsOf(app)).find((x) => x.site === 'closed.test'); assert.ok(c && !c.types.length);
    const got = await app.evaluate(async (h) => { const m = await import('/chizu/modules/clipper/take.mjs'), r = await m.fromPaste({ html: h, text: '', url: 'https://closed.test/story/one' }); return { title: r.data.title, n: r.data.blocks.length, menu: r.data.blocks.some((b) => /首頁|熱門文章/.test(b.content)) }; }, ARTICLE.replace('</article>', '<p>這一段是為了讓文章夠長，才會去挑出正文。'.repeat(20) + '</article>')); assert.ok(got.n > 4 && !got.menu, JSON.stringify(got));
  });
  await t.test('分頁組：存一串網址、被擋下的會標出來', async () => {
    const r = await app.evaluate(() => import('/chizu/core/registry.mjs').then((m) => m.runTool('save_tabs', { title: '京都', text: '嵐山 https://news.test/1\n清水寺 https://news.test/2\nhttps://news.test/3' }, { source: 'user' }))); await app.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), r.open); await app.waitForSelector('.cw-tab'); assert.equal(await app.locator('.cw-tab').count(), 3); await app.evaluate(() => { let n = 0; window.open = () => (n++ ? null : { opener: 1 }); }); await app.getByRole('button', { name: '全部打開' }).click(); await app.waitForTimeout(200); assert.equal(await app.locator('.cw-tab em').count(), 2);
  });
  await t.test('收件箱裡的網址會建議剪藏', async () => { const s = await app.evaluate(() => import('/chizu/core/registry.mjs').then(async (m) => { await m.moreReady(); const t = m.tools.get('clip_page').inbox; return [t.match({ files: [] }, 'https://news.test/2026/water-story').score, t.match({ files: [] }, 'https://www.youtube.com/watch?v=1').score, t.match({ files: [] }, '明天要去看牙醫，三點半')]; })); assert.ok(s[0] > 0.85 && s[1] < 0.7 && s[2] === null); });
  assert.deepEqual(app.errors.filter((e) => !/writer|story|404|closed\.test|ERR_FAILED/.test(e)), []);
}));
