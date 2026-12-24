// 浮層收起的那 240 毫秒：已經不算對話框。連開兩張時只有一個對話框，Tab 留在還開著的那一層，全部關掉後焦點回到原本的按鈕。
// 以前：正在收起的那一層還是 role=dialog aria-modal，輔助科技看到兩個；Tab 會被留在正要消失的那一層；選單點一項跳出對話框，關掉後焦點就不見了。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 畫面上放一顆自己的按鈕當「原本的按鈕」，再把浮層的函式掛到 window.O
const setup = (page) => page.evaluate(async () => {
  const ui = await import('/chizu/core/ui.mjs'), { html } = await import('/chizu/core/lib.mjs');
  const b = Object.assign(document.createElement('button'), { id: 'from', textContent: '原本的按鈕' }); b.style.cssText = 'position:fixed;left:8px;top:8px;z-index:5'; document.body.append(b);
  const body = (name) => () => html`<p>${name}</p><input aria-label=${name + '的欄位'} /><button type="button">${name}的按鈕</button>`;
  window.O = { ...ui, html, body, opened: {}, open: (name, opts) => (window.O.opened[name] = ui.sheet(body(name), { title: name, ...opts })) };
});
const state = (page) => page.evaluate(() => ({
  dialogs: [...document.querySelectorAll('[role=dialog]')].map((d) => d.getAttribute('aria-label')), modal: document.querySelectorAll('[aria-modal=true]').length,
  closing: [...document.querySelectorAll('.cz-sheet-w.is-out > .cz-sheet')].map((d) => [d.getAttribute('aria-label'), d.getAttribute('role'), d.getAttribute('aria-modal')]),
  focus: document.activeElement?.closest('.cz-sheet')?.getAttribute('aria-label') || document.activeElement?.id || document.activeElement?.tagName
}));
const focusIn = (page) => page.evaluate(() => document.activeElement?.closest('.cz-sheet, .cz-pop')?.getAttribute('aria-label') || (document.activeElement?.closest('.cz-pop') ? '選單' : document.activeElement?.id || document.activeElement?.tagName));

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 30000 }); await setup(page);

  await test('關掉一張馬上開下一張：只有一個對話框，Tab 留在新的那張，關掉後焦點回到原本的按鈕', async () => {
    await page.focus('#from'); await page.evaluate(() => O.open('第一張')); await page.getByRole('dialog', { name: '第一張' }).waitFor(); await page.waitForTimeout(300);
    await page.evaluate(() => { O.opened['第一張'].close(); O.open('第二張'); }); await page.locator('.cz-sheet[aria-label="第二張"]').waitFor();
    const s = await state(page); assert.deepEqual(s.closing, [['第一張', null, null]], '第一張還在畫面上收起中，但已經不是對話框'); assert.deepEqual(s.dialogs, ['第二張']); assert.equal(s.modal, 1); assert.equal(await page.getByRole('dialog').count(), 1);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); assert.equal(await focusIn(page), '第二張', `按第 ${i + 1} 次 Tab`); }
    await page.waitForSelector('.cz-sheet-w.is-out', { state: 'detached' }); assert.equal(await focusIn(page), '第二張', '第一張拿掉時不會把焦點搶走');
    await page.keyboard.press('Escape'); await page.waitForSelector('.cz-sheet', { state: 'detached' }); await page.waitForFunction(() => document.activeElement?.id === 'from', null, { timeout: 3000 });
  });

  await test('疊著兩張、關掉上面那張：那一瞬間 Tab 留在底下還開著的那張，不會跑進正在消失的', async () => {
    await page.focus('#from'); await page.evaluate(() => O.open('底下')); await page.getByRole('dialog', { name: '底下' }).waitFor(); await page.evaluate(() => O.open('上面')); await page.getByRole('dialog', { name: '上面' }).waitFor(); await page.waitForTimeout(300);
    assert.deepEqual((await state(page)).dialogs, ['底下', '上面'], '疊著的兩張都開著，都是對話框');
    const during = await page.evaluate(async () => {
      O.opened['上面'].close(); await new Promise((ok) => requestAnimationFrame(ok)); const out = { closing: !!document.querySelector('.cz-sheet-w.is-out'), dialogs: [...document.querySelectorAll('[role=dialog]')].map((d) => d.getAttribute('aria-label')), tabs: [] };
      for (let i = 0; i < 3; i++) { const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); (document.activeElement || document.body).dispatchEvent(e); out.tabs.push([e.defaultPrevented, document.activeElement?.closest('.cz-sheet')?.getAttribute('aria-label') || document.activeElement?.tagName]); }
      return out;
    });
    assert.equal(during.closing, true, '上面那張還在收'); assert.deepEqual(during.dialogs, ['底下']); assert.deepEqual(during.tabs[0], [true, '底下'], '第一下 Tab 就被帶回底下那張：' + JSON.stringify(during.tabs)); assert.ok(during.tabs.every(([, where]) => where === '底下'), JSON.stringify(during.tabs));
    await page.waitForSelector('.cz-sheet-w.is-out', { state: 'detached' }); await page.keyboard.press('Escape'); await page.waitForSelector('.cz-sheet', { state: 'detached' }); await page.waitForFunction(() => document.activeElement?.id === 'from', null, { timeout: 3000 });
  });

  await test('選單點一項跳出對話框：選單收起中不算數，對話框關掉後焦點回到開選單的那顆按鈕', async () => {
    await page.focus('#from'); await page.evaluate(() => { O.menu(document.querySelector('#from'), [{ label: '改名', icon: 'pencil', run: () => { window.asked = O.prompt({ title: '改名', value: '舊名字' }); } }, { label: '別的', run: () => {} }]); });
    await page.getByRole('menuitem', { name: '改名' }).click(); await page.getByRole('dialog').waitFor(); const during = await page.evaluate(() => ({ pop: document.querySelectorAll('.cz-pop:not(.is-out)').length, dialogs: document.querySelectorAll('[role=dialog]').length }));
    assert.deepEqual(during, { pop: 0, dialogs: 1 }); await page.waitForFunction(() => document.activeElement?.closest('[role=dialog]')); for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), `按第 ${i + 1} 次 Tab 還在對話框裡`); }
    await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => window.asked), null); await page.waitForSelector('.cz-sheet', { state: 'detached' }); await page.waitForFunction(() => document.activeElement?.id === 'from', null, { timeout: 3000 });
  });

  await test('收起的那一層：焦點不在裡面就整層 inert（點不到、Tab 不進去、不朗讀）；焦點還在裡面時不提早把它趕出去', async () => {
    const look = (name, away) => page.evaluate(async ([name, away]) => {
      if (away) document.querySelector('#from').focus(); else document.querySelector(`.cz-sheet[aria-label="${name}"] input`).focus(); const el = document.activeElement; let blurred = false; el.addEventListener('blur', () => { blurred = true; }, { once: true });
      O.opened[name].close(); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const w = document.querySelector('.cz-sheet-w.is-out');
      return w ? { inert: w.inert === true || w.hasAttribute('inert'), role: w.firstElementChild.getAttribute('role'), blurred, still: document.activeElement === el } : '已經拿掉了';
    }, [name, away]);
    await page.evaluate(() => O.open('焦點在外面')); await page.getByRole('dialog', { name: '焦點在外面' }).waitFor(); await page.waitForTimeout(300);
    assert.deepEqual(await look('焦點在外面', true), { inert: true, role: null, blurred: false, still: true }); await page.waitForSelector('.cz-sheet', { state: 'detached' });
    await page.evaluate(() => O.open('焦點在裡面')); await page.getByRole('dialog', { name: '焦點在裡面' }).waitFor(); await page.waitForTimeout(300);
    assert.deepEqual(await look('焦點在裡面', false), { inert: false, role: null, blurred: false, still: true }, '打到一半的欄位不會在收起的瞬間被趕出焦點'); await page.waitForSelector('.cz-sheet', { state: 'detached' });
  });
  assert.deepEqual(page.errors, []);
});
