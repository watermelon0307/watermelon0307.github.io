#!/usr/bin/env node
/* 聯機好友 · 假後端和真的資料庫是不是同一個樣子
   用法：node tools/link-test/parity.test.mjs（要連得上 PostgreSQL，跟 link.sql.test.mjs 一樣）
   同一串操作各跑一次：一次給 tools/link-test/fake-link-backend.mjs 的 FakeLink（記憶體），一次給真的 PostgreSQL（PgLink），
   把回傳裡的編號、時間、好友碼換成代號之後逐筆比對。e2e 測試（link.e2e.mjs）用的是 FakeLink，這支用來確認它沒有跟 SQL 走樣。 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FakeLink, PgLink } from './fake-link-backend.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const DB = 'warmth_link_parity_' + process.pid;
const psql = (args, input) => spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], { input, encoding: 'utf8' });
if (psql(['-d', 'postgres', '-Atc', 'select 1']).status !== 0) { console.error('連不上 PostgreSQL，這支測試沒有跑。'); process.exit(2); }

const U = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d4'];
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** 同一串操作；ctx 記住跑到一半拿到的編號（每個後端各自的） */
function script(B) {
  const out = [], ctx = {};
  const call = (u, name, args) => { const r = B.http(U[u], name, args); out.push([u, name, r.status, r.status === 200 ? r.body : String((r.body && r.body.message) || '').split(':')[0]]); return r.body || {}; };
  const P = [0, 1, 2, 3].map((i) => call(i, 'hello', { p_nick: ['小夏', '阿澈', '栗子', '丁'][i], p_avatar: i === 0 ? PNG : null }));
  call(0, 'badge', {}); call(0, 'find', { p_code: P[1].code }); call(0, 'find', { p_code: 'ZZZZ9999' }); call(0, 'find', { p_code: 'x' });
  call(0, 'request', { p_code: P[1].code, p_note: '嗨' }); call(0, 'request', { p_code: P[1].code }); call(1, 'find', { p_code: P[0].code });
  const rq = call(1, 'requests', {}); call(0, 'requests', {}); call(1, 'badge', {});
  call(2, 'respond', { p_id: rq.incoming[0].id, p_accept: true });
  ctx.ab = call(1, 'respond', { p_id: rq.incoming[0].id, p_accept: true }).room;
  call(0, 'request', { p_code: P[2].code }); ctx.ac = call(2, 'request', { p_code: P[0].code }).room;
  call(0, 'friends', {}); call(1, 'friends', {}); call(3, 'direct', { p_friend: P[0].id }); call(0, 'direct', { p_friend: P[1].id });
  const m1 = call(0, 'send', { p_room: ctx.ab, p_kind: 'text', p_body: ' 晚安 ', p_client_id: 'c1' }); call(0, 'send', { p_room: ctx.ab, p_kind: 'text', p_body: '重送', p_client_id: 'c1' });
  call(2, 'send', { p_room: ctx.ab, p_kind: 'text', p_body: '偷看' }); call(2, 'messages', { p_room: ctx.ab });
  call(1, 'rooms', {}); call(1, 'badge', {}); call(1, 'messages', { p_room: ctx.ab }); call(1, 'read', { p_room: ctx.ab }); call(0, 'messages', { p_room: ctx.ab, p_after: 0 });
  call(1, 'send', { p_room: ctx.ab, p_kind: 'voice', p_body: '剛到家', p_meta: { dur: 3 } });
  call(0, 'send', { p_room: ctx.ab, p_kind: 'sticker', p_meta: { id: 'warm.hug', name: '抱抱' } });
  call(0, 'send', { p_room: ctx.ab, p_kind: 'image', p_meta: { img: PNG, w: 1, h: 1, x: 1 } });
  call(0, 'send', { p_room: ctx.ab, p_kind: 'image', p_meta: { img: 'https://x.example/a.png' } });
  call(0, 'send', { p_room: ctx.ab, p_kind: 'text', p_body: '' }); call(0, 'send', { p_room: ctx.ab, p_kind: 'system', p_body: 'x' }); call(0, 'send', { p_room: ctx.ab, p_kind: 'bot', p_body: 'x' });
  call(1, 'recall', { p_id: m1.id }); call(0, 'recall', { p_id: m1.id }); call(1, 'messages', { p_room: ctx.ab, p_limit: 3 }); call(1, 'messages', { p_room: ctx.ab, p_before: m1.id + 2, p_limit: 2 });
  call(0, 'remark', { p_friend: P[1].id, p_remark: ' 澈澈 ' }); call(1, 'room_update', { p_room: ctx.ab, p_patch: { muted: true, pinned: true } }); call(0, 'room_update', { p_room: ctx.ab, p_patch: { name: 'x' } });
  call(0, 'room', { p_room: ctx.ab }); call(1, 'clear', { p_room: ctx.ab }); call(1, 'messages', { p_room: ctx.ab }); call(1, 'rooms', {});
  call(0, 'group_create', { p_name: 'x', p_ids: [P[3].id] }); ctx.g = call(0, 'group_create', { p_name: '晚餐吃什麼', p_ids: [P[1].id] }).room;
  call(1, 'invite', { p_room: ctx.g, p_ids: [P[2].id] }); call(0, 'invite', { p_room: ctx.g, p_ids: [P[2].id] }); call(2, 'room', { p_room: ctx.g }); call(2, 'messages', { p_room: ctx.g });
  call(1, 'room_update', { p_room: ctx.g, p_patch: { name: '我改' } }); call(0, 'room_update', { p_room: ctx.g, p_patch: { name: '宵夜吃什麼', notice: '週五集合', avatar: PNG } }); call(1, 'room_update', { p_room: ctx.g, p_patch: { nick: '澈' } });
  call(1, 'send', { p_room: ctx.g, p_kind: 'text', p_body: '拉麵' }); call(0, 'rooms', {}); call(2, 'rooms', {});
  call(0, 'guest_set', { p_room: ctx.g, p_name: '沈硯', p_avatar: PNG, p_key: 'k' }); call(1, 'room', { p_room: ctx.g }); call(0, 'send', { p_room: ctx.g, p_kind: 'bot', p_body: '你們在聊什麼', p_meta: { name: '假名' } });
  call(0, 'send', { p_room: ctx.g, p_kind: 'bot', p_body: '太快' }); call(1, 'guest_remove', { p_room: ctx.g, p_owner: P[0].id }); call(0, 'guest_remove', { p_room: ctx.g });
  const rp = call(0, 'send', { p_room: ctx.g, p_kind: 'redpacket', p_meta: { amount: 10, count: 3, mode: 'even', note: '宵夜' } });
  call(0, 'send', { p_room: ctx.g, p_kind: 'redpacket', p_meta: { amount: 10, count: 9 } }); call(3, 'packet_claim', { p_id: rp.meta.packet });
  call(1, 'packet_claim', { p_id: rp.meta.packet }); call(1, 'packet_claim', { p_id: rp.meta.packet }); call(2, 'packet_claim', { p_id: rp.meta.packet }); call(0, 'packet_claim', { p_id: rp.meta.packet }); call(2, 'packet', { p_id: rp.meta.packet });
  const tf = call(0, 'send', { p_room: ctx.ab, p_kind: 'transfer', p_meta: { amount: 55, note: '飯錢' } }); call(0, 'packet_claim', { p_id: tf.meta.packet }); call(1, 'packet_claim', { p_id: tf.meta.packet }); call(0, 'packet_refund', {});
  call(0, 'recall', { p_id: tf.id }); call(2, 'messages', { p_room: ctx.g, p_limit: 100 });
  call(1, 'remove', { p_room: ctx.g, p_user: P[2].id }); call(0, 'remove', { p_room: ctx.g, p_user: P[2].id }); call(2, 'messages', { p_room: ctx.g }); call(0, 'leave', { p_room: ctx.g }); call(1, 'room', { p_room: ctx.g }); call(0, 'leave', { p_room: ctx.ab });
  call(0, 'block', { p_user: P[1].id }); call(1, 'send', { p_room: ctx.ab, p_kind: 'text', p_body: '在嗎' }); call(1, 'find', { p_code: P[0].code }); call(1, 'request', { p_code: P[0].code }); call(0, 'requests', {}); call(0, 'blocks', {}).blocks;
  call(0, 'rooms', {}); call(1, 'rooms', {}); call(0, 'unblock', { p_user: P[1].id }); call(0, 'unfriend', { p_friend: P[2].id }); call(2, 'rooms', {}); call(2, 'send', { p_room: ctx.ac, p_kind: 'text', p_body: '？' });
  call(1, 'leave', { p_room: ctx.g }); call(1, 'rooms', {}); call(0, 'badge', {}); call(3, 'badge', {});
  return out;
}
/** 把每次都不一樣的東西換成代號：uuid 照出現順序編號，時間、好友碼拿掉 */
function norm(list) {
  const ids = new Map();
  const walk = (v, k) => {
    if (v == null) return v;
    if (typeof v === 'string') {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)) { if (!ids.has(v)) ids.set(v, 'id' + ids.size); return ids.get(v); }
      if (/^\d{4}-\d\d-\d\dT/.test(v)) return '<time>';
      if (k === 'code') return '<code>';
      return v;
    }
    if (Array.isArray(v)) return v.map((x) => walk(x));
    if (typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach((kk) => { o[kk] = walk(v[kk], kk); }); return o; }
    return v;
  };
  return list.map((r) => JSON.stringify(walk(r)));
}

let pass = 0, fail = 0;
try {
  psql(['-d', 'postgres', '-c', "create database " + DB + " encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"]);
  psql(['-d', DB, '-f', resolve(HERE, 'stub-auth.sql')]);
  const ap = psql(['-d', DB, '-f', resolve(ROOT, 'supabase/migrations/20270104_warmth_link.sql')]);
  if (ap.status !== 0) throw new Error('遷移套用失敗：' + ap.stderr);
  psql(['-d', DB, '-c', U.map((u) => "insert into auth.users(id) values ('" + u + "');").join(' ')]);
  const a = norm(script(new FakeLink())), b = norm(script(new PgLink(DB)));
  const raw = script(new FakeLink());
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) pass++;
    else { fail++; console.log('  ✗ 第 ' + (i + 1) + ' 步 ' + (raw[i] ? raw[i][1] + '（使用者 ' + raw[i][0] + '）' : '') + '\n      假後端：' + String(a[i]).slice(0, 700) + '\n      資料庫：' + String(b[i]).slice(0, 700)); }
  }
} catch (e) { fail++; console.error(e); } finally { psql(['-d', 'postgres', '-c', 'drop database if exists ' + DB + ' with (force)']); }
console.log('\n結果：' + pass + ' 步一樣，' + fail + ' 步不一樣');
process.exit(fail ? 1 : 0);
