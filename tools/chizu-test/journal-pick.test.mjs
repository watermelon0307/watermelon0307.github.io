// 選版型：找得到、只畫看得到的、換了字還在、下次看得到最近用過；深色紙的白紙片上打字看得見
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const now = (page) => page.evaluate(() => import('/chizu/modules/journal/data.mjs').then((D) => { const p = D.allPages().at(-1); return { layout: p.layout, text: D.pageText(p) }; })), counts = (page) => page.evaluate(() => [document.querySelectorAll('.jn-tile').length, document.querySelectorAll('.jn-tile .jn-page').length]);
const openPicker = async (page) => { await page.locator('.jn-act', { hasText: '版型' }).click(); await page.locator('.jn-tile .jn-page').first().waitFor(); await page.waitForTimeout(400); };

test('手機：打字找版型、換過去字還在、下次在最近；表格一格一格寫下去', { timeout: 180000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/journal' }), body = page.locator('.jn-paper .jn-el.is-text[role=button]').first(); await body.click(); await page.keyboard.type('買了豆漿和吐司'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await openPicker(page); assert.equal(await page.getByRole('tab', { name: '最近', exact: true }).count(), 0, '還沒用過就不放這一格'); await page.getByRole('tab', { name: '頁幅' }).click(); await page.getByRole('tab', { name: '不分日期' }).click(); await page.waitForTimeout(500);
  const [all, drawn] = await counts(page); assert.ok(all > 50 && drawn < 24, `${all} 款只畫 ${drawn} 款`); await page.evaluate(() => { const b = document.querySelector('.cz-sheet-b'); b.scrollTo(0, b.scrollHeight); }); await page.waitForTimeout(500); assert.ok((await counts(page))[1] < 24, '捲過去的會收掉');
  const find = page.locator('.jn-picker input'); await find.fill('记账'); await page.locator('.jn-tile', { hasText: '記帳週頁' }).waitFor(); await find.fill('恐龍'); await page.getByText('沒有這種版型').waitFor(); await page.getByRole('button', { name: '看全部' }).click(); await find.fill('記帳'); await page.locator('.jn-tile-b', { hasText: '記帳週頁' }).click(); await page.waitForTimeout(500); assert.deepEqual(await overflow(page), []);
  assert.deepEqual(await now(page), { layout: 'cream.money', text: '買了豆漿和吐司' }); await page.locator('.cz-sheet button[aria-label="關閉"]').first().click(); await page.waitForTimeout(500); await openPicker(page); await page.getByRole('tab', { name: '最近', exact: true }).click(); assert.equal(await page.locator('.jn-tile b').first().innerText(), '記帳週頁');
  // 表格：按 Enter 走到隔壁那一格，一列寫完接下一列，合計跟著變
  await page.locator('.cz-sheet button[aria-label="關閉"]').first().click(); await page.waitForTimeout(500); await page.locator('.jn-paper .jn-cell').first().click(); for (const w of ['12/21', '早餐', '65', '12/22', '買菜', '1,200']) { await page.keyboard.type(w); await page.keyboard.press('Enter'); } await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => import('/chizu/modules/journal/data.mjs').then((D) => D.allPages().at(-1).elements.find((e) => e.t === 'table').cells)), { '0,0': '12/21', '0,1': '早餐', '0,2': '65', '1,0': '12/22', '1,1': '買菜', '1,2': '1,200' }); assert.ok((await page.locator('.jn-paper .jn-at').allInnerTexts()).includes('1,265')); assert.deepEqual(page.errors, []);
}));
test('深色的紙：在白紙片上打字是深色字，直接寫在紙上是淺色字', { timeout: 180000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/journal' }); await page.locator('.jn-act').first().waitFor();
  const ids = await page.evaluate(async () => { const D = await import('/chizu/modules/journal/data.mjs'), L = await import('/chizu/modules/journal/layouts.mjs'), { today, addDays } = await import('/chizu/core/time.mjs'); return ['berry.day', 'cream.day'].map((id, i) => D.savePage({ ...D.draftOf(addDays(today(), -i - 1)), ...L.blankPage(id), paper: 'night' }, {}).id); });
  const lit = async (id) => { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), '#/journal/' + id); await page.waitForTimeout(700); await page.locator('.jn-paper .jn-el.is-text[role=button]').first().click(); await page.locator('.jn-paper textarea').waitFor(); const c = await page.locator('.jn-paper textarea').evaluate((n) => getComputedStyle(n).color.match(/\d+/g).slice(0, 3).map(Number)); await page.keyboard.press('Escape'); await page.waitForTimeout(300); return (c[0] + c[1] + c[2]) / 3; };
  assert.ok((await lit(ids[0])) < 120, '白紙片上'); assert.ok((await lit(ids[1])) > 190, '夜空紙上'); assert.deepEqual(page.errors, []);
}));
