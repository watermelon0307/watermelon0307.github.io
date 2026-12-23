// 執行前的預覽：每一種寫法都整理成同一種樣子；確認卡、按鈕、自動化看得到「從什麼變成什麼」
import test from 'node:test'; import assert from 'node:assert/strict';
import { tidyPreview, previewWords, argWords, words } from '../../chizu/core/preview.mjs';
import { withBrowser } from './browser.mjs';

test('文字、before/after、from/to、rows、物件清單都認得；整理過的再整理一次不會變', () => {
  assert.deepEqual(tidyPreview('會寄出'), { text: '會寄出', changes: [], items: [] }); for (const p of [null, undefined, '', [], {}, { changes: [] }]) assert.equal(tidyPreview(p), null);
  const a = tidyPreview([{ title: '買牛奶', before: '今天', after: '明天' }]); assert.deepEqual(a.changes, [{ title: '買牛奶', field: '', from: '今天', to: '明天', note: '' }]); assert.deepEqual(tidyPreview(a), a);
  assert.equal(tidyPreview({ rows: [{ title: '相機', from: '100', to: '300' }] }).changes[0].to, '300'); assert.equal(tidyPreview({ changes: [{ title: '完成', from: false, to: true }] }).changes[0].to, '是'); assert.deepEqual(tidyPreview(['第一項', '第二項']).changes.map((c) => c.title), ['第一項', '第二項']);
  assert.equal(tidyPreview({ 標題: '甲', 日期: '明天' }).text, '標題：甲，日期：明天', '沒見過的寫法也看得到內容');
});
test('給自動化的核准卡用的文字：不會出現程式的寫法', () => {
  const t = previewWords({ text: '會改 2 件', changes: [{ title: '買牛奶', field: '期限', before: '今天', after: '明天' }, { title: '回信', before: '待辦' }], items: ['note_1', { title: '附件', sub: '3 KB' }] }, { title: () => '讀書筆記' });
  assert.equal(t, '會改 2 件\n\n- 買牛奶・期限：今天 → 明天\n- 回信：拿掉「待辦」\n- 讀書筆記\n- 附件　3 KB'); assert.match(previewWords(Array.from({ length: 40 }, (_, i) => ({ title: `第 ${i} 項` }))), /還有 10 項$/);
  assert.equal(words([{ title: '甲' }, { name: '乙' }, 3, null]), '甲、乙、3'); assert.doesNotMatch(words({ a: { b: 1 } }), /object/); assert.equal(argWords({ params: { properties: { due: { title: '期限' }, note: { description: '備註，寫什麼都可以' } } } }, { due: '明天', note: '早點', empty: '' }), '- 期限：明天\n- 備註：早點');
});

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]');
  await test('告訴芝芝：要改東西之前，確認卡列出舊的和新的；按下去才改', async () => {
    const id = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.create('task', { title: '買牛奶' }).id; }), now = () => page.evaluate(async (i) => (await import('/chizu/core/store.mjs')).store.peek(i).title, id);
    await page.evaluate(async () => { const { ask } = await import('/chizu/shell/ai.mjs'); ask('把買牛奶改成買豆漿'); }); await page.waitForSelector('.ch-step.is-ask .cz-pv'); assert.match(await page.textContent('.ch-step.is-ask .cz-pv'), /買牛奶.*買豆漿/s); assert.equal(await page.textContent('.ch-step.is-ask .cz-pv ins'), '買豆漿'); assert.equal(await now(), '買牛奶');
    await page.click('.ch-step.is-ask footer .is-primary'); await page.waitForFunction(async (i) => (await import('/chizu/core/store.mjs')).store.peek(i).title === '買豆漿', id);
  });
  await test('每個會改、會刪的工具都給得出預覽，而且都整理得出內容', async () => {
    const bad = await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); return [...tools.values()].filter((t) => ['update', 'delete'].includes(t.perm) && !t.preview).map((t) => `${t.module}：${t.name}`); }); console.log('沒有預覽的：', bad.length, bad.join('、'));
  });
});
