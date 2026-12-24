// 健康的畫面：每天最常做的兩件事一碰就好、捷徑打得開、記錯退得掉、匯入先預覽、很多筆也不會撐破。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const CLOCK = `(()=>{const R=Date,off=R.parse('2026-12-23T10:00:00+08:00')-R.now();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}globalThis.Date=D})()`;
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/health', init: CLOCK }), $ = (s, o) => page.locator(s, o), txt = (s) => page.locator(s).first().innerText();
  const D = (fn, arg) => page.evaluate(`(async (arg) => { const D = await import('/chizu/modules/health/data.mjs'), { store } = await import('/chizu/core/store.mjs'), T = await import('/chizu/core/time.mjs'), { settings } = await import('/chizu/core/settings.mjs'); return (${fn})({ D, store, T, settings }, arg); })(${JSON.stringify(arg ?? null)})`);
  const go = async (h, wait) => { await page.evaluate(async (x) => (await import('/chizu/core/router.mjs')).go(x), h); await page.waitForSelector(wait); };
  await page.waitForSelector('.hl-home');

  await test('一碰就記一杯，看得到時間；記錯退一杯；換杯子記住', async () => {
    assert.equal((await txt('.hl-water .hl-big')).replace(/\s/g, ''), '0ml'); await $('.hl-drink').click(); await $('.hl-drink').click(); await page.waitForFunction(() => /500/.test(document.querySelector('.hl-water .hl-big').innerText)); assert.equal(await $('.hl-water .hl-gs small', { hasText: '10:0' }).count(), 2);
    await $('[aria-label="退一杯"]').click(); await page.waitForFunction(() => /^250/.test(document.querySelector('.hl-water .hl-big').innerText)); await $('.hl-cup').click(); await $('.cz-menu >> text=500 ml').click(); await page.waitForFunction(() => /500/.test(document.querySelector('.hl-cup').innerText)); await $('.hl-drink').click(); await page.waitForFunction(() => /^750/.test(document.querySelector('.hl-water .hl-big').innerText)); assert.equal(await D('({ D }) => D.prefs().cup'), 500);
  });
  await test('昨晚：鍵盤和手指都能調，選睡得怎樣就記好，可以復原', async () => {
    const knob = $('[role="slider"][aria-label="睡著的時間"]'), at = async () => +(await knob.getAttribute('aria-valuenow')), a = await at(); await knob.focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(80); assert.equal(await at(), a - 5);
    const end = $('[role="slider"][aria-label="醒來的時間"]'), b = await end.boundingBox(), e0 = +(await end.getAttribute('aria-valuenow')); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2, { steps: 5 }); await page.mouse.up(); const e1 = +(await end.getAttribute('aria-valuenow')); assert.ok(e1 > e0 && e1 % 5 === 0, `${e0} → ${e1}`);
    assert.equal(await D('({ D }) => D.listOf("sleep").length'), 0, '只拖還不算記'); await $('.hl-night .cz-opts button', { hasText: '好' }).first().click(); await page.waitForTimeout(150); assert.deepEqual(await D('({ D }) => { const r = D.nightOn("2026-12-23"); return [r.quality, r.value]; }'), ['good', e1 - (a - 5)]); await $('.cz-toast button', { hasText: '復原' }).last().click(); await page.waitForTimeout(150); assert.equal(await D('({ D }) => D.listOf("sleep").length'), 0);
  });
  await test('捷徑直接跳出記錄，記完或關掉網址就乾淨', async () => {
    for (const [what, label] of [['water', '喝了多少'], ['sleep', '昨晚的睡眠']]) { await page.evaluate(async (w) => (await import('/chizu/core/router.mjs')).go('#/health?log=' + w), what); await page.waitForSelector('.cz-sheet'); assert.match(await txt('.cz-sheet h3'), new RegExp(label)); if (what === 'water') await $('.cz-sheet .cz-btn.is-primary').click(); else await page.keyboard.press('Escape'); await page.waitForFunction(() => !location.hash.includes('log=') && !document.querySelector('.cz-sheet')); }
    assert.equal(await D('({ D }) => D.drank()'), 1250); const solo = await open({ size: 'phone', path: '/chizu/app/health.html#/health?log=sleep', init: CLOCK }); await solo.waitForSelector('.cz-sheet'); assert.equal(await solo.locator('.cz-tabbar, .cz-side-bar').count(), 0); await solo.keyboard.press('Escape'); await solo.waitForFunction(() => !location.hash.includes('log=')); assert.equal(await solo.locator('h1').first().innerText(), '起司健康'); await solo.context().close();
  });
  await test('經期：今天開始、今天結束是同一顆按鈕；懷孕時不推估', async () => {
    await go('#/health/cycle', '.hl-cal'); await $('.hl-cy >> text=今天開始了').click(); await page.waitForSelector('text=經期第 1 天'); assert.match(await txt('.hl-cy'), /再記 \d 次/); await $('.hl-cy >> text=今天結束了').click(); await page.waitForSelector('.hl-cy >> text=今天開始了');
    await D('({ store }) => store.tx("x", () => { for (const [a, b] of [["2026-08-01", "2026-08-05"], ["2026-08-29", "2026-09-02"], ["2026-09-27", "2026-10-01"], ["2026-10-25", "2026-10-30"], ["2026-11-23", "2026-11-27"]]) store.create("health", { type: "period", title: "", date: a, end: b }); })'); await page.waitForFunction(() => /只是推估/.test(document.querySelector('.hl-cy').innerText)); await D('({ D }) => { D.savePrefs({ cycle: { mode: "pregnant" } }); }'); await page.waitForFunction(() => /懷孕/.test(document.querySelector('.hl-cy').innerText) && !document.querySelector('.hl-c.is-est')); await D('({ D }) => { D.savePrefs({ cycle: { mode: "normal" } }); }');
  });
  await test('看診單：寫下就存，看診前後切得過去，重新整理還在', async () => {
    await go('#/health/visits', '.hl-n2'); await $('text=加一次看診').first().click(); await $('.cz-sheet input').first().fill('皮膚科'); await $('.cz-sheet input').first().press('Enter'); await page.waitForSelector('.hl-sheet'); const box = $('.hl-sheet .hl-line.is-new input, .hl-sheet .is-new textarea, .hl-sheet .is-new input'); await box.nth(0).click(); await page.keyboard.type('手肘內側會癢'); await page.keyboard.press('Enter'); await box.nth(1).click(); await page.keyboard.type('要擦多久'); await page.keyboard.press('Enter'); await $('text=看診後').click(); await $('.hl-qa textarea').fill('兩個禮拜'); await page.waitForTimeout(500);
    await page.reload(); await page.waitForSelector('.hl-sheet'); const v = await D('({ D }) => { const v = D.visits()[0]; return [v.name, v.signs[0].text, v.asks[0].text, v.asks[0].answer, v.asks[0].done]; }'); assert.deepEqual(v, ['皮膚科', '手肘內側會癢', '要擦多久', '兩個禮拜', true]);
  });
  await test('從餘溫帶進來：先預覽，按了才存，原本的資料一個字都不動', async () => {
    const raw = JSON.stringify({ v: 2, periods: [{ s: '2026-06-01', e: '2026-06-05' }, { s: '2026-12-22', e: null }], days: { '2026-12-22': { water: 4, note: '累', bed: '23:30', wake: '07:00' } }, privacy: { pin: '' } }); await page.evaluate((r) => localStorage.setItem('warmth.cycle', r), raw); const n0 = await D('({ store }) => store.count("health")');
    await go('#/health/import', '.hl-books'); await $('text=餘溫的月汐').click(); await page.waitForSelector('.hl-pk'); assert.equal(await D('({ store }) => store.count("health")'), n0, '只是預覽，還沒有存'); await $('.cz-btn.is-primary', { hasText: '帶進來' }).click(); await page.waitForSelector('.hl-home'); await page.waitForTimeout(150); const r = await D('({ D, store }) => [store.count("health"), D.onDay("water", "2026-12-22")[0].value, D.periods().filter((p) => p.date >= "2026-12-22").length]'); assert.ok(r[0] > n0); assert.deepEqual(r.slice(1), [2000, 1], '今天已經記過的那次不會重複'); assert.equal(await page.evaluate(() => localStorage.getItem('warmth.cycle')), raw);
  });
  await test('沒打開的紀錄不出現；幾百筆、很長的名稱也不會撐破', async () => {
    await go('#/health', '.hl-home'); assert.equal(await $('.hl-books >> text=體溫').count(), 0); await D('({ D, store, T }) => { store.tx("很多", () => { for (let i = 1; i <= 500; i++) { const d = T.addDays("2026-12-22", -i); store.create("health", { type: "steps", title: "", date: d, at: null, value: 3000 + i * 7, note: "" }); D.saveNight(d, { start: "23:30", end: "07:10" }); } for (let i = 0; i < 40; i++) D.newVisit({ name: "超級長的名字的綜合醫院附設兒童與青少年過敏免疫風濕暨皮膚科特別門診第" + i + "次", date: T.addDays("2026-12-23", i - 20) }); }); D.turnOn("steps"); D.turnOn("temp"); for (let i = 0; i < 20; i++) D.addWater({ ml: 200 }); }');
    for (const [h, w] of [['#/health', '.hl-home'], ['#/health/water', '.cht'], ['#/health/sleep', '.hl-wk'], ['#/health/visits', '.hl-vs'], ['#/health/m/steps', '.cht'], ['#/health/m/temp', '.hl-n2'], ['#/health/setup', '.cz-opts']]) { await go(h, w); await page.waitForTimeout(350); assert.deepEqual(await overflow(page), [], h); }
  });
  // 「幫爸爸記血壓 140/90」：健康只有自己的。家人的先問記在哪裡，選了才記；不選就一筆都不留
  await test('幫家人記的量測不混進自己的健康：問了才記在他的名片或一則筆記', async () => {
    const r = await page.evaluate(async () => {
      const { tools, moreReady } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'); await moreReady(); const t = tools.get('log_family_health'), mine = () => store.all('health').length + store.all('measure').length + store.everything().filter((o) => o.kind?.startsWith('health') && !o.deletedAt).length, n0 = mine();
      const dad = store.create('person', { title: '王大明', relation: '爸爸' }), hit = await t.match('幫爸爸記血壓 140/90'), asked = [], pick = (i) => ({ ask: async (q, list) => { asked.push([q, list]); return i == null ? null : list[i]; } });
      const none = await t.run(hit.args, pick(null)), no = await t.run(hit.args, pick(2)), card = await t.run(hit.args, pick(0)), note1 = await t.run({ ...hit.args, value: 128, value2: 82 }, pick(1)), note2 = await t.run({ ...hit.args, who: '爸爸', type: 'temp', value: 37.2, value2: undefined }, pick(1)), note = store.all('note').filter((x) => x.title === '爸爸的健康紀錄');
      return { args: hit.args, score: hit.score, asked: asked[0], none: none.message, no: no.message, card: card.message, log: store.peek(dad.id).log.map((l) => [l.how, l.note]), notes: note.length, rows: note[0]?.blocks.map((b) => b.content), open: note2.open === '#/notes/' + note[0]?.id, mine: mine() - n0, own: await t.match('記血壓 120/80'), pet: await t.match('幫牠記體重 4.2 公斤') };
    });
    assert.deepEqual([r.args.who, r.args.type, r.args.value, r.args.value2], ['爸爸', 'bp', 140, 90]); assert.ok(r.score >= 0.92); assert.match(r.asked[0], /健康只記你自己的，爸爸的不會混進來。「血壓 140\/90/); assert.deepEqual(r.asked[1], ['記在「王大明」的名片', '記成「爸爸的健康紀錄」筆記', '不用']);
    assert.match(r.none, /可以記成一則筆記，或記在他的名片上/); assert.match(r.no, /沒有記/); assert.match(r.card, /記在「王大明」的名片了：血壓 140\/90/); assert.equal(r.log.length, 1); assert.equal(r.log[0][0], '健康'); assert.match(r.log[0][1], /140\/90/);
    assert.equal(r.notes, 1, '第二次接著記在同一則'); assert.equal(r.rows.length, 2); assert.match(r.rows[0], /128\/82/); assert.match(r.rows[1], /37\.2/); assert.equal(r.open, true); assert.equal(r.mine, 0, '自己的健康紀錄一筆都沒多'); assert.equal(r.own, null, '沒說是誰的，是自己的，不歸這個工具'); assert.equal(r.pet, null, '「牠」不知道是誰，不猜');
  });
  await test('今日頁的三個小工具都能用', async () => {
    await D('({ settings }) => { settings.set("today.layouts", [{ id: "day", name: "平日", icon: "sun", items: [["health.water", "m"], ["health.sleep", "m"], ["health.visit", "s"]].map(([id, size]) => ({ id, size })) }]); settings.set("today.layout", "day"); }'); await go('#/today', '.hl-wg'); await page.waitForFunction(() => document.querySelectorAll('.hl-wg').length === 3); const had = await D('({ D }) => D.drank()'); await $('.hl-wg .cz-btn', { hasText: 'ml' }).first().click(); await page.waitForTimeout(150); assert.equal(await D('({ D }) => D.drank()') - had, 500); assert.deepEqual(await overflow(page), []);
  });
  assert.deepEqual(page.errors.filter((e) => !/calc|404/.test(String(e))), []);
});
