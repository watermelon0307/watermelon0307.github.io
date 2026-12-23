// 用說的：邊聽邊送出時最後一句不能漏、送出後不能又跑回輸入框、自己改過的字不能被蓋掉、離開就關麥克風。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 假的語音辨識：照真的瀏覽器的順序來——叫它停之後，隔一下才給最後的結果，再隔一下才說結束
const fake = () => {
  const ears = (window.__ears = { list: [], lag: 250, deaf: false, deny: null });
  class Ear {
    start() { this.live = true; ears.list.push(this); if (ears.deny) setTimeout(() => { this.live = false; this.onerror?.({ error: ears.deny }); this.onend?.(); }, 20); }
    stop() { if (!this.live || this.stopping) return; this.stopping = true; if (ears.deaf) return; setTimeout(() => { if (this.final != null) this.say(this.final, true); setTimeout(() => { this.live = false; this.onend?.(); }, 30); }, ears.lag); }
    abort() { this.live = false; this.aborted = true; }
    say(t, sure = false) { const r = [{ transcript: t }]; r.isFinal = sure; this.onresult?.({ resultIndex: 0, results: [r] }); }
  }
  window.SpeechRecognition = window.webkitSpeechRecognition = Ear;
};
const M = { store: '/chizu/core/store.mjs', voice: '/chizu/core/speech.mjs', router: '/chizu/core/router.mjs' };

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/inbox', init: fake }); await page.waitForSelector('html[data-ready]', { timeout: 30000 }); await page.waitForSelector('.ib-comp textarea');
  const ear = (fn, arg) => page.evaluate(([src, a]) => new Function('e', 'a', 'return (' + src + ')(e, a)')(window.__ears.list.at(-1), a), [String(fn), arg]), go = (h) => page.evaluate(([m, x]) => import(m).then((r) => r.go(x)), [M.router, h]), all = (k) => page.evaluate(([m, x]) => import(m).then(({ store }) => store.all(x).map((o) => ({ content: o.content, from: o.from, title: o.title }))), [M.store, k]);
  const ta = page.locator('.ib-comp textarea'), mic = page.locator('.ib-comp button[aria-label=用說的]'), stop = page.locator('.ib-comp button[aria-label=停止聽寫]');

  await test('一邊聽一邊送出：等最後一句，存進去的是完整的，輸入框清空後不會再冒出字', async () => {
    await mic.click(); await stop.waitFor(); await ear((e) => { e.final = '記得買牛奶和貓糧'; e.say('記得買牛奶'); }); await page.waitForFunction(() => document.querySelector('.ib-comp textarea').value === '記得買牛奶');
    await page.locator('.ib-comp button[type=submit]').click(); await page.waitForSelector('.ib-i'); await page.waitForTimeout(500);
    assert.deepEqual((await all('inbox')).map((o) => [o.content, o.from]), [['記得買牛奶和貓糧', 'voice']]); assert.equal(await ta.inputValue(), ''); assert.equal(await stop.count(), 0); assert.equal(await ear((e) => e.live), false);
  });
  await test('接在原本的字後面；邊聽邊自己改，改過的不會被蓋掉', async () => {
    await ta.fill('週末'); await mic.click(); await stop.waitFor(); await ear((e) => e.say('去看展')); await page.waitForFunction(() => document.querySelector('.ib-comp textarea').value === '週末\n去看展');
    await ta.fill('週末\n去看插畫展'); await ear((e) => e.say('去看展順便吃甜點')); await page.waitForFunction(() => /甜點/.test(document.querySelector('.ib-comp textarea').value)); assert.equal(await ta.inputValue(), '週末\n去看插畫展\n順便吃甜點');
    await stop.click(); await page.waitForFunction(() => !window.__ears.list.at(-1).live); await mic.waitFor(); await ta.fill('');
  });
  await test('離開頁面就關掉麥克風，晚到的字不會跑到別的地方', async () => {
    await mic.click(); await stop.waitFor(); await ear((e) => { e.final = '這句不該出現'; e.say('這句'); }); await ta.fill(''); await go('#/today'); await page.waitForFunction(() => !window.__ears.list.at(-1).live); await page.waitForTimeout(80);
    await go('#/inbox'); await ta.waitFor(); await page.waitForTimeout(150); assert.equal(await ta.inputValue(), ''); assert.equal(await page.evaluate((m) => import(m).then((v) => v.listening.peek()), M.voice), null);
  });
  await test('瀏覽器一直不回報結束：自己收掉，麥克風不會一直開著', async () => {
    await page.evaluate(() => { window.__ears.deaf = true; }); await mic.click(); await stop.waitFor(); await stop.click(); await mic.waitFor({ timeout: 4000 }); assert.equal(await ear((e) => e.aborted), true); await page.evaluate(() => { window.__ears.deaf = false; });
  });
  await test('沒有麥克風權限：說清楚怎麼打開', async () => {
    await page.evaluate(() => { window.__ears.deny = 'not-allowed'; }); await mic.click(); await page.getByText('沒有麥克風權限').waitFor(); await mic.waitFor(); await page.evaluate(() => { window.__ears.deny = null; });
  });
  await test('腦袋清空：說完直接按下一步，最後一句也在', async () => {
    await go('#/inbox/dump'); const m2 = page.getByRole('button', { name: '用說的' }); await m2.click(); await page.getByRole('button', { name: '停止聽寫' }).waitFor(); await ear((e) => { e.final = '回信給小安'; e.say('回信'); }); await page.waitForFunction(() => /回信/.test(document.querySelector('.ib-paper').value));
    await page.locator('.ib-paper').press('Control+Enter'); await page.getByText('看一下每一件').first().waitFor(); assert.ok(await page.getByText('回信給小安').first().isVisible()); await go('#/inbox');
  });
  await test('快速記錄：說完直接存，存的是完整的那一句', async () => {
    const before = (await all('inbox')).length; await page.evaluate(() => import('/chizu/shell/capture.mjs').then((m) => { m.openCapture({ as: 'inbox' }); })); const cap = page.locator('.sh-cap'); await cap.getByRole('button', { name: '用說的' }).click(); await cap.getByRole('button', { name: '停止聽寫' }).waitFor();
    await ear((e) => { e.final = '主城的鐘可以慢十五分鐘'; e.say('主城的鐘'); }); await page.waitForFunction(() => document.querySelector('.sh-cap textarea').value === '主城的鐘'); await cap.locator('textarea').press('Control+Enter'); await page.waitForFunction(() => !document.querySelector('.sh-cap')); const now = await all('inbox'); assert.equal(now.length, before + 1); assert.ok(now.some((o) => o.content === '主城的鐘可以慢十五分鐘'), JSON.stringify(now));
  });
  await test('關掉芝芝的對話就停止聽', async () => {
    await page.evaluate(() => import('/chizu/shell/state.mjs').then((m) => m.showAI(true))); const p = page.locator('.sh-ai'); await p.getByRole('button', { name: '用說的' }).click(); await p.getByRole('button', { name: '停止聽寫' }).waitFor(); assert.equal(await ear((e) => e.live), true);
    await page.evaluate(() => import('/chizu/shell/state.mjs').then((m) => m.showAI(false))); await page.waitForFunction(() => !window.__ears.list.at(-1).live, null, { timeout: 3000 });
  });
  await test('新增日程：說完馬上按建立，照完整的那一句排', async () => {
    await page.evaluate(() => { import('/chizu/modules/calendar/open.mjs').then((m) => m.openCreate({}, null)); }); const box = page.locator('.cm-panel'); await box.getByRole('button', { name: '用說的' }).click(); await box.getByRole('button', { name: '停止聽寫' }).waitFor();
    await ear((e) => { e.final = '明天下午三點和小安開會'; e.say('明天下午三點'); }); await page.waitForFunction(() => document.querySelector('.cm-panel textarea').value === '明天下午三點'); await box.locator('textarea').press('Control+Enter'); await page.waitForFunction(() => !document.querySelector('.cm-panel')); assert.deepEqual((await all('event')).map((e) => e.title), ['和小安開會']);
  });
  await test('建立新筆記：說完馬上按建立，最後一句也在', async () => {
    await go('#/notes/new'); const form = page.locator('.nt-new'); await form.getByRole('button', { name: '用說的' }).click(); await form.getByRole('button', { name: '停止聽寫' }).waitFor(); await ear((e) => { e.final = '主城的鐘每天只準兩次'; e.say('主城的鐘'); });
    await page.waitForFunction(() => document.querySelector('.nt-new-c textarea, textarea.nt-new-c').value === '主城的鐘'); await form.getByRole('button', { name: '建立筆記' }).click(); await page.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('note').some((n) => JSON.stringify(n).includes('每天只準兩次'))));
  });
  await test('沒有錯誤', () => assert.deepEqual(page.errors.filter((e) => !/404|Failed to load|沒有載入/.test(e)), []));
});
