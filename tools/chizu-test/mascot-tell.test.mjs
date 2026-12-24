// 桌寵說提醒：同一則只在一個地方說、內容和按鈕、上鎖的不洩漏、擋住或關掉就換提醒卡、安靜時段不出聲、不催、不蓋主要按鈕、減少動態不走動。
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { choices, clearSpot } from '../../chizu/modules/mascot/brain.mjs';
import { withBrowser } from './browser.mjs';

test('泡泡上的按鈕：完成、延後 10 分、打開；會議先加入；來源自己的說法照用；上鎖的不能完成', () => {
  const run = () => {}, act = (...ids) => ids.map((id) => ({ id, label: '原' + id, run })), says = (a) => choices(a, { later: run, open: run }).map((x) => x.label).join('・'), base = { source: 'calendar', open: '#/x' };
  assert.equal(says({ ...base, done: run, later: run, actions: act('start', 'd10') }), '完成・延後 10 分・打開'); assert.equal(says({ ...base, done: run, later: run, actions: act('join', 'open', 'nap') }), '原join・完成・延後 10 分・打開'); assert.equal(says({ ...base, ask: true, done: run, later: run, actions: act('start', 'd10', 'd30', 'plan') }), '原start・完成・延後 10 分・打開');
  assert.equal(says({ ...base, source: 'tasks', actions: act('done', 'go') }), '完成・延後 10 分・打開'); assert.equal(says({ ...base, source: 'health', actions: act('drink') }), '原drink・延後 10 分・打開'); assert.equal(says({ open: '#/focus', actions: act('break', 'more') }), '原break・原more・打開');
  assert.equal(says({ ...base, veiled: true, actions: [] }), '延後 10 分・打開'); assert.equal(says({ list: [{}], open: '#/today' }), '看今天'); assert.ok(choices({ ...base, done: run, later: run, actions: act('join') }, {})[0].lead);
});
test('站的地方：寧可走遠一點也不蓋主要按鈕，小按鈕少蓋一點，沒差就留在原地', () => {
  const spot = (x) => ({ x, far: Math.abs(x - 100), rects: [{ left: x, right: x + 100, top: 0, bottom: 50 }] }), thing = (l, w) => ({ left: l, right: l + 20, top: 10, bottom: 30, w });
  assert.equal(clearSpot([100, 220, 400].map(spot), [thing(150, 100)]).x, 220); assert.equal(clearSpot([100, 220].map(spot), []).x, 100); assert.equal(clearSpot([100, 900].map(spot), [thing(150, 1)]).x, 100); assert.ok(clearSpot([100, 140].map(spot), [thing(160, 100)]).n >= 100);
});

const init = () => { window.got = []; window.looking = true; class N { constructor(t, o) { got.push([t, o.body]); } close() {} } N.permission = 'granted'; N.requestPermission = async () => 'granted'; window.Notification = N; document.hasFocus = () => window.looking; };
// 頁面裡的小幫手：放一個到時間的日程或待辦、看現在畫面上是誰在說
const helpers = async () => {
  const [{ store }, R, T, { settings }, { go }, P] = await Promise.all(['core/store', 'core/remind', 'core/time', 'core/settings', 'core/router', 'modules/mascot/pet'].map((m) => import(`/chizu/${m}.mjs`))), n = () => T.nowISO();
  const fire = () => R.checkReminders(), W = window.W = { store, settings, go, P, ...R, fire, set: (o) => { for (const [k, v] of Object.entries(o)) settings.set(k, v); } };
  W.event = async (o = {}, min = 0) => { const e = store.create('event', { title: '產品週會', location: '三樓', startAt: T.addMinutes(n(), min), endAt: T.addMinutes(n(), min + 60), reminders: [{ offsetMinutes: min, channel: 'notification', ...o.remind }], status: 'scheduled', ...o }); await fire(); return e.id; };
  W.task = async (o = {}) => { const t = store.create('task', { title: '寄合約', due: n().slice(0, 10), dueTime: n().slice(11, 16), reminders: [{ offsetMinutes: 0, channel: 'notification' }], ...o }); await fire(); return t.id; };
  W.look = () => { const txt = (q) => [...document.querySelectorAll(q)].map((e) => e.innerText.replace(/\s*\n+\s*/g, '｜')); return { pet: txt('.mp-tell')[0] || '', small: txt('.mp-say.is-tell')[0] || '', cards: txt('.sh-al'), left: R.alerts.value.length }; }; W.clear = () => { R.alerts.value = []; };
  W.set({ 'remind.quiet': { on: false, from: '23:00', to: '07:30' }, 'remind.sound': false });
};
// 桌寵準備好說話了沒（說話的程式是之後才載入的）
const ready = async (page) => { await page.waitForSelector('.mp.is-up'); await page.waitForFunction(() => { W.alerts.value = [{ key: 'warm' + Date.now(), t: Date.now(), source: 'x', title: '暖身' }]; return W.wayOf(W.alerts.value[0]) === 'pet'; }, null, { polling: 300 }); await page.evaluate(() => W.clear()); };
const start = async (open, o, prefs = {}) => { const page = await open({ path: '/chizu/#/today', init, ...o }); await page.waitForSelector('html[data-ready]'); await page.evaluate(helpers); await page.evaluate((p) => W.set({ 'mascot.on': true, ...p }), prefs); await ready(page); return page; };
const said = (page) => page.waitForSelector('.mp-tell[style*="tip"]'), press = (page, name) => page.locator('.mp-tell footer button', { hasText: name }).click(), look = (page) => page.evaluate(() => W.look());

// 每一條各開各的瀏覽器，兩條一起跑，整個檔才不會太久
describe('在頁面裡', { concurrency: 2 }, () => {
test('桌面：牠說了就沒有卡片也不跳系統通知；完成、延後、打開、關閉都是真的；上鎖的只說「上鎖的行程」', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await start(open, { size: 'desktop' });
  const id = await page.evaluate(() => W.task()); await said(page); let v = await look(page); assert.match(v.pet, /^寄合約｜現在到期｜完成｜延後 10 分｜打開$/); assert.deepEqual(v.cards, []); assert.equal(v.left, 1, '同一個待辦只提醒一次'); assert.equal(await page.evaluate(() => got.length), 0, '看著芝芝時不用再跳系統通知');
  // 延後：回去問原本的來源，還沒做完就再說一次；做完了就不說
  await press(page, '延後 10 分'); await page.waitForSelector('.mp-tell', { state: 'detached' }); const due = () => page.evaluate(() => { W.settings.set('remind.later', (l) => l.map((x) => ({ ...x, at: Date.now() - 1 }))); return W.fire(); }); await due(); await said(page); assert.match((await look(page)).pet, /^寄合約/);
  await press(page, '延後 10 分'); await page.waitForSelector('.mp-tell', { state: 'detached' }); await page.evaluate((i) => W.store.update(i, { status: 'done' }), id); await due(); assert.equal((await look(page)).left, 0);
  // 關閉不算完成；完成是真的完成
  const [e1, e2] = [await page.evaluate(() => W.event()), await page.evaluate(() => W.event({ title: '第二件' }))]; await said(page); assert.match((await look(page)).pet, /產品週會｜.*還有 1 則/); await page.locator('.mp-tell [aria-label="關閉提醒"]').click(); assert.equal(await page.evaluate((i) => W.store.peek(i).status, e1), 'scheduled'); await page.waitForFunction(() => /^第二件/.test(W.look().pet)); await press(page, '完成'); assert.equal(await page.evaluate((i) => W.store.peek(i).status, e2), 'done');
  const e3 = await page.evaluate(() => W.event({ url: 'https://example.com/meet' }, 10)); await said(page); assert.match((await look(page)).pet, /10 分鐘後開始.*三樓｜加入會議｜完成/); await press(page, '打開'); await page.waitForFunction((i) => location.hash.includes(i), e3); assert.equal((await look(page)).left, 0);
  // 上鎖的：不寫名稱、地點；待辦也一樣
  await page.waitForSelector('.cz-sheet-w'); await page.keyboard.press('Escape'); await page.waitForSelector('.cz-sheet-w', { state: 'detached' }); await page.evaluate(() => W.go('#/today')); await ready(page);                       // 打開日程會跳出詳細，先關掉
  await page.evaluate(async () => { W.store.veil((o) => o.spaceId === 'secret'); await W.event({ title: '暗號會議', location: '暗號地點', spaceId: 'secret' }); }); await said(page); assert.equal((await look(page)).pet, '上鎖的行程｜延後 10 分｜打開'); await page.evaluate(async () => { W.clear(); await W.task({ title: '暗號待辦', spaceId: 'secret' }); }); await said(page); assert.equal((await look(page)).pet, '上鎖的待辦｜延後 10 分｜打開'); assert.ok(!(await page.evaluate(() => document.body.innerText)).includes('暗號')); assert.deepEqual(page.errors, []);
}));

test('換人說：對話框蓋著、牠回房間、關掉「說提醒」就出卡片；三種各自關得掉；安靜時段不出聲；沒看著才跳系統通知', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await start(open, { size: 'tablet', dark: true }), has = async (pet, cards) => { await page.waitForFunction(([p, c]) => { const v = W.look(); return !!(v.pet || v.small) === p && v.cards.length === c; }, [pet, cards]).catch(async () => assert.fail(`該是 ${pet ? '桌寵說' : '桌寵不說'}、${cards} 張卡片，結果 ${JSON.stringify(await page.evaluate(() => [W.look(), W.alerts.value.map((a) => [a.title, W.wayOf(a)])]))}`)); };
  await page.evaluate(() => W.event()); await said(page); await page.evaluate(() => import('/chizu/core/ui.mjs').then((m) => { m.confirm({ title: '確定嗎？' }); })); await has(false, 1); await page.keyboard.press('Escape'); await page.waitForTimeout(500); await has(false, 1);       // 換成卡片之後就留著，不跳來跳去
  await page.evaluate(async () => { W.clear(); await W.event(); }); await has(true, 0); await page.evaluate(() => W.P.hidePet()); await has(false, 1); await page.evaluate(() => { W.clear(); W.P.put('on', true); }); await ready(page);
  // 關掉桌寵說；只剩系統通知；三種都關
  await page.evaluate(async () => { W.P.setTouch('tell', false); await W.event(); }); await has(false, 1); assert.equal(await page.evaluate(() => got.length), 0); await page.evaluate(async () => { W.clear(); W.set({ 'remind.card': false }); await W.event({ title: '只跳系統' }); }); await has(false, 0); assert.deepEqual(await page.evaluate(() => got.splice(0).map((x) => x[0])), ['只跳系統']);
  await page.evaluate(async () => { W.clear(); W.set({ 'remind.system': false, 'mascot.on': false }); await W.event(); }); await page.waitForTimeout(300); await has(false, 0); assert.equal(await page.evaluate(() => got.length), 0); await page.evaluate(() => { W.clear(); W.P.tellOn(true); W.set({ 'remind.card': true, 'remind.system': true }); }); await ready(page);
  // 沒看著：系統通知要跳，指定給桌寵的看得到牠就不跳；安靜時段先收著
  await page.evaluate(async () => { looking = false; await W.event({ title: '一般的' }); await W.event({ title: '指定桌寵', remind: { channel: 'pet' } }); }); await has(true, 0); assert.deepEqual(await page.evaluate(() => got.splice(0).map((x) => x[0])), ['一般的']);
  await page.evaluate(async () => { W.clear(); W.set({ 'remind.quiet': { on: true, from: '00:00', to: '23:59' } }); const at = Date.now(); W.addReminders('喝水', () => [{ key: 'drink' + at, at, title: '喝水', actions: [] }]); await W.fire(); }); await page.waitForTimeout(300); await has(false, 0); assert.equal(await page.evaluate(() => W.look().left + got.length), 0); assert.equal(await page.evaluate(() => !window.dispatchEvent(new CustomEvent('chizu:say', { cancelable: true, detail: { title: '早安' } }))), false, '安靜時段不接自動化的話');
  await page.evaluate(() => { W.set({ 'remind.quiet': { on: false, from: '23:00', to: '07:30' } }); return W.fire(); }); await said(page); assert.match((await look(page)).pet, /^喝水/, '時段結束再說'); assert.equal(await page.evaluate(() => { W.clear(); return !window.dispatchEvent(new CustomEvent('chizu:say', { cancelable: true, detail: { title: '早安簡報好了', body: '今天有 2 件事', open: '#/today' } })); }), true); await said(page); assert.equal((await look(page)).pet, '早安簡報好了｜今天有 2 件事｜打開'); assert.deepEqual(page.errors, []);
}));

const covers = () => { const b = (e) => e.getBoundingClientRect(), t = [...document.querySelectorAll('.mp-tell, .mp-say.is-tell')].map(b), hit = (a, c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top; return { over: [...document.querySelectorAll('.is-primary')].filter((e) => !e.closest('.mp-root') && b(e).width && t.some((x) => hit(x, b(e)))).map((e) => e.innerText), out: t.some((x) => x.left < 0 || x.top < 0 || x.right > innerWidth || x.bottom > innerHeight), small: [...document.querySelectorAll('.mp-tell button')].filter((e) => b(e).height < 40 || [e, ...e.children].some((n) => n.scrollWidth > n.clientWidth + 1 && n.clientWidth)).map((e) => e.innerText) }; };
test('手機：在邊邊說，不蓋主要按鈕、不超出畫面；打字時只留小字；沒理牠就縮小、不再催', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await start(open, { size: 'phone' }); await page.evaluate(() => import('/chizu/modules/mascot/tell.mjs').then((m) => { m.stay.ms = 60000; }));
  for (const h of ['focus', 'mascot', 'settings/remind', 'tasks', 'calendar']) { await page.evaluate((x) => W.go('#/' + x), h); await page.waitForFunction(() => !document.querySelector('.sh-pane .cz-skel')); await page.waitForTimeout(700); await page.evaluate(async () => { W.clear(); await W.event({ title: '名字很長很長的一場會議，要討論的事情也很多很多，寫不完', url: 'https://example.com' }); }); await page.waitForSelector('.mp-tell[style*="tip"], .mp-say.is-tell[style*="tip"]'); await page.waitForTimeout(1300); const c = await page.evaluate(covers); assert.deepEqual(c, { over: [], out: false, small: [] }, h); }
  await page.evaluate(() => { W.clear(); W.alerts.value = [{ key: 'focus', t: Date.now(), title: '25 分鐘到了', body: '寫提案，先停一下。', open: '#/focus', actions: [{ id: 'break', label: '休息 5 分鐘', run() {} }, { id: 'more', label: '再做 5 分鐘', run() {} }] }]; }); await said(page); await page.waitForTimeout(500); assert.deepEqual((await page.evaluate(covers)).small, [], '專注的時間到，按鈕的字不切掉');
  await page.evaluate(() => { W.clear(); document.querySelector('.sh-pane .cz-page, .sh-pane').prepend(Object.assign(document.createElement('input'), { id: 'typing' })); }); await page.evaluate(async () => { const m = await import('/chizu/modules/mascot/tell.mjs'); m.stay.ms = 1500; await W.event(); }); await said(page); await page.locator('#typing').pressSequentially('買牛奶', { delay: 30 }); await page.waitForSelector('.mp-say.is-tell'); assert.equal((await look(page)).pet, ''); await page.waitForTimeout(400);
  await page.locator('.mp-say.is-tell').click(); await page.mouse.move(5, 5); await said(page); await page.waitForSelector('.mp-say.is-tell', { timeout: 6000 }); await page.waitForTimeout(2500); const v = await look(page); assert.deepEqual([v.pet, v.small, v.cards.length], ['', '產品週會', 0]); assert.deepEqual(page.errors, []);
}));

test('減少動態時站在原地說；平常會走幾步過來，說完還在桌面上', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const x = (p) => p.evaluate(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.mp')).transform).m41), calm = await start(open, { size: 'desktop', reduced: true }, { 'mascot.at': { f: 0.95 } }); await calm.waitForTimeout(500); const a = await x(calm); await calm.evaluate(() => W.event()); await said(calm); assert.equal(await x(calm), a); assert.equal(await calm.locator('.mp-tell').evaluate((e) => getComputedStyle(e).animationName === 'none' || parseFloat(getComputedStyle(e).animationDuration) < 0.02), true);
  const page = await start(open, { size: 'desktop' }, { 'mascot.at': { f: 0.99 }, 'mascot.nature': 'quiet' }); await page.evaluate(() => { document.querySelectorAll('.sh-pane a, .sh-pane button').forEach((e) => e.remove()); }); const b = await x(page); await page.evaluate(() => W.event()); await page.waitForSelector('.mp-root[data-state=walk]'); await said(page); assert.ok(b - (await x(page)) > 120, '往中間走幾步'); assert.deepEqual([...calm.errors, ...page.errors], []);
}));
});
