// 開發者中心：起點都能跑、邊寫邊看得到錯、試跑會先問、別的分頁要配對才能用
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './browser.mjs';
import { listZip } from '../../chizu/fmt/zip.mjs';
let page, stop, done;
before(async () => { await new Promise((ok, no) => { done = withBrowser(async ({ open }) => {
  page = await open({ size: 'desktop', path: '/chizu/#/dev' }); await page.evaluate(async () => { const at = (p) => import('/chizu/' + p); window.D = { store: (await at('core/store.mjs')).store, settings: (await at('core/settings.mjs')).settings, reg: await at('core/registry.mjs'), st: (await at('modules/dev/starters.mjs')).STARTERS, pack: await at('ext/pack.mjs'), run: await at('ext/run.mjs'), ins: await at('ext/installed.mjs'), go: (await at('core/router.mjs')).go, bridge: await at('ext/bridge.mjs') }; await D.reg.moreReady(); });
  await new Promise((r) => { stop = r; ok(); });
}).catch(no); }); });
after(async () => { stop?.(); await done; });
const namesOf = (path) => listZip(new Uint8Array(readFileSync(path))).map((e) => e.name).sort();
const go = (h) => page.evaluate((h) => D.go(h), h);

test('六個起點的說明書都合格，照著跑都有結果', async () => {
  const r = await page.evaluate(async () => {
    const out = {}; for (const s of D.st) { const p = await D.pack.readPack(s.source), m = p.manifest, logs = [], d = D.run.draft({ manifest: m, code: p.code, onLog: (e) => logs.push(e), config: { url: 'https://x.example/a.json' } }), x = await d.run(); try {
      const [kind, l] = ['widgets', 'blocks', 'importers', 'sources', 'nodes'].map((k) => [k, m[k]]).find(([, v]) => v?.length); if (kind === 'widgets' || kind === 'blocks') { let tree; await x.open(kind.slice(0, -1), l[0].id, kind === 'widgets' ? { size: 'm', cfg: {} } : { block: { a: '便宜\n近', b: '' }, readOnly: false }, { paint: (t) => { tree = t; }, error: (e) => { tree = { bad: e.message }; }, cfg() {}, update() {} }); for (let i = 0; i < 100 && !tree; i++) await new Promise((r) => setTimeout(r, 30)); out[s.id] = JSON.stringify(tree); }
      else out[s.id] = JSON.stringify(await x.call(kind.slice(0, -1), l[0].id, [kind === 'importers' ? { name: 'a.txt', text: '買牛奶\n\n繳費' } : kind === 'nodes' ? { list: 'a\na' } : { config: {} }]).catch((e) => ({ net: e.message }))); } finally { d.close(); } } return out;
  });
  assert.match(r.widget, /杯/); assert.match(r.tasks, /"t":/); assert.doesNotMatch(r.tasks, /bad/); assert.match(r.block, /多 2 個/); assert.match(r.importer, /買牛奶.*繳費/); assert.match(r.node, /"picked":"a"/); assert.match(r.source, /net|rows/);
});
test('寫外掛：錯在第幾行看得到，改好就恢復，裝起來會先問', async () => {
  await page.locator('.dv-begin button').first().click(); await page.locator('.xs-w').first().waitFor(); await page.getByText('喝一杯').waitFor(); const ta = page.locator('textarea').first(), src = await ta.inputValue();
  await ta.fill(src.replace('view(me) {', 'view(me) {{{')); await page.locator('.dv-log .is-bad').first().waitFor(); await ta.fill(src.replace('"id": "my-water"', '"id": "My Water"')); await page.getByText('說明書要改一下').waitFor(); await ta.fill(src); await page.getByText('喝一杯').waitFor(); await page.getByText('跑起來了').waitFor();
  await page.getByRole('button', { name: '裝起來' }).click(); const box = page.getByRole('dialog'); await box.waitFor(); await box.getByRole('button', { name: /安裝|裝/ }).last().click(); await page.waitForFunction(() => D.ins.extOf('my-water')); const s = await page.evaluate(() => D.store.all('extdraft').length); assert.equal(s, 1);
  await page.locator('.dv-studio').getByRole('button', { name: '更多' }).click(); const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: '打包成 zip' }).click()]); assert.deepEqual(namesOf(await zip.path()), ['main.js', 'manifest.json']); const again = await page.evaluate(async (b) => { const p = await D.pack.readPack(new Uint8Array(b)); return [p.manifest.id, p.code.includes('喝一杯')]; }, [...readFileSync(await zip.path())]); assert.deepEqual(again, ['my-water', true]);
});
test('工具試跑：讀的直接跑；會改東西的先看預覽，取消就什麼都沒變', async () => {
  await go('#/dev/tools/create_task'); await page.getByRole('heading', { name: '新增待辦' }).waitFor(); await page.getByRole('tab', { name: 'JSON' }).click(); await page.locator('.dv-run textarea').fill('{"title":"試跑的待辦"}'); await page.getByRole('button', { name: '先看會做什麼' }).click(); const box = page.getByRole('dialog'); await box.waitFor(); await box.getByRole('button', { name: '取消' }).click(); await box.waitFor({ state: 'hidden' }); assert.equal(await page.evaluate(() => D.store.all('task').length), 0);
  await page.getByRole('button', { name: '先看會做什麼' }).click(); await box.getByRole('button', { name: '執行' }).click(); await box.waitFor({ state: 'hidden' }); await page.locator('.dv-result pre').waitFor(); assert.equal(await page.evaluate(() => D.store.all('task')[0].title), '試跑的待辦'); await page.locator('.dv-run textarea').fill('{壞掉'); await page.getByRole('button', { name: '先看會做什麼' }).click(); await page.getByText('參數不是 JSON').waitFor();
});
test('別的分頁：沒打開就進不來；配對時數字一樣，只能做開放的事，移除就斷', async () => {
  const other = await page.context().newPage(); await other.goto(page.url().split('#')[0] + 'ext/README.md').catch(() => {}); await other.goto(new URL('/chizu/manifest.webmanifest', page.url()).href).catch(() => {}); if (!/^http/.test(other.url())) await other.goto(new URL('/404.html', page.url()).href);
  const start = () => other.evaluate(async () => { const { connectChizu } = await import('/chizu/ext/client.mjs'); window.code = null; window.p = connectChizu({ name: '我的看板', want: ['read', 'create', 'delete'], wait: 2500, onCode: (c) => { window.code = c; } }); window.p.catch(() => {}); });
  await start(); assert.match(await other.evaluate(() => window.p.then(() => '連上了', (e) => e.message)), /[\u4e00-\u9fff]/); await page.evaluate(() => D.bridge.setApi(true)); await page.waitForFunction(() => D.bridge.leads.value); await other.evaluate(async () => { const { connectChizu } = await import('/chizu/ext/client.mjs'); window.p = connectChizu({ name: '我的看板', want: ['read', 'create', 'delete'], onCode: (c) => { window.code = c; } }); window.p.catch(() => {}); });
  const box = page.getByRole('dialog'); await box.waitFor(); await other.waitForFunction(() => window.code); const shown = (await box.locator('.xv-pair-n b').innerText()).replace(/\D/g, ''), code = String(await other.evaluate(() => window.code)).replace(/\D/g, ''); assert.equal(shown, code); assert.match(await box.innerText(), /我的看板/); await box.locator('.cz-btn.is-primary').click();
  const r = await other.evaluate(async () => { const c = await window.p, say = (m, p) => c.call(m, p).then((x) => x, (e) => ({ bad: e.message })); window.c = c; const list = await say('data.list', { kind: 'task' }); return { list, kinds: (await say('kinds.list')).map((k) => k.kind), upd: await say('data.update', { id: list[0].id, patch: { title: '改掉' } }), health: await say('data.list', { kind: 'health' }), inst: await say('tools.call', { name: 'install_extension', args: { id: 'fx-rate' } }) }; });
  assert.equal(r.list[0].title, '試跑的待辦'); assert.match(r.upd.bad, /沒有開放/); assert.ok(r.health.bad); assert.ok(r.inst.bad); assert.ok(!r.kinds.some((k) => ['health', 'chat', 'persona', 'ext', 'extdata'].includes(k)), r.kinds.join()); await page.evaluate(() => D.bridge.dropClient(D.bridge.clients()[0].id)); assert.match(await other.evaluate(() => window.c.call('kinds.list').then(() => '還能用', (e) => e.message)), /配對|移除/); await other.close();
});
test('每一頁都打得開，沒有錯誤', async () => { for (const h of ['#/dev/data/task', '#/dev/logs', '#/dev/link', '#/dev/docs']) { await go(h); await page.waitForTimeout(900); } await page.getByRole('heading', { name: '三分鐘做一個' }).waitFor(); await go('#/dev/link'); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '下載 chizu-mcp.zip' }).click()]); assert.equal(file.suggestedFilename(), 'chizu-mcp.zip'); assert.deepEqual(namesOf(await file.path()), ['README.md', 'hub.mjs', 'index.mjs', 'mcp.mjs', 'ws.mjs'].map((n) => 'chizu-mcp/' + n)); assert.deepEqual(page.errors.filter((e) => !/serviceWorker/.test(e)), []); });
