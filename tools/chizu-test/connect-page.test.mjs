// 第三方連接頁：找服務、照步驟連、改權限、試一次、中斷；匯入檔案
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fake } from './connect-fake.mjs';
import { createServer } from 'node:http';
import { withBrowser, overflow } from './browser.mjs';
import { zip } from '../../chizu/fmt/zip.mjs';

let page, finish; const closed = new Promise((ok) => { finish = ok; });
const memos = await fake(({ method, headers, json }) => (headers.authorization !== 'Bearer good-token-123' ? { status: 401, body: {} } : method === 'POST' ? { body: { name: 'memos/9', content: json.content } } : { body: { memos: [{ name: 'memos/1', content: '明天記得帶傘', createTime: new Date().toISOString() }] } }), { cors: true });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/flow/connect' }); ready(); await closed; }).catch(no)); });
after(async () => { finish(); await memos.close(); });
const button = (name, o) => page.getByRole('button', { name, ...o });

test('還沒連任何服務：看得到可以連什麼、怎麼連；搜尋找得到；手機不會左右捲動', async () => {
  await page.getByText('Memos', { exact: true }).first().waitFor(); assert.deepEqual(await overflow(page), []); const text = await page.locator('.cn').innerText(); assert.match(text, /直接連/); assert.match(text, /走 MCP/); assert.doesNotMatch(text, /undefined|NaN|\[object/);
  const find = page.getByRole('searchbox').or(page.getByPlaceholder(/找|搜尋/)).first(); await find.fill('備份'); await page.waitForTimeout(200); const names = await page.locator('.cn-card b').allInnerTexts(); assert.ok(names.some((n) => /WebDAV/.test(n)) && !names.some((n) => /Ollama/.test(n)), names.join()); await find.fill('memos'); await page.waitForTimeout(200); await button(/Memos/).first().click(); await page.getByRole('heading', { name: 'Memos' }).waitFor();
});
test('沒填完會標出來；金鑰錯會說明；修好就連上', async () => {
  await button('測試並連接').click(); await page.waitForTimeout(200); assert.ok(await page.locator('.cn [aria-invalid="true"], .cn .is-bad, .cn .cz-field-err').count() > 0, '沒有標出沒填的欄位');
  await page.getByRole('textbox', { name: /網址/ }).fill(memos.url); await page.getByRole('textbox', { name: /權杖/ }).fill('wrong'); await button('測試並連接').click(); await page.getByRole('alert').waitFor(); assert.match(await page.getByRole('alert').innerText(), /Memos/);
  await page.getByRole('textbox', { name: /權杖/ }).fill('good-token-123'); await button('再測一次').click(); await page.waitForFunction(() => /connect\/conn_/.test(location.hash)); assert.doesNotMatch(await page.evaluate(() => JSON.stringify({ ...localStorage })), /good-token-123/);
});
test('詳細頁：試一次看得到真的結果；沒打開的權限不能用，打開就可以', async () => {
  await button(/讀取 Memos/).first().click(); await button('執行', { exact: true }).click(); await page.getByText('明天記得帶傘').first().waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const allow = () => page.evaluate(async () => (await import('/chizu/connect/index.mjs')).connections.value[0].allow); assert.deepEqual(await allow(), ['read']); await page.getByRole('switch', { name: /新增|建立/ }).first().click(); assert.ok((await allow()).includes('create'));
});
test('改設定：換權杖要重新測過才存；打錯不會蓋掉原本能用的', async () => {
  await button('修改', { exact: true }).click(); const sheet = page.getByRole('dialog'); await sheet.waitFor(); await sheet.getByRole('textbox', { name: /權杖/ }).fill('wrong-again'); await sheet.getByRole('button', { name: /儲存|測試/ }).first().click(); await sheet.getByRole('alert').waitFor();
  assert.equal(await page.evaluate(async () => { const c = await import('/chizu/connect/index.mjs'); return (await c.testConnection(c.connections.value[0].id)).ok; }), true, '原本的權杖要留著'); assert.equal(await page.evaluate(async () => (await import('/chizu/connect/index.mjs')).connections.value[0].status.ok), true);
  await sheet.getByRole('textbox', { name: /權杖/ }).fill('good-token-123'); await sheet.getByRole('button', { name: /儲存|測試/ }).first().click(); await sheet.waitFor({ state: 'detached' });
});
test('中斷連線：先列出會受影響的流程；確認後連線和金鑰都不見', async () => {
  await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), c = await import('/chizu/connect/index.mjs'); store.create('flow', { title: '每晚整理 Memos', enabled: true, nodes: [{ id: 'n1', name: '讀取', type: 'service.memos.list_memos', params: { connection: c.connections.value[0].id } }] }); });
  await button('中斷連線').click(); const box = page.getByRole('dialog').or(page.getByRole('alertdialog')).last(); await box.getByText('每晚整理 Memos').waitFor(); await box.getByRole('button', { name: '中斷連線' }).click(); await page.waitForFunction(() => /#\/flow\/connect$/.test(location.hash));
  assert.deepEqual(await page.evaluate(async () => { const c = await import('/chizu/connect/index.mjs'), { secrets } = await import('/chizu/core/secrets.mjs'); return [c.connections.value.length, (await secrets.list()).length]; }), [0, 0]);
});
test('匯入：flomo、Notion、行事曆檔，先預覽再存；放棄就什麼都沒有', async () => {
  const flomo = Buffer.from(zip({ 'flomo/a.html': '<div class="memo"><div class="time">2026-05-01 08:30:00</div><div class="content"><p>#讀書 看完第三章</p></div><div class="files"></div></div>' })), notion = Buffer.from(zip({ '讀書計畫 1a2b3c4d5e6f4a8b9c0d112233445566.md': '# 讀書計畫\n\n- [ ] 第三章\n\n[子頁](%E8%AE%80%E6%9B%B8%E8%A8%88%E7%95%AB%201a2b3c4d5e6f4a8b9c0d112233445566/%E5%AD%90%E9%A0%81%20aabbccddeeff40018002aabbccddeeff.md)', '讀書計畫 1a2b3c4d5e6f4a8b9c0d112233445566/子頁 aabbccddeeff40018002aabbccddeeff.md': '# 子頁\n\n內容' })), ics = Buffer.from('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x1@test\r\nSUMMARY:專題會議\r\nDTSTART;TZID=Asia/Taipei:20260501T160000\r\nDTEND;TZID=Asia/Taipei:20260501T170000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
  const pick = async (id, name, buffer) => { const wait = page.waitForEvent('filechooser'); page.evaluate(async (x) => { window.__done = null; const { importFrom } = await import('/chizu/connect/ui/import.mjs'); window.__done = importFrom(x); }, id).catch(() => {}); await (await wait).setFiles({ name, mimeType: 'application/octet-stream', buffer }); }, count = (k) => page.evaluate(async (t) => (await import('/chizu/core/store.mjs')).store.all(t).map((o) => o.title), k);
  const base = (await count('note')).length; await pick('flomo', 'flomo.zip', flomo); await page.getByRole('dialog').getByText('1 則記錄').waitFor(); await button('取消', { exact: true }).last().click(); await page.waitForTimeout(400); assert.equal((await count('note')).length, base);
  for (const [id, name, buf, say, kind, title] of [['flomo', 'flomo.zip', flomo, '1 則記錄', 'note', /看完第三章/], ['notion', 'export.zip', notion, '2 頁', 'note', /^讀書計畫$/], ['ics', 'a.ics', ics, '1 個日程', 'event', /專題會議/]]) { await pick(id, name, buf); const box = page.getByRole('dialog'); await box.getByText(say).waitFor(); await box.getByRole('button', { name: /匯入/ }).click(); await box.waitFor({ state: 'detached' }); assert.ok((await count(kind)).some((t) => title.test(t)), `${id}：${(await count(kind)).join()}`); }
  assert.deepEqual(page.errors.filter((e) => !/40[14]|Failed to load resource/.test(e)), []);
});
test('自己的轉接：把頁面給的程式原封不動跑起來，用頁面給的密語就接得上；密語不對會說', async () => {
  await page.evaluate(async () => { const c = await (await import('/chizu/connect/index.mjs')).addConnection('webdav', { config: { kind: 'jianguoyun', user: 'ming@example.com' }, secrets: { password: 'x' }, test: false }); location.hash = '#/flow/connect/' + c.id; });
  await button('修改', { exact: true }).click(); const sheet = page.getByRole('dialog'); await sheet.getByRole('button', { name: '測試並儲存' }).click(); await sheet.getByRole('button', { name: '設定自己的轉接' }).click(); await page.waitForFunction(() => /connect\/relay$/.test(location.hash)); await sheet.waitFor({ state: 'detached' });   // 面板要收起來，不能蓋在新的一頁上
  // 面板一開始收就不算對話框了（上一行），但它還會在畫面上留 240 毫秒把動畫跑完：等它真的拿掉，下面「測試並儲存」才不會對到面板裡同名的那一顆
  await page.locator('.cz-sheet').waitFor({ state: 'detached' });
  const code = await page.locator('.cn-copy code', { hasText: 'export default' }).innerText(), key = await page.locator('.cn-copy', { has: page.locator('small', { hasText: '密語' }) }).locator('code').innerText(); assert.ok(key.length >= 20); let env = { KEY: 'other' };
  const worker = (await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(code))).default, server = createServer(async (req, res) => { const out = await worker.fetch(new Request('http://relay' + req.url, { method: req.method, headers: req.headers }), env); res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer())); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try {
    await page.getByRole('textbox', { name: 'Worker 的網址' }).fill(`http://127.0.0.1:${server.address().port}`); await button('測試並儲存').click(); assert.match(await page.getByRole('alert').innerText(), /通關密語不對/); env = { KEY: key };
    await button('測試並儲存').click(); await page.getByText('已經設定好').waitFor(); assert.doesNotMatch(await page.evaluate(() => JSON.stringify({ ...localStorage })), new RegExp(key)); await button('拿掉', { exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '拿掉', exact: true }).click(); await page.getByText('已經設定好').waitFor({ state: 'detached' });
  } finally { server.closeAllConnections(); server.close(); }
});
