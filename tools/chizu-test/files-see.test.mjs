// 請芝芝看圖：按了、看過要送幾張才送；寫回來的描述搜尋得到、改得了、刪得掉；鎖起來的不送、純本機不送、可以中途停、一次有上限。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles } from './files-kit.mjs';
import { fakeModel } from './notes-ai-kit.mjs';

const SEEN = JSON.stringify({ text: '紫色特效圍著一個短髮的角色，背景是夜空。', words: ['紫色特效', '角色', '夜空'] });
const put = (page, n, more = {}) => page.evaluate(async ([n, more]) => { const l = []; for (let i = 0; i < n; i++) l.push(await K.photo(`圖 ${i + 1}.jpg`, { seed: 60 + i, w: 200, h: 140, ...more })); const r = await K.D.addFiles(l); await K.wait(80); return r.ids; }, [n, more]);

test('一張圖：先問、取消就不送；看好存在圖上，搜尋說得出是圖片描述對到的，可以改、可以刪', () => withFiles(async (page) => {
  const model = await fakeModel(page), [a] = await put(page, 1); model.reply = SEEN; await page.evaluate((id) => K.go('#/files/all?f=' + id), a); const see = page.locator('.fx-d').getByRole('button', { name: '請芝芝看圖' }), ask = page.locator('.cz-ask');
  await see.click(); const said = await ask.innerText(); assert.match(said, /縮小後送到「假的服務」/); assert.match(said, /算在「假的服務」的帳上/); await ask.getByRole('button', { name: '取消' }).click(); await ask.waitFor({ state: 'detached' }); assert.equal(model.seen.length, 0, '沒有同意就不能送');
  await see.click(); await ask.getByRole('button', { name: '送出去看' }).click(); await page.locator('.fx-scene').getByText('紫色特效圍著').waitFor(); assert.equal(model.seen.length, 1); assert.match(JSON.stringify(model.seen[0]), /image/);
  const found = await page.evaluate(async (id) => { const { search } = await K.load('core/search.mjs'), { locate } = await K.load('core/search/gather.mjs'), oid = K.D.objOf(id), o = K.store.peek(oid); let l = []; await K.until(async () => (l = await search('紫色特效', { limit: 9 })).length); return { hit: l.some((x) => (x.id || x.obj?.id) === oid), place: locate(o, '紫色特效').place, scene: [o.scene.text, o.scene.words, o.tags || []], files: K.D.filterRows(K.D.allRows(), { q: '夜空' }).length, album: (await K.load('modules/album/find.mjs')).search('短髮').length }; }, a);
  assert.deepEqual(found, { hit: true, place: '圖片描述', scene: ['紫色特效圍著一個短髮的角色，背景是夜空。', ['紫色特效', '角色', '夜空'], []], files: 1, album: 1 });
  await page.locator('.fx-scene p').click(); await page.locator('.fx-scene textarea').fill('小雨的特效測試'); await page.locator('.fx-scene textarea').blur(); await page.waitForFunction((id) => K.D.rowOf(id).scene?.text === '小雨的特效測試', a); assert.deepEqual(await page.evaluate((id) => K.D.rowOf(id).scene.words, a), ['紫色特效', '角色', '夜空']);
  await page.getByRole('button', { name: '刪掉描述' }).click(); await page.waitForFunction((id) => !K.D.rowOf(id).scene, a); await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForFunction((id) => K.D.rowOf(id).scene?.text === '小雨的特效測試', a);
}));

test('好幾張：說清楚幾張、看過的和鎖起來的不送；工具做一樣的事；可以停、一次最多 20 張', () => withFiles(async (page) => {
  const model = await fakeModel(page); model.reply = SEEN; const ids = await put(page, 4);
  const r = await page.evaluate(async (ids) => {
    const { D, store } = K, S = await K.load('modules/files/see.mjs'), P = (await K.load('modules/files/tool-run.mjs')).previews, out = {}; store.create('note', { title: '私密', secret: true, blocks: [{ id: 'b_1', type: 'image', blobId: ids[0] }] }); await K.wait(100);
    out.may = ids.map((id) => S.mayShow(D.rowOf(id))); const p = await P.describe_image({ type: 'image' }, { source: 'user' }); out.preview = p.text; out.items = p.items.length; const t = await K.tool('describe_image', { type: 'image' }); await K.wait(80); out.told = t.message; out.has = ids.map((id) => !!D.rowOf(id).scene);
    out.locked = await K.tool('describe_image', { files: [ids[0]] }).then((x) => x.message || x.error, (e) => e.message);
    store.undoStep(store.lastUndo?.id ?? null); const c = new AbortController(), half = await S.describe(ids.slice(1).map(D.rowOf), { signal: c.signal, step: (i) => { if (i === 1) c.abort(); } }); out.half = [half.done.length, half.stopped]; return out;
  }, ids);
  assert.deepEqual(r.may, [false, true, true, true]); assert.match(r.preview, /送出 3 張圖給「假的服務」/); assert.match(r.preview, /有 1 張在鎖起來/); assert.equal(r.items, 3); assert.match(r.told, /看好 3 張/); assert.deepEqual(r.has, [false, true, true, true]); assert.match(r.locked, /不會送出去/); assert.deepEqual(r.half, [1, true]);
  const before = model.seen.length, more = await put(page, 22, { w: 60, h: 40 }), got = await page.evaluate(async (ids) => { const S = await K.load('modules/files/see.mjs'), r = await S.describe(ids.map(K.D.rowOf)); return [r.done.length, S.MOST]; }, more); assert.deepEqual(got, [20, 20]); assert.equal(model.seen.length - before, 20);
}));

test('沒有看得懂圖的模型、純本機模式：說清楚、給去設定的路，什麼都不送', () => withFiles(async (page) => {
  const [a] = await put(page, 1); await page.evaluate((id) => K.go('#/files/all?f=' + id), a); const see = page.locator('.fx-d').getByRole('button', { name: '請芝芝看圖' }), ask = page.locator('.cz-ask');
  await see.click(); assert.match(await ask.innerText(), /要先接上一個看得懂圖的模型/); await ask.getByRole('button', { name: '先不要' }).click(); await ask.waitFor({ state: 'detached' });
  const tool = await page.evaluate(() => K.tool('describe_image', { type: 'image' }).then((x) => [x.message, x.open])); assert.deepEqual(tool, ['要先接上一個看得懂圖的模型。', '#/agents/models']);
  const model = await fakeModel(page); model.reply = SEEN; await page.evaluate(() => set.set('ai.localOnly', true)); await see.click(); assert.match(await ask.innerText(), /純本機模式/); await ask.getByRole('button', { name: '看設定' }).click(); await page.waitForFunction(() => location.hash.startsWith('#/agents/models')); assert.equal(model.seen.length, 0);
}));
