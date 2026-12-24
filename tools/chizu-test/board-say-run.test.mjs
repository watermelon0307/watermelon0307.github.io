// 畫布、便利貼牆、試算表、圖表、簡報、專案、圖譜：說一句，真的做一次，再看做出來的東西對不對、按不按得回去（選對工具的部分在 say/fix-board-say.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withSay } from './say-kit.mjs';

/** 說一句 → 工具、確認卡、結果。answers 照順序回答工具反問的；要復原的那一步留在 window.__undo */
const say = (page, text, ...answers) => page.evaluate(async ({ text, answers }) => {
  const [{ plan, readAnswer }, { runTool }, { store }] = await Promise.all([import('/chizu/ai/rules.mjs'), import('/chizu/core/registry.mjs'), import('/chizu/core/store.mjs')]), p = (await plan(text))[0]; if (!p) return { tool: null };
  const args = structuredClone(p.args); for (const [i, q] of (p.ask || []).entries()) { const v = await readAnswer(q, answers[i]); if (q.apply) q.apply(args, v); else args[q.field] = v; }
  let card = ''; const r = await runTool(p.tool.name, args, { source: 'ai', confirm: async (x) => { card = JSON.stringify(x.preview ?? ''); return true; } }).catch((e) => ({ error: e.message })); window.__undo = r.undoId;
  return JSON.parse(JSON.stringify({ tool: p.tool.name, args, asked: (p.ask || []).map((q) => q.text), card, error: r.error, message: r.message, open: r.open, ids: r.ids || [], data: r.data, undo: !!r.undoId, made: (r.ids || []).map((id) => store.peek(id)) }));
}, { text, answers });
const undo = (page) => page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); await store.undoStep(window.__undo); });

test('試算表：排序、篩選、限制、畫圖，說了就做得到', { timeout: 200000 }, async (t) => {
  await withSay(async (page) => {
    // 一本自己的：最下面有合計、有算式、有重複的名字
    const id = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'); return (await runTool('create_sheet', { title: '期末成績', rows: [['姓名', '城市', '總成績', '加五分'], ['小安', '台北市', 88, '=C2+5'], ['阿哲', '高雄', 65, '=C3+5'], ['小美', '台北市', 97, '=C4+5'], ['大同', '台中', 72, '=C5+5'], ['合計', '', '=SUM(C2:C5)', '']] })).ids[0]; });
    const book = (fn) => page.evaluate(`(async () => { const { openDoc, closeDoc } = await import('/chizu/modules/sheet/doc.mjs'), d = openDoc('${id}'); try { d.book.recalc(); return JSON.parse(JSON.stringify((${fn})(d.book.sheets[0], d) ?? null)); } finally { closeDoc(d); } })()`);
    const col = (a) => book(`(x) => x.texts('${a}').flat()`);

    await t.test('把成績由高到低排：標題和合計留在原地，算式跟著走，按得回去', async () => {
      const r = await say(page, '把成績由高到低排'); assert.equal(r.tool, 'sort_sheet'); assert.equal(r.error, undefined); assert.match(r.message, /期末成績/); assert.match(r.card, /總成績.*由大到小.*合計不動/); assert.match(r.open, /#\/sheet/);
      assert.deepEqual(await col('A1:A6'), ['姓名', '小美', '小安', '大同', '阿哲', '合計']); assert.deepEqual(await col('D2:D5'), ['102', '93', '77', '70']); assert.deepEqual(await col('C6:C6'), ['322']);
      await undo(page); assert.deepEqual(await col('A1:A6'), ['姓名', '小安', '阿哲', '小美', '大同', '合計']);
      const two = await say(page, '把期末成績表先照城市再照總成績由大到小排序'); assert.equal(two.error, undefined, JSON.stringify(two)); const order = await col('A2:A5'); await undo(page); assert.deepEqual(order, ['大同', '小美', '小安', '阿哲'], '城市照筆畫（台中、台北市、高雄），同一個城市的分數高的在前');
      assert.match((await say(page, '把期末成績表照體重排序', '總成績')).asked[0], /沒有「體重」這一欄/); await undo(page);
    });
    await t.test('只看台北的：其他列只是藏起來；取消就全部回來', async () => {
      const r = await say(page, '只看台北的'); assert.equal(r.tool, 'filter_sheet'); assert.equal(r.error, undefined); assert.match(r.message, /「城市」是台北市.*2 列/); assert.deepEqual(await book('(x) => [1, 2, 3, 4].map((i) => x.isHidden(i))'), [false, true, false, true]); assert.equal((await col('A2:A5')).length, 4);
      const more = await say(page, '把期末成績這張表只看總成績 80 分以上的'); assert.equal(more.error, undefined, JSON.stringify(more)); assert.match(more.message, /大於或等於 80/);
      const top = await say(page, '把期末成績這張表只看總成績前 1 名'); assert.match(top.message, /最大的 1 個/); const off = await say(page, '取消篩選'); assert.equal(off.tool, 'filter_sheet'); assert.equal(off.error, undefined); assert.deepEqual(await book('(x) => [1, 2, 3, 4].map((i) => x.isHidden(i))'), [false, false, false, false]);
      const none = await say(page, '把期末成績這張表只看花蓮的'); assert.match(none.error || none.message, /沒有「花蓮」/);
    });
    await t.test('只能填什麼：填錯的格子會被擋下來，已經有的不會被改掉', async () => {
      const day = await say(page, '這一欄只能填日期', '城市'); assert.equal(day.tool, 'set_validation'); assert.match(day.asked[0], /哪一欄/); assert.equal(day.error, undefined); assert.match(day.message, /不符合/); assert.deepEqual(await book("(x) => [x.validate('B2', '台北').ok, x.validate('B2', '2026/12/24').ok, x.validate('B1', '縣市').ok]"), [false, true, true]); assert.equal((await col('B2:B2'))[0], '台北市');
      const num = await say(page, '總成績這一欄只能填 0 到 100 的整數'); assert.equal(num.error, undefined, JSON.stringify(num)); assert.deepEqual(await book("(x) => ['50', '120', '3.5'].map((v) => x.validate('C2', v).ok)"), [true, false, false]);
      const one = await say(page, '姓名這一欄不能重複'); assert.equal(one.error, undefined, JSON.stringify(one)); assert.deepEqual(await book("(x) => ['小安', '小花'].map((v) => x.validate('A3', v).ok)"), [false, true]);
      const pick = await say(page, '城市只能從台北市、高雄、台中裡選'); assert.equal(pick.error, undefined, JSON.stringify(pick)); assert.deepEqual(await book("(x) => ['高雄', '紐約'].map((v) => x.validate('B3', v).ok)"), [true, false]); const free = await say(page, '取消城市這一欄的限制'); assert.equal(free.error, undefined, JSON.stringify(free)); assert.equal(await book("(x) => x.validate('B3', '紐約').ok"), true);
    });
    await t.test('把這張表畫成長條圖：放進去的圖有資料；只畫說的那一欄', async () => {
      const r = await say(page, '把總成績畫成長條圖'); assert.equal(r.tool, 'make_chart'); assert.equal(r.error, undefined); const c = await book('(x) => x.extra.charts[0]'); assert.equal(c.type, 'bar'); assert.equal(c.title, '總成績'); assert.deepEqual(c.hide, ['加五分']); assert.equal(c.box.r2, 4, '合計不能一起畫進去');
    });
    await t.test('話裡就有數字：開一本新的，表和圖都在', async () => {
      const r = await say(page, '幫我把這些資料畫成長條圖：一月 120、二月 90、三月 150'); assert.equal(r.tool, 'create_sheet'); assert.equal(r.error, undefined); const made = r.made[0]; assert.equal(made.kind, 'sheet'); assert.equal(made.title, '長條圖'); assert.match(r.message, /長條圖/);
      await page.evaluate((h) => { location.hash = h; }, r.open); await page.waitForSelector('.ss-ch-b svg', { timeout: 20000 }); assert.deepEqual(await page.evaluate(() => window.__sheet.sheet.texts('A1:B4')), [['月份', '數字'], ['一月', '120'], ['二月', '90'], ['三月', '150']]);
      assert.match(await page.locator('.ss-ch').getAttribute('aria-label'), /長條圖/);
      // 打開著：B3 是這一本的 B3，「這一欄」是選到的那一欄
      const w = await say(page, '把 B3 改成 500'); assert.equal(w.tool, 'write_cells'); assert.equal(await page.evaluate(() => window.__sheet.sheet.value('B3')), 500); const f = await say(page, '在 B6 加總 B2 到 B4'); assert.equal(f.tool, 'add_formula'); assert.equal(await page.evaluate(() => window.__sheet.sheet.value('B6')), 770);
      await page.evaluate(() => window.__sheet.pick(2, 1)); const here = await say(page, '這一欄只能填數字'); assert.deepEqual(here.asked, []); assert.match(here.message, /「數字」以後只能填數字/); await page.keyboard.press('Escape');
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});

test('畫布、牆、圖表、簡報、專案、圖譜：說了就做得到，打得開，按得回去', { timeout: 200000 }, async (t) => {
  await withSay(async (page) => {
    const peek = (ids) => page.evaluate(async (ids) => { const { store } = await import('/chizu/core/store.mjs'); return JSON.parse(JSON.stringify([].concat(ids).map((id) => store.peek(id) ?? null))); }, ids), go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel, { timeout: 15000 }); await page.waitForTimeout(500); };
    const apart = (l) => l.every((a, i) => l.slice(i + 1).every((b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)), spots = (l) => l.map((n) => [n.x, n.y]);

    await t.test('把指定的那張畫布排整齊：不是排到最近的那張，按得回去', async () => {
      const id = await page.evaluate(async () => {
        const { runTool } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), id = (await runTool('create_canvas', { title: '上線計畫', items: ['寫文案', '測試', '錄影片', '發公告', '回信'] })).ids[0], o = store.peek(id);
        store.update(id, { doc: { ...o.doc, nodes: o.doc.nodes.map((n, i) => ({ ...n, x: i * 37, y: i * 23 })) } }); await runTool('create_canvas', { title: '比較新的一張', items: ['一'] }); return id;
      }), nodes = async () => (await peek(id))[0].doc.nodes, before = spots(await nodes());
      const r = await say(page, '幫我把「上線計畫」這張畫布排整齊'); assert.equal(r.tool, 'organize_canvas'); assert.equal(r.error, undefined); assert.match(r.message, /「上線計畫」.*移動了 \d 個/); assert.match(r.card, /上線計畫/); assert.ok(apart(await nodes()), '排完不會疊在一起');
      await undo(page); assert.deepEqual(spots(await nodes()), before);
      const add = await say(page, '在上線計畫這張畫布上貼：先訪談、再畫草圖'); assert.equal(add.error, undefined, JSON.stringify(add)); assert.match(add.message, /2 樣東西到「上線計畫」/); assert.match(add.open, /\?at=/, '打開就看得到剛貼的'); assert.equal((await nodes()).length, 7);
    });
    await t.test('一次貼三張到靈感牆；分組真的分得開，照顏色分每一堆同一個顏色', async () => {
      const r = await say(page, '在靈感牆貼：新增語音速記、整理本週計畫、建立 WebDAV 備份'); assert.equal(r.tool, 'create_sticky'); assert.match(r.message, /「我的靈感牆」貼了 3 張/); assert.deepEqual(r.made.map((o) => o.content), ['新增語音速記', '整理本週計畫', '建立 WebDAV 備份']); assert.ok(apart(r.made)); await undo(page); assert.ok((await peek(r.ids)).every((o) => !o || o.deletedAt));
      const g = await say(page, '把便利貼分組'); assert.equal(g.error, undefined); assert.match(g.message, /「我的靈感牆」依.*分成 [2-9] 堆/); assert.match(g.open, /\?at=all/); await undo(page);
      const c = await say(page, '照顏色分組'), by = new Map(); assert.match(c.message, /依顏色分成/); for (const o of c.made) by.set(o.zoneId, (by.get(o.zoneId) || new Set()).add(o.color)); assert.ok([...by.values()].every((x) => x.size === 1), '同一區都是同一個顏色'); assert.ok(apart(c.made));
      await go(c.open, '.sw-host .cv-node'); assert.ok(await page.evaluate((id) => { const s = window.__wall.surface, n = s.node(id), a = s.toScreen(n.x, n.y); return a.x > -20 && a.y > -20 && a.x < s.el.clientWidth && a.y < s.el.clientHeight; }, c.ids[0]), '打開就看得到排好的'); await undo(page);
    });
    await t.test('把紀錄畫成圖：上個月的支出是圓環，每天的是折線，日期不會被切成「1…」', async () => {
      const r = await say(page, '把上個月的支出畫成圓餅圖'); assert.equal(r.tool, 'draw_my_data'); assert.equal(r.error, undefined); assert.match(r.message, /畫好了「\d+ 月的支出」：NT\$ [\d,]+，/); await go(r.open, '.cht[data-kind=donut] path'); assert.match(await page.locator('.cz-ph').first().innerText(), /月的支出/);
      const d = await say(page, '畫一張這個月每天支出的折線圖'); await page.setViewportSize({ width: 1440, height: 900 }); await go(d.open, '.cht[data-kind=line] .cht-line'); const names = await page.evaluate(() => [...document.querySelectorAll('.cht text')].map((x) => x.textContent)); assert.ok(names.some((x) => /^\d+\/\d+$/.test(x)), names.join('|')); assert.ok(!names.some((x) => x.endsWith('…')), names.join('|')); await page.setViewportSize({ width: 390, height: 844 });
    });
    await t.test('做一份畢業專題的簡報：第一張是封面，第二張是大綱，每一節都有頁', async () => {
      const r = await say(page, '做一份畢業專題的簡報'), [o] = r.made, all = o.slides || o.doc?.slides || o.pages, text = (p) => JSON.stringify(p); assert.equal(r.tool, 'create_slides'); assert.equal(o.title, '畢業專題'); assert.ok(all.length > 5, Object.keys(o).join()); assert.match(text(all[0]), /畢業專題/); assert.match(text(all[1]), /大綱/); await go(r.open, '.cz-pane, .sh-pane');
    });
    await t.test('把專案的任務依優先順序排好：看板和清單一起換，重要的在前，按得回去', async () => {
      const pid = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), p = store.create('project', { title: '搬家', status: 'active' }); for (const [title, priority] of [['拍照留底', 'low'], ['簽約', 'critical'], ['打包', 'normal']]) store.create('task', { title, projectId: p.id, priority, status: 'todo' }); return p.id; });
      const r = await say(page, '把搬家專案的任務依優先順序排好'); assert.equal(r.tool, 'sort_project_tasks'); assert.equal(r.error, undefined); assert.match(r.message, /「搬家」.*第一件是「簽約」/); assert.deepEqual(r.data.順序, ['簽約', '打包', '拍照留底']); assert.match(r.card, /1\. 簽約・重要/);
      const sorts = (o) => (o.views || []).filter((v) => ['board', 'list'].includes(v.type)).map((v) => v.sort?.[0]?.field); assert.deepEqual(sorts((await peek(pid))[0]), ['priority', 'priority']); await go(r.open, '.pj-work'); assert.match((await page.locator('.pj-work').innerText()).replace(/\s+/g, ' '), /簽約.*打包.*拍照留底/); await undo(page); assert.ok(sorts((await peek(pid))[0]).every((x) => x !== 'priority'));
    });
    await t.test('把三個專案的任務畫成甘特圖：三個都在同一張上，可以只看其中一個', async () => {
      const r = await say(page, '把三個專案的任務畫成甘特圖'); assert.equal(r.open, '#/projects/gantt'); assert.equal(r.ids.length, 3); await go(r.open, '.pj-gantt .vw'); const body = () => page.locator('.pj-gantt .vw').innerText(), names = r.made.map((p) => p.title); const all = await body(); for (const n of names) assert.ok(all.includes(n), `甘特圖上要有「${n}」`);
      await page.locator('.pj-picks').getByRole('button', { name: names[0] }).click(); await page.waitForTimeout(400); const some = await body(); assert.notEqual(some.includes(names[0]) && some.includes(names[1]) && some.includes(names[2]), true, '按了名字，只留下選的那些');
      const one = await say(page, `把${names[1]}畫成甘特圖`); assert.match(one.open, new RegExp(`#/projects/${one.ids[0]}\\?v=`));
    });
    await t.test('回放知識圖譜、看孤兒筆記、換待辦清單的順序', async () => {
      const g = await say(page, '回放我這一年的知識圖譜'); assert.equal(g.open, '#/brain?play=1'); const l = await say(page, '看孤兒筆記'); assert.equal(l.open, '#/notes/smart/orphan'); assert.match(l.message, new RegExp(`有 ${l.data.length} 則`)); await go(l.open, '.sh-pane'); await page.waitForFunction((t) => document.body.innerText.includes(t), l.data[0].標題);
      const set = () => page.evaluate(async () => (await import('/chizu/core/settings.mjs')).settings.peek('tasks.sort', 'smart')); const s = await say(page, '把任務依優先順序排好'); assert.equal(s.tool, 'sort_tasks'); assert.equal(await set(), 'priority'); await undo(page); assert.equal(await set(), 'smart');
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
