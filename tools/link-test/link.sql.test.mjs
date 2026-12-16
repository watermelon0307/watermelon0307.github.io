#!/usr/bin/env node
/* 聯機好友 · 資料庫函式測試（真的 PostgreSQL）
   用法：node tools/link-test/link.sql.test.mjs
   加上 WITH_FRIENDS=1 會在舊版遷移後套用好友更新，並驗證全員授權。
   需要一個連得上的 PostgreSQL（psql 讀 PGHOST／PGPORT／PGUSER／PGPASSWORD），帳號要能建立資料庫與角色。
   做的事：建一個用完就刪的資料庫 → 放進最小的 Supabase 環境（tools/link-test/stub-auth.sql：auth.users、auth.uid()、anon／authenticated）
   → 把 supabase/migrations/20270104_warmth_link.sql 套用兩次（要能重複執行）→ 用四個不同的使用者，以 authenticated 角色叫每一支函式。
   沒有 PostgreSQL 可以連的時候直接結束（代碼 2），不會假裝測過。 */
import { spawn, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const MIG = resolve(ROOT, 'supabase/migrations/20270104_warmth_link.sql');
const WITH_FRIENDS = process.env.WITH_FRIENDS === '1';
const STUB = resolve(HERE, 'stub-auth.sql');
const DB = 'warmth_link_test_' + process.pid;

function psql(args, input) { return spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
const ping = psql(['-d', 'postgres', '-Atc', 'select 1']);
if (ping.status !== 0) { console.error('連不上 PostgreSQL（psql -d postgres 失敗）：' + String(ping.stderr || ping.error || '').trim() + '\n這支測試沒有跑。'); process.exit(2); }

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, a);

/* ---------- SQL 字面值 ---------- */
const q = (s) => { let t = 'q'; while (String(s).includes('$' + t + '$')) t += 'x'; return '$' + t + '$' + s + '$' + t + '$'; };
function lit(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return 'array[' + v.map((x) => q(x)).join(',') + ']::uuid[]';
  if (typeof v === 'object') return q(JSON.stringify(v)) + '::jsonb';
  return q(v);
}
const callSql = (uid, name, args) => (uid ? "set request.jwt.claim.sub = '" + uid + "'; " : '') + 'set role authenticated; select public.warmth_link_' + name + '(' + Object.entries(args || {}).map(([k, v]) => k + ' => ' + lit(v)).join(', ') + ');';
const seen = [];   // 每個人實際拿到的回傳（用來檢查帳號 id 沒有外流）
/** 以某個使用者的身分叫函式。成功回 JSON；失敗回 { err: 代碼, msg } */
function rpc(uid, name, args) {
  const r = psql(['-d', DB, '-At'], callSql(uid, name, args));
  if (r.status !== 0) { const m = /ERROR:\s*([A-Z_]+):\s*(.*)/.exec(r.stderr || ''); return { err: m ? m[1] : 'SQL', msg: m ? m[2] : String(r.stderr).trim() }; }
  const out = r.stdout.trim().split('\n').pop();
  seen.push([uid, out]);
  try { return JSON.parse(out); } catch (e) { return { err: 'PARSE', msg: out }; }
}
const rpcAsync = (uid, name, args) => new Promise((res) => {
  const p = spawn('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-At']); let o = '', e = '';
  p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e += d; });
  p.on('close', (code) => { if (code !== 0) { const m = /ERROR:\s*([A-Z_]+):\s*(.*)/.exec(e); res({ err: m ? m[1] : 'SQL', msg: e.trim() }); } else { try { res(JSON.parse(o.trim().split('\n').pop())); } catch (x) { res({ err: 'PARSE', msg: o }); } } });
  p.stdin.end(callSql(uid, name, args));
});
/** 管理者直接下 SQL（只用來準備資料、把時間往前撥、檢查結果） */
function su(sql) { const r = psql(['-d', DB, '-At'], sql); if (r.status !== 0) throw new Error('管理者 SQL 失敗：' + r.stderr); return r.stdout.trim(); }
const asRole = (role, uid, sql) => psql(['-d', DB, '-At'], (uid ? "set request.jwt.claim.sub = '" + uid + "'; " : '') + 'set role ' + role + '; ' + sql);

const U = { a: '00000000-0000-4000-8000-00000000000a', b: '00000000-0000-4000-8000-00000000000b', c: '00000000-0000-4000-8000-00000000000c', d: '00000000-0000-4000-8000-00000000000d', e: '00000000-0000-4000-8000-00000000000e' };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const big = (kb) => 'data:image/jpeg;base64,' + 'A'.repeat(kb * 1024);

try {
  /* ---------- 準備 ---------- */
  console.log('\n準備：建資料庫、套用兩次');
  // 和 Supabase 一樣用 UTF8（字數上限是照「字」算的；SQL_ASCII 會變成照位元組算）
  ok(psql(['-d', 'postgres', '-c', "create database " + DB + " encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"]).status === 0, '建立用完就刪的資料庫 ' + DB + '（UTF8）');
  ok(psql(['-d', DB, '-f', STUB]).status === 0, '放進最小的 Supabase 環境（auth.uid()、角色）');
  const a1 = psql(['-d', DB, '-f', MIG]); ok(a1.status === 0, '第一次套用 20270104_warmth_link.sql', a1.stderr);
  const a2 = psql(['-d', DB, '-f', MIG]); ok(a2.status === 0, '第二次套用（可以重複執行）', String(a2.stderr).split('\n').filter((l) => /ERROR/.test(l)).join('\n'));
  if (WITH_FRIENDS) {
    const upgraded=psql(['-d', DB, '-f', resolve(ROOT,'supabase/migrations/20270109_warmth_friends.sql')]);
    ok(upgraded.status===0,'套用 WARMTH Friends 升級',upgraded.stderr);
  }
  su(Object.values(U).map((u) => "insert into auth.users(id, email) values ('" + u + "', '" + u.slice(-1) + "@secret.example');").join(' '));

  /* ---------- 權限 ---------- */
  console.log('\n權限：表不能直接碰，函式只給登入的人');
  const tables = su("select string_agg(tablename, ',') from pg_tables where schemaname = 'public' and tablename like 'warmth_link_%'").split(',');
  ok(tables.length === 11, '十一張表都建好了', tables);
  ok(tables.every((t) => /permission denied/.test(asRole('authenticated', U.a, 'select count(*) from public.' + t).stderr)), 'authenticated 直接 select 每一張表都被拒絕');
  ok(tables.every((t) => /permission denied/.test(asRole('anon', null, 'select count(*) from public.' + t).stderr)), 'anon 直接 select 每一張表都被拒絕');
  ok(/permission denied/.test(asRole('authenticated', U.a, "insert into public.warmth_link_friends(user_id, friend_id) values (gen_random_uuid(), gen_random_uuid())").stderr), 'authenticated 不能直接寫好友表');
  ok(/permission denied/.test(asRole('authenticated', U.a, "delete from public.warmth_link_messages").stderr), 'authenticated 不能直接刪訊息');
  eq(su("select count(*) from pg_tables where schemaname = 'public' and tablename like 'warmth_link_%' and not rowsecurity"), '0', '每一張表都開了 RLS');
  eq(su("select count(*) from pg_policies where schemaname = 'public' and tablename like 'warmth_link_%'"), '0', '沒有任何 policy（只能走函式）');
  ok(/permission denied/.test(asRole('authenticated', U.a, 'select public.warmth_link__me()').stderr), '內部小工具 warmth_link__me() 不給網頁叫');
  ok(/permission denied/.test(asRole('authenticated', U.a, "select public.warmth_link__befriend(gen_random_uuid(), gen_random_uuid())").stderr), '內部小工具 warmth_link__befriend() 不給網頁叫');
  ok(/permission denied/.test(asRole('anon', null, 'select public.warmth_link_hello()').stderr), 'anon 不能叫 warmth_link_hello');
  eq(su("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'warmth\\_link\\_%' and p.proname not like 'warmth\\_link\\_\\_%' and (not p.prosecdef or not has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))"), '0', '對外的函式都是 SECURITY DEFINER、只給 authenticated');
  eq(rpc(null, 'hello', {}).err, 'LINK_AUTH', '沒登入（沒有 auth.uid()）→ LINK_AUTH');
  eq(rpc(U.a, 'friends', {}).err, 'LINK_NO_PROFILE', '還沒有名片 → LINK_NO_PROFILE');
  eq(rpc(U.a, 'badge', {}), { unread: 0, requests: 0 }, '還沒有名片時小紅點是 0，不報錯');

  /* ---------- 名片與好友碼 ---------- */
  console.log('\n名片與好友碼');
  const P = {};
  for (const k of ['a', 'b', 'c', 'd']) P[k] = rpc(U[k], 'hello', { p_nick: { a: '小夏', b: '阿澈', c: '栗子', d: '路人丁' }[k], p_avatar: k === 'a' ? PNG : null });
  ok(Object.values(P).every((p) => /^[2-9A-HJ-NP-Z]{8}$/.test(p.code)), '好友碼是 8 碼、只有不會看錯的字', Object.values(P).map((p) => p.code));
  eq(new Set(Object.values(P).map((p) => p.code)).size, 4, '每個人的好友碼都不一樣');
  ok(Object.values(P).every((p) => !Object.values(U).includes(p.id)), '名片編號不是帳號 id');
  const again = rpc(U.a, 'hello', { p_nick: '別的名字' });
  ok(again.code === P.a.code && again.nickname === '小夏' && again.id === P.a.id, '再叫一次 hello：同一張名片，不會蓋掉暱稱', again);
  eq(rpc(U.a, 'profile_set', { p_nick: '小夏天' }).nickname, '小夏天', '改暱稱');
  eq(rpc(U.a, 'profile_set', { p_nick: '   ' }).err, 'LINK_BAD', '暱稱不能空白');
  eq(rpc(U.a, 'profile_set', { p_avatar: 'https://evil.example/x.png' }).err, 'LINK_BAD', '頭像不收網址（只收 data URL）');
  eq(rpc(U.a, 'profile_set', { p_avatar: big(220) }).err, 'LINK_TOO_BIG', '頭像超過 200 KB → LINK_TOO_BIG');
  eq(rpc(U.a, 'profile_set', { p_avatar: '' }).avatar, null, '空字串＝拿掉頭像');
  rpc(U.a, 'profile_set', { p_nick: '小夏', p_avatar: PNG });

  let f = rpc(U.a, 'find', { p_code: P.b.code.slice(0, 4).toLowerCase() + ' ' + P.b.code.slice(4) });
  ok(f.found === true && f.nickname === '阿澈' && f.state === 'none' && JSON.stringify(Object.keys(f).sort()) === JSON.stringify(['avatar', 'code', 'found', 'nickname', 'state']), '用好友碼找人（小寫、有空格也行）：只回暱稱、頭像、好友碼、關係', f);
  eq(rpc(U.a, 'find', { p_code: P.a.code }).state, 'self', '找到自己 → self');
  eq(rpc(U.a, 'find', { p_code: 'ZZZZ9999' }), { found: false }, '沒有這個碼 → found=false');
  eq(rpc(U.a, 'find', { p_code: 'ABC' }).err, 'LINK_BAD', '不是 8 碼 → LINK_BAD');
  eq(rpc(U.a, 'find', { p_code: 'ABCD01IO' }).err, 'LINK_BAD', '有 0／1／I／O → LINK_BAD');

  /* ---------- 好友申請 ---------- */
  console.log('\n好友申請 → 接受 → 兩邊都是好友');
  eq(rpc(U.a, 'request', { p_code: P.a.code }).err, 'LINK_BAD', '不能加自己');
  eq(rpc(U.a, 'request', { p_code: 'ZZZZ9999' }), { state: 'not_found' }, '申請不存在的碼 → not_found');
  eq(rpc(U.a, 'request', { p_code: P.b.code, p_note: '我是小夏，一起玩' }), { state: 'pending_out' }, 'A 用 B 的好友碼送出申請');
  eq(rpc(U.a, 'request', { p_code: P.b.code }), { state: 'pending_out' }, '重複送不會多一筆');
  eq(su('select count(*) from public.warmth_link_requests'), '1', '資料庫裡只有一筆申請');
  eq(rpc(U.a, 'find', { p_code: P.b.code }).state, 'pending_out', 'A 再查 B：已送出');
  eq(rpc(U.b, 'find', { p_code: P.a.code }).state, 'pending_in', 'B 查 A：對方申請了你');
  let rq = rpc(U.b, 'requests', {});
  ok(rq.incoming.length === 1 && rq.incoming[0].from.nickname === '小夏' && rq.incoming[0].note === '我是小夏，一起玩' && rq.incoming[0].from.id === P.a.id, 'B 收到申請：看得到暱稱、留言', rq);
  eq(rpc(U.b, 'badge', {}).requests, 1, 'B 的小紅點：1 個新的好友');
  eq(rpc(U.a, 'requests', {}).outgoing.length, 1, 'A 看得到自己送出的');
  eq(rpc(U.a, 'respond', { p_id: rq.incoming[0].id, p_accept: true }).err, 'LINK_NOT_FOUND', 'A 不能替 B 接受自己送的申請');
  eq(rpc(U.c, 'respond', { p_id: rq.incoming[0].id, p_accept: true }).err, 'LINK_NOT_FOUND', 'C 不能回覆別人的申請');
  eq(rpc(U.a, 'direct', { p_friend: P.b.id }).err, 'LINK_NOT_FRIEND', '還不是好友不能開私聊');
  const acc = rpc(U.b, 'respond', { p_id: rq.incoming[0].id, p_accept: true });
  ok(acc.state === 'friend' && /^[0-9a-f-]{36}$/.test(acc.room), 'B 接受 → 成為好友，私聊建立好', acc);
  const AB = acc.room;
  eq(rpc(U.b, 'respond', { p_id: rq.incoming[0].id, p_accept: true }).err, 'LINK_ALREADY', '同一個申請不能回兩次');
  const fa = rpc(U.a, 'friends', {}).friends, fb = rpc(U.b, 'friends', {}).friends;
  ok(fa.length === 1 && fa[0].id === P.b.id && fa[0].room === AB && fb.length === 1 && fb[0].id === P.a.id && fb[0].room === AB, '兩邊的好友清單都有對方，指到同一個私聊', [fa, fb]);
  eq(rpc(U.a, 'request', { p_code: P.b.code }).err, 'LINK_ALREADY', '已經是好友再申請 → LINK_ALREADY');
  eq(rpc(U.a, 'direct', { p_friend: P.b.id }).room, AB, 'direct() 回同一個聊天室');
  // 互相申請 → 直接成為好友
  rpc(U.a, 'request', { p_code: P.c.code });
  const mutual = rpc(U.c, 'request', { p_code: P.a.code });
  ok(mutual.state === 'friend' && mutual.room, '對方已經先申請你 → 直接成為好友', mutual);
  const AC = mutual.room;
  // 婉拒
  rpc(U.d, 'request', { p_code: P.b.code, p_note: '嗨' });
  const rq2 = rpc(U.b, 'requests', {}).incoming;
  eq(rpc(U.b, 'respond', { p_id: rq2[0].id, p_accept: false }), { state: 'declined' }, 'B 婉拒 D');
  eq(rpc(U.b, 'friends', {}).friends.length, 1, '婉拒之後沒有變成好友');
  eq(rpc(U.d, 'requests', {}).outgoing[0].status, 'pending', '被婉拒的人只看到「等待中」');

  /* ---------- 不是好友／不是成員 ---------- */
  console.log('\n不是成員的人什麼都碰不到');
  for (const [name, args] of [['messages', { p_room: AB }], ['send', { p_room: AB, p_kind: 'text', p_body: '偷看' }], ['room', { p_room: AB }], ['read', { p_room: AB }], ['clear', { p_room: AB }], ['room_update', { p_room: AB, p_patch: { muted: true } }], ['guest_set', { p_room: AB, p_name: '偷渡' }]]) {
    eq(rpc(U.c, name, args).err, 'LINK_FORBIDDEN', 'C 不能對 A、B 的私聊叫 ' + name);
  }
  eq(rpc(U.c, 'messages', { p_room: '11111111-1111-4111-8111-111111111111' }).err, 'LINK_FORBIDDEN', '不存在的聊天室回同一個錯（不透露有沒有）');
  eq(rpc(U.d, 'direct', { p_friend: P.a.id }).err, 'LINK_NOT_FRIEND', 'D 不能直接開和 A 的私聊');

  /* ---------- 傳訊息、未讀、已讀 ---------- */
  console.log('\n傳訊息、讀訊息、未讀、已讀');
  const m1 = rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '  晚安，今天過得怎麼樣？ ', p_client_id: 'cid-1' });
  ok(m1.id > 0 && m1.sender === P.a.id && m1.body === '晚安，今天過得怎麼樣？' && m1.kind === 'text', '文字訊息：寄件人是伺服器填的、頭尾空白去掉', m1);
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '不一樣的字', p_client_id: 'cid-1' }).id, m1.id, '同一個 client_id 重送 → 回原本那一則，不會多一則');
  let rb = rpc(U.b, 'rooms', {}).rooms;
  ok(rb.length === 1 && rb[0].unread === 1 && rb[0].last.text === '晚安，今天過得怎麼樣？' && rb[0].peer.nickname === '小夏' && rb[0].peer.friend === true && rb[0].kind === 'direct', 'B 的聊天列表：未讀 1、最後一句、對方的名字', rb);
  eq(rpc(U.b, 'badge', {}).unread, 1, 'B 的小紅點：1 則未讀');
  eq(rpc(U.a, 'rooms', {}).rooms.find((r) => r.id === AB).unread, 0, 'A 自己傳的不算未讀');
  let got = rpc(U.b, 'messages', { p_room: AB });
  ok(got.messages.length === 2 && got.messages[0].kind === 'system' && got.messages[1].id === m1.id && got.more === false, 'B 讀到：一則系統提示＋這則訊息', got);
  eq(rpc(U.a, 'messages', { p_room: AB }).seen < m1.id, true, 'B 還沒讀：A 看到的「對方讀到」在這則之前');
  eq(rpc(U.b, 'read', { p_room: AB, p_upto: 999999 }).read, m1.id, '標成已讀（不會超過最後一則）');
  eq(rpc(U.b, 'rooms', {}).rooms[0].unread, 0, '已讀之後未讀 0');
  eq(rpc(U.a, 'messages', { p_room: AB }).seen, m1.id, 'A 看得到 B 讀到哪裡');
  const v1 = rpc(U.b, 'send', { p_room: AB, p_kind: 'voice', p_body: '剛到家，有點累', p_meta: { dur: 4 } });
  ok(v1.kind === 'voice' && v1.meta.dur === 4 && v1.body === '剛到家，有點累', '語音（文字＋秒數）', v1);
  const s1 = rpc(U.a, 'send', { p_room: AB, p_kind: 'sticker', p_meta: { id: 'warm.hug', name: '抱抱' } });
  ok(s1.kind === 'sticker' && s1.meta.id === 'warm.hug', '內建表情', s1);
  const s2 = rpc(U.a, 'send', { p_room: AB, p_kind: 'sticker', p_meta: { img: PNG, name: '自己的' } });
  ok(s2.meta.img === PNG, '自己的表情（小圖）', s2.err || s2.kind);
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'sticker', p_meta: { img: big(110) } }).err, 'LINK_TOO_BIG', '表情超過 100 KB → LINK_TOO_BIG');
  const i1 = rpc(U.a, 'send', { p_room: AB, p_kind: 'image', p_meta: { img: PNG, w: 1, h: 1, evil: '<script>' } });
  ok(i1.kind === 'image' && i1.meta.img === PNG && !('evil' in i1.meta), '圖片：只留認得的欄位', i1.err || Object.keys(i1.meta));
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'image', p_meta: { img: 'https://evil.example/a.png' } }).err, 'LINK_BAD', '圖片不收網址');
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'image', p_meta: { img: 'data:text/html;base64,PHNjcmlwdD4=' } }).err, 'LINK_BAD', '圖片不收 data:text/html');
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'image', p_meta: { img: big(420) } }).err, 'LINK_TOO_BIG', '圖片超過 400 KB → LINK_TOO_BIG');
  ok(rpc(U.a, 'send', { p_room: AB, p_kind: 'image', p_meta: { img: big(380) } }).id > 0, '380 KB 的圖片收得下');
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '字'.repeat(2001) }).err, 'LINK_TOO_BIG', '文字超過 2000 字 → LINK_TOO_BIG');
  ok(rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '字'.repeat(2000) }).id > 0, '剛好 2000 字可以');
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '  \n ' }).err, 'LINK_BAD', '空白訊息 → LINK_BAD');
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'system', p_body: '假的系統提示' }).err, 'LINK_BAD', '網頁不能傳 system');
  eq(rpc(U.a, 'send', { p_room: AB, p_kind: 'bot', p_body: '我是角色' }).err, 'LINK_FORBIDDEN', '沒帶角色不能傳 bot');
  // 翻頁
  const page1 = rpc(U.b, 'messages', { p_room: AB, p_limit: 3 });
  ok(page1.messages.length === 3 && page1.more === true && page1.messages[2].id === page1.last_id, '最新一頁 3 則、還有更早的', page1.messages.map((m) => m.id));
  const page2 = rpc(U.b, 'messages', { p_room: AB, p_before: page1.messages[0].id, p_limit: 3 });
  ok(page2.messages.length === 3 && page2.messages[2].id < page1.messages[0].id, '往前翻一頁', page2.messages.map((m) => m.id));
  const after = rpc(U.b, 'messages', { p_room: AB, p_after: m1.id, p_limit: 2 });
  ok(after.messages.length === 2 && after.messages[0].id === v1.id && after.more === true, '拿某一則之後的新訊息（由舊到新）', after.messages.map((m) => m.id));
  eq(rpc(U.b, 'messages', { p_room: AB, p_limit: 5000 }).messages.length <= 100, true, '一次最多 100 則');

  /* ---------- 撤回、清空 ---------- */
  console.log('\n撤回、清空聊天記錄');
  const r1 = rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '這句打錯了' });
  eq(rpc(U.b, 'recall', { p_id: r1.id }).err, 'LINK_NOT_FOUND', 'B 不能撤回 A 的訊息');
  eq(rpc(U.a, 'recall', { p_id: r1.id }), { recalled: true }, 'A 撤回自己剛傳的');
  const afterRecall = rpc(U.b, 'messages', { p_room: AB, p_after: r1.id - 1 }).messages;
  ok(afterRecall[0].recalled === true && afterRecall[0].body === '' && afterRecall[1].kind === 'system' && afterRecall[1].meta.recall === r1.id, '撤回後：內容清掉，另有一則系統提示告訴大家哪一則被撤回', afterRecall);
  eq(su('select body from public.warmth_link_messages where id = ' + r1.id), '', '資料庫裡的內容也清掉了');
  su("update public.warmth_link_messages set created_at = created_at - interval '3 minutes' where id = " + m1.id);
  eq(rpc(U.a, 'recall', { p_id: m1.id }).err, 'LINK_TOO_LATE', '超過 2 分鐘 → LINK_TOO_LATE');
  const nb = rpc(U.b, 'messages', { p_room: AB, p_limit: 100 }).messages.length;
  ok(rpc(U.b, 'clear', { p_room: AB }).cleared > 0, 'B 清空聊天記錄');
  eq(rpc(U.b, 'messages', { p_room: AB }).messages.length, 0, 'B 這邊空了');
  eq(rpc(U.b, 'rooms', {}).rooms.find((r) => r.id === AB).last, null, 'B 的列表上也沒有最後一句');
  eq(rpc(U.a, 'messages', { p_room: AB, p_limit: 100 }).messages.length, nb, 'A 那邊一則都沒少');
  rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '清空之後的新訊息' });
  eq(rpc(U.b, 'messages', { p_room: AB }).messages.length, 1, '清空之後的新訊息 B 看得到');

  /* ---------- 備註、免打擾、置頂 ---------- */
  console.log('\n備註、免打擾、置頂');
  eq(rpc(U.a, 'remark', { p_friend: P.b.id, p_remark: '  澈澈 ' }), { remark: '澈澈' }, 'A 給 B 備註');
  eq(rpc(U.a, 'rooms', {}).rooms.find((r) => r.id === AB).peer.remark, '澈澈', '聊天列表帶著備註');
  eq(rpc(U.b, 'friends', {}).friends[0].remark, '', 'B 那邊看不到 A 給的備註');
  eq(rpc(U.a, 'remark', { p_friend: P.d.id, p_remark: 'x' }).err, 'LINK_NOT_FRIEND', '不是好友不能備註');
  const up = rpc(U.b, 'room_update', { p_room: AB, p_patch: { muted: true, pinned: true } });
  ok(up.me.muted === true && up.me.pinned === true, 'B 開免打擾＋置頂', up.me);
  rpc(U.a, 'send', { p_room: AB, p_kind: 'text', p_body: '免打擾時的訊息' });
  eq(rpc(U.b, 'badge', {}).unread, 0, '免打擾的聊天不算進小紅點');
  eq(rpc(U.b, 'rooms', {}).rooms.find((r) => r.id === AB).unread > 0, true, '但列表上那一列還是有未讀數');
  eq(rpc(U.a, 'room', { p_room: AB }).me.muted, false, 'A 自己的設定不受影響');
  eq(rpc(U.a, 'room_update', { p_room: AB, p_patch: { name: '改名' } }).err, 'LINK_BAD', '私聊不能改群名');

  /* ---------- 群聊 ---------- */
  console.log('\n群聊：建立、邀請、移出、退出、群主交接');
  eq(rpc(U.a, 'group_create', { p_name: '晚餐吃什麼', p_ids: [P.d.id] }).err, 'LINK_NOT_FRIEND', '不是好友的人拉不進群');
  eq(rpc(U.a, 'group_create', { p_name: '晚餐吃什麼', p_ids: [] }).err, 'LINK_BAD', '至少要選一位好友');
  const G = rpc(U.a, 'group_create', { p_name: '晚餐吃什麼', p_ids: [P.b.id] }).room;
  ok(/^[0-9a-f-]{36}$/.test(G || ''), 'A 建群，拉 B');
  rpc(U.a, 'send', { p_room: G, p_kind: 'text', p_body: 'C 進來之前說的話' });
  eq(rpc(U.b, 'invite', { p_room: G, p_ids: [P.c.id] }).err, 'LINK_NOT_FRIEND', 'B 和 C 不是好友 → B 邀不了 C');
  eq(rpc(U.c, 'invite', { p_room: G, p_ids: [P.a.id] }).err, 'LINK_FORBIDDEN', '不在群裡的人不能邀請');
  eq(rpc(U.a, 'invite', { p_room: G, p_ids: [P.c.id] }), { added: 1 }, 'A 邀請自己的好友 C');
  eq(rpc(U.a, 'invite', { p_room: G, p_ids: [P.c.id] }), { added: 0 }, '已經在群裡的人不會重複加');
  let gi = rpc(U.c, 'room', { p_room: G });
  ok(gi.members.length === 3 && gi.owner === P.a.id && gi.members[0].id === P.a.id && gi.members[0].owner === true && gi.name === '晚餐吃什麼', '群資訊：三個人、群主是 A、群主排第一', gi.members.map((m) => m.nickname));
  ok(!rpc(U.c, 'messages', { p_room: G, p_limit: 100 }).messages.some((m) => m.body === 'C 進來之前說的話'), 'C 看不到自己進群之前的訊息');
  eq(rpc(U.c, 'rooms', {}).rooms.find((r) => r.id === G).n, 3, 'C 的列表上顯示 3 人');
  eq(rpc(U.d, 'messages', { p_room: G }).err, 'LINK_FORBIDDEN', '不在群裡的 D 讀不到');
  eq(rpc(U.b, 'room_update', { p_room: G, p_patch: { name: '我來改' } }).err, 'LINK_FORBIDDEN', '不是群主不能改群名');
  eq(rpc(U.b, 'room_update', { p_room: G, p_patch: { notice: '我來寫' } }).err, 'LINK_FORBIDDEN', '不是群主不能改公告');
  gi = rpc(U.a, 'room_update', { p_room: G, p_patch: { name: '宵夜吃什麼', notice: '每週五晚上集合', avatar: PNG } });
  ok(gi.name === '宵夜吃什麼' && gi.notice === '每週五晚上集合' && gi.avatar === PNG, '群主改群名、公告、群頭像', [gi.name, gi.notice]);
  eq(rpc(U.b, 'room_update', { p_room: G, p_patch: { nick: '澈' } }).members.find((m) => m.id === P.b.id).nick, '澈', 'B 改自己的群暱稱');
  rpc(U.b, 'send', { p_room: G, p_kind: 'text', p_body: '我想吃拉麵' });
  eq(rpc(U.a, 'rooms', {}).rooms.find((r) => r.id === G).last.by, '澈澈', '列表的最後一句前面是「我給的備註」');
  eq(rpc(U.c, 'rooms', {}).rooms.find((r) => r.id === G).last.by, '澈', '沒有備註的人看到群暱稱');
  eq(rpc(U.b, 'remove', { p_room: G, p_user: P.c.id }).err, 'LINK_FORBIDDEN', '不是群主不能移出成員');
  eq(rpc(U.a, 'remove', { p_room: G, p_user: P.a.id }).err, 'LINK_BAD', '群主不能移出自己');
  eq(rpc(U.a, 'remove', { p_room: G, p_user: P.c.id }), { removed: true }, '群主移出 C');
  eq(rpc(U.c, 'messages', { p_room: G }).err, 'LINK_FORBIDDEN', '被移出之後 C 讀不到');
  ok(!rpc(U.c, 'rooms', {}).rooms.some((r) => r.id === G), 'C 的列表上沒有這個群了');
  rpc(U.a, 'invite', { p_room: G, p_ids: [P.c.id] });
  eq(rpc(U.b, 'owner_set', { p_room: G, p_user: P.b.id }).err, 'LINK_FORBIDDEN', '不是群主不能轉讓群主');
  eq(rpc(U.a, 'leave', { p_room: G }), { left: true, deleted: false }, '群主 A 退出');
  gi = rpc(U.b, 'room', { p_room: G });
  ok(gi.owner === P.b.id && gi.members.length === 2, '群主交給最早加入的 B', gi.owner);
  eq(rpc(U.a, 'messages', { p_room: G }).err, 'LINK_FORBIDDEN', '退出之後 A 讀不到');
  eq(rpc(U.b, 'owner_set', { p_room: G, p_user: P.c.id }), { owner: P.c.id }, 'B 把群主轉讓給 C');
  eq(rpc(U.b, 'leave', { p_room: G }).deleted, false, 'B 退出');
  eq(rpc(U.c, 'leave', { p_room: G }), { left: true, deleted: true }, '最後一個人退出 → 群刪掉');
  eq(su("select count(*) from public.warmth_link_rooms where id = '" + G + "'") + '/' + su("select count(*) from public.warmth_link_messages where room_id = '" + G + "'"), '0/0', '群和裡面的訊息都刪乾淨了');
  eq(rpc(U.a, 'leave', { p_room: AB }).err, 'LINK_BAD', '私聊不能「退出」');

  /* ---------- 一起跟角色聊天 ---------- */
  console.log('\n帶角色進來');
  const G2 = rpc(U.a, 'group_create', { p_name: '', p_ids: [P.b.id, P.c.id] }).room;
  ok(rpc(U.a, 'room', { p_room: G2 }).name.length > 0, '沒填群名 → 用成員的名字');
  eq(rpc(U.a, 'guest_set', { p_room: G2, p_name: '沈硯', p_avatar: big(110) }).err, 'LINK_TOO_BIG', '角色頭像超過 100 KB → LINK_TOO_BIG');
  eq(rpc(U.a, 'guest_set', { p_room: G2, p_name: '沈硯', p_avatar: PNG, p_key: 'g1' }), { ok: true }, 'A 帶角色「沈硯」進群');
  gi = rpc(U.b, 'room', { p_room: G2 });
  ok(gi.guests.length === 1 && gi.guests[0].name === '沈硯' && gi.guests[0].owner === P.a.id && gi.guests[0].mine === false && JSON.stringify(Object.keys(gi.guests[0]).sort()) === JSON.stringify(['avatar', 'key', 'mine', 'name', 'owner']), '別人看到：角色的名字、頭像、是誰帶來的（沒有別的）', gi.guests);
  let epoch;
  if (WITH_FRIENDS) {
    const ai=uid=>rpc(uid,'ai',{p_room:G2});
    epoch=ai(U.a).epoch;
    const grant=uid=>rpc(uid,'ai',{p_room:G2,p_consent:true,p_expected:epoch});
    grant(U.a);grant(U.c);
    eq(rpc(U.a,'send',{p_room:G2,p_kind:'bot',p_body:'等大家同意',p_meta:{epoch}}).err,'LINK_FORBIDDEN','仍有人沒同意時，角色不能發言');
    eq(grant(U.b).enabled,true,'最後一人授權才會開啟');
  }
  const bot1 = rpc(U.a, 'send', { p_room: G2, p_kind: 'bot', p_body: '你們在聊什麼？', p_meta: { name: '冒名的名字',epoch } });
  ok(bot1.kind === 'bot' && bot1.meta.name === '沈硯' && bot1.sender === P.a.id, '角色說話：名字用伺服器記的，寄件人是帶角色來的人', bot1);
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'bot', p_body: '馬上又一句', p_meta:{epoch} }).err, 'LINK_RATE', '同一個角色 6 秒內不能連說（擋住互相接話的迴圈）');
  eq(rpc(U.b, 'send', { p_room: G2, p_kind: 'bot', p_body: '我沒帶角色', p_meta:{epoch} }).err, 'LINK_FORBIDDEN', '沒帶角色的人不能用角色的身分說話');
  eq(rpc(U.b, 'guest_remove', { p_room: G2, p_owner: P.a.id }).err, 'LINK_FORBIDDEN', '別人不能請走 A 帶來的角色（不是群主）');
  eq(rpc(U.a, 'guest_remove', { p_room: G2 }), { removed: true }, 'A 讓角色離開');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'bot', p_body: '還在嗎' }).err, 'LINK_FORBIDDEN', '角色離開之後不能再說話');
  rpc(U.b, 'guest_set', { p_room: G2, p_name: '江逾白' });
  rpc(U.a, 'remove', { p_room: G2, p_user: P.b.id });
  eq(rpc(U.a, 'room', { p_room: G2 }).guests.length, 0, '成員離開，他帶來的角色跟著離開');
  rpc(U.a, 'invite', { p_room: G2, p_ids: [P.b.id] });

  /* ---------- 紅包、轉帳 ---------- */
  console.log('\n紅包、轉帳');
  su("update public.warmth_link_messages set created_at = created_at - interval '5 minutes'");   // 前面傳的不算進每分鐘 30 則
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 0, count: 1 } }).err, 'LINK_BAD', '金額 0 → LINK_BAD');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 12.5, count: 1 } }).err, 'LINK_BAD', '金額不是整數（×10 之後）→ LINK_BAD');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 2000001, count: 1 } }).err, 'LINK_BAD', '金額超過上限 → LINK_BAD');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 100, count: 4 } }).err, 'LINK_BAD', '紅包個數比群人數多 → LINK_BAD');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 2, count: 3 } }).err, 'LINK_BAD', '金額不夠每人 0.1 → LINK_BAD');
  let sums = true, mins = true;
  for (let i = 0; i < 12; i++) {
    const sh = su('select public.warmth_link__split(' + (3 + i * 37) + ', 3, \'luck\')').replace(/[{}]/g, '').split(',').map(Number);
    if (sh.length !== 3 || sh.reduce((x, y) => x + y, 0) !== 3 + i * 37) sums = false;
    if (sh.some((x) => x < 1)) mins = false;
  }
  ok(sums && mins, '拼手氣拆 12 次：每次加起來都等於總額、每份至少 0.1');
  eq(su("select public.warmth_link__split(10, 3, 'even')"), '{4,3,3}', '平分：除不盡的零頭給前面');
  const rp = rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 1000, count: 3, mode: 'luck', note: '宵夜基金' } });
  ok(rp.kind === 'redpacket' && rp.meta.packet > 0 && rp.meta.amount === 1000 && rp.meta.count === 3 && !('shares' in rp.meta), '群紅包發出去（訊息裡看不到每一份是多少）', rp);
  eq(rpc(U.d, 'packet_claim', { p_id: rp.meta.packet }).err, 'LINK_FORBIDDEN', '不在群裡的人不能領');
  eq(rpc(U.d, 'packet', { p_id: rp.meta.packet }).err, 'LINK_FORBIDDEN', '不在群裡的人也看不到紅包');
  const cb = rpc(U.b, 'packet_claim', { p_id: rp.meta.packet }), cb2 = rpc(U.b, 'packet_claim', { p_id: rp.meta.packet });
  ok(cb.fresh === true && cb.amount >= 1 && cb2.fresh === false && cb2.amount === cb.amount, 'B 領一次；再按一次不會多拿（fresh=false、同樣的金額）', [cb.amount, cb2]);
  const cc = rpc(U.c, 'packet_claim', { p_id: rp.meta.packet }), ca = rpc(U.a, 'packet_claim', { p_id: rp.meta.packet });
  eq(cb.amount + cc.amount + ca.amount, 1000, '三個人領到的加起來剛好是總額');
  const pi = rpc(U.b, 'packet', { p_id: rp.meta.packet });
  ok(pi.claimed === 3 && pi.claimed_amount === 1000 && pi.claims.length === 3 && pi.mine === cb.amount, '紅包詳情：誰領了多少', pi);
  eq(su('select count(*) from public.warmth_link_claims where packet_id = ' + rp.meta.packet), '3', '資料庫裡每人只有一筆領取紀錄');
  const rp2 = rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 50, count: 1, mode: 'even' } });
  const race = await Promise.all([rpcAsync(U.b, 'packet_claim', { p_id: rp2.meta.packet }), rpcAsync(U.c, 'packet_claim', { p_id: rp2.meta.packet }), rpcAsync(U.a, 'packet_claim', { p_id: rp2.meta.packet })]);
  ok(race.filter((x) => x.fresh === true).length === 1 && race.filter((x) => x.err === 'LINK_GONE').length === 2, '一個紅包三個人同時搶：只有一個人領到，其他人「手慢了」', race.map((x) => x.err || x.amount));
  eq(su('select claimed || \'/\' || claimed_total from public.warmth_link_packets where id = ' + rp2.meta.packet), '1/50', '同時搶之後帳是對的');
  // 私聊紅包、轉帳
  const dp = rpc(U.a, 'send', { p_room: AB, p_kind: 'redpacket', p_meta: { amount: 66, count: 9, note: '辛苦了' } });
  eq(dp.meta.count, 1, '私聊紅包固定一份');
  eq(rpc(U.a, 'packet_claim', { p_id: dp.meta.packet }).err, 'LINK_FORBIDDEN', '自己發給對方的紅包不能自己領');
  eq(rpc(U.b, 'packet_claim', { p_id: dp.meta.packet }).amount, 66, 'B 領到整包');
  const tf = rpc(U.a, 'send', { p_room: AB, p_kind: 'transfer', p_meta: { amount: 1234, note: '上次的飯錢' } });
  ok(tf.kind === 'transfer' && tf.meta.to === P.b.id, '私聊轉帳：收款人是對方', tf.meta);
  eq(rpc(U.a, 'packet_claim', { p_id: tf.meta.packet }).err, 'LINK_FORBIDDEN', '轉帳只有收款人能收');
  eq(rpc(U.b, 'packet_claim', { p_id: tf.meta.packet }).amount, 1234, 'B 收下轉帳');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'transfer', p_meta: { amount: 10 } }).err, 'LINK_BAD', '群裡轉帳要選收款人');
  eq(rpc(U.a, 'send', { p_room: G2, p_kind: 'transfer', p_meta: { amount: 10, to: P.d.id } }).err, 'LINK_BAD', '收款人要是群成員');
  const gt = rpc(U.a, 'send', { p_room: G2, p_kind: 'transfer', p_meta: { amount: 10, to: P.c.id } });
  eq(rpc(U.b, 'packet_claim', { p_id: gt.meta.packet }).err, 'LINK_FORBIDDEN', '群裡的轉帳別人不能收');
  eq(rpc(U.a, 'recall', { p_id: tf.id }).err, 'LINK_BAD', '紅包、轉帳不能撤回');
  // 過期、領回
  const ex = rpc(U.a, 'send', { p_room: G2, p_kind: 'redpacket', p_meta: { amount: 300, count: 3, mode: 'even' } });
  rpc(U.b, 'packet_claim', { p_id: ex.meta.packet });
  eq(rpc(U.a, 'packet_refund', {}), { amount: 0, packets: [] }, '還沒過期：領不回任何東西');
  su("update public.warmth_link_packets set expires_at = now() - interval '1 minute' where id in (" + ex.meta.packet + ', ' + gt.meta.packet + ')');
  eq(rpc(U.c, 'packet_claim', { p_id: ex.meta.packet }).err, 'LINK_EXPIRED', '過了 24 小時不能領');
  eq(rpc(U.b, 'packet_refund', {}), { amount: 0, packets: [] }, '不是自己發的領不回');
  const rf = rpc(U.a, 'packet_refund', {});
  ok(rf.amount === 200 + 10 && rf.packets.length === 2, '發的人領回剩下的（紅包剩 20.0＋沒人收的轉帳 1.0）', rf);
  eq(rpc(U.a, 'packet_refund', {}), { amount: 0, packets: [] }, '再領一次是 0（只會回一次）');
  eq(rpc(U.b, 'packet', { p_id: ex.meta.packet }).refunded, true, '紅包詳情標成已退回');

  /* ---------- 上限 ---------- */
  console.log('\n上限');
  su("update public.warmth_link_messages set created_at = created_at - interval '5 minutes'");
  let sent = 0, lastErr = null;
  for (let i = 0; i < 31; i++) { const r = rpc(U.c, 'send', { p_room: AC, p_kind: 'text', p_body: '第 ' + (i + 1) + ' 則' }); if (r.err) { lastErr = r.err; break; } sent++; }
  ok(sent === 30 && lastErr === 'LINK_RATE', '一分鐘內第 31 則 → LINK_RATE', [sent, lastErr]);
  ok(rpc(U.a, 'send', { p_room: AC, p_kind: 'text', p_body: '別人不受影響' }).id > 0, '限制是每個人各自算');
  // 假人：管理者直接建 260 張名片
  su("insert into auth.users(id) select ('10000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid from generate_series(1, 260) i; " +
     "insert into public.warmth_link_profiles(id, user_id, code, nickname) select ('20000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, ('10000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, public.warmth_link__code(), '假人' || i from generate_series(1, 260) i;");
  const fake = (i) => '20000000-0000-4000-8000-' + String(i).padStart(12, '0');
  const codes = su("select string_agg(code, ',' order by id) from public.warmth_link_profiles where nickname like '假人%'").split(',');
  let reqOk = 0, reqErr = null;
  for (let i = 0; i < 21; i++) { const r = rpc(U.d, 'request', { p_code: codes[i] }); if (r.err) { reqErr = r.err; break; } reqOk++; }
  ok(reqOk === 19 && reqErr === 'LINK_RATE', '一天第 21 個好友申請 → LINK_RATE（前面已經送過 1 個）', [reqOk, reqErr]);
  // 好友 200 位上限：管理者直接塞 199 位好友給 E，再接受一個就滿，再一個就超過
  const PE = rpc(U.e, 'hello', { p_nick: '人氣王' });
  su("insert into public.warmth_link_friends(user_id, friend_id) select '" + PE.id + "', id from public.warmth_link_profiles where nickname like '假人%' order by id limit 199; " +
     "insert into public.warmth_link_friends(user_id, friend_id) select id, '" + PE.id + "' from public.warmth_link_profiles where nickname like '假人%' order by id limit 199;");
  rpc(U.b, 'request', { p_code: PE.code }); rpc(U.c, 'request', { p_code: PE.code });
  const inc = rpc(U.e, 'requests', {}).incoming;
  eq(rpc(U.e, 'respond', { p_id: inc[1].id, p_accept: true }).state, 'friend', '第 200 位好友可以');
  eq(rpc(U.e, 'respond', { p_id: inc[0].id, p_accept: true }).err, 'LINK_LIMIT', '第 201 位 → LINK_LIMIT');
  // 群 50 人
  eq(rpc(U.e, 'group_create', { p_name: '太多人', p_ids: Array.from({ length: 50 }, (_, i) => fake(i + 1)) }).err, 'LINK_LIMIT', '建群時超過 50 人 → LINK_LIMIT');
  const BG = rpc(U.e, 'group_create', { p_name: '剛好滿', p_ids: Array.from({ length: 48 }, (_, i) => fake(i + 1)) }).room;
  eq(rpc(U.e, 'invite', { p_room: BG, p_ids: [fake(60), fake(61)] }).err, 'LINK_LIMIT', '邀請之後會超過 50 人 → LINK_LIMIT');
  eq(rpc(U.e, 'invite', { p_room: BG, p_ids: [fake(60)] }), { added: 1 }, '剛好 50 人可以');
  // 當群主的群 100 個
  su("insert into public.warmth_link_rooms(kind, name, owner_id) select 'group', '群' || i, '" + PE.id + "' from generate_series(1, 99) i");
  eq(rpc(U.e, 'group_create', { p_name: '第 101 個', p_ids: [fake(1)] }).err, 'LINK_LIMIT', '當群主的群到 100 個 → LINK_LIMIT');

  /* ---------- 封鎖 ---------- */
  console.log('\n封鎖、刪好友、換好友碼');
  eq(rpc(U.a, 'block', { p_user: P.a.id }).err, 'LINK_BAD', '不能封鎖自己');
  eq(rpc(U.a, 'block', { p_user: fake(200) }).err, 'LINK_NOT_FOUND', '沒有交集的人封鎖不了（不能拿來試探誰存在）');
  su("update public.warmth_link_messages set created_at = created_at - interval '5 minutes'");
  rpc(U.b, 'send', { p_room: G2, p_kind: 'text', p_body: '封鎖之前 B 在群裡說的話' });
  eq(rpc(U.a, 'block', { p_user: P.b.id }), { blocked: true }, 'A 封鎖 B');
  ok(rpc(U.a, 'friends', {}).friends.every((x) => x.id !== P.b.id) && rpc(U.b, 'friends', {}).friends.every((x) => x.id !== P.a.id), '封鎖之後兩邊都不再是好友');
  ok(!rpc(U.a, 'rooms', {}).rooms.some((r) => r.id === AB), 'A 的列表上沒有和 B 的私聊了');
  const bsend = rpc(U.b, 'send', { p_room: AB, p_kind: 'text', p_body: '你還在嗎' });
  ok(bsend.err === 'LINK_BLOCKED' || bsend.err === 'LINK_NOT_FRIEND', 'B 傳不出去', bsend.err);
  eq(rpc(U.b, 'find', { p_code: P.a.code }), { found: false }, 'B 用好友碼也找不到 A');
  eq(rpc(U.b, 'request', { p_code: P.a.code }), { state: 'pending_out' }, 'B 再申請：看起來送出了');
  eq(rpc(U.a, 'requests', {}).incoming.length, 0, '但 A 不會收到');
  eq(rpc(U.a, 'request', { p_code: P.b.code }).err, 'LINK_BLOCKED', 'A 要加回 B 得先解除封鎖');
  eq(rpc(U.a, 'direct', { p_friend: P.b.id }).err, 'LINK_NOT_FRIEND', '封鎖之後開不了私聊');
  ok(!rpc(U.a, 'messages', { p_room: G2, p_limit: 100 }).messages.some((m) => m.sender === P.b.id && m.kind !== 'system'), '同一個群裡，A 看不到被封鎖的 B 說的話');
  ok(rpc(U.c, 'messages', { p_room: G2, p_limit: 100 }).messages.some((m) => m.body === '封鎖之前 B 在群裡說的話'), '群裡其他人照常看得到');
  eq(rpc(U.a, 'invite', { p_room: G2, p_ids: [P.b.id] }).err, 'LINK_NOT_FRIEND', '封鎖的人邀不進群');
  eq(rpc(U.a, 'blocks', {}).blocks.map((x) => x.nickname), ['阿澈'], '封鎖名單');
  eq(rpc(U.a, 'unblock', { p_user: P.b.id }), { unblocked: true }, '解除封鎖');
  eq(rpc(U.b, 'find', { p_code: P.a.code }).found, true, '解除之後找得到了');
  // 刪好友
  eq(rpc(U.a, 'unfriend', { p_friend: P.c.id }), { removed: true }, 'A 刪除好友 C');
  ok(!rpc(U.a, 'rooms', {}).rooms.some((r) => r.id === AC), 'A 的列表上沒有和 C 的私聊了');
  const cr = rpc(U.c, 'rooms', {}).rooms.find((r) => r.id === AC);
  ok(cr && cr.peer.friend === false, 'C 那邊記錄還在，但標成不是好友', cr && cr.peer);
  su("update public.warmth_link_messages set created_at = created_at - interval '5 minutes'");
  eq(rpc(U.c, 'send', { p_room: AC, p_kind: 'text', p_body: '？' }).err, 'LINK_NOT_FRIEND', 'C 不能再傳');
  eq(rpc(U.c, 'unfriend', { p_friend: P.a.id }).removed, false, 'C 也把聊天刪掉');
  eq(su("select count(*) from public.warmth_link_rooms where id = '" + AC + "'"), '0', '兩邊都刪了 → 私聊整個刪掉');
  // 換好友碼
  const nc = rpc(U.a, 'code_reset', {}).code;
  ok(/^[2-9A-HJ-NP-Z]{8}$/.test(nc) && nc !== P.a.code, '換一組好友碼', nc);
  eq(rpc(U.d, 'find', { p_code: P.a.code }), { found: false }, '舊的好友碼馬上失效');
  rpc(U.a, 'code_reset', {}); rpc(U.a, 'code_reset', {});
  eq(rpc(U.a, 'code_reset', {}).err, 'LINK_RATE', '一天最多換 3 次');

  /* ---------- 隱私 ---------- */
  console.log('\n隱私：帳號 id、信箱不會出現在任何回傳裡');
  const leak = seen.filter(([uid, out]) => Object.values(U).some((u) => out.includes(u)) || /secret\.example/.test(out));
  ok(seen.length > 150 && leak.length === 0, seen.length + ' 次回傳裡都沒有任何人的帳號 id 或信箱', leak.slice(0, 2));
  // 刪帳號：連帶清乾淨
  su("delete from auth.users where id = '" + U.b + "'");
  eq(su("select count(*) from public.warmth_link_profiles where id = '" + P.b.id + "'") + '/' + su("select count(*) from public.warmth_link_members where user_id = '" + P.b.id + "'") + '/' + su("select count(*) from public.warmth_link_friends where user_id = '" + P.b.id + "' or friend_id = '" + P.b.id + "'"), '0/0/0', '刪掉帳號 → 名片、成員、好友關係一起刪');
  ok(rpc(U.a, 'rooms', {}).rooms.length >= 1 && !rpc(U.a, 'room', { p_room: G2 }).err, '其他人的聊天室照常讀得到');
} catch (e) {
  fail++; failed.push('測試中斷：' + (e && e.message)); console.error(e);
} finally {
  psql(['-d', 'postgres', '-c', 'drop database if exists ' + DB + ' with (force)']);
}

console.log('\n資料庫：' + (psql(['-d', 'postgres', '-Atc', 'select version()']).stdout || '').trim().split(',')[0]);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗');
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
