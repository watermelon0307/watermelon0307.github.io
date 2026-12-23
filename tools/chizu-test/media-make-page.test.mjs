// 做成檔案的頁面：選一段、按一下就做好；即時錄製可以中途停。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withMedia } from './media-kit.mjs';

test('做成檔案的頁面', { timeout: 240000 }, async (t) => withMedia(async (page) => {
  await page.evaluate(async () => { const f = await M.film(4); M.f = { blob: f, name: f.name, mime: f.type }; M.o = { title: '測試影片', mediaType: 'video' }; const { JOBS } = await M.load('media/outputs.mjs'), { knowLength } = await M.load('media/engine/video.mjs'); M.make = async (kind, more = {}) => JOBS[kind].run({ o: M.o, f: M.f, from: 0, to: 4, opt: {}, onProgress() {}, ...more }); M.length = (b) => new Promise((ok, no) => { const v = document.createElement('video'); v.muted = true; v.onloadedmetadata = () => knowLength(v).then(ok, no); v.onerror = () => no(new Error('打不開')); v.src = URL.createObjectURL(b); }); });
  await t.test('重新錄製可以停，停下來不留半成品', async () => { const r = await page.evaluate(async () => { const { soundGate } = await M.load('media/engine/record.mjs'), stop = new AbortController(), t = Date.now(); setTimeout(() => stop.abort(), 700); return M.make('small', { gate: soundGate(), signal: stop.signal, opt: { width: 160 } }).then(() => '做完了', (e) => e.name + (Date.now() - t < 4000)); }); assert.equal(r, 'AbortErrortrue'); });
  await t.test('頁面上選範圍、按一下就做好', async () => { await page.evaluate(async () => { const { id } = await M.D.addFile(M.f.blob); await M.wait(() => M.store.peek(id).cover); M.go(`#/media/${id}/make`); }); await page.waitForSelector('.mda-span-bar b'); await page.focus('.mda-span-bar b[data-h=a]'); for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight'); assert.match(await page.textContent('.mda-span-act button:first-child'), /0:01\.0/); await page.click('.mda-make-in > .cz-btn.is-primary'); await page.waitForSelector('.mda-out video'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('.mda-out .cz-btn')]); assert.match(d.suggestedFilename(), /\.webm$/); });
  assert.deepEqual(page.errors, []);
}));
