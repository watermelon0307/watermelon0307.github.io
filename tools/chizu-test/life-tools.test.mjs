// 生活、記帳、健康、收藏：說一句話，真的做下去，看記在哪裡、回的話對不對；還有「我們家」這一頁和傳給家人的連結
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

let page, open, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => {
  await new Promise((ready, no) => withBrowser(async (b) => {
    open = b.open; page = await b.open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    await page.evaluate(async () => {
      const [reg, { store }, time, { settings }, rules] = await Promise.all(['core/registry', 'core/store', 'core/time', 'core/settings', 'ai/rules'].map((p) => import(`/chizu/${p}.mjs`))); await reg.moreReady();
      /** 說一句 → 選到的工具真的跑一次；要確認的把預覽記下來再同意 */
      const say = async (text) => { const p = (await rules.plan(text))[0]; if (!p) return { tool: null }; let seen = null; const r = await reg.runTool(p.tool.name, p.args, { source: 'chizu', text, quiet: true, confirm: async (x) => { seen = x.preview; return true; } }); return { tool: p.tool.name, message: r.message, ids: r.ids || [], undoId: r.undoId, preview: seen && JSON.stringify(seen) }; };
      window.T = { ...reg, store, ...time, settings, say, count: (kind) => store.all(kind).length };
    }); ready(); await closed;
  }).catch(no));
});
after(() => finish());
const run = (fn, arg) => page.evaluate(fn, arg), say = (text) => run((t) => T.say(t), text);

test('體重記在寵物身上，提示寫清楚是誰的；自己的還是自己的', async () => {
  await run(async () => { const { pets } = await import('/chizu/modules/pets/data.mjs'); pets.add({ title: '咪咪', kind: 'cat' }); });
  const a = await say('幫咪咪記體重 4.2 公斤'); assert.equal(a.tool, 'add_pet_record'); assert.match(a.message, /咪咪的體重：4\.2 公斤/); const b = await say('體重 52.3 公斤'); assert.equal(b.tool, 'log_health'); assert.ok(!/咪咪/.test(b.message));
});
test('保固：到哪一天和多久分得開，年份不會變成 2028 年份的保固', async () => {
  const r = await run(async () => { const { sayWarranty, monthsIn } = await import('/chizu/modules/things/words.mjs'), now = '2026-12-24T10:00:00+08:00', f = (s) => { const x = sayWarranty(s, now); return x && [x.name, x.until || x.months || null, !!x.ask]; }; return { rows: ['筆電保固到 2028 年 3 月 5 日', '冷氣保固到 2027/5/1', '洗衣機保固兩年', '耳機保固 18 個月', '洗衣機保固明年三月到期', '電視保固 99 年', '電視保固 2028 年', '筆電保固到什麼時候'].map(f), half: monthsIn('一年半的保固') }; });
  assert.deepEqual(r, { rows: [['筆電', '2028-03-05', false], ['冷氣', '2027-05-01', false], ['洗衣機', 24, false], ['耳機', 18, false], ['洗衣機', '2027-03-31', false], ['電視', null, true], ['電視', null, true], null], half: 18 });
});
test('還沒繳的是帳單，不是今天花掉的；繳了才進帳本', async () => {
  const spent = () => run(async () => { const { entries } = await import('/chizu/modules/ledger/data.mjs'); return entries().filter((e) => /電費/.test(e.title + (e.note || ''))).length; });
  const a = await say('電費 1,250 元，1/5 前要繳'); assert.equal(a.tool, 'add_bill'); assert.match(a.message, /「電費」.*1,250.*前要付/); assert.equal(await spent(), 0); const b = await say('電費繳了'); assert.equal(b.tool, 'confirm_bill'); assert.equal(await spent(), 1);
});
test('新增訂閱進對欄位、名稱乾淨；取消訂閱會先問', async () => {
  const a = await say('新增訂閱 Spotify 美金 9.99，下次 12/28 扣款'); assert.equal(a.tool, 'add_subscription'); const s = await run((id) => { const o = T.store.peek(id); return { title: o.title, amount: o.props.amount, cur: o.props.cur, next: o.props.next.slice(5) }; }, a.ids[0]); assert.deepEqual(s, { title: 'Spotify', amount: 9.99, cur: 'USD', next: '12-28' });
  const b = await say('退訂 Spotify'); assert.equal(b.tool, 'update_subscription'); assert.ok(b.preview?.includes('Spotify'), '要先給看'); assert.match(b.message, /Spotify/);
});
test('喝水提醒：說清楚幾點到幾點、多久一次；關掉、復原都算數', async () => {
  const water = () => run(async () => { const w = (await import('/chizu/modules/health/data.mjs')).prefs().remind.water; return [w.on, w.from, w.to, w.every]; }), was = await water();
  const a = await say('早上九點到晚上九點每小時提醒我喝水'); assert.match(a.message, /09:00 到 21:00，每 1 小時/); assert.deepEqual(await water(), [true, '09:00', '21:00', 60]); await run((id) => T.store.undoStep(id), a.undoId); assert.deepEqual(await water(), was);
  await say('每兩小時提醒我喝水'); assert.deepEqual((await water())[3], 120); await say('不要再提醒我喝水'); assert.equal((await water())[0], false);
});
test('買了牛奶放冰箱：名稱只有牛奶，到期日記得', async () => {
  const a = await say('買了牛奶放冰箱，12/28 到期'); assert.equal(a.tool, 'add_food'); const f = await run(async () => { const { foods } = await import('/chizu/modules/kitchen/data.mjs'); return foods.all().map((x) => [x.title, (x.expire || '').slice(5)]); }); assert.deepEqual(f, [['牛奶', '12-28']]);
});
test('收藏：看完的再收藏一次不會變回想看，分數和種類都對', async () => {
  const item = () => run(async () => { const x = (await import('/chizu/modules/collection/data.mjs')).findSame('沙丘'); return [x.part, x.state, x.score]; });
  await say('收藏電影《沙丘》，8 分'); assert.deepEqual(await item(), ['movie', 'done', 80]); await say('收藏電影《沙丘》'); assert.deepEqual(await item(), ['movie', 'done', 80]);
  const id = await run(async () => (await import('/chizu/modules/collection/data.mjs')).findSame('沙丘').id), d = await say('刪除《沙丘》'); assert.equal(d.tool, 'remove_from_collection'); assert.ok(d.preview?.includes('沙丘'), '要先給看'); assert.ok(await run((id) => !!T.store.peek(id).deletedAt, id), '進垃圾桶');
});

// ---------- 我們家 ----------
test('家裡的日程放進「家庭」行事曆，家人看得到內容；只有我的只剩忙碌', async () => {
  const a = await say('家庭日曆加後天中午 12 點全家聚餐'); assert.equal(a.tool, 'add_family_event');
  const r = await run(async (id) => {
    const o = T.store.peek(id), fam = await import('/chizu/modules/home/family.mjs'), d = T.addDays(T.today(), 1); T.store.create('event', { title: '驚喜派對', calendarId: 'family', startAt: `${d}T19:00:00+08:00`, endAt: `${d}T20:00:00+08:00`, visibility: 'private' }); T.store.create('event', { title: '公司的會', startAt: `${d}T09:00:00+08:00`, endAt: `${d}T10:00:00+08:00` });
    T.store.create('person', { title: '王美美', nick: '媽媽', birthday: `1968-${T.addDays(T.today(), 3).slice(5)}` }); T.store.create('person', { title: '路人', birthday: `1990-${T.addDays(T.today(), 3).slice(5)}` });
    const { addChore } = await import('/chizu/modules/home/data.mjs'); addChore({ title: '倒垃圾', every: 2, who: ['小安', '阿哲'] }); await T.runTool('add_to_shopping', { text: '牛奶 2 瓶' });
    const s = fam.sheetOf(fam.familyWeek()); return { cal: [o.calendarId, o.visibility, T.store.peek('family').title], text: fam.weekText(s), back: JSON.stringify(fam.fromLink(fam.weekLink(s).split('see=')[1])) === JSON.stringify({ ...s, tz: 'Asia/Taipei' }) || [fam.fromLink(fam.weekLink(s).split('see=')[1]), s] };
  }, a.ids[0]);
  assert.deepEqual(r.cal, ['family', 'shared', '家庭']); assert.match(r.text, /12:00–13:00 全家聚餐/); assert.match(r.text, /19:00–20:00 忙碌/); assert.match(r.text, /媽媽生日/); assert.match(r.text, /倒垃圾：小安/); assert.match(r.text, /【要買的】\n牛奶 2 瓶/); assert.ok(!/驚喜派對|公司的會|路人/.test(r.text), r.text);
  assert.match((await say('我們家這週有什麼事')).message, /驚喜派對/, '自己問的要看得到自己的');
});
test('去哪裡幾天幾夜：沒說「去」也聽得出是旅行；加班三天三夜、讀書三天兩夜不是', async () => {
  const r = await run(async () => { const { plan } = await import('/chizu/modules/travel/say.mjs'); return ['沖繩四天三夜', '下個月沖繩四天三夜', '規劃沖繩四天三夜', '京都五日遊', '加班三天三夜', '讀書三天兩夜', '發燒三天兩夜', '沖繩四天三夜多少錢', '沖繩四天三夜玩得很開心'].map((t) => plan(t)?.args || null); });
  assert.deepEqual(r.slice(0, 4).map((x) => [x?.place, x?.days]), [['沖繩', 4], ['沖繩', 4], ['沖繩', 4], ['京都', 5]]); assert.deepEqual(r.slice(4), [null, null, null, null, null]);
});
test('家庭日曆沒說清楚哪天、幾點：先問，選了才放進去；說清楚的直接加', async () => {
  const r = await run(async () => {
    const reg = await import('/chizu/core/registry.mjs'), { addDays, nowISO, today } = await import('/chizu/core/time.mjs'), tool = reg.tools.get('add_family_event');
    const go = async (text, picks = {}) => {
      const m = await tool.match(text, { now: nowISO() }), args = { ...m.args }; for (const q of m.ask || []) { args[q.field] = picks[q.field]; q.apply?.(args, picks[q.field]); }
      const done = await reg.runTool('add_family_event', args, { source: 'chizu', confirm: async () => true }), e = T.store.peek(done.ids?.[0] || done.data[0].id), got = { ask: (m.ask || []).map((q) => q.field), text: m.ask?.[0]?.text, options: m.ask?.[0]?.options?.length || 0, calendar: e.calendarId, allDay: !!e.allDay, message: done.message }; T.store.undoStep(done.undoId); return got;
    };
    return { fuzzy: await go('家庭日曆加下週二晚上全家看電影', { start: '20:30' }), whole: await go('家庭日曆加下週二晚上全家看電影', { start: 'allDay' }), bare: await go('家庭日曆加聚餐', { date: addDays(today(), 9), start: '18:00' }), clear: await go('家庭日曆加下週四下午三點繳管理費') };
  });
  assert.deepEqual(r.fuzzy.ask, ['start']); assert.match(r.fuzzy.text, /幾點/); assert.ok(r.fuzzy.options >= 2, '要有時間可以選'); assert.match(r.fuzzy.message, /20:30/); assert.equal(r.fuzzy.calendar, 'family');
  assert.equal(r.whole.allDay, true); assert.deepEqual(r.bare.ask, ['date', 'start']); assert.match(r.bare.message, /18:00/); assert.deepEqual(r.clear.ask, []); assert.match(r.clear.message, /15:00/);
});
test('「我們家」這一頁：做好家事換下一個人、要買的加得進去、拿了就收走', async () => {
  await run(() => { location.hash = '#/home/us'; }); await page.waitForSelector('.hm-days'); assert.equal(await page.locator('.cz-ph .is-primary').count(), 1); assert.deepEqual(await overflow(page), []);
  await page.getByRole('checkbox', { name: '倒垃圾做好了' }).click(); await page.locator('.hm-turns em', { hasText: '阿哲' }).waitFor();
  await page.getByRole('textbox', { name: '要買什麼' }).fill('衛生紙'); await page.getByRole('button', { name: '加', exact: true }).click(); await page.getByRole('checkbox', { name: '拿了衛生紙' }).click(); await page.waitForFunction(() => !document.querySelector('[aria-label="拿了衛生紙"]'));
});
test('換到「家庭」空間就到我們家這一頁，常用的是日程、廚房、收納盒；換回來還是原本的樣子', async () => {
  const r = await run(async () => { const { switchTo } = await import('/chizu/modules/spaces/space.mjs'), look = () => [location.hash, T.settings.peek('theme.id') || 'origin', (T.settings.peek('nav.pins') || []).join()], was = look(); await switchTo('space_family', { say: false }); const home = look(); await switchTo(null, { say: false }); return { same: JSON.stringify(look()) === JSON.stringify(was), home }; });
  assert.equal(r.home[0], '#/home/us'); assert.equal(r.home[1], 'caramel'); for (const id of ['home', 'calendar', 'kitchen', 'things', 'contacts']) assert.ok(r.home[2].includes(id), id); assert.ok(r.same);
});
test('給家人看：QR 和連結打得開，只能看；壞掉的連結說得清楚、不會執行別人塞的東西', async () => {
  await page.getByRole('button', { name: '給家人看' }).click(); await page.waitForSelector('.hm-code svg'); await page.getByText('芝芝沒有自己的伺服器').waitFor(); await page.keyboard.press('Escape');
  const link = await run(async () => { const f = await import('/chizu/modules/home/family.mjs'); return f.weekLink(f.sheetOf(f.familyWeek())).replace(/^https?:\/\/[^/]+/, ''); }), guest = await open({ size: 'phone', path: link });
  await guest.getByText('全家聚餐').waitFor({ timeout: 30000 }); await guest.getByText('忙碌').waitFor(); assert.equal(await guest.locator('.hm-turns [role=checkbox]').count(), 0); assert.equal(await guest.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('event').length), 0, '看一眼不能存進來');
  await guest.getByRole('button', { name: '把「全家聚餐」加進我的日程' }).click(); await guest.waitForSelector('.cm-sheet'); await guest.keyboard.press('Escape');
  const bad = await run(async () => { const f = await import('/chizu/modules/home/family.mjs'), l = await import('/chizu/modules/calendar/extras/link.mjs'), q = (d) => { try { return f.fromLink(l.linkTo('see', d).split('see=')[1]); } catch (e) { return e.message; } }; return [q({ f: 'x' }), q({ f: '2026-12-24', d: [[99, '太後面'], ['0', '不是數字'], [1, { a: 1 }], [2, '<img src=x onerror=alert(1)>', '25:99', null, 7]], c: 'x', b: [1, '蛋'] })]; });
  assert.match(bad[0], /不完整/); assert.deepEqual(bad[1].days, [{ date: '2026-12-26', rows: [{ title: '<img src=x onerror=alert(1)>', at: '', end: '', place: '', until: '' }] }]); assert.deepEqual([bad[1].turns, bad[1].buy], [[], ['蛋']]);
  assert.deepEqual([...page.errors, ...guest.errors].filter((e) => !/404/.test(e)), []);
});
