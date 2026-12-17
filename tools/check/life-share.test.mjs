#!/usr/bin/env node
/* 「讓 TA 知道你的行程」（yw:lifeShare）和聊天工具 list_todos／complete_todo 看得到哪些待辦（2026-12-17）：Node 測試——不開瀏覽器、不叫模型
   用法：node tools/check/life-share.test.mjs
   直接跑 index.app.js 裡的程式（照名字切出來），資料庫用 Node 內建的 SQLite（todos 的資料表結構也從 index.app.js 切出來）。
   - 預設＝開著（跟以前一樣）；PUT 格式錯 400；ifUnset 只在沒存過時寫，不蓋掉比較新的值；寫了發 refresh life:share
   - 開著：只給你自己記的＋這位 TA 幫你記的，別的角色記的不給；做完的不給；最多 30 件、1500 字，多的照實寫還有幾件；過期的標出來
   - 關著：回「對方沒有開放待辦」，一個標題都沒有；complete_todo 能找的只剩這位 TA 自己幫你記的 */
process.env.TZ = 'Asia/Shanghai';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

const src = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + JSON.stringify(detail))); } };
function fn(name) {
  const a = src.indexOf('\nfunction ' + name + '(');
  if (a < 0) throw new Error('找不到 function ' + name);
  return src.slice(a + 1, src.indexOf('\n}', a + 1) + 2);
}
function line(start) { const a = src.indexOf(start); if (a < 0) throw new Error('找不到 ' + start); return src.slice(a, src.indexOf('\n', a)); }
const todoDdl = (() => { const a = src.indexOf('CREATE TABLE IF NOT EXISTS todos ('); return src.slice(a, src.indexOf(');', a) + 2); })();

function mk(nowMs) {
  const raw = new DatabaseSync(':memory:');
  raw.exec(todoDdl + 'CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);');
  const events = [];
  const db = {
    all: (s, ...a) => raw.prepare(s).all(...a).map((r) => ({ ...r })),
    get: (s, ...a) => { const r = raw.prepare(s).get(...a); return r ? { ...r } : r; },
    run: (s, ...a) => raw.prepare(s).run(...a),
    getSetting: (k, d) => { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
    setSetting: (k, v) => raw.prepare('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)').run(k, JSON.stringify(v))
  };
  return { db, events, now: () => new Date(nowMs), bus: { publish: (ev) => events.push(ev) } };
}
const ctx = {};
vm.createContext(ctx);
vm.runInContext([fn('im'), fn('ub'), line('const ywLifeShareKey'), fn('ywLifeShare'), fn('ywLifeSharePut'), fn('ywTodosFor'), line('const ywTodoCap'), fn('ywListTodos'),
  'this.T = { ub, ywLifeShare, ywLifeSharePut, ywTodosFor, ywListTodos, ywTodoCap };'].join('\n'), ctx);
const T = ctx.T;
const NOW = new Date(2026, 11, 17, 21, 0).getTime();   // 這台裝置（Asia/Shanghai）2026/12/17 週四 21:00
const add = (e, id, title, by, due = null, done = null, at = NOW - 1000) => e.db.run('INSERT INTO todos(id, title, note, due_at, done_at, created_by, created_at) VALUES(?,?,?,?,?,?,?)', id, title, '', due, done, by, at);
const A = { id: 'ch_a', name: '林知夏' }, B = { id: 'ch_b', name: '周未眠' };

console.log('\n設定鍵 yw:lifeShare');
{
  const e = mk(NOW);
  const d = T.ywLifeShare(e);
  ok(d.todos === true && d.saved === false && d.at === null, '沒存過：開著（跟以前一樣）', d);
  ok(T.ywLifeSharePut(e, { todos: 'no' }).status === 400 && T.ywLifeSharePut(e, null).status === 400, '格式錯 400');
  ok(!e.db.getSetting('yw:lifeShare', null), '格式錯不寫');
  const m = T.ywLifeSharePut(e, { todos: false, ifUnset: true });
  ok(m.todos === false && m.saved && m.from === 'local' && m.kept === false, 'ifUnset：沒存過就寫（記成從這台裝置搬來的）', m);
  const k = T.ywLifeSharePut(e, { todos: true, ifUnset: true });
  ok(k.kept === true && k.todos === false, 'ifUnset：已經存過就不蓋掉', k);
  const p = T.ywLifeSharePut(e, { todos: true });
  ok(p.todos === true && p.from === 'settings' && p.at === NOW, '一般的 PUT 照寫', p);
  ok(e.events.filter((x) => x.type === 'refresh' && x.scope === 'life:share').length === 2, '寫了才發 refresh life:share', e.events);
  e.db.setSetting('yw:lifeShare', { todos: 'x' });
  ok(T.ywLifeShare(e).todos === true && !T.ywLifeShare(e).saved, '壞掉的值當沒存過（開著）');
}

console.log('\nlist_todos：開著');
{
  const e = mk(NOW);
  add(e, 't1', '寄回借來的書', 'user', NOW + 3 * 36e5);
  add(e, 't2', '練習口琴', 'ch_a', NOW - 36e5);
  add(e, 't3', '周未眠記的禮物', 'ch_b');
  add(e, 't4', '做完的那件', 'user', null, NOW - 5);
  const r = T.ywListTodos(e, A);
  ok(r.content.includes('寄回借來的書') && r.content.includes('練習口琴'), '你記的、這位 TA 記的都在', r.content);
  ok(!r.content.includes('周未眠記的禮物'), '別的角色記的不給', r.content);
  ok(!r.content.includes('做完的那件'), '做完的不給');
  ok(r.content.includes('寄回借來的書（12/18（週五）00:00）'), '時間用這台裝置的日期時間（跨過午夜也對）', r.content);
  ok(/練習口琴（12\/17（週四）20:00，已過期）（你幫對方記的）/.test(r.content), '過期的標出來、這位 TA 自己記的標出來', r.content);
  ok(T.ywListTodos(e, B).content.includes('周未眠記的禮物') && !T.ywListTodos(e, B).content.includes('練習口琴'), '換一位 TA：各看各的');
  ok(T.ywTodosFor(e, A).map((t) => t.id).join() === 't2,t1', 'complete_todo 找得到的＝這兩件（照到期排）', T.ywTodosFor(e, A).map((t) => t.id));
  const e2 = mk(NOW);
  ok(T.ywListTodos(e2, A).content === '目前沒有待辦', '沒有待辦：照實說');
}

console.log('\nlist_todos：上限');
{
  const e = mk(NOW);
  for (let i = 0; i < 45; i++) add(e, 'c' + String(i).padStart(2, '0'), '第' + i + '件事', 'user', null, null, NOW - 1000 + i);
  const r = T.ywListTodos(e, A), lines = r.content.split('\n');
  ok(lines.length === T.ywTodoCap.items + 1 && lines[lines.length - 1] === '（還有 15 件沒有列出）', '最多 30 件，多的寫還有幾件', lines.slice(-2));
  const e2 = mk(NOW);
  for (let i = 0; i < 30; i++) add(e2, 'l' + String(i).padStart(2, '0'), '很長'.repeat(55) + i, 'user', null, null, NOW - 1000 + i);
  const r2 = T.ywListTodos(e2, A);
  ok(r2.content.length <= T.ywTodoCap.chars + 40 && /（還有 \d+ 件沒有列出）$/.test(r2.content), '最多 1500 字，多的寫還有幾件', r2.content.length);
}

console.log('\nlist_todos：關著');
{
  const e = mk(NOW);
  add(e, 't1', '寄回借來的書', 'user');
  add(e, 't2', '練習口琴', 'ch_a');
  T.ywLifeSharePut(e, { todos: false });
  const r = T.ywListTodos(e, A);
  ok(r.content.startsWith('對方沒有開放待辦'), '回「對方沒有開放待辦」', r.content);
  ok(!/寄回借來的書|練習口琴/.test(r.content + r.chip), '一個標題都沒有（連這位 TA 自己記的都不列）');
  ok(T.ywTodosFor(e, A).map((t) => t.id).join() === 't2', 'complete_todo 只找得到這位 TA 自己幫你記的');
  ok(T.ywTodosFor(e, B).length === 0, '別的 TA 什麼都找不到');
}

console.log('\n' + (fail ? '✗' : '✓') + ' life-share.test：' + pass + ' 項通過' + (fail ? '，' + fail + ' 項沒過' : ''));
process.exit(fail ? 1 : 0);
