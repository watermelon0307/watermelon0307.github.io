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
const karaoke = process.env.TEST_KTV === '1';
assert.ok(!karaoke || !remote, 'Singing tests use the isolated relay only.');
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
async function testLocalLyrics(p) {
  // Short synthetic diagnostic signal. No song or recording is used.
  const length = 8000 * 4,
    wave = Buffer.alloc(44 + length * 2);
  wave.write('RIFF');
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24);
  wave.writeUInt32LE(16000, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++) wave.writeInt16LE(i % 24 < 12 ? 5000 : -5000, 44 + i * 2);
  await click(p, '歌單');
  await dlg(p)
    .locator('input[type=file]')
    .setInputFiles({ name: 'private-sample.wav', mimeType: 'audio/wav', buffer: wave });
  await visible(p, 'private-sample');
  await click(p, '伴奏設定');
  await dlg(p)
    .locator('input[type=file]')
    .setInputFiles({
      name: 'sample.lrc',
      mimeType: 'text/plain',
      buffer: Buffer.from('[00:00.01]<b>local-caption</b>'),
    });
  await click(p, '自己試聽');
  await visible(p, '<b>local-caption</b>');
  assert.equal(await p.locator('.st-ktv-lyric b').count(), 0);
  assert.equal((await voiceCount(p)).opened, 0);
  await click(p, '停止');
  await click(p, '歌單');
  await click(p, '移除第 2 首');
  await dlg(p).getByRole('button', { name: '關閉', exact: true }).click();
  await visible(p, '星光練習曲 · 1');
}
async function testScoreTransfer(p) {
  // Load the actual app-level song book and record one explicitly saved
  // local score. Neither an automatic save nor a vocal take is eligible.
  await p.addScriptTag({ url: '/yw-sing.js' });
  const titles = await p.evaluate(async () => {
    const worker = new Worker('/os/call-score.js');
    const render = (score) => new Promise((resolve, reject) => {
      worker.onerror = reject;
      worker.onmessage = ({ data }) => data?.wav ? resolve(data) : reject(Error('score rendering failed'));
      worker.postMessage({
        seed: 1111, score,
        prefs: { bpm: 98, shift: 1, lead: 85, room: 0, vibrato: 25, feeling: 70, breath: 0 },
      });
    });
    const phrase = (await render()).score;
    phrase.notes.push(...phrase.notes.map(n => ({ ...n, tick: n.tick + 32 })));
    for (const n of phrase.notes) n.syllables = [17, 7];
    phrase.notes.at(-1).readings = ['xing', 'hoi2'];
    const { score, wav, timeline } = await render(phrase);
    worker.terminate();
    if (score.notes.at(-1).readings?.[1] !== 'hoi2') throw Error('missing private reading');
    const work = {
      character: { id: 'local-character' },
      blob: new Blob([wav], {type:'audio/wav'}),
      song: { title: '由通話帶來', lines: [{ text: 'private-words' }] },
      source: 'local',
      rights: { origin: 'local-score', vocal: 'synth', share: 'private' },
      res: { mode: 'hum', score, timeline, prefs: { bpm: 98, shift: 1, singStyle: 'soft' } },
    };
    const entry = await YWSing.keep(work, true);
    const restored = await YWSing.recall(work.character, entry.id);
    const before = new Uint8Array(wav);
    const after = new Uint8Array(await restored.blob.arrayBuffer());
    if (before.length !== after.length || before.some((x, i) => x !== after[i])) throw Error('stored PCM changed');
    if (await YWSing.recall({ id: 'other' }, entry.id)) throw Error('wrong role');
    const subset = await YWSing.rehearsal(entry.id);
    if (!subset.score.notes.every(n => n.syllables.join() === '17,7')) throw Error('missing syllables');
    if (subset.score.notes.at(-1).tick < 32) throw Error('missing second phrase');
    if (/private-words|readings|hoi2/.test(JSON.stringify(subset))) throw Error('song text leaked into numeric score');
    await YWSing.keep({ ...work, song: { title: '自動版本' } });
    await YWSing.keep({ ...work, song: { title: '雲端版本' }, source: 'online' }, true);
    return (await YWSing.rehearsal()).map(x => x.title);
  });
  assert.deepEqual(titles, ['由通話帶來']);
  await click(p, '歌單');
  await click(p, '從角色歌本選曲');
  await click(p, '由通話帶來');
  const sel = name => dlg(p).getByLabel(name, { exact: true });
  assert.equal(await sel('聲部').inputValue(), 'alternate');
  assert.equal(await sel('導唱速度').inputValue(), '98');
  assert.equal(await sel('導唱升降調').inputValue(), '1');
  assert.equal(await sel('唱法').inputValue(), 'soft');
  await sel('導唱升降調').press('ArrowRight');
  await sel('導唱速度').press('ArrowRight');
  await shot(p, 'ktv-setup');
  await click(p, '合成並加入歌單');
  await visible(p, '由通話帶來');
  assert.match(await p.locator('.st-ktv').innerText(), /輪流接唱 · 99 BPM · \+2 半音/);
  await click(p, '自己試聽');
  await p.locator('.st-ktv-lyric').filter({ hasText: /換你唱.*[哆唻咪發嗦啦西]/ }).waitFor({ timeout: 8000 });
  assert.match(await p.locator('.st-ktv-time').innerText(), /\/ 00:19$/);
  await shot(p, 'ktv-alternate');
  assert.equal((await voiceCount(p)).opened, 0);
  assert.equal(wire.some(x => x.includes('"packets"')), false);
  await click(p, '停止');
  await click(p, '歌單');
  await click(p, '移除第 2 首');
  await dlg(p).getByRole('button', { name: '關閉', exact: true }).click();
  await visible(p, '星光練習曲 · 1');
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
  await dlg(A)
    .getByLabel('房間類型', { exact: true })
    .selectOption(karaoke ? 'sing' : 'radio');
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
  if (karaoke) {
    await visible(B, 'WARMTH KTV');
    await click(B, '合成導唱');
    await click(B, '合成並加入歌單');
    await visible(B, '星光練習曲 · 1');
    await click(B, '自己試聽');
    await visible(B, '只有我聽見');
    await B.waitForFunction(() => document.querySelector('.st-ktv progress')?.value > 0.02);
    assert.equal((await voiceCount(B)).opened, 0);
    assert.equal(
      wire.some((x) => x.includes('"packets"')),
      false,
    );
    await shot(B, 'private-ktv');
    await click(B, '停止');
    await testLocalLyrics(B);
    await testScoreTransfer(B);
    // Silence only this fixture's microphone before the mix. A decoded
    // non-silent frame at A can now only be the explicitly played track.
    await B.evaluate(() => {
      const orig = AudioContext.prototype.createMediaStreamSource;
      AudioContext.prototype.createMediaStreamSource = function (s) {
        const node = this.createGain();
        node.gain.value = 0;
        orig.call(this, s).connect(node);
        return node;
      };
    });
  }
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
  if (!karaoke) await audio(A);
  assert.equal((await voiceCount(C)).opened, 0);
  if (karaoke) {
    // Firefox optimizes the silent branch out of the graph. Wait for the
    // seat grant and advancing audio clock, not silent packets at the host.
    await visible(A, '嘉賓 · 開麥');
    await audio(B, (await voiceCount(B)).packets + 4);
    assert.equal(await A.evaluate(() => metrics.loud), 0);
    await click(B, '練習音準');
    await click(B, '開始練習');
    await click(B, '播放給全房');
    await click(B, '同意並播放');
    assert.equal(await B.locator('.st-ktv').getAttribute('data-playing'), 'off');
    await dlg(B).getByRole('checkbox').check();
    await click(B, '同意並播放');
    await visible(B, '全房播放中');
    await B.waitForFunction(() => document.querySelector('.st-ktv progress')?.value > 0.02);
    await audio(A);
    await B.locator('.st-ktv').scrollIntoViewIfNeeded();
    await shot(B, 'karaoke-night');
    await click(B, '暫停播放');
    await visible(B, '已暫停');
    await click(B, '繼續全房播放');
    await dlg(B).getByRole('checkbox').check();
    await click(B, '同意並播放');
    await visible(B, '全房播放中');
  }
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
  if (karaoke) {
    await btn(B, '自己試聽').waitFor();
    assert.equal(await B.locator('.st-ktv').getAttribute('data-playing'), 'off');
    assert.equal(await btn(B, '關閉音準').count(), 0);
    assert.equal(
      wire.some(
        (s) =>
          s.includes('星光練習曲') ||
          s.includes('由通話帶來') ||
          s.includes('private-words') ||
          s.includes('local-character') ||
          s.includes('local-score') ||
          s.includes('audio/wav') ||
          s.includes('WARMTH KTV') ||
          s.includes('local-caption') ||
          s.includes('private-sample'),
      ),
      false,
    );
    console.log(
      'PASS KTV · private preview, explicit performance rights, separate monitor, pause and moderator revocation',
    );
  }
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
