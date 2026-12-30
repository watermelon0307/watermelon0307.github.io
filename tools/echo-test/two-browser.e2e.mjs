// Two separate browsers, fake microphone and disposable local profiles only.
import assert from 'node:assert/strict';
import { fixture } from '../social-test/database.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
const db = fixture();
const { a, b, c, run, rpc, drop } = db;
const {
  pool,
  browsers,
  errors,
  wire,
  V,
  btn,
  click,
  visible,
  dlg,
  shot,
  voiceCount,
  details,
  launch,
  remote,
} = pairedBrowsers(db);
let A, B;
try {
  A = await launch(a, 'chromium');
  B = await launch(b, V, true);
  await click(A, '匿名交流');
  await visible(A, '目前沒有可配對的雙向好友');
  await shot(A, 'permission');
  assert.equal(await btn(A, '開始配對').count(), 0);
  assert.equal(
    await dlg(A)
      .getByRole('button', { name: /核驗|入組/ })
      .count(),
    0,
  );
  await btn(dlg(A), '添加好友').waitFor();
  assert.equal(run('select count(*) from warmth_echo.requests'), '0');
  await click(A, '關閉');
  run(
    'insert into warmth_echo.members(person,cohort,band,voice,expires) values ' +
      [a, b].map((u) => "('" + u.id + "','" + pool + "','18+',true,now()+interval '1 hour')").join(',') +
      ' on conflict(person) do update set band=excluded.band,cohort=excluded.cohort,expires=excluded.expires,voice=true',
  );
  for (const p of [A, B]) {
    await click(p, '匿名交流');
    await click(dlg(p), '創作');
    await btn(dlg(p), '開始配對').waitFor();
    await p.waitForFunction(
      () => {
        const chosen = document.querySelector('.echo-choices .selected');
        const primary = document.querySelector('.echo .primary');
        if (!chosen || !primary) return false;
        const a = getComputedStyle(chosen),
          b = getComputedStyle(primary);
        return (
          a.color === b.color &&
          a.backgroundImage === b.backgroundImage &&
          a.backgroundColor === b.backgroundColor
        );
      },
      null,
      { timeout: 2400 },
    );
  }
  await shot(A, 'topics');
  await shot(B, 'topics-night');
  await click(A, '開始配對');
  await visible(A, '取消配對');
  await shot(A, 'waiting');
  await click(B, '開始配對');
  const title = (p) => p.getByPlaceholder('輸入加密訊息');
  await Promise.all([title(A).waitFor(), title(B).waitFor()]);
  for (const p of [A, B]) {
    const screen = await dlg(p).innerText();
    assert(
      !screen.includes(a.nickname) &&
        !screen.includes(b.nickname) &&
        !screen.includes(a.id) &&
        !screen.includes(b.uid),
    );
    assert.equal(await p.locator('.echo').evaluate((el) => el.scrollWidth > el.clientWidth + 1), false);
  }
  const code = await A.locator('.echo-details code').textContent();
  assert.equal(code, await B.locator('.echo-details code').textContent());
  await title(A).fill('請加 LINE 1234567');
  await click(A, '傳送');
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  await title(A).fill('最近在畫海邊的貓。');
  await click(A, '傳送');
  await visible(B, '最近在畫海邊的貓。');
  await title(B).fill('想試試水彩嗎？');
  await click(B, '傳送');
  await visible(A, '想試試水彩嗎？');
  await shot(A, 'conversation');
  await shot(B, 'conversation-night');
  assert(!JSON.stringify(wire).includes('海邊的貓'));
  assert(!run('select box from warmth_echo.packets').includes('水彩'));
  console.log(
    'PASS two separate sessions, no application required, same-topic match, peer name hidden, matching safety codes, private text and local filtering',
  );
  await click(A, '邀請語音');
  await visible(B, '接聽');
  await shot(B, 'answer');
  assert.equal((await voiceCount(A)).opened, 0);
  assert.equal((await voiceCount(B)).opened, 0);
  await click(B, '拒絕');
  await btn(A, '邀請語音').waitFor();
  assert.equal((await voiceCount(A)).opened, 0);
  await click(B, '邀請語音');
  await visible(A, '接聽');
  await click(A, '接聽');
  await Promise.all([visible(A, '加密通話中'), visible(B, '加密通話中')]);
  for (const p of [A, B])
    await p.waitForFunction(() => window.metrics.packets >= 5 && window.metrics.loud > 0, null, {
      timeout: 13000,
    });
  for (const p of [A, B]) assert.equal((await voiceCount(p)).active, 1);
  await shot(A, 'voice');
  await click(A, '靜音');
  await visible(A, '開啟麥克風');
  await A.waitForTimeout(600);
  const silent = (await voiceCount(B)).packets;
  await A.waitForTimeout(550);
  assert.equal((await voiceCount(B)).packets, silent);
  await click(A, '開啟麥克風');
  await B.waitForFunction((before) => window.metrics.packets > before, silent);
  await click(A, '掛斷');
  await btn(B, '邀請語音').waitFor();
  assert.equal((await voiceCount(A)).active, 0);
  assert.equal((await voiceCount(B)).active, 0);
  const media = wire.filter((v) => v.includes('"broadcast"') && v.includes('"seq"'));
  if (remote) assert(media.length >= 6);
  assert(
    !wire.some((s) =>
      [a.id, b.id, a.uid, b.uid, a.nickname, b.nickname, code, '海邊的貓', '水彩', '1234567'].some((v) =>
        s.includes(v),
      ),
    ),
  );
  for (const p of [A, B])
    assert.doesNotMatch(
      await p.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
      /海邊的貓|水彩|E1\./,
    );
  console.log(
    'PASS ' +
      (remote ? 'hosted Realtime' : 'local simulated relay') +
      ' · Chromium → ' +
      V +
      ' · opt-in, rejection, no early mic, real AudioWorklet capture, encrypted audio both ways, mute and hangup',
  );
  if (remote) await click(B, '結束交流');
  else {
    await click(A, '邀請語音');
    await visible(B, '接聽');
    await click(B, '接聽');
    await Promise.all([visible(A, '加密通話中'), visible(B, '加密通話中')]);
    assert.equal((await voiceCount(B)).active, 1);
    await B.evaluate(() => document.dispatchEvent(new Event('wos:hidden')));
    await B.locator('dialog').waitFor({ state: 'hidden' });
    assert.equal((await voiceCount(B)).active, 0);
    console.log('PASS active microphone stops immediately on app switch');
  }
  await visible(A, '交流已結束');
  assert.equal((await voiceCount(A)).active, 0);
  await click(A, '檢舉');
  await click(A, '騷擾或不當要求');
  await visible(A, '已檢舉並封鎖');
  assert.equal(run('select count(*) from warmth_friend_reports'), '1');
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  assert.equal(run('select count(*) from warmth_echo.blocks'), '1');
  await click(A, '完成');
  if (remote) await click(B, '關閉');
  rpc(a.uid, 'request', { p_code: c.code });
  rpc(c.uid, 'request', { p_code: a.code });
  const C = await launch(c, 'chromium');
  await A.reload();
  await click(A, '我的好友');
  await click(A, c.nickname);
  await click(A, '加密私聊');
  await click(A, '邀請加密私聊');
  await visible(A, '收回邀請');
  await C.evaluate(() => window.dispatchEvent(new Event('online')));
  await click(C, a.nickname + ' 的加密私聊邀請');
  await click(C, '接受加密邀請');
  await title(C).fill('只有這次會話看得到。');
  await click(C, '傳送');
  await visible(A, '只有這次會話看得到。');
  await A.evaluate(() => document.dispatchEvent(new Event('wos:hidden')));
  await A.locator('dialog').waitFor({ state: 'hidden' });
  await visible(C, '交流已結束');
  assert(!wire.some((s) => s.includes('只有這次會話')));
  assert.deepEqual(errors, []);
  console.log(
    'PASS post-exit report + block, purge, named friend invite and encrypted chat, foreground-only cleanup',
  );
} catch (e) {
  console.error('UI errors', errors.slice(0, 4));
  for (const p of [A, B])
    if (p) {
      console.error(
        details(
          await dlg(p)
            .innerText({ timeout: 1200 })
            .catch(() => ''),
        ),
        await voiceCount(p).catch(() => ''),
      );
    }
  console.error(details(e.message));
  process.exitCode = 1;
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
