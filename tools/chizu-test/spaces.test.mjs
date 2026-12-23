// 空間與情境：切換記得住也回得來、鎖著的看不到但不會不見、情境結束恢復原樣、自動切換要自己打開。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const at = (iso) => `{ const R = Date, off = new R('${iso}').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }`;
const mine = (e) => !/\/modules\/(?!planner|spaces)/.test(e) && !/^console (?:Failed to load resource|範例沒有放成功)/.test(e);                 // 只看自己的：別的模組正在改、暫時缺檔時不算
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today', init: at('2026-12-23T10:00:00+08:00') }); await page.waitForSelector('.sp-sw');
  await page.evaluate(async () => {
    const [{ store }, { settings }, reg, router, search, space, guard, ctx] = await Promise.all(['core/store', 'core/settings', 'core/registry', 'core/router', 'core/search', 'modules/spaces/space', 'modules/spaces/guard', 'modules/spaces/context'].map((p) => import('/chizu/' + p + '.mjs')));
    window.T = { store, settings, reg, router, search, space, guard, ctx }; window.now = () => ({ space: settings.peek('space', null), theme: settings.peek('theme.id'), pins: settings.peek('nav.pins'), layout: settings.peek('today.layout'), persona: settings.peek('ai.persona'), hash: router.route.peek().hash, tabs: router.tabs.peek().map((t) => t.hash), split: router.split.peek() });
  });
  const run = (fn, arg) => page.evaluate(fn, arg), pick = async (name) => { await page.click('.sp-sw'); await page.locator('[role^=menuitem]', { hasText: name }).first().click(); await page.waitForFunction((n) => T.space.nowSpace().title === n, name); };

  await test('從側欄換到「學習」，配色、側欄、分頁、助手都換；回來就是離開前的樣子', async () => {
    await run(async () => { const { settings, router } = T; settings.set('theme.id', 'berry'); settings.set('nav.pins', ['today', 'notes']); router.go('#/calendar'); router.openSplit('#/tasks'); }); const before = await run(() => now());
    await pick('學習'); const study = await run(() => now()); assert.equal(study.space, 'space_study'); assert.equal(study.hash, '#/academy'); assert.equal(study.theme, 'sea'); assert.ok(study.pins.includes('academy')); assert.equal(study.persona, 'teacher'); assert.equal(study.split, null); assert.equal(study.layout, 'study');
    await run(() => T.router.go('#/cards')); await pick('平常'); const back = await run(() => now()); assert.deepEqual({ ...back, persona: 0 }, { ...before, persona: 0 }); assert.equal(back.persona, 'chizu');
    await pick('學習'); assert.equal(await run(() => now().hash), '#/cards', '再進去要停在上次的那一頁');
  });

  await test('存下現在的樣子，之後亂改也還原得回來，還原也能復原', async () => {
    const r = await run(async () => { const { settings, space, store } = T, s = () => settings.peek('theme.id'); settings.set('theme.id', 'taro'); space.saveHere(); settings.set('theme.id', 'mint'); const undo = await space.restoreSaved(), restored = s(); store.undoStep(undo); await new Promise((r) => setTimeout(r, 300)); return [restored, s()]; });
    assert.deepEqual(r, ['taro', 'mint']);
  });

  await test('在空間裡新增的筆記和待辦，會記得是這個空間的，也放到設定好的位置', async () => {
    const r = await run(async () => {
      const { store, space } = T, f = store.create('folder', { title: '讀書' }), p = store.create('project', { title: '期末' }); space.setSpace('space_study', { home: { folderId: f.id, projectId: p.id } });
      const n = store.create('note', { title: '第一章' }), t = store.create('task', { title: '寫作業' }), other = store.create('note', { title: '同步來的' }, { source: 'sync' }), g = (o) => store.peek(o.id); const out = [g(n).spaceId, g(n).folderId === f.id, g(t).projectId === p.id, g(other).spaceId || null];
      const undone = store.undo(); return { out, undone };
    });
    assert.deepEqual(r.out, ['space_study', true, true, null]);
  });

  await test('上鎖的空間：離開後從清單、搜尋、網址都看不到，但完整資料還在；密碼對了才打開', async () => {
    const id = await run(async () => { const { store, space, guard } = T; await space.switchTo('space_private', { say: false }); const n = store.create('note', { title: '祕密的旅行計畫', markdown: '去冰島' }), rescue = await guard.setPin('space_private', '2468'); guard.open('space_private'); space.setSpace('space_private', { lock: true }); await space.switchTo(null, { say: false }); window.rescue = rescue; return n.id; });
    const see = () => run(async (id) => { const { store, reg, search } = T, o = store.peek(id), hit = await search.search('冰島'), l = Array.isArray(hit) ? hit : hit.results || hit.hits || []; return { list: store.all('note', { archived: false }).some((n) => n.id === id), all: store.all('note').some((n) => n.id === id), whole: store.all('note', { veiled: true }).some((n) => n.id === id), backup: store.everything().some((n) => n.id === id), found: l.some((r) => (r.object || r.o || r).id === id), title: reg.titleOf(o), ai: reg.canShareWithAI(o), key: JSON.stringify(o).includes('2468') }; }, id);
    const shut = await see(); assert.deepEqual(shut, { list: false, all: false, whole: true, backup: true, found: false, title: '鎖著的內容', ai: false, key: false });
    await run((id) => T.router.go('#/notes/' + id), id); await page.getByText('這裡鎖著').waitFor(); await page.getByRole('button', { name: '打開', exact: true }).click(); const box = page.getByRole('textbox', { name: '密碼' }); await box.fill('1111'); await box.press('Enter'); await page.getByText('密碼不對').waitFor(); assert.equal((await see()).list, false);
    await box.fill('2468'); await box.press('Enter'); await page.waitForFunction((id) => T.router.route.peek().hash === '#/notes/' + id && !document.body.innerText.includes('這裡鎖著'), id); const opened = await see(); assert.deepEqual([opened.list, opened.found, opened.title], [true, true, '祕密的旅行計畫']);
    assert.equal(await run(async () => { await T.space.switchTo(null, { say: false }); return T.guard.checkPin('space_private', rescue.toLowerCase(), { rescue: true }); }), true, '備用碼也打得開'); assert.equal((await see()).list, false, '離開就要再鎖上');
  });

  await test('把專案、牌組、資料庫放進上鎖的空間：裡面的也一起看不到；拿出來就全部回來', async () => {
    const r = await run(async () => {
      const { store, space, guard, search } = T, C = (k, o) => store.create(k, o, { source: 'import' }).id, p = C('project', { title: '換工作' }), d = C('deck', { title: '面試題' }), b = C('collection', { title: '公司名單', fields: [] }), f = C('folder', { title: '外層' }), f2 = C('folder', { title: '內層', parentId: f });
      const t = C('task', { title: '改履歷表', projectId: p }), inside = [t, C('task', { title: '改履歷表的照片', parentId: t }), C('card', { front: '改履歷表怎麼寫', back: '短', deckId: d }), C('record', { title: '改履歷表寄出', collectionId: b }), C('note', { title: '改履歷表心得', folderId: f2 })];
      const look = async () => { const h = await search.search('改履歷表'); return { list: inside.filter((id) => { const k = store.peek(id).kind; return store.all(k).some((o) => o.id === id); }).length, found: (Array.isArray(h) ? h : h.results || h.hits || []).length > 0 }; };
      guard.shut('space_private'); const before = await look(); space.bring([p, d, b, f], 'space_private'); await new Promise((r) => setTimeout(r, 60)); const shut = await look(), rows = space.things(space.spaceOf('space_private')).filter((o) => [p, d, b, f, f2, ...inside].includes(o.id)).length;
      const made = C('task', { title: '改履歷表的字型', projectId: p, spaceId: 'space_private' }); space.bring(p, null); await new Promise((r) => setTimeout(r, 60)); const along = store.peek(made).spaceId; space.bring([d, b, f], null); await new Promise((r) => setTimeout(r, 60)); return { before, shut, rows, along, after: await look() };
    });
    assert.deepEqual(r, { before: { list: 5, found: true }, shut: { list: 0, found: false }, rows: 4, along: null, after: { list: 5, found: true } });
  });

  await test('在平常的樣子裡開著那一間的筆記和對話，鎖上後都從畫面上拿掉', async () => {
    const id = await run(async () => {
      const { store, guard, router } = T, own = { spaceId: 'space_private' }, chat = await import('/chizu/modules/chat/session.mjs'); guard.open('space_private');
      const c = store.create('chat', { title: '極光的事', messages: [{ role: 'user', text: '極光要幾月看' }], ...own }, { source: 'import' }), n = store.create('note', { title: '極光筆記', markdown: '十月到三月', ...own }, { source: 'import' }); chat.openChat(c.id); router.go('#/chat'); return n.id;
    });
    await page.waitForFunction(() => document.body.innerText.includes('極光要幾月看'));
    await run(async () => { T.settings.set('space.lockAfter', 0); for (const h of [true, false]) { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); } }); await page.waitForFunction(() => !document.body.innerText.includes('極光'));
    await run((id) => { T.guard.open('space_private'); T.router.go('#/notes/' + id); }, id); await page.waitForFunction(() => document.body.innerText.includes('十月到三月'));
    await run(() => T.guard.shutAll()); await page.waitForFunction(() => !document.body.innerText.includes('十月到三月') && !document.body.innerText.includes('極光')); await run(() => { T.settings.set('space.lockAfter', 5); T.router.go('#/today'); });
  });

  await test('人在上鎖的空間時鎖上了：先回平常並說一聲，這時記下的東西看得到', async () => {
    await run(async () => { const { guard, space, settings } = T; guard.open('space_private'); await space.switchTo('space_private', { say: false }); settings.set('space.lockAfter', 0); const seen = (hidden) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); document.dispatchEvent(new Event('visibilitychange')); }; seen(true); seen(false); });
    await page.locator('.sp-strip').getByText('「私人」鎖上了').waitFor(); const r = await run(() => { const n = T.store.create('note', { title: '剛剛想到的' }); return { space: T.settings.peek('space'), seen: T.store.all('note', { archived: false }).some((x) => x.id === n.id) }; }); assert.deepEqual(r, { space: null, seen: true });
    await page.locator('.sp-strip').getByRole('button', { name: '打開' }).click(); await page.getByRole('textbox', { name: '密碼' }).waitFor(); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sp-pin')); await run(() => T.settings.set('space.lockAfter', undefined));
  });

  await test('鎖著的東西不出現在常用的頁面，提醒也只說時間', async () => {
    const card = await run(async () => {
      const { store } = T, o = { spaceId: 'space_private', tags: ['棗糕暗號'] }, day = '2026-12-23'; store.create('note', { title: '棗糕暗號筆記', markdown: '棗糕暗號', ...o }); store.create('task', { title: '棗糕暗號待辦', due: day, start: day, ...o }); store.create('project', { title: '棗糕暗號專案', status: 'active', ...o }); store.create('goal', { title: '棗糕暗號目標', level: 'week', status: 'active', start: day, due: day, ...o }); store.create('habit', { title: '棗糕暗號習慣', ...o });
      store.create('event', { title: '棗糕暗號行程', location: '棗糕暗號地點', startAt: day + 'T14:00:00+08:00', endAt: day + 'T15:00:00+08:00', reminders: [{ offsetMinutes: 10, text: '棗糕暗號提醒' }], checklist: [{ title: '棗糕暗號物品' }], ...o });
      const { eventReminders } = await import('/chizu/modules/calendar/extras/remind.mjs'), l = await eventReminders({ from: Date.parse(day + 'T13:00:00+08:00'), to: Date.parse(day + 'T15:30:00+08:00') }); return l.filter((c) => c.title === '上鎖的行程').map((c) => JSON.stringify(c));
    });
    assert.ok(card.length >= 1, '時間到還是要提醒'); assert.ok(card.every((c) => !c.includes('棗糕暗號')), card[0]); const leaks = [];
    for (const h of ['today', 'inbox', 'tasks', 'calendar', 'notes', 'projects', 'planner/week', 'planner/day', 'planner/review', 'habits', 'time', 'spaces', 'apps']) { await run(async (x) => { T.router.go('#/' + x); await new Promise((r) => setTimeout(r, 60)); }, h); await page.waitForFunction(() => !document.querySelector('.sh-pane .cz-skel')); if (await run(() => document.body.innerText.includes('棗糕暗號'))) leaks.push(h); } assert.deepEqual(leaks, []);
  });

  await test('情境結束時恢復原樣；中途自己改過的留著', async () => {
    const r = await run(async () => { const { settings, ctx } = T, g = (k) => settings.peek(k); settings.set('remind.quiet', { on: true, from: '23:00', to: '07:30' }); settings.set('remind.sound', true); settings.set('today.layout', 'day'); await ctx.start('exam'); const on = [g('remind.quiet').from, g('remind.sound'), g('today.layout'), g('mascot.on')]; settings.set('today.layout', 'work'); await ctx.end(); return { on, off: [g('remind.quiet').from, g('remind.sound'), g('today.layout'), g('mascot.on') ?? null], now: ctx.now() }; });
    assert.deepEqual(r.on, ['00:00', false, 'study', false]); assert.deepEqual(r.off, ['23:00', true, 'work', null]); assert.equal(r.now, null);
  });

  await test('在情境裡換空間：情境的夜晚還在，結束後才換成那個空間的樣子', async () => {
    const r = await run(async () => { const { settings, ctx, space } = T, m = () => settings.peek('theme.mode') ?? null; settings.set('theme.mode', 'light'); await ctx.start('night'); const a = m(); await space.switchTo('space_dev', { say: false }); const b = m(); await ctx.end(); const c = m(); await space.switchTo(null, { say: false }); return [a, b, c, m()]; });
    assert.deepEqual(r, ['dark', 'dark', 'light', 'light']);
  });

  await test('自動切換預設是關的；自己打開才會動，會說是哪個行程，提早結束後不會又打開', async () => {
    const first = await run(async () => { const { store, ctx } = T; store.create('event', { title: '專案週會', category: 'work', startAt: '2026-12-23T09:30:00+08:00', endAt: '2026-12-23T11:30:00+08:00' }); await ctx.tick(); return ctx.now(); }); assert.equal(first, null);
    const on = await run(async () => { const { ctx } = T; ctx.setContext('meeting', { auto: { cal: { on: true, category: 'work', word: '' } } }); await ctx.tick(); return ctx.now(); }); assert.equal(on.id, 'meeting'); assert.equal(on.by, 'rule');
    await page.locator('.sp-strip').getByText('專案週會').waitFor(); await page.locator('.sp-strip').getByRole('button', { name: '結束' }).click(); await page.waitForFunction(() => !T.ctx.now()); assert.equal(await run(async () => { await T.ctx.tick(); return T.ctx.now(); }), null);
    const mine = await run(async () => { const { ctx, settings } = T; settings.set('context.skip', undefined); await ctx.start('create'); await ctx.tick(); const id = ctx.now().id; await ctx.end(); return id; }); assert.equal(mine, 'create', '自己手動開的不能被換掉');
  });

  await test('休息日自動開始「休假」要自己打開；時間到的情境先用，結束後再回到休假', async () => {
    const r = await run(async () => {
      const { ctx, settings } = T, days = await import('/chizu/modules/planner/daykind.mjs'), id = async () => { await ctx.tick(); return ctx.now()?.id || null; }, night = (on) => ctx.setContext('night', { auto: { time: { on, days: [], from: '09:00', to: '12:00' } } }), out = []; ctx.setContext('meeting', { auto: null }); days.setPrefs({ rest: [3] }); out.push(await id());
      ctx.setContext('off', { auto: { rest: { on: true } } }); out.push(await id()); night(true); out.push(await id()); night(false); out.push(await id()); await ctx.end(); out.push(await id()); ctx.setContext('off', { auto: null }); settings.set('plan.prefs', undefined); return out;
    });
    assert.deepEqual(r, [null, 'off', 'night', 'off', null]);
  });

  await test('情境設定的背景聲音和日曆會跟著開關；用說的開始「出門」也會檢查離線，缺了才提醒', async () => {
    const r = await run(async () => {
      const { ctx, reg, store } = T, { noise } = await import('/chizu/modules/noise/player.mjs'), idOf = (t) => ctx.contexts().find((c) => c.title === t).id, wait = async (ok) => { for (let i = 0; i < 60 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); };
      for (const [id, title] of [['c_work', '工作'], ['c_home', '家裡']]) store.create('calendar', { id, title, hidden: false }, { undo: false, source: 'import' }); const see = () => [noise.peek().on, !!store.peek('c_work').hidden, !!store.peek('c_home').hidden];
      const was = see(); ctx.setContext(idOf('睡前'), { noise: 'rainy', cals: ['c_home'] }); await ctx.start(idOf('睡前')); await wait(() => noise.peek().on); const during = see(); await ctx.end(); await wait(() => !noise.peek().on); const after = see(); ctx.setContext(idOf('睡前'), { noise: null, cals: null }); ctx.strip.value = null;
      await reg.runTool('set_context', { name: '出門' }, { source: 'user' }); await wait(() => ctx.strip.peek()); const s = ctx.strip.peek(); await ctx.end(); return { was, during, after, said: [s?.icon, s?.action?.label] };
    });
    assert.deepEqual(r, { was: [false, false, false], during: [true, true, false], after: [false, false, false], said: ['wifi-off', '看看'] });
  });

  await test('情境進行中，常用的頁會出現在側欄，結束就收走', async () => {
    await run(async () => { T.settings.set('nav.pins', ['today', 'notes']); await T.ctx.start('exam'); }); const side = page.locator('.sp-side'); await side.waitFor(); const names = await side.innerText(); assert.match(names, /考試/); assert.match(names, /單字卡|卡片|倒數/); await run(() => T.ctx.end()); await side.waitFor({ state: 'detached' });
  });

  await test('專用快捷鍵只在那個空間有用', async () => {
    await run(async () => { T.space.setSpace('space_create', { keys: { 'spaces.usual': 'alt+q' } }); await T.space.switchTo(null, { say: false }); }); await page.keyboard.press('Alt+q'); await page.waitForTimeout(200); assert.equal(await run(() => now().space), null);
    await run(() => T.space.switchTo('space_create', { say: false })); await page.keyboard.press('Alt+q'); await page.waitForFunction(() => now().space === null); assert.equal(await run(() => T.settings.peek('space.keys') ?? null), null, '離開後就不該留著');
  });

  await test('用說的切換空間和情境', async () => {
    const r = await run(async () => { const t = (n, s) => T.reg.tools.get(n).match(s)?.args || null; const m = (await T.reg.tools.get('switch_space').run({ name: '創作' })).message, bad = await T.reg.tools.get('set_context').run({ name: '潛水' }).catch((e) => e.message); await T.space.switchTo(null, { say: false }); return { a: t('switch_space', '切換到學習空間'), b: t('set_context', '開始上課模式'), c: t('set_context', '結束情境'), d: t('save_space', '把現在的畫面存成寫作空間'), no: t('switch_space', '今天有哪些事'), m, bad }; });
    assert.deepEqual([r.a, r.b, r.c, r.d, r.no], [{ name: '學習' }, { name: '上課' }, { off: true }, { name: '寫作' }, null]); assert.match(r.m, /創作/); assert.match(r.bad, /沒有「潛水」/);
  });
  await test('過程中沒有錯誤', () => assert.deepEqual(page.errors.filter(mine), []));
});
