// 芝芝懸浮助手：懸浮按鈕、迷你對話、側邊、快捷指令、依頁面給操作、健康與收支要先開放。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', G: 'core/settings.mjs', N: 'shell/state.mjs', T: 'core/time.mjs', K: 'shell/ask.mjs', U: 'ai/status.mjs' };
await withBrowser(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/tasks') => {
    const p = await open({ size, path: '/chizu/#/today', clock: '14:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.td-ask input',{timeout:20000});
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; return (${fn})(m, ${JSON.stringify(a ?? null)}); })`);
    p.go = async (h, w = 600) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(w); };
    p.ids = await p.S(({ S, T }) => { const t = T.today(), mk = (k, o) => S.create(k, o).id; return { a: mk('task', { title: '完成報告', due: t }), b: mk('task', { title: '買牛奶', due: T.addDays(t, 1) }), e: mk('event', { title: '日文課', startAt: T.atISO(T.addDays(t, 1), '10:00'), endAt: T.atISO(T.addDays(t, 1), '12:00') }), n: mk('note', { title: '拍照筆記', blocks: ['使用iPhone拍照,很清楚', '- 先擦鏡頭', '- 打開格線', '', ''].map((content, i) => ({ id: 'b' + i, type: 'paragraph', content })) }) }; });
    if (hash !== '#/today') await p.go(hash, 800); return p;
  };
  const wait = (p, ms = 350) => p.waitForTimeout(ms), fab = (p) => p.locator('.sh-fab'), mini = (p) => p.locator('.sh-mini'), cmd = (p) => p.locator('.sh-cmd'), has = (l) => l.count().then((n) => n > 0), clean = async (p) => assert.deepEqual([...(await overflow(p)), ...p.errors], []), way = async (p, v) => { await p.S(({ N }, v) => N.callAI(v), v);
    if (v === 'cmd') {
      // 輸入框先就緒，操作選項需要等對應模組；慢載入期間的輸入由 command-early 另測。
      await p.waitForFunction(() => document.activeElement?.matches('.sh-cmd input') &&
        document.querySelector('.sh-cmd [role=option]'), null, {timeout:12000});
    } else await wait(p, 500); };
  const drag = async (p, dx, dy) => { const b = await fab(p).boundingBox(), x = b.x + 27, y = b.y + 27; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); return () => p.mouse.up(); };
  await Promise.all([
    T('懸浮按鈕：每一頁都在，首頁看得到輸入卡時先不出來；可以拖到左邊、收起來、放回來', async () => {
      const p = await start('desktop', '#/today'); assert.equal(await has(fab(p)), false, '首頁自己就有芝芝'); await p.go('#/tasks', 800); await fab(p).waitFor(); assert.equal(await has(fab(p)), true); const right = await fab(p).boundingBox();
      await (await drag(p, -900, -200))(); await wait(p); const left = await fab(p).boundingBox(); assert.ok(left.x < right.x - 600, '吸到左邊'); assert.equal(await p.S(({ G }) => G.get('ai.at').x), 0); assert.equal(await has(mini(p)), false, '拖曳不會順便打開');
      await fab(p).focus(); await p.keyboard.press('ArrowRight'); await wait(p); assert.ok((await fab(p).boundingBox()).x > left.x + 600, '方向鍵也能移'); await p.S(({ G }) => G.set('ai.at', undefined)); await wait(p, 300);
      const main = await p.locator('.sh-main').boundingBox(), b = await fab(p).boundingBox(), up = await drag(p, main.x + main.width / 2 - b.x - 27, 700); await wait(p, 100); assert.equal(await has(p.locator('.sh-fab-x.is-over')), true); await up(); await wait(p); assert.equal(await has(fab(p)), false); assert.equal(await has(p.locator('.sh-cat')), true, '收起來之後標題右邊還有一顆');
      await p.getByRole('button', { name: '放回來' }).click(); await wait(p); assert.equal(await has(fab(p)), true); await p.go('#/chat', 800); assert.equal(await has(fab(p)), false, '整頁對話裡不重複放'); await clean(p);
    }),
    T('長按選單：四種叫法，可以換「點一下時打開」哪一種；手機沒有側邊助手', async () => {
      const p = await start(); await fab(p).click({ button: 'right' }); await wait(p, 250); assert.deepEqual((await p.getByRole('menuitem').allInnerTexts()).slice(0, 4).map((s) => s.split('\n')[0].trim()), ['迷你對話', '側邊助手', '完整對話', '快捷指令']);
      await p.getByRole('menuitem', { name: '點一下時打開' }).click(); await p.getByRole('menuitemradio', { name: '側邊助手' }).click(); await wait(p, 300); await fab(p).click(); await wait(p, 700); assert.equal(await has(p.locator('.sh-ai .ch.is-dock')), true); assert.equal(await has(fab(p)), false, '側邊開著時不用再放一顆');
      await p.keyboard.press('Control+j'); await wait(p); assert.equal(await has(p.locator('.sh-ai')), false, '同一組按鍵收起來');
      const m = await start('phone'); await fab(m).click({ button: 'right' }); await wait(m, 300); assert.equal(await has(m.getByRole('menuitem', { name: '側邊助手' })), false); await m.getByRole('menuitem', { name: '完整對話' }).click(); await wait(m, 700); assert.equal(await m.evaluate(() => location.hash), '#/chat'); await clean(p); await clean(m);
    }),
    T('迷你對話：不離開這一頁，操作跟著頁面換；按 Esc 收起來', async () => {
      const p = await start(); await fab(p).click(); await mini(p).getByRole('button',{name:'先做哪一件'}).waitFor(); assert.equal(await p.evaluate(() => location.hash), '#/tasks'); assert.deepEqual((await p.locator('.ch-acts button').allInnerTexts()).map((s) => s.trim()), ['先做哪一件', '排進空檔', '過期的有哪些', '這週要做什麼']);
      await p.go('#/calendar', 800); assert.ok((await p.locator('.ch-acts button').allInnerTexts()).some((s) => s.includes('找空檔'))); await mini(p).getByRole('button', { name: '明天有什麼事' }).click(); await mini(p).getByText(/日文課/).first().waitFor({timeout:12000}); assert.match(await mini(p).innerText(), /日文課/);
      await p.go('#/notes/' + p.ids.n, 1000); await mini(p).getByRole('button', { name: '排版' }).click(); await wait(p, 700); assert.match(await mini(p).innerText(), /改成清單/); assert.equal(await p.S(({ S }, id) => S.get(id).blocks.length, p.ids.n), 5, '還沒同意就不動'); await mini(p).getByRole('button', { name: '套用', exact: true }).click(); await wait(p, 700);
      assert.deepEqual(await p.S(({ S }, id) => S.get(id).blocks.map((b) => b.type + ':' + b.content), p.ids.n), ['paragraph:使用 iPhone 拍照，很清楚', 'bullet:先擦鏡頭', 'bullet:打開格線']); await mini(p).getByRole('button', { name: '復原' }).click(); await wait(p); assert.equal(await p.S(({ S }, id) => S.get(id).blocks.length, p.ids.n), 5);
      await p.keyboard.press('Escape'); await wait(p); assert.equal(await has(mini(p)), false); await clean(p);
    }),
    T('手機的迷你對話停在底欄上面；標題往下拉收起、往上推變整頁', async () => {
      const p = await start('phone'), pull = async (dy) => { const b = await p.locator('.sh-mini .ch-h').boundingBox(), x = b.x + b.width / 2, y = b.y + 8; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + dy / 2, { steps: 4 }); await p.mouse.move(x, y + dy, { steps: 4 }); await p.mouse.up(); await wait(p, 600); };
      await fab(p).click(); await wait(p, 900); const m = await mini(p).boundingBox(), bar = await p.locator('.sh-bar').boundingBox(); assert.ok(m.y + m.height <= bar.y + 1); assert.ok(m.y > 200, '上面還看得到原本的內容'); await pull(120); assert.equal(await has(mini(p)), false);
      await fab(p).click(); await wait(p, 700); assert.equal(await p.evaluate(() => window.WOS.handleBack()), true); await wait(p); assert.equal(await has(mini(p)), false, '返回鍵先收起來'); await fab(p).click(); await wait(p, 700); await pull(-120); assert.equal(await p.evaluate(() => location.hash), '#/chat'); await clean(p);
    }),
    T('快捷指令：先看再做；要改要刪都有預覽，做完可以復原', async () => {
      const p = await start('desktop', '#/calendar'), type = async (t, ms = 650) => { await p.keyboard.press('Control+a'); await p.keyboard.type(t); await wait(p, ms); }, due = (k) => p.S(({ S, T }, id) => { const o = S.get(id); return o && !o.deletedAt ? T.diffDays(T.today(), o.due) : null; }, p.ids[k]);
      await way(p, 'cmd'); assert.ok(await has(cmd(p).getByRole('option', { name: '找空檔' }))); await type('把完成報告改到後天'); await cmd(p).locator('.sh-cmd-p').waitFor({ timeout: 12000 }); assert.match(await cmd(p).innerText(), /後天/); assert.equal(await due('a'), 0, '還沒按就不改'); await p.keyboard.press('Enter'); await wait(p, 600); assert.equal(await due('a'), 2); assert.equal(await has(cmd(p)), false);
      await p.getByRole('button', { name: '復原' }).last().click(); await wait(p); assert.equal(await due('a'), 0); await way(p, 'cmd'); await type('刪除買牛奶'); await cmd(p).locator('.sh-cmd-p').waitFor({ timeout: 12000 }); assert.match(await cmd(p).innerText(), /移到垃圾桶/); await cmd(p).getByRole('button', { name: '刪除', exact: true }).click(); await wait(p, 600); assert.equal(await due('b'), null);
      await way(p, 'cmd'); await type('明天有什麼事'); await cmd(p).locator('.sh-cmd-p').waitFor({ timeout: 12000 }); await p.keyboard.press('Enter'); await cmd(p).getByText(/日文課/).first().waitFor({ timeout: 12000 }); assert.match(await cmd(p).innerText(), /日文課/); await type('番茄'); assert.ok(await has(cmd(p).getByRole('option', { name: /打開專注/ }))); await type('冰箱好像怪怪的'); assert.ok(await has(cmd(p).getByRole('option', { name: /新增待辦/ })), '沒把握的列成選項'); await cmd(p).getByRole('option', { name: /放進收件箱/ }).click(); await wait(p, 500); assert.equal(await p.S(({ S }) => S.all('inbox').length), 1);
      await way(p, 'cmd'); assert.ok(await has(cmd(p).getByRole('option', { name: '把完成報告改到後天' })), '最近用過'); await p.keyboard.press('ArrowDown'); assert.equal(await cmd(p).locator('[role=option]').nth(1).getAttribute('aria-selected'), 'true'); await p.keyboard.press('Escape'); await wait(p); assert.equal(await has(cmd(p)), false); await clean(p);
    }),
    T('首頁說一句要改的話，先開快捷指令給你看', async () => {
      const p = await start('phone', '#/today'); await p.locator('.td-ask input').fill('把完成報告改到後天'); await p.locator('.td-ask input').press('Enter'); await cmd(p).getByRole('button',{name:'套用'}).waitFor({timeout:12000}); assert.equal(await has(cmd(p)), true); assert.match(await cmd(p).innerText(), /修改待辦[\s\S]*後天/); await cmd(p).getByRole('button', { name: '套用' }).click(); await wait(p, 500); assert.equal(await p.S(({ S, T }, id) => T.diffDays(T.today(), S.get(id).due), p.ids.a), 2); await clean(p);
    }),
    T('健康、收支：沒開放就只說明；允許之後才列出操作，也能收回', async () => {
      const p = await start('tablet', '#/health'); await fab(p).click(); await mini(p).getByRole('button',{name:'允許',exact:true}).waitFor(); assert.match(await mini(p).innerText(), /健康紀錄沒有開放給芝芝/); assert.equal(await has(p.locator('.ch-acts button')), false); await mini(p).getByRole('button', { name: '允許', exact: true }).click(); await wait(p, 500);
      assert.equal(await p.S(({ G }) => G.get('ai.read').health), 'ask'); assert.ok(await has(mini(p).getByRole('button', { name: '這七天怎麼樣' }))); await p.getByRole('button', { name: '收回' }).click(); await wait(p, 400); assert.equal(await p.S(({ G }) => G.get('ai.read', null)), null); assert.match(await mini(p).innerText(), /沒有開放給芝芝/); await p.go('#/ledger', 900); assert.match(await mini(p).innerText(), /財務紀錄沒有開放給芝芝/); await clean(p);
    }),
    T('右側小工具：桌面才有，和芝芝共用一欄；挑過的會記住', async () => {
      const p = await start('desktop', '#/settings/ui'); await p.getByRole('switch', { name: '右側小工具' }).click(); await wait(p, 900); assert.deepEqual(await p.locator('.td-side-b h3').allInnerTexts().then((l) => l.map((s) => s.trim())), ['今日行程', '今日待辦', '專注計時']); await p.go('#/notes', 700); assert.equal(await has(p.locator('.td-side')), true, '換頁還在');
      await p.getByRole('button', { name: '選擇小工具' }).click(); await wait(p, 300); await p.getByRole('checkbox', { name: '專注計時' }).click(); await p.keyboard.press('Escape'); await wait(p, 400); assert.equal(await p.locator('.td-side-b > .td-c').count(), 2); await way(p, 'side'); assert.equal(await has(p.locator('.td-side')), false); assert.equal(await has(p.locator('.sh-ai .ch')), true); await clean(p);
    })
  ].filter(Boolean));
});
