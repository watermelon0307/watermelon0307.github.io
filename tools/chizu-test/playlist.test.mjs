// 歌單：歌名自己接上影音庫的檔案、放完一首接下一首（照歌單的順序）、換順序、拿掉、復原，說的和按的是同一份
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => {
  await new Promise((ready, no) => withBrowser(async (b) => {
    page = await b.open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    await page.evaluate(async () => {
      const [reg, { store }, { blobs }, pl] = await Promise.all(['core/registry', 'core/store', 'core/blobs', 'modules/collection/playlist'].map((p) => import(`/chizu/${p}.mjs`))); await reg.moreReady();
      // 一秒鐘的安靜聲音檔，才等得到「放完接下一首」
      const wav = (sec) => { const n = 8000 * sec, v = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) v.setUint8(44 + i, 128); return new Blob([v], { type: 'audio/wav' }); };
      for (const [title, author] of [['甲歌', '小安'], ['乙歌', '小安'], ['丙歌', '阿哲']]) store.create('media', { title, author, mediaType: 'audio', blobId: await blobs.put(wav(1)), duration: 1 });
      const run = async (name, args) => { let seen = null; const r = await reg.runTool(name, args, { source: 'chizu', confirm: async (x) => { seen = x.preview; return true; } }); return { ...r, seen }; };
      window.T = { store, pl, run, songs: () => pl.playlists()[0].songs.map((s) => s.title), now: async () => { const d = await import('/chizu/modules/media/deck.mjs'); return store.peek(d.nowId.peek())?.title || null; } };
    }); ready(); await closed;
  }).catch(no));
});
after(() => finish());
const run = (fn, arg) => page.evaluate(fn, arg);

test('說一句做一份歌單：有檔案的自己接上、補演出者，沒有的先留著名字', async () => {
  const r = await run(async () => { const { message } = await T.run('make_playlist', { title: '讀書用', songs: ['丙歌', '還沒有的歌', '甲歌'] }), x = T.pl.playlists()[0]; return { message, list: T.pl.songsOf(x).map((s) => [s.title, s.artist, !!s.file]), text: T.pl.lengthText(T.pl.songsOf(x)) }; });
  assert.match(r.message, /「讀書用」做好了/); assert.deepEqual(r.list, [['丙歌', '阿哲', true], ['還沒有的歌', '', false], ['甲歌', '小安', true]]); assert.equal(r.text, '3 首・2 首可以放');
});
test('再說一次同樣的歌不會重複；同一個名稱就是同一份', async () => {
  const r = await run(async () => { const a = await T.run('make_playlist', { title: '讀書用', songs: ['甲歌', '乙歌'] }); return { a: a.message, n: T.pl.playlists().length, songs: T.songs() }; });
  assert.equal(r.n, 1); assert.deepEqual(r.songs, ['丙歌', '還沒有的歌', '甲歌', '乙歌']); assert.match(r.a, /乙歌/);
});
test('按「播放」從第一首放，放完照歌單的順序接下一首，跳過沒有檔案的', async () => {
  await run(() => { location.hash = '#/collection/playlist/' + T.pl.playlists()[0].id; }); await page.waitForSelector('.cl-song'); await page.locator('.cl-hero-a button', { hasText: '播放' }).click();
  await page.waitForFunction(async () => (await T.now()) === '丙歌'); await page.waitForFunction(async () => (await T.now()) === '甲歌', null, { timeout: 12000 }); await page.waitForFunction(async () => (await T.now()) === '乙歌', null, { timeout: 12000 });
});
test('⋯ 往上移、拿掉，復原就回來', async () => {
  const menu = async (name, item) => { await page.locator('.cl-song', { hasText: name }).locator('button').last().click(); await page.locator('[role^=menuitem]', { hasText: item }).first().click(); };
  await menu('乙歌', '往上移'); await page.waitForFunction(() => T.songs().join() === '丙歌,還沒有的歌,乙歌,甲歌'); await menu('還沒有的歌', '從歌單拿掉'); await page.waitForFunction(() => T.songs().length === 3); await run(() => T.store.undo()); assert.equal((await run(() => T.songs())).length, 4);
});
test('說的也改得到：拿掉、移到第一首、改名，先給看再改；檔案不會被刪掉', async () => {
  const r = await run(async () => { const a = await T.run('edit_playlist', { playlist: '讀書', remove: ['還沒有的歌'], move: '甲歌', to: 1, rename: '晚上聽的' }); return { seen: JSON.stringify(a.seen), message: a.message, songs: T.songs(), title: T.pl.playlists()[0].title, files: T.store.all('media').length }; });
  assert.ok(r.seen.includes('還沒有的歌')); assert.deepEqual([r.songs, r.title, r.files], [['甲歌', '丙歌', '乙歌'], '晚上聽的', 3]); assert.match(r.message, /晚上聽的/);
});
test('刪掉歌單進垃圾桶，影音庫的檔案都還在，放回來歌也在', async () => {
  const r = await run(async () => { const id = T.pl.playlists()[0].id; await T.run('remove_from_collection', { title: '晚上聽的', kind: 'playlist' }); const gone = !!T.store.peek(id).deletedAt; T.store.restore(id); return [gone, T.store.all('media').length, T.songs()]; });
  assert.deepEqual(r, [true, 3, ['甲歌', '丙歌', '乙歌']]); assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
});
