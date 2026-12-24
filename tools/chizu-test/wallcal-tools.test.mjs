// 日曆牆的工具：換檢視、開關圖層、排班。結果有一句話、改之前看得到前後、做完可以復原。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('日曆牆的工具', { timeout: 110000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/calendar' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    await page.evaluate(async () => {
      const [s, g, r, d] = await Promise.all(['core/store', 'core/settings', 'core/registry', 'modules/calendar/views/shift-data'].map((p) => import(`/chizu/${p}.mjs`))); await r.moreReady(); Object.assign(window, { S: s.store, G: g.settings, R: r, D: d });
      window.call = async (name, args) => { let card = null; try { const x = await r.runTool(name, args, { source: 'ai', confirm: async (c) => { card = c.preview; return true; } }); return { card, message: x.message, open: x.open, undo: x.undoId, data: x.data }; } catch (e) { return { card, error: e.message }; } };
      window.shifts = (a, b) => [...d.shiftMap(a, b)].map(([k, o]) => `${k.split('|')[1].slice(5)} ${o.event.title}`).sort().join('、');
    });
    await t.test('換檢視：說得出換到哪一種，網址帶著日期和檢視', async () => {
      const r = await page.evaluate(() => call('show_calendar', { view: 'week', date: '2027-03-10' })); assert.match(r.message, /「週」/); assert.equal(r.open, '#/calendar/2027-03-10?v=week');
      const hit = await page.evaluate(async () => (await R.tools.get('show_calendar').match('切到月檢視'))); assert.deepEqual(hit.args, { view: 'month' }); assert.ok(hit.score >= 0.9);
    });
    await t.test('換檢視：說「換到」就真的換過去；自動化在背景跑的不搶畫面，話也不說換到', async () => {
      // 上一項是聊天那條路（source: ai）叫的：畫面要真的在那一天的週檢視，不是只回一個連結
      assert.equal(await page.evaluate(() => location.hash), '#/calendar/2027-03-10?v=week');
      const flow = await page.evaluate(async () => { const x = await R.runTool('show_calendar', { view: 'month', date: '2027-05-01' }, { source: 'flow', confirm: async () => true }); return { message: x.message, open: x.open, hash: location.hash }; });
      assert.equal(flow.hash, '#/calendar/2027-03-10?v=week', '自動化叫的不換頁'); assert.equal(flow.open, '#/calendar/2027-05-01?v=month'); assert.doesNotMatch(flow.message, /換到|打開日曆/); assert.match(flow.message, /「月」/);
      const voice = await page.evaluate(async () => { await R.runTool('show_calendar', { view: 'list' }, { source: 'voice' }); return location.hash; }); assert.match(voice, /^#\/calendar\/\d{4}-\d\d-\d\d\?v=list$/);
    });
    await t.test('一行說明：看得出誰、哪幾天、排什麼、幾天；圖層寫名字不寫代號', async () => {
      const b = await page.evaluate(() => { const s = R.tools.get('set_shift'), l = R.tools.get('set_calendar_layer'); return [s.brief({ from: '2027-01-01', shift: '早班' }), s.brief({ from: '2026-12-28', to: '2027-01-03', shift: '晚班' }), s.brief({ from: '2027-01-01', to: '2027-12-31', shift: '早班' }), s.brief({ from: '2027-02-01', to: '2027-02-12', pattern: ['早', '早', '晚', '休'], person: '小安' }), s.brief({ from: '2027-02-01', shift: '清除' }), s.bulk({ from: '2027-01-01', to: '2027-12-31' }), l.brief({ layer: 'habits', on: false }), l.brief({ layer: 'lunar', on: true }), l.brief({ layer: '工作', on: false })]; });
      assert.deepEqual(b, ['我 1/1 排早班', '我 12/28 到 1/3 排晚班（7 天）', '我 1/1 到 12/31 排早班（365 天）', '小安 2/1 到 2/12 照「早早晚休」輪（12 天）', '我 2/1 的班清掉', 365, '日曆不顯示習慣', '日曆顯示農曆', '日曆不顯示「工作」']);
    });
    await t.test('問句不是要開關圖層；說了時段的不是排整天的班；點名原本那一班的是改班', async () => {
      const r = await page.evaluate(async () => { const m = await import('/chizu/modules/wallcal/tools.mjs'), layer = (s) => m.matchLayer(s)?.args ?? null, shift = async (s) => (await m.matchShift(s))?.args ?? null, out = {}; for (const s of ['日曆顯示習慣嗎', '日曆上有顯示農曆嗎', '日曆有沒有顯示節日', '可以把農曆顯示在日曆上嗎', '日曆顯示習慣']) out[s] = layer(s); for (const s of ['下午排休', '今天早上排休', '明天晚上排早班', '下週的早班改成晚班', '明天早班改成晚班可以嗎', '明天早班和晚班對調', '2027/2/3 排休', '把 2027/2/3 的早班改成晚班', '2027/2/3 早班改休假', '2027/2/3 的早班換成大夜班']) out[s] = await shift(s); return out; });
      assert.deepEqual(r, { 日曆顯示習慣嗎: null, 日曆上有顯示農曆嗎: null, 日曆有沒有顯示節日: null, 可以把農曆顯示在日曆上嗎: null, 日曆顯示習慣: { layer: 'habits', on: true },
        下午排休: null, 今天早上排休: null, 明天晚上排早班: null, 下週的早班改成晚班: null, 明天早班改成晚班可以嗎: null, 明天早班和晚班對調: null, '2027/2/3 排休': { from: '2027-02-03', shift: '休假' }, '把 2027/2/3 的早班改成晚班': { from: '2027-02-03', shift: '晚班' }, '2027/2/3 早班改休假': { from: '2027-02-03', shift: '休假' }, '2027/2/3 的早班換成大夜班': { from: '2027-02-03', shift: '大夜班' } });
    });
    await t.test('圖層：先看到前後，設定真的變，復原回得去；本來就這樣的不用再確認', async () => {
      const a = await page.evaluate(() => call('set_calendar_layer', { layer: 'habits', on: true })); assert.deepEqual(a.card, [{ title: '習慣', before: '不顯示', after: '顯示' }]); assert.match(a.message, /會顯示習慣/); assert.equal(await page.evaluate(() => G.peek('cal.showHabits')), true);
      await page.evaluate((id) => S.undoStep(id), a.undo); assert.equal(await page.evaluate(() => G.peek('cal.showHabits')), undefined, '復原：回到沒動過的樣子');
      const same = await page.evaluate(() => call('set_calendar_layer', { layer: '農曆', on: true })); assert.equal(same.card, null); assert.match(same.message, /本來就有顯示農曆/);
      // 行事曆的名稱裡有括號也找得到，不會把規則弄壞
      const c = await page.evaluate(async () => { const c = S.create('calendar', { title: '打工(晚上)', color: '#A9CBE0' }), m = await import('/chizu/modules/wallcal/tools.mjs'), hit = m.matchLayer('隱藏打工(晚上)行事曆'), r = await call('set_calendar_layer', hit.args); return { hit, r, hidden: S.peek(c.id).hidden }; });
      assert.deepEqual(c.hit.args, { layer: '打工(晚上)', on: false }); assert.equal(c.hidden, true); assert.match(c.r.message, /不再顯示「打工\(晚上\)」/);
      const bad = await page.evaluate(() => call('set_calendar_layer', { layer: '沒有這個', on: true })); assert.match(bad.error, /找不到「沒有這個」這個圖層。有：農曆、/);
    });
    await t.test('排班：一天、一段、照順序輪、清掉；先看到會換掉哪幾天，一次復原', async () => {
      const one = await page.evaluate(() => call('set_shift', { from: '2027-02-01', shift: '早班' })); assert.deepEqual(one.card, [{ title: '我・2/1（一）', before: '沒排', after: '早班' }]); assert.match(one.message, /我 2\/1（一）排早班/); assert.equal(one.open, '#/calendar/2027-02-01?v=shifts'); assert.equal(await page.evaluate(() => shifts('2027-02-01', '2027-02-28')), '02-01 早班');
      const again = await page.evaluate(() => call('set_shift', { from: '2027-02-01', shift: '早' })); assert.equal(again.card, null); assert.match(again.message, /本來就是這樣排的/);
      const turn = await page.evaluate(() => call('set_shift', { from: '2027-02-01', to: '2027-02-12', pattern: ['早', '早', '晚', '休'] })); assert.match(turn.card.text, /2\/1 到 2\/12 共 12 天，照「早早晚休」一直輪。其中 1 天已經排過，會換掉。/); assert.equal(turn.card.changes[0].title, '我・2/2（二）');
      assert.equal(await page.evaluate(() => shifts('2027-02-01', '2027-02-04')), '02-01 早班、02-02 早班、02-03 晚班、02-04 休假'); assert.equal(await page.evaluate(() => S.where('event', (e) => e.shift).length), 12);
      await page.evaluate((id) => S.undoStep(id), turn.undo); assert.equal(await page.evaluate(() => shifts('2027-02-01', '2027-02-28')), '02-01 早班', '一整段是一步，復原只剩原本那一班');
      const wipe = await page.evaluate(() => call('set_shift', { from: '2027-02-01', shift: '清除' })); assert.deepEqual(wipe.card, [{ title: '我・2/1（一）', before: '早班', after: '沒排' }]); assert.equal(await page.evaluate(() => shifts('2027-02-01', '2027-02-28')), '');
      const bad = await page.evaluate(async () => [await call('set_shift', { from: '2027-02-01', shift: '午班' }), await call('set_shift', { from: '2027-02-10', to: '2027-02-01', shift: '早班' }), await call('set_shift', { from: '2027-02-01', shift: '早班', person: '路人' })]);
      assert.match(bad[0].error, /沒有「午班」這個班別。有：早班、晚班、大夜班、休假/); assert.match(bad[1].error, /結束不能比開始早/); assert.match(bad[2].error, /班表上沒有「路人」/);
    });
    await t.test('別人的班：照班表上的名字', async () => {
      const r = await page.evaluate(async () => { D.saveSetup({ people: [{ id: 'me', name: '我' }, { id: 'p2', name: '小安' }] }); const m = await import('/chizu/modules/wallcal/tools.mjs'), hit = await m.matchShift('小安 2027/2/3 排大夜班'), x = await call('set_shift', hit.args); return { hit, x, got: [...D.shiftMap('2027-02-03', '2027-02-03').keys()] }; });
      assert.deepEqual(r.hit.args, { from: '2027-02-03', shift: '大夜班', person: '小安' }); assert.deepEqual(r.x.card, [{ title: '小安・2/3（三）', before: '沒排', after: '大夜班' }]); assert.deepEqual(r.got, ['p2|2027-02-03']);
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
