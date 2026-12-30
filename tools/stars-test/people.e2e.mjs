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
  await field(p, '搜尋作品、遊戲與興趣').fill('Kenshi Yonezu');
  await click(p, '米津玄師');
  await click(p, '編輯 米津玄師');
  await dlg(p).getByLabel('在我的星友卡展示', { exact: true }).check();
  await dlg(p).getByLabel('用於同好配對與推薦', { exact: true }).check();
  await click(p, '套用變更');
  await click(p, '完成');
  await click(p, '編輯靈魂檔案');
  await field(p, '獨立暱稱').fill(alias);
  await field(p, '喜歡什麼樣的故事？').fill('想和大家聊聊最近發現的樂團。');
  await click(p, '頭像 3');
  await click(p, '主題 2');
  await p.getByLabel('向適齡星友展示星友卡').check();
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
  const rounds = (p) => p.locator('dialog .echo-quiz');
  const launchGame = async (p) => {
    const prior = Number(run('select count(*) from warmth_echo.packets'));
    await dlg(p).locator('summary').filter({ hasText: '破冰小遊戲' }).click();
    await click(p, '雙人默契題');
    const title = p.locator('.echo-quiz-preview b').first();
    const before = await title.innerText();
    await click(p, '換一題');
    assert.notEqual(before, await title.innerText());
    assert.equal(Number(run('select count(*) from warmth_echo.packets')), prior);
    await click(p, '傳送題目');
  };
  const answer = (p, n) => rounds(p).last().locator('.echo-quiz-choices button').nth(n).click();
  await launchGame(A);
  await rounds(B).first().waitFor();
  await shot(B, 'quiz-choice');
  const question = await rounds(B).first().getAttribute('aria-label');
  await answer(B, 0);
  await visible(A, '對方已回答，換你了');
  assert.equal(await rounds(A).first().locator('.echo-quiz-pair').count(), 0);
  await answer(A, 0);
  await Promise.all([visible(A, '不約而同！'), visible(B, '不約而同！')]);
  await shot(A, 'quiz-match');
  await launchGame(B);
  await rounds(A).nth(1).waitFor();
  await Promise.all([answer(A, 0), answer(B, 1)]);
  await Promise.all([visible(A, '兩種不同的選擇'), visible(B, '兩種不同的選擇')]);
  await launchGame(B);
  await rounds(A).nth(2).waitFor();
  await click(A, '跳過這題');
  await visible(A, '你跳過了這題');
  await visible(B, '對方跳過了這題');
  assert.equal(await rounds(B).last().getByRole('button').count(), 0);
  assert.equal(await dlg(A).locator('.echo-quiz').count(), 3);
  assert.equal(await dlg(B).locator('.echo-quiz').count(), 3);
  for (const p of [A, B]) {
    const cache = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert(!cache.includes(question));
  }
  assert(!wire.some((s) => s.includes('【默契題') || s.includes(question)));
  console.log(
    'PASS bilateral icebreaker · explicit launch, same and different choices, concurrent replies, skip, ciphertext-only transport',
  );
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
  // A pulse carries only the topic. A fresh authenticated read must be what
  // decides whether the bell, waiting indicator or join button is displayed.
  const pulse = async (p) =>
    p.evaluate(() => window.dispatchEvent(new CustomEvent('test:hint', { detail: 'star-meet' })));
  await pulse(A);
  await A.locator('nav button[aria-label="消息"] .badge').waitFor();
  await click(A, '消息');
  await click(A, '接受邀請');
  await visible(A, '已同意交流');
  await pulse(B);
  await visible(B, '已同意交流');
  await click(A, '進入加密會話');
  await click(dlg(A), '進入加密會話');
  await visible(A, '正在等待對方進入');
  await pulse(B);
  await visible(B, '對方正在等你進入');
  await B.locator('nav button[aria-label="消息"] .badge').waitFor();
  await shot(B, 'invite-waiting');
  assert(!(await dlg(B).isVisible()));
  await click(B, '進入加密會話');
  await click(dlg(B), '進入加密會話');
  console.log(
    'PASS authenticated inbox refresh and pending badge, scoped waiting, no automatic session entry',
  );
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
  await dlg(C)
    .getByText(/此帳號尚未開放匿名通話/)
    .waitFor();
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
