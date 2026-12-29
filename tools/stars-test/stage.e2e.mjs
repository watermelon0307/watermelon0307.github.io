// No live users, credentials or microphone input. WSS opt-in uses the project
// relay for a short, bounded three-browser call with synthetic audio only.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
const db = starsFixture(),
  { a, b, c, enroll, run, drop } = db;
const { launch, btn, click, visible, dlg, voiceCount, V, shot, wire, errors, browsers, details, remote } =
  pairedBrowsers(db, { stars: true });
let A, B, C;
const open = '正在收聽 · 麥克風關閉';
async function audio(p, n = 3) {
  await p.waitForFunction((n) => window.metrics.packets >= n && window.metrics.loud > 0, n, {
    timeout: 12000,
  });
}
async function status(p, on) {
  await p.waitForFunction((on) => window.metrics.active() === (on ? 1 : 0), on, { timeout: 8500 });
}
async function mic(p) {
  await click(p, '開啟麥克風');
  assert.equal((await voiceCount(p)).active, 0);
  await click(p, '同意並開麥');
  await status(p, true);
}
const peer = (p, where = '.st-seat') =>
  p
    .locator('button' + where)
    .first()
    .click();
try {
  for (const u of [a, b, c]) enroll(u);
  A = await launch(a, 'chromium');
  B = await launch(b, V, true);
  C = await launch(c, 'chromium');
  await click(A, '語音房間');
  await click(A, '開房');
  await dlg(A).getByPlaceholder('替房間取一個名字').fill('月球背面的電台');
  await dlg(A).getByLabel('房間類型', { exact: true }).selectOption('radio');
  await click(A, '同意並開房');
  await visible(A, open);
  for (const p of [B, C]) {
    await click(p, '語音房間');
    await click(p, '進房收聽');
    await click(p, '同意並收聽');
    await visible(p, open);
    assert.equal((await voiceCount(p)).opened, 0);
  }
  await visible(A, '3 人在場');
  await click(B, '申請上麥');
  await A.locator('.st-stage-top .st-bar').filter({ hasText: '申請上麥' }).locator('button').click();
  await click(A, '同意上麥');
  await btn(B, '開啟麥克風').waitFor();
  for (const p of [A, B, C]) assert.equal((await voiceCount(p)).opened, 0);
  await shot(B, 'mic-consent');
  const msg = '大家今天一起分享最近的日常吧！';
  await B.getByPlaceholder('送出房間訊息').fill(msg);
  await click(B, '送出');
  await visible(A, msg);
  await visible(C, msg);
  await mic(A);
  await Promise.all([audio(B), audio(C)]);
  await mic(B);
  await audio(A);
  assert.equal((await voiceCount(C)).opened, 0);
  await shot(A, 'stage');
  await shot(B, 'stage-night');
  console.log(
    'PASS ' +
      (remote ? 'hosted encrypted relay' : 'local simulated relay') +
      ' · Chromium / ' +
      V +
      ' / Chromium · room agreement, speaker queue, no premature capture, separate three-way keys, capture, playback and text',
  );
  await peer(A);
  await click(A, '禁麥');
  await status(B, false);
  await peer(A);
  await click(A, '解除禁麥');
  await btn(B, '開啟麥克風').waitFor();
  assert.equal((await voiceCount(B)).active, 0);
  await click(A, '關閉麥克風');
  await status(A, false);
  await mic(B);
  await click(B, '下麥');
  await status(B, false);
  await btn(B, '申請上麥').waitFor();
  await mic(A);
  await A.evaluate(() => document.dispatchEvent(new Event('wos:hidden')));
  assert.equal((await voiceCount(A)).active, 0);
  await Promise.all([visible(B, '語音已結束'), visible(C, '語音已結束')]);
  assert.equal(run('select count(*) from warmth_stars.audience'), '0');
  assert.equal(run('select count(*) from warmth_stars.stage_chat'), '0');
  for (const p of [A, B, C]) {
    const storage = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert(!storage.includes(msg) && !storage.includes('E1.'));
  }
  assert(
    !wire.some((s) =>
      [a.id, b.id, c.id, a.uid, b.uid, c.uid, a.nickname, b.nickname, c.nickname, msg, 'local-only'].some(
        (secret) => s.includes(secret),
      ),
    ),
  );
  assert(wire.some((s) => s.includes('"packets"') && s.split('E1.').length >= 3));
  assert.deepEqual(errors, []);
  console.log(
    'PASS host mute, no automatic reopening, user release, background stop, chat cleanup and no raw contents/IDs/tokens in the relay',
  );
} catch (e) {
  console.error('UI errors', errors.slice(0, 4));
  for (const [i, p] of [A, B, C].entries())
    if (p) {
      console.error(
        i,
        details(
          await p
            .locator('main')
            .innerText({ timeout: 500 })
            .catch(() => ''),
        ),
        details(
          await dlg(p)
            .innerText({ timeout: 300 })
            .catch(() => ''),
        ),
        await voiceCount(p).catch(() => null),
      );
      await shot(p, 'stage-error' + i).catch(() => {});
    }
  console.error(
    details(e.message),
    e.stack
      ?.split('\n')
      .filter((x) => x.includes('stage.e2e'))
      .slice(-2),
  );
  process.exitCode = 1;
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
