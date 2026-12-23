// 兩個帳號走一遍：聊天裡說約定 → 確認卡 → 對方按可以 → 進共同日程與本人的日程總表；改時間要再確認；投票直接在聊天裡投。
//   LOCAL_WEB_URL=… LOCAL_SUPABASE_URL=… node tools/social-test/mini-calendar.e2e.mjs
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
const ok = (t) => console.log('✓ ' + t);
const until = async (fn, what, ms = 9000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) assert.fail('等不到：' + what); await sleep(200); } };
try {
  const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
  const send = (w, t) => w.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_meta: {}, p_client_id: randomUUID() });
  await send(b, '好累，昨天三點才睡'); await send(b, '星期六下午一起開會');
  await open(a); await open(b);
  await a.nav('Link.html#room=' + room); await b.nav('Link.html#room=' + room);
  const f = a.frame('Link.html'), g = b.frame('Link.html');
  await f.waitForSelector('.mcal-hint'); assert.equal(await f.locator('.mcal-hint').count(), 1, '只有真的約定才提示');
  assert.match(await f.locator('.mcal-hint').innerText(), /加到共同日程 · \d+月\d+日（六）下午 3:00/);
  ok('認出「星期六下午一起開會」，沒有把「昨天三點」當成約定');

  // A 確認之後發到聊天：還不在日程裡
  await f.locator('.mcal-hint').click(); await f.waitForSelector('.so-sheet');
  assert.equal(await f.locator('.so-sheet .so-in1').first().inputValue(), '開會');
  await f.locator('.so-sheet input[aria-label="開始時間"]').fill('16:30');
  await f.locator('.so-sf .so-btn.main').click();
  await g.waitForSelector('.mcal-card .b button.main');
  assert.match(await g.locator('.mcal-card').innerText(), /開會[\s\S]*下午 4:30[\s\S]*等你回覆/);
  const items = async (w) => (await w.rpc('mini', { p_room: room, p_app: 'calendar', p_since: 0 })).items;
  assert.equal((await items(b))[0].state, 'ask', '對方還沒說可以，不能是日程');
  const agenda = (w) => w.p.evaluate(async () => { const t = Date.now(), d = (n) => { const x = new Date(t + n * 864e5); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }; return (await (await fetch('/api/life/calendar?src=event&from=' + d(0) + '&to=' + d(20))).json()).items; });
  assert.deepEqual(await agenda(b), [], '沒確認的不進個人日程');
  await until(async () => (await f.locator('.mcal-hint.set').count()) === 1 && (await g.locator('.mcal-hint.set').count()) === 1, '兩邊的提示都變成「等確認」');
  ok('確認卡：時間可以改，發出去之後對方看得到，還沒進日程');

  // B 按可以：兩邊都變成日程
  await g.locator('.mcal-card .b button.main').click();
  await until(async () => /已在共同日程/.test(await f.locator('.mcal-card').innerText()), 'A 看到約好了');
  assert.equal((await items(a))[0].state, undefined);
  const mine = await until(async () => { const r = await agenda(b); return r.length && r; }, 'B 的日程總表');
  assert.equal(mine[0].title, '開會'); assert.equal(new Date(mine[0].at).getHours(), 16); assert.equal(mine[0].event.answer, 'yes');
  ok('對方按可以：進共同日程，也進本人的日程總表');

  // 改時間：A 改，B 要再確認
  await f.locator('.mcal-card .o').click(); await f.waitForSelector('.mcal-hero');
  const id = (await items(a))[0].id, x = (await items(a))[0];
  await a.rpc('mini_put', { p_room: room, p_app: 'calendar', p_kind: 'event', p_id: id, p_item: { due: new Date(Date.parse(x.due) + 36e5).toISOString() }, p_ver: x.ver });
  await until(async () => /時間改了，請再確認/.test(await g.locator('.mcal-card').innerText()), 'B 看到要再確認');
  await g.locator('.mcal-card .b button', { hasText: '不會' }).click();
  await until(async () => /不會[\s\S]*藍瀨/.test(await f.locator('.lk-over .so-view').last().innerText()), 'A 在活動頁看到藍瀨不會到');
  await until(async () => (await agenda(b)).every((i) => i.event.answer !== 'yes'), 'B 說不會到之後，個人日程不再算會到');
  ok('改時間要再確認；回覆即時看得到');

  // 投票：在聊天裡直接投
  await f.evaluate(() => WarmthLinkExt.over.close(true));
  const poll = (await b.rpc('mini_put', { p_room: room, p_app: 'poll', p_kind: 'poll', p_id: randomUUID(), p_item: { title: '晚餐吃什麼', data: { options: [{ t: '火鍋' }, { t: '拉麵' }] } }, p_ver: null })).item;
  await b.rpc('mini_share', { p_room: room, p_app: 'poll', p_item: poll.id, p_title: '', p_client: randomUUID() });
  await f.locator('.mpoll-opt', { hasText: '拉麵' }).click();
  await until(async () => /拉麵\s*1/.test(await g.locator('.mpoll-card').innerText()), 'B 看到票數變了');
  ok('投票：聊天裡直接投，對方即時看到');

  // 離線再上線；重新整理還在
  await a.ctx.setOffline(true); await a.nav('Link.html#room=' + room).catch(() => {}); await a.ctx.setOffline(false);
  await a.nav('Mini.html#room=' + room + '&app=calendar&item=' + id); const m = await until(async () => a.frame('Mini.html'), 'Mini.html'); await m.waitForSelector('.mcal-hero');
  assert.match(await m.locator('.mcal-hero').innerText(), /開會/);
  // 關掉提示之後就不再出現
  await send(b, '明天晚上七點去看電影'); await until(async () => (await g.locator('.mcal-hint:not(.set)').count()) === 1, '新的約定提示');
  await g.evaluate(async () => { const { prefs } = await import('./social/net.mjs'); await prefs.set('cal.hint', false, 0); });
  await until(async () => (await g.locator('.mcal-hint:not(.set)').count()) === 0, '關掉之後不提示');
  ok('獨立頁打得開同一個活動；提示可以關掉');
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
  console.log('共同日程走完');
} finally { await done(); }
