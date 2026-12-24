// 表單從做到收：編輯、傳連結、單一檔案離線填、資訊站、匯入回覆、看結果。跑法：node --test tools/chizu-test/forms-page.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import { withBrowser, overflow } from './browser.mjs';

let page, browser, id, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { browser = b.browser; page = await b.open({ size: 'phone', path: '/chizu/#/forms' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !tools.has('create_form'); i++) await new Promise((r) => setTimeout(r, 100)); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);
const form = () => page.evaluate((i) => import('/chizu/core/store.mjs').then((m) => m.store.peek(i)), id);
const rows = () => page.evaluate((i) => Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/forms/model.mjs')]).then(([s, m]) => m.rowsOf(s.store.peek(i)).map((r) => ({ title: r.title, via: r.via, a: r.answers }))), id);
// 對方那一邊：全新的瀏覽器，攔下「複製」拿到要傳回來的文字
const guest = async (url, o = {}) => { const c = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, ...o }); await c.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } }); Object.defineProperty(navigator, 'share', { value: undefined }); }); const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); await p.goto(url); await p.waitForSelector('.ff-q'); return p; };
const fill = async (p, name, pick) => { await p.locator('.ff-q input[type=text]').first().fill(name); await p.getByText(pick, { exact: true }).click(); await p.getByRole('button', { name: '送出' }).click(); await p.getByRole('button', { name: '複製回覆' }).click(); await p.waitForFunction(() => window.copied); return p.evaluate(() => window.copied); };

test('用一句話做出表單，點題目原地改，條件寫得出來，可以復原', async () => {
  id = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'); const r = await runTool('create_form', { title: '班遊調查', questions: [{ type: 'short', title: '你的名字', required: true }, { type: 'single', title: '會去嗎', options: ['會', '不會'], required: true }, { type: 'long', title: '想做什麼' }, { type: 'file', title: '照片', accept: 'image' }] }, { source: 'user' }); return r.ids[0]; });
  await go('#/forms/' + id); await page.waitForSelector('.fz-item'); await page.locator('.fz-item').nth(1).locator('.fz-hit').click(); await page.getByLabel('題目').fill('要不要一起去'); await page.getByLabel('選項 2').press('Enter'); await page.getByLabel('選項 3').fill('再看看'); const f = await form(); assert.equal(f.questions[1].title, '要不要一起去'); assert.deepEqual(f.questions[1].options.map((o) => o.name), ['會', '不會', '再看看']);
  const r = { id: 'r1', if: [{ q: f.questions[1].id, op: 'is', v: [f.questions[1].options[1].id] }], do: 'hide', to: [f.questions[2].id] }; await page.evaluate(([i, rules]) => import('/chizu/core/store.mjs').then((m) => m.store.update(i, { rules }, { label: '加條件' })), [id, [r]]); await page.waitForTimeout(150); assert.match(await page.locator('.fz-rule').innerText(), /如果「要不要一起去」選了「不會」[\s\S]*就不問「想做什麼」/); assert.match(await page.locator('.fz-cond').innerText(), /不會/);
  await page.locator('.fz-item.is-on').getByLabel('這一題的更多動作').click(); await page.getByRole('menuitem', { name: '刪掉這一題' }).click(); assert.equal((await form()).questions.length, 3); await page.getByRole('button', { name: '復原' }).click(); await page.waitForTimeout(100); assert.equal((await form()).questions.length, 4); assert.deepEqual(await overflow(page), []);
});
test('手機編輯：「外觀」在上面那一列，捲到最底也不會蓋住題目和選項', async () => {
  await go('#/forms/' + id); await page.waitForSelector('.fz-item'); const btn = page.getByRole('button', { name: '外觀', exact: true }); await btn.waitFor();
  const hit = await page.evaluate(() => { const s = document.querySelector('.fz-stage'); s.scrollTop = s.scrollHeight; const a = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '外觀').getBoundingClientRect(), b = s.getBoundingClientRect(); return { over: a.bottom > b.top && a.top < b.bottom, tall: a.height }; });
  assert.equal(hit.over, false, '不能疊在題目上'); assert.ok(hit.tall >= 40); await btn.click(); await page.getByRole('dialog').getByText('版型').waitFor(); await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'detached' });
});
test('連結：對方在自己的手機填完，貼回來就變成一筆；重複貼不會變兩筆，改過的代碼會被擋下', async () => {
  const url = await page.evaluate((i) => Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/forms/send.mjs')]).then(([s, m]) => m.linkOf(s.store.peek(i))).then((r) => r.url), id); const p = await guest(url);
  await p.getByText('不會', { exact: true }).click(); await p.waitForTimeout(80); assert.equal(await p.getByText('想做什麼').count(), 0, '條件在對方那邊也要作用'); const text = await fill(p, '小安', '會'); assert.deepEqual(p.errors, []); assert.deepEqual(await overflow(p), []); await p.context().close();
  await go(`#/forms/${id}/answers`); await page.getByRole('button', { name: '收下回覆' }).click(); const box = page.getByRole('dialog').getByRole('textbox'); await box.fill('傳給你：\n' + text); await page.getByRole('dialog').getByRole('button', { name: /收下/ }).last().click(); await page.waitForTimeout(500); let l = await rows(); assert.equal(l.length, 1); assert.equal(l[0].title, '小安');
  const again = await page.evaluate((t) => import('/chizu/modules/forms/receive.mjs').then(async (m) => [m.summary(await m.receiveText(t)), m.summary(await m.receiveText(t.replace(/(CZ1.{40})(.)/, (x, a, b) => a + (b === 'A' ? 'B' : 'A'))))]), text); assert.equal((await rows()).length, 1); assert.equal(again[1].ok, false); assert.ok(again[1].text.length > 6);
});
const linkFor = (i) => page.evaluate((x) => Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/forms/send.mjs')]).then(([s, m]) => m.linkOf(s.store.peek(x))).then((r) => r.url), i);
const signup = (back) => page.evaluate(async (b) => { const { runTool } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), r = await runTool('create_form', { title: '親子露營', questions: [{ type: 'short', title: '你的名字', required: true }] }, { source: 'user' }), i = r.ids[0]; store.update(i, { from: '小安', thanks: { title: '報名完成', text: '活動前三天會把集合資訊傳給你。' } }); if (b) await (await import('/chizu/modules/forms/receive.mjs')).openBox(store.peek(i), b); return i; }, back);
const answer = async (p, name) => { await p.locator('.ff-q input[type=text]').first().fill(name); await p.getByRole('button', { name: '送出' }).click(); }, says = (p) => p.locator('.ff-done').innerText();
test('還沒交到對方手上：不說「報名完成」，說清楚在哪一步；關掉再開還在，不會以為已經報名', async () => {
  const p = await guest(await linkFor(await signup())); await answer(p, '小安'); await p.getByText('還差一步').waitFor();
  assert.doesNotMatch(await says(p), /報名完成|集合資訊/); assert.match(await says(p), /還在這台裝置裡，把它傳給小安才算數/); assert.equal(await p.locator('.ff-steps [aria-current=step]').innerText(), '傳出去'); assert.deepEqual(await overflow(p), []);
  await p.reload(); await p.getByText('還差一步').waitFor(); await p.getByRole('button', { name: '改答案' }).click(); assert.equal(await p.locator('.ff-q input[type=text]').first().inputValue(), '小安', '改答案要留著剛剛填的');
  await p.getByRole('button', { name: '送出' }).click(); await p.getByRole('button', { name: '複製回覆' }).click(); await p.getByRole('button', { name: '傳好了' }).click(); await p.getByText('交給小安了').waitFor(); assert.doesNotMatch(await says(p), /報名完成/); assert.equal(await p.locator('.ff-steps [aria-current=step]').innerText(), '小安收下');
  await p.reload(); await p.waitForSelector('.ff-q'); assert.deepEqual(p.errors, []); await p.context().close();
});
// 假的 ntfy：記得每個主題的訊息，能用 SSE 補拿和一直聽
const relay = async () => {
  const log = [], ears = new Set(), srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), [, topic, how] = u.pathname.split('/'), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.method === 'POST') { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { const m = { id: 'm' + (log.length + 1), time: Math.floor(Date.now() / 1000), event: 'message', topic, message: b }; log.push(m); for (const e of ears) if (e.topic === topic) e.r.write(`data: ${JSON.stringify(m)}\n\n`); r.writeHead(200, cors); r.end(JSON.stringify(m)); }); return; }
    if (how !== 'sse') { r.writeHead(200, cors); r.end(); return; } r.writeHead(200, { ...cors, 'content-type': 'text/event-stream' }); r.write(`data: ${JSON.stringify({ id: 'o', time: 1, event: 'open', topic })}\n\n`); const since = u.searchParams.get('since'), past = log.filter((m) => m.topic === topic), at = past.findIndex((m) => m.id === since); if (since) for (const m of past.slice(at + 1)) r.write(`data: ${JSON.stringify(m)}\n\n`); const e = { topic, r }; ears.add(e); q.on('close', () => ears.delete(e)); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); return { url: 'http://127.0.0.1:' + srv.address().port, log, close: () => { srv.closeAllConnections(); srv.close(); } };
};
test('自動送回：沒網路說還沒送出去；送到寄放處說在等；對方的芝芝真的收下，才變成「報名完成」', async () => {
  const box = await relay(); try {
    const i = await signup(box.url), p = await guest(await linkFor(i)), mine = (fn) => page.evaluate(([x, f]) => import('/chizu/modules/forms/receive.mjs').then(async (m) => { const { store } = await import('/chizu/core/store.mjs'); return f === 'stop' ? m.closeBox(x) : m.listen(store.peek(x)); }), [i, fn]);
    await mine('stop'); await p.context().setOffline(true); await answer(p, '阿哲'); await p.getByText('還沒送出去').waitFor(); assert.match(await says(p), /網路不通/); assert.doesNotMatch(await says(p), /報名完成/); assert.ok(await p.getByRole('button', { name: '複製回覆' }).isVisible(), '送不出去也有別的方法交給對方');
    await p.context().setOffline(false); await p.getByText('送出去了，等小安收下').waitFor(); assert.doesNotMatch(await says(p), /報名完成/, '寄放在中間，不等於收到'); assert.ok(!box.log.some((m) => m.message.includes('阿哲')), '經過的地方看不到內容');
    await p.reload(); await p.getByText('送出去了，等小安收下').waitFor(); await mine('go'); await p.getByText('報名完成').waitFor(); assert.match(await says(p), /活動前三天會把集合資訊傳給你/); assert.equal(await p.locator('.ff-steps').count(), 0); assert.deepEqual(p.errors, []);
    assert.deepEqual(await page.evaluate((x) => Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/forms/model.mjs')]).then(([s, m]) => m.rowsOf(s.store.peek(x)).map((r) => r.title)), i), ['阿哲'], '送兩次也只有一筆'); await p.context().close(); await page.evaluate((x) => import('/chizu/core/store.mjs').then((m) => m.store.update(x, { back: { way: 'code' } })), i); await mine('stop');
  } finally { box.close(); }
});
test('單一 HTML 檔：存到電腦離線打開也能填、能傳回來', async () => {
  const html = await page.evaluate((i) => Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/forms/send.mjs')]).then(([s, m]) => m.htmlOf(s.store.peek(i))), id); assert.ok(!/https?:\/\/(?!www\.w3\.org)[a-z]/i.test(html.replace(/\/\/.*$/gm, '').match(/src=["'][^"']+|href=["']http[^"']+/g)?.join() || ''), '不能連到外面'); const file = join(mkdtempSync(join(tmpdir(), 'chizu-form-')), '班遊.html'); writeFileSync(file, html);
  const p = await guest('file://' + file, { offline: true }); const text = await fill(p, '阿哲', '再看看'); assert.deepEqual(p.errors, []); await p.context().close(); const s = await page.evaluate((t) => import('/chizu/modules/forms/receive.mjs').then(async (m) => m.summary(await m.receiveText(t))), text); assert.ok(s.ok, s.text); assert.equal((await rows()).length, 2);
});
test('資訊站：填完回到空白的開頭，看不到上一個人的答案，沒有密碼離不開，重新整理也還在', async () => {
  await go(`#/forms/${id}/share`); await page.getByRole('radio', { name: /用這台填/ }).click(); await page.getByPlaceholder('4 個以上的數字').fill('2468'); await page.getByRole('button', { name: '開始讓人填' }).click(); const k = page.locator('.fz-kiosk'); await k.locator('.ff-q input[type=text]').first().fill('秘密的名字'); await k.getByText('會', { exact: true }).click(); await k.getByRole('button', { name: '送出' }).click(); await k.getByText(/下一位/).click(); await k.locator('.ff-q input[type=text]').first().waitFor();
  assert.equal(await k.locator('.ff-q input[type=text]').first().inputValue(), ''); assert.ok(!(await k.innerText()).includes('秘密的名字')); assert.ok((await rows()).some((r) => r.title === '秘密的名字' && r.via === 'kiosk'));
  await page.getByLabel('離開資訊站').first().click(); await page.getByPlaceholder('離開密碼').fill('0000'); await page.getByRole('button', { name: '離開', exact: true }).click(); await page.getByText('密碼不對').waitFor(); await page.reload(); await page.locator('.fz-kiosk .ff-q').first().waitFor(); await page.getByLabel('離開資訊站').first().click(); await page.getByPlaceholder('離開密碼').fill('2468'); await page.getByRole('button', { name: '離開', exact: true }).click(); await k.waitFor({ state: 'detached' });
});
test('回覆：總覽看得到人數，點一份看內容、改答案；匯出的 CSV 不會被當成公式', async () => {
  await go(`#/forms/${id}/answers`); await page.waitForSelector('.fz-stat'); assert.match(await page.locator('.fz-count').innerText(), /3\s*份/); await page.getByRole('button', { name: '小安', exact: true }).click(); await page.waitForSelector('.fz-one'); assert.match(await page.locator('.fz-one').innerText(), /要不要一起去\s*會/); await page.getByRole('radio', { name: '表格' }).or(page.getByRole('tab', { name: '表格' })).or(page.getByRole('button', { name: '表格' })).first().click(); await page.getByText('阿哲').first().waitFor();
  const csv = await page.evaluate(async (i) => { const [{ store }, m, x] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/forms/model.mjs'), import('/chizu/modules/forms/export.mjs')]); const f = store.peek(i); await m.take(i, { a: { [f.questions[0].id]: '=1+1' }, at: new Date().toISOString() }, { via: 'hand' }); const book = await x.xlsxOf(store.peek(i)); return { csv: x.csvOf(store.peek(i)), size: book.length, sig: String.fromCharCode(...book.slice(0, 2)) }; }, id); assert.match(csv.csv, /填寫時間/); assert.ok(!/(^|,)=1\+1/m.test(csv.csv)); assert.equal(csv.sig, 'PK'); assert.deepEqual(page.errors, []);
});
test('收到回覆時自動做事：新開的流程照設定裡的預設，沒挑過就看之後放的步驟', async () => {
  const made = (mine) => page.evaluate(async ([i, d]) => {
    const [{ store }, { settings }, F, M] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/settings.mjs'), import('/chizu/modules/forms/flow.mjs'), import('/chizu/flow/index.mjs')]);
    settings.set('flow.defaults', d ? { executionMode: d, limits: {} } : undefined); const had = new Set(store.all('flow').map((x) => x.id));
    F.openFlow(store.peek(i)); const flow = store.all('flow').find((x) => !had.has(x.id)), ask = M.normalize({ ...flow, nodes: [{ id: 'a', type: 'task.update', name: '改待辦', params: { status: 'done' } }] }).executionMode;
    store.remove(flow.id); settings.set('flow.defaults', undefined); return { mode: flow.executionMode, set: flow.modeSet, on: flow.trigger?.on, ask, at: location.hash.startsWith('#/flow/edit/' + flow.id) };
  }, [id, mine]);
  assert.deepEqual(await made(''), { mode: 'auto', set: false, on: 'create', ask: 'approval', at: true }, '沒挑過預設：只通知自己的直接做，放了會改東西的步驟才先問');
  assert.deepEqual(await made('approval'), { mode: 'approval', set: 'default', on: 'create', ask: 'approval', at: true }, '挑過預設就照他挑的'); assert.deepEqual(await made('draft'), { mode: 'draft', set: 'default', on: 'create', ask: 'draft', at: true });
  await go('#/forms/' + id); await page.waitForSelector('.fz-item');
});
