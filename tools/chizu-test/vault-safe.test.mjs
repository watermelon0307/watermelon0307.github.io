// 密碼箱的存取層：真的寫進瀏覽器的資料庫，再把資料庫整個翻過來找有沒有明文。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 同一個工作目錄有別的模組正在改，只看跟密碼箱有關的錯誤
const mine = (page) => page.errors.filter((e) => /vault|idcards/.test(e) || !/404|Failed to load|沒有載入/.test(e));
const PASS = '起司-maple-otter-27', WORDS = ['起司銀行', 'mei@example.com', 'S3cret-Pa55', 'cheesebank', 'A123456789', '王小美', '家裡鑰匙在花盆', 'JBSWY3DPEHPK3PXP', 'photo-marker-9527', PASS];
// 把 IndexedDB 每一格、localStorage、sessionStorage、Cache 都攤成文字來找；二進位用 UTF-8 與 UTF-16 各看一次
const leaks = (page, words) => page.evaluate(async (list) => {
  const found = [], seen = (where, text) => { for (const w of list) if (text.includes(w)) found.push(`${where}：${w}`); };
  const walk = (where, v) => { if (typeof v === 'string') return seen(where, v); if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) { const b = new Uint8Array(v.buffer || v, v.byteOffset || 0, v.byteLength); seen(where, new TextDecoder().decode(b)); if (b.length % 2 === 0) seen(where, new TextDecoder('utf-16le').decode(b)); return; } if (v && typeof v === 'object' && !(v instanceof CryptoKey) && !(v instanceof Blob)) for (const [k, x] of Object.entries(v)) { seen(where, k); walk(where, x); } };
  for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) { seen('storage', s.key(i)); seen('storage', s.getItem(s.key(i))); }
  for (const { name } of await indexedDB.databases()) { const db = await new Promise((ok) => { indexedDB.open(name).onsuccess = (e) => ok(e.target.result); });
    for (const st of db.objectStoreNames) await new Promise((ok) => { db.transaction(st).objectStore(st).openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return ok(); walk(st, c.key); walk(st, c.value); c.continue(); }; }); db.close(); }
  for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) seen('cache', q.url);
  return found;
}, words);
const setup = (page) => page.evaluate(async (pass) => {
  window.S = await import('/chizu/modules/vault/safe.mjs'); window.IO = await import('/chizu/modules/vault/io.mjs'); window.DB = (await import('/chizu/core/db.mjs')).db; window.K = await import('/chizu/modules/vault/kinds.mjs'); window.SET = (await import('/chizu/core/settings.mjs')).settings;
  await S.boot(); window.count = async () => (await DB.keys('kv')).filter((k) => String(k).startsWith('vault.r.')).length; window.code = S.state.value === 'none' ? await S.create(pass) : '';
}, PASS);
const fails = (page, fn, arg) => page.evaluate(`(${fn})(${JSON.stringify(arg ?? null)}).then(() => 'ok', (e) => e.code || e.message)`);

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await setup(page);
  await test('存進去的東西，資料庫裡一個字都找不到；多一筆也看不出來', async () => {
    const [before, after, state] = await page.evaluate(async () => {
      const a = await count(), photo = new Blob([new TextEncoder().encode('photo-marker-9527'.repeat(5000))], { type: 'image/jpeg' });
      window.bank = await S.save({ ...K.fresh('login', { user: 'mei@example.com', pass: 'S3cret-Pa55', url: 'https://cheesebank.tw', otp: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP' }), title: '起司銀行', tags: ['起司銀行'] });
      window.nid = await S.save({ ...K.fresh('id', { kind: 'passport', name: '王小美', number: 'A123456789', until: '2027-02-01' }) }, { photos: { front: photo } });
      await S.save({ ...K.fresh('note', { body: '家裡鑰匙在花盆' }) }); return [a, await count(), S.state.value];
    });
    assert.deepEqual([before, after, state], [32, 32, 'open']); assert.deepEqual(await leaks(page, WORDS), []);
  });
  await test('鎖上後記憶體清空；錯的主密碼打不開，對的和復原碼打得開', async () => {
    assert.deepEqual(await page.evaluate(() => { S.lock(); return [S.state.value, S.all.value.length]; }), ['locked', 0]); assert.equal(await fails(page, () => S.save(K.fresh('login'))), 'locked');
    assert.equal(await fails(page, () => S.unlock({ password: '亂猜' })), 'wrong'); assert.equal(await page.evaluate(() => S.state.value), 'locked');
    const seen = await page.evaluate(async (pass) => { await S.unlock({ password: pass }); const it = S.find(bank.id), blob = await S.photoBlob(S.find(nid.id).photos.front); S.lock(); await S.unlock({ code }); return [it.f.pass, it.title, (await blob.text()).slice(0, 17), S.live.value.length]; }, PASS);
    assert.deepEqual(seen, ['S3cret-Pa55', '起司銀行', 'photo-marker-9527', 3]);
  });
  await test('錯五次要等；等待時連對的也不收', async () => {
    const out = await page.evaluate(async (pass) => { S.lock(); const r = []; for (let i = 0; i < 6; i++) r.push(await S.unlock({ password: 'x' + i }).catch((e) => e.code)); r.push(await S.unlock({ password: pass }).catch((e) => e.message)); await DB.kvSet('vault.tries', { n: 0, until: 0 }); S.wait.value = 0; await S.unlock({ password: pass }); return r; }, PASS);
    assert.deepEqual(out.slice(0, 6), ['wrong', 'wrong', 'wrong', 'wrong', 'wrong', 'wait']); assert.match(out[6], /錯太多次了，過 (29|30) 秒再試/);
  });
  await test('資料庫裡改掉一個位元：那一筆拒絕、照實說，其他的不受影響，也不會偷偷刪掉', async () => {
    const out = await page.evaluate(async (pass) => {
      S.lock(); const k = 'vault.r.' + bank.id, good = await DB.kvGet(k), box = good.box.slice(); box[100] ^= 4; await DB.kvSet(k, { iv: good.iv, box }); await S.unlock({ password: pass }); const r = [S.damaged.value, S.live.value.length, !!S.find(bank.id)];
      await S.save({ ...K.fresh('note', { body: '新的' }) }); r.push((await DB.kvGet(k)).box[100] === box[100]); S.lock(); await DB.kvSet(k, good); await S.unlock({ password: pass }); return [...r, S.damaged.value, S.find(bank.id).title];
    }, PASS);
    assert.deepEqual(out, [1, 2, false, true, 0, '起司銀行']);
  });
  await test('改主密碼：每一筆原封不動，舊的失效；用復原碼可以換新的主密碼', async () => {
    const out = await page.evaluate(async (pass) => {
      const k = 'vault.r.' + bank.id, was = String((await DB.kvGet(k)).iv); const r = [await S.changePassword({ password: '不對' }, 'x').catch((e) => e.code)]; await S.changePassword({ password: pass }, '新的主密碼 river'); r.push(String((await DB.kvGet(k)).iv) === was); S.lock();
      r.push(await S.unlock({ password: pass }).catch((e) => e.code)); await S.unlock({ password: '新的主密碼 river' }); r.push(S.live.value.length); S.lock(); const next = await S.recover(code, pass); r.push(next !== code, S.state.value); S.lock(); r.push(await S.unlock({ code }).catch((e) => e.code)); await S.unlock({ password: pass }); return r;
    }, PASS);
    assert.deepEqual(out, ['wrong', true, 'wrong', 4, true, 'open', 'wrong']);
  });
  await test('換密碼會留舊的；刪除可以救回來，永久刪除連照片一起不見', async () => {
    const out = await page.evaluate(async () => {
      await S.save({ ...S.find(bank.id), f: { ...S.find(bank.id).f, pass: 'N3w-one' } }); const r = [S.find(bank.id).past.map((p) => p.pass).join()]; await S.remove(nid.id); r.push(S.live.value.some((x) => x.id === nid.id)); await S.restore(nid.id); r.push(S.live.value.some((x) => x.id === nid.id)); const parts = async () => (await DB.keys('kv')).filter((k) => String(k).startsWith('vault.p.')).length; r.push(await parts()); await S.purge([nid.id]); return [...r, await parts(), await count()];
    });
    assert.deepEqual(out, ['S3cret-Pa55', false, true, 2, 0, 32]);
  });
  await test('自動上鎖：沒有動作、放在背景太久；沒存完的先加密留著', async () => {
    const out = await page.evaluate(async (pass) => {
      const real = Date.now.bind(Date), nap = (ms) => new Promise((r) => setTimeout(r, ms)), r = []; S.beforeLock(() => ({ route: '#/vault/new', form: { title: '起司銀行 2', f: { pass: 'S3cret-Pa55' }, photos: {} }, photos: { front: new Blob(['photo-marker-9527']) } }));
      Date.now = () => real() + 5 * 60000 + 1; await nap(3300); r.push(S.state.value, S.why.value); Date.now = real; await nap(300); return r;
    }, PASS);
    assert.deepEqual(out, ['locked', '5 分鐘沒有動作，先鎖起來了']); assert.deepEqual(await leaks(page, WORDS), []);
    const again = await page.evaluate(async (pass) => {
      const real = Date.now.bind(Date), r = []; await S.unlock({ password: pass }); const d = S.draft.value, back = await S.takeDraft(d); r.push(d.route, back.form.title, await back.photos.front.text(), S.draft.value, S.live.value.length);
      let hide = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hide }); document.dispatchEvent(new Event('visibilitychange')); Date.now = () => real() + 2 * 60000 + 1; hide = false; document.dispatchEvent(new Event('visibilitychange')); r.push(S.state.value, S.why.value); Date.now = real; delete document.hidden; return r;
    }, PASS);
    assert.deepEqual(again, ['#/vault/new', '起司銀行 2', 'photo-marker-9527', null, 3, 'locked', '離開 2 分鐘，先鎖起來了']);
  });
  await test('匯出加密檔：檔案裡沒有明文，另一台裝置用主密碼還原；再併一次不會重複', async () => {
    const text = await page.evaluate(async (pass) => { await S.unlock({ password: pass }); await S.save({ ...K.fresh('id', { name: '王小美' }), title: '護照' }, { photos: { back: new Blob(['photo-marker-9527'], { type: 'image/png' }) } }); return IO.vaultCopy(); }, PASS);
    for (const w of WORDS) assert.ok(!text.includes(w), w);
    const other = await open({ size: 'desktop', path: '/chizu/#/today' }); const out = await other.evaluate(async ([copy, pass]) => {
      const S = await import('/chizu/modules/vault/safe.mjs'), IO = await import('/chizu/modules/vault/io.mjs'); await S.boot(); const r = [await IO.restoreVault(copy, { password: 'x' }).catch((e) => e.code)]; r.push(await IO.restoreVault(copy, { password: pass }), S.live.value.length, S.live.value.find((x) => x.title === '護照').id);
      const gone = S.live.value.find((x) => x.type === 'login'); await S.purge([gone.id]); r.push(await IO.restoreVault(copy, { password: pass }), await (await S.photoBlob(S.live.value.find((x) => x.title === '護照').photos.back)).text(), await IO.restoreVault('{"a":1}', {}).catch((e) => e.message)); return r;
    }, [text, PASS]);
    assert.equal(out[0], 'wrong'); assert.deepEqual([out[1].added, out[2], out[4].added, out[4].same], [4, 4, 1, 3]); assert.equal(out[5], 'photo-marker-9527'); assert.match(out[6], /不是密碼箱匯出的加密檔/); assert.deepEqual(mine(other), []);
  });
  await test('證件到期：鎖著也算得出來，記的只有日期和亂數編號', async () => {
    const out = await page.evaluate(async () => { const it = await S.save({ ...K.fresh('id', { kind: 'passport', name: '王小美', until: '2027-05-01' }) }); await new Promise((r) => setTimeout(r, 200)); S.lock(); return [await S.readDue(), it.id]; });
    assert.deepEqual(out[0], [{ id: out[1], until: '2027-05-01', lead: 180 }]);
  });
  assert.deepEqual(mine(page), []);
});
