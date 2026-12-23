// 芝芝商店：第一方外掛都裝得起來、從逛到裝到移除走一遍、訂閱別人的目錄、助手不能自己裝
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
let page, stop, done;
const JS = (v, perms, text) => `/* chizu ${JSON.stringify({ id: 'far-widget', name: '遠方的小工具', version: v, author: '別人', permissions: perms, widgets: [{ id: 'w', name: '遠方' }] })} */\nchizu.widget('w', () => ui.text('${text}'));`;
const far = { v: '1.0.0', perms: [], text: '第一版' };
before(async () => { await new Promise((ok, no) => { done = withBrowser(async ({ open }) => {
  page = await open({ size: 'phone', path: '/chizu/#/store' }); await page.route('https://open.er-api.com/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { result: 'success', base_code: 'USD', time_last_update_unix: 1798000000, rates: { USD: 1, TWD: 32, JPY: 155, EUR: .92 } } })); await page.route('https://plugins.example/**', async (r) => { const u = r.request().url(), headers = { 'access-control-allow-origin': '*' }; if (u.endsWith('/list.json')) return r.fulfill({ headers, json: { chizu: 'catalog', name: '別人的目錄', items: [{ id: 'far-widget', name: '遠方的小工具', version: far.v, desc: '示範', kinds: ['widget'], url: 'far.js' }] } }); if (u.endsWith('/far.js')) return r.fulfill({ headers, contentType: 'text/javascript', body: JS(far.v, far.perms, far.text) }); return r.fulfill({ status: 404, headers, body: 'x' }); });
  await page.evaluate(async () => { const at = (p) => import('/chizu/' + p); window.S = { ins: await at('ext/installed.mjs'), packs: await at('ext/packs/index.mjs'), feeds: await at('ext/feeds.mjs'), reg: await at('core/registry.mjs'), go: (await at('core/router.mjs')).go }; await S.reg.moreReady(); });
  await new Promise((r) => { stop = r; ok(); });
}).catch(no); }); });
after(async () => { stop?.(); await done; });
const go = (h) => page.evaluate((h) => S.go(h), h);

test('第一方外掛都讀得進來，名稱、說明、圖示、作者都有，代號不重複', async () => {
  const r = await page.evaluate(async () => { const out = []; for (const p of S.packs.PACKS) { const l = await S.ins.inspect(await S.packs.packBytes(p.id)), m = l.pack.manifest; out.push({ id: m.id, why: l.why, ok: !!(m.name && m.desc && m.icon && m.author), same: m.version === p.version && m.name === p.name }); } return out; });
  assert.ok(r.length >= 12, `${r.length} 個`); assert.equal(new Set(r.map((x) => x.id)).size, r.length); assert.deepEqual(r.filter((x) => x.why || !x.ok || !x.same), []);
});
test('手機上：搜尋 → 詳細頁 → 安裝前看得到權限 → 裝好 → 移除 → 還原', async () => {
  await page.getByRole('searchbox').first().fill('匯率'); await page.locator('a[href="#/store/ext/fx-rate"], button').filter({ hasText: '匯率' }).first().click(); await page.getByRole('button', { name: '安裝', exact: true }).first().click(); const box = page.getByRole('dialog'); await box.waitFor(); const say = await box.innerText();
  assert.match(say, /open\.er-api\.com/, '會連去哪裡要寫出來'); await box.getByRole('button', { name: /安裝/ }).last().click(); await page.waitForFunction(() => S.ins.extOf('fx-rate')?.on); assert.equal((await overflow(page)).length ?? 0, 0);
  const back = await page.evaluate(async () => { const r = S.ins.extOf('fx-rate'); S.ins.remove(r.extId ?? r.id); const gone = !S.ins.extOf('fx-rate'), left = S.ins.goneExts().map((x) => x.extId); S.ins.restore('fx-rate'); return { gone, left, on: !!S.ins.extOf('fx-rate') }; }); assert.deepEqual(back, { gone: true, left: ['fx-rate'], on: true });
});
test('訂閱別人的目錄：裝得起來、有新版會說、雜湊不對就不收', async () => {
  const r = await page.evaluate(async () => { const f = await S.feeds.subscribe('https://plugins.example/list.json'), l = await S.ins.inspect(await S.feeds.download('https://plugins.example/far.js')); await S.ins.install(l.pack, { from: { type: 'feed', url: 'https://plugins.example/far.js', feed: 'https://plugins.example/list.json' } }); const bad = await S.feeds.download('https://plugins.example/far.js', { sha256: '0'.repeat(64) }).then(() => '收了', (e) => e.message), no = await S.feeds.subscribe('https://plugins.example/none.json').then(() => '收了', (e) => e.message); return { n: S.feeds.feeds().length, name: S.feeds.feeds()[0].name, v: S.ins.extOf('far-widget').version, bad, no }; });
  assert.equal(r.n, 1); assert.equal(r.name, '別人的目錄'); assert.equal(r.v, '1.0.0'); assert.doesNotMatch(r.bad, /收了/); assert.doesNotMatch(r.no, /收了/);
  Object.assign(far, { v: '1.2.0', perms: ['read:task'], text: '第二版' }); const n = await page.evaluate(async () => { await S.feeds.refreshFeeds({ old: 0 }); const rec = S.ins.extOf('far-widget'), l = await S.ins.inspect(await S.feeds.download('https://plugins.example/far.js')); return { to: S.feeds.newerOf(rec, S.packs.PACKS)?.version, change: l.change, added: l.added.map((p) => p.id) }; }); assert.deepEqual(n, { to: '1.2.0', change: 'update', added: ['read:task'] });
  await go('#/store/mine'); await page.getByText('遠方的小工具').first().waitFor();
});
test('助手要裝外掛一定先問，問的時候列出權限；沒答應就不裝', async () => {
  const r = await page.evaluate(async () => { let seen = null; const say = (ok) => S.reg.runTool('install_extension', { id: '每日一首' }, { source: 'ai', confirm: async ({ preview }) => { seen = preview; return ok; } }).then((x) => x.message, (e) => '沒做：' + e.message), none = await S.reg.runTool('install_extension', { id: '每日一首' }, { source: 'ai' }).then(() => '裝了', (e) => '沒做：' + e.message), no = await say(false), before = !!S.ins.allExts().find((x) => x.title === '每日一首'), yes = await say(true); return { none, no, before, yes, seen: JSON.stringify(seen) }; });
  assert.match(r.none, /沒做/); assert.match(r.no, /沒做/); assert.equal(r.before, false); assert.match(r.yes, /裝好了/); assert.match(r.seen, /每日一首/);
});
test('不出現沒有根據的數字：下載量、評分、評論、收益', async () => { for (const h of ['#/store', '#/store/ext/fx-rate']) { await go(h); await page.waitForTimeout(700); assert.doesNotMatch(await page.locator('main, #app, body').first().innerText(), /\d+ 次下載|★|顆星|\d+ 則評論|收益/); } assert.deepEqual(page.errors.filter((e) => !/serviceWorker|plugins\.example|404/.test(e)), []); });
