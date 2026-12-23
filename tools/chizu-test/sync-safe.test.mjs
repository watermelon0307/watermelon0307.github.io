// 真的瀏覽器：私密的內容什麼時候才會離開這台裝置，以及密碼箱怎麼跟著備份、怎麼放回來。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { davServer, see, go, press, device, mine } from './sync-kit.mjs';

const dav = await davServer({ cors: true }); after(() => dav.close());

test('私密的內容：沒加密的地點一定不放；有加密又打開才放，密碼箱另外放一份密文', { timeout: 110000 }, () => withBrowser(async ({ open }) => {
  const page = await device(open, dav, 'phone', '手機');
  const got = await page.evaluate(async (conn) => {
    const S = await import('/chizu/modules/vault/safe.mjs'), K = await import('/chizu/sync/index.mjs'), { store } = await import('/chizu/core/store.mjs'), out = {}, run = async (id) => { const r = await K.syncPlace(id); if (!r.ok) throw new Error(r.error.message); return K.place(id).status.count; };
    await S.boot(); await S.create('主密碼要夠長一點'); await S.save({ type: 'login', title: '銀行', user: 'me', password: 'p@ss-機密' }); store.create('note', { title: '上鎖的日記', secret: true, blocks: [] }); store.create('health', { title: '血壓', type: 'bp' }); store.create('note', { title: '一般', blocks: [] });
    const a = (await K.addPlace({ connId: conn, dir: '沒加密', secret: true })).place.id; out.open = await run(a); await K.dropPlace(a);
    const b = (await K.addPlace({ connId: conn, dir: '有加密', pass: '冰箱裡有起司喔' })).place.id; out.shut = await run(b); await K.setPlace(b, { secret: true }); out.all = await run(b); const pack = await K.openPoint({ from: b, id: 'now', at: null }); out.hidden = pack.vaults.length === 1 && pack.vaults[0].device === '手機' && !pack.vaults[0].text.includes('銀行'); return out;
  }, page.conn);
  assert.deepEqual(got, { open: 1, shut: 1, all: 3, hidden: true }); const plain = dav.paths().filter((p) => p.includes('/沒加密/')); assert.ok(plain.length && !plain.some((p) => p.includes('密碼箱') || /血壓|上鎖的日記|銀行/.test(dav.nodes.get(p)?.toString('utf8') || '')));
  dav.reset(); await page.evaluate(() => import('/chizu/sync/index.mjs').then((K) => K.syncAll())); assert.equal(dav.count.put, 0, '沒有變就不重放');
  // 在「回到以前」放回密碼箱：主密碼不對要說清楚
  await go(page, '#/sync/restore'); await page.locator('.cz-row a').filter({ hasText: '最新的內容' }).click(); await see(page, '「手機」的密碼箱'); await press(page, '放回'); const put = async (word) => { await page.locator('.cz-sheet input').fill(word); await press(page, '放回密碼箱'); }; await put('亂打的密碼'); await see(page, '主密碼不對'); await put('主密碼要夠長一點'); await see(page, '密碼箱放回'); assert.deepEqual(mine(page), []);
}));
