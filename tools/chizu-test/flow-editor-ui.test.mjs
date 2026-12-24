// 節點編輯器在真的瀏覽器裡：加一步、拉線、復原、只跑這一步、整條執行、手機的步驟清單
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const FLOW = {
  title: '測試用的流程', trigger: { type: 'manual' }, executionMode: 'automatic',
  nodes: [{ id: 'a', type: 'calendar.get_events', name: '讀取行程', params: { from: 'today' } }, { id: 'b', type: 'data.set', name: '記一個值', dependsOn: ['a'], params: { vars: { n: '{{a.count}}' } } }]
};
let done, page, phone, ids; const ready = new Promise((ok) => { done = ok; }); let closing;
const make = (p) => p.evaluate(async (src) => { const { store } = await import('/chizu/core/store.mjs'), m = await import('/chizu/flow/index.mjs'), f = store.create('flow', JSON.parse(src)); store.update(f.id, { granted: m.neededPermissions(m.normalize(f)) }); location.hash = '#/flow/edit/' + f.id; return f.id; }, JSON.stringify(FLOW));
const nodes = (p, id) => p.evaluate(async (i) => { const { store } = await import('/chizu/core/store.mjs'); return store.peek(i).nodes.map((n) => ({ id: n.id, type: n.type, after: (n.dependsOn || []).join(), off: !!n.off })); }, id);
const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return null; await new Promise((r) => setTimeout(r, 60)); } };

before(async () => {
  closing = withBrowser(async (b) => {
    [page, phone] = await Promise.all([b.open({ size: 'desktop', path: '/chizu/' }), b.open({ size: 'phone', path: '/chizu/' })]);
    ids = await Promise.all([make(page), make(phone)]); await Promise.all([page.waitForSelector('.cv-node .nc'), phone.waitForSelector('.fe-steps .nc')]); done(); await new Promise((r) => { closing.end = r; });
  });
  await Promise.race([ready, closing]);
});
after(async () => { closing.end?.(); await closing; });

test('畫布畫出觸發器和每一步', async () => { assert.equal(await page.locator('.cv-node .nc').count(), 3); });
test('按「/」找得到元件，Enter 接在選到的後面', async () => {
  await page.locator('.cv-node', { hasText: '讀取行程' }).click({ position: { x: 60, y: 24 } }); await page.keyboard.press('/'); await page.keyboard.type('摘要'); await page.waitForSelector('.fe-row.is-at'); await page.keyboard.press('Enter');
  const list = await until(async () => { const l = await nodes(page, ids[0]); return l.length === 3 && l; }); assert.ok(list, '沒有加進去'); const made = list.find((n) => n.type === 'ai.summarize'); assert.equal(made.after, 'a'); assert.equal(list.find((n) => n.id === 'b').after, made.id);
});
test('復原與重做', async () => {
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+z'); assert.ok(await until(async () => (await nodes(page, ids[0])).length === 2), '沒有復原');
  await page.keyboard.press('Control+Shift+z'); assert.ok(await until(async () => (await nodes(page, ids[0])).length === 3), '沒有重做'); await page.keyboard.press('Control+z'); await until(async () => (await nodes(page, ids[0])).length === 2);
});
test('從「＋」拖出去放在空白處，會問接什麼', async () => {
  await page.locator('.fe-surface').click({ position: { x: 40, y: 60 } }); await page.keyboard.press('f'); await page.waitForTimeout(400); const p = await page.locator('.fe-plus').last().boundingBox(), x = p.x + p.width / 2, y = p.y + p.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 30, y + 80, { steps: 6 }); await page.mouse.move(x + 40, y + 120, { steps: 4 }); await page.mouse.up();
  await page.waitForSelector('.fe-pick'); await page.keyboard.type('發通知'); await page.waitForFunction(() => /發通知/.test(document.querySelector('.fe-pick .fe-row.is-at')?.textContent)); await page.keyboard.press('Enter'); await page.waitForSelector('.cz-pop-w', { state: 'detached' });
  const made = await until(async () => (await nodes(page, ids[0])).find((n) => n.type === 'notification.send')); assert.equal(made?.after, 'b');
});
test('只跑這一步，看得到輸出', async () => { await page.keyboard.press('f'); await page.waitForTimeout(500); await page.locator('.cv-node', { hasText: '讀取行程' }).click({ position: { x: 60, y: 24 } }); await page.click('.fe-try .cz-btn'); await page.waitForSelector('.fe-try .fe-j', { timeout: 200000 }).catch(async () => assert.fail('沒有輸出：' + (await page.locator('.fe-try').innerText()) + '｜' + (await page.locator('.cz-over').innerText().catch(() => '')))); assert.match(await page.locator('.fe-try .fe-tag').textContent(), /完成/); });
test('刪除之後，前後自動接回去', async () => {
  await page.locator('.cv-node', { hasText: '記一個值' }).click({ position: { x: 60, y: 24 } }); await page.keyboard.press('Delete'); const list = await until(async () => { const l = await nodes(page, ids[0]); return !l.some((n) => n.id === 'b') && l; }); assert.equal(list.find((n) => n.type === 'notification.send').after, 'a');
});
test('手機：在清單裡加一步，設定從底部升起', async () => {
  await phone.locator('.fe-steps .fe-sp-p button').last().click(); await phone.waitForSelector('.fe-pick'); await phone.locator('.fe-pick .fe-row', { hasText: '發通知' }).first().click();
  assert.ok(await until(async () => (await nodes(phone, ids[1])).find((n) => n.type === 'notification.send' && n.after === 'b')), '沒有接在最後面'); await phone.waitForSelector('.fe-sheet .fe-pn-b');
});
test('兩邊都沒有往左右超出，也沒有程式錯誤', async () => {
  for (const p of [page, phone]) { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); assert.deepEqual(p.errors.filter((e) => !/404|Failed to load resource/.test(e)), []); }
});
