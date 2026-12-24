// 影音的剪輯工具：用說的 → 問「要做嗎」時寫得出是哪一個檔 → 真的做出新的一份，原本的一個位元組都沒動
import test from 'node:test';
import assert from 'node:assert/strict';
import { withMedia } from './media-kit.mjs';

/** 說一句 → 選到的工具、確認卡上的字、做出來的東西。answer 是工具反問時的回答 */
const say = (page, text, answer) => page.evaluate(async ({ text, answer }) => {
  const [{ plan, readAnswer }, { runTool }] = await Promise.all([import('/chizu/ai/rules.mjs'), import('/chizu/core/registry.mjs')]), p = (await plan(text))[0]; if (!p) return { tool: null };
  const args = structuredClone(p.args), asked = (p.ask || []).map((q) => q.text); for (const q of p.ask || []) { const v = await readAnswer(q, answer); args[q.field] = v; q.apply?.(args, v); }
  let card = ''; const r = await runTool(p.tool.name, args, { source: 'ai', said: true, confirm: async (x) => { card = typeof x.preview === 'string' ? x.preview : JSON.stringify(x.preview); return true; } }).catch((e) => ({ error: e.message }));
  return { tool: p.tool.name, asked, card, error: r.error, message: r.message, made: (r.ids || []).map((id) => { const o = M.store.peek(id); return { id, kind: o.kind, title: o.title, type: o.mediaType || '', mime: o.mime || '', seconds: o.duration }; }) };
}, { text, answer });
/** 四秒安靜的 FLAC：瀏覽器播得動，但不能照位元組直接剪 */
const FLAC = 'ZkxhQ4AAACJAAEAAAAALAAANAfQA8AAAfQDPfPmXhR+6DtuwUkhBzje9//jkCABHAAAA5kr/+HQIATz/CAAAAEL8';
const whole = (page, id) => page.evaluate(async (id) => { const o = M.store.peek(id), { fileOf } = await M.load('media/data.mjs'), b = new Uint8Array(await (await fileOf(o)).blob.arrayBuffer()); let h = 0; for (const x of b) h = (h * 31 + x) >>> 0; return [o.title, o.duration, b.length, h].join('|'); }, id);

test('影音的剪輯工具', { timeout: 230000 }, async (t) => {
  await withMedia(async (page) => {
    const tape = await page.evaluate(async () => { await (await import('/chizu/core/registry.mjs')).moreReady(); const { id } = await M.D.addFile(await M.sound(6, [[1, 3]])); await M.wait(() => M.store.peek(id).duration); return id; }), tape0 = await whole(page, tape);
    await t.test('一支影片都沒有：照實說，不拿錄音來頂替', async () => { const r = await say(page, '把影片壓小一點'); assert.equal(r.tool, 'compress_video'); assert.equal(r.card, '', '做不了的事不用先問要不要做'); assert.match(r.error, /還沒有影片/); const c = await say(page, '剪掉影片最後五秒'); assert.match(c.error, /還沒有影片/); });
    await t.test('錄音：降噪、去頭尾、切開、轉檔都是新的一份', async () => {
      const a = await say(page, '幫這段錄音降噪'); assert.equal(a.tool, 'clean_audio'); assert.match(a.card, /測試錄音.*底噪減掉.*原本的不動/); assert.equal(a.made[0].type, 'audio'); assert.notEqual(a.made[0].id, tape);
      const b = await say(page, '去掉「測試錄音」前後的空白'); assert.equal(b.tool, 'clean_audio'); assert.ok(b.made[0].seconds > 1.5 && b.made[0].seconds < 3.2, JSON.stringify(b));
      const c = await say(page, '把測試錄音切成兩段', '2:00'); assert.equal(c.tool, 'split_media'); assert.deepEqual(c.asked.length, 1); assert.match(c.error, /切在 2:00 就只剩一段/);
      const d = await say(page, '把測試錄音從 0:02 切開'); assert.equal(d.made.length, 2, JSON.stringify(d)); assert.ok(Math.abs(d.made[0].seconds - 2) < 0.3 && Math.abs(d.made[1].seconds - 4) < 0.3, JSON.stringify(d.made));
      const e = await say(page, '把測試錄音轉成 wav'); assert.match(e.card, /本來就是 WAV/); assert.equal(e.made.length, 0); const f = await say(page, '把測試錄音轉成 webm'); assert.equal(f.tool, 'convert_audio'); assert.equal(f.made[0].type, 'audio');
      const g = await say(page, '把測試錄音剪短', '0:01 到 0:03'); assert.equal(g.tool, 'cut_media'); assert.match(g.card, /留下 0:01 到 0:03/); assert.ok(Math.abs(g.made[0].seconds - 2) < 0.3, JSON.stringify(g)); const h = await say(page, '把測試錄音剪短', '隨便'); assert.match(h.error, /看不懂「隨便」/);
      assert.equal(await whole(page, tape), tape0, '原本的錄音被動到了');
    });
    const film = await page.evaluate(async () => { const { id } = await M.D.addFile(await M.film(4)); await M.wait(() => M.store.peek(id).duration > 3); M.go('#/media/' + id); await M.wait(() => document.querySelector('video')); return id; }), film0 = await whole(page, film);
    await t.test('影片：取出聲音、剪頭、動圖、抽畫面', async () => {
      const a = await say(page, '把這段影片的聲音取出來'); assert.equal(a.tool, 'extract_audio'); assert.match(a.card, /測試影片.*聲音取出來，音質不變/); assert.equal(a.made[0].type, 'audio'); assert.ok(a.made[0].seconds > 3, JSON.stringify(a));
      const b = await say(page, '剪掉前 2 秒'); assert.equal(b.tool, 'cut_media'); assert.match(b.card, /「測試影片」（0:0[34]）留下 0:02 到/); assert.equal(b.made[0].type, 'video', JSON.stringify(b));
      const c = await say(page, '把影片前兩秒做成動圖'); assert.equal(c.tool, 'make_gif'); assert.match(c.card, /0:00 到 0:02做成動圖/); assert.match(c.made[0].mime, /gif/, JSON.stringify(c));
      const d = await say(page, '把影片每一秒抽一張圖'); assert.equal(d.tool, 'export_frames'); assert.match(d.made[0].title, /\.zip$/); const e = await say(page, '把影片排成一張參考頁'); assert.match(e.made[0].mime, /png/, JSON.stringify(e));
    });
    await t.test('影片切成兩段：第二段如果往前對齊了，要說出來', async () => {
      const r = await say(page, '把影片從中間切開'), late = r.made[1].seconds - 2 > 0.5; assert.equal(r.tool, 'split_media'); assert.equal(r.made.length, 2, JSON.stringify(r)); assert.ok(r.made.every((x) => x.type === 'video')); assert.equal(/第二份的開頭往前多了/.test(r.message), late, JSON.stringify(r));
    });
    await t.test('不能直接剪的聲音格式（FLAC）：解開再存，一樣剪得出來', async () => {
      const r = await page.evaluate(async (b64) => {
        const { runTool } = await import('/chizu/core/registry.mjs'), { id } = await M.D.addFile(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], '安靜.flac', { type: 'audio/flac' })); await M.wait(() => M.store.peek(id).duration);
        const r = await runTool('cut_media', { media: id, from: '0:01', to: '0:03' }, { source: 'user' }), o = M.store.peek(r.ids[0]), got = [o.title, o.mime, Math.round(o.duration)]; M.store.undoStep(r.undoId); M.store.remove?.(id); return got;
      }, FLAC);
      assert.deepEqual(r, ['安靜（0:01 到 0:03）', 'audio/wav', 2]);
    });
    await t.test('壓小影片：做出新的一支', async () => { const r = await say(page, '把影片壓小一點'); assert.match(r.card, /重新錄成比較小的影片/); assert.equal(r.made[0]?.type, 'video', JSON.stringify(r)); assert.ok(r.made[0].seconds > 3, JSON.stringify(r.made)); });
    await t.test('原本的影片沒有被動到；按復原，做出來的那一份會不見', async () => {
      assert.equal(await whole(page, film), film0); const [before, after] = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), n = () => M.store.all('media').length, r = await runTool('extract_audio', {}, { source: 'ai', confirm: async () => true }), a = n(); M.store.undoStep(r.undoId); return [a, n()]; }); assert.equal(after, before - 1);
    });
    await t.test('在今日的框說也一樣：先寫出是哪一個檔，按「先不要」就什麼都沒做', async () => {
      const count = () => page.evaluate(() => M.store.all('media').length), n = await count(); await page.evaluate(() => M.go('#/today')); const box = page.getByLabel('告訴芝芝你想記下什麼'); await box.waitFor(); await box.fill('把測試錄音的雜音去掉'); await box.press('Enter');
      await page.getByText('把「測試錄音」（0:06）一直都在的底噪減掉').waitFor({ timeout: 15000 }); assert.equal(await count(), n, '還沒按就先做了'); await page.getByRole('button', { name: '先不要' }).last().click(); await page.waitForTimeout(500); assert.equal(await count(), n);
    });
    await t.test('手機上處理完聲音：檔名和說明用整個寬度，按鈕按得到', async () => {
      await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate((id) => M.go(`#/media/${id}/make`), tape); await page.waitForSelector('.mda-make'); await page.getByText('降噪', { exact: true }).first().click(); await page.locator('.mda-make .is-primary').last().click(); await page.waitForSelector('.mda-out audio', { timeout: 20000 });
      const w = await page.evaluate(() => { const box = document.querySelector('.mda-out').getBoundingClientRect(), text = document.querySelector('.mda-out audio + div').getBoundingClientRect(), name = document.querySelector('.mda-out b'); return { part: text.width / box.width, lines: name.getClientRects().length && Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)), out: document.documentElement.scrollWidth - innerWidth }; });
      assert.ok(w.part > 0.95, JSON.stringify(w)); assert.ok(w.lines <= 2, JSON.stringify(w)); assert.ok(w.out <= 0);
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
