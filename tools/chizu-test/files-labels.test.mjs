// 檔案的用途與狀態：詳細頁、標籤面板、左邊清單、搜尋、自動資料夾、工具、選項增減改名；用說的改名會照檔名順序編號。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles } from './files-kit.mjs';

const put = (page, names) => page.evaluate(async (names) => { const l = []; for (const n of names) l.push(/\.(jpg|png)$/.test(n) ? await K.photo(n, { seed: [...n].reduce((s, c) => s * 7 + c.charCodeAt(0), 1) % 9973, w: 300, h: 200, type: /png$/.test(n) ? 'image/png' : 'image/jpeg' }) : K.text(n, '內容 ' + n)); const r = await K.D.addFiles(l); await K.wait(80); return r.ids; }, names);
const row = (page, id) => page.evaluate((id) => { const r = K.D.rowOf(id); return { name: r.name, use: r.use, state: r.state, tags: r.tags }; }, id);

test('詳細頁點一下就標好；左邊多一區、搜尋找得到、自動資料夾認得', () => withFiles(async (page) => {
  const [a, b] = await put(page, ['合約.txt', '海報.jpg']); await page.evaluate((id) => K.go('#/files/all?f=' + id), a);
  await page.locator('.fx-d').getByRole('group', { name: '狀態' }).getByRole('button', { name: '待處理', exact: true }).click(); await page.locator('.fx-d').getByRole('group', { name: '用途' }).getByRole('button', { name: '憑證', exact: true }).click();
  await page.waitForFunction((id) => K.D.rowOf(id).use === '憑證', a); assert.deepEqual(await row(page, a), { name: '合約.txt', use: '憑證', state: '待處理', tags: [] });
  const kept = await page.evaluate((id) => { const o = K.store.peek(K.D.objOf(id)); return [o.fileUse, o.fileState, o.tags || []]; }, a); assert.deepEqual(kept, ['憑證', '待處理', []], '存在自己的欄位，不混在標籤裡');
  await page.locator('.fx-side').getByRole('button', { name: /^待處理/ }).click(); await page.waitForFunction(() => location.hash.startsWith('#/files/state/')); assert.deepEqual(await page.locator('.fx-row').count(), 1);
  const got = await page.evaluate(async ([a, b]) => { const { D, store } = K, { search } = await K.load('core/search.mjs'), box = D.newBox('等我處理的', { rule: { any: false, items: [{ f: 'state', op: 'is', v: '待處理' }] } }), hit = () => D.inBox(box).map((r) => r.name); await K.wait(400); const out = { q: D.filterRows(D.allRows(), { q: '待處理' }).map((r) => r.name), box: hit(), whole: (await search('待處理', { limit: 9 })).some((x) => (x.id || x.obj?.id) === D.objOf(a)) }; D.setLabel([b], 'state', '待處理'); await K.wait(80); out.after = hit().sort(); void store; return out; }, [a, b]);
  assert.deepEqual(got, { q: ['合約.txt'], box: ['合約.txt'], whole: true, after: ['合約.txt', '海報.jpg'].sort() });
  // 再點一次就拿掉
  await page.evaluate((id) => K.go('#/files/all?f=' + id), a); await page.locator('.fx-d').getByRole('group', { name: '狀態' }).getByRole('button', { name: '待處理', exact: true }).click(); await page.waitForFunction((id) => K.D.rowOf(id).state === '', a);
}));

test('標籤面板一次改好幾個；選項可以改名、拿掉，檔案跟著變，也都能復原', () => withFiles(async (page) => {
  const [a, b, c] = await put(page, ['一.txt', '二.txt', '三.txt']); await page.evaluate(async ([a, b]) => { K.D.setLabel([a], 'use', '參考'); await K.wait(60); (await K.load('modules/files/acts.mjs')).openTags([a, b]); }, [a, b]);
  const box = page.locator('.cz-form').last(); assert.equal(await box.getByRole('group', { name: '用途' }).locator('.is-on').count(), 0, '兩個不一樣就都不亮'); await box.getByRole('group', { name: '狀態' }).getByRole('button', { name: '進行中', exact: true }).click(); await page.getByRole('button', { name: '好了', exact: true }).click(); await page.waitForFunction((b) => K.D.rowOf(b).state === '進行中', b);
  assert.deepEqual([(await row(page, a)).use, (await row(page, b)).use, (await row(page, a)).state, (await row(page, c)).state], ['參考', '', '進行中', ''], '沒動到的用途不會被清掉');
  await page.evaluate(async () => (await K.load('modules/files/labels-view.mjs')).editOptions('state')); const opts = page.locator('.fx-opts').last(); await opts.getByText('進行中', { exact: true }).click(); await opts.locator('input.cz-edit-in').fill('正在畫'); await opts.locator('input.cz-edit-in').press('Enter');
  await page.waitForFunction((b) => K.D.rowOf(b).state === '正在畫', b); await opts.getByLabel('加一個狀態').fill('等回覆'); await opts.getByRole('button', { name: '加進去' }).click();
  const r = await page.evaluate(async ([a, b]) => { const L = await K.load('modules/files/labels.mjs'), out = { list: [...L.optionsOf('state')] }, undo = L.dropOption('state', '正在畫'); await K.wait(80); out.gone = [L.optionsOf('state').includes('正在畫'), K.D.rowOf(b).state]; K.store.undoStep(undo); await K.wait(80); out.back = [L.optionsOf('state').includes('正在畫'), K.D.rowOf(a).state, K.D.rowOf(b).state]; return out; }, [a, b]);
  assert.deepEqual(r, { list: ['待處理', '正在畫', '已完成', '已過期', '等回覆'], gone: [false, ''], back: [true, '正在畫', '正在畫'] });
}));

test('工具：只動選到的、先看得到會改成什麼、沒有的選項照實說', () => withFiles(async (page) => {
  await put(page, ['Screenshot_1.png', '海邊.jpg', '說明.txt']);
  const r = await page.evaluate(async () => {
    const { D } = K, P = (await K.load('modules/files/tool-run.mjs')).previews, on = () => D.allRows().filter((r) => r.state || r.use || r.tags.length).map((r) => [r.name, r.state, r.use, ...r.tags]).sort(), out = {};
    out.before = K.plain(await P.tag_files({ type: 'image', shots: true, state: '還沒處理' }, { source: 'user' })); await K.tool('tag_files', { type: 'image', shots: true, state: '還沒處理' }); await K.wait(80); out.one = on(); out.find = (await K.tool('find_files', { state: '待處理' })).data.map((x) => x.檔名);
    await K.tool('tag_files', { type: 'image', every: true, add: ['素材'] }); await K.wait(80); out.two = on(); out.again = (await K.tool('tag_files', { type: 'image', every: true, add: ['素材'] })).message; out.no = await K.tool('tag_files', { every: true, state: '送印中' }).then((x) => x.message || x.error, (e) => e.message); return out;
  });
  assert.deepEqual(r.before, [{ title: 'Screenshot_1.png', before: '沒有標籤', after: '待處理' }]); assert.deepEqual(r.one, [['Screenshot_1.png', '待處理', '']]); assert.deepEqual(r.find, ['Screenshot_1.png']);
  assert.deepEqual(r.two, [['Screenshot_1.png', '待處理', '', '素材'], ['海邊.jpg', '', '', '素材']]); assert.match(r.again, /沒有要改的/); assert.match(r.no, /沒有「送印中」.*待處理、進行中/);
}));

test('改名：同一秒放進來的照檔名編號；沒說改成什麼就打開批次改名', () => withFiles(async (page) => {
  // 時鐘停住再放，整批才會真的是同一個時間
  await page.evaluate(async () => { const Real = Date, stop = (t) => { const T = Real.parse(t); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }; }; const pic = (n, seed) => K.photo(n, { seed, w: 300, h: 200 }), old = [await pic('舊的.jpg', 1)], batch = [await pic('IMG_10.jpg', 2), await pic('IMG_1.jpg', 3), await pic('IMG_2.jpg', 4)]; try { stop('2026-01-02T03:04:05.000Z'); await K.D.addFiles(old); stop('2026-05-01T08:00:00.000Z'); await K.D.addFiles(batch); } finally { globalThis.Date = Real; } await K.wait(100); });
  const r = await page.evaluate(async () => { const A = await K.load('modules/files/asks.mjs'), P = (await K.load('modules/files/tool-run.mjs')).previews, see = async (a) => (await P.rename_files(a, { source: 'user' })).map((x) => `${x.before}→${x.after}`), said = A.renameAsk('把剛匯入的照片改名成 海邊 1、2、3', {}).args; return { said, near: await see(said), plan: await see({ type: 'image', pattern: '海邊 {編號}' }), from: await see({ query: 'IMG', pattern: '旅行{編號}', start: 9 }), one: await see({ files: ['舊的.jpg'], pattern: '封面' }) }; });
  assert.deepEqual(r.said, { type: 'image', newest: true, pattern: '海邊 {編號}', digits: 1 }); assert.deepEqual(r.near, ['IMG_1.jpg→海邊 1.jpg', 'IMG_2.jpg→海邊 2.jpg', 'IMG_10.jpg→海邊 3.jpg'], '只有最近那一批，照檔名順序'); assert.deepEqual(r.plan, ['舊的.jpg→海邊 01.jpg', 'IMG_1.jpg→海邊 02.jpg', 'IMG_2.jpg→海邊 03.jpg', 'IMG_10.jpg→海邊 04.jpg']); assert.deepEqual(r.from, ['IMG_1.jpg→旅行09.jpg', 'IMG_2.jpg→旅行10.jpg', 'IMG_10.jpg→旅行11.jpg']); assert.deepEqual(r.one, ['舊的.jpg→封面.jpg']);
  const said = await page.evaluate(() => K.tool('rename_files', { type: 'image' }).then((x) => x.message)); assert.match(said, /批次改名/); await page.getByRole('heading', { name: '改 4 個檔名' }).waitFor(); assert.equal(await page.evaluate(() => /do=/.test(location.hash)), false, '網址不留著，重新整理不會再跳出來');
}));
