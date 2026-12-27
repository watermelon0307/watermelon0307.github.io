// 設定、垃圾桶、時光機。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', R: 'core/registry.mjs', G: 'core/settings.mjs', C: 'core/checkpoint.mjs', B: 'core/blobs.mjs', K: 'core/secrets.mjs', D: 'modules/trash/data.mjs', L: 'ai/rules.mjs', A: 'core/samples.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', seed, hash = '#/today') => {
    const p = await open({ size, path: '/chizu/#/today', clock: '10:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page');
    // 首頁可以先顯示，但要等所有模組都登記完成，才能核對完整的設定清單。
    await p.waitForFunction(async () => !(await import('/chizu/shell/state.mjs')).booting.value);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.hash = () => p.evaluate(() => location.hash); p.go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(500); }; if (seed) p.id = await p.S(seed); await p.go(hash); return p;
  };
  const wait = (p, ms = 400) => p.waitForTimeout(ms), btn = (p, name, o = {}) => p.getByRole('button', { name, ...o });
  await Promise.all([
    T('設定：八個分類、搜尋、每一節都打得開；手機先清單再進去；舊的網址照樣到得了', async () => {
      const p = await start('phone', null, '#/settings'), ids = await p.S(({ R }) => [...R.modules.values()].flatMap((m) => (m.settings || []).map((s) => s.id))); await p.waitForSelector('.se-nav b'); assert.ok(ids.length >= 18); assert.deepEqual(await p.locator('.se-nav b').allInnerTexts(), ['芝芝的起司罐', '個人化', '介面與操作', '通知與提醒', 'AI 與語音', '隱私與安全', '資料與同步', '帳號與會員']);
      await p.getByPlaceholder('找設定').first().fill('推播'); await wait(p); assert.deepEqual(await p.locator('.se-nav b').allInnerTexts(), ['通知']); await p.locator('.se-nav a').click(); await wait(p); assert.equal(await p.hash(), '#/settings/remind'); assert.equal(await p.locator('.se-d h1').innerText(), '通知與提醒');
      for (const id of ids) { await p.go('#/settings/' + id); await p.waitForSelector('.se-p > *').catch(e => { throw new Error('載入設定頁「' + id + '」逾時', { cause: e }); });
        assert.equal(await p.locator('.se-d .cz-note.t-bad').count(), 0, id); assert.deepEqual(await overflow(p), [], id + ' 太寬'); }
      const at = []; for (const id of ['alerts', 'privacy', 'you', 'look', 'calendar', 'keys', 'about']) { await p.go('#/settings/' + id); at.push(await p.locator('.se-d h1').innerText()); } assert.deepEqual(at, ['通知與提醒', '隱私與安全', '芝芝的起司罐', '個人化', '日程', '快捷鍵', '帳號與會員']);
      await btn(p, '返回').first().click(); await wait(p); assert.equal(await p.hash(), '#/settings'); assert.deepEqual(p.errors, []);
    }),
    T('起司罐：稱呼、自我介紹、記得的事加改刪和單獨關掉；側邊欄藏一個、底欄換一格', async () => {
      const p = await start('desktop', null, '#/settings/you'); await p.getByLabel('怎麼稱呼你').last().fill('小魚'); await p.getByLabel('關於你').last().fill('養了兩隻貓'); await btn(p, '新增',{exact:true}).first().click();
      const editor=p.getByRole('textbox',{name:'記憶內容',exact:true});
      await editor.fill('對花生過敏');
      await btn(p,'儲存',{exact:true}).click();
      await editor.waitFor({state:'detached'});
      assert.deepEqual(await p.S(({ G }) => [G.peek('ai.call'), G.peek('ai.about'), G.peek('ai.memory')[0].text]), ['小魚', '養了兩隻貓', '對花生過敏']);
      const said = () => p.S(async () => (await import('/chizu/ai/context.mjs')).systemPrompt((await import('/chizu/ai/personas.mjs')).personaOf('chizu'))); assert.match(await said(), /小魚[\s\S]*對花生過敏/); await p.getByRole('switch', { name: /使用「對花生過敏/ }).click(); await wait(p); assert.doesNotMatch(await said(), /花生/); await p.getByRole('switch', { name: /使用「對花生過敏/ }).click(); await wait(p);
      await btn(p, /^忘掉/).click(); await wait(p); assert.equal(await p.S(({ G }) => (G.peek('ai.memory') || []).length), 0); await btn(p, '復原').click(); await wait(p); assert.equal(await p.S(({ G }) => G.peek('ai.memory').length), 1);
      await p.go('#/settings/nav'); const main = p.locator('.se-d'), nav = () => p.locator('.sh-nav').first().innerText(); assert.match(await nav(), /手帳/); await main.getByRole('button', { name: /隱藏.*手帳|手帳.*隱藏/ }).first().click(); await wait(p, 500); assert.doesNotMatch(await nav(), /手帳/); assert.ok(!(await p.S(({ G }) => JSON.stringify(G.peek('nav.tree')))).includes('journal')); await btn(p, /底欄第 2 格/).click(); await wait(p); await p.getByRole('menuitemcheckbox', { name: '待辦', exact: true }).or(p.getByRole('menuitem', { name: '待辦', exact: true })).or(p.getByRole('menuitemradio', { name: '待辦', exact: true })).first().click(); await wait(p); assert.equal((await p.S(({ G }) => G.peek('nav.bar')))[1], 'tasks');
    }),
    T('快捷鍵：改一個、撞到會換過來、瀏覽器的不能用、拿掉、改回', async () => {
      const p = await start('desktop', null, '#/settings/keys'); await btn(p, '改「新增日程」的快捷鍵').click(); await wait(p); await p.keyboard.press('Control+w'); await wait(p, 100); assert.ok(await btn(p, '用這組').isDisabled()); await p.keyboard.press('k'); await wait(p, 100); assert.ok(await btn(p, '用這組').isDisabled()); await p.keyboard.press('Alt+d'); await wait(p, 100); await btn(p, '換過來').click(); await wait(p); assert.deepEqual(await p.S(({ G }) => Object.values(G.peek('keys.custom')).sort()), ['', 'alt+d']);
      await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Alt+d'); await wait(p, 600); assert.ok(await p.locator('.sh-slot-overlay, .cz-over').count() > 0 || (await p.hash()) !== '#/settings/keys', '新的快捷鍵有用'); await p.go('#/today'); await p.keyboard.press('Escape'); await p.go('#/settings/keys'); await btn(p, '改回原本的', { exact: true }).click(); await wait(p); assert.equal(await p.S(({ G }) => G.peek('keys.custom') || null), null);
    }),
    T('金鑰：存、只看得到結尾、改網站、刪掉；資料權限讀取和修改分開，敏感的要再確認', async () => {
      const p = await start('desktop', null, '#/settings/privacy'), box = p.locator('.se-d'); await box.locator('.cz-sec').filter({ has: p.getByRole('heading', { name: '金鑰', exact: true }) }).getByRole('button', { name: '新增' }).click(); await wait(p); await p.getByLabel('名稱').last().fill('測試服務'); await p.getByLabel('金鑰', { exact: true }).last().fill('abcdefgh12345678'); await p.getByLabel('限定網站').last().fill('https://api.example.com/v1'); await btn(p, '儲存', { exact: true }).click(); await wait(p, 700); const t = await box.innerText(); assert.match(t, /測試服務/); assert.match(t, /只送到 api\.example\.com/); assert.ok(!t.includes('abcdefgh')); assert.equal(await p.S(({ G }) => JSON.stringify(G.dump()).includes('abcdefgh')), false);
      await btn(p, '刪除 測試服務').click(); await wait(p); await btn(p, '刪除', { exact: true }).last().click(); await wait(p, 600); assert.equal((await p.S(({ K }) => K.secrets.list())).length, 0);
      const pick = async (name, v) => { await box.getByRole('button', { name, exact: true }).click(); await wait(p, 250); await p.locator('.cz-menu, .cz-pop, .cz-sheet').last().getByText(v, { exact: true }).click(); await wait(p, 350); }, st = (k) => p.S(({ G, a }) => G.peek(a) || {}, k);
      assert.deepEqual(await p.S(async ({ S, R }) => { const n = S.create('note', { title: '甲' }), h = S.create('health', { title: '睡眠' }); return [R.readStateOf(n), R.canLeave(n), R.canShareWithAI(n), R.canShareWithAI(n, new Set(['know'])), R.readStateOf(h), R.canLeave(h)]; }), ['ask', true, false, true, 'off', false]);
      await pick('讀取待辦與日程', '允許'); assert.deepEqual(await st('ai.read'), { plan: 'allow' }); assert.deepEqual(await st('ai.write'), {}, '改讀取不會動到修改'); await pick('讀取筆記與知識庫', '關閉'); assert.ok(await box.getByRole('button', { name: '修改筆記與知識庫', exact: true }).isDisabled(), '不能讀就不能改');
      await pick('讀取健康紀錄', '先問我'); await wait(p); assert.equal((await st('ai.read')).health, undefined, '還沒確認'); await btn(p, '開啟', { exact: true }).last().click(); await wait(p); assert.equal((await st('ai.read')).health, 'ask');
      await box.getByRole('button', { name: /^待辦與日程/ }).click(); await wait(p, 250); await p.locator('.cz-menu').last().getByText('專案', { exact: true }).click(); await wait(p); assert.equal(await p.S(({ G }) => G.peek('ai.kinds').project), false); assert.match(await box.innerText(), /不含專案/);
    }),
    T('垃圾桶：放回一個、整批放回、永久刪除、到期自動清掉；沒人用的檔案才收走', async () => {
      const p = await start('phone', ({ S }) => { const l = ['甲', '乙', '丙', '丁'].map((title) => S.create('note', { title }).id); S.remove(l.slice(0, 3)); S.remove(l[3]); S.update(l[3], { deletedAt: '2020-01-01T00:00:00Z' }); return l; }, '#/trash'); await p.locator('.tr-m').first().click(); await wait(p, 200); await p.locator('.tr-row.is-sub').first().getByRole('button', { name: '放回去' }).click(); await wait(p); assert.equal(await p.S(({ S }) => S.all('note').length), 1);
      await btn(p, /永久刪除「/).first().click(); await wait(p); await btn(p, '永久刪除', { exact: true }).click(); await wait(p, 700); assert.equal(await p.S(({ S }) => S.everything({ trash: true }).length), 2); await p.S(({ D }) => D.auto()); assert.equal(await p.S(({ S }) => S.everything({ trash: true }).length), 1); await btn(p, '放回去', { exact: true }).click(); await wait(p, 500); assert.match(await p.locator('.cz-page').innerText(), /垃圾桶是空的/); assert.deepEqual(await overflow(p), []);
      assert.deepEqual(await p.S(async ({ S, B, D }) => { const { db } = await import('/chizu/core/db.mjs'), a = await B.blobs.put(new Blob(['a'])), b = await B.blobs.put(new Blob(['b'])); for (const x of [a, b]) { const r = await db.get('blobs', x.id || x); await db.write('blobs', [{ ...r, at: '2020-01-01T00:00:00Z' }]); } S.create('note', { title: '有圖', cover: { blob: a.id || a } }); const n = await D.sweep(); return [n, (await B.blobs.all()).length]; }), [1, 1]);
    }),
    T('時光機：退回單獨一步；每天一份、看差別、換回一個、整個換回再復原', async () => {
      const p = await start('desktop', async ({ S, C }) => { const a = S.create('note', { title: '原本的名字' }, { label: '寫了筆記' }).id, b = S.create('task', { title: '會不見的' }).id; await C.checkpoint('改之前', { keep: true }); S.update(a, { title: '改過的' }, { label: '改了名字' }); S.create('note', { title: '後來的' }); S.remove(b); return [a, b]; }, '#/history'), [a, b] = p.id; await p.locator('.hs-steps li').filter({ hasText: '改了名字' }).getByRole('button', { name: '退回' }).click(); await wait(p); assert.equal(await p.S(({ S, a: x }) => S.peek(x).title, a), '原本的名字'); assert.ok(await p.S(({ S, a: x }) => !!S.peek(x).deletedAt, b), '其他步不動'); await p.S(({ S }) => S.redo()); await wait(p, 100);
      await p.go('#/history/days'); await p.locator('.hs-row').filter({ hasText: '改之前' }).locator('button').first().click(); await wait(p, 700); assert.deepEqual((await p.locator('.hs-sec h2').allInnerTexts()).map((s) => s.replace(/\s/g, '')), ['後來不見的1', '後來改過的1', '後來多的1']); await btn(p, '放回來').click(); await wait(p); assert.equal(await p.S(({ S, a: x }) => S.peek(x).deletedAt, b), null); await btn(p, '整個換回').click(); await wait(p); await btn(p, '回到那時候').click(); await wait(p, 800); assert.deepEqual(await p.S(({ S }) => S.everything().map((o) => o.title).sort()), ['原本的名字', '會不見的'].sort()); assert.match(await p.locator('.cz-page').innerText(), /和現在一樣/); await p.S(({ S }) => S.undo()); assert.ok(await p.S(({ S }) => S.all('note').some((n) => n.title === '後來的')));
      assert.equal(await p.S(async ({ C }) => (await C.listCheckpoints()).length), 2, '換回之前先留一份'); assert.deepEqual(p.errors, []);
    }),
    T('用說的：打開設定、安靜時段、垃圾桶找回、留一份', async () => {
      const p = await start('desktop', ({ S }) => { const o = S.create('note', { title: '日本行程' }); S.remove(o.id); return o.id; }), say = (t) => p.S(async ({ L, R, a }) => { const r = (await L.plan(a))[0]; return r && [r.tool.name, r.args]; }, t); assert.deepEqual(await say('打開通知設定'), ['open_settings', { section: '通知與提醒' }]); assert.deepEqual(await say('安靜時段改成晚上11點到早上7點半'), ['set_quiet_hours', { from: '23:00', to: '07:30', on: true }]); assert.deepEqual(await say('把日本行程救回來'), ['restore_from_trash', { target: p.id }]);
      assert.equal(await p.S(async ({ R, S, a }) => { await R.runTool('restore_from_trash', { target: a }, { source: 'user' }); return S.peek(a).deletedAt; }, p.id), null); assert.equal(await p.S(async ({ R, G }) => { await R.runTool('set_quiet_hours', { from: '22:00' }, { source: 'user' }); return G.peek('remind.quiet').from; }), '22:00'); assert.match((await p.S(({ R }) => R.runTool('save_checkpoint', {}, { source: 'user' }))).message, /留好了/);
    })
  ]);
});
