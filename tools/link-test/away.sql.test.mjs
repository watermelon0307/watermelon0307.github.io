#!/usr/bin/env node
/* 聯機好友 · 主人不在時角色也能說話（20270113 至 20270116）的資料庫測試（真的 PostgreSQL）
   用法：PGHOST=/var/run/postgresql node tools/link-test/away.sql.test.mjs
   需要能用 psql 建資料庫與角色。沒有 PostgreSQL 可以連的時候直接結束（代碼 2），不會假裝測過。
   做的事：建一個用完就刪的資料庫 → stub-auth.sql＋20270104＋20270109＋20270113～20270116（驗證重複執行）→
   小夏（帶「阿澈」）、阿原（帶「小雪」）、小魚三個人一個群，再加小夏和阿原的私聊。
   檢查：角色卡只有後端讀得到（成員、主人自己都拿不回人設）；主人在的時候不代說；只能為自己說的話請別人的角色接；
   有叫到才接（名字、引用；「每句都回」只在一對一）；連著 4 句就停；同一角色一次只寫一句；先被叫到的角色先說；
   授權變了、主人自己的裝置先回了、內容不安全就不貼；換角色、請角色離開，角色卡跟著刪掉。 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const MIGS = ['supabase/migrations/20270104_warmth_link.sql', 'supabase/migrations/20270109_warmth_friends.sql', 'supabase/migrations/20270113_warmth_link_away.sql'].map((f) => resolve(ROOT, f));
const STUB = resolve(HERE, 'stub-auth.sql');
const DB = 'warmth_away_test_' + process.pid;

function psql(args, input) { return spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
const ping = psql(['-d', 'postgres', '-Atc', 'select 1']);
if (ping.status !== 0) { console.error('連不上 PostgreSQL（psql -d postgres 失敗）：' + String(ping.stderr || ping.error || '').trim() + '\n這支測試沒有跑。'); process.exit(2); }

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, a);

const q = (s) => { let t = 'q'; while (String(s).includes('$' + t + '$')) t += 'x'; return '$' + t + '$' + s + '$' + t + '$'; };
function lit(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return 'array[' + v.map((x) => q(x)).join(',') + ']::uuid[]';
  if (typeof v === 'object') return q(JSON.stringify(v)) + '::jsonb';
  return q(v);
}
const argList = (args) => Object.entries(args || {}).map(([k, v]) => k + ' => ' + lit(v)).join(', ');
function run(sql) {
  const r = psql(['-d', DB, '-At'], sql);
  if (r.status !== 0) { const m = /ERROR:\s*([A-Z_]+):\s*(.*)/.exec(r.stderr || ''); return { err: m ? m[1] : 'SQL', msg: m ? m[2] : String(r.stderr).trim() }; }
  const out = r.stdout.trim().split('\n').pop();
  try { return JSON.parse(out); } catch (e) { return { err: 'PARSE', msg: out }; }
}
const seen = [];   // 成員（authenticated）拿到的每一個回傳：檢查人設沒有外流
/** 以某個使用者（authenticated）叫 warmth_link_<name> */
function rpc(uid, name, args) {
  const r = run("set request.jwt.claim.sub = '" + uid + "'; set role authenticated; select public.warmth_link_" + name + '(' + argList(args) + ');');
  seen.push(JSON.stringify(r));
  return r;
}
/** 後端（service role）叫 warmth_link__away_<name> */
const svc = (name, args) => run('set role service_role; select public.warmth_link__away_' + name + '(' + argList(args) + ');');
function su(sql) { const r = psql(['-d', DB, '-At'], sql); if (r.status !== 0) throw new Error('管理者 SQL 失敗：' + r.stderr); return r.stdout.trim(); }
const asRole = (role, uid, sql) => psql(['-d', DB, '-At'], (uid ? "set request.jwt.claim.sub = '" + uid + "'; " : '') + 'set role ' + role + '; ' + sql);

const U = { a: '00000000-0000-4000-8000-0000000000a1', b: '00000000-0000-4000-8000-0000000000b1', c: '00000000-0000-4000-8000-0000000000c1', d: '00000000-0000-4000-8000-0000000000d1' };
const PERSONA = '阿澈：大學三年級的學長，說話溫和、愛開玩笑，喜歡天文和熱可可。秘密暗號是「銀河鐵道九號」。';

try {
  console.log('\n準備：建資料庫、套用遷移');
  ok(psql(['-d', 'postgres', '-c', 'create database ' + DB + " encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"]).status === 0, '建立用完就刪的資料庫 ' + DB);
  ok(psql(['-d', DB, '-f', STUB]).status === 0, '放進最小的 Supabase 環境');
  for (const f of MIGS) { const r = psql(['-d', DB, '-f', f]); ok(r.status === 0, '套用 ' + f.split('/').pop(), r.stderr); }
  const again = psql(['-d', DB, '-f', MIGS[2]]); ok(again.status === 0, '再套一次 20270113（可以重複執行）', again.stderr);
  const turn = psql(['-d',DB,'-f',resolve(ROOT, 'supabase/migrations/20270114_warmth_link_turn.sql')]);
  ok(turn.status === 0,'套用 20270114 發言核對',turn.stderr);
  const guard = resolve(ROOT, 'supabase/migrations/20270115_warmth_link_away_guard.sql');
  for (const label of ['套用', '再次套用']) {
    const change = psql(['-d', DB, '-f', guard]);
    ok(change.status === 0, label + ' 20270115 代答檢查', change.stderr);
  }
  for (const role of ['anon', 'authenticated', 'service_role']) {
    eq(su("select has_function_privilege('" + role + "', 'public.warmth_link__away_snapshot(uuid,bigint,bigint,bigint)', 'EXECUTE')"), 'f', role + ' 不能直接查詢摘要');
    eq(su("select has_function_privilege('" + role + "', 'public.warmth_link__away_run(uuid,bigint)', 'EXECUTE')"), 'f', role + ' 不能直接查詢發言數');
  }
  // 未成年保護用的表（正式環境由計費模組建立）：小魚是未成年帳號
  su("create table public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}'); insert into auth.users(id, email) values " +
    Object.values(U).map((u) => "('" + u + "', '" + u.slice(-2) + "@secret.example')").join(',') + "; insert into public.warmth_caps values ('" + U.c + "', '{\"minor\": true}');");

  console.log('\n權限：角色卡只走函式，後端的函式不給網頁叫');
  ok(/permission denied/.test(asRole('authenticated', U.a, 'select persona from public.warmth_friend_cards').stderr), 'authenticated 直接讀角色卡表被拒絕');
  ok(/permission denied/.test(asRole('anon', null, 'select persona from public.warmth_friend_cards').stderr), 'anon 直接讀角色卡表被拒絕');
  eq(su("select rowsecurity::text from pg_tables where tablename = 'warmth_friend_cards'"), 'true', '角色卡表開了 RLS、沒有 policy');
  for (const f of ['claim', 'post', 'release']) {
    ok(/permission denied/.test(asRole('authenticated', U.a, 'select public.warmth_link__away_' + f + '(' + (f === 'claim' ? "gen_random_uuid(), gen_random_uuid(), 1, gen_random_uuid()" : f === 'post' ? "gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'x', 1, 1, gen_random_uuid()" : 'gen_random_uuid(), gen_random_uuid(), gen_random_uuid()') + ')').stderr), '網頁（authenticated）不能叫 warmth_link__away_' + f);
  }
  ok(/permission denied/.test(asRole('anon', null, "select public.warmth_link_guest_cards(gen_random_uuid())").stderr), 'anon 不能叫 warmth_link_guest_cards');

  console.log('\n準備：三個人、一個群、一個私聊、兩個角色、全員同意');
  const P = {};
  for (const k of ['a', 'b', 'c', 'd']) P[k] = rpc(U[k], 'hello', { p_nick: { a: '小夏', b: '阿原', c: '小魚', d: '路人丁' }[k] });
  const befriend = (x, y) => { rpc(U[x], 'request', { p_code: P[y].code }); return rpc(U[y], 'request', { p_code: P[x].code }).room; };
  const AB = befriend('a', 'b'); befriend('a', 'c'); befriend('b', 'c');
  const G = rpc(U.a, 'group_create', { p_name: '週末小組', p_ids: [P.b.id, P.c.id] }).room;
  ok(/^[0-9a-f-]{36}$/.test(G || '') && /^[0-9a-f-]{36}$/.test(AB || ''), '群「週末小組」和小夏、阿原的私聊都建好了');
  rpc(U.a, 'guest_set', { p_room: G, p_name: '阿澈', p_key: 'gA' });
  rpc(U.b, 'guest_set', { p_room: G, p_name: '小雪', p_key: 'gB' });
  const consent = (room, who) => { const e = rpc(U[who[0]], 'ai', { p_room: room }).epoch; let last = null; for (const k of who) last = rpc(U[k], 'ai', { p_room: room, p_consent: true, p_expected: e }); return last; };
  eq(consent(G, ['a', 'b', 'c']).enabled, true, '群裡三個人都同意 AI 讀取新對話');
  const say = (who, room, body, meta) => rpc(U[who], 'send', { p_room: room, p_kind: 'text', p_body: body, p_meta: meta || {} });
  const claim = (room, owner, trigger, caller, hold) => svc('claim', { p_room: room, p_owner: owner, p_trigger: trigger, p_caller: caller, ...(hold === undefined ? {} : { p_hold: hold }) });
  const post = (room, owner, c, body, trigger) => svc('post', { p_room: room, p_owner: owner, p_token: c.token, p_body: body, p_trigger: trigger, p_seen: c.seen, p_epoch: c.epoch });
  const cool = () => su("update public.warmth_link_guests set last_at = now() - interval '1 minute'; update public.warmth_link_messages set created_at = created_at - interval '2 minutes'");

  console.log('\n主人存角色卡');
  eq(rpc(U.a, 'guest_card', { p_room: G, p_key: 'gX', p_persona: PERSONA }).err, 'LINK_GONE', '不是現在帶著的角色（key 不對）→ LINK_GONE');
  eq(rpc(U.c, 'guest_card', { p_room: G, p_key: 'gA', p_persona: PERSONA }).err, 'LINK_GONE', '沒帶角色的人不能存角色卡');
  eq(rpc(U.d, 'guest_card', { p_room: G, p_key: 'gA', p_persona: PERSONA }).err, 'LINK_FORBIDDEN', '不在群裡的人不能存');
  eq(rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: '字'.repeat(4001) }).err, 'LINK_TOO_BIG', '人設超過 4000 字 → LINK_TOO_BIG');
  eq(rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: PERSONA }), { away: true }, '小夏存了阿澈的角色卡');
  eq(rpc(U.b, 'guest_cards', { p_room: G }), [{ key: 'gA', mine: false, every: false, owner: P.a.id }], '阿原看到：阿澈在主人不在時也能說話（沒有人設）');
  eq(rpc(U.d, 'guest_cards', { p_room: G }).err, 'LINK_FORBIDDEN', '不在群裡的人查不到');
  eq(su("select persona = " + q(PERSONA) + " from public.warmth_friend_cards where owner_id = '" + P.a.id + "'"), 't', '資料庫裡存的是完整的人設');

  console.log('\n代說：佔住、貼出去');
  const t1 = say('b', G, '阿澈，今天有流星雨嗎？');
  let c1 = claim(G, P.a.id, t1.id, U.b);
  // 舊資料和進行中的草稿。升級後仍應能貼出同一則，不會預設分享。
  const state = () => su(`select md5(jsonb_build_array(
    (select jsonb_agg(to_jsonb(x) - 'group_role' - 'role_epoch' order by x.room_id,x.owner_id) from public.warmth_friend_cards x),
    (select jsonb_agg(to_jsonb(x) order by x.id) from public.warmth_link_messages x),
    (select jsonb_agg(to_jsonb(x) order by x.user_id,x.room_id) from public.warmth_link_members x)
  )::text)`);
  const previous=state();
  for (const label of ['套用','再次套用']) {
    const change=psql(['-d',DB,'-f',resolve(ROOT,'supabase/migrations/20270116_warmth_link_circle.sql')]);
    ok(change.status===0,label+' 20270116 群內關係',change.stderr);
  }
  eq(state(),previous,'保留成員、歷史、角色卡與進行中的草稿');
  eq(su('select count(*) from public.warmth_friend_cards where group_role is not null or role_epoch is not null'),'0','既有卡片沒有預設分享群內補充');
  ok(c1.token && c1.persona === PERSONA && c1.name === '阿澈' && c1.owner_name === '小夏' && c1.epoch && c1.seen === t1.id && c1.minor === true && c1.kind === 'group',
    '阿原叫到阿澈 → 後端佔住，拿到人設、主人暱稱、授權版本、在場有未成年人', c1);
  ok(Array.isArray(c1.lines) && c1.lines.some((l) => l.id === t1.id && l.who === '阿原' && !l.bot) && JSON.stringify(c1.guests) === '["小雪"]', '對話記錄有這一句；別人帶來的角色有小雪', [c1.lines, c1.guests]);
  eq(claim(G, P.a.id, t1.id, U.b), { skip: 'later', again: 8000 }, '同一個角色正在寫：第二次先不行，8 秒後再問');
  eq(claim(G, P.a.id, t1.id, U.c).skip, 'trigger', '小魚不能拿阿原說的話請阿澈接（誰在聊就扣誰）');
  eq(claim(G, P.a.id, t1.id, U.a).skip, 'member', '主人自己的角色不走代說');
  eq(claim(G, P.a.id, t1.id, U.d).skip, 'member', '不在群裡的人不行');
  eq(post(G, P.a.id, { ...c1, token: '11111111-1111-4111-8111-111111111111' }, '有喔', t1.id), { skip: 'lost' }, '沒佔住（token 不對）不能貼');
  const p1 = post(G, P.a.id, c1, '有喔！今晚十點以後抬頭看看。', t1.id);
  ok(p1.msg && p1.msg.kind === 'bot' && p1.msg.sender === P.a.id && p1.msg.meta.name === '阿澈' && p1.msg.meta.key === 'gA' && p1.msg.cid === 'away:' + t1.id + ':' + c1.seen,
    '貼出去：記在小夏帶來的阿澈名下（kind bot、meta 只有名字和代號）', p1);
  ok(rpc(U.c, 'messages', { p_room: G, p_after: t1.id }).messages.some((m) => m.id === p1.msg.id && m.body === '有喔！今晚十點以後抬頭看看。'), '小魚收得到這一句');
  eq(claim(G, P.a.id, t1.id, U.b).skip, 'done', '同一句不會代說第二次');
  eq(su("select busy_token is null and done_id = " + c1.seen + " from public.warmth_friend_cards where owner_id = '" + P.a.id + "' and room_id = '" + G + "'"), 't', '貼完放開，記下看過哪一則');

  console.log('\n主人在的時候由主人的裝置回');
  cool();
  eq(rpc(U.a, 'guest_alive', { p_rooms: [G] }), { n: 1, ok: true }, '小夏的裝置報「我在」');
  const t2 = say('b', G, '阿澈你在嗎');
  eq(claim(G, P.a.id, t2.id, U.b), { skip: 'later', again: 20000 }, '主人在：不代說（20 秒後可以再問）');
  su("update public.warmth_friend_cards set alive_at = now() - interval '55 seconds'");
  const almost = claim(G, P.a.id, t2.id, U.b);
  ok(almost.skip === 'later' && almost.again > 0 && almost.again <= 5200, '接近逾時只等剩下的秒數，不提早代答');
  su("update public.warmth_friend_cards set alive_at = now() - interval '61 seconds'");
  ok(claim(G, P.a.id, t2.id, U.b).token, '超過 60 秒沒報：可以代說');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  rpc(U.a, 'guest_alive', { p_rooms: [G] });
  eq(rpc(U.a, 'guest_alive', { p_rooms: [G], p_off: true }).n, 1, 'App 放到背景：馬上報「不在」');
  const c2 = claim(G, P.a.id, t2.id, U.b);
  ok(c2.token, '報了不在之後馬上可以代說');
  eq(svc('release', { p_room: G, p_owner: P.a.id, p_token: c2.token }), { ok: true }, '沒寫成（例如額度用完）就放開');
  ok(claim(G, P.a.id, t2.id, U.b).token, '放開之後同一句可以再試');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");

  console.log('\n有叫到才接');
  cool();
  const t3 = say('b', G, '大家晚安');
  eq(claim(G, P.a.id, t3.id, U.b).skip, 'call', '群裡沒叫名字：不代說');
  rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: PERSONA, p_every: true });
  eq(claim(G, P.a.id, t3.id, U.b).skip, 'call', '主人開了「每句都回」，群裡也要叫名字才代說（免得大家說一句就被扣一次）');
  const t4 = say('b', G, '那我也要看', { reply: p1.msg.id });
  ok(claim(G, P.a.id, t4.id, U.b).token, '引用阿澈說的話＝跟 TA 說話');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  const t4b = say('b', G, 'ACHE 也可以，阿澈的英文名');
  ok(claim(G, P.a.id, t4b.id, U.b).token, '名字不分大小寫、出現在句子中間也算');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  // 私聊：小夏帶阿澈、開「每句都回」
  rpc(U.a, 'guest_set', { p_room: AB, p_name: '阿澈', p_key: 'gA2' });
  consent(AB, ['a', 'b']);
  rpc(U.a, 'guest_card', { p_room: AB, p_key: 'gA2', p_persona: PERSONA, p_every: true });
  cool();
  const d1 = say('b', AB, '今天好累');
  ok(claim(AB, P.a.id, d1.id, U.b).token, '一對一聊天室＋「每句都回」：沒叫名字也代說');

  console.log('\n角色之間接話：連著最多 4 句；先被叫到的先說');
  cool();
  const h1 = say('b', G, '小雪、阿澈，你們覺得呢？');
  ok(claim(G, P.a.id, h1.id, U.b).token, '小雪的主人沒報「我在」、也沒有角色卡：不用等小雪');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  rpc(U.b, 'guest_alive', { p_rooms: [G] });
  eq(claim(G, P.a.id, h1.id, U.b), { wait: true }, '小雪的主人在、先被叫到名字：阿澈等小雪先說');
  ok(claim(G, P.a.id, h1.id, U.b, false).token, '等太久（p_hold false）就不等了');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  const ep = rpc(U.b, 'ai', { p_room: G }).epoch;
  const sx = rpc(U.b, 'send', { p_room: G, p_kind: 'bot', p_body: '我覺得很好呀，阿澈呢？', p_meta: { epoch: ep } });
  const ch = claim(G, P.a.id, h1.id, U.b);
  ok(ch.token && ch.lines.some((l) => l.id === sx.id && l.bot && l.who === '小雪'), '小雪說完了：阿澈接著說，而且看得到小雪那句', ch);
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  ok(claim(G, P.a.id, sx.id, U.b).token, '阿原帶來的小雪叫阿澈：阿原可以請阿澈接（費用算阿原的）');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  // 再塞三句角色的話：連著 4 句之後就停
  const bots = [];
  for (let i = 0; i < 3; i++) { su("update public.warmth_link_guests set last_at = null"); bots.push(rpc(U.b, 'send', { p_room: G, p_kind: 'bot', p_body: '阿澈，第' + (i + 2) + '句', p_meta: { epoch: ep } })); }
  eq(claim(G, P.a.id, bots[2].id, U.b).skip, 'run', '角色已經連著說了 4 句：等真人說話');
  cool();
  const h2 = say('c', G, '阿澈晚安');
  eq(rpc(U.c, 'guest_cards', { p_room: G }).length, 1, '（小魚也看得到阿澈能代說）');
  ok(claim(G, P.a.id, h2.id, U.c).token, '真人一說話就重新算：小魚叫阿澈，算小魚的');

  console.log('\n不貼的情況');
  let ct = claim(G, P.a.id, h2.id, U.c);
  eq(ct.skip, 'later', '（還佔著）');
  su("update public.warmth_friend_cards set busy_token = null, busy_until = null");
  ct = claim(G, P.a.id, h2.id, U.c);
  su("update public.warmth_link_guests set last_at = now() where owner_id = '" + P.a.id + "' and room_id = '" + G + "'");
  const w = post(G, P.a.id, ct, '晚安呀', h2.id);
  ok(w.wait >= 200 && w.wait <= 6300, '阿澈 6 秒內說過話：後端等一下再貼', w);
  su("update public.warmth_link_guests set last_at = null");
  const dev = rpc(U.a, 'send', { p_room: G, p_kind: 'bot', p_body: '我在，晚安', p_meta: { epoch: rpc(U.a, 'ai', { p_room: G }).epoch } });
  ok(dev.id > h2.id, '（小夏剛好回來，她的裝置先讓阿澈回了）');
  eq(post(G, P.a.id, ct, '晚安呀', h2.id), { skip: 'answered' }, '主人自己的裝置已經回了：代說的那句不貼');
  cool();
  const h3 = say('c', G, '阿澈再見');
  ct = claim(G, P.a.id, h3.id, U.c);
  eq(post(G, P.a.id, ct, '想要傳裸照給我嗎', h3.id), { skip: 'safety' }, '內容不安全：不貼，放開');
  ct = claim(G, P.a.id, h3.id, U.c);
  ok(ct.token, '放開之後可以重寫');
  rpc(U.b, 'ai', { p_room: G, p_consent: false });
  eq(post(G, P.a.id, ct, '再見～', h3.id), { skip: 'consent' }, '有人撤回同意：不貼');
  eq(claim(G, P.a.id, h3.id, U.c).skip, 'consent', '撤回之後也不能再佔');
  consent(G, ['a', 'b', 'c']);

  console.log('\n代答中途的改動與角色交接');
  const whereA = " where room_id = " + q(G) + " and owner_id = " + q(P.a.id);
  const released = () => su("select busy_token is null and busy_until is null and busy_snapshot is null from public.warmth_friend_cards" + whereA) === 't';
  const ask = () => {
    cool();
    const question = say('c', G, '阿澈，今晚讀什麼？');
    const draft = claim(G, P.a.id, question.id, U.c);
    if (!draft.token) throw Error('未取得代答權 ' + JSON.stringify(draft));
    return { id: question.id, draft, send: () => post(G, P.a.id, draft, '一起讀星圖。', question.id) };
  };
  const cancel = (name, change, reason) => {
    const request = ask();
    const result = change(request);
    if (result?.err) throw Error(name + ' 的前置操作失敗 ' + result.err);
    const before = su("select count(*) from public.warmth_link_messages where room_id=" + q(G));
    eq(request.send(), { skip: reason }, name + '，取消草稿');
    ok(released() && before === su("select count(*) from public.warmth_link_messages where room_id=" + q(G)), name + '後沒有新訊息，角色能接下一句');
  };
  cancel('送出前撤回點名', ({ id }) => rpc(U.c, 'recall', { p_id: id }), 'stale');
  cancel('點名編輯後仍含角色名', ({ id }) => rpc(U.c, 'manage', { p_id: id, p_action: 'edit', p_body: '阿澈，改問明天的事。' }), 'stale');
  cancel('任一成員清除記錄', () => rpc(U.b, 'clear', { p_room: G }), 'stale');
  cancel('主人回到前景', () => rpc(U.a, 'guest_alive', { p_rooms: [G] }), 'online');
  rpc(U.a, 'guest_alive', { p_rooms: [G], p_off: true });
  cancel('主人改寫人設', () => rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: '改成說話很慢的圖書館員。' }), 'lost');
  cancel('舊版草稿沒有摘要', () => su('update public.warmth_friend_cards set busy_snapshot = null' + whereA), 'stale');
  cancel('代答超過期限', () => su('update public.warmth_friend_cards set busy_until = now()' + whereA), 'expired');
  const pending = ask();
  su('update public.warmth_link_guests set last_at = now()' + whereA);
  ok(pending.send().wait >= 200, '剛講完話，先等發言間隔');
  rpc(U.c, 'recall', { p_id: pending.id });
  eq(pending.send(), { skip: 'stale' }, '等待期間已撤回，第二次貼也要重新檢查');
  const other = say('b', G, '這是今晚原本的介紹。');
  const context = ask();
  ok(context.draft.lines.some(x => x.id === other.id), '另一人的文字確實進了這一輪');
  eq(rpc(U.b, 'manage', { p_id: other.id, p_action: 'edit', p_body: '更正今晚的介紹。' }).id, other.id, '修改模型已讀的另一行');
  eq(context.send(), { skip: 'stale' }, '其他已讀內容有變動，丟棄原稿');
  const original = ask();
  const identical = rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: '改成說話很慢的圖書館員。' });
  ok(identical.away && original.draft.persona === '改成說話很慢的圖書館員。', '相同人設重送成功');
  const latest = say('b', G, '我先找找封面。');
  ok(latest.id > original.draft.seen, '別人補充新話，保留原問題');
  ok(original.send().msg?.body === '一起讀星圖。' && released(), '相同設定和新插話不會擋住原本的回覆');
  const local = ask();
  const response = rpc(U.a, 'send', { p_room: G, p_kind: 'bot', p_body: '改讀散文吧。', p_meta: { epoch: local.draft.epoch } });
  ok(response.id > local.id && local.send().skip === 'answered', '主人已自行回覆，代答作廢');
  eq(claim(G, P.a.id, local.id, U.c), { skip: 'answered' }, '主人裝置已回覆，稍後重試也不再請模型生成');
  const last = ask();
  for (let i = 0; i < 4; i++) {
    su("update public.warmth_link_guests set last_at = null");
    const line = rpc(U.b, 'send', { p_room: G, p_kind: 'bot', p_body: '我找到第' + (i + 1) + '本了。', p_meta: { epoch: last.draft.epoch } });
    if (!(line.id > last.id)) throw Error('無法準備連續發言 ' + line.err);
  }
  eq(last.send(), { skip: 'run' }, '多人同時生成，送出時已連續四句就等真人');
  eq(claim(G, P.a.id, last.id, U.c), { skip: 'run' }, '重試同一則真人點名也不會連講第五句');
  const retry = ask();
  eq(svc('release', { p_room: G, p_owner: P.a.id, p_token: retry.draft.token }), { ok: true }, '主動放開代答');
  ok(released(), '主動放開也清空摘要');
  const next = claim(G, P.a.id, retry.id, U.c);
  ok(next.token && next.token !== retry.draft.token, '重試有獨立權杖');
  eq(retry.send(), { skip: 'lost' }, '過期權杖不能發布');
  ok(post(G, P.a.id, next, '這一則有效。', retry.id).msg && released(), '舊權杖不會取消下一次代答');

  console.log('\n關掉、換角色、請角色離開');
  eq(rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: '' }), { away: false }, '小夏關掉「我不在時也能聊」');
  eq(su("select persona from public.warmth_friend_cards where owner_id = '" + P.a.id + "' and room_id = '" + G + "'"), '', '伺服器上的人設清空了');
  eq(rpc(U.b, 'guest_cards', { p_room: G }), [], '別人看到阿澈不能代說了');
  cool();
  const h4 = say('b', G, '阿澈？');
  eq(claim(G, P.a.id, h4.id, U.b).skip, 'card', '關掉之後不代說');
  rpc(U.a, 'guest_card', { p_room: G, p_key: 'gA', p_persona: PERSONA });
  rpc(U.a, 'guest_set', { p_room: G, p_name: '小澈', p_key: 'gA9' });
  eq(su("select count(*) from public.warmth_friend_cards where owner_id = '" + P.a.id + "' and room_id = '" + G + "'"), '0', '換了一個角色：舊的角色卡馬上刪掉');
  rpc(U.a, 'guest_card', { p_room: AB, p_key: 'gA2', p_persona: PERSONA });
  rpc(U.a, 'guest_remove', { p_room: AB });
  eq(su("select count(*) from public.warmth_friend_cards where room_id = '" + AB + "'"), '0', '請角色離開：角色卡跟著刪掉');

  console.log('\n隱私：人設沒有出現在任何成員拿到的回傳裡');
  const leak = seen.filter((s) => s.includes('銀河鐵道') || s.includes('熱可可'));
  ok(seen.length > 60 && leak.length === 0, seen.length + ' 次成員的回傳裡都沒有人設', leak.slice(0, 2));
} catch (e) {
  fail++; failed.push('測試中斷：' + (e && e.message)); console.error(e);
} finally {
  psql(['-d', 'postgres', '-c', 'drop database if exists ' + DB + ' with (force)']);
}

console.log('\n結果：' + pass + ' 項通過，' + fail + ' 項失敗');
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
