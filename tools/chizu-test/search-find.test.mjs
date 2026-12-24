// 聚光搜尋在瀏覽器裡：想得起一點點就找得到、鍵盤、小膠囊、存起來、圖片裡的字、鎖著的不出現、一萬筆的速度。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const SEED = async () => {
  const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { newBlock } = await import('/chizu/fmt/blocks.mjs');
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString(), p = (t) => newBlock('paragraph', { content: t });
  const make = (kind, data, d) => { const o = store.create(kind, data, { undo: false }); store.importRaw([{ ...store.peek(o.id), createdAt: ago(d), updatedAt: ago(d) }], { overwrite: true }); return o.id; };
  const paint = async (cs, name) => { const c = document.createElement('canvas'); c.width = 240; c.height = 160; const g = c.getContext('2d'); cs.forEach((x, i) => { g.fillStyle = x; g.fillRect((i * 240) / cs.length, 0, 240 / cs.length + 1, 160); }); return blobs.put(new File([await new Promise((r) => c.toBlob(r, 'image/png'))], name, { type: 'image/png' }), { name }); };
  const glb = await blobs.put(new File(['glTF'], 'mio.glb', { type: 'model/gltf-binary' }), { name: 'mio.glb' }), ids = {};
  ids.model = make('media', { title: '澪 Mio 角色模型.glb', fileName: 'mio.glb', mediaType: 'file', blobId: glb, tags: ['角色'] }, 40);
  ids.video = make('media', { title: '紫色戰鬥特效參考', mediaType: 'video', transcript: [{ t: 0, end: 6, text: '這支影片整理幾種打擊回饋' }, { t: 34, end: 41, text: '背景先壓暗，光才會跳出來' }] }, 33);
  ids.note = make('note', { title: 'Mio 技能特效設計', blocks: [p('主色用紫色，收招時帶一點金色的光。'), p('角色模型的武器節點要多留一個掛點。')] }, 20); ids.task = make('task', { title: '完成角色特效測試' }, 12);
  ids.purple = make('media', { title: 'IMG_2041', mediaType: 'image', icon: 'image', mime: 'image/png', blobId: await paint(['#7e57c2', '#b39ddb', '#5e35b1'], 'a.png') }, 90); ids.sea = make('media', { title: 'IMG_2042', mediaType: 'image', icon: 'image', mime: 'image/png', blobId: await paint(['#4a90d9', '#9fd0f0', '#2f6fb0'], 'b.png') }, 80);
  ids.meet = make('note', { title: '會議記錄：十二月預算', blocks: [p('場地費用比上個月多了三成。')] }, 4); ids.locked = make('note', { title: '秘密花園', blocks: [p('紫藤密語')], secret: true }, 3); return ids;
};
const titles = (page, q, opts) => page.evaluate(async ([t, o]) => { const { find } = await import('/chizu/core/search.mjs'), r = await find(t, o); return [...r.best, ...r.near].map((x) => x.object.title); }, [q, opts]);

test('搜尋列', { timeout: 280000 }, async (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/notes' }), ids = await page.evaluate(SEED), chips = () => page.$$eval('.sf-chip', (l) => l.map((x) => (x.classList.contains('is-off') ? '-' : '') + x.textContent.trim()));
  const gone = () => page.waitForFunction(() => !document.querySelector('.sh-find-in')), openIt = async (text) => { if (await page.locator('.cz-sheet-w:not(.is-out) .sh-find-in').count()) await page.keyboard.press('Escape'); await gone(); await page.keyboard.press('Control+K'); await page.waitForSelector('.sh-find-in input'); if (text) { await page.fill('.sh-find-in input', text); await page.waitForTimeout(900); } }, rows = () => page.$$eval('.sh-find-l [role=option] b', (l) => l.map((x) => x.textContent));
  await t.test('「之前那個紫色特效的角色模型」：四樣都找到，最像的在最前面', async () => { await openIt('之前那個紫色特效的角色模型'); const r = await rows(); assert.match(r[0], /澪 Mio 角色模型/); for (const w of ['紫色戰鬥特效參考', 'Mio 技能特效設計', '完成角色特效測試']) assert.ok(r.some((x) => x.includes(w)), w); assert.ok((await chips()).length >= 3, '看得到系統怎麼理解'); });
  await t.test('點掉一個小膠囊就放寬，再點加回來', async () => { const n = (await chips()).length; await page.click('.sf-chip'); await page.waitForTimeout(500); assert.equal((await chips()).filter((x) => x.startsWith('-')).length, 1); await page.click('.sf-chip.is-off'); await page.waitForTimeout(500); assert.deepEqual([(await chips()).filter((x) => x.startsWith('-')).length, (await chips()).length], [0, n]); });
  await t.test('鍵盤：往下選、Enter 打開，下次看得到最近找過', async () => { await openIt('十二月預算'); assert.match((await rows())[0], /十二月預算/); const at = () => page.$eval('.sh-find-in input', (e) => e.getAttribute('aria-activedescendant')), a = await at(); await page.keyboard.press('ArrowDown'); assert.notEqual(await at(), a); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await page.waitForTimeout(500); assert.ok(page.url().includes(ids.meet), page.url()); await openIt(''); await page.waitForTimeout(300); assert.ok((await rows()).includes('十二月預算'), '最近找過的字'); await page.keyboard.press('Escape'); });
  await t.test('機器很慢：馬上按往下也算數，後面的結果擠進來時選的還是同一個', async () => {
    const cdp = await page.context().newCDPSession(page), on = () => page.$eval('.sh-find-l [role=option][aria-selected=true] b', (e) => e.textContent), at = () => page.$eval('.sh-find-in input', (e) => e.getAttribute('aria-activedescendant')); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    try { for (const wait of [60, 400]) { await openIt(''); await page.fill('.sh-find-in input', '十二月預算'); await page.waitForTimeout(wait); const a = await at(); await page.keyboard.press('ArrowDown'); assert.notEqual(await at(), a, '往下有動'); const chosen = await on(); await page.waitForTimeout(1500); assert.equal(await on(), chosen, '還是同一個'); assert.match((await rows())[0], /十二月預算/, '標題對上的排最前面'); await page.keyboard.press('Escape'); } }
    finally { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.detach(); } });
  await t.test('存起來變成智能搜尋，再丟掉', async () => { const r = await page.evaluate(async () => { const m = await import('/chizu/core/search/saved.mjs'), s = m.saveSearch({ text: '上週的會議' }); const had = !!m.isSaved('上週的會議'); m.dropSearch((s || m.isSaved('上週的會議')).id); return [had, !!m.isSaved('上週的會議')]; }); assert.deepEqual(r, [true, false]); });
  await t.test('打錯字、簡體、拼音和注音開頭都找得到', async () => { for (const q of ['会议记录', '會義記錄', 'hyjl', 'ㄏㄧㄐㄌ', 'huiyijilu']) assert.ok((await titles(page, q)).some((x) => /會議記錄/.test(x)), q); });
  await t.test('影片講到的話找得到，跳到那一秒；圖片裡讀過的字也找得到', async () => {
    const r = await page.evaluate(async (id) => { const { find, touchSearch } = await import('/chizu/core/search.mjs'), { store } = await import('/chizu/core/store.mjs'), { keepText, loadTexts } = await import('/chizu/modules/files/about.mjs'), g = await import('/chizu/core/search/gather.mjs'); await loadTexts(); keepText(store.peek(id.sea).blobId, '入口在二樓 請走樓梯'); touchSearch([id.sea]); await new Promise((x) => setTimeout(x, 1800)); const v = await find('壓暗背景'), w = await find('走樓梯'); return [g.locate(store.peek(id.video), '壓暗').hash, v.best.concat(v.near).map((x) => x.id), w.best.concat(w.near).map((x) => x.id)]; }, ids);
    assert.match(r[0], /t=34/); assert.ok(r[1].includes(ids.video)); assert.ok(r[2].includes(ids.sea)); });
  await t.test('圖片的顏色在背景慢慢記，之後「紫色的照片」找得到沒有名字的圖', async () => { const ok = await page.evaluate(async (id) => { const { startQuiet } = await import('/chizu/core/search/quiet.mjs'), { aboutOf } = await import('/chizu/modules/files/about.mjs'), { store } = await import('/chizu/core/store.mjs'); startQuiet(); for (let i = 0; i < 100; i++) { if (aboutOf(store.peek(id).blobId).tint?.length) return true; await new Promise((r) => setTimeout(r, 200)); } return false; }, ids.purple); assert.ok(ok, '算出主色'); assert.equal((await titles(page, '紫色的照片'))[0], 'IMG_2041'); });
  await t.test('素材箱裡的檔案看得出是哪一種：.glb 就是 3D 模型', async () => {
    const got = await page.evaluate(async () => { const { assets } = await import('/chizu/modules/assets/data.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { find } = await import('/chizu/core/search.mjs'), id = await blobs.put(new File(['glTF'], 'yuzu.glb', { type: 'model/gltf-binary' }), { name: 'yuzu.glb' }); assets.add({ title: '柚子 角色', kind: 'model', files: [{ blobId: id, name: 'yuzu.glb', mime: 'model/gltf-binary' }] }); const r = await find('柚子的3D模型'); return [r.best[0]?.object.title, r.near.map((x) => x.miss)]; });
    assert.equal(got[0], '柚子 角色', JSON.stringify(got)); });
  await t.test('私密的不會出現', async () => { assert.deepEqual(await titles(page, '秘密花園'), []); assert.deepEqual(await titles(page, '紫藤密語'), []); });
  assert.deepEqual(page.errors, []);
}));

test('剛打開就找：內容還沒整理完，整理好了自己補上', { timeout: 200000 }, async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/notes' });
  await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); store.tx('放', () => { for (let i = 0; i < 900; i++) store.create('note', { title: `第 ${i} 則 紫色特效的筆記`, blocks: [] }); }); const o = store.create('inbox', { title: '紫色特效的角色模型', text: '紫色特效的角色模型' }, { undo: false }), was = '2020-01-01T00:00:00+08:00'; store.importRaw([{ ...store.peek(o.id), createdAt: was, updatedAt: was }], { overwrite: true }); await store.flush?.(); });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await page.reload(); await page.waitForSelector('.sh', { state: 'attached' });
  for (let i = 0; i < 40 && !(await page.locator('.sh-find-in input').count()); i++) { await page.keyboard.press('Control+K'); await page.waitForTimeout(250); }
  await page.fill('.sh-find-in input', '之前那個紫色特效的角色模型'); await page.waitForFunction(() => document.querySelector('.sh-find-l [role=option] b')?.textContent === '紫色特效的角色模型', null, { timeout: 60000 });
}));

test('一萬個物件：第一批結果 100 毫秒內出來', { timeout: 280000 }, async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/notes' });
  const r = await page.evaluate(async () => {
    const { store } = await import('/chizu/core/store.mjs'), m = await import('/chizu/core/search.mjs'), { newId } = await import('/chizu/core/id.mjs'), A = ['會議', '旅行', '讀書', '預算', '設計', '音樂', '健身', '食譜', '客戶', '作業'], B = ['記錄', '計畫', '心得', '清單', '草稿', '檢討'], now = Date.now(), list = [];
    for (let i = 0; i < 10000; i++) { const a = A[i % 10], b = B[i % 6], t = new Date(now - i * 36e5).toISOString(); list.push({ id: newId('note'), kind: 'note', type: 'block_document', title: `${a}${b} ${i}`, tags: [a], links: [], props: {}, createdAt: t, updatedAt: t, deletedAt: null, version: 1, blocks: [{ id: 'b' + i, type: 'paragraph', content: `第 ${i} 則，${A[(i * 7) % 10]}和${A[(i * 3) % 10]}的${b}，下週三以前要${B[(i * 5) % 6]}。${i === 7777 ? '薰衣草田的入口在水車旁邊' : ''}` }] }); }
    store.importRaw(list); const t0 = performance.now(); await m.openSearch(); const built = performance.now() - t0; await m.find('暖身'); const first = [], full = [];
    for (const q of ['預算', '薰衣草田水車', '上週的會議記錄', '設計檢討', '讀書']) { let t = performance.now(); m.quickFind(q); first.push(performance.now() - t); t = performance.now(); await m.find(q); full.push(performance.now() - t); }
    const hit = await m.find('薰衣草田水車'); return { built, first: first.map(Math.round), full: full.map(Math.round), hit: [...hit.best, ...hit.near][0]?.object.title };
  });
  console.log('一萬筆：建索引', Math.round(r.built), 'ms　第一批', r.first.join('/'), 'ms　全文', r.full.join('/'), 'ms'); assert.ok(Math.max(...r.first) < 100, '第一批 ' + r.first); assert.ok(r.full.sort((a, b) => a - b)[2] < 400, '全文 ' + r.full); assert.match(r.hit, / 7777$/);
}));
