// Two devices on one synthetic account. Changing visibility on one must not
// be silently undone by a stale save on the other.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
import { emptyProfile, presetTags, selection } from '../../os/social/stars/catalog.mjs';
const db = starsFixture();
const { a, enroll, stars, drop } = db;
const { launch, btn, click, visible, dlg, shot, errors, browsers, remote } = pairedBrowsers(db, {
  stars: true,
});
const latest = () => stars(a, 'home').profile;
const set = (profile) => stars(a, 'save', { p_data: profile });
const field = (p, name) => p.getByPlaceholder(name, { exact: true });
try {
  assert(!remote);
  enroll(a);
  const artist = { ...selection(presetTags[0]), show: true, match: true };
  set({ ...emptyProfile(), alias: '天際', discoverable: true, requests: true, tags: [artist] });
  const A = await launch(a, 'chromium'),
    B = await launch(a, 'chromium', true);
  await click(A, '你的興趣');
  await click(B, '你的興趣');
  await click(A, '編輯 動漫');
  await dlg(A).getByLabel('在我的星友卡展示').uncheck();
  await dlg(A).getByLabel('用於同好配對與推薦').uncheck();
  await click(A, '套用變更');
  const canUpdate = () => A.evaluate(() => document.dispatchEvent(new Event('wos:before-update', { cancelable: true })));
  assert.equal(await canUpdate(), false);
  await click(A, '完成');
  await btn(A, '編輯靈魂檔案').waitFor();
  assert.equal(await canUpdate(), true);
  await click(B, '編輯 動漫');
  await click(B, '5 星 · 核心興趣');
  await click(B, '套用變更');
  await click(B, 'J-POP');
  await click(B, '編輯 J-POP');
  await dlg(B).getByLabel('在我的星友卡展示').check();
  await dlg(B).getByLabel('用於同好配對與推薦').check();
  await click(B, '套用變更');
  await click(B, '完成');
  await visible(B, '另一台裝置已更新');
  await shot(B, 'merge');
  await click(B, '合併到草稿');
  await btn(B, '編輯 J-POP').waitFor();
  assert.equal(latest().tags.length, 1);
  await click(B, '編輯 J-POP');
  for (const label of ['在我的星友卡展示', '用於同好配對與推薦'])
    assert(!(await dlg(B).getByLabel(label).isChecked()));
  await click(B, '套用變更');
  await click(B, '完成');
  await btn(B, '編輯靈魂檔案').waitFor();
  const merged = latest();
  assert.equal(merged.tags.length, 2);
  assert(merged.tags.every((t) => !t.show && !t.match));
  assert.equal(merged.tags[0].level, 3);
  console.log(
    'PASS concurrent edits · no implicit retry, no restoration of hidden tags, private additions, explicit review',
  );
  await click(A, '編輯靈魂檔案');
  await click(B, '編輯靈魂檔案');
  await field(A, '獨立暱稱').fill('新名字');
  await field(A, '喜歡什麼樣的故事？').fill('想在星球上聊聊宇宙。');
  await field(B, '獨立暱稱').fill('遠方的島');
  await B.getByLabel('向適齡星友展示星友卡').uncheck();
  await B.getByLabel('接收星友邀請及匿名提問').uncheck();
  await click(B, '儲存檔案');
  await visible(B.locator('main'), '遠方的島');
  await click(A, '儲存檔案');
  await click(A, '回到原稿');
  assert.equal(await field(A, '獨立暱稱').inputValue(), '新名字');
  await click(A, '儲存檔案');
  await click(A, '合併到草稿');
  await A.locator('main input[placeholder="獨立暱稱"]').waitFor();
  assert.equal(await field(A, '獨立暱稱').inputValue(), '遠方的島');
  assert.equal(await field(A, '喜歡什麼樣的故事？').inputValue(), '想在星球上聊聊宇宙。');
  assert.equal(latest().intro, '');
  await click(A, '儲存檔案');
  await visible(A.locator('main'), '遠方的島');
  const v = latest();
  assert.equal(v.intro, '想在星球上聊聊宇宙。');
  assert(!v.requests && !v.discoverable);
  assert.equal(v.tags.length, 2);
  await click(B, '編輯靈魂檔案');
  await field(B, '獨立暱稱').fill('舊的草稿');
  await click(B, '儲存檔案');
  await click(B, '捨棄草稿並載入最新設定');
  assert.equal(await field(B, '獨立暱稱').inputValue(), '遠方的島');
  assert.deepEqual(latest(), v);
  const stale = errors.filter((e) => e.startsWith('stars: LINK_STALE'));
  const expectedHttp = errors.filter((e) => e.includes('Failed to load resource') && e.includes('400'));
  assert.equal(stale.length, 4, errors.join(',').slice(0, 200));
  assert(expectedHttp.length <= 4);
  assert.deepEqual(
    errors.filter((e) => !stale.includes(e) && !expectedHttp.includes(e)),
    [],
  );
  console.log(
    'PASS two-device card conflict · preserve latest opt-outs, no stale overwrite, return, merge, review, discard',
  );
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
