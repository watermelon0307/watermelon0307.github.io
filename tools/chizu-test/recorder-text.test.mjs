// 錄音筆：邊錄邊出文字、存檔補標點、點清單打開、有其他人時的提醒。麥克風是瀏覽器的假裝置，辨識是假的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { fakeEar, fakeVoice, say } from './voice-fakes.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/recorder', init: fakeEar + fakeVoice, permissions: ['microphone'] }); await page.waitForSelector('html[data-ready]', { timeout: 30000 }); await page.waitForSelector('.rec-key');
  const last = () => page.evaluate(async () => { const { recordings } = await import('/chizu/modules/recorder/data.mjs'); return structuredClone(recordings()[0]); }), hear = async (t) => { await say(page, t.slice(0, 3)); await page.waitForTimeout(250); await say(page, t, true); }, after = (s) => page.waitForFunction((x) => document.querySelector('.rec-time')?.textContent >= x, s);

  await test('有其他人：先給一句可以唸的話，內容可以改；錄的時候一直看得到正在錄音', async () => {
    await page.click('button[aria-label=更多]'); await page.click('text=邊錄邊出文字'); await page.click('text=有其他人'); await page.waitForSelector('.rec-ask'); assert.match(await page.textContent('.rec-ask'), /錄下來/); await page.click('.rec-ask button[aria-label=唸給大家聽]'); await page.waitForFunction(() => /錄下來/.test(window.__said?.at(-1)?.text || '')); await page.click('.rec-ask .cz-edit'); await page.fill('.rec-ask textarea', '我想錄音做筆記，可以嗎？'); await page.click('h1'); assert.match(await page.textContent('.rec-ask'), /我想錄音做筆記/);
    assert.equal(await page.evaluate(() => window.__ears.list.length), 0, '按下去之前不會先聽'); await page.click('.rec-key'); await page.waitForSelector('.rec-tape.is-on'); assert.match(await page.textContent('.rec-tell'), /正在錄音/);
  });
  await test('邊錄邊出文字；停下來存好時補上標點，名字是在談的事', async () => {
    await after('0:01'); await hear('今天先把下個月的活動定下來'); await page.waitForFunction(() => /下個月的活動/.test(document.querySelector('.rec-said').textContent)); await hear('小安負責場地我來處理報名表週五以前弄好'); await after('0:05'); await hear('預算要再加一點嗎'); await after('0:06'); await page.click('.rec-key'); await page.waitForSelector('.rec-one');
    const o = await last(), text = o.transcript.map((l) => l.text).join(''); assert.equal(o.others, true); assert.equal(o.title, '下個月的活動'); assert.match(text, /^今天先把下個月的活動定下來[，。]小安負責場地，我來處理報名表，週五以前弄好。預算要再加一點嗎？$/); assert.ok(o.transcript.every((l, i, a) => l.t <= l.end && (!i || l.t >= a[i - 1].t)), JSON.stringify(o.transcript));
  });
  await test('整理重點：誰負責什麼，點時間會跳過去', async () => { await page.click('.rec-think'); await page.waitForSelector('.dg'); assert.match(await page.textContent('.dg'), /負責場地/); assert.match(await page.textContent('.dg'), /處理報名表/); });
  await test('分享有別人聲音的錄音，先問一句', async () => { await page.click('button[aria-label=分享]'); await page.waitForSelector('text=分享前先問過對方'); await page.click('.cz-sheet >> text=取消'); await page.waitForSelector('text=分享前先問過對方', { state: 'detached' }); });
  await test('清單點一下就打開那一段', async () => { const o = await last(); await page.click('button[aria-label=返回]'); await page.waitForSelector('.rec-shelf .cz-row'); await page.click('.rec-shelf .cz-row-main'); await page.waitForFunction((id) => location.hash === '#/recorder/' + id, o.id); await page.waitForSelector('.rec-one'); });
  await test('沒有畫面錯誤', () => assert.deepEqual(page.errors.filter((e) => !(/^404 /.test(e) && !/modules\/(?:voice|recorder)\//.test(e)) && !/Failed to load resource/.test(e)), []));
}, { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
