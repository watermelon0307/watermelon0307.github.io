// Two isolated profiles with the real database functions. No public users or
// network services. Verify the complete interaction rather than isolated screens.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
const db = starsFixture({ references: true }),
  { a, b, c, enroll, run, stars, drop } = db;
const { launch, btn, click, visible, dlg, shot, wire, errors, browsers, details, remote } = pairedBrowsers(
  db,
  { stars: true },
);
let A, B, C;
const field = (p, name) => p.getByPlaceholder(name, { exact: true });
const send = async (p, text) => {
  await field(p, '輸入加密訊息').fill(text);
  await click(p, '傳送');
};
async function config(p, alias) {
  await click(p, '你的興趣');
  await field(p, '搜尋興趣、作品或類別').fill('Kenshi Yonezu');
  await click(p, '米津玄師');
  await click(p, '編輯 米津玄師');
  await dlg(p).getByLabel('在我的星友卡展示', { exact: true }).check();
  await dlg(p).getByLabel('用於同好配對與推薦', { exact: true }).check();
  await click(p, '套用變更');
  await click(p, '儲存興趣');
  await click(p, '編輯靈魂檔案');
  await field(p, '獨立暱稱').fill(alias);
  await field(p, '喜歡什麼樣的故事？').fill('想和大家聊聊最近發現的樂團。');
  await click(p, '頭像 3');
  await click(p, '主題 2');
  await p.getByLabel('向同組的適齡成員展示星友卡').check();
  await p.getByLabel('接收星友邀請及匿名提問').check();
  await click(p, '儲存檔案');
  await visible(p.locator('main'), alias);
}
const ensureHidden = async (p, user) => {
  const text = await dlg(p).innerText();
  for (const s of [user.nickname, user.code, user.id]) assert(!text.includes(s));
};
try {
  assert(!remote, 'only local fixtures in this test');
  enroll(a);
  enroll(b);
  A = await launch(a, 'chromium');
  B = await launch(b, 'chromium', true);
  await config(A, '月影的信');
  await config(B, '晨霧裡的小島');
  assert.equal(stars(a, 'home').profile.tags[0].id, 'music/Q11604296/米津玄師');
  await click(A, '探索');
  await click(A, '興趣話題');
  await click(A.locator('main'), '米津玄師');
  await click(A, '同好星友');
  await click(A, '晨霧裡的小島');
  await visible(A, '共同興趣 1 項');
  await click(A, '關注');
  await btn(A, '取消關注').waitFor();
  await shot(A, 'profile');
  await click(B, '關注與粉絲');
  await click(B, '粉絲');
  await btn(B, '月影的信').waitFor();
  console.log(
    'PASS two opt-in profiles, full catalog sync, shared public tags, one-way follow and follower verification',
  );
  for (const p of [A, B]) {
    await click(p, '首頁');
    await click(p, '匿名聊天');
    await click(p, '同頻星友');
    await click(dlg(p), '開始配對');
  }
  await Promise.all([visible(A, '共同興趣 · 米津玄師'), visible(B, '共同興趣 · 米津玄師')]);
  await ensureHidden(A, b);
  await ensureHidden(B, a);
  await A.locator('summary').filter({ hasText: '破冰小遊戲' }).click();
  await click(A, '二選一');
  const draft = await field(A, '輸入加密訊息').inputValue();
  assert(draft.includes('海邊'));
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  await click(A, '傳送');
  await visible(B, draft);
  await shot(B, 'same-tag');
  await dlg(A).locator('summary').filter({ hasText: '交換名片' }).click();
  await click(A, '同意公開暱稱與好友碼');
  await visible(B, '對方想交換名片');
  await ensureHidden(A, b);
  await ensureHidden(B, a);
  await dlg(B).locator('summary').filter({ hasText: '對方想交換名片' }).click();
  await click(B, '同意公開暱稱與好友碼');
  await visible(B, a.nickname + ' · ' + a.code);
  await visible(A, b.nickname + ' · ' + b.code);
  await click(B, '停止展示名片');
  await visible(A, '等待對方同意');
  await ensureHidden(A, b);
  await ensureHidden(B, a);
  await click(A, '結束交流');
  await visible(B, '交流已結束');
  for (const p of [A, B]) await click(dlg(p), '關閉');
  assert(!wire.some((raw) => raw.includes(draft) || raw.includes(a.code) || raw.includes(b.code)));
  console.log(
    'PASS interest match, manual icebreaker send, ciphertext only, bilateral per-room card exchange and withdrawal',
  );
  await click(A, '首頁');
  await click(A, '星之來信');
  await click(A, '寫信');
  const letter = '最近最想分享的鋼琴曲是哪一首？';
  await A.locator('textarea').fill(letter);
  await A.getByLabel('允許讀者邀請我進入加密交流').check();
  await click(A, '確認發布');
  await visible(A, letter);
  await click(B, '首頁');
  await click(B, '星之來信');
  await visible(B, letter);
  await click(B, '接住流星');
  await click(B, '邀請匿名交流');
  await click(B, '確認邀請');
  await visible(B, '等待對方確認');
  await click(A, '消息');
  await click(A, '接受邀請');
  await click(B, '重新整理消息');
  for (const p of [A, B]) {
    await click(p, '進入加密會話');
    await click(dlg(p), '進入加密會話');
  }
  const msg = '我最近常在下雨時聽鋼琴。';
  await send(B, msg);
  await visible(A, msg);
  await ensureHidden(B, a);
  await ensureHidden(A, b);
  await click(B, '結束交流');
  await visible(A, '交流已結束');
  for (const p of [A, B]) await click(dlg(p), '關閉');
  await click(A, '結束聯絡');
  await click(A, '確認結束');
  await visible(A, '還沒有交流邀請');
  assert(!wire.some((s) => s.includes(msg)));
  for (const p of [A, B])
    assert(!(await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).includes(msg));
  console.log(
    'PASS letter to invitation, both approvals, private meeting, reset anonymity, retract and purge',
  );
  C = await launch(c, 'chromium');
  await click(C, '匿名聊天');
  await click(C, '同頻星友');
  await visible(C, '還沒有用於配對的興趣。請選擇標籤，按「配對設定」勾選，再儲存。');
  await click(C, '關閉');
  await click(C, '宇宙通話');
  await visible(C, '宇宙通話需要核驗');
  assert.equal(await btn(C, '開始配對').count(), 0);
  await click(C, '關閉');
  await click(C, '首頁');
  await click(C, '語音房間');
  assert.equal(await btn(C, '開房').count(), 0);
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  assert.deepEqual(errors, []);
  console.log('PASS no unverified private connection, room creation or stale meeting');
} catch (e) {
  console.error('UI errors', errors.slice(0, 5));
  for (const p of [A, B, C])
    if (p)
      console.error(
        details(
          await p
            .locator('main')
            .innerText()
            .catch(() => ''),
        ),
        details(
          await dlg(p)
            .innerText({ timeout: 700 })
            .catch(() => ''),
        ),
      );
  console.error(
    details(e.message),
    e.stack
      ?.split('\n')
      .filter((l) => l.includes('people.e2e'))
      .slice(-2),
  );
  process.exitCode = 1;
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
