// 面板開著時換頁：面板跟著收起來，關掉面板不會退回原本那一頁；打字打到一半的留著。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const kit = (p) => p.evaluate(async () => {
  const [{ sheet }, { html }, r] = await Promise.all([import('/chizu/core/ui.mjs'), import('/chizu/core/lib.mjs'), import('/chizu/core/router.mjs')]);
  window.kit = { go: r.go, at: () => r.route.value.hash, open: (n = '一') => { window.s = sheet(() => html`<div style="padding:16px"><p>面板${n}</p><a href="#/notes">去筆記</a><input aria-label="寫點什麼" /></div>`, { title: '測試' + n }); } };
});
const run = (p, fn, a) => p.evaluate(fn, a), at = (p) => run(p, () => [kit.at(), location.hash, document.querySelectorAll('.cz-sheet-w:not(.is-out)').length]), rest = (p) => p.waitForTimeout(420);

test('面板開著時換頁', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const [phone, desk] = await Promise.all([open({ size: 'phone', path: '/chizu/#/today' }), open({ size: 'desktop', path: '/chizu/#/today' })]); for (const p of [phone, desk]) { await p.waitForSelector('html[data-ready]'); await kit(p); }

    for (const [name, p] of [['手機', phone], ['電腦', desk]]) await t.test(`${name}：點面板裡的連結，面板收起來、到了那一頁，退一次就回來`, async () => {
      await run(p, () => { kit.go('#/tasks'); kit.open(); }); await rest(p); await p.locator('.cz-sheet a', { hasText: '去筆記' }).click(); await rest(p); assert.deepEqual(await at(p), ['#/notes', '#/notes', 0]);
      await p.goBack(); await rest(p); assert.deepEqual(await at(p), ['#/tasks', '#/tasks', 0]);
    });
    await t.test('手機：從外面換頁（例如點了提醒），沒打字的收起來；打到一半的留著，關掉後停在新的那一頁', async () => {
      await run(phone, () => { kit.go('#/tasks'); kit.open(); }); await rest(phone); await run(phone, () => kit.go('#/calendar')); await rest(phone); assert.deepEqual(await at(phone), ['#/calendar', '#/calendar', 0]);
      await run(phone, () => kit.open('二')); await rest(phone); await phone.fill('.cz-sheet input', '寫到一半'); await run(phone, () => kit.go('#/notes')); await rest(phone); assert.deepEqual(await at(phone), ['#/notes', '#/notes', 1]); assert.equal(await phone.inputValue('.cz-sheet input'), '寫到一半');
      await run(phone, () => window.s.close()); await rest(phone); assert.deepEqual(await at(phone), ['#/notes', '#/notes', 0]);
    });
    await t.test('手機：面板開著時網址被換掉，關掉面板不會跳回舊的', async () => {
      await run(phone, () => { kit.go('#/tasks'); kit.go('#/calendar'); kit.open('三'); kit.open('四'); }); await rest(phone); await run(phone, () => kit.go('#/notes', { replace: true })); await rest(phone); assert.deepEqual(await at(phone), ['#/notes', '#/notes', 2]);
      await phone.goBack(); await rest(phone); assert.deepEqual(await at(phone), ['#/notes', '#/notes', 1]); await run(phone, () => [...document.querySelectorAll('.cz-sheet-w:not(.is-out) .cz-sheet header button')].at(-1).click()); await rest(phone); assert.deepEqual(await at(phone), ['#/notes', '#/notes', 0]);
      await phone.goBack(); await rest(phone); assert.deepEqual(await at(phone), ['#/tasks', '#/tasks', 0]);
    });
    await t.test('關掉、換頁、再開一個：新開的那個留著', async () => {
      for (const p of [phone, desk]) { await run(p, () => { kit.go('#/tasks'); kit.open('五'); }); await rest(p); await run(p, () => { window.s.close(); kit.go('#/calendar'); kit.open('六'); }); await rest(p); assert.deepEqual(await at(p), ['#/calendar', '#/calendar', 1]); assert.match(await p.locator('.cz-sheet').innerText(), /面板六/); await run(p, () => window.s.close()); await rest(p); assert.deepEqual(await at(p), ['#/calendar', '#/calendar', 0]); }
    });
    await t.test('電腦：面板開著時按瀏覽器的返回，面板跟著收起來', async () => {
      await run(desk, () => { kit.go('#/tasks'); kit.go('#/notes'); kit.open('七'); }); await rest(desk); await desk.goBack(); await rest(desk); assert.deepEqual(await at(desk), ['#/tasks', '#/tasks', 0]);
    });
    for (const p of [phone, desk]) assert.deepEqual(p.errors, []);
  });
});
