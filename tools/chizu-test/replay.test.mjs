// 工作回放：那天的日程、做完的、專注與記下的時間、動過的東西排成一條；一週每天一句；用問的；鎖著的、不給看的不列。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

test('工作回放', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const p = await open({ size: 'phone', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]');
    // 三天前（同一天，照頁面自己的時鐘）放好一整天的事
    const day = await p.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { today, addDays, atISO } = await import('/chizu/core/time.mjs'), T = today(), d = addDays(T, -3), at = (t, x = d) => atISO(x, t), raw = (id, kind, title, more = {}) => ({ id, kind, title, tags: [], links: [], props: {}, version: 1, createdAt: at('08:00', addDays(T, -20)), updatedAt: at('08:00', addDays(T, -20)), deletedAt: null, pinned: false, archived: false, ...more });
      await store.destroy([...store.everything(), ...store.everything({ trash: true })].map((o) => o.id));
      store.importRaw([
        raw('ev', 'event', '專案週會', { startAt: at('10:30'), endAt: at('11:30'), location: '線上' }), raw('evx', 'event', '取消的聚餐', { startAt: at('19:00'), endAt: at('20:00'), status: 'cancelled' }), raw('all', 'event', '校慶', { startAt: d, endAt: d, allDay: true }),
        raw('t1', 'task', '寄出報名表', { status: 'done', doneAt: at('09:20'), updatedAt: at('09:20') }), raw('t2', 'task', '倒垃圾', { status: 'todo', repeat: { freq: 'daily' }, doneLog: [{ at: at('21:00') }, { at: at('21:00', addDays(d, 1)) }] }),
        raw('s1', 'session', '日文複習', { type: 'focus', startAt: at('14:00'), endAt: at('14:50'), minutes: 50 }), raw('s2', 'session', '整理作品集', { type: 'manual', startAt: at('16:00'), endAt: at('16:40'), minutes: 40 }), raw('s3', 'session', '', { type: 'break', startAt: at('14:50'), endAt: at('14:55'), minutes: 5 }),
        raw('n1', 'note', '主城設定', { updatedAt: at('13:00') }), raw('n2', 'note', '舊的分鏡', { updatedAt: at('18:00'), deletedAt: at('18:00') }), ...Array.from({ length: 6 }, (_, i) => raw('c' + i, 'card', '', { front: '單字 ' + i, createdAt: at('17:0' + i), updatedAt: at('17:0' + i) })),
        raw('hid', 'note', '不給看的日記草稿', { secret: true, updatedAt: at('13:30') }), raw('sp', 'space', '祕密基地', {}), raw('lk', 'task', '鎖著的待辦', { status: 'done', doneAt: at('15:00'), spaceId: 'sp' })
      ], { overwrite: true }); return d;
    });
    const say = (day) => p.evaluate(async (d) => { const { runTool } = await import('/chizu/core/registry.mjs'); return runTool('replay_day', d, { source: 'user' }); }, day), rows = () => p.evaluate(() => [...document.querySelectorAll('.hs-tl > li')].map((x) => [x.dataset.what, x.querySelector('time').innerText, x.querySelector('b').innerText]));

    await t.test('那一天照時間排：整天的在最前面，取消的、休息的不列，一次加很多張卡收成一行', async () => {
      await p.evaluate(async (d) => (await import('/chizu/core/router.mjs')).go('#/history?day=' + d), day); await p.waitForSelector('.hs-tl');
      const got = await rows(), own = got.filter((r) => !['add', 'edit', 'gone'].includes(r[0])); assert.deepEqual(own, [['event', '整天', '校慶'], ['done', '09:20', '寄出報名表'], ['event', '10:30', '專案週會'], ['time', '14:00', '日文複習'], ['done', '15:00', '鎖著的待辦'], ['time', '16:00', '整理作品集'], ['done', '21:00', '倒垃圾']]);
      assert.deepEqual(got.filter((r) => ['add', 'edit', 'gone'].includes(r[0])).map((r) => r[2]), ['主城設定', '不給看的日記草稿', '新增 6 筆記憶卡', '舊的分鏡']); assert.deepEqual(got.map((r) => r[1]).slice(1), got.map((r) => r[1]).slice(1).sort(), '照時間');
      assert.equal(await p.locator('.hs-sum').innerText(), '2 個日程、專注 50 分鐘、另外記了 40 分鐘、做完 3 件、動過 9 筆'); assert.deepEqual(await overflow(p), []);
      await p.locator('.hs-tl [aria-expanded]').click(); assert.equal(await p.locator('.hs-in > li').count(), 6);
      await p.locator('.hs-tl [data-what=event] button', { hasText: '專案週會' }).click(); await p.waitForFunction(() => !location.hash.startsWith('#/history')); await p.waitForSelector('.cz-sheet'); await p.keyboard.press('Escape'); await p.waitForSelector('.cz-sheet', { state: 'detached' });   // 手機上日程的明細是從下面升起的面板，要先收掉才退得回來
      await p.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.goBack())); await p.waitForSelector('.hs-tl');
    });

    await t.test('往前一天、往後一天；看一週是每天一句，點了就到那一天', async () => {
      await p.locator('.hs-strip').focus(); await p.keyboard.press('ArrowRight'); await p.waitForFunction((d) => new URLSearchParams(location.hash.split('?')[1]).get('day') > d, day); await p.waitForFunction(() => document.querySelector('.hs-sum')?.innerText === '做完 1 件'); await p.keyboard.press('ArrowLeft'); await p.waitForFunction((d) => location.hash.endsWith(d), day);
      await p.getByRole('radio', { name: '看一週' }).or(p.locator('.cz-seg button', { hasText: '看一週' })).first().click(); await p.waitForSelector('.hs-week'); assert.equal(await p.locator('.hs-week li').count(), 7); const mine = p.locator('.hs-week button', { hasText: `${+day.slice(5, 7)}/${+day.slice(8)}` }); assert.match(await mine.innerText(), /2 個日程、專注 50 分鐘/); assert.match(await p.locator('.hs-sum').innerText(), /時間花最多：日文複習 50 分鐘/); assert.deepEqual(await overflow(p), []);
      await p.locator('[aria-label="前一週"]').click(); await p.waitForFunction(() => /沒有留下紀錄/.test(document.querySelector('.hs-sum').innerText)); await p.locator('[aria-label="後一週"]').click(); await mine.click(); await p.waitForSelector('.hs-tl'); assert.ok(p.url().endsWith(day));
    });

    await t.test('按鍵換日之後，日期軸還沒捲到位的那一刻不會把日期改回去', async () => {
      // 把日期軸的捲動停住，就是「平滑捲動還沒開始動」的那一刻。以前這時候等著對位的計時器會以為是使用者拖回來的，把日期改回原本那天，再按一次左就多退一天
      await p.evaluate(() => { const b = document.querySelector('.hs-strip'); b.heldScrollTo = b.scrollTo; b.scrollTo = () => {}; b.dispatchEvent(new Event('scroll')); });
      await p.locator('.hs-strip').focus(); await p.keyboard.press('ArrowRight'); const dayNow = () => p.evaluate(() => new URLSearchParams(location.hash.split('?')[1]).get('day')); await p.waitForFunction((d) => new URLSearchParams(location.hash.split('?')[1]).get('day') > d, day); const next = await dayNow();
      await p.evaluate(() => document.querySelector('.hs-strip').dispatchEvent(new Event('scroll'))); await p.waitForTimeout(400); assert.equal(await dayNow(), next, '還停在後一天');
      await p.evaluate(() => { const b = document.querySelector('.hs-strip'); b.scrollTo = b.heldScrollTo; delete b.heldScrollTo; }); await p.keyboard.press('ArrowLeft'); await p.waitForFunction((d) => location.hash.endsWith(d), day); await p.waitForTimeout(400); assert.equal(await dayNow(), day, '按一次左只退一天');
      // 使用者自己拖的照樣算數：捲到前一天的位置，日期跟著換
      await p.evaluate(() => { const b = document.querySelector('.hs-strip'); b.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })); b.scrollLeft -= 48; }); await p.waitForFunction((d) => new URLSearchParams(location.hash.split('?')[1]).get('day') < d, day);
      await p.evaluate(async (d) => (await import('/chizu/core/router.mjs')).go('#/history?day=' + d), day); await p.waitForFunction((d) => location.hash.endsWith(d), day);
    });

    await t.test('剛捲過、對位的計時器還在等的時候換日（按鍵，或從別的地方換）：日期留在新的那一天', async () => {
      // 捲動後 130ms 會對位一次。以前換日後的置中要等畫完才做，計時器落在「畫面已經是新的一天、還沒置中」那一小段就把日期改回去；
      // 把畫格拖慢（機器忙的時候）這一段會更長。how 是 go 的那幾次不經過按鍵，只靠換日當下就置中來擋
      for (const [slow, gap, how] of [[0, 125, 'key'], [300, 90, 'key'], [300, 110, 'key'], [300, 60, 'go'], [300, 100, 'go']]) {
        await p.evaluate(async (d) => (await import('/chizu/core/router.mjs')).go('#/history?day=' + d), day); await p.waitForFunction((d) => location.hash.endsWith(d) && document.querySelector('.hs-strip')?.dataset.at === d, day); await p.waitForTimeout(600);
        const seen = await p.evaluate(async ({ slow, gap, how, day }) => {
          const { addDays } = await import('/chizu/core/time.mjs'), { go } = await import('/chizu/core/router.mjs'), next = addDays(day, 1), raf = window.requestAnimationFrame; if (slow) window.requestAnimationFrame = (f) => setTimeout(() => raf(f), slow);
          const b = document.querySelector('.hs-strip'), now = () => new URLSearchParams(location.hash.split('?')[1]).get('day'), log = [];
          try { b.dispatchEvent(new Event('scroll')); await new Promise((r) => setTimeout(r, gap)); if (how === 'key') b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); else go('#/history?day=' + next); for (const w of [30, 120, 250, 500]) { await new Promise((r) => setTimeout(r, w)); log.push(now()); } } finally { window.requestAnimationFrame = raf; }
          return { next, log };
        }, { slow, gap, how, day });
        assert.deepEqual(seen.log, [seen.next, seen.next, seen.next, seen.next], `畫格慢 ${slow}ms、捲動後 ${gap}ms ${how === 'key' ? '按右鍵' : '換日'}`);
      }
      await p.evaluate(async (d) => (await import('/chizu/core/router.mjs')).go('#/history?day=' + d), day); await p.waitForFunction((d) => location.hash.endsWith(d), day);
    });

    await t.test('用問的：一天、一段日子；模型來問時，機密的不說', async () => {
      const one = await say({ date: day }); assert.match(one.message, /2 個日程、專注 50 分鐘/); assert.match(one.message, /10:30　專案週會/); assert.match(one.message, /做完「寄出報名表」/); assert.equal(one.open, '#/history?day=' + day); assert.ok(one.message.includes('不給看的日記草稿'), '自己看自己的，什麼都看得到');
      const ai = await p.evaluate(async (d) => { const { tools } = await import('/chizu/core/registry.mjs'); return JSON.stringify(await tools.get('replay_day').run({ date: d }, { source: 'ai' })); }, day); assert.ok(!ai.includes('不給看的日記草稿')); assert.ok(ai.includes('主城設定'));
      const span = await p.evaluate(async (d) => { const { runTool } = await import('/chizu/core/registry.mjs'), { addDays } = await import('/chizu/core/time.mjs'); return runTool('replay_day', { from: addDays(d, -1), to: addDays(d, 1) }, { source: 'user' }); }, day); assert.match(span.message, /時間花最多：日文複習 50 分鐘、整理作品集 40 分鐘/); assert.equal(span.data.length, 2); assert.match(span.open, /^#\/history\/week\?day=/);
      const part = await say({ date: day, timeFrom: '12:00', timeTo: '18:00' }); assert.ok(!part.message.includes('專案週會') && part.message.includes('日文複習')); await assert.rejects(say({ date: '2999-01-01' }), /還沒到/); assert.ok(!/分數|評分/.test(one.message));
    });

    await t.test('放進上鎖的空間以後，畫面和回答都不再列出來', async () => {
      const r = await p.evaluate(async (d) => { const { store } = await import('/chizu/core/store.mjs'), { collect } = await import('/chizu/modules/history/replay.mjs'), was = store.veiled; store.veiled = (o) => o?.id === 'lk' || was.call(store, o); try { return [...(collect(d, d, { days: {} }).get(d) || [])].map((x) => x.o.id); } finally { store.veiled = was; } }, day); assert.ok(!r.includes('lk') && r.includes('t1'));
    });

    await t.test('每天重複的待辦同一秒補做兩次，當天算兩次；最後一次做完（兩邊都記了同一個時間）只算一次', async () => {
      const r = await p.evaluate(async () => {
        const { store } = await import('/chizu/core/store.mjs'), { setTaskDone } = await import('/chizu/core/agenda.mjs'), { today, addDays, atISO } = await import('/chizu/core/time.mjs'), { collect, sumOf } = await import('/chizu/modules/history/replay.mjs'), T = today();
        const med = store.create('task', { title: '吃藥', due: addDays(T, -2), repeat: { freq: 'daily', interval: 1 } }); setTaskDone(med.id); setTaskDone(med.id); const log = store.peek(med.id).doneLog.map((l) => l.at);
        const at = atISO(T, '00:00'), last = store.create('task', { title: '最後一次', status: 'done', doneAt: at, doneLog: [{ at }] }), rows = collect(T, T, { days: {} }).get(T) || [], n = (id) => rows.filter((x) => x.what === 'done' && x.o.id === id).length;
        return { log: log.length, sameSecond: log[0] === log[1], med: n(med.id), last: n(last.id), sum: sumOf(rows).done, ids: [med.id, last.id] };
      });
      assert.equal(r.log, 2); assert.equal(r.sameSecond, true, '兩次是同一秒'); assert.equal(r.med, 2, '做了兩次就是兩列'); assert.equal(r.last, 1); assert.equal(r.sum, 3);
      // 畫面上也是兩列，各有各的鍵
      await p.evaluate(async () => { const { today } = await import('/chizu/core/time.mjs'); (await import('/chizu/core/router.mjs')).go('#/history?day=' + today()); }); await p.waitForFunction(() => [...document.querySelectorAll('.hs-tl > li[data-what=done] b')].filter((b) => b.innerText === '吃藥').length === 2);
      await p.evaluate(async (ids) => { const { store } = await import('/chizu/core/store.mjs'); await store.destroy(ids); }, r.ids);
    });

    await t.test('句子讀成哪幾天', async () => {
      const got = await p.evaluate(async () => { const { lookBack } = await import('/chizu/modules/history/ask.mjs'), c = { now: '2026-12-24T10:00:00+08:00', today: '2026-12-24', tz: 'Asia/Taipei' }; return ['看我上週三做了什麼', '12 月 20 日我在忙什麼', '這個月我都在做什麼', '三月五號我做了什麼', '今天要做什麼', '昨天的會議紀錄', '上週三跟小安做了什麼', '今天做什麼'].map((t) => { const r = lookBack(t, c); return r && [r.from, r.to].join('～'); }); });
      assert.deepEqual(got, ['2026-12-16～2026-12-16', '2026-12-20～2026-12-20', '2026-12-01～2026-12-24', '2026-03-05～2026-03-05', null, null, null, null]);
    });
    assert.deepEqual(p.errors, []);
  });
});
