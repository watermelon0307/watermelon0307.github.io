// Exercise the real UI and the latest RPCs using only disposable accounts.
// No external requests or production identity, voice, mail or media permissions.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
const db = starsFixture();
const { a, stars, drop } = db;
const { launch, click, btn, dlg, visible, errors, browsers, shot, remote } = pairedBrowsers(db, {
  stars: true,
});
const action = (page, name) => page.getByRole('button', { name, exact: true });
const picker = (p) => p.locator('.st-picker');
const grid = (p) => picker(p).locator('.st-tags-pool');
const field = (p) => picker(p).getByRole('searchbox');
const count = async (p, n) => assert.equal(await picker(p).locator('.st-counter').textContent(), n + '/50');
async function checkSize(p) {
  assert.deepEqual(
    await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '#workspace, main,.st-picker,.st-selected, .st-tags-pool,.tg-group,.tg-plus,.tg-search,dialog[open]',
        ),
      ]
        .filter((x) => x.scrollWidth > x.clientWidth + 2)
        .map((x) => x.className || x.id),
    ),
    [],
  );
}
try {
  assert(!remote);
  const p = await launch(a, 'chromium');
  await p.setViewportSize({ width: 390, height: 844 });
  await click(p, '你的興趣');
  await picker(p).waitFor();
  await count(p, 0);
  assert.equal(await action(picker(p), '完成').count(), 1);
  assert.equal(await action(picker(p), '儲存興趣').count(), 0);
  for (const [q, id] of [
    ['アニメ', 'acg/動漫'],
    ['日语', 'language/日語'],
    ['じぇいぽっぷ', 'music/J-POP'],
    ['ＶＯＣＡＬＯＩＤ', 'acg/VOCALOID'],
    ['illustration', 'art/插畫'],
    ['ゲーム', 'gaming/遊戲'],
  ]) {
    await field(p).fill(q);
    const item = grid(p).locator('[data-tag]').first();
    await item.waitFor();
    assert.equal(await item.getAttribute('data-tag'), id, q);
    await item.click();
  }
  await field(p).fill('');
  await count(p, 6);
  await visible(picker(p), '+1');
  await checkSize(p);
  await shot(p, 'interest-six');
  await click(picker(p), '新增');
  await dlg(p).getByRole('textbox').fill('ｊＰＯＰ');
  await click(dlg(p), '新增興趣');
  await visible(dlg(p), '你已選擇這項興趣');
  await dlg(p).getByRole('textbox').fill('月台鉛筆畫');
  await click(dlg(p), '新增興趣');
  await count(p, 7);
  await click(picker(p), '展開我的興趣');
  await click(picker(p), '編輯 月台鉛筆畫');
  await click(dlg(p), '編輯自訂興趣');
  await dlg(p).getByRole('textbox').fill('月台寫生');
  await click(dlg(p), '套用變更');
  await click(picker(p), '編輯 月台寫生');
  await click(dlg(p), '上移');
  await click(dlg(p), '套用變更');
  await click(picker(p), '編輯 動漫');
  await dlg(p).getByLabel('在我的星友卡展示').check();
  await dlg(p).getByLabel('顯示範圍', { exact: true }).selectOption('contacts');
  assert.equal(await dlg(p).getByLabel('用於同好配對與推薦').count(), 0);
  await click(dlg(p), '套用變更');
  await click(picker(p), '移除 日語');
  await count(p, 6);
  await click(picker(p), '收合我的興趣');
  await click(picker(p), '興趣分類 · 動漫');
  const free = grid(p).locator('button[data-tag][aria-pressed="false"]');
  for (let i = 0; i < 44; i++) await free.first().click();
  await count(p, 50);
  await visible(picker(p), '+45');
  await free.first().click();
  await visible(p, '最多可選 50 項興趣。先移除一項再新增。');
  await count(p, 50);
  await checkSize(p);
  await click(picker(p), '完成');
  await btn(p, '編輯靈魂檔案').waitFor();
  const saved = stars(a, 'home').profile.tags;
  assert.equal(saved.length, 50);
  assert.deepEqual(
    saved.slice(0, 6).map((t) => t.id),
    ['acg/動漫', 'music/J-POP', 'acg/VOCALOID', 'art/插畫', 'custom/月台寫生', 'gaming/遊戲'],
  );
  assert.equal(saved[0].friends, true);
  assert.equal(saved[0].show, false);
  assert.equal(saved[0].match, false);
  const next = await launch(a, 'chromium', true);
  await next.setViewportSize({ width: 320, height: 640 });
  await click(next, '你的興趣');
  await picker(next).waitFor();
  await count(next, 50);
  await visible(picker(next), '+45');
  await click(picker(next), '+45');
  assert.equal(await picker(next).locator('[data-picked]').count(), 50);
  await checkSize(next);
  await shot(next, 'interest-fifty');
  await click(picker(next), '編輯 動漫');
  assert.equal(await dlg(next).getByLabel('顯示範圍', { exact: true }).inputValue(), 'contacts');
  await click(dlg(next), '套用變更');
  await click(picker(next), '移除 月台寫生');
  await count(next, 49);
  await click(picker(next), '返回');
  await visible(dlg(next), '捨棄未儲存的變更？');
  await click(dlg(next), '捨棄變更');
  assert.deepEqual(stars(a, 'home').profile.tags, saved);
  assert.deepEqual(errors, []);
  console.log(
    'PASS 50 persisted, 51st rejected, synchronized 50 on a second device. Private scope, alias search, rename, deletion, ordering, discard and deduplication.',
  );
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
