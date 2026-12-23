// 固定價 AI 功能的帳：真的 PostgreSQL、16 條連線同時搶。要有 initdb 與 postgres（PG_BIN），不碰任何既有資料庫。
//   PG_BIN=/usr/lib/postgresql/17/bin node tools/relay-test/action-concurrency.test.mjs
import { strict as assert } from 'node:assert';
import { randomUUID as id } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { withPostgres } from './postgres-fixture.mjs';

const J = JSON.stringify, ok = (t) => console.log('✓ ' + t);
await withPostgres(['20261202_warmth_billing', '20261207_warmth_tasks', '20261213_warmth_chat_quota', '20261228_warmth_daily_coins', '20270107_warmth_voice_reservations', '20270412_warmth_ai_actions'], async (admin, connect) => {
  await admin.query(await readFile(new URL('../../supabase/migrations/20270412_warmth_ai_actions.sql', import.meta.url), 'utf8'));   // 重跑一次不出錯
  const rows = async (sql, v = []) => (await admin.query(sql, v)).rows, N = 16;
  const clients = await Promise.all(Array.from({ length: N }, async () => { const c = await connect(); await c.query('set role service_role'); return c; }));
  const value = async (c, sql, v) => (await c.query('select public.' + sql + ' r', v)).rows[0].r;
  const user = async (coins, bonus = 0, daily = 0) => { const u = id(); await rows('insert into auth.users(id) values ($1)', [u]); await rows("insert into public.warmth_wallets(user_id,coins,bonus,daily,daily_day) values($1,$2,$3,$4,(now() at time zone 'Asia/Taipei')::date)", [u, coins, bonus, daily]); return u; };
  const begin = (c, u, r, rc = 200, scope = 'room:a', act = 'chat-digest') => value(c, 'warmth_action_begin($1,$2,$3,$4,$5,$6)', [u, r, act, scope, rc, 'AI 聊天記錄摘要']);
  const finish = (c, u, r, done, result = null) => value(c, 'warmth_action_finish($1,$2,$3,$4)', [u, r, done, result && JSON.stringify(result)]);
  const wallet = async (u) => (await rows('select coins::int, bonus::int, daily::int from public.warmth_wallets where user_id=$1', [u]))[0];
  const tx = async (u) => (await rows('select kind, amount::int from public.warmth_coin_tx where user_id=$1 order by id', [u])).map((x) => x.kind + x.amount);
  const c = clients[0];

  // 同一個編號 16 條連線一起送：只扣一次；一起退：只退一次，三種餘額都回到原樣
  let u = await user(1000, 300, 100), r = id();
  let all = await Promise.all(clients.map((x) => begin(x, u, r)));
  assert.equal(all.filter((x) => x.ok).length, 1); assert.equal(all.filter((x) => x.dup && x.state === 'reserved').length, N - 1);
  assert.deepEqual(await wallet(u), { coins: 800, bonus: 100, daily: 0 });
  all = await Promise.all(clients.map((x) => finish(x, u, r, false)));
  assert.ok(all.every((x) => x.state === 'returned')); assert.equal(all.filter((x) => !x.dup).length, 1);
  assert.deepEqual(await wallet(u), { coins: 1000, bonus: 300, daily: 100 }); assert.deepEqual(await tx(u), ['spend-200', 'refund200']);
  ok('同一次請求同時送 16 次只扣一次，同時退 16 次只退一次，贈送與每日虹幣照原樣回來');

  // 退過的編號不能再用（不然會變成免費）
  const again = await begin(c, u, r); assert.equal(again.dup, true); assert.equal(again.state, 'returned'); assert.equal((await wallet(u)).coins, 1000);
  await rows('delete from public.warmth_action_reservations where user_id=$1', [u]);
  assert.equal((await begin(c, u, r)).state, 'archived', '保留單清掉了，帳上那一筆還在，一樣擋得住');
  ok('退過款、清掉紀錄的編號都不能再拿來用');

  // 不同編號、同一件事：另一個分頁不會再扣一次；不同聊天室可以同時做
  r = id(); const other = id(); assert.equal((await begin(c, u, r)).ok, true);
  const busy = await begin(clients[1], u, other); assert.equal(busy.busy, true); assert.equal(busy.request, r);
  assert.equal((await begin(clients[1], u, other, 200, 'room:b')).ok, true); assert.equal((await wallet(u)).coins, 600);
  const done = await finish(c, u, r, true, { title: '重點' }); assert.equal(done.state, 'complete');
  assert.equal((await finish(c, u, r, false)).state, 'complete', '成功之後再叫退款沒有用');
  const replay = await begin(c, u, r); assert.deepEqual([replay.dup, replay.state, replay.result.title], [true, 'complete', '重點']);
  assert.equal((await wallet(u)).coins, 600);
  ok('同一個聊天室一次只做一份；成功之後重送拿回同一份結果，不再扣');

  // 過期：看錢包就退；晚到的成功也算退回；沒人打開的帳號由排程退
  await rows("update public.warmth_action_reservations set deadline=now()-interval '1 second' where user_id=$1 and state='reserved'", [u]);
  assert.equal((await finish(c, u, other, true, { title: '太晚' })).state, 'returned'); assert.equal((await wallet(u)).coins, 800);
  const late = id(); await begin(c, u, late); await rows("update public.warmth_action_reservations set deadline=now()-interval '1 second' where request_id=$1", [late]);
  const snap = await value(c, 'warmth_wallet_snapshot($1,40)', [u]); assert.equal(snap.balance.coins, 800);
  const cold = id(); await begin(c, u, cold); await rows("update public.warmth_action_reservations set deadline=now()-interval '1 second' where request_id=$1", [cold]);
  assert.equal(await value(c, 'warmth_action_sweep()', []), 1); assert.equal((await wallet(u)).coins, 800);
  ok('伺服器中途掛掉：看錢包、下一次使用、排程都會退回');

  // 餘額不足、每日上限
  u = await user(500); const short = await begin(c, u, id(), 800); assert.deepEqual([short.ok, Number(short.coins)], [false, 500]); assert.deepEqual(await tx(u), []);
  await rows("insert into public.warmth_caps(user_id,caps) values($1,'{\"day_rc\":300}')", [u]);
  all = await Promise.all(clients.map((x, i) => begin(x, u, id(), 200, 'room:' + i))); assert.equal(all.filter((x) => x.ok).length, 1); assert.equal(all.filter((x) => x.cap).length, N - 1);
  assert.equal((await wallet(u)).coins, 300);
  assert.equal((await begin(c, id(), id())).ok, false, '沒有錢包的帳號');
  ok('餘額不足、超過自己設的每日上限：都不扣');

  // 金額不對、別人的編號、跨過半夜
  const x1 = await user(1000), x2 = await user(1000), shared = id();
  for (const rc of [0, -200, null]) await assert.rejects(begin(c, x1, id(), rc), /ACTION_INVALID/);
  assert.equal((await begin(c, x1, shared)).ok, true);
  assert.equal((await finish(c, x2, shared, false)).state, 'missing', '別人的編號退不到自己身上'); assert.deepEqual([(await wallet(x1)).coins, (await wallet(x2)).coins], [800, 1000]);
  assert.equal((await begin(c, x2, shared)).ok, true, '兩個人剛好用同一個編號，各算各的'); assert.equal((await wallet(x2)).coins, 800);
  await finish(c, x2, shared, false); assert.deepEqual([(await wallet(x1)).coins, (await wallet(x2)).coins], [800, 1000]);
  const other2 = await begin(c, x1, shared, 5000, 'room:z', 'memoir'); assert.deepEqual([other2.dup, Number(other2.rc)], [true, 200], '同一個編號換一種用途、換房間、換價格：不會做，也不會再扣');
  assert.equal((await wallet(x1)).coins, 800);
  const night = await user(1000, 100, 100), nr = id(); await begin(c, night, nr); assert.deepEqual(await wallet(night), { coins: 800, bonus: 0, daily: 0 });
  await rows("update public.warmth_coin_tx set created_at = created_at - interval '1 day' where user_id=$1", [night]); await rows("update public.warmth_wallets set daily_day = daily_day - 1 where user_id=$1", [night]);
  assert.equal((await finish(c, night, nr, false)).state, 'returned'); const w1 = await wallet(night); assert.ok(w1.coins >= 900 && w1.coins <= 1000, J(w1)); await finish(c, night, nr, false); assert.deepEqual(await wallet(night), w1);
  ok('金額是零或負數不做；別人的編號動不到我的錢；跨過半夜也只退一次');

  // 餘額一定等於帳目加總
  const sum = (await rows('select w.user_id from public.warmth_wallets w join (select user_id, sum(amount) s from public.warmth_coin_tx group by 1) t using (user_id) where w.coins <> (case when w.user_id = $1 then 500 else 1000 end) + t.s', [u]));
  assert.equal(sum.length, 0); ok('餘額和帳目對得起來');

  // 瀏覽器碰不到
  const web = await connect(); await web.query('set role authenticated');
  for (const q of ['select * from public.warmth_action_reservations', `select public.warmth_action_begin('${u}','${id()}','x-y','',1,'')`, `select public.warmth_action_finish('${u}','${id()}',true)`, 'select public.warmth_action_sweep()', `select public.warmth_action_recover('${u}')`])
    await assert.rejects(web.query(q), /permission denied/);
  ok('一般帳號不能自己開始、結束或看這張表');
});
