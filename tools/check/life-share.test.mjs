#!/usr/bin/env node
/* 「讓 TA 知道你的行程」（yw:lifeShare）和聊天工具 list_todos／complete_todo 看得到哪些待辦（2026-12-17）：Node 測試——不開瀏覽器、不叫模型
   用法：node tools/check/life-share.test.mjs
   直接跑 index.app.js 裡的程式（照名字切出來），資料庫用 Node 內建的 SQLite（todos 的資料表結構也從 index.app.js 切出來）。
   - 預設＝開著（跟以前一樣）；PUT 格式錯 400；ifUnset 只在沒存過時寫，不蓋掉比較新的值；寫了發 refresh life:share
   - 開著：只給你自己記的＋這位 TA 幫你記的，別的角色記的不給；做完的不給；最多 30 件、1500 字，多的照實寫還有幾件；過期的標出來
   - 關著：回「對方沒有開放待辦」，一個標題都沒有；complete_todo 能找的只剩這位 TA 自己幫你記的
   - 四項（工作空間，2026-12-17）：{todos, plans, journal, mood}；W1 存的舊格式 {todos, at} 照讀（其他三項＝關），PUT 只改給的那幾項；
     聊天提示 ywShareHints：計畫（別的 TA 的監督計畫，今天的）、日記（今天那段，200 字）、心情（今天，上鎖時不給那句話）只在開著時給，關著一個字都沒有 */
process.env.TZ = 'Asia/Shanghai';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

const src = ['index.app.js','yw-life-routes.mjs'].map(path=>
  readFileSync(new URL('../../'+path,import.meta.url),'utf8')).join('\n');
let pass = 0, fail = 0;
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + JSON.stringify(detail))); } };
function fn(name) {
  const a = src.indexOf('\nfunction ' + name + '(');
  if (a < 0) throw new Error('找不到 function ' + name);
  return src.slice(a + 1, src.indexOf('\n}', a + 1) + 2);
}
function line(start) { const a = src.indexOf(start); if (a < 0) throw new Error('找不到 ' + start); return src.slice(a, src.indexOf('\n', a)); }
const ddl = (t) => { const a = src.indexOf('CREATE TABLE IF NOT EXISTS ' + t + ' ('); return src.slice(a, src.indexOf(');', a) + 2).replace(/--[^\n]*/g, ''); };
const todoDdl = ddl('todos') + ddl('plans') + ddl('journal');

function mk(nowMs) {
  const raw = new DatabaseSync(':memory:');
  raw.exec(todoDdl + 'CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT); CREATE TABLE characters(id TEXT PRIMARY KEY, name TEXT);');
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
const store = {};
ctx.localStorage = { getItem: (k) => (k in store ? store[k] : null) };
vm.runInContext([fn('im'), fn('ub'), fn('st'), fn('Ye'), line('const ywLifeShareKey'), fn('ywLifeShare'), fn('ywLifeSharePut'), fn('ywPlanOn'), fn('ywLifeCalYmd'), fn('ywPlanHistory'), fn('ywMoodToday'), fn('ywShareHints'), fn('ywTodosFor'), fn('ywTaskMatch'), line('const ywTodoCap'), fn('ywListTodos'),
  'this.T = { ub, ywTaskMatch, ywLifeShare, ywLifeSharePut, ywShareHints, ywMoodToday, ywTodosFor, ywListTodos, ywTodoCap };'].join('\n'), ctx);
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
  add(e, 'td_note_123', '備忘錄轉入', 'user', NOW+3000);
  add(e, 'td_note_restore_'+'3'.repeat(40), '存檔早期版本', 'user', NOW+3000);
  ok(!T.ywTaskMatch(e,A,'存檔早期版本').task,'角色不能完成個人取回的舊版副本');
  add(e, 'td_note_merge_123', '跨裝置取回', 'user', NOW+3000);
  add(e, 'td_note_copy_123', '衝突另存', 'user');
  add(e, 'td_note_meet_60_'+'a'.repeat(48), '群組行程', 'user', NOW+3000);
  add(e, 'td_note_meet_90_merge_'+'b'.repeat(40), '揪團副本', 'user', NOW+3000);
  const r = T.ywListTodos(e, A);
  ok(r.content.includes('寄回借來的書') && r.content.includes('練習口琴'), '你記的、這位 TA 記的都在', r.content);
  ok(!r.content.includes('周未眠記的禮物'), '別的角色記的不給', r.content);
  ok(!r.content.includes('做完的那件'), '做完的不給');
  ok(!/存檔早期版本|備忘錄轉入|跨裝置取回|衝突另存|群組行程|揪團副本/.test(r.content),'角色待辦工具不會收到備忘錄、揪團轉入的內容或其副本');
  ok(r.content.includes('寄回借來的書（12/18（週五）00:00）'), '時間用這台裝置的日期時間（跨過午夜也對）', r.content);
  ok(/練習口琴（12\/17（週四）20:00，已過期）（你幫對方記的）/.test(r.content), '過期的標出來、這位 TA 自己記的標出來', r.content);
  ok(T.ywListTodos(e, B).content.includes('周未眠記的禮物') && !T.ywListTodos(e, B).content.includes('練習口琴'), '換一位 TA：各看各的');
  ok(T.ywTodosFor(e, A).map((t) => t.id).join() === 't2,t1', 'complete_todo 找得到的＝這兩件（照到期排）', T.ywTodosFor(e, A).map((t) => t.id));
  const e2 = mk(NOW);
  ok(T.ywListTodos(e2, A).content === '目前沒有待辦', '沒有待辦：照實說');
}

{
  const e=mk(NOW);
  add(e,'t1','交插畫作業','user');
  add(e,'t2','交插畫','ch_a');
  add(e,'t3','交插畫','ch_b');
  const match=s=>T.ywTaskMatch(e,A,s);
  ok(match('插畫').ambiguous && !match('插畫').task, '部分標題符合多件時不勾第一件');
  ok(match(' 交插畫 ').task?.id==='t2', '只有一件完全符合，不受別的角色同名待辦影響');
  ok(!match('不用交插畫').task && !match('').task && !match(null).task, '反向包含、空白與錯誤型別不當成標題');
  add(e,'t4','交插畫','user');
  ok(match('交插畫').ambiguous, '同名待辦留給使用者選擇');
  T.ywLifeSharePut(e,{todos:false});
  ok(match('交插畫').task?.id==='t2' && !match('作業').task, '關掉分享後只找得到自己代記的事');
}
{
  const e=mk(NOW);
  const change=patch=>T.ywLifeSharePut(e,patch);
  for(const record of [null,{todos:true},{todos:true,todoReplies:true},{todos:true,replyRev:-1,todoReplies:true},{todos:false,todoReplies:true,replyRev:9}]){
    e.db.setSetting('yw:lifeShare',record);
    ok(T.ywLifeShare(e).todoReplies===false,'舊版、錯誤設定或關閉分享都不會允許完成回應');
  }
  const opened=change({todos:true});
  const granted=change({todoReplies:true,replyRev:opened.replyRev});
  ok(granted.todoReplies && granted.replyRev===opened.replyRev+1,'獨立開啟完成回應');
  ok(change({mood:true}).todoReplies,'保留已確認的設定');
  ok(!change({todos:false}).todoReplies && !change({todos:true}).todoReplies,'重開分享不自動允許回應');
  ok(change({todoReplies:true,replyRev:granted.replyRev}).status===409,'舊畫面不能恢復已撤銷的權限');
  ok(change({todoReplies:true,ifUnset:true,replyRev:T.ywLifeShare(e).replyRev}).status===400,'舊版偏好搬移不會開啟完成回應');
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

console.log('\n四項：舊格式照讀、只改給的那幾項');
{
  const e = mk(NOW);
  const d = T.ywLifeShare(e);
  ok(d.todos === true && d.plans === false && d.journal === false && d.mood === false, '沒存過：只開待辦（跟以前一樣）', d);
  e.db.setSetting('yw:lifeShare', { todos: false, at: NOW - 5 });
  const o = T.ywLifeShare(e);
  ok(o.saved && o.todos === false && o.plans === false && o.journal === false && o.mood === false, 'W1 存的舊格式 {todos, at}：照讀，其他三項是關', o);
  const p = T.ywLifeSharePut(e, { plans: true });
  ok(p.todos === false && p.plans === true && p.journal === false && p.mood === false, 'PUT 只給 plans：待辦照舊（關）', p);
  ok(JSON.stringify(Object.keys(e.db.getSetting('yw:lifeShare', null)).sort()) === JSON.stringify(['at', 'journal', 'mood', 'plans', 'todos']), '寫的時候補成四項', e.db.getSetting('yw:lifeShare', null));
  const q = T.ywLifeSharePut(e, { todos: true });
  ok(q.todos === true && q.plans === true, 'W1 的設定頁只送 todos：不會把計畫關掉', q);
  ok(T.ywLifeSharePut(e, { mood: 'yes' }).status === 400 && T.ywLifeSharePut(e, { journal: true, mood: 1 }).status === 400 && T.ywLifeSharePut(e, { other: true }).status === 400, '任何一項不是布林、或一項都沒給：400');
  ok(T.ywLifeShare(e).journal === false && T.ywLifeShare(e).mood === false, '400 時不寫');
  const e2 = mk(NOW);
  const m = T.ywLifeSharePut(e2, { journal: true, ifUnset: true });
  ok(m.journal === true && m.todos === true && m.from === 'local', 'ifUnset 也可以只給一項；待辦用預設（開）', m);
  ok(T.ywLifeSharePut(e2, { journal: false, ifUnset: true }).kept === true && T.ywLifeShare(e2).journal === true, 'ifUnset：存過就不蓋掉');
}

console.log('\n聊天提示：計畫、日記、心情');
{
  const e = mk(NOW);   // 2026/12/17 週四
  e.db.run("INSERT INTO characters(id, name) VALUES('ch_a', '林知夏'), ('ch_b', '周未眠')");
  const plan = (id, ch, title, repeat, extra = {}) => e.db.run('INSERT INTO plans(id, character_id, title, repeat, time, date, weekday, done_dates, active, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, ch, title, repeat, extra.time || '07:30', extra.date || null, extra.weekday ?? null, JSON.stringify(extra.done || []), extra.active === 0 ? 0 : 1, NOW - 9e6);
  plan('p1', 'ch_b', '早起跑步', 'daily', { done: ['2026-12-17'] });
  plan('p2', 'ch_b', '週四的鋼琴課', 'weekly', { weekday: 4, time: '19:00' });
  plan('p3', 'ch_b', '週五才有的事', 'weekly', { weekday: 5 });
  plan('p4', 'ch_b', '昨天那一次', 'once', { date: '2026-12-16' });
  plan('p5', 'ch_a', '林知夏自己盯的', 'daily');
  plan('p6', 'ch_b', '停掉的計畫', 'daily', { active: 0 });
  plan('p7', 'ch_b', '平日喝水', 'weekdays');
  for (const [i, value] of ['{','null','{}','[false]','"2026-12-17"','[null]','["2026-02-30"]'].entries()) {
    plan('bad'+i, 'ch_b', '損壞的計畫'+i, 'daily',{time:'00:00'});
    e.db.run('UPDATE plans SET done_dates=? WHERE id=?',value,'bad'+i);
  }
  e.db.run("INSERT INTO journal(date, note) VALUES('2026-12-17', ?), ('2026-12-16', '昨天的日記')", '今天去了海邊，' + '風很大'.repeat(80));
  store['warmth.mood.v1'] = JSON.stringify({ v: 1, days: { '2026-12-17': { mood: 0, note: '看到海了', lock: false, at: NOW } } });
  const off = T.ywShareHints(e, 'ch_a').join('\n');
  ok(off === '', '預設（只開待辦）：計畫、日記、心情一個字都不給', off);
  T.ywLifeSharePut(e, { plans: true, journal: true, mood: true });
  const h = T.ywShareHints(e, 'ch_a').join('\n');
  ok(!h.includes('損壞的計畫'), '讀不懂的打卡資料不推測，也不佔用其他計畫的名額');
  ok(h.includes('「早起跑步」（07:30，和周未眠約的，已完成）') && h.includes('「週四的鋼琴課」（19:00，和周未眠約的）') && h.includes('平日喝水'), '計畫：今天的、別的 TA 的、寫出是誰、做完了沒', h);
  ok(!/週五才有的事|昨天那一次|林知夏自己盯的|停掉的計畫/.test(h), '計畫：不是今天的、這位 TA 自己的（本來就在提示裡）、停掉的都不給', h);
  ok(h.includes('今天去了海邊') && !h.includes('昨天的日記'), '日記：只給今天那段', h);
  const jl = h.split('\n').find((x) => x.includes('今天去了海邊'));
  ok(jl && jl.length < 320, '日記：最多 200 字', jl && jl.length);
  ok(h.includes('「開心」，還寫了一句：「看到海了」'), '心情：今天的心情和那句話', h);
  store['warmth.mood.v1'] = JSON.stringify({ v: 1, days: { '2026-12-17': { mood: 5, note: '不想說', lock: true, at: NOW } } });
  const lk = T.ywShareHints(e, 'ch_a').join('\n');
  ok(lk.includes('「難過」') && !lk.includes('不想說'), '心情：那天上鎖時只給心情，不給那句話', lk);
  store['warmth.mood.v1'] = '{broken';
  ok(!T.ywShareHints(e, 'ch_a').join('\n').includes('心情日曆'), '心情：讀不懂就不給');
  T.ywLifeSharePut(e, { plans: false, journal: false, mood: false });
  store['warmth.mood.v1'] = JSON.stringify({ v: 1, days: { '2026-12-17': { mood: 0, note: '看到海了', lock: false, at: NOW } } });
  ok(T.ywShareHints(e, 'ch_a').length === 0, '三項都關掉：又是一個字都沒有');
  T.ywLifeSharePut(e, { mood: true });
  const only = T.ywShareHints(e, 'ch_a').join('\n');
  ok(only.includes('開心') && !only.includes('早起跑步') && !only.includes('海邊'), '只開心情：只有心情', only);
}

console.log('\n' + (fail ? '✗' : '✓') + ' life-share.test：' + pass + ' 項通過' + (fail ? '，' + fail + ' 項沒過' : ''));
process.exit(fail ? 1 : 0);
