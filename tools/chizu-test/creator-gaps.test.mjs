// 創作工坊補上的部分：靈感的四種抽法、版本與定稿、製作進度、國家文明種族、素材照格式找
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

let page, finish, ids; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => {
  page = await b.open({ size: 'desktop', path: '/chizu/#/story' }); await page.waitForSelector('.cz-page');
  ids = await page.evaluate(async () => { const { tools, moreReady } = await import('/chizu/core/registry.mjs'); await moreReady(); await (await import('/chizu/core/samples.mjs')).addSamples(); for (let i = 0; i < 100 && !(tools.has('spark_idea') && tools.has('save_creation_version') && tools.has('find_assets')); i++) await new Promise((r) => setTimeout(r, 100)); const { store } = await import('/chizu/core/store.mjs'); return { ...Object.fromEntries(['story', 'shots', 'motion'].map((k) => [k, store.all(k)[0].id])), work: store.all('project').find((p) => p.work).id }; });
  ready(); await closed;
}).catch(no)); });
after(() => finish());
const go = async (h, ms = 700) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(ms); }, get = (id) => page.evaluate((id) => import('/chizu/core/store.mjs').then((m) => m.store.peek(id)), id);
const run = (name, args) => page.evaluate(([n, a]) => import('/chizu/core/registry.mjs').then((x) => x.runTool(n, a, { source: 'user' })), [name, args]), fine = async () => { assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []); };

test('靈感：故事、角色、主題、構圖各有四張牌，構圖附線稿；鎖住的那張不會換', async () => {
  for (const [type, n] of [['', 0], ['/who', 0], ['/theme', 0], ['/frame', 1]]) { await go('#/creator/spark' + type, 500); assert.equal(await page.locator('.cr-deck .cr-card').count(), 4, type); assert.equal(await page.locator('.cr-deck svg.cr-frame').count(), n, type); assert.ok((await page.locator('.cr-spark-l').innerText()).length > 8); await fine(); }
  const first = page.locator('.cr-deck .cr-card').first(), word = await first.locator('p').innerText(); await first.getByRole('button', { name: /^留住/ }).click(); for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '抽其他的' }).click(); assert.equal(await first.locator('p').innerText(), word);
});
test('靈感工具：幾組就是幾組、不重複，指定的那張固定', async () => {
  const who = await run('spark_idea', { type: 'who', count: 3 }); assert.equal(who.data.length, 3); assert.equal(new Set(who.data.map((d) => d.who)).size, 3); assert.equal(who.open, '#/creator/spark/who');
  const f = await run('spark_idea', { type: 'frame', use: 'p', keep: { size: '特寫' } }); assert.equal(f.data[0].size, '特寫'); assert.ok(f.data[0].how, '構圖要說得出怎麼用'); assert.match((await run('spark_idea', { type: 'theme', taste: 'f' })).message, /./);
});
test('劇情：存一版、別處改了畫布會跟著換、回得去', async () => {
  await go('#/story/s/' + ids.story, 1200); const nodes = (await get(ids.story)).doc.nodes.length, shown = () => page.evaluate(() => document.querySelector('.ju-canvas').innerText);
  await run('save_creation_version', { title: ids.story, label: '改之前' }); await run('add_story_node', { story: ids.story, type: 'end', title: '新結局測試', text: '海停了。' }); await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('.ju-bar [aria-label="看全部"]')][0].click()); await page.waitForTimeout(500); assert.match(await shown(), /新結局測試/, '芝芝加的那一段，開著的畫布要看得到');
  await page.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await page.locator('.cz-menu').getByText('改過的紀錄').click(); await page.locator('.hs-line').getByText('改之前').click(); await page.waitForSelector('.hs-diff'); assert.match(await page.locator('.hs-diff').innerText(), /加了 1 段[\s\S]*新結局測試/);
  await page.getByRole('button', { name: '還原成這個樣子' }).click(); await page.waitForTimeout(900); assert.equal((await get(ids.story)).doc.nodes.length, nodes); assert.doesNotMatch(await shown(), /新結局測試/, '回到舊的一版，畫布也要跟著回去'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await fine();
});
test('分鏡：標成定稿會留一版，之後再改會寫「定稿後改過」', async () => {
  await go('#/story/b/' + ids.shots); await run('set_creation_state', { title: ids.shots, state: 'final' }); assert.equal(await page.locator('.ju-state.is-final').innerText(), '定稿'); await page.waitForTimeout(2100);
  const act = (await get(ids.shots)).shots[0].act; await page.evaluate((id) => import('/chizu/modules/story/board.mjs').then((m) => import('/chizu/core/store.mjs').then(({ store }) => m.editShot(id, store.peek(id).shots[0].id, { act: '改成跑過去' }))), ids.shots); await page.waitForTimeout(200); assert.equal(await page.locator('.ju-state.is-final').innerText(), '定稿後改過');
  const v = await page.evaluate(async (id) => { const { versionsOf, restoreVersion } = await import('/chizu/core/versions.mjs'), { compare, sayDiff } = await import('/chizu/modules/history/words.mjs'), { store } = await import('/chizu/core/store.mjs'), v = (await versionsOf(id)).find((x) => x.label === '定稿'), say = sayDiff(compare(v.data, store.peek(id))); await restoreVersion(id, v.key); return say; }, ids.shots); assert.match(v, /分鏡（改了 1 格）/); assert.equal((await get(ids.shots)).shots[0].act, act);
});
test('企劃書：整份存一版，改了、刪了、加了都回得來，後來加的留著', async () => {
  const r = await page.evaluate(async (work) => {
    const [D, P, { store }, { addChapter }] = await Promise.all(['creator/data.mjs', 'creator/gdd-past.mjs', null, 'creator/gdd-data.mjs'].map((f) => import(f ? '/chizu/modules/' + f : '/chizu/core/store.mjs'))), w = D.workOf(work), old = D.designOf(work).map((c) => c.title); await P.keepDesign(w, '第一版');
    const [a, b] = D.designOf(work); D.design.save(a.id, { title: '改過的名字', state: 'talk' }); store.remove([b.id]); addChapter(work, 'free', 99); const v = (await P.designVersions(w))[0], d = P.designDiff(w, v); await P.backToDesign(w, v); return { old, v: v.chapters.length, changed: d.changed.map((c) => c.say), added: d.added.length, now: D.designOf(work).map((c) => c.title) };
  }, ids.work); assert.equal(r.v, r.old.length); assert.equal(r.changed.length, 2); assert.ok(r.changed.some((x) => /標題/.test(x)) && r.changed.includes('後來刪掉了'), r.changed.join()); assert.equal(r.added, 1); assert.deepEqual(r.now.slice(0, r.old.length), r.old); assert.equal(r.now.length, r.old.length + 1);
  await go(`#/creator/w/${ids.work}/design`); await page.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await page.locator('.cz-menu').getByText('整份的版本').click(); await page.locator('.cr-past-d').getByText('第一版').click(); assert.match(await page.locator('.cr-past-d li.is-on').innerText(), /整份回到這一版/); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await fine();
});
test('製作進度：每一格標階段，總進度算得出來，作品頁和專案頁都看得到', async () => {
  const n = (await get(ids.shots)).shots.length; await run('set_drawing_stage', { title: ids.shots, stage: 'done' }); const r = await run('set_drawing_stage', { title: ids.shots, shots: [1], stage: 'color' }); const want = Math.min(99, Math.round(((n - 1 + 0.6) / n) * 100)); assert.match(r.message, new RegExp(`${want}%`));
  await go('#/story/b/' + ids.shots); assert.equal(await page.locator('.ju-meter b').innerText(), want + '%'); assert.deepEqual(await page.locator('.ju-shots .ju-st').allInnerTexts(), ['上色', ...Array(n - 1).fill('完成')]);
  for (const h of ['#/projects/' + ids.work, `#/creator/w/${ids.work}/story`, '#/creator/w/' + ids.work]) { await go(h, 900); assert.match(await page.locator('.ju-making').innerText(), new RegExp(`動畫製作[\\s\\S]*%[\\s\\S]*${n - 1}/\\d+ 個鏡頭完成`), h); await fine(); }
  await go('#/story/m/' + ids.motion, 900); await page.locator('.ju-tl .ju-state').click(); await page.locator('.cz-menu').getByText('中間格').click(); assert.equal((await get(ids.motion)).stage, 'tween'); assert.match((await run('drawing_progress', { title: ids.motion })).message, /做到中間格/); await fine();
});
test('世界設定有國家、文明、種族；以前建好的資料庫也會多出這些選項', async () => {
  const r = await page.evaluate(async (work) => {
    const { LORE_TYPES, lore, loreOf } = await import('/chizu/modules/creator/data.mjs'), { store } = await import('/chizu/core/store.mjs'), home = lore.ensure(), short = home.fields.map((f) => (f.id === 'type' ? { ...f, options: f.options.filter((o) => !['nation', 'civ', 'race'].includes(o.id)).map((o) => (o.id === 'place' ? { ...o, name: '我改過的地點' } : o)) } : f)); store.update(home.id, { fields: short }, { undo: false }); const opts = lore.ensure().fields.find((f) => f.id === 'type').options;
    return { types: LORE_TYPES.map((t) => t.name), opts: opts.map((o) => o.id), kept: opts.find((o) => o.id === 'place').name, before: loreOf(work).length };
  }, ids.work); for (const t of ['國家', '文明', '種族']) assert.ok(r.types.includes(t)); for (const t of ['nation', 'civ', 'race']) assert.ok(r.opts.includes(t)); assert.equal(r.kept, '我改過的地點', '使用者改過的名字不能被蓋掉');
  const made = await run('add_lore', { title: '潮汐聯邦', type: 'nation', work: '晚潮郵局', when: '潮曆 210 年' }); assert.match(made.message, /國家「潮汐聯邦」/); await go(made.open, 900); assert.match(await page.locator('.cz-page').innerText(), /國家/); await go(`#/creator/w/${ids.work}/world`, 800); assert.match(await page.locator('.cz-page').innerText(), /潮汐聯邦/); await fine();
});
test('素材照格式找：只列真的有的，打 psd 也找得到', async () => {
  await page.evaluate(async () => { const { assets } = await import('/chizu/modules/assets/data.mjs'); for (const [title, name] of [['港口背景', 'harbor.psd'], ['船帆貼圖', 'sail.png'], ['標誌', 'logo.svg'], ['燈塔', 'tower.glb'], ['舊照片', 'old.jpeg']]) assets.add({ title, kind: 'pic', files: [{ blobId: 'none-' + name, name, mime: '', size: 10 }] }); });
  await go('#/assets', 900); const side = await page.locator('.cz-page').innerText(); for (const x of ['PSD', 'PNG', 'SVG', 'GLB', 'JPG']) assert.ok(side.includes(x), x); assert.ok(!/\bFBX\b/.test(side), '沒有的格式不要列'); await page.locator('nav, aside').getByRole('button', { name: /PSD/ }).first().click(); await page.waitForTimeout(300); const text = await page.locator('.cz-page').innerText(); assert.match(text, /港口背景/); assert.doesNotMatch(text, /船帆貼圖/);
  const r = await run('find_assets', { format: 'psd' }); assert.deepEqual(r.data.map((a) => a.title), ['港口背景']); await go(r.open, 700); assert.doesNotMatch(await page.locator('.cz-page').innerText(), /船帆貼圖/); assert.match((await run('find_assets', { format: 'fbx' })).message, /沒有[\s\S]*現在有的格式/); await fine();
});
test('用說的：打開著分鏡時不用再說名字；什麼都沒開就不接', async () => {
  const hear = (list) => page.evaluate(async (list) => { const { plan } = await import('/chizu/ai/rules.mjs'), out = []; for (const s of list) { const p = (await plan(s))[0]; out.push(p ? [p.tool.name, p.args.title || '', p.args.stage || p.args.state || p.args.label || ''].join(' ').trim() : ''); } return out; }, list), said = ['第 3 格標成上色', '存一版', '存一版叫送審前', '標成定稿'];
  await go('#/story/b/' + ids.shots, 900); assert.deepEqual(await hear(said), [`set_drawing_stage ${ids.shots} color`, `save_creation_version ${ids.shots}`, `save_creation_version ${ids.shots} 送審前`, `set_creation_state ${ids.shots} final`]);
  await go('#/today', 900); for (const got of await hear(said)) assert.doesNotMatch(got, /set_drawing_stage|save_creation_version|set_creation_state/, got);
});
// 下面三項守的是「眼前打開的那一份」這條退路：階段只看句尾、整句只能是這件事，靠猜的不到直接做的分數
const plans = (list) => page.evaluate(async (list) => { const { plan } = await import('/chizu/ai/rules.mjs'), out = []; for (const s of list) { const p = (await plan(s))[0]; out.push(p ? { s, tool: p.tool.name, score: p.score, ...p.args } : { s, tool: '' }); } return out; }, list), setFinal = (id, on) => page.evaluate(([id, on]) => import('/chizu/core/store.mjs').then((m) => { m.store.update(id, { final: on ? new Date().toISOString() : null }, { undo: false }); }), [id, on]);
const MINE = /^(?:set_drawing_stage|save_creation_version|set_creation_state)$/;
test('用說的：開著分鏡時，改台詞、改動作的句子不是標階段，也不會不問就標完成', async () => {
  await setFinal(ids.shots, false); await run('set_drawing_stage', { title: ids.shots, stage: 'draft' }); await go('#/story/b/' + ids.shots, 900);
  // 句子裡的「做好、畫完、上色、合成」是要寫進格子裡的字，不是階段；「做一個新版」「記一版」不是存一版
  const not = ['第 2 格的台詞改成我做好了', '第 3 格的動作改成畫完信後抬頭', '第 3 格的場景換成上色工作室', '把第 1 格的備註改成等合成', '第 3 格的台詞改成完成', '把開場動畫第 2 格的台詞改成我做好了', '第 3 格還沒畫完', '不要把第 3 格標成完成', '第 3 格標成上色了嗎', '做一個新版', '記一版', '存一版 明天再改', '作業畫完了', '儲存一版 明天再改', '怎麼儲存一版', '不要儲存一版', '第 1 格到第 3 格的台詞改成完成'];
  for (const r of await plans(not)) assert.doesNotMatch(r.tool, MINE, `${r.s} → ${r.tool}`);
  // 真的從芝芝的輸入框那條路走一次：以前這句會直接把第 2 格標成完成
  await page.evaluate(() => import('/chizu/shell/ask.mjs').then((m) => m.hear('第 2 格的台詞改成我做好了'))); await page.waitForTimeout(400); assert.deepEqual((await get(ids.shots)).shots.map((x) => x.state || ''), (await get(ids.shots)).shots.map(() => ''), '改台詞的句子不能動到階段'); await page.keyboard.press('Escape'); await go('#/story/b/' + ids.shots, 700);
  // 沒說名字、靠眼前這一份猜的：接得到，但分數不到 0.9（標成完成是說了就做的那種，要先給看）；說了名字的才直接做
  const [a, b, c, d, e] = await plans(['第 3 格畫完了', '第三格和第五格標成完成', '前兩格標成合成', '標成完成', '開場動畫第 3 格標成完成']);
  assert.deepEqual([a.tool, a.title, a.stage, a.shots], ['set_drawing_stage', ids.shots, 'done', [3]]); assert.deepEqual([b.stage, b.shots], ['done', [3, 5]]); assert.deepEqual([c.stage, c.shots], ['comp', [1, 2]]); assert.deepEqual([d.tool, d.stage, d.shots], ['set_drawing_stage', 'done', undefined]);
  for (const r of [a, b, c, d]) assert.ok(r.score < 0.9, `${r.s} 是猜的，分數 ${r.score} 不能到直接做`); assert.equal(e.title, ids.shots); assert.ok(e.score >= 0.9, '說了名字的照舊');
  // 「第 1 格到第 3 格」兩個數字各帶一個「格」也是一段範圍：以前讀成第 1、3 格，中間那一格漏掉
  const [f, g] = await plans(['第 1 格到第 3 格標成後製', '開場動畫第 1 格到第 3 格標成完成']); assert.deepEqual([f.tool, f.title, f.stage, f.shots], ['set_drawing_stage', ids.shots, 'comp', [1, 2, 3]]); assert.deepEqual([g.tool, g.title, g.stage, g.shots], ['set_drawing_stage', ids.shots, 'done', [1, 2, 3]]);
  // 「儲存、保存、另存一版」的第一個字落在「存」前面，也是存一版
  for (const r of await plans(['儲存一版', '保存一版', '另存一版', '儲存版本'])) assert.deepEqual([r.tool, r.title], ['save_creation_version', ids.shots], r.s);
});
test('用說的：「標成草稿」在還沒定稿的分鏡是退回草稿階段，定稿的那一份是取消定稿', async () => {
  await setFinal(ids.shots, false); await go('#/story/b/' + ids.shots, 900); const said = ['標成草稿', '把這份標成草稿', '開場動畫標成草稿', '改成草稿', '換成草圖', '設為草稿', '開場動畫改成草圖'];
  for (const r of await plans(said)) assert.deepEqual([r.tool, r.title, r.stage], ['set_drawing_stage', ids.shots, 'draft'], r.s);
  await setFinal(ids.shots, true); for (const r of await plans([...said, '改回草稿', '取消定稿'])) assert.deepEqual([r.tool, r.title, r.state], ['set_creation_state', ids.shots, 'draft'], r.s);
  // 否定句、問句、在改別的東西的句子不是取消定稿
  for (const r of await plans(['不要改成草稿', '改成草稿嗎', '台詞改成草稿', '開場動畫不要改成草稿', '開場動畫還沒定稿', '開場動畫什麼時候定稿'])) assert.doesNotMatch(r.tool, MINE, `${r.s} → ${r.tool}`);
  // 定稿的那一份，指定第幾格還是標階段
  const [one] = await plans(['第 2 格標成草稿']); assert.deepEqual([one.tool, one.stage, one.shots], ['set_drawing_stage', 'draft', [2]]); await setFinal(ids.shots, false);
});
test('用說的：動畫頁、劇情頁、企劃書的一章開著時，存一版、標成定稿就是眼前這一份', async () => {
  const said = ['存一版', '存一版叫送審前', '標成定稿', '儲存一版', '保存一版', '另存一版', '儲存一版叫送審前'], want = (id) => [`save_creation_version ${id}`, `save_creation_version ${id} 送審前`, `set_creation_state ${id} final`, `save_creation_version ${id}`, `save_creation_version ${id}`, `save_creation_version ${id}`, `save_creation_version ${id} 送審前`], short = async (list) => (await plans(list)).map((r) => [r.tool, r.title || '', r.stage || r.state || r.label || ''].join(' ').trim());
  await setFinal(ids.motion, false); await go('#/story/m/' + ids.motion, 1200); const at = await page.evaluate(() => import('/chizu/ai/context.mjs').then((m) => ({ ids: m.place.peek()?.ids, title: m.place.peek()?.title, text: m.placeText() })));
  assert.deepEqual(at.ids, [ids.motion], '動畫頁要告訴芝芝自己開著誰'); assert.match(at.title, /^動畫「/); assert.match(at.text, /每秒 \d+ 格[\s\S]*(?:圖層|還沒有圖層)/);
  assert.deepEqual(await short(said), want(ids.motion)); assert.deepEqual(await short(['標成中間格', '這支動畫畫完了']), [`set_drawing_stage ${ids.motion} tween`, `set_drawing_stage ${ids.motion} done`]);
  // 動畫整支算一個鏡頭，沒有第幾格
  for (const r of await plans(['第 3 格標成上色', '第 3 格畫完了'])) assert.doesNotMatch(r.tool, MINE, `${r.s} → ${r.tool}`);
  await go('#/story/s/' + ids.story, 1200); assert.deepEqual(await short(said), want(ids.story)); for (const r of await plans(['標成上色', '第 3 格標成上色', '換成草圖', '不要儲存一版'])) assert.doesNotMatch(r.tool, MINE, `${r.s} → ${r.tool}`);
  const chapter = await page.evaluate((w) => import('/chizu/modules/creator/data.mjs').then((m) => m.designOf(w)[0].id), ids.work); await go(`#/creator/w/${ids.work}/design/${chapter}`, 1200); assert.deepEqual(await short(said), want(chapter));
  await go('#/today', 900); for (const r of await plans([...said, '標成中間格', '標成草稿'])) assert.ok(!MINE.test(r.tool) || !r.title, `${r.s} → ${r.tool} ${r.title}`);
});
