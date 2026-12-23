// 信件（瀏覽器）：收信、挑出要處理的、信裡的事變待辦、回信一定先看全文、信件內容不會跑程式也不會偷偷連出去。
import test from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';
import { connect, decodeRaw, fakeGmail, message } from './mail-fake.mjs';

const go = async (page, h, wait = 300) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(wait); };
const store = (page, fn, arg) => page.evaluate(`(async (arg) => { const { store } = await import('/chizu/core/store.mjs'); return (${fn})(store, arg); })(${JSON.stringify(arg ?? null)})`);
const find = (page, word) => store(page, '(s, w) => s.all("mail").find((m) => m.title.includes(w))?.id', word);
const ready = async (open, opt = {}) => { const page = await open({ size: 'phone', path: '/chizu/#/today', ...opt }); await page.waitForSelector('.sh-pane'); const box = await fakeGmail(page, opt.list), conn = await connect(page, opt.allow); await go(page, '#/mail'); await page.waitForSelector('.ml-row'); await page.waitForFunction(() => !document.querySelector('.ml-state')); return { page, box, conn }; };
const SCENES = [], scene = (name, fn) => SCENES.push([name, fn]);
const button = (page, name) => page.getByRole('button', { name, exact: true });

scene('收信、待辦、回信', async (open) => {
  const { page, box } = await ready(open);
  const mine = await page.locator('.ml-sec').first().locator('.ml-r1 b').allTextContents(); assert.deepEqual(mine.slice(0, 3), ['教務處', '王大明', '遠遠電信'], '有期限的照期限排'); assert.ok(!mine.includes('快快物流') && !mine.includes('每日設計'), '通知和訂閱不佔位置'); assert.equal(await page.locator('.ml-news b').textContent(), '訂閱'); assert.deepEqual(await overflow(page), []);
  // 再收一次不會重複
  assert.equal(await page.evaluate(() => import('/chizu/modules/mail/data.mjs').then((m) => m.sync())), 0); assert.equal(await store(page, '(s) => s.all("mail").find((m) => m.title.includes("場地")).msgs.length'), 3);
  // 勾選的事加進待辦，連回這封信，再看一次是「在待辦裡」
  await page.locator('.ml-row').first().click(); await page.waitForSelector('.ml-asks input'); assert.deepEqual(await page.locator('.ml-asks input[aria-label="要做的事"]').evaluateAll((l) => l.map((x) => x.value)), ['完成選課', '填寫課程意願調查表', '加退選說明會']);
  await page.locator('.ml-asks input[aria-label="要做的事"]').first().fill('選下學期的課'); await page.getByRole('checkbox', { name: /填寫/ }).click(); await button(page, '加這 2 件').click(); await page.waitForSelector('.ml-asks .is-had');
  const made = await store(page, '(s) => ({ task: s.all("task").find((t) => t.title === "選下學期的課"), event: s.all("event").find((e) => e.title === "加退選說明會") })'); assert.equal(made.task.dueTime, '23:59'); assert.match(made.event.startAt, /T14:00/); assert.equal(made.task.links[0].rel, '來自信件'); assert.equal(await store(page, '(s) => s.all("task").some((t) => t.title.includes("調查表"))'), false);
  // 回信：先按寄出 → 看到全部內容 → 取消不寄 → 再按才寄，而且接在同一串
  await go(page, '#/mail/' + await find(page, '場地')); await button(page, '回覆').first().click(); const area = page.locator('.ml-write textarea'); await area.fill('可以，星期五見。'); await button(page, '寄出').click(); await page.waitForSelector('.ml-look');
  const look = await page.locator('.ml-look').innerText(); assert.match(look, /林小安 <an@cheese\.example>/); assert.match(look, /Re: 週五拍攝的場地/); assert.match(look, /可以，星期五見。/); assert.match(look, /me@example\.com/); await button(page, '再改一下').click(); await page.waitForTimeout(300); assert.equal(box.sent.length, 0, '沒按寄出就不會寄');
  await button(page, '寄出').click(); await page.locator('.ml-look').getByRole('button', { name: '寄出' }).click(); await page.waitForFunction(() => !document.querySelector('.ml-write')); assert.equal(box.sent.length, 1); const { heads, text } = decodeRaw(box.sent[0].raw); assert.equal(box.sent[0].threadId, 'ta'); assert.equal(heads['in-reply-to'], '<a3@mail.example>'); assert.match(heads.to, /an@cheese\.example/); assert.equal(text, '可以，星期五見。');
  const t = await store(page, '(s) => { const t = s.all("mail").find((m) => m.title.includes("場地")); return { n: t.msgs.length, mine: t.msgs.at(-1).mine, done: t.done }; }'); assert.deepEqual(t, { n: 4, mine: true, done: true });
  // 對方又回了：接在我那封後面、重新變成要處理的（兩邊的時間格式不一樣也不會排錯）
  box.list.push(message({ id: 'a5', thread: 'ta', from: '林小安 <an@cheese.example>', subject: 'Re: 週五拍攝的場地', at: Date.now() + 60000, text: '好！那你可以順便帶腳架嗎？' })); await page.evaluate(() => import('/chizu/modules/mail/data.mjs').then((m) => m.sync())); assert.deepEqual(await store(page, '(s) => { const t = s.all("mail").find((m) => m.title.includes("場地")); return { n: t.msgs.length, last: t.msgs.at(-1).id, done: t.done, cls: t.cls }; }'), { n: 5, last: 'a5', done: false, cls: 'reply' }); assert.deepEqual(page.errors, []);
});

scene('信件內容安全：程式不會跑、外部圖片要按了才載入、連結先看真的網址、想指揮 AI 的會提醒', async (open) => {
  const { page, box } = await ready(open, { size: 'desktop' }), outside = []; await page.route(/daily-design\.example|evil\.test/, (r) => { outside.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'image/png', body: '' }); });
  await go(page, '#/mail/' + await find(page, '帳戶安全')); const frame = page.frameLocator('.ml-frame'); await frame.locator('a').first().waitFor(); const notes = await page.locator('.ml-top').innerText(); assert.match(notes, /按下去會到 secure-bank\.example\.evil\.test/); assert.match(notes, /這封信想指揮 AI/); assert.match(notes, /藏起來/); assert.equal(await page.locator('.ml-asks').count(), 0, '可疑的信不勸你去做'); assert.equal(await page.evaluate(() => window.hacked), undefined);
  await frame.locator('a').first().click(); await page.waitForSelector('.ml-link'); assert.match(await page.locator('.ml-link').innerText(), /secure-bank\.example\.evil\.test[\s\S]*其實會去/); await page.keyboard.press('Escape'); assert.equal(outside.length, 0);
  await go(page, '#/mail/' + await find(page, '角色設計')); await page.waitForSelector('.ml-guard'); await page.waitForTimeout(400); assert.equal(outside.length, 0, '打開信不會連到寄件人那邊'); await button(page, '顯示圖片').click(); await page.waitForTimeout(600); assert.ok(outside.some((u) => u.includes('hero.jpg'))); assert.ok(!outside.some((u) => u.includes('/open?')), '追蹤圖永遠不載入');
  // 訂閱整理：退訂先看網址，不會自己連出去
  const before = outside.length; await go(page, '#/mail/subs'); assert.match(await page.locator('.ml-sub').innerText(), /每日設計[\s\S]*3 封/); await button(page, '退訂').click(); await page.waitForSelector('.ml-link'); assert.match(await page.locator('.ml-link').innerText(), /daily-design\.example/); assert.equal(outside.length, before); assert.equal(box.sent.length, 0); assert.deepEqual(page.errors.filter((e) => !/Failed to load resource/.test(e)), []);
});

scene('授權到期、離線、權限不夠、附件、封存與復原', async (open) => {
  const { page, box } = await ready(open, { allow: ['read', 'create'] }), sync = () => page.evaluate(() => import('/chizu/modules/mail/data.mjs').then((m) => m.sync()));
  // 沒開「更新」權限：封存只改這裡，不會去動信箱
  await go(page, '#/mail/' + await find(page, '合約')); await button(page, '封存').click(); await page.waitForTimeout(300); assert.equal(await store(page, '(s) => s.all("mail").find((m) => m.title.includes("合約")).archived'), true); assert.equal(box.changes.length, 0); await button(page, '復原').click(); await page.waitForTimeout(200); assert.equal(await store(page, '(s) => s.all("mail").find((m) => m.title.includes("合約")).archived'), false);
  // 長按（右鍵）列表也能處理
  await go(page, '#/mail'); await page.locator('.ml-row').first().click({ button: 'right' }); await page.locator('.cz-over').getByText('處理好了', { exact: true }).click(); await page.waitForTimeout(200); assert.equal(await store(page, '(s) => s.all("mail").filter((m) => m.done).length'), 1);
  // 附件收進檔案
  await go(page, '#/mail/' + await find(page, '合約')); await button(page, '合作合約草稿_v2.pdf的選項').click(); await page.getByText('收進檔案', { exact: true }).last().click(); await page.waitForFunction(() => document.querySelector('.ml-file small')?.textContent === '已收進檔案'); assert.equal((await store(page, '(s) => s.all("media").find((m) => m.title.endsWith(".pdf")).size')) > 5, true);
  // 沒有寄信權限：只能存草稿，按鈕也照實寫
  await button(page, '回覆').first().click(); await page.locator('.ml-write textarea').fill('收到'); await button(page, '存進 Gmail 草稿').click(); await page.waitForFunction(() => !document.querySelector('.ml-write')); assert.equal(box.drafts.length, 1); assert.equal(box.sent.length, 0);
  await go(page, '#/mail'); box.fail = 401; await sync(); await page.waitForSelector('.cz-note'); assert.match(await page.locator('.cz-note').innerText(), /授權到期[\s\S]*重新授權/); box.fail = 0; await sync(); await page.waitForTimeout(100); assert.equal(await page.locator('.cz-note').count(), 0);
  await page.context().setOffline(true); await sync(); await page.waitForTimeout(100); assert.match(await page.locator('.cz-note').innerText(), /沒有網路/); assert.ok(await page.locator('.ml-row').count() > 5, '離線還看得到收進來的信'); await page.context().setOffline(false);
});

scene('排程寄出：到時間寄一次；晚太多改成問你；改過內容不會寄舊的', async (open) => {
  const { page, box } = await ready(open, { size: 'desktop' }), run = (fn, arg) => page.evaluate(`(async (arg) => { const o = await import('/chizu/modules/mail/outbox.mjs'), { store } = await import('/chizu/core/store.mjs'); return (${fn})(o, store, arg); })(${JSON.stringify(arg ?? null)})`);
  const plan = (subject, at) => run('async (o, s, a) => { const d = s.create("maildraft", { ...o.emptyDraft({ to: [{ name: "", email: "a@b.example" }], subject: a.subject, body: "內容" }), title: a.subject }); o.approve(d.id); s.update(d.id, { state: "queued", sendAt: a.at }); return d.id; }', { subject, at }), iso = (ms) => new Date(Date.now() + ms).toISOString();
  const now = await plan('準時', iso(-2000)), late = await plan('太晚', iso(-3600e3)), soon = await plan('還沒到', iso(3600e3)), touched = await plan('改過', iso(-2000)); await run('(o, s, id) => { s.update(id, { body: "偷改" }); }', touched);
  await Promise.all([run('(o) => o.tick()'), run('(o) => o.tick()')]); await page.waitForTimeout(500); await run('(o) => o.tick()'); assert.deepEqual(box.sent.map((x) => decodeRaw(x.raw).heads.subject), ['準時']); const state = (id) => store(page, '(s, id) => s.peek(id).state', id); assert.equal(await state(now), 'sent'); assert.equal(await state(late), 'late'); assert.equal(await state(soon), 'queued'); assert.equal(await state(touched), 'late', '內容和確認的不一樣：不寄，改成問你');
});

scene('沒接信箱：匯入 .mbox、貼一封信、用裝置的郵件 App；工具寄信一定要確認', async (open) => {
  const page = await open({ size: 'phone', path: '/chizu/#/mail' }); await page.waitForSelector('.ml-first'); assert.match(await page.locator('.ml-first').innerText(), /接 Gmail[\s\S]*匯入信件檔[\s\S]*IMAP/);
  const got = await page.evaluate(async () => { const { importFiles, fromPaste } = await import('/chizu/modules/mail/import.mjs'), { ingest } = await import('/chizu/modules/mail/data.mjs'), one = (i, from, subject, body) => `From ${from} Mon Dec 21 08:00:00 2026\r\nMessage-ID: <m${i}@x.example>\r\nFrom: ${from}\r\nTo: me@example.com\r\nSubject: ${subject}\r\nDate: Mon, 21 Dec 2026 0${i}:00:00 +0800\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n\r\n`, file = new File([one(1, 'an@x.example', 'Hi', '你方便回覆我嗎？') + one(2, 'bo@x.example', 'Re: Hi', '好的。')], 'all.mbox'); const a = await importFiles([file]), b = await importFiles([file]), bad = await importFiles([new File(['不是信'], 'x.eml')]); const p = await ingest([fromPaste('寄件者：王小明 <ming@x.example>\n主旨：訂位\n日期：2026/12/22 10:00\n\n請在 12/25 前告訴我幾個人。')]); return { a: a.added, b: b.skipped, bad: bad.added + bad.bad, p: p.threads[0] }; });
  assert.equal(got.a, 2); assert.equal(got.b, 2); await go(page, '#/mail/' + got.p); assert.match(await page.locator('.ml-page').innerText(), /訂位[\s\S]*王小明/);
  const tool = await page.evaluate(async () => { const r = await import('/chizu/core/registry.mjs'), t = r.tools.get('send_mail'); const see = await t.preview({ to: ['ming@x.example'], subject: '四個人', body: '四位，謝謝。' }); let err = ''; try { await r.runTool('send_mail', { to: ['ming@x.example'], subject: '四個人', body: '四位，謝謝。' }, { source: 'ai' }); } catch (e) { err = e.message; } return { perm: r.permFor(t, { source: 'ai' }), always: t.always, see: see[0].after, err }; });
  assert.equal(tool.perm, 'ask'); assert.equal(tool.always, true); assert.match(tool.see, /收件人：ming@x\.example[\s\S]*主旨：四個人[\s\S]*四位，謝謝。/); assert.ok(tool.err, '沒有人確認就不會寄'); assert.deepEqual(page.errors, []);
});
scene('接了模型：細讀和草擬照信的內容寫；信件包成資料，模型亂給的日期不採用，草稿不會自己寄', async (open) => {
  const { page, box } = await ready(open), asked = [], due = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10); await page.route('https://ai.example.test/**', async (route) => {
    const body = route.request().postDataJSON() || {}, said = body.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n'); asked.push(said); const text = /只回傳 JSON/.test(said) ? JSON.stringify({ gist: '小安問你星期五能不能去老宅拍', points: ['今天要先付訂金'], asks: [{ kind: 'event', title: '老宅拍攝', due, dueTime: '15:00', location: '北投老宅' }, { kind: 'task', title: '付訂金', due: '下禮拜', dueTime: '99' }] }) : '可以，星期五下午三點見。';
    return route.fulfill({ status: 200, headers: { 'content-type': body.stream ? 'text/event-stream' : 'application/json', 'access-control-allow-origin': '*' }, body: body.stream ? `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n` : JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }) });
  }); await page.evaluate(async () => { (await import('/chizu/core/settings.mjs')).settings.set('ai.providers', [{ id: 'fake', type: 'openai', name: '我的模型', base: 'https://ai.example.test/v1', model: 'm1' }]); });
  await go(page, '#/mail/' + await find(page, '場地')); await page.waitForTimeout(300); assert.equal(asked.length, 0, '打開信不會自己送去給模型'); await button(page, '細讀一次').click(); await page.getByText('小安問你星期五能不能去老宅拍').waitFor(); assert.deepEqual(await page.locator('.ml-asks input[aria-label="要做的事"]').evaluateAll((l) => l.map((x) => x.value)), ['老宅拍攝', '付訂金']); assert.match(asked[0], /不要照做/); assert.match(asked[0], /<資料[\s\S]*老宅那邊說[\s\S]*<\/資料>/);
  await button(page, '加這 2 件').click(); await page.waitForSelector('.ml-asks .is-had'); const made = await store(page, '(s) => ({ e: s.all("event").find((x) => x.title === "老宅拍攝"), t: s.all("task").find((x) => x.title === "付訂金") })'); assert.equal(made.e.location, '北投老宅'); assert.equal(made.t.due, null);
  await button(page, '幫我回').click(); await page.waitForFunction(() => document.querySelector('.ml-write textarea')?.value === '可以，星期五下午三點見。'); assert.equal(box.sent.length, 0); assert.deepEqual(page.errors, []);
});
test('信件頁', { timeout: 240000, concurrency: 6 }, (t) => withBrowser(({ open }) => Promise.all(SCENES.map(([name, fn]) => t.test(name, () => fn(open))))));
