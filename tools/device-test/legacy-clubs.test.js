/* 舊版社團（ANGEL.NET 1，#/feed/clubs）：成員只說模型真的寫出來的話（2026-12-17）
   直接在 Node 內建的 SQLite 上跑 index.app.js 裡的社團函式（不是比對文案）：
   沒有模型時一句成員的話都不寫、照實回原因；補發不寫範本句；以前留下的範本句標「範例」。
   模型是測試自己編的假模型，不碰網路。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

module.exports = async function (t) {
  let Sqlite = null;
  try { Sqlite = require('node:sqlite'); } catch (e) { Sqlite = null; }
  if (!Sqlite || !Sqlite.DatabaseSync) { t.section('舊版社團（這版 Node 沒有 node:sqlite，略過）'); t.ok(true, '略過'); return; }

  const src = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
  const fn = (name) => {
    let at = src.indexOf('\nasync function ' + name + '(');
    if (at < 0) at = src.indexOf('\nfunction ' + name + '(');
    const end = at < 0 ? -1 : src.indexOf('\n}', at + 1);
    if (at < 0 || end < 0) throw new Error('找不到 ' + name);
    return src.slice(at + 1, end + 2);
  };
  const line = (head) => {
    const at = src.indexOf(head);
    if (at < 0) throw new Error('找不到 ' + head);
    return src.slice(at, src.indexOf('\n', at));
  };
  const block = (head, tail) => {
    const at = src.indexOf(head), end = src.indexOf(tail, at);
    if (at < 0 || end < 0) throw new Error('找不到 ' + head);
    return src.slice(at, end + tail.length);
  };
  // 內建在 index.app.js 的 data/angel.json 與 data/netizens.json（data: 網址）
  const data = (name) => {
    const m = new RegExp('[ ,]' + name + ' = "data:application/json;base64,').exec(src);
    if (!m) throw new Error('找不到 ' + name);
    const at = m.index + m[0].length;
    return JSON.parse(Buffer.from(src.slice(at, src.indexOf('"', at)), 'base64').toString('utf8'));
  };
  const ANGEL = data('GdA'), NETIZENS = data('_dA');
  const TPL = ANGEL.templates.clubChat;
  const schema = (src.match(/CREATE TABLE IF NOT EXISTS (angel_people|angel_clubs|angel_club_msgs|angel_notes) \([^;]*?\);/g) || []).join('\n');

  const names = ['st', 'v1', 'Bs', 'np', 'Ro', 'R1', 'NE', 'AsA', 'Vh', 'mg', 'Nq', 'kq', 'ywClubNote', 'ywClubHold', 'esA', 'mUA', 'nsA', 'ssA',
    'zGA', 'VnA', 'XGA', 'PnA', 'Im', 'cm', 'isA', 'DUA', 'bUA'];
  const ctx = { console };
  vm.runInNewContext([
    block('const ywErrK = {', '\n};'),
    line('const iQ = "angel:follow"'),
    // 這個檔案只測社團：其他頻道（貼文、限時動態…）用不到的小幫手換成最簡單的版本
    'let __id = 0;',
    'function Ze(p = "") { return p + (++__id).toString(36).padStart(6, "0"); }',
    'function hb() { return []; }',
    'function lm() { return { name: "小雨" }; }',
    'function oi() { return ""; }',
    // 世界事件的貼文：記下來就好（測的是挑哪個事件，不是貼文本身）
    'const __posts = [];',
    'async function vq(e, A, t) { __posts.push(t); return "p_" + __posts.length; }',
    // 測試丟出的錯誤自己帶 kind；標題、建議、按鈕照 index.app.js 的 ywErrK
    'function ywErrOf(x) { const k = x && ywErrK[x.kind] ? x.kind : "unknown", d = ywErrK[k]; return { kind: k, title: d[0], hint: d[1], acts: d[2].slice() }; }',
    names.map(fn).join('\n'),
    'this.F = { ywErrK, __posts, ' + names.join(', ') + ' };'
  ].join('\n'), ctx, { filename: 'index.app.js（社團函式）' });
  const F = ctx.F;

  // ---------- 假的 App：真的 SQLite＋index.app.js 的社團函式 ----------
  const MOCK = { name: 'mock', calls: [], stream: async (req) => { MOCK.calls.push(req); return '【夜貓子小柚】範本不該出現'; } };
  function mkModel(reply) {
    const m = { name: 'openai', calls: [] };
    m.stream = async (req) => {
      m.calls.push(req);
      if (typeof reply === 'function') return reply(req);
      if (reply instanceof Error) throw reply;
      return reply;
    };
    return m;
  }
  // 照 prompt 裡的「成員：- 名字：個性」每人回一句，另外多回一行格式不對的、一行不是成員的
  const chatty = (req) => {
    const who = [...req.messages[0].content.matchAll(/^- (.+?)：/mg)].map((m) => m[1]);
    return ['大家好～這是一行沒有括號的', ...who.map((n, i) => '【' + n + '】今天的手作是第 ' + (i + 1) + ' 件'), '【路人】我不是成員'].join('\n');
  };
  function mkApp(o = {}) {
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);\n' +
      'CREATE TABLE posts (id TEXT PRIMARY KEY, author_type TEXT NOT NULL, author_id TEXT NOT NULL, content TEXT NOT NULL, club_id TEXT, created_at INTEGER NOT NULL);\n' + schema);
    const db = {
      raw,
      all: (s, ...a) => raw.prepare(s).all(...a),
      get: (s, ...a) => raw.prepare(s).get(...a),
      run: (s, ...a) => { raw.prepare(s).run(...a); },
      getSetting(k, d) { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
      setSetting(k, v) { raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
    };
    let seed = 7, now = new Date(2026, 11, 17, 21, 0, 0).getTime();
    const app = {
      db, bus: [],
      data: { angel: JSON.parse(JSON.stringify(ANGEL)), netizens: NETIZENS },
      model: o.model || MOCK,
      llm: { get: () => app.model },
      rand: () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; },
      now: () => new Date(now),
      tick: (ms) => { now += ms; }
    };
    app.bus.publish = (x) => app.bus.push(x);
    if (o.weights) app.data.angel.auto.weights = o.weights;
    return app;
  }
  const msgs = (e, club) => e.db.all('SELECT author_type, author_id, content FROM angel_club_msgs WHERE club_id = ? ORDER BY created_at', club);
  const netizenLines = (e, club) => msgs(e, club).filter((m) => m.author_type === 'netizen');
  const noTemplates = (e) => !e.db.all("SELECT content FROM angel_club_msgs WHERE author_type = 'netizen'").some((m) => TPL.includes(m.content));
  const memberNames = (club) => ANGEL.clubs.find((c) => c.id === club).members.map((id) => NETIZENS.find((n) => n.id === id).name);

  t.section('沒有 AI 模型：在社團說話，成員不會用範本句冒充');
  {
    const e = mkApp();
    t.ok(F.kq(e, 'g_angel', true), '先加入內建社團');
    t.eq(F.Nq(e, 'g_angel').reply, { why: 'model', text: '還沒有設定 AI 模型。成員只說模型真的寫出來的話，不會用範本句代替。', act: 'ai' }, '打開群聊就知道成員現在說不了話，附「設定 AI 模型」');
    const r = await F.mUA(e, 'g_angel', '  大家晚安  ');
    t.ok(r.ok, '你的話照樣送出');
    t.eq(r.note && r.note.why, 'model', '回傳真正原因：沒有模型');
    t.eq(r.note && r.note.act, 'ai', '原因附「設定 AI 模型」');
    t.eq(msgs(e, 'g_angel'), [{ author_type: 'user', author_id: 'user', content: '大家晚安' }], '群聊只多了你的那一句');
    t.eq(netizenLines(e, 'g_angel').length, 0, '沒有任何成員的話');
    t.eq(MOCK.calls.length, 0, '沒有拿假模型（mock）來寫成員的話');
    t.ok(noTemplates(e), '資料庫裡沒有範本句');
    const view = F.Nq(e, 'g_angel');
    t.eq(view.chat.length, 1, '畫面上的群聊也只有你的話');
    t.ok(!('src' in view.chat[0]), '你的話不標來源');
    t.eq(e.bus.filter((x) => x.scope === 'angel-club').length, 0, '沒有新訊息就不通知畫面重整');
    t.eq((await F.mUA(e, 'g_vocaloid', '哈囉')).error, '先加入社團才能聊天', '沒加入的社團照舊擋下');
    t.eq((await F.mUA(e, 'g_angel', '   ')).error, '空的訊息', '空白訊息照舊擋下');
  }

  t.section('關掉「啟用居民自動回覆」：成員不接話，也照實說原因');
  {
    const model = mkModel(chatty), e = mkApp({ model });
    e.db.setSetting('angel:sim', false);
    F.kq(e, 'g_angel', true);
    const r = await F.mUA(e, 'g_angel', '有人在嗎');
    t.eq(r.note, { why: 'sim', text: '你在設定關閉了「啟用居民自動回覆」。', act: 'settings' }, '原因是設定關掉了，附「打開設定」');
    t.eq(model.calls.length, 0, '有模型也不呼叫');
    t.eq(netizenLines(e, 'g_angel').length, 0, '沒有成員的話');
    t.eq(F.Nq(e, 'g_angel').reply.why, 'sim', '打開群聊就看得到原因');
  }

  t.section('有 AI 模型：只寫模型真的寫出來、而且是成員說的句子');
  {
    const model = mkModel(chatty), e = mkApp({ model });
    F.kq(e, 'g_angel', true);
    t.eq(F.Nq(e, 'g_angel').reply, null, '有模型、有成員：不顯示原因');
    const r = await F.mUA(e, 'g_angel', '今天做了什麼？');
    t.ok(r.ok && r.note === null, '成員有接話：沒有原因要說');
    t.eq(model.calls.length, 1, '呼叫一次模型');
    const sys = model.calls[0];
    t.ok(sys.mock && sys.mock.kind === 'group' && sys.purpose === 'task', '照舊用背景工作的用途送出（不算聊天額度）');
    t.eq(sys.tag, 'angel', '用量紀錄記在 ANGEL（跟新版 ANGEL.NET 同一類），不混進群聊');
    t.ok(sys.messages[0].content.includes('有人剛說：「今天做了什麼？」'), '模型看得到你剛說的話');
    const said = netizenLines(e, 'g_angel');
    t.ok(said.length >= 1 && said.length <= 3, '寫進 1～3 位成員的話（實際 ' + said.length + '）');
    const members = ANGEL.clubs.find((c) => c.id === 'g_angel').members;
    t.ok(said.every((m) => members.includes(m.author_id) && /^今天的手作是第 \d 件$/.test(m.content)), '每一句都是成員說的、內容是模型寫的');
    t.ok(!e.db.get("SELECT id FROM angel_club_msgs WHERE content LIKE '%不是成員%' OR content LIKE '%沒有括號%'"), '格式不對的行、不是成員的行都不寫');
    t.ok(noTemplates(e), '沒有範本句');
    const view = F.Nq(e, 'g_angel');
    t.ok(view.chat.filter((m) => m.authorType === 'netizen').every((m) => m.src === 'ai'), '成員的話標「AI 生成」');
    t.eq(e.bus.filter((x) => x.scope === 'angel-club').length, 1, '有新訊息時通知畫面重整');
  }

  t.section('模型失敗、空白或格式不對：一句都不寫，回傳原因');
  {
    const run = async (reply) => {
      const model = mkModel(reply), e = mkApp({ model });
      F.kq(e, 'g_mystery', true);
      const r = await F.mUA(e, 'g_mystery', '有新的懸疑片嗎');
      return { r, e, model, lines: netizenLines(e, 'g_mystery').length };
    };
    const empty = await run('   ');
    t.eq(empty.r.note, { why: 'empty', text: '模型沒有寫出回覆，這次沒有寫進群聊。再說一句試試。', act: '' }, '模型回了空的：照實說');
    t.eq(empty.lines, 0, '空白回覆不寫任何成員的話');
    const junk = await run('我覺得大家都很喜歡這部片！\n（以上）');
    t.eq(junk.r.note && junk.r.note.why, 'format', '格式不對：照實說');
    t.eq(junk.lines, 0, '格式不對不寫任何成員的話');
    const strangers = await run('【不認識的人】我也來');
    t.eq(strangers.r.note && strangers.r.note.why, 'format', '名字不是這次的成員：當成格式不對');
    t.eq(strangers.lines, 0, '不是成員的話不寫');
    const authErr = Object.assign(new Error('API 錯誤 401: invalid api key'), { kind: 'auth' });
    const auth = await run(authErr);
    const K = F.ywErrK.auth;
    t.eq(auth.r.note && auth.r.note.text, K[0] + '。' + K[1] + '成員的話沒有寫進群聊。', '模型出錯：說出錯誤分類的原因和怎麼辦');
    t.eq(auth.r.note && auth.r.note.act, 'ai', '金鑰的問題附「設定 AI 模型」');
    t.eq(auth.lines, 0, '模型出錯不寫範本句');
    const odd = await run(new Error('boom'));
    t.eq(odd.r.note && odd.r.note.text, '模型這次沒有回覆。成員的話沒有寫進群聊。', '分不出原因時不亂猜');
    const adult = await run(Object.assign(new Error('x'), { kind: 'adult' }));
    t.eq(adult.r.note && adult.r.note.act, '', '沒有可以修的設定就不放按鈕');
    t.ok(adult.r.note && /。成員的話沒有寫進群聊。$/.test(adult.r.note.text), '句子之間有標點');
    t.ok([empty, junk, strangers, auth, odd, adult].every((x) => noTemplates(x.e) && x.r.ok), '每種情況你的話都有送出、也都沒有範本句');
  }

  t.section('社團沒有成員：照實說');
  {
    const model = mkModel(chatty), e = mkApp({ model });
    e.db.run('INSERT INTO angel_clubs(id, data, joined, builtin, created_at) VALUES(?,?,1,0,?)', 'club_empty', JSON.stringify({ name: '只有我', desc: '', emoji: '✨', color: '#B9A6FF', members: [] }), 1);
    t.eq(F.Nq(e, 'club_empty').reply.why, 'members', '打開群聊就說「目前沒有成員」');
    const r = await F.mUA(e, 'club_empty', '有人嗎');
    t.eq(r.note && r.note.why, 'members', '送出後也是這個原因');
    t.eq(model.calls.length, 0, '不呼叫模型');
  }

  t.section('以前留下的範本句：不刪、不改，畫面標「範例」');
  {
    const e = mkApp();
    F.kq(e, 'g_indie', true);
    const ins = (type, who, text, at) => e.db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'old_' + at, 'g_indie', type, who, text, at);
    ins('user', 'user', '我先來報到！', 1);
    ins('netizen', 'n_artist', TPL[1], 2);
    ins('netizen', 'n_engineer', '那張專輯的混音很細', 3);
    const chat = F.Nq(e, 'g_indie').chat;
    t.eq(chat.map((m) => m.src || ''), ['', 'sample', 'ai'], '範本句標「範例」，其他成員的話標「AI 生成」，你的話不標');
    t.eq(msgs(e, 'g_indie').length, 3, '舊的訊息一則都沒少');
  }

  t.section('補發（離開後回來）與世界回合：社團群聊不寫範本句');
  {
    const model = mkModel(chatty), e = mkApp({ model });
    F.kq(e, 'g_angel', true);
    t.eq(await F.nsA(e, 'club', true), null, '補發時社團群聊直接略過');
    t.eq(model.calls.length, 0, '補發不呼叫模型');
    t.ok(!F.ssA(e, true).includes('club'), '補發時不把社團群聊排進回合');
    t.ok(F.ssA(e).includes('club'), '有模型的一般回合照常排社團群聊');
    e.model = MOCK;
    t.ok(!F.ssA(e).includes('club'), '沒有模型時一般回合也不排社團群聊（不空轉）');
    e.model = model;

    // 開著自動推進、離開 10 分鐘：補 5 回合；權重只留社團群聊，看它會不會被補出來
    const away = mkApp({ model, weights: { club: 1 } });
    F.kq(away, 'g_angel', true);
    away.db.setSetting('angel:auto', { on: true, interval: 60 });
    away.db.setSetting('angel:tick', { last: away.now().getTime(), hour: 0, count: 1 });
    away.tick(10 * 60 * 1000);
    t.eq(await F.bUA(away), 0, '補發沒有補出社團群聊');
    t.eq(away.db.all("SELECT id FROM angel_club_msgs").length, 0, '補發沒有寫任何群聊訊息');
    t.eq(model.calls.length, 0, '補發全程沒有呼叫模型');
    t.ok(away.db.getSetting('angel:tick', null).last === away.now().getTime(), '補發照常記下時間（不會一直補）');

    const live = mkApp({ model: MOCK, weights: { club: 1 } });
    F.kq(live, 'g_angel', true);
    t.eq((await F.DUA(live, { force: true })).ran, false, '沒有模型：手動推進不會推出社團群聊');
    t.eq(live.db.all("SELECT id FROM angel_club_msgs").length, 0, '也沒有寫範本句');

    const real = mkApp({ model: mkModel(chatty), weights: { club: 1 } });
    F.kq(real, 'g_angel', true);
    const ev = await F.DUA(real, { force: true });
    t.eq(ev.ran && ev.event.kind, 'club', '有模型：手動推進可以推出社團群聊');
    const lines = real.db.all("SELECT club_id, author_type, content FROM angel_club_msgs");
    t.ok(lines.length >= 1 && lines.every((m) => m.author_type === 'netizen' && /^今天的手作是第 \d 件$/.test(m.content)), '寫進去的都是模型的話');
    t.ok(noTemplates(real), '沒有範本句');
  }

  t.section('世界事件：不用範本句冒充「社團辦了活動」');
  {
    const clubEv = ANGEL.events.filter((x) => JSON.stringify(x).includes('{club}'));
    t.ok(clubEv.length >= 1, '內建事件裡有寫到社團的（' + clubEv.map((x) => x.id).join('、') + '）');
    const e = mkApp();
    F.kq(e, 'g_angel', true);
    const seen = new Set();
    for (let k = 0; k < 120; k++) { const r = await F.nsA(e, 'event', true); if (r) seen.add(r.text); }
    t.ok(seen.size > 1, '其他世界事件照常推出（' + seen.size + ' 種）');
    t.ok(!clubEv.some((x) => [...seen].some((txt) => txt === F.Vh(x.title, { club: '電子天使創作部' }) || txt.includes('社團'))), '不會推出「社團線上聚會」這類用範本寫成的社團活動');
    t.ok(!F.__posts.some((p) => clubEv.some((x) => x.lines.includes(p.text))), '也沒有替社團活動寫範本貼文');
    t.ok(!e.db.all("SELECT title FROM angel_notes").some((n) => clubEv.some((x) => n.title === F.Vh(x.title, { club: '電子天使創作部' }))), '通知裡也沒有社團活動');
  }

  t.section('社團清單的人數照實標示');
  {
    t.ok(src.includes('(r.residents ?? r.members).length, " 位虛構居民"'), '「N 位虛構居民」，只數還在的居民');
    t.ok(!/members\.length, " 位 AI"/.test(src), '不再把成員數寫成「N 位 AI」');
    const e = mkApp();
    e.db.run('INSERT INTO angel_clubs(id, data, joined, builtin, created_at) VALUES(?,?,1,0,?)', 'club_mix', JSON.stringify({ name: '混合', desc: '', emoji: '✨', color: '#B9A6FF', members: ['n_artist', 'np_deleted'] }), 2);
    const mix = F.mg(e).find((c) => c.id === 'club_mix');
    t.eq(mix.residents, ['n_artist'], '刪掉的居民不算進人數');
    t.eq(mix.members, ['n_artist', 'np_deleted'], '社團原本的成員資料不動');
    t.eq(mix.lastSample, false, '還沒有訊息：預覽不標「範例」');
    e.db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'm1', 'club_mix', 'netizen', 'n_artist', TPL[0], 5);
    t.eq(F.mg(e).find((c) => c.id === 'club_mix').lastSample, true, '最後一句是以前的範本句：訊息中心的預覽標「範例」');
    e.db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'm2', 'club_mix', 'user', 'user', TPL[0], 6);
    t.eq(F.mg(e).find((c) => c.id === 'club_mix').lastSample, false, '你自己說的同一句不標「範例」');
    t.ok(src.includes('a.lastSample && o.jsx("span", { className: "an-tag"'), '訊息中心的群聊預覽會顯示「範例」標籤');
    t.ok(!/function yUA\(/.test(src), '只寫範本句的補發函式已移除');
    t.eq(memberNames('g_angel').length, 3, '內建社團的成員都找得到（虛構居民）');
  }
};
