// 專輯接著播、網站影片的播放頁、錄音錄影。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withMedia } from './media-kit.mjs';

test('專輯、連結、錄一段', { timeout: 60000 }, async (t) => withMedia(async (page) => {
  await t.test('同一張專輯收成一格，照順序播，一首放完接下一首', async () => {
    await page.evaluate(async () => { for (const [title, track] of [['第二首', 2], ['第一首', 1]]) { const { id } = await M.D.addFile(await M.sound(1.2, [[0, 1]], title + '.wav')); M.store.update(id, { album: '測試專輯', author: '某人', track }); } M.go('#/media'); });
    await page.waitForSelector('.mda-tile em.is-n'); assert.equal(await page.locator('.mda-tile').count(), 1); await page.click('.mda-tile'); await page.waitForSelector('.mda-album li'); assert.deepEqual(await page.locator('.mda-album li b').allTextContents(), ['第一首', '第二首']);
    await page.click('.mda-album-act .is-primary'); await page.waitForFunction(() => document.querySelector('.mda-album li.is-on b')?.textContent === '第二首', null, { timeout: 12000 }); await page.waitForSelector('.mda-mini'); assert.match(await page.textContent('.mda-mini a > span > b'), /第二首/); 
    await page.click('.mda-album li:nth-child(1) button'); await page.waitForSelector('.mda-mini'); assert.equal(await page.evaluate(async () => { const D = await M.load('media/deck.mjs'), id = D.nowId.peek(); M.store.remove(id); await M.wait(() => !D.nowId.peek()); return D.voice().el.paused; }), true, '刪掉正在播的，聲音要停'); assert.equal(await page.locator('.mda-mini').count(), 0);
  });
  await t.test('網站影片的播放頁打得開，按了才連到那個網站', async () => {
    const asked = []; await page.context().route(/youtube|ytimg|vimeo/, (r) => { asked.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }); });
    for (const [url, site] of [['https://youtu.be/aqz-KE-bpKQ', 'YouTube'], ['https://vimeo.com/76979871', 'Vimeo']]) { await page.evaluate(([url, site]) => { const { id } = M.D.addLink({ type: 'video', url, site, title: site + ' 影片', duration: 60 }); M.go('#/media/' + id); }, [url, site]); await page.waitForFunction((s) => document.querySelector('.mda-room h1')?.textContent.startsWith(s) && document.querySelector('.mda-poster'), site); }
    assert.equal(asked.length, 0); await page.click('.mda-poster'); await page.waitForSelector('.mda-stage iframe'); assert.match(await page.getAttribute('.mda-stage iframe', 'src'), /^https:\/\/player\.vimeo\.com\//); await page.click('.mda-tabs button:has-text("筆記")'); await page.waitForSelector('.mda-write textarea');
  });
  await t.test('錄一段：聲音和鏡頭都存成有長度的檔案，關掉視窗就放開裝置', async () => {
    const r = await page.evaluate(async () => { const { openLive } = await M.load('media/engine/record.mjs'), out = {}; for (const what of ['mic', 'cam']) { const l = await openLive(what); l.begin(); await new Promise((ok) => setTimeout(ok, 1500)); const x = await l.stop(), { id } = await M.D.addFile(new File([x.blob], `${what}.${x.ext}`, { type: x.blob.type })), o = M.store.peek(id); out[what] = { kind: o.mediaType, s: o.duration, off: l.stream.getTracks().every((t) => t.readyState === 'ended') }; } return out; });
    assert.equal(r.mic.kind, 'audio'); assert.equal(r.cam.kind, 'video'); for (const k of ['mic', 'cam']) { assert.ok(r[k].s > 0.8 && r[k].s < 4, `${k} ${r[k].s} 秒`); assert.ok(r[k].off, k + ' 沒有放開'); }
    await page.evaluate(async () => { M.go('#/media'); (await M.load('media/add.mjs')).recordSheet(); }); await page.click('.mda-rec button:has-text("鏡頭")'); await page.waitForFunction(() => document.querySelector('.mda-cam video')?.videoWidth > 0); await page.click('.mda-rec-dot button'); await page.waitForSelector('.mda-rec-dot.is-on'); await page.waitForTimeout(900); await page.click('.mda-rec-dot button'); await page.waitForFunction(() => /^#\/media\/./.test(location.hash)); assert.match(await page.textContent('.mda-room h1'), /^錄影/);
  });
  assert.deepEqual(page.errors.filter((e) => !/youtube|vimeo|net::|Failed to load/i.test(e)), []);
}));
