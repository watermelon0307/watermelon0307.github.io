// 存好了才算數。store.flush() 寫不進去（空間不夠）時回 false、不丟錯，所以「確定存好才往下做」的地方都要看它的回傳值。
// 以前這三個地方沒看：錄音收尾照樣清掉小塊（物件沒存到、小塊也沒了，聲音就救不回來）、匿名提問還沒存好就說「收到了」、登入前寫的還沒存好就說「搬好了」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 空間滿了：物件寫不進資料庫（附件、錄音的小塊那幾張表照常）
const full = (page, on) => page.evaluate(async (on) => {
  const { db } = await import('/chizu/core/db.mjs'); window.realWrite ||= db.write;
  db.write = on ? (t, ...a) => (t === 'objects' ? Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError')) : window.realWrite.call(db, t, ...a)) : window.realWrite;
}, on);
const ready = (page) => page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
const inDb = (page, kind) => page.evaluate(async (kind) => (await (await import('/chizu/core/db.mjs')).db.all('objects')).filter((o) => o.kind === kind && !o.deletedAt), kind);
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('.cz-toast')].map((t) => t.innerText.replace(/\s+/g, ' ')).join('｜'));

await withBrowser(async ({ open }) => {
  await test('錄音收尾：物件還沒寫進資料庫，小塊就不能清；重新打開芝芝會從小塊接回來，剛好一份', async () => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const parts = () => page.evaluate(async () => (await (await import('/chizu/core/db.mjs')).db.keys('kv')).filter((k) => String(k).startsWith('rec:t1')).length);
    const head = { mime: 'audio/wav', at: Date.now() - 60000, secs: 1, marks: [], lines: [] };
    // 一秒的聲音，像錄音時那樣分兩塊寫進去
    const size = await page.evaluate(async (head) => {
      const rate = 8000, n = rate, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i / 6) * 9000, true);
      const K = await import('/chizu/modules/recorder/keep.mjs'), all = new Uint8Array(b.buffer); await K.saveHead('t1', head); await K.savePart('t1', 0, all.slice(0, 9000)); await K.savePart('t1', 1, all.slice(9000)); return all.length;
    }, head);
    assert.equal(await parts(), 3);
    const settle = () => page.evaluate(async (head) => { const o = await (await import('/chizu/modules/recorder/data.mjs')).settle('t1', head); return o && { id: o.id, recId: o.recId, size: o.size }; }, head);
    await full(page, true);
    const o = await settle(); assert.equal(o.recId, 't1', '畫面上先看得到這段錄音'); assert.equal(o.size, size);
    assert.equal(await parts(), 3, '物件沒寫進資料庫，小塊要留著'); assert.equal((await inDb(page, 'media')).length, 0);
    // 同一次打開裡又收尾一次（記憶體裡已經有那一筆）：還是沒存好，一樣不能清
    assert.equal((await settle()).id, o.id); assert.equal(await parts(), 3, '記憶體裡有不算存好');
    // 分頁關掉再打開：資料庫裡沒有那一筆，從小塊重新組起來
    await page.reload(); await ready(page); await page.waitForFunction(async () => !(await (await import('/chizu/core/db.mjs')).db.keys('kv')).some((k) => String(k).startsWith('rec:t1')), null, { timeout: 30000 });
    const got = (await inDb(page, 'media')).filter((x) => x.recId === 't1'); assert.equal(got.length, 1); assert.equal(got[0].size, size);
    assert.equal(await page.evaluate(async (id) => { const b = await (await import('/chizu/core/blobs.mjs')).blobs.get(id); return (b?.blob || b)?.size; }, got[0].blobId), size, '聲音完整');
    assert.match(await toasts(page), /找回一段沒存完的錄音/);
    // 存好之後再收尾（上次只差清小塊）：這時候才清
    await page.evaluate(async (head) => { const K = await import('/chizu/modules/recorder/keep.mjs'); await K.saveHead('t1', head); await K.savePart('t1', 0, new Uint8Array(600)); }, head);
    assert.equal((await settle()).id, got[0].id); assert.equal(await parts(), 0); assert.equal((await inDb(page, 'media')).filter((x) => x.recId === 't1').length, 1);
    assert.deepEqual(page.errors, []);
  });

  await test('匿名提問：寫進資料庫了才說「收到了」；沒存好留在輸入畫面，再按一次不會變兩題', async () => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const id = await page.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { render, html } = await import('/chizu/core/lib.mjs'), { Asks } = await import('/chizu/modules/meeting/ask.mjs');
      const m = store.create('meeting', { title: '週會' }); await store.flush(); const box = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'probe' })); render(html`<${Asks} m=${m} />`, box); return m.id;
    });
    const asks = () => page.evaluate((id) => import('/chizu/core/store.mjs').then(({ store }) => store.peek(id).asks.map((a) => a.text)), id), saved = async () => (await inDb(page, 'meeting')).find((m) => m.id === id).asks.map((a) => a.text);
    const pass = page.locator('.mt-pass'), box = page.locator('[aria-label="想問什麼"]'), send = pass.locator('button', { hasText: '送出' });
    await page.click('#probe >> text=寫一個問題'); await box.fill('會加班嗎'); await full(page, true); await send.click();
    await pass.locator('[role=alert]').waitFor(); assert.match(await pass.innerText(), /還沒存好/); assert.doesNotMatch(await pass.innerText(), /收到了/); assert.equal(await box.inputValue(), '會加班嗎', '打的字還在');
    assert.deepEqual(await saved(), []);
    await send.click(); await page.waitForTimeout(300); assert.deepEqual(await asks(), ['會加班嗎'], '再按一次只是再存一次');
    // 改了字再送：改的是同一題
    await box.fill('這個月會加班嗎'); await send.click(); await page.waitForTimeout(300); assert.deepEqual(await asks(), ['這個月會加班嗎']); assert.doesNotMatch(await pass.innerText(), /收到了/);
    await full(page, false); await send.click(); await pass.locator('h2', { hasText: '收到了' }).waitFor(); assert.deepEqual(await saved(), ['這個月會加班嗎']);
    // 交給下一位：乾淨的輸入畫面，下一題是新的一題
    await pass.locator('button', { hasText: '交給下一位' }).click(); assert.equal(await box.inputValue(), ''); assert.equal(await pass.locator('[role=alert]').count(), 0);
    await box.fill('預算夠嗎'); await send.click(); await pass.locator('h2', { hasText: '收到了' }).waitFor(); assert.deepEqual(await saved(), ['這個月會加班嗎', '預算夠嗎']);
    assert.deepEqual(Object.keys((await inDb(page, 'meeting'))[0].asks[1]).sort(), ['done', 'id', 'text'], '問題上還是沒有名字也沒有時間');
    assert.deepEqual(page.errors, []);
  });

  await test('登入前寫的搬過來：沒存好不說「搬好了」；清出空間再搬一次會接著存好，件數是對的', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
    const session = JSON.stringify({ access_token: `${b64({ alg: 'none' })}.${b64({ sub: ID, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`, refresh_token: 'r', user: { id: ID, email: 'someone@example.test', user_metadata: { name: '小起司' } } });
    const page = await open({ size: 'desktop', path: '/chizu/#/today' });
    // 假的帳號服務：不碰真的
    await page.route('**/functions/v1/llm/**', (r) => { const path = new URL(r.request().url()).pathname.replace(/^.*\/llm/, ''); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); return r.fulfill({ headers: cors, json: path === '/quota' ? { tier: 'plus', name: '微光', limits: { chat: 250, adv: 5 }, used: { chat: 0, adv: 0 } } : { coins: 10, bonus: 0, tx: [] } }); });
    await ready(page);
    await page.evaluate(async () => { const { store, flush } = await import('/chizu/core/store.mjs'); store.create('note', { title: '登入前的筆記' }); store.create('task', { title: '登入前的待辦' }); await flush(); });
    await page.evaluate((s) => localStorage.setItem('yowen_supabase_auth_v1', s), session); await page.reload(); await ready(page);
    const ask = page.locator('.cz-ask'); await ask.waitFor({ timeout: 15000 }); assert.match(await ask.innerText(), /筆記 1/);
    await full(page, true); await ask.getByRole('button', { name: '搬過來' }).click();
    const bad = page.locator('.cz-toast', { hasText: '沒有搬完' }); await bad.waitFor(); assert.doesNotMatch(await toasts(page), /搬好了/); assert.equal((await inDb(page, 'note')).length, 0);
    // 這時候東西已經在記憶體裡，訪客那一份看起來像「都搬過了」：再搬一次不能回「不用搬」，要把它存好
    await full(page, false); await bad.locator('button', { hasText: '再搬一次' }).click();
    await page.locator('.cz-toast', { hasText: '搬好了，一共 2 件' }).waitFor(); assert.doesNotMatch(await toasts(page), /不用搬/);
    assert.deepEqual((await inDb(page, 'note')).map((o) => o.title), ['登入前的筆記']); assert.deepEqual((await inDb(page, 'task')).map((o) => o.title), ['登入前的待辦']);
    assert.deepEqual(page.errors.filter((e) => !/沒有搬完|還沒寫進資料庫/.test(e)), []);
  });
});
