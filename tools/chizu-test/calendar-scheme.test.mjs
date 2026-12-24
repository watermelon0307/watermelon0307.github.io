// 在今日的框說完一句話，存之前就看得到要排成什麼樣子：每週幾、幾點、多久、哪一次會撞到、改到哪裡。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const SAID = '每週三安排一小時複習日文，如果有其他行程就幫我找另一個空閒時段，週末不要安排。';
const KIT = async () => {
  const [{ store }, T, R, { settings }] = await Promise.all(['core/store', 'core/time', 'core/registry', 'core/settings'].map((p) => import(`/chizu/${p}.mjs`))); await R.moreReady();
  const { createForms, blankForm } = await import('/chizu/modules/calendar/create/draft.mjs');
  window.kit = {
    store, T, R, settings, clear: () => store.tx('清', () => ['event', 'task'].forEach((k) => store.remove(store.all(k).map((o) => o.id)))),
    wednesday: (n) => T.addDays(Array.from({ length: 7 }, (_, i) => T.addDays(T.today(), i + 1)).find((d) => T.weekday(d) === 3), n * 7),
    busy: (title, date, start, end) => createForms([{ ...blankForm({ date, title, start }), end, conflict: 'keep' }], { quiet: true })
  };
};

test('存之前先看方案，答完時間方案跟著變', { timeout: 230000 }, (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); page.setDefaultTimeout(15000); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 40000 }); await page.evaluate(KIT);
  const say = async (text) => { await page.fill('.sh-ask input', text); await page.press('.sh-ask input', 'Enter'); }, card = () => page.locator('.sh-plan').innerText(), events = () => page.evaluate(() => kit.store.all('event').map((e) => ({ title: e.title, startAt: e.startAt, rule: e.recurrence?.freq || null, moved: Object.keys(e.overrides || {}) })));
  const shut = async () => { await page.keyboard.press('Escape'); await page.waitForSelector('.sh-cap', { state: 'detached' }); await page.evaluate(() => kit.settings.set('cap.draft', undefined)); };

  await t.test('規格的例句：先說每週三、一小時，選了幾點才看得到哪一次撞到、改到哪裡', async () => {
    await page.evaluate(() => kit.clear()); await say(SAID); await page.waitForSelector('.sh-plan .cz-pv'); let text = await card();
    assert.match(text, /複習日文/); assert.match(text, /每週三/); assert.match(text, /1 小時/); assert.match(text, /幾點開始/); assert.ok(!text.includes('如果有其他行程'), '原句已經在上面的框裡，卡片不再重複'); assert.equal((await events()).length, 0);
    const chip = page.locator('.sh-plan-q .cz-chip').first(), at = /\d{1,2}:\d{2}/.exec(await chip.innerText())[0].padStart(5, '0'), day = await page.evaluate(async (start) => { const d = kit.wednesday(1); await kit.busy('英文課', d, start, `${String(+start.slice(0, 2) + 1).padStart(2, '0')}${start.slice(2)}`); return d; }, at);
    await chip.click(); await page.waitForSelector('.sh-plan .cz-pv li'); text = await card(); assert.match(text, new RegExp(`每週三 ${at} – `)); assert.match(text, /撞到「英文課」/); assert.match(text, /\d+ 次裡有 1 次撞到/); assert.equal(await page.locator('.sh-plan .cz-pv li').count(), 1);
    const plan = (await page.locator('.sh-plan .cz-pv li ins').innerText()).match(/\d{2}:\d{2}/)[0];
    await page.click('.sh-cap footer .cz-btn.is-primary, .sh-cap footer .cz-btn[class*=primary]'); await page.waitForSelector('.sh-cap', { state: 'detached' });
    const made = (await events()).find((e) => e.title === '複習日文'); assert.equal(made.rule, 'weekly'); assert.deepEqual(made.moved, [day]); assert.equal(await page.evaluate(async (d) => { const { localTime } = await import('/chizu/modules/calendar/create/words.mjs'); return localTime(kit.store.all('event').find((e) => e.title === '複習日文').overrides[d].startAt); }, day), plan, '存下去的和看到的方案要一樣');
    assert.match(await page.locator('.cz-toast').last().innerText(), /改到/);
  });

  await t.test('時間都說了、沒有撞到就直接記下；會撞到的先給看方案', async () => {
    await page.evaluate(() => kit.clear()); await say('每週三晚上八點複習日文，如果有其他行程就幫我找另一個空閒時段'); await page.waitForFunction(() => kit.store.all('event').length === 1); assert.equal(await page.locator('.sh-cap').count(), 0);
    await page.evaluate(async () => { kit.clear(); await kit.busy('家教', kit.wednesday(1), '20:00', '21:00'); }); await say('每週三晚上八點複習日文，如果有其他行程就幫我找另一個空閒時段'); await page.waitForSelector('.sh-plan .cz-pv li'); assert.match(await card(), /撞到「家教」/); assert.equal((await events()).length, 1); await shut();
  });

  await t.test('建立設成先問我：從今日的框送出也先看過，按了存下才會多一筆', async () => {
    await page.evaluate(() => { kit.clear(); kit.settings.set('perm.class', { create: 'ask' }); });
    await say('後天下午三點和小安對稿'); await page.waitForSelector('.sh-plan'); await page.waitForSelector('.sh-plan .cz-pv'); assert.match(await card(), /15:00 – 16:00/); assert.equal((await events()).length, 0);
    await page.click('.sh-cap footer .cz-btn.is-primary, .sh-cap footer .cz-btn[class*=primary]'); await page.waitForFunction(() => kit.store.all('event').length === 1); await page.waitForSelector('.sh-cap', { state: 'detached' });
    await say('繳電話費'); await page.waitForSelector('.sh-plan'); assert.equal(await page.evaluate(() => kit.store.all('task').length), 0); await shut();
    await page.evaluate(() => kit.settings.set('perm.class', undefined)); await say('後天下午五點看牙醫'); await page.waitForFunction(() => kit.store.all('event').length === 2);
  });
  assert.deepEqual(page.errors.filter((e) => !/404|兩個模組在用/.test(e)), []);
}));
