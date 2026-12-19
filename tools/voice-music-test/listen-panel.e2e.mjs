#!/usr/bin/env node
/* 「一起聽」面板（yw-audio.js）· 在真的瀏覽器裡走一遍（Playwright／Chromium，手機 390×844）
   用法：PLAYWRIGHT_MODULE=… node tools/voice-music-test/listen-panel.e2e.mjs
   只載入 yw-music-account.js、yw-audio.js、yw-audio.css（不開整個 App）；音檔是測試自己產生的靜音 WAV，
   /api 與 iTunes 試聽查詢都在測試瀏覽器裡攔下來回假的，其他外部網址一律擋掉。 */
import assert from 'node:assert/strict';
import { localBrowser } from '../check/browser-fixture.mjs';

/** 靜音的 WAV（8 位元單聲道） */
function wav(seconds, rate = 8000) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
}

const made = await localBrowser({ width: 390, height: 844 }, ['--autoplay-policy=no-user-gesture-required']);
const { context, page, base } = made;
const errors = [], sent = [];
try {
  await context.route(base + '/listen-panel', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body>
    <script>window.YowenID = { session: () => ({ id: 'u_test' }) };</script>
    <link rel="stylesheet" href="/yw-audio.css">
    <script src="/yw-music-account.js"></script><script src="/yw-audio.js"></script>`,
  }));
  await context.route(base + '/api/**', (route) => {
    const req = route.request();
    if (req.method() === 'POST' && /\/api\/conversations\/c1\/messages$/.test(new URL(req.url()).pathname)) sent.push(req.postDataJSON().text);
    return route.fulfill({ json: req.method() === 'POST' ? { ok: true } : sent.map((t, i) => ({ id: 'm' + i, kind: 'text', sender: 'user', content: t })) });
  });
  // iTunes 試聽查詢：攔下來，由測試決定什麼時候回、回什麼（真實情況要等一兩秒）
  const lookups = [];
  await context.route('https://itunes.apple.com/**', (route) => { lookups.push((results) => route.fulfill({ json: { results }, headers: { 'access-control-allow-origin': '*' } })); });
  await context.route(base + '/preview.wav', (route) => route.fulfill({ contentType: 'audio/wav', body: wav(8) }));
  const until = async (cond, label) => { for (let i = 0; i < 160; i++) { if (cond()) return; await new Promise((r) => setTimeout(r, 50)); } throw new Error('等不到：' + label); };
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/listen-panel#/chat/c1');
  await page.waitForFunction(() => !!window.__ywAudio);

  // 匯入兩首本機音檔（走「歌單 → 本機音樂」選檔）
  await page.evaluate(() => window.__ywAudio.openPanel('list'));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-import="local"]')]);
  await chooser.setFiles([
    { name: '晚風 - 第一首.wav', mimeType: 'audio/wav', buffer: wav(8) },
    { name: '晚風 - 第二首.wav', mimeType: 'audio/wav', buffer: wav(8) },
  ]);
  await page.waitForFunction(() => window.__ywAudio.tracks.length === 2);
  const tracks = await page.evaluate(() => window.__ywAudio.tracks.map((t) => ({ id: t.id, name: t.name, source: t.source })));
  const [first, second] = tracks;
  assert.deepEqual(tracks.map((t) => [t.name, t.source]), [['第一首', 'local'], ['第二首', 'local']]);
  const state = () => page.evaluate(() => {
    const A = window.__ywAudio, a = A.audioEl, inp = document.querySelector('#ywaChatInput');
    return { current: A.current && A.current.id, playing: A.playing, paused: a.paused, src: a.src,
      input: inp ? inp.value : null, same: !!(inp && inp.__typing), focused: !!inp && document.activeElement === inp,
      note: document.querySelector('#ywaChatForm')?.parentElement.querySelector('.ywm-head .ywm-note')?.textContent ?? null,
      error: document.querySelector('.ywa-toast.err')?.textContent ?? null };
  });

  /* ---------- 邊聽邊聊：打到一半的字不會因為播放狀態改變而消失 ---------- */
  await page.click(`[data-track="${first.id}"] .ywm-track-name`);
  await page.waitForFunction(() => window.__ywAudio.playing && !window.__ywAudio.audioEl.paused);
  await page.click('.ywm-controls [data-chat]');
  await page.click('#ywaChatInput');
  await page.keyboard.type('這首歌讓我想到');
  await page.evaluate(() => { document.querySelector('#ywaChatInput').__typing = true; });
  assert.deepEqual((({ input, focused, note }) => ({ input, focused, note }))(await state()), { input: '這首歌讓我想到', focused: true, note: '第一首' });

  // 暫停再繼續（耳機線控、來電、系統暫停都走這裡）
  await page.evaluate(() => window.__ywAudio.audioEl.pause());
  await page.waitForFunction(() => !window.__ywAudio.playing);
  let s = await state();
  assert.deepEqual({ input: s.input, same: s.same, focused: s.focused }, { input: '這首歌讓我想到', same: true, focused: true }, '暫停時，聊天輸入框裡打到一半的字要留著、游標也要留著');
  await page.evaluate(() => window.__ywAudio.audioEl.play());
  await page.waitForFunction(() => window.__ywAudio.playing);
  s = await state();
  assert.deepEqual({ input: s.input, same: s.same, focused: s.focused }, { input: '這首歌讓我想到', same: true, focused: true }, '繼續播放時，打到一半的字要留著');
  console.log('✓ 邊聽邊聊時暫停、繼續播放：輸入框裡打到一半的字和游標都留著');

  // 這首播完自動換下一首
  await page.evaluate(() => { const a = window.__ywAudio.audioEl; a.currentTime = a.duration - 0.15; });
  await page.waitForFunction((id) => window.__ywAudio.current?.id === id && window.__ywAudio.playing && !window.__ywAudio.audioEl.paused, second.id);
  s = await state();
  assert.deepEqual({ input: s.input, same: s.same, focused: s.focused, note: s.note }, { input: '這首歌讓我想到', same: true, focused: true, note: '第二首' }, '自動換下一首時，打到一半的字要留著，上方的歌名換成新的那首');
  await page.keyboard.type('那年夏天');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#ywaChatBody')?.textContent.includes('那年夏天'));
  assert.deepEqual(sent, ['這首歌讓我想到那年夏天']);
  assert.equal((await state()).input, '');
  console.log('✓ 播完自動換下一首：字還在、可以接著打完送出，上方歌名跟著換');

  // 關掉聊天，底下的播放畫面要是最新的（聊天開著時沒有重畫它）
  await page.click('[data-chat-close]');
  assert.deepEqual(await page.evaluate(() => [document.querySelector('.ywm-song')?.textContent, document.querySelector('.ywm-play')?.textContent, !!document.querySelector('#ywaChatForm')]), ['第二首', '⏸', false]);
  console.log('✓ 關掉聊天後，播放畫面顯示的是現在這首、正在播放');

  /* ---------- 找試聽要等：等到的時候使用者已經點了別首，就不能搶走正在播的歌 ---------- */
  await page.click('[data-tab="list"]');
  await page.click('[data-import="qq"]');
  await page.fill('#ywmShareText', '周杰倫 - 晴天\n五月天 - 突然好想你\n孫燕姿 - 遇見');
  await page.click('[data-parse-import]');
  await page.waitForFunction(() => window.__ywAudio.tracks.length === 5);
  const [cloudA, cloudB, cloudC] = (await page.evaluate(() => window.__ywAudio.tracks.map((t) => ({ id: t.id, name: t.name, source: t.source })))).slice(2);
  assert.deepEqual([cloudA, cloudB, cloudC].map((t) => [t.name, t.source]), [['晴天', 'qq'], ['突然好想你', 'qq'], ['遇見', 'qq']]);
  const tap = async (t) => { if (!(await page.$(`[data-track="${t.id}"]`))) await page.click('[data-tab="list"]'); await page.click(`[data-track="${t.id}"] .ywm-track-name`); };
  const playingLocal = (t) => page.waitForFunction((id) => window.__ywAudio.current?.id === id && window.__ywAudio.playing && !window.__ywAudio.audioEl.paused && window.__ywAudio.audioEl.src.startsWith('blob:'), t.id);
  const preview = { previewUrl: base + '/preview.wav', trackName: '試聽版', artistName: '測試' };
  const view = async () => (({ current, playing, paused, src, error }) => ({ current, playing, paused, src, error }))(await state());

  // 點分享匯入的歌（開始找試聽）→ 馬上改點本機的歌 → 試聽這時才找到
  await tap(cloudA);
  await until(() => lookups.length === 1, '第一次試聽查詢');
  await tap(first);
  await playingLocal(first);
  const firstSrc = (await state()).src;
  await lookups[0]([preview]);
  await page.waitForFunction((id) => !!window.__ywAudio.tracks.find((t) => t.id === id)?.url, cloudA.id);
  await page.waitForTimeout(500);
  assert.deepEqual(await view(), { current: first.id, playing: true, paused: false, src: firstSrc, error: null }, '晚到的試聽不能把正在播的本機歌換掉');
  assert.equal(await page.evaluate((src) => fetch(src).then((r) => r.ok, () => false), firstSrc), true, '正在播的音檔網址不能被收回');
  console.log('✓ 找試聽時改點別首：晚到的試聽不會搶走正在播的歌，畫面和聲音是同一首');

  // 同樣的順序，但這次找不到試聽：不能把正在播的歌顯示成暫停，也不跳上一首的錯誤
  await tap(cloudB);
  await until(() => lookups.length === 2, '第二次試聽查詢');
  await tap(second);
  await playingLocal(second);
  const secondSrc = (await state()).src;
  await lookups[1]([]);
  await page.waitForTimeout(500);
  assert.deepEqual(await view(), { current: second.id, playing: true, paused: false, src: secondSrc, error: null }, '上一首找不到試聽，不該影響正在播的這首');
  console.log('✓ 找試聽時改點別首，結果找不到：正在播的歌照常顯示播放中，不跳上一首的錯誤');

  // 一首還在找試聽時又點另一首要找試聽的：說「請稍候」，畫面留在正在找的那首，找到後播的也是它
  await tap(cloudB);
  await until(() => lookups.length === 3, '第三次試聽查詢');
  await tap(cloudC);
  await page.waitForFunction(() => document.querySelector('.ywa-toast.err')?.textContent === '正在尋找試聽，請稍候');
  assert.deepEqual(await view(), { current: cloudB.id, playing: true, paused: false, src: secondSrc, error: '正在尋找試聽，請稍候' }, '還在找上一首的試聽時，畫面不能先換成新點的那首');
  await lookups[2]([preview]);
  await page.waitForFunction((id) => window.__ywAudio.current?.id === id && window.__ywAudio.playing && !window.__ywAudio.audioEl.paused && window.__ywAudio.audioEl.src.endsWith('/preview.wav'), cloudB.id);
  await page.waitForTimeout(300);
  assert.equal(lookups.length, 3);
  assert.deepEqual(await page.evaluate(() => [window.__ywAudio.current.name, document.querySelector('.ywm-song')?.textContent, window.__ywAudio.audioEl.paused]), ['突然好想你', '突然好想你', false]);
  console.log('✓ 連點兩首要找試聽的歌：提示請稍候，畫面和播出來的都是先點的那首');

  // 很快連點兩首本機的歌：被取代的那一次不跳錯誤
  await page.evaluate(() => document.querySelector('.ywa-toast')?.remove());
  await page.evaluate(([a, b]) => { window.__ywAudio.playTrack(a); window.__ywAudio.playTrack(b); }, [first.id, second.id]);
  await playingLocal(second);
  await page.waitForTimeout(300);
  assert.deepEqual((({ current, playing, paused, error }) => ({ current, playing, paused, error }))(await state()), { current: second.id, playing: true, paused: false, error: null }, '被下一首取代的那次播放不該跳錯誤');
  console.log('✓ 很快連點兩首：播的是後點的那首，不跳「播放被中斷」的錯誤');

  assert.deepEqual(errors, []);
} finally {
  await made.browser.close();
  made.srv.close();
}
process.exit(0);
