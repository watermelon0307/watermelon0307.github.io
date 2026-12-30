// Two signed-in browser profiles using the default audience. Neither profile
// is put on any operator list. RPC requests are handled by a disposable DB.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
const db = starsFixture();
const { a, b, run, rpc, drop } = db;
const { launch, browsers, btn, click, dlg, visible, shot, voiceCount, errors, wire } = pairedBrowsers(db, {
  stars: true,
});
try {
  const A = await launch(a, 'chromium');
  await click(A, '匿名聊天');
  await click(A, '文字漫遊');
  await visible(A, '目前沒有可配對的雙向好友');
  assert.equal(await btn(A, '開始配對').count(), 0);
  assert.equal(
    await dlg(A)
      .getByText(/核驗|申請入組/)
      .count(),
    0,
  );
  await shot(A, 'contacts-empty');
  await click(dlg(A), '添加好友');
  await dlg(A).getByText('添加好友', { exact: true }).first().waitFor();
  await click(A, '關閉');
  await click(A, '首頁');
  await click(A, '宇宙通話');
  await dlg(A)
    .getByText(/尚未開放匿名通話/)
    .waitFor();
  await click(A, '關閉');
  const B = await launch(b, 'chromium', true);
  await click(B, '語音房間');
  assert(!(await btn(B, '開房').count()));
  await click(B, '首頁');
  await click(B, '我的');
  await click(B, '編輯靈魂檔案');
  assert(!(await B.getByLabel('向雙向好友展示星友卡').isChecked()));
  await click(B, '返回上一頁');
  await click(B, '首頁');
  rpc(a.uid, 'request', { p_code: b.code });
  rpc(b.uid, 'request', { p_code: a.code });
  for (const p of [A, B]) {
    await click(p, '匿名聊天');
    await click(p, '文字漫遊');
    await dlg(p)
      .getByText(/互相允許交流的雙向好友/)
      .waitFor();
    if (p === A) await shot(p, 'contacts-ready');
    await click(dlg(p), '開始配對');
  }
  const field = (p) => p.getByPlaceholder('輸入加密訊息');
  for (const p of [A, B]) {
    await field(p).waitFor();
    assert.equal(await btn(p, '邀請語音').count(), 0);
    assert.equal((await voiceCount(p)).opened, 0);
    const text = await dlg(p).innerText();
    for (const key of [a.nickname, b.nickname, a.id, b.id, a.code, b.code]) assert(!text.includes(key));
  }
  const text = '在陽臺發現了一隻小貓';
  await field(A).fill(text);
  await click(A, '傳送');
  await visible(dlg(B), text);
  assert(!wire.some((payload) => payload.includes(text)));
  assert.equal(run("select count(*) from warmth_echo.members where band='contacts' and not voice"), '2');
  assert.equal(run('select count(*) from warmth_echo.requests'), '0');
  await shot(B, 'contacts-paired');
  rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { messages: false } });
  await Promise.all([field(A).waitFor({ state: 'hidden' }), field(B).waitFor({ state: 'hidden' })]);
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  assert.deepEqual(errors, []);
  console.log(
    'PASS two authenticated users without approval, visible scope and opt-in, hidden identities, encrypted messages, no voice and live end on revocation',
  );
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
