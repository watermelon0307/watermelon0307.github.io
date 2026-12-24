// 編輯器區塊：真的在瀏覽器裡打字、貼上、拖曳、復原。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const P = (content, more) => ({ type: 'paragraph', content, ...more });
// 8×6 的 PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGP4z8CAFTEMLgkA2bkv0bEPYm8AAAAASUVORK5CYII=';
const OBJ = Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 2 3\nf 1 2 4\nf 1 3 4\nf 2 3 4\n').toString('base64');

test('特殊區塊實際操作', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop' }), key = (k) => page.keyboard.press(k), wait = (ms) => page.waitForTimeout(ms), at = (s) => page.locator('#lab ' + s);
    const start = async (blocks, props) => { await page.evaluate(() => { document.querySelector('#lab')?.remove(); }); const ed = await lab(page, { blocks, props }); await page.waitForFunction(() => !document.querySelector('#lab .ed-unk')); await wait(120); return ed; };

    await t.test('貼上圖片：存成附件、記下原本的尺寸；說明、對齊、復原', async () => {
      const ed = await start([P('前面'), P('')]);
      await ed.caret(1, 0); await ed.paste({ files: [{ b64: PNG, name: 'a.png', type: 'image/png' }] }); await page.waitForFunction(() => window.lab.blocks.some((b) => b.type === 'image' && b.nw), null, { timeout: 8000 });
      const img = async () => (await ed.blocks()).find((b) => b.type === 'image'); assert.deepEqual([(await img()).nw, (await img()).nh, !!(await img()).blobId], [8, 6, true]);
      await wait(80); assert.ok(await at('.eb-image.is-sel').count(), '貼進來就選到，工具馬上能用'); await at('.eb-tl [aria-label="對齊"]').click(); await page.click('.cz-menu button:has-text("靠左")'); await wait(320); assert.equal((await img()).align, 'left');
      await key('Control+z'); await wait(60); assert.notEqual((await img()).align, 'left');
    });

    await t.test('表格：Tab 換格、Enter 往下、最後一格再長一列；貼上試算表；復原是一步一步的', async () => {
      const ed = await start([P('前'), { type: 'table', header: true, rows: [['名稱', '價格'], ['', '']] }, P('後')]), rows = async () => (await ed.blocks())[1].rows;
      await at('[data-r="1"][data-c="0"]').click(); await wait(60); await ed.type('ab'); await key('Tab'); await wait(60); await ed.type('12'); assert.deepEqual(await rows(), [['名稱', '價格'], ['ab', '12']]);
      await key('Tab'); await wait(80); await ed.type('c'); assert.deepEqual((await rows())[2], ['c', '']);
      await ed.paste({ 'text/plain': 'x\t1\ny\t2' }); await wait(80); assert.deepEqual((await rows()).slice(2), [['x', '1'], ['y', '2']]);
      await key('Control+z'); await wait(60); assert.deepEqual((await rows())[2], ['c', '']);
      await at('[data-r="0"][data-c="0"]').click(); await key('ArrowUp'); await wait(60); await ed.type('z'); assert.match((await ed.blocks())[0].content, /z/, '最上面再往上會離開表格');
    });

    await t.test('貼上網頁的表格變成表格區塊', async () => {
      const ed = await start([P('')]);
      await ed.caret(0, 0); await ed.paste({ 'text/html': '<table><tr><th>日期</th><th>花費</th></tr><tr><td>5/1</td><td><b>240</b></td></tr></table>', 'text/plain': '日期\t花費\n5/1\t240' }); await wait(150);
      const b = (await ed.blocks()).find((x) => x.type === 'table'); assert.deepEqual(b.rows, [['日期', '花費'], ['5/1', '**240**']]); assert.equal(b.header, true);
    });

    await t.test('程式碼：Tab 縮排、Enter 接著縮排、空的按退格變回一般文字', async () => {
      const ed = await start([{ type: 'code', lang: 'js', content: '' }, P('')]), code = async () => (await ed.blocks())[0];
      await at('.eb-ct').click(); await page.keyboard.insertText('if (a) {'); await key('Enter'); await page.keyboard.insertText('go()'); assert.equal((await code()).content, 'if (a) {\n  go()');
      await key('Shift+Tab'); assert.equal((await code()).content, 'if (a) {\ngo()'); await key('Control+z'); await wait(50); assert.notEqual((await code()).content, 'if (a) {\ngo()');
      const same = await page.evaluate(() => { const l = document.querySelector('#lab .eb-cl'), t = document.querySelector('#lab .eb-ct'), a = getComputedStyle(l), b = getComputedStyle(t); return ['fontFamily', 'fontSize', 'lineHeight', 'letterSpacing', 'paddingLeft', 'paddingTop', 'whiteSpace', 'tabSize'].filter((k) => a[k] !== b[k]); }); assert.deepEqual(same, [], '上色的字和打字的字要完全疊在一起');
      await key('Control+a'); await key('Backspace'); await key('Backspace'); await wait(60); assert.equal((await code()).type, 'paragraph');
    });

    await t.test('分欄：裡面是完整的編輯器，外面的復原也管得到', async () => {
      const ed = await start([P('前'), { type: 'columns', cols: [{ w: 50, blocks: [] }, { w: 50, blocks: [] }] }]), cols = async () => (await ed.blocks())[1].cols.map((c) => (c.blocks || []).map((b) => b.type + ':' + b.content).join('|'));
      await at('.eb-co-i').nth(0).locator('.ed-body').click(); await wait(60); await ed.type('- a'); await key('Enter'); await ed.type('b'); await at('.eb-co-i').nth(1).locator('.ed-body').click(); await wait(60); await ed.type('c'); await wait(60);
      assert.deepEqual(await cols(), ['bullet:a|bullet:b', 'paragraph:c']); await key('Control+z'); await wait(80); assert.equal((await cols())[1].replace('paragraph:', ''), '');
    });

    await t.test('同步區塊：改哪一邊，兩邊都變', async () => {
      const id = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); const { createBlock } = await import('/chizu/editor/registry.mjs'); return store.create('note', { title: '來源筆記', blocks: [createBlock('paragraph', { id: 'pp', content: '共用的一段' })] }).id; }); assert.ok(id);
      const ed = await start([P('前'), { type: 'synced', to: id, blockId: 'pp' }]), src = () => page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.get(id).blocks[0].content, id);
      assert.match(await ed.seen(), /共用的一段/); await at('.eb-synced .ed-txt').click(); await key('End'); await ed.type('x'); await wait(700); assert.equal(await src(), '共用的一段x');
      await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'); const o = store.get(id); store.update(id, { blocks: [{ ...o.blocks[0], content: '從那邊改的' }] }); }, id); await wait(200); assert.match(await ed.seen(), /從那邊改的/);
    });

    await t.test('手寫：畫一筆存一筆，橡皮擦只擦碰到的地方，復原一次一筆', async () => {
      const ed = await start([{ type: 'ink' }]), strokes = async () => (await ed.blocks())[0].strokes || [];
      await at('.eb-ink .cz-btn').click(); await wait(80); const r = await at('.eb-pad').boundingBox(), line = async (x1, y1, x2, y2) => { await page.mouse.move(r.x + x1, r.y + y1); await page.mouse.down(); await page.mouse.move(r.x + x2, r.y + y2, { steps: 12 }); await page.mouse.up(); await wait(40); };
      await line(60, 80, 400, 80); await line(60, 140, 400, 150); assert.equal((await strokes()).length, 2); await key('Control+z'); await wait(50); assert.equal((await strokes()).length, 1);
      await at('[aria-label="橡皮擦"]').click(); await line(230, 50, 230, 110); assert.equal((await strokes()).length, 2, '中間擦斷成兩段');
    });

    await t.test('3D 模型：OBJ 放進來真的畫得出東西', async () => {
      const ed = await start([P('')]);
      await page.evaluate(async (b64) => { const { blobs } = await import('/chizu/core/blobs.mjs'); const id = await blobs.put(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'a.obj')); window.lab.ref.current.insert([window.lab.reg.createBlock('model3d', { blobId: id, name: 'a.obj', ext: 'obj', h: 240 })]); }, OBJ);
      await page.waitForFunction(() => window.lab.blocks.some((b) => b.type === 'model3d' && b.poster), null, { timeout: 15000 });
      const ink = await page.evaluate(async () => { const { blobs } = await import('/chizu/core/blobs.mjs'); const b = window.lab.blocks.find((x) => x.type === 'model3d'), img = await createImageBitmap(await blobs.blob(b.poster)), c = new OffscreenCanvas(img.width, img.height).getContext('2d'); c.drawImage(img, 0, 0); const d = c.getImageData(0, 0, img.width, img.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n / (d.length / 4); }); assert.ok(ink > 0.02, '畫面上有模型：' + ink); assert.ok(ed);
    });

    await t.test('按鈕執行工具、投票計票、沒有模型的 AI 摘要用原文', async () => {
      const ed = await start([P('五月三日之前要把機票訂好，預算兩萬五千元。飯店還沒決定，先看淺草附近。'), P('網卡記得買七天的版本。行李限重二十三公斤，不要帶太多書。'), P('最後一天下午四點的飛機，中午前要離開市區。'), { type: 'poll', question: '去哪', options: [{ text: '山', votes: 0 }, { text: '海', votes: 0 }] }, { type: 'ai', mode: 'summary' }, { type: 'button', label: '加網卡', action: { tool: 'create_task', args: { title: '買網卡 {今天}' } } }]);
      await at('.eb-btn .cz-btn').click(); const made = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('task').map((t) => t.title)); for (let i = 0; i < 20 && !(await made()).length; i++) await wait(100); assert.match((await made())[0] || '', /^買網卡 \d{4}-\d\d-\d\d$/);
      await at('.eb-poll-b').nth(1).click(); await at('.eb-poll-b').nth(1).click(); assert.equal((await ed.blocks())[3].options[1].votes, 2);
      await at('.eb-ai .is-ai').click(); await page.waitForFunction(() => window.lab.blocks[4].result, null, { timeout: 8000 }); const ai = (await ed.blocks())[4]; assert.equal(ai.by, 'text'); assert.match(ai.result, /^- /);
      await at('.eb-ai-f .eb-t:has-text("變成一般內容")').click(); await wait(80); assert.ok((await ed.blocks()).slice(4).every((b) => b.type !== 'ai'));
    });
    await t.test('表單：在文章裡直接填，回覆收得到', async () => {
      const id = await page.evaluate(async () => { const m = await import('/chizu/modules/forms/model.mjs'); return m.createForm({ title: '聚餐報名', questions: [{ ...m.newQuestion('short'), id: 'q1', title: '你的名字', required: true }] }).id; });
      await start([{ type: 'form', formId: id }]); await at('.eb-fm .cz-btn').click(); await page.locator('.cz-sheet .ff-q input').fill('小芝'); await page.locator('.cz-sheet .ff-btn').click(); await page.waitForSelector('.cz-sheet .ff-done', { timeout: 8000 });
      const got = await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'), { rowsOf } = await import('/chizu/modules/forms/model.mjs'); return JSON.stringify(rowsOf(store.get(id))); }, id); assert.equal(JSON.parse(got).length, 1); assert.match(got, /小芝/); await key('Escape'); await wait(300);
    });
    await t.test('圖表：一邊填一邊畫，填到一半小表格不會收起來，也不會少掉空的列', async () => {
      const ed = await start([{ type: 'chart' }]); await at('.eb-dg input[data-p="0:0"]').click(); await page.keyboard.insertText('一月'); await key('Tab'); await page.keyboard.insertText('12'); await key('Enter'); await page.keyboard.insertText('20'); await page.waitForSelector('#lab .eb-pic svg', { timeout: 8000 });
      assert.deepEqual((await ed.blocks())[0].data.map((r) => Object.values(r)), [['一月', 12], ['', 20]]); assert.equal(await at('.eb-dg tbody tr').count(), 3);
    });
    assert.deepEqual(page.errors.filter((e) => !/mascot/.test(e)), []);
  });
});

test('AI 區塊：結果一邊寫一邊出現；設成不給 AI 看的筆記不會送出去', { timeout: 200000 }, async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone' }), wait = (ms) => page.waitForTimeout(ms);
    await page.route(/\/ai\/agent\.mjs$/, (r) => r.fulfill({ contentType: 'text/javascript', body: "export class Session {} export class AIError extends Error {} export const rankTools = () => [], parseJSON = JSON.parse, pickProvider = () => null, aiReady = () => true; export async function complete(o) { window.asked = [...(window.asked || []), o]; o.onText?.('- 第一'); await new Promise((k) => setTimeout(k, 250)); o.onText?.('- 第一點\\n- 第二'); await new Promise((k) => setTimeout(k, 250)); return '- 第一點\\n- 第二點'; }" })); await page.reload();
    await page.waitForFunction(() => document.querySelector('#app')?.children.length);
    const ids = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); const b = (content) => [{ id: 'x' + content.length, type: 'paragraph', content, indent: 0 }]; return [store.create('note', { title: '可以看', blocks: b('五月去東京') }).id, store.create('note', { title: '日記', blocks: b('不想讓別人知道的事'), secret: true }).id]; });
    const shared = await page.evaluate(async (ids) => { const { canShareWithAI } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'); return ids.map((id) => canShareWithAI(store.get(id))); }, ids); assert.deepEqual(shared, [true, false]);
    const ed = await lab(page, { blocks: [{ type: 'ai', mode: 'summary', from: ids }] }); await page.waitForSelector('#lab .eb-ai .is-ai'); await wait(150);
    await page.locator('#lab .eb-ai .is-ai').click(); await page.waitForFunction(() => /第一/.test(document.querySelector('#lab .eb-ai-r')?.innerText || '')); assert.ok(!(await ed.blocks())[0].result, '還沒寫完不存');
    await page.waitForFunction(() => window.lab.blocks[0].result); assert.equal((await ed.blocks())[0].result, '- 第一點\n- 第二點'); assert.equal(await page.locator('#lab .eb-ai-r .is-bullet').count(), 2);
    const said = await page.evaluate(() => JSON.stringify(window.asked)); assert.match(said, /五月去東京/); assert.ok(!said.includes('不想讓別人知道的事'));
    assert.deepEqual(page.errors.filter((e) => !/mascot/.test(e)), []);
  });
});
