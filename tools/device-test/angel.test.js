/* ANGEL.NET 2 引擎（yw-angel.js）：用 Node 內建的 SQLite 跑一個真的資料庫。
   角色、關係、世界頻道紀錄、作息、模型回覆都是測試自己編的；不碰網路。 */
'use strict';
const readBuiltin = require('../check/builtin-json.cjs');
const path = require('path');

module.exports = async function (t) {
  const socialRoutes = require('./angel-routes')(t.root, 'social');
  const roomRoutes = require('./angel-routes')(t.root, 'room');
  let Sqlite = null;
  try { Sqlite = require('node:sqlite'); } catch (e) { Sqlite = null; }
  if (!Sqlite || !Sqlite.DatabaseSync) { t.section('ANGEL.NET 2（這版 Node 沒有 node:sqlite，略過）'); t.ok(true, '略過'); return; }
  const A = require(path.join(t.root, 'yw-angel.js'));
  require(path.join(t.root, 'yw-angel-room.js'));   // 和 index.html 一樣一起載入：它登記具名遷移步驟 rooms（an_rooms、an_room_msgs，TABLES 裡也有）

  function mkDb() {
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT);');
    return {
      raw,
      all: (s, ...a) => raw.prepare(s).all(...a),
      get: (s, ...a) => raw.prepare(s).get(...a),
      run: (s, ...a) => { raw.prepare(s).run(...a); },
      getSetting(k, d) { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
      setSetting(k, v) { raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
    };
  }
  const T0 = new Date(2026, 11, 14, 14, 0, 0).getTime();
  function mkD(o = {}) {
    let now = o.now || T0, n = 0;
    const cast = [
      { id: 'c_a', name: '江嶼', mine: true, kind: 'char', tag: '你的角色', job: '攝影師', persona: '嘴硬心軟，喜歡夜景', cp: ['別想太多'], sleep: ['01:00', '08:00'], likes: ['咖啡'] },
      { id: 'c_b', name: '沈霖', mine: true, kind: 'char', tag: '你的角色', job: '樂團主唱、插畫', persona: '安靜，音樂很吵', cp: [], sleep: ['02:00', '09:00'], likes: [] },
      { id: 'official_xiatang', name: '夏棠', mine: false, kind: 'official', tag: '官方角色', job: '料理教室老師、攝影愛好者', persona: '開朗', cp: [], sleep: ['23:00', '07:00'] },
      { id: 'npc:lin', name: '林叔', mine: false, kind: 'npc', tag: '新霓市居民', job: '咖啡店老闆', persona: '話少', cp: [], sleep: ['00:30', '06:30'] }
    ];
    const D = {
      db: o.db || mkDb(),
      now: () => now, set: (t) => { now = t; },
      id: (p) => p + (++n).toString(36).padStart(4, '0'),
      cast: () => (o.cast || cast),
      me: () => ({ name: '小雨', call: '小雨', avatar: null }),
      awake: (a, t) => { const d = new Date(t), m = d.getHours() * 60 + d.getMinutes(), f = (x) => { const [h, mm] = x.split(':').map(Number); return h * 60 + mm; }, s = f(a.sleep[0]), w = f(a.sleep[1]); return s < w ? !(m >= s && m < w) : !(m >= s || m < w); },
      schedule: async (id) => ({ c_a: '在暗房沖洗底片（工作室）', c_b: '練團（地下室）' }[id] || null),
      rels: () => [{ a: 'c_a', b: 'c_b', desc: '吵得最兇、也最信得過的合作夥伴' }, { a: 'c_b', b: 'c_a', desc: '幫他的樂團拍過照的攝影師' }, { a: 'official_xiatang', b: 'c_a', desc: '攝影同好，常交流構圖' }],
      bond: (id) => (id === 'c_a' ? 0.8 : 0.3),
      worldFriends: () => [{ a: 'npc:lin', b: 'c_a', points: 10 }],
      worldTeams: (since) => (o.teams || []).filter((x) => x.at > since),
      llm: () => o.llm || null,
      bad: (s) => /戀愛|親密|血/.test(s),
      crisis: (s) => (/不想活/.test(s) ? 'self' : ''),
      userText: (s) => String(s).replace(/https?:\/\/\S+/g, '（連結）')
    };
    // 原有的作息、生活動態測試使用已授權的虛構資料。預設關閉和撤回另有跨層測試。
    D.allowed=()=>true;
    A.setCfg(D.db,{soul:true});
    return D;
  }
  // 假模型：照 prompt 裡的格子回 JSON；可以指定每一格的內容
  function mkLlm(fill) {
    const calls = [];
    return {
      calls,
      stream: async (req) => {
        calls.push(req);
        const ids = [...req.system.matchAll(/^(s\d+)｜(.+?)（共 (\d+) 句，依序由 (.+?) 說/mg)].map((m) => ({ id: m[1], desc: m[2], n: +m[3], who: m[4].split('→') }));
        const out = {};
        ids.forEach((s, i) => { out[s.id] = s.who.map((w, k) => ({ who: w, text: fill ? fill(s, w, k, i) : `${w}的第${i + 1}格第${k + 1}句：${['今天的光線剛好', '這首歌的鼓點很穩', '火候要再小一點', '老街的招牌又換了'][(i + k) % 4]}${i}${k}`, stance: 'neutral' })); });
        return JSON.stringify(out);
      }
    };
  }
  const cnt = (db, sql, ...a) => Number(db.get(sql, ...a).n);

  t.section('遷移：建立 an_* 資料表、記下版本、可以重複執行');
  {
    const D = mkD();
    A.migrate(D.db); A.migrate(D.db);
    const tabs = D.db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'an_%'").map((r) => r.name).sort();
    t.eq(tabs.length, A.TABLES.length, '資料表 ' + A.TABLES.length + ' 張');
    t.eq(D.db.getSetting('an:schema', 0), A.SCHEMA, '版本 ' + A.SCHEMA);
  }

  t.section('帳號：每位角色一個帳號，除了你全部標成 AI；關係從真的資料來');
  {
    const D = mkD();
    A.sync(D);
    const acc = D.db.all('SELECT * FROM an_accounts');
    t.eq(acc.length, 6, '你、城市新聞、4 位角色');
    t.ok(acc.filter((a) => a.id !== 'me').every((a) => a.ai === 1), '除了你，每個帳號都是 AI');
    t.eq(acc.find((a) => a.id === 'me').ai, 0, '你不是 AI');
    t.eq(acc.find((a) => a.id === 'official_xiatang').handle, 'xiatang', '官方角色的帳號名稱');
    const ab = D.db.get("SELECT * FROM an_ties WHERE a = 'c_a' AND b = 'c_b'");
    t.ok(ab && ab.friction > 0 && ab.trust >= 0.7, '「吵得最兇、也最信得過」→ 有分歧也有信任');
    const lin = D.db.get("SELECT * FROM an_ties WHERE a = 'npc:lin' AND b = 'c_a'");
    t.ok(lin && lin.follow === 1 && lin.fam > 0.3, '世界頻道的好友 → 互相追蹤');
    t.ok(D.db.get("SELECT fam FROM an_ties WHERE a = 'c_a' AND b = 'me'").fam > D.db.get("SELECT fam FROM an_ties WHERE a = 'c_b' AND b = 'me'").fam, '跟你比較親的角色，熟悉度比較高');
    t.ok(!D.db.get("SELECT * FROM an_ties WHERE a = 'official_xiatang' AND b = 'me'"), '還沒加入的官方角色不認識你');
    const cms = A.communities(D).map((c) => c.name);
    t.ok(cms.includes('攝影同好'), '兩位以上帳號喜歡攝影 → 有攝影社群（' + cms.join('、') + '）');
    t.ok(!cms.includes('戲劇同好'), '沒人有的主題不會憑空出現');
  }

  t.section('第一次打開：只整理帳號（syncOnly），不寫內容、不呼叫模型');
  {
    let calls = 0;
    const D = mkD({ llm: { stream: async () => { calls++; return '{}'; } }, teams: [{ id: 't0', zone: '霧港禁區', members: ['c_a'], ok: true, finds: [], at: T0 - 3600e3 }] });
    t.eq(A.home(D).seeded, false, '還沒整理過：seeded = false');
    const r = await A.tick(D, { sync: true, syncOnly: true });
    t.ok(r.synced && r.made === 0, '只整理帳號');
    t.eq(calls, 0, '沒有呼叫模型');
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_posts'), 0, '沒有寫任何貼文');
    t.ok(A.home(D).seeded && A.home(D).accounts === 4, '整理好了：4 個角色帳號');
    const s0 = D.db.getSetting('an:st', {}).syncAt;
    D.set(T0 + 11 * 6e4); await A.tick(D);
    const s1 = D.db.getSetting('an:st', {}).syncAt;
    t.ok(s1 > s0, '超過 10 分鐘會重新整理，而且記下新的時間（不會每次都整理）');
    D.set(T0 + 12 * 6e4); await A.tick(D);
    t.eq(D.db.getSetting('an:st', {}).syncAt, s1, '1 分鐘後再跑不會又整理一次');
  }

  t.section('沒有模型：只出依資料整理的新聞和作息，不用範本假裝角色說話');
  {
    const D = mkD({ teams: [{ id: 't1', zone: '霧港禁區', members: ['c_a', 'npc:lin'], ok: true, finds: ['霧燈芯'], at: T0 - 3600e3 }] });
    const r = await A.tick(D);
    t.eq(r.why, 'no-model', '說明為什麼沒寫：沒有模型');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_posts WHERE gen = 'ai'"), 0, '沒有 AI 生成的貼文');
    const news = D.db.get("SELECT * FROM an_posts WHERE kind = 'news'");
    t.ok(news && /霧港禁區/.test(news.text) && /霧燈芯/.test(news.text) && news.gen === 'sys', '城市新聞照世界頻道紀錄寫：' + (news && news.text));
    const st = D.db.all("SELECT * FROM an_posts WHERE kind = 'story'");
    t.eq(st.length, 2, '兩位醒著的角色各一則作息動態');
    t.ok(st.every((s) => s.gen === 'sys' && /^現在：/.test(s.text) && s.expires_at > T0), '限時動態標「依資料整理」、24 小時後消失');
    const likes = D.db.all("SELECT * FROM an_reacts WHERE post = ? AND kind = 'like'", news.id);
    t.ok(likes.length >= 1 && likes.every((l) => l.why), '每個讚都有理由（' + likes.map((l) => l.actor + '：' + l.why).join('；') + '）');
    const r2 = await A.tick(D);
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_posts WHERE kind = 'story'"), 2, '作息沒變就不重發');
    t.eq(r2.news, 0, '同一則事件不重播');
    t.ok(cnt(D.db, "SELECT COUNT(*) n FROM an_reacts WHERE post = ?", news.id) === likes.length, '讚的數量就是真的按讚紀錄，不會一直長');
  }

  t.section('有模型：一次 tick 一次呼叫，照事實寫，擋掉不合規、太像、名字不對的句子');
  {
    let bad = 0;
    const llm = mkLlm((s, w, k, i) => {
      if (i === 0 && k === 0) { bad++; return '這是戀愛的話題'; }            // 過濾掉
      return `${w}：${['今天的光線剛好，暗房裡的底片顯得很清楚', '這首歌的鼓點很穩', '火候要再小一點', '老街的招牌又換了'][(i + k) % 4]}（第${i}格）`;
    });
    const D = mkD({ llm, teams: [{ id: 't2', zone: '海堤礁岸', members: ['c_a', 'c_b'], ok: true, finds: ['藍貝殼'], at: T0 - 600e3 }] });
    A.write(D, { text: '今天終於把作品集交出去了 https://example.com/x', vis: 'public' });
    const r = await A.tick(D);
    t.eq(llm.calls.length, 1, '只呼叫一次模型');
    t.ok(r.asked >= 3, '一次寫好幾格（' + r.asked + ' 格）');
    t.ok(!/example\.com/.test(llm.calls[0].system), '你的網址不送進模型');
    t.ok(/只根據每一格給的事實寫/.test(llm.calls[0].system) && /不提沒寫在事實裡、和使用者的共同經歷/.test(llm.calls[0].system), '提示詞要求只照事實寫、不編共同經歷');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_posts WHERE text LIKE '%戀愛%'") + cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE text LIKE '%戀愛%'"), 0, '碰到過濾字的句子被丟掉');
    const ai = D.db.all("SELECT * FROM an_posts WHERE gen = 'ai'");
    t.ok(ai.length >= 1 && ai.every((p) => JSON.parse(p.basis).facts.length > 0), 'AI 貼文都附上根據的事實');
    const mine = D.db.get("SELECT id FROM an_posts WHERE author = 'me'");
    const cm = D.db.all("SELECT * FROM an_comments WHERE post = ? AND gen = 'ai'", mine.id);
    t.ok(cm.length >= 1 && cm.every((c) => ['c_a', 'c_b'].includes(c.author)), '你的貼文由你的角色留言（' + cm.map((c) => c.author).join('、') + '）');
    t.ok(cnt(D.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'comment'") >= 1, '有人留言 → 通知');
    const r2 = await A.tick(D);
    t.eq(r2.why, 'gap', '離上次太近：不呼叫（' + r2.why + '）');
    t.eq(llm.calls.length, 1, '還是只有一次');
  }

  t.section('太像的句子、名字對不上：不收');
  {
    const D = mkD();
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('p0','c_b','post','今天的光線剛好，暗房裡的底片顯得很清楚','ai','{}','public',?)", T0 - 1000);
    const acc = new Map(D.db.all('SELECT * FROM an_accounts').map((a) => [a.id, a]));
    const slots = [{ id: 's1', kind: 'post', who: ['c_a'], max: 70 }, { id: 's2', kind: 'post', who: ['c_b'], max: 70 }, { id: 's3', kind: 'post', who: ['official_xiatang'], max: 70 }];
    const got = A._.accept(D, slots, JSON.stringify({ s1: [{ who: '江嶼', text: '今天的光線剛好，暗房裡的底片顯得很清楚！' }], s2: [{ who: '江嶼', text: '名字不對' }], s3: [{ who: '夏棠', text: '下午試了新的醬汁，酸一點比較好' }] }), acc);
    t.eq(got.map((g) => g.slot.id).join(','), 's3', '只收 s3（s1 跟別人太像、s2 名字不對）');
  }

  t.section('頻率、安靜時段、關掉模型');
  {
    const llm = mkLlm();
    const D = mkD({ llm });
    A.setCfg(D.db, { freq: 'off' });
    const r = await A.tick(D);
    t.ok(r.paused && llm.calls.length === 0 && cnt(D.db, "SELECT COUNT(*) n FROM an_posts") === 0, '暫停：什麼都不產生');
    A.setCfg(D.db, { freq: 'low', quiet: { on: true, from: '13:00', to: '15:00' } });
    const q = await A.tick(D);
    t.ok(q.quiet && llm.calls.length === 0, '安靜時段：不產生、不通知');
    A.setCfg(D.db, { quiet: { on: false } });
    await A.tick(D);
    D.set(T0 + 2 * 3600e3); await A.tick(D);
    D.set(T0 + 4 * 3600e3); const r3 = await A.tick(D);
    t.eq(llm.calls.length, 2, '「少」：一天最多兩次（第三次：' + r3.why + '）');
    A.setCfg(D.db, { ai: false });
    D.set(T0 + 30 * 3600e3); const r4 = await A.tick(D);
    t.eq(r4.why, 'ai-off', '關掉模型就不呼叫');
    t.eq(A.cfg(D.db).freq, 'low', '設定存得住');
  }

  t.section('計費：ANGEL 的模型呼叫一律帶 ywK = BILL_K（官方算「其他背景工作」，不吃記憶整理額度）');
  {
    const fs = require('fs');
    const llm = mkLlm();
    const D = mkD({ llm });
    A.write(D, { text: '今天去看了海', vis: 'public' });
    await A.tick(D);
    const req = llm.calls[0] || {};
    t.eq(A.BILL_K, 'angel', '對外的常數 YWAngel.BILL_K = angel（直播、電台、社團共用）');
    t.ok(llm.calls.length === 1 && req.ywK === 'angel' && req.ywK === A.BILL_K, 'tick 的模型請求帶 ywK（' + req.ywK + '）');
    t.ok(!req.mock && req.tag === 'angel' && req.purpose === 'task', '不再帶 mock.kind = extract；用量標籤 tag = angel');
    const src = ['yw-angel.js','yw-angel-activity.mjs'].map(file => fs.readFileSync(path.join(t.root,file),'utf8')).join('\n');
    t.ok(!/kind\s*:\s*'extract'/.test(src) && src.includes('.stream(') && (src.match(/\.stream\(/g) || []).length === (src.match(/ywK\s*:\s*BILL_K/g) || []).length, '每個模型呼叫都帶同一個常數');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8'), at = app.indexOf('SyA = {');
    t.ok(at > 0 && /angel: "ANGEL\.NET"/.test(app.slice(at, app.indexOf('};', at))), '用量頁的標籤：angel → ANGEL.NET');
    t.ok(/warmth: \{ p: A\.purpose \|\| "", k: A\.ywK \|\| A\.mock\?\.kind/.test(app), 'index.app.js 把 ywK 轉成 warmth.k 送給官方服務');
    // 官方服務的歸類（supabase/functions/llm/index.ts 的 catOf）：angel 算「其他背景工作」，不是記憶整理、社交生成或聊天
    const ts = fs.readFileSync(path.join(t.root, 'supabase/functions/llm/index.ts'), 'utf8'), c0 = ts.indexOf('export function catOf(');
    const catOf = new Function('return ' + ts.slice(c0 + 7, ts.indexOf('\n}\n', c0) + 2).replace(/\(w: any, adv: boolean\): Cat/, '(w, adv)'))();
    t.ok(c0 > 0 && catOf({ p: 'task', k: A.BILL_K }, false) === 'other' && catOf({ p: 'task', k: 'extract' }, false) === 'memory', '官方歸類：angel → ' + catOf({ p: 'task', k: A.BILL_K }, false) + '（舊的 extract → memory）');
  }

  t.section('清理舊貼文：超過 800 則只刪沒人互動的舊 NPC 貼文；你互動過的、社群、活動的貼文連同留言和讚都留著');
  {
    const D = mkD();
    A.sync(D);
    const db = D.db, base = T0 - 20 * 864e5, who = ['c_a', 'c_b', 'official_xiatang', 'npc:lin'], id = (i) => 'n' + String(i).padStart(4, '0');
    const ins = db.raw.prepare("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES(?,?,'post',?,'ai','{}','public',?)");
    db.raw.exec('BEGIN'); for (let i = 0; i < 1000; i++) ins.run(id(i), who[i % 4], '舊貼文 ' + i, base + i * 6e4); db.raw.exec('COMMIT');
    // 最舊的那 200 多則會落在「最新 800 則」外面；其中幾則有你的互動，或是社群、活動的貼文
    t.ok(A.react(D, 'n0001', 'like', true).liked, '（準備）你按讚');
    t.ok(A.react(D, 'n0002', 'fav', true).faved, '（準備）你收藏');
    const myC = A.comment(D, 'n0003', { text: '這張我也喜歡' }).id;
    const myQ = A.write(D, { text: '轉給大家看', quote: 'n0004' }).id;
    const cm = db.get('SELECT id FROM an_communities LIMIT 1');
    t.ok(myC && myQ && cm, '（準備）你留言、引用；有社群');
    db.run('UPDATE an_posts SET community = ? WHERE id = ?', cm.id, 'n0005');
    db.run("UPDATE an_posts SET author = 'news', kind = 'news', gen = 'sys', event = 'ev_old' WHERE id = 'n0006'");
    db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('m_old','me','post','我很久以前的貼文','user','{}','public',?)", base - 864e5);
    // 角色在有你互動的貼文、沒有人理的貼文下都留過言、按過讚
    db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('ac_keep','n0001','c_b','拍得真好','ai',?)", base + 3e5);
    db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('ac_gone','n0010','c_a','路過','ai',?)", base + 3e5);
    db.run("INSERT INTO an_reacts(post, actor, kind, why, created_at) VALUES('n0001','c_b','like','熟人',?), ('n0010','c_a','like','熟人',?)", base, base);
    // 在最新 800 則裡、過期超過 7 天的限時動態：沒人理的刪，你按過讚、留過言的留
    db.run("UPDATE an_posts SET kind = 'story', gen = 'sys', expires_at = created_at + 864e5 WHERE id IN ('n0500','n0501','n0502')");
    db.run("INSERT INTO an_reacts(post, actor, kind, why, created_at) VALUES('n0501','me','like','',?)", base);
    db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('ac_story','n0502','me','好可愛','user',?)", base);
    const r = await A.tick(D);
    const has = (x) => !!db.get('SELECT 1 x FROM an_posts WHERE id = ?', x);
    t.ok(['n0001', 'n0002', 'n0003', 'n0004', 'm_old', myQ].every(has), '你寫的、按讚、收藏、留言、引用過的貼文都在');
    t.ok(has('n0005') && has('n0006'), '社群串和活動新聞都在');
    t.ok(has('n0501') && has('n0502') && !has('n0500'), '過期很久的限時動態：沒人理的刪掉，你互動過的留著');
    t.ok(db.get("SELECT 1 x FROM an_comments WHERE id = ? AND author = 'me'", myC) && db.get("SELECT 1 x FROM an_comments WHERE id = 'ac_story'"), '你的留言都在');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_reacts WHERE actor = 'me'"), 3, '你的讚和收藏都在（2 個讚、1 個收藏）');
    t.ok(db.get("SELECT 1 x FROM an_comments WHERE id = 'ac_keep'") && db.get("SELECT 1 x FROM an_reacts WHERE post = 'n0001' AND actor = 'c_b'"), '留著的貼文底下，角色的留言和讚也在');
    const old = Array.from({ length: 202 }, (_, i) => id(i)).filter((x) => !/^n000[1-6]$/.test(x));
    t.eq(old.filter(has).length, 0, '沒人互動過的舊 NPC 貼文刪掉了（' + old.length + ' 則）');
    t.ok(!db.get("SELECT 1 x FROM an_comments WHERE id = 'ac_gone'") && !db.get("SELECT 1 x FROM an_reacts WHERE post = 'n0010'"), '被刪的貼文底下的留言和讚一起刪');
    t.eq(Array.from({ length: 798 }, (_, i) => id(i + 202)).filter((x) => x !== 'n0500' && !has(x)).length, 0, '最新的 800 則都還在');
    t.eq(r.pruned, old.length + 1, '這次刪了 ' + r.pruned + ' 則');
    t.eq(cnt(db, 'SELECT COUNT(*) n FROM an_comments WHERE post NOT IN (SELECT id FROM an_posts)') + cnt(db, 'SELECT COUNT(*) n FROM an_reacts WHERE post NOT IN (SELECT id FROM an_posts)'), 0, '沒有留下找不到貼文的留言或讚');
    const again = await A.tick(D);
    t.eq(again.pruned, 0, '再跑一次：留著的都不會被刪');
  }
  {
    // 一次最多看 400 則：很舊的資料庫分幾次清完；每一句都走索引，不整張表掃描
    const D = mkD();
    A.sync(D);
    const db = D.db, base = T0 - 30 * 864e5;
    const ins = db.raw.prepare("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES(?,'npc:lin','post','舊','ai','{}','public',?)");
    db.raw.exec('BEGIN'); for (let i = 0; i < 2000; i++) ins.run('b' + String(i).padStart(4, '0'), base + i * 6e4); db.raw.exec('COMMIT');
    const seen = [], rec = Object.assign({}, db, {
      all: (s, ...a) => { seen.push(s); return db.all(s, ...a); },
      get: (s, ...a) => { seen.push(s); return db.get(s, ...a); },
      run: (s, ...a) => { seen.push(s); return db.run(s, ...a); }
    });
    const runs = [A._.prune(Object.assign({}, D, { db: rec })), A._.prune(D), A._.prune(D), A._.prune(D)];
    t.eq(runs, [400, 400, 400, 0], '1200 則多出來的舊貼文分三次清（每次最多 400 則）');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_posts WHERE author <> 'me'"), 800, '最後留最新的 800 則');
    const plans = seen.filter((s) => /\ban_(posts|comments|reacts)\b/.test(s)).map((s) => ({ s: s.slice(0, 60), d: db.raw.prepare('EXPLAIN QUERY PLAN ' + s).all().map((x) => x.detail) }));
    // 整張表掃描（SCAN 表名或別名，沒有 USING INDEX）或另外排序都不行；ANALYZE 之後（統計讓索引看起來不划算）也一樣
    const badOf = () => plans.filter((p) => p.d.some((x) => /^SCAN \w+$/.test(x) || /TEMP B-TREE/.test(x)));
    let bad = badOf();
    t.ok(plans.length >= 6 && !bad.length, '清理用到的 ' + plans.length + ' 句都走索引' + (bad.length ? '：' + JSON.stringify(bad) : ''));
    db.raw.exec('ANALYZE');
    plans.forEach((p) => { p.d = db.raw.prepare('EXPLAIN QUERY PLAN ' + seen.find((s) => s.slice(0, 60) === p.s)).all().map((x) => x.detail); });
    bad = badOf();
    t.ok(!bad.length, 'ANALYZE 之後也都走索引' + (bad.length ? '：' + JSON.stringify(bad) : ''));
  }
  {
    // 最新 800 則之後緊接著一大批留著的貼文（社群串、你按過讚的）：清理不會卡在那裡，下幾次會接著往後看，更舊的沒人理的照樣清掉
    const D = mkD();
    A.sync(D);
    const db = D.db, base = T0 - 40 * 864e5, cm = db.get('SELECT id FROM an_communities LIMIT 1').id;
    const ins = db.raw.prepare("INSERT INTO an_posts(id, author, kind, text, community, gen, basis, vis, created_at) VALUES(?,'npc:lin','post','舊',?,'ai','{}','public',?)");
    const lk = db.raw.prepare("INSERT INTO an_reacts(post, actor, kind, why, created_at) VALUES(?,'me','like','',?)");
    db.raw.exec('BEGIN');
    for (let i = 0; i < 300; i++) ins.run('old' + String(i).padStart(4, '0'), null, base + i * 6e4);                 // 最舊：沒人理
    for (let i = 0; i < 900; i++) { const pid = 'keep' + String(i).padStart(4, '0'); ins.run(pid, i % 2 ? cm : null, base + 864e5 + i * 6e4); if (!(i % 2)) lk.run(pid, base); }   // 一半社群串、一半你按過讚
    for (let i = 0; i < 800; i++) ins.run('new' + String(i).padStart(4, '0'), null, base + 10 * 864e5 + i * 6e4);   // 最新 800 則
    db.raw.exec('COMMIT');
    const runs = [];
    for (let i = 0; i < 6; i++) runs.push(A._.prune(D));
    t.ok(runs.every((n) => n <= 400), '每次最多刪 400 則：' + runs.join('、'));
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_posts WHERE id LIKE 'old%'"), 0, '最舊那 300 則沒人理的貼文最後都清掉了（沒有卡在留著的貼文前面）');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_posts WHERE id LIKE 'keep%'"), 900, '社群串和你按過讚的 900 則都留著');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_reacts WHERE actor = 'me'"), 450, '你的 450 個讚都在');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_posts WHERE id LIKE 'new%'"), 800, '最新的 800 則都在');
  }

  t.section('模型沒寫成：照實說原因（額度、沒有模型、網路），要你處理的先不自動重試');
  {
    // 用餘溫真正的錯誤分類（index.app.js 的 YWErr，和聊天室錯誤卡同一套）和 API 錯誤（cl）
    const fs = require('fs'), vm = require('vm');
    const src = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const lit = (name) => {   // 取出 index.app.js 裡的正規表示式字面值（ywErrOf 會用到）
      const i = src.indexOf(name + ' = /'), j = i + name.length + 3;
      if (i < 0) throw new Error('index.app.js 裡找不到 ' + name);
      for (let k = j + 1, cls = false; k < src.length; k++) {
        const ch = src[k];
        if (ch === '\\') { k++; continue; }
        if (cls) { if (ch === ']') cls = false; continue; }
        if (ch === '[') { cls = true; continue; }
        if (ch === '/') { let f = k + 1; while (/[a-z]/.test(src[f])) f++; return src.slice(j, f); }
      }
      throw new Error('讀不到 ' + name);
    };
    const ctx = {};
    vm.runInNewContext(['ywCtxRe', 'Q3', 'bdA'].map((k) => 'const ' + k + ' = ' + lit(k) + ';').join('\n') + '\n' +
      src.slice(src.indexOf('class GC extends Error'), src.indexOf('class QdA {')) +
      src.slice(src.indexOf('const ywErrK ='), src.indexOf('globalThis.YWErr =')) +
      '\nthis.out = { cl, YWErr: { classify: ywErrOf, scrub: ywErrScrub } };', ctx);
    const { cl, YWErr } = ctx.out;
    const prev = globalThis.YWErr;
    globalThis.YWErr = YWErr;
    const mkFail = (mk, ywSrc) => { const calls = []; return { calls, name: 'openai', model: 'test-model', ywSrc: ywSrc || { providerId: 'p1', official: false }, stream: async (req) => { calls.push(req); throw mk(); } }; };
    const failTick = async (llm, o) => {
      const D = mkD({ llm });
      A.write(D, { text: '今天去看了海', vis: 'public' });   // 你剛發的貼文：角色一定有東西可以回（會呼叫模型）
      const r = await A.tick(D, o);
      return { D, r, n: A.home(D).model.notice };
    };
    const official = { providerId: 'warmth', official: true };
    try {
      {
        const body = JSON.stringify({ error: { message: '今天的「其他背景工作」額度（100 次）用完了，明天 0 點（台北時間）重置。', type: 'quota', code: 'quota' }, warmth: { cat: 'other', used: 100, limit: 100 } });
        const llm = mkFail(() => cl(402, body), official);
        const { D, r, n } = await failTick(llm);
        t.ok(r.fail && r.fail.kind === 'quota' && r.fail.cat === '其他背景工作', '402 官方額度用完：用後端寫的類別（' + (r.fail && r.fail.cat) + '）');
        t.ok(n && n.title === '角色沒有寫成新內容' && n.text === '今天的「其他背景工作」額度（100 次）用完了，明天 0 點（台北時間）重置。', '橫幅照登後端的話：' + (n && n.text));
        t.eq(n.acts, ['quota', 'ai', 'retry'], '按鈕：查看額度、去設定 AI、再試一次');
        t.ok(r.model && r.model.notice && r.model.notice.kind === 'quota', 'tick 的回應就帶著橫幅（不用等下一次載入）');
        D.set(T0 + 40 * 6e4);
        const r2 = await A.tick(D);
        t.ok(r2.why === 'held' && llm.calls.length === 1, '不自動重試：過了間隔，自動更新也先不呼叫（' + r2.why + '）');
        D.set(T0 + 41 * 6e4);
        await A.tick(D, { force: true });
        t.eq(llm.calls.length, 2, '你按「再試一次」才再呼叫一次');
        llm.model = 'other-model';
        t.eq(A.home(D).model.notice, null, '換了模型：舊的原因不再顯示');
        D.set(T0 + 90 * 6e4);
        const r3 = await A.tick(D);
        t.ok(r3.why === '' && llm.calls.length === 3, '換了模型就照常更新');
        D.set(T0 + 26 * 3600e3);
        t.eq(A.home(D).model.notice, null, '隔天：額度重置，昨天的原因不再擋');
      }
      {
        const llm = mkFail(() => cl(429, JSON.stringify({ error: { message: '今天的「AI 社交生成」額度（3 次）用完了，明天 0 點（台北時間）重置。', code: 'quota' } })), official);
        const { r, n } = await failTick(llm);
        t.ok(r.fail.kind === 'quota' && r.fail.cat === 'AI 社交生成' && /「AI 社交生成」額度（3 次）用完了/.test(n.text), '429 的內容寫了是哪一類額度：照登（' + n.text + '）');
      }
      {
        const llm = mkFail(() => cl(429, JSON.stringify({ error: { message: 'You exceeded your current quota, please check your plan and billing details.', type: 'insufficient_quota', code: 'insufficient_quota' } })));
        const { r, n } = await failTick(llm);
        t.ok(r.fail.kind === 'balance' && r.fail.hold && /這家服務商的額度用完了/.test(n.text), '429 自己的服務商沒額度：' + n.text);
        t.eq(n.acts, ['ai', 'retry'], '按鈕：去設定 AI、再試一次');
      }
      {
        const llm = mkFail(() => cl(429, JSON.stringify({ error: { message: 'Rate limit reached for requests', type: 'requests', code: 'rate_limit_exceeded' } })));
        const { D, r, n } = await failTick(llm);
        t.ok(r.fail.kind === 'rate' && !r.fail.hold && n.acts[0] === 'retry', '429 太頻繁：' + n.text);
        D.set(T0 + 40 * 6e4);
        await A.tick(D);
        t.eq(llm.calls.length, 2, '一時的問題：照原本的頻率再試（不會一直連續重試）');
      }
      {
        const llm = mkFail(() => new TypeError('Failed to fetch'));
        const { D, r, n } = await failTick(llm);
        t.ok(r.fail.kind === 'network' && /連不上這家服務商/.test(n.text), '網路問題：' + n.text);
        t.eq(n.acts, ['retry', 'ai'], '按鈕：再試一次、去設定 AI');
        llm.stream = mkLlm().stream;
        D.set(T0 + 5 * 6e4);
        const ok = await A.tick(D, { force: true });
        t.ok(!ok.fail && ok.ai >= 1 && A.home(D).model.notice === null, '再試一次寫成了：橫幅消失');
      }
      {
        // 送出後連線斷了（經過餘溫轉送服務，yw-relay.js 的 unconfirmed）：不確定有沒有送到，可能算過一次用量，所以不自動重送
        const llm = mkFail(() => Object.assign(new Error('無法確認服務商是否已收到這次請求，已停止自動重送。請先查看服務商用量。'), { ywRelay: 'unconfirmed' }));
        const { D, r, n } = await failTick(llm);
        t.ok(r.fail.kind === 'network' && r.fail.hold && /連線中斷，不確定服務商有沒有收到這次請求/.test(n.text) && !/模型名稱/.test(n.text), '送出後斷線：' + n.text);
        t.eq(n.acts, ['retry', 'ai'], '按鈕：再試一次、去設定 AI');
        D.set(T0 + 40 * 6e4);
        const r2 = await A.tick(D);
        t.ok(r2.why === 'held' && llm.calls.length === 1, '過了間隔，自動更新也不重送（' + r2.why + '）');
      }
      {
        const { r, n } = await failTick({ stream: () => new Promise(() => {}) }, { timeout: 30 });
        t.ok(r.fail && r.fail.kind === 'timeout' && /等太久沒有回應/.test(n.text), '等太久：' + n.text);
      }
      {
        const { r, n } = await failTick({ stream: async () => '好的，以下是貼文：今天天氣很好' });
        t.ok(r.fail && r.fail.kind === 'format' && n.acts.includes('retry'), '回覆不是要的格式：' + n.text);
      }
      {
        const { r, n } = await failTick(null);
        t.ok(r.why === 'no-model' && !r.fail && n && n.kind === 'no-model' && /設定好模型/.test(n.text), '沒有模型：' + (n && n.title));
        t.eq(n.acts, ['ai'], '按鈕：去設定 AI');
      }
      {
        const D = mkD({ llm: mkFail(() => new TypeError('Failed to fetch')) });
        A.setCfg(D.db, { freq: 'low' });
        A.write(D, { text: '今天去看了海', vis: 'public' });
        await A.tick(D, { force: true });
        D.set(T0 + 6e4); await A.tick(D, { force: true });
        const n = A.home(D).model.notice;
        t.ok(!n.acts.includes('retry') && /今天的 2 次生成都用過了/.test(n.text), '今天的次數用完：不放沒有用的「再試一次」，說明明天再試');
      }
      delete globalThis.YWErr;
      {
        const llm = mkFail(() => Object.assign(new Error('今天的「其他背景工作」額度（100 次）用完了，明天 0 點（台北時間）重置。'), { status: 402, ywCode: 'quota' }), official);
        const { r, n } = await failTick(llm);
        t.ok(r.fail.kind === 'quota' && r.fail.cat === '其他背景工作' && n.acts[0] === 'quota', '沒有載入共用分類時也分得出額度用完');
        const net = await failTick(mkFail(() => new TypeError('Load failed')));
        t.ok(net.r.fail.kind === 'network' && net.n.acts[0] === 'retry', '沒有載入共用分類時也分得出連不上');
      }
    } finally {
      if (prev === undefined) delete globalThis.YWErr; else globalThis.YWErr = prev;
    }
  }

  t.section('你的動作：發文、可見範圍、讚、收藏、留言、引用、刪除');
  {
    const D = mkD();
    A.sync(D);
    const p1 = A.write(D, { text: '只給自己看', vis: 'private' }).id;
    const p2 = A.write(D, { text: '給朋友看', vis: 'friends' }).id;
    A.follow(D, 'c_b', false);
    await A.tick(D);
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_reacts WHERE post = ?', p1), 0, '只給自己看：沒有任何帳號按讚');
    const lk = D.db.all('SELECT actor FROM an_reacts WHERE post = ?', p2).map((r) => r.actor);
    t.ok(!lk.includes('c_b'), '只給朋友看：你沒追蹤的帳號不會按讚（' + lk.join('、') + '）');
    const n = A.react(D, p2, 'fav', true);
    t.ok(n.faved && A.favs(D).length === 1, '收藏');
    const c = A.comment(D, p2, { text: '補充一下' });
    t.ok(c.id && A.post(D, p2).thread.length === 1, '留言');
    const qt = A.write(D, { text: '轉一下', quote: p2 });
    t.eq(A.post(D, qt.id).quote.text, '給朋友看', '引用帶出原文');
    const news = D.db.get("SELECT id FROM an_accounts WHERE id = 'news'");
    t.ok(news, '城市新聞帳號存在');
    t.ok(A.remove(D, p2).ok && !A.post(D, p2), '刪除自己的貼文');
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('px','c_a','post','別人的','ai','{}','public',?)", T0);
    t.ok(A.remove(D, 'px').error, '不能刪別人的貼文');
    t.eq(A.write(D, { text: '' }).error, '寫點什麼再發布', '空白不能發');
    const hurt = A.write(D, { text: '最近真的不想活了' });
    t.eq(hurt.crisis, 'self', '說到很難受：回報給畫面（畫面會給專線）');
    await A.tick(D);
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_reacts WHERE post = ?', hurt.id) + cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE post = ? AND gen = 'ai'", hurt.id), 0, '那則貼文不會被按讚，也不拿去給角色接話');
  }

  t.section('社交動態穩定分頁、權限與重送');
  {
    const D = mkD();
    A.sync(D);
    const put = (id, author, vis, time) => D.db.run(
      "INSERT INTO an_posts(id,author,kind,text,gen,basis,vis,created_at) VALUES(?,?,'post',?,'ai','{}',?,?)",
      id,author,id,vis,time);
    for (let i=0;i<53;i++) put('visible-'+i,'c_b','public',T0-2);
    for (let i=0;i<95;i++) put('hidden-'+i,'c_a','public',T0-1);
    A.block(D,'c_a','mute');
    A.follow(D,'c_b',true);
    const h=A.home(D,{tab:'follow'});
    t.eq(h.feed.length,20,'先篩選再取前二十則，略過九十五則未追蹤與靜音貼文');
    const got=h.feed.map(p=>p.id);
    let page=h;
    for(let i=0;page.more && i<5;i++) {
      page=A.feed(D,{tab:'follow',before:page.more,beforeId:page.moreId});
      got.push(...page.posts.map(p=>p.id));
    }
    t.eq(got.length,53,'跨三頁不漏同毫秒的貼文');
    t.ok(new Set(got).size===53 && got.every(id=>id.startsWith('visible-')),'每則可見貼文恰好讀取一次');
    t.ok(!page.more && !page.moreId,'最後一頁停在正確位置');
    t.eq(A.feed(D,{before:T0-2}).posts.length,0,'原有單一時間戳記游標仍採嚴格小於');
    put('private','c_b','private',T0);
    t.ok(A.react(D,'private','like',true).error && A.comment(D,'private',{text:'留言'}).error &&
      A.write(D,{text:'引用',quote:'private'}).error,'私有貼文不能被不可見的帳號引用、按讚、留言');
    const quote=A.write(D,{text:'本週展覽',quote:'visible-1'}).id;
    A.react(D,'visible-1','like',true);
    A.react(D,'visible-1','like',true);
    t.eq(cnt(D.db,"SELECT COUNT(*) n FROM an_log WHERE actor='me' AND act='like'"),1,'重送同一個讚只記一次活動');
    A.block(D,'c_b','block');
    t.ok(A.post(D,quote).quote.gone && A.feed(D,{}).posts.find(p=>p.id===quote).quote.gone,'封鎖後首頁及詳細頁都隱藏先前引用的原文');
    const input={text:'週末讀書會',title:'讀書會',event:true,operationId:'warmth_test_post_123'};
    const first=A.write(D,input), retry=A.write(D,input);
    t.ok(first.id && retry.duplicate && first.id===retry.id,'同一份草稿安全重試');
    t.eq(cnt(D.db,'SELECT COUNT(*) n FROM an_events WHERE ref=?',first.id),1,'重送不重複建立活動');
    t.eq(A.write(D,{...input,text:'其他內容'}).status,409,'相同操作編號的不同內容被拒絕');
  }

  t.section('跨入口的貼文權限、過期與非同步回應');
  {
    const D=mkD(); A.sync(D);
    const mine=A.write(D,{text:'只留在日記裡',vis:'private'}).id;
    const quote=A.write(D,{text:'日記的註解',vis:'public',quote:mine}).id;
    t.eq(A.post(D,quote).vis,'private','引用不能放寬可見範圍');
    t.ok(A.write(D,{text:'不要公開',vis:'private',event:true}).error,'不能把私密草稿逕自改成活動');
    t.ok(A.write(D,{text:'失效',quote:mine,event:true}).error,'公開活動不可夾帶私人引用');
    t.eq(A.events(D).length,0,'不留下失敗的活動');
    const input={text:'這則回覆只收一次',operationId:'1e00e3342a139af6'};
    const first=A.comment(D,mine,input);
    t.ok(first.id && A.comment(D,mine,input).duplicate && A.post(D,mine).thread.length===1,'相同留言重送只寫一次');
    t.eq(A.comment(D,mine,{...input,text:'其他文字'}).status,409,'修改過的內容不能沿用已確認的識別碼');
    const insert=(id,kind,vis,expiry=null)=>D.db.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,created_at,expires_at) VALUES(?,'c_a',?,?,'ai',?,?,?)",id,kind,id,vis,T0-1,expiry);
    insert('friends','post','friends');
    A.follow(D,'c_a',true);
    t.ok(A.post(D,'friends') && A.react(D,'friends','fav',true).faved,'互相追蹤時可見');
    A.follow(D,'c_a',false);
    t.ok(!A.post(D,'friends') && !A.favs(D).some(p=>p.id==='friends') && !A.feed(D,{}).posts.some(p=>p.id==='friends'),'取消追蹤後個人頁、收藏與首頁套用同一規則');
    t.ok(A.follow(D,'c_a',false).duplicate,'重複取消不重複寫入活動');
    insert('expires','story','public',T0+10);
    t.eq(A.stories(D)[0].items[0].expires,T0+10,'限時動態回傳實際有效期限');
    D.set(T0+10);
    t.ok(!A.post(D,'expires') && !A.stories(D).length && A.comment(D,'expires',{text:'回覆'}).error,'到期後直接網址和留言同樣失效');
    const ev=A.write(D,{text:'河畔寫生活動',event:true,vis:'public'});
    await A.tick(D);
    t.ok(A.events(D).some(e=>e.id===ev.event),'已發布活動可讀');
    A.remove(D,ev.id);
    t.ok(!A.events(D).some(e=>e.id===ev.event) && !A.feed(D,{}).posts.some(p=>p.event===ev.event)
      && !A.ctxFor(D.db,'c_a',D.now()).includes('河畔寫生活動'),'刪除活動後不再顯示新聞、活動與聊天資訊');
  }
  {
    const llm=mkLlm(), stream=llm.stream;
    const D=mkD({llm}); A.sync(D);
    const id=A.write(D,{text:'週末到山上散步',vis:'public'}).id;
    llm.stream=async req=>{const answer=await stream(req); A.remove(D,id); return answer;};
    await A.tick(D);
    t.ok(llm.calls.length && /週末到山上散步/.test(llm.calls[0].system),'確實有模型工作讀到這則貼文');
    t.eq(cnt(D.db,'SELECT COUNT(*) n FROM an_comments WHERE post=?',id),0,'貼文撤回後晚到的回應不寫入');
    const ctl=new AbortController();
    let stopped=false;
    const interrupted=mkD({llm:{stream(req){req.signal.addEventListener('abort',()=>{stopped=true;});ctl.abort();return new Promise(()=>{});}}});
    A.write(interrupted,{text:'公園裡的花',vis:'public'});
    const result=await A.tick(interrupted,{signal:ctl.signal,timeout:3000});
    t.ok(stopped && result.ai===0,'取消背景工作中止上游模型，沒有遲到的動態');
  }

  t.section('個人頁、社群討論共用分頁游標：45 則分三頁讀完，不重複、不漏；游標在後端驗證');
  {
    const D = mkD();
    A.sync(D);
    const cm = A.communities(D).find((c) => c.name === '攝影同好');
    t.ok(cm, '有攝影社群可以測');
    A.join(D, cm.id, true);
    // 一半的貼文擠在同一毫秒，另一半一分鐘一則：游標要靠 (時間, id) 才不會漏
    const ins = (id, author, at, community) => D.db.run("INSERT INTO an_posts(id,author,kind,text,community,gen,basis,vis,created_at) VALUES(?,?,'post',?,?,'ai','{}','public',?)", id, author, id, community || null, at);
    for (let i = 0; i < 45; i++) ins('cp' + String(i).padStart(2, '0'), i % 2 ? 'c_a' : 'official_xiatang', i < 22 ? T0 - 3600e3 : T0 - 3600e3 + (i - 21) * 6e4, cm.id);
    for (let i = 0; i < 45; i++) ins('pp' + String(i).padStart(2, '0'), 'c_b', i < 25 ? T0 - 7200e3 : T0 - 7200e3 - (i - 24) * 6e4, null);
    // 社群
    const c1 = A.community(D, cm.id);
    t.eq(c1.posts.length, 20, '社群第一頁 20 則');
    t.ok(c1.more && c1.moreId, '社群有 more／moreId 游標');
    const got = c1.posts.map((p) => p.id);
    let page = c1, pages = 1;
    // 讀第二頁之前，社群又來了兩則新討論（一則和第一頁最舊那則同一毫秒）
    ins('cnew1', 'c_a', D.now(), cm.id); ins('zz_same_ms', 'c_a', c1.more, cm.id);
    while (page.more && pages < 10) { page = A.feed(D, { community: cm.id, before: String(page.more), beforeId: page.moreId }); got.push(...page.posts.map((p) => p.id)); pages++; }
    t.eq(pages, 3, '社群 45 則三頁讀完（20＋20＋5）');
    const old = got.filter((id) => id.startsWith('cp'));
    t.ok(old.length === 45 && new Set(old).size === 45, '社群 45 則每則剛好一次：不重複、不漏');
    t.ok(!got.includes('cnew1'), '分頁途中進來的新討論不會插進更早的頁（重新打開才看得到）');
    t.ok(page.more === null && page.moreId === null, '最後一頁沒有游標');
    t.eq(A.community(D, cm.id).posts[0].id, 'cnew1', '重新打開社群：新的那則在最上面');
    // 個人頁
    const a1 = A.account(D, 'c_b');
    t.eq(a1.feed.length, 20, '個人頁第一頁 20 則');
    t.ok(a1.more && a1.moreId, '個人頁回傳 more／moreId（以前只給 20 則就沒了）');
    const pg = a1.feed.map((p) => p.id);
    let ap = a1, apn = 1;
    A.write(D, { text: '分頁途中我發了一則' });
    ins('pnew', 'c_b', D.now(), null);
    while (ap.more && apn < 10) { ap = A.feed(D, { author: 'c_b', before: ap.more, beforeId: ap.moreId }); pg.push(...ap.posts.map((p) => p.id)); apn++; }
    t.eq(apn, 3, '個人頁 45 則三頁讀完');
    t.ok(pg.length === 45 && new Set(pg).size === 45 && pg.every((id) => id.startsWith('pp')), '個人頁 45 則每則剛好一次，新貼文不混進舊的頁');
    A.block(D, 'c_b', 'mute');
    const muted = A.account(D, 'c_b');
    t.ok(muted.feed.length === 20 && muted.more, '靜音的帳號，個人頁照樣可以往下翻');
    A.block(D, 'c_b', 'block');
    const bl = A.account(D, 'c_b');
    t.ok(bl.feed.length === 0 && bl.more === null, '封鎖的帳號：沒有貼文也沒有游標');
    A.block(D, 'c_b', 'none');
    // 游標驗證
    const bad = (q, label) => { const r = A.feed(D, Object.assign({ author: 'c_b' }, q)); t.ok(r.status === 400 && r.error && r.posts.length === 0 && r.more === null, label); };
    bad({ before: 'abc', beforeId: 'pp10' }, '時間不是數字 → 400');
    bad({ before: '-5', beforeId: 'pp10' }, '負數時間 → 400');
    bad({ before: '1.5' }, '小數時間 → 400');
    bad({ before: '', beforeId: 'pp10' }, '只有 id 沒有時間 → 400');
    bad({ before: String(T0), beforeId: "pp10' OR 1=1 --" }, 'id 夾帶 SQL 字元 → 400');
    bad({ before: String(T0), beforeId: 'x'.repeat(81) }, 'id 太長 → 400');
    bad({ before: String(T0), beforeId: { a: 1 } }, 'id 不是字串 → 400');
    t.ok(!A.feed(D, { author: 'c_b', before: String(T0) }).error, '只有時間的舊游標照舊接受');
    t.eq(A.feed(D, { author: 'c_b', before: '', beforeId: '' }).posts[0].id, 'pnew', '沒有游標 → 第一頁');
    const cb = A.community(D, cm.id, { before: 'abc', beforeId: 'cp01' });
    t.ok(cb.status === 400 && cb.error, '社群頁的游標也驗證');
  }

  t.section('個人頁「最近」：加入／退出寫社群名字，取消追蹤是中文');
  {
    const D = mkD();
    A.sync(D);
    const cm = A.communities(D).find((c) => c.name === '攝影同好');
    A.join(D, cm.id, true); D.set(T0 + 1000);
    A.join(D, cm.id, false); D.set(T0 + 2000);
    A.follow(D, 'c_a', true); D.set(T0 + 3000);
    A.follow(D, 'c_a', false); D.set(T0 + 4000);
    A.write(D, { text: '社群裡的第一串', community: cm.id }); // 退出了，寫不進去
    A.join(D, cm.id, true); D.set(T0 + 5000);
    A.write(D, { text: '社群裡的第一串', community: cm.id }); D.set(T0 + 6000);
    D.db.run("INSERT INTO an_log(id,actor,act,target,note,created_at) VALUES('lg_gone','me','leave','cm_gone','',?)", T0 + 7000);
    D.db.run("INSERT INTO an_log(id,actor,act,target,note,created_at) VALUES('lg_odd','me','wave','c_a','',?)", T0 + 8000);
    const log = A.account(D, 'me').log;
    const by = (act) => log.filter((l) => l.act === act);
    t.ok(by('join').length === 2 && by('join').every((l) => l.target && l.target.kind === 'community' && l.target.name === '攝影同好'), '加入帶社群名字');
    t.ok(by('leave').some((l) => l.target && l.target.name === '攝影同好'), '退出帶社群名字');
    t.ok(by('leave').some((l) => !l.target && l.gone), '已經不在的社群標 gone，不冒充「加入 ANGEL.NET」');
    t.ok(by('post').some((l) => l.target && l.target.kind === 'community'), '在社群發文帶社群名字');
    t.ok(by('unfollow').length === 1 && by('unfollow')[0].target.name === '江嶼', '取消追蹤帶對象');
    const ch = A.account(D, 'c_a').log.find((l) => l.act === 'join');
    t.ok(ch && !ch.target && ch.note === '加入 ANGEL.NET', '角色剛建立帳號的「加入 ANGEL.NET」照舊');
    // 畫面上的文字（os/angel/an-people.js 的 ACT 和 logText）
    const vm = require('vm'), fs = require('fs');
    const src = fs.readFileSync(path.join(t.root, 'os/angel/an-people.js'), 'utf8');
    const m = src.match(/  var ACT = \{[\s\S]*?\n  \}\n/);
    t.ok(m, '找到 ACT 和 logText');
    const ctx = {}; vm.runInNewContext(m[0] + 'this.ACT = ACT; this.logText = logText;', ctx);
    t.eq(ctx.ACT.unfollow, '取消追蹤', 'unfollow 有中文標籤');
    const lines = log.map(ctx.logText).concat([ctx.logText(ch)]);
    t.ok(lines.includes('加入社群「攝影同好」') && lines.includes('退出社群「攝影同好」'), '加入／退出顯示「加入社群「攝影同好」」「退出社群「攝影同好」」');
    t.ok(lines.includes('取消追蹤 江嶼'), '取消追蹤顯示「取消追蹤 江嶼」');
    t.ok(lines.some((x) => /^在社群「攝影同好」發了動態：社群裡的第一串/.test(x)), '在社群發文顯示社群名字');
    t.ok(lines.includes('退出了一個社群（這個社群已經不在了）'), '社群已經不在：照實說');
    t.ok(lines.includes('加入 ANGEL.NET'), '角色建立帳號那一列照舊');
    t.ok(lines.every((x) => !/[A-Za-z]/.test(x.replace(/ANGEL\.NET/g, ''))), '沒有英文代號（' + lines.join('／') + '）');
    t.ok(lines.every((x) => !/[他她]/.test(x)), '沒有他／她');
    const set = fs.readFileSync(path.join(t.root, 'os/angel/an-settings.js'), 'utf8').match(/sw\('ctx'[^\n]*/)[0];
    t.ok(!/你的公開貼文|他參加/.test(set) && /TA 自己最近發的貼文/.test(set), '設定頁「讓角色在聊天時知道」的說明和 ctxFor 一致');
  }

  t.section('封鎖與靜音');
  {
    const D = mkD();
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('pa','c_a','post','江嶼的貼文','ai','{}','public',?)", T0 - 10);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('pb','c_b','post','沈霖的貼文','ai','{}','public',?)", T0 - 20);
    A.block(D, 'c_a', 'mute');
    t.ok(!A.feed(D, {}).posts.some((p) => p.id === 'pa') && A.account(D, 'c_a').feed.some((p) => p.id === 'pa'), '靜音：動態牆看不到，個人頁還看得到');
    A.block(D, 'c_b', 'block');
    t.ok(!A.feed(D, {}).posts.some((p) => p.id === 'pb') && !A.post(D, 'pb'), '封鎖：哪裡都看不到');
    const mp = A.write(D, { text: '測試封鎖' }).id;
    await A.tick(D);
    t.ok(!D.db.get("SELECT 1 x FROM an_reacts WHERE post = ? AND actor = 'c_b'", mp), '被封鎖的帳號不會對你的貼文按讚');
    t.ok(A.follow(D, 'c_b', true).error, '封鎖中不能追蹤');
    A.block(D, 'c_b', 'none');
    t.ok(A.post(D, 'pb'), '解除封鎖');
    t.eq(A.block(D, 'me', 'block'), null, '不能封鎖自己');
  }

  t.section('公共事件會傳開：新聞、角色回應、聊天裡知道');
  {
    const llm = mkLlm((s, w, k, i) => `${w}說第${i}格：${['想參加，我負責帶相機', '晚上要練團，結束了過去看看', '這次的光很漂亮', '大家都平安就好'][(i + k) % 4]}`);
    const D = mkD({ llm });
    const ev = A.write(D, { text: '週六晚上在海堤辦小型放映會', event: true, title: '海堤放映會' });
    t.ok(ev.event, '你發起活動');
    await A.tick(D);
    const news = D.db.get("SELECT * FROM an_posts WHERE kind = 'news' AND event = ?", ev.event);
    t.ok(news && /海堤放映會/.test(news.text), '城市新聞播出你的活動');
    const re = D.db.all("SELECT author FROM an_comments WHERE post = ? AND gen = 'ai'", news.id).map((r) => r.author);
    t.ok(re.length >= 1 && re.every((x) => ['c_a', 'c_b'].includes(x)), '你的角色在新聞下回應（' + re.join('、') + '）');
    const ctx = A.ctxFor(D.db, 'c_a', D.now());
    t.ok(/海堤放映會/.test(ctx), '聊天時角色知道這件事：' + ctx.replace(/\n/g, ' / '));
    t.ok(ctx.length < 260, '只佔一小段（' + ctx.length + ' 字）');
    A.setCfg(D.db, { ctx: false });
    t.eq(A.ctxFor(D.db, 'c_a', D.now()), '', '關掉「讓角色在聊天裡知道」就不帶');
    t.eq(A.ctxFor(mkDb(), 'c_a', D.now()), '', '沒用過 ANGEL.NET 的資料庫：什麼都不帶、不會出錯');
  }

  t.section('我的空間：簡介、帳號名稱、興趣、封面、主題色存在 an:space；舊版資料只有按了才帶入；簡介不進提示詞');
  {
    const D = mkD();
    A.sync(D);
    const def = A._.handleOf('me');
    let sp = A.space(D.db);
    t.eq([sp.bio, sp.handle, sp.interests, sp.cover, sp.accent, sp.rev], ['', '', [], { kind: 'auto' }, -1, 0], '沒寫過：讀取時補預設值');
    t.eq(D.db.getSetting('an:space', null), null, '只讀不寫：沒有存任何東西');
    t.eq(A.spaceView(D).legacy, null, '沒有舊版資料：不出「從舊版帶入」');
    // 驗證
    const bad = (p, why) => { const r = A.setSpace(D, Object.assign({ rev: A.space(D.db).rev }, p)); t.ok(r.error && r.status >= 400, why + '：' + (r.error || '沒有擋')); return r; };
    bad({ bio: '字'.repeat(81) }, '簡介超過 80 字');
    bad({ handle: 'ab' }, '帳號名稱太短');
    bad({ handle: '中文名字' }, '帳號名稱不能用中文');
    t.eq(bad({ handle: 'xiatang' }, '帳號名稱和角色撞名').status, 409, '撞名回 409');
    bad({ interests: ['一', '二', '三', '四', '五', '六', '七'] }, '興趣超過 6 個');
    bad({ interests: '這個興趣的名字實在太長了' }, '興趣超過 10 字');
    bad({ cover: { kind: 'image', url: 'https://example.com/a.jpg' } }, '封面不是你上傳的照片');
    bad({ cover: { kind: 'color', i: 9 } }, '沒有這種純色');
    bad({ accent: 7 }, '沒有這種主題色');
    t.eq(A.setSpace(D, { rev: 5, bio: '舊頁面' }).status, 409, 'rev 不對（別處改過）回 409，不蓋掉');
    t.eq(A.setSpace(D, { bio: '沒帶 rev' }).status, 409, '沒帶 rev 也不寫');
    t.eq(D.db.getSetting('an:space', null), null, '被擋下的都沒有寫入');
    // 存檔
    let r = A.setSpace(D, { rev: 0, bio: '  喜歡夜裡  散步\n的人  ', handle: '@XiaoYu', interests: '攝影、爵士樂 photo', cover: { kind: 'color', i: 1 }, accent: 2 });
    t.ok(!r.error, '存檔成功');
    sp = A.space(D.db);
    t.eq([sp.bio, sp.handle, sp.interests, sp.cover, sp.accent, sp.rev], ['喜歡夜裡 散步 的人', 'xiaoyu', ['攝影', '爵士樂', 'photo'], { kind: 'color', i: 1 }, 2, 1], '存下簡介、帳號名稱（小寫、去掉 @）、興趣、封面、主題色，rev 加一');
    let me = A.account(D, 'me');
    t.eq([me.handle, me.bio, me.interests], ['@xiaoyu', '喜歡夜裡 散步 的人', ['攝影', '爵士樂', 'photo']], '個人頁馬上換成新的（興趣是你寫的字，不換成主題名）');
    t.eq(A.spaceView(D, 'identity'), { account: { name: me.name, handle: me.handle } }, '「我的」摘要只回自己的名字和帳號，不含個人主頁私密欄位');
    A.write(D, { text: '今天的晚霞' });
    {
      const full = A.spaceView(D), label = full.account;
      t.eq(A.spaceView(D, 'card'), {
        account: { name: label.name, handle: label.handle, posts: label.posts },
        space: full.space, palettes: full.palettes, limits: full.limits
      }, '編輯名片保留版本、數量、主題與長度限制，不帶近期互動或其他人的資料');
    }
    t.eq(A.feed(D, { author: 'me' }).posts[0].author.handle, '@xiaoyu', '你的貼文也寫新的帳號名稱');
    A.sync(D); A.sync(D);
    me = A.account(D, 'me');
    t.eq([me.handle, me.bio, me.interests.length], ['@xiaoyu', '喜歡夜裡 散步 的人', 3], '整理帳號（sync）不會再把簡介、興趣、帳號名稱清掉');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_members WHERE account = 'me'"), 0, '你寫 photo 不會被自動拉進攝影社群');
    t.eq(A.setSpace(D, { rev: 1, handle: 'xiaoyu' }).error, undefined, '換成自己原本的名字不算撞名');
    r = A.setSpace(D, { rev: 2, cover: { kind: 'image', url: '/uploads/cover_1.jpg' }, accent: -1 });
    t.eq([A.space(D.db).cover, A.space(D.db).accent], [{ kind: 'image', url: '/uploads/cover_1.jpg' }, -1], '封面換成上傳的照片、主題色跟著主題');
    A.setSpace(D, { rev: 3, cover: { kind: 'color', i: 0 } });
    t.eq([A.space(D.db).cover.kind, A.space(D.db).photo], ['color', '/uploads/cover_1.jpg'], '換成純色後記得上次的照片（可以點回來）');
    t.eq(A.setSpace(D, { rev: 4, bio: '最近不想活了' }).crisis, 'self', '簡介寫到很難受：回 crisis（路由附專線）');
    A.setSpace(D, { rev: 5, bio: '喜歡夜裡散步的人XYZ' });
    // 簡介不進提示詞
    const llm = mkLlm();
    const D2 = mkD({ db: D.db, llm, now: T0 + 3 * 3600e3 });
    D2.id = (p) => p + Math.random().toString(36).slice(2, 8);
    A.setCfg(D.db, { freq: 'high' });
    await A.tick(D2, { sync: true });
    t.ok(llm.calls.length > 0, '有呼叫模型（才測得到提示詞）');
    t.ok(llm.calls.every((c) => !JSON.stringify(c).includes('喜歡夜裡散步的人XYZ')), '你的簡介不在任何提示詞裡');
    const acc = new Map(D.db.all('SELECT * FROM an_accounts').map((a) => [a.id, a]));
    const sys = A._.promptFor(acc, [{ id: 's1', desc: '測試', who: ['c_a'], max: 40 }, { id: 's2', desc: '測試', who: ['me'], max: 40 }], D.me());
    t.ok(!sys.includes('XYZ') && !/- 小雨（你）/.test(sys), 'promptFor 不列你的帳號和簡介');
    // 匯出、只回滾我的空間
    t.eq(A.exportAll(D.db).space.handle, 'xiaoyu', '匯出帶 an:space');
    const rb = A.rollbackSpace(D.db);
    t.eq(rb.handle, def, '回滾我的空間');
    t.eq(D.db.getSetting('an:space', null), null, 'an:space 刪掉了');
    me = A.account(D, 'me');
    t.eq([me.handle, me.bio, me.interests], ['@' + def, '', []], '回滾後帳號名稱還原成 handleOf(me)、簡介和興趣清空');
    A.sync(D);
    t.eq(A.account(D, 'me').handle, '@' + def, '回滾後再整理帳號也是原本的名字');
    A.setSpace(D, { rev: 0, bio: '再寫一次' });
    A.rollback(D.db);
    t.eq(D.db.getSetting('an:space', null), null, '整個 ANGEL.NET 回滾也刪 an:space');
  }

  t.section('我的空間：從舊版 ANGEL.NET 帶入，不自動覆蓋');
  {
    let legacy = { name: '小雨', handle: 'rainy', bio: '舊版寫的自我介紹', colors: ['#000000', '#ffffff'] };
    const D = mkD();
    D.legacy = () => legacy;
    A.sync(D); await A.tick(D, { sync: true }); A.space(D.db);
    const def = A._.handleOf('me');
    let v = A.spaceView(D);
    t.eq(v.legacy, { handle: 'rainy', bio: '舊版寫的自我介紹', handleTaken: false }, '舊版有帳號名稱和簡介、這裡還空著 → 給「從舊版帶入」');
    t.eq(D.db.getSetting('an:space', null), null, '讀取、整理帳號、tick 都沒有自動寫入');
    t.eq([v.account.handle, v.account.bio], ['@' + def, ''], '帳號名稱和簡介還是原本的（不自動覆蓋）');
    t.eq(A.importLegacy(D, { rev: 3 }).status, 409, '帶入也要 rev 對');
    let r = A.importLegacy(D, { rev: 0 });
    t.ok(!r.error && r.imported.handle && r.imported.bio && !r.skipped, '按了「帶入」：帳號名稱和簡介都帶入');
    v = A.spaceView(D);
    t.eq([v.account.handle, v.account.bio, v.space.legacy, v.legacy], ['@rainy', '舊版寫的自我介紹', 'done', null], '帶入後 handle 正確，之後不再問');
    t.eq(legacy.handle, 'rainy', '舊版的資料沒有被動');
    A.sync(D);
    t.eq(A.account(D, 'me').handle, '@rainy', '整理帳號後還是帶入的名字');
    t.eq(A.importLegacy(D, { rev: 1 }).status, 409, '已經有了：再帶一次回 409，不蓋掉');
    A.rollbackSpace(D.db);
    t.eq(A.account(D, 'me').handle, '@' + def, '回滾後 handle 還原');
    t.ok(A.spaceView(D).legacy, '回滾後又會問一次（只是問，不寫）');

    // 自己寫過簡介：舊版不出現、不能帶
    A.setSpace(D, { rev: 0, bio: '我自己寫的' });
    t.eq(A.spaceView(D).legacy, null, '你已經寫了簡介：不再問');
    t.eq(A.importLegacy(D, { rev: 1 }).status, 409, '硬帶也不行（409）');
    t.eq(A.space(D.db).bio, '我自己寫的', '你寫的簡介沒有被舊版蓋掉');
    A.rollbackSpace(D.db);

    // 舊版帳號名稱已經有角色在用：只帶簡介，照實說
    legacy = { handle: 'xiatang', bio: '舊版簡介' };
    t.eq(A.spaceView(D).legacy.handleTaken, true, '先說舊版帳號名稱已經有人用');
    r = A.importLegacy(D, { rev: 0 });
    t.ok(r.skipped && /xiatang/.test(r.skipped.why) && r.imported.bio && !r.imported.handle, '撞名：只帶簡介，說明帳號名稱沒帶');
    t.eq(A.account(D, 'me').handle, '@' + def, '帳號名稱維持原本的');
    A.rollbackSpace(D.db);

    // 「不用了」
    legacy = { handle: 'me', bio: '' };
    t.eq(A.spaceView(D).legacy, null, '舊版只有預設的 me（不合格）、沒有簡介：沒有東西可以帶');
    legacy = { bio: '只有簡介' };
    t.ok(A.spaceView(D).legacy, '只有簡介也會問');
    A.setSpace(D, { rev: 0, legacy: 'skip' });
    t.eq(A.spaceView(D).legacy, null, '按「不用了」之後不再問');
    t.eq(A.space(D.db).bio, '', '「不用了」不寫任何資料');
  }

  t.section('我的空間：置頂最多 3 則（超過被拒，不擠掉舊的）；刪掉的照實說；區塊順序和開關存在 an:space');
  {
    const D = mkD();
    A.sync(D);
    const p = [1, 2, 3, 4, 5].map((i) => A.write(D, { text: '我的第 ' + i + ' 則', vis: i === 5 ? 'private' : 'public' }).id);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('px','c_a','post','別人的','ai','{}','public',?)", T0);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, expires_at, created_at) VALUES('pst','me','story','我的限時動態','user','{}','public',?,?)", T0 + 864e5, T0);
    let sp = A.space(D.db);
    t.eq([sp.pins, sp.blocks.map((b) => b.id + ':' + b.on)], [[], ['works:true', 'favs:true', 'comms:true', 'events:true', 'recent:true']], '沒寫過：沒有置頂，五個區塊照預設順序都開著');
    t.eq(A.spaceView(D).pinned, [], '沒有置頂');
    let r = A.pinPost(D, { post: p[0] });
    t.ok(r.pinned && !r.error, '置頂第 1 則');
    A.pinPost(D, { post: p[1] }); A.pinPost(D, { post: p[2] });
    t.eq(A.space(D.db).pins, [p[2], p[1], p[0]], '置頂 3 則：新置頂的排前面');
    const rev = A.space(D.db).rev;
    r = A.pinPost(D, { post: p[3] });
    t.ok(r.status === 409 && /最多置頂 3 則/.test(r.error), '第 4 則被拒（409），說明要先取消一則：' + r.error);
    t.eq([A.space(D.db).pins, A.space(D.db).rev], [[p[2], p[1], p[0]], rev], '被拒時清單和 rev 都沒動（不擠掉舊的）');
    r = A.setSpace(D, { rev, pins: [p[0], p[1], p[2], p[3]] });
    t.ok(r.status === 400 && r.field === 'pins' && /最多置頂 3 則（現在選了 4 則）/.test(r.error), '整份清單超過 3 則也被拒（400），不默默截掉：' + r.error);
    t.eq(A.space(D.db).rev, rev, '沒有寫入');
    t.eq(A.setSpace(D, { rev, pins: ['px'] }).status, 403, '別人的貼文不能置頂');
    t.eq(A.pinPost(D, { post: 'px' }).status, 403, '從「⋯」置頂別人的貼文也不行');
    t.eq(A.setSpace(D, { rev, pins: ['pst'] }).status, 400, '限時動態不能置頂');
    t.eq(A.setSpace(D, { rev, pins: ['nope'] }).status, 404, '不存在的貼文不能置頂');
    t.eq(A.setSpace(D, { rev, pins: 'abc' }).status, 400, '格式不對');
    t.eq(A.pinPost(D, { post: p[0], rev: rev + 9 }).status, 409, '帶了 rev 就要對');
    t.ok(A.pinPost(D, { post: p[0] }).duplicate && A.space(D.db).rev === rev, '已經置頂的再按一次：不重寫');
    const mine = A.feed(D, { author: 'me' }).posts;
    t.eq(mine.filter((x) => x.pinned).map((x) => x.id).sort(), [p[0], p[1], p[2]].sort(), '貼文帶 pinned（「⋯」顯示「取消置頂」）');
    t.ok(mine.every((x) => x.mine && typeof x.pinned === 'boolean') && A.post(D, 'px').pinned === undefined, '只有你的貼文才有 pinned');
    // 刪掉一則置頂的貼文：畫面不顯示、說有幾則，清單本身不默默改
    A.remove(D, p[1]);
    let v = A.spaceView(D);
    t.eq([v.pinned.map((x) => x.id), v.pinsGone], [[p[2], p[0]], 1], '刪掉的不顯示，回 pinsGone 讓畫面說明');
    t.eq(A.space(D.db).pins.length, 3, '讀取不改清單（不默默清）');
    t.ok(v.pinned.every((x) => x.pinned && x.author.id === 'me'), '置頂的貼文用同一套貼文資料');
    r = A.pinPost(D, { post: p[4] });
    t.ok(r.pinned && r.dropped === 1, '再置頂一則：已刪除的那則一起拿掉，回 dropped 照實說');
    t.eq(A.space(D.db).pins, [p[4], p[2], p[0]], '只有自己看得到的貼文也能置頂（在你自己的空間）');
    A.pinPost(D, { post: p[4], on: false });
    t.eq(A.space(D.db).pins, [p[2], p[0]], '取消置頂');
    A.remove(D, p[0]);
    v = A.spaceView(D);
    r = A.setSpace(D, { rev: v.space.rev, pins: v.pinned.map((x) => x.id) });
    t.ok(!r.error && A.space(D.db).pins.length === 1 && A.spaceView(D).pinsGone === 0, '「從置頂拿掉」：照畫面上看得到的存回去');
    // 區塊
    sp = A.space(D.db);
    const want = [{ id: 'works', on: true }, { id: 'recent', on: true }, { id: 'favs', on: false }, { id: 'events', on: true }, { id: 'comms', on: true }];
    t.ok(!A.setSpace(D, { rev: sp.rev, blocks: want }).error, '存區塊順序和開關');
    t.eq(A.space(D.db).blocks, want, '讀回來一樣');
    sp = A.space(D.db);
    const badB = (blocks, why) => t.eq(A.setSpace(D, { rev: sp.rev, blocks }).status, 400, why);
    badB(want.slice(0, 4), '少一個區塊被拒');
    badB(want.concat([{ id: 'favs', on: true }]), '重複的區塊被拒');
    badB([{ id: 'zzz', on: true }].concat(want.slice(1)), '不認得的區塊被拒');
    badB(want.map((b) => ({ id: b.id, on: 1 })), 'on 不是 true／false 被拒');
    t.eq(A.space(D.db).blocks, want, '被拒時沒有改');
    A.setSpace(D, { rev: sp.rev, bio: '只改簡介' });
    t.eq([A.space(D.db).blocks, A.space(D.db).pins.length], [want, 1], '改簡介不會動到置頂和區塊');
    A.sync(D);
    t.eq(A.space(D.db).pins.length, 1, '整理帳號（sync）不動置頂');
    t.ok(Array.isArray(A.exportAll(D.db).space.pins) && A.exportAll(D.db).space.blocks.length === 5, '匯出帶置頂和區塊');
    // 讀取補預設：舊版存的（沒有 pins／blocks）、壞掉的
    const raw = D.db.getSetting('an:space', {});
    D.db.setSetting('an:space', Object.assign({}, raw, { pins: ['ok_1', 5, 'ok_1', '<x>', 'a', 'b', 'c'], blocks: [{ id: 'comms', on: false }, { id: 'zzz' }] }));
    sp = A.space(D.db);
    t.eq([sp.pins, sp.blocks], [['ok_1', 'a', 'b'], [{ id: 'comms', on: false }, { id: 'works', on: true }, { id: 'favs', on: true }, { id: 'events', on: true }, { id: 'recent', on: true }]], '壞掉的欄位讀取時整理（沒寫過的區塊補在最後、開著）');
    A.rollbackSpace(D.db);
    t.eq([D.db.getSetting('an:space', null), A.space(D.db).pins], [null, []], '回滾我的空間：置頂、區塊一起拿掉（貼文本身都還在）');
    t.ok(cnt(D.db, "SELECT COUNT(*) n FROM an_posts WHERE author = 'me'") >= 5, '貼文沒有被回滾刪掉');
  }

  t.section('我的空間：作品集只記代號、順序和誰看得到；最多 12 件；預設只有自己；預覽照同一套 visFor；不進提示詞');
  {
    const D = mkD();
    A.sync(D); A.follow(D, 'c_b', false);
    let sp = A.space(D.db);
    t.eq([sp.works, A.spaceView(D).limits.works], [{ vis: 'private', items: [] }, 12], '沒寫過：空的、只有自己');
    const items = [{ k: 'photo', id: 'p1' }, { k: 'paint', id: 'w1' }, { k: 'note', id: 'n1' }, { k: 'app', id: 'app1' }];
    t.ok(!A.setSpace(D, { rev: sp.rev, works: { items } }).error, '存四種');
    t.eq(A.space(D.db).works, { vis: 'private', items }, '順序照存、範圍還是只有自己');
    const pv = (as) => A.spacePreview(D, { as }).works;
    t.eq([pv('public'), pv('friends')], [{ on: true, vis: 'private', items: [], hidden: 4 }, { on: true, vis: 'private', items: [], hidden: 4 }], '只有自己：訪客、熟人都拿不到代號，只說 4 件');
    sp = A.space(D.db);
    A.setSpace(D, { rev: sp.rev, works: { vis: 'friends' } });
    t.eq([A.space(D.db).works.items.length, pv('public').items.length, pv('friends').items.length, pv('c_a').items.length, pv('c_b').items.length], [4, 0, 4, 4, 0], '熟人：互相追蹤的看得到，其他看不到；只改範圍不動作品');
    A.block(D, 'c_a', 'block');
    t.eq(pv('c_a').items, [], '封鎖的看不到');
    A.block(D, 'c_a', 'none');
    sp = A.space(D.db);
    A.setSpace(D, { rev: sp.rev, blocks: sp.blocks.map((b) => ({ id: b.id, on: b.id !== 'works' })) });
    t.eq([pv('friends').on, pv('friends').items, A.space(D.db).works.items.length], [false, [], 4], '關掉區塊：預覽不給，作品還在');
    sp = A.space(D.db);
    const bad = (works, why) => t.eq(A.setSpace(D, { rev: sp.rev, works }).status, 400, why);
    bad({ items: Array.from({ length: 13 }, (_, i) => ({ k: 'photo', id: 'x' + i })) }, '13 件被拒');
    bad({ items: [items[0], items[0]] }, '重複被拒');
    bad({ items: [{ k: 'chat', id: 'x' }] }, '不認得的種類被拒');
    bad({ items: [{ k: 'photo', id: '<img>' }] }, '代號格式不對被拒');
    bad({ vis: 'all' }, '不認得的範圍被拒');
    bad([], '格式不對被拒');
    t.eq(A.setSpace(D, { rev: sp.rev - 1, works: { items: [] } }).status, 409, '別處改過：409');
    A.setSpace(D, { rev: sp.rev, bio: '改簡介' });
    t.eq(A.space(D.db).works.items, items, '改別的欄位不動作品集');
    t.ok(!JSON.stringify(A.ctxFor(D, 'c_a') || '').includes('app1'), '和角色聊天時不帶作品集');
    t.eq(A.exportAll(D.db).space.works.items.length, 4, '匯出帶得到');
    A.rollbackSpace(D.db);
    t.eq(A.space(D.db).works.items, [], '回滾一起清掉');
  }

  t.section('我的空間：最近互動只列 AI 帳號真的按讚和留言；沒有紀錄就是空的；收藏、社群、活動區塊');
  {
    const D = mkD();
    A.sync(D);
    let v = A.spaceView(D);
    t.eq([v.recent.items, v.recent.paused, v.favs.total, v.comms, v.events], [[], false, 0, [], []], '新的：每個區塊都是空的，不補任何東西');
    const a = A.write(D, { text: '傍晚的河堤' }).id, b = A.write(D, { text: '新買的底片' }).id, gone = A.write(D, { text: '會刪掉的' }).id;
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('px','c_b','post','別人的','ai','{}','public',?)", T0);
    const R = (post, actor, kind, why, at) => D.db.run('INSERT INTO an_reacts(post, actor, kind, why, created_at) VALUES(?,?,?,?,?)', post, actor, kind, why, at);
    const C = (id, post, author, text, gen, at, del) => D.db.run('INSERT INTO an_comments(id, post, author, text, gen, deleted, created_at) VALUES(?,?,?,?,?,?,?)', id, post, author, text, gen, del ? 1 : 0, at);
    R(a, 'c_a', 'like', '熟悉度 80', T0 + 10);
    C('cm1', b, 'c_b', '這卷底片顏色很好', 'ai', T0 + 20);
    R(a, 'me', 'like', '', T0 + 30);            // 你自己按的：不算
    R(a, 'c_b', 'fav', '', T0 + 31);            // 收藏不是「按讚」：不列
    R('px', 'official_xiatang', 'like', '熟悉度 50', T0 + 40);   // 別人的貼文：不列
    C('cm2', a, 'me', '我自己的留言', 'user', T0 + 50);           // 你自己的留言：不列
    C('cm3', a, 'npc:lin', '刪掉的留言', 'ai', T0 + 60, true);    // 刪掉的：不列
    R(gone, 'npc:lin', 'like', '熟悉度 40', T0 + 70);
    A.remove(D, gone);                           // 貼文刪了：不列
    v = A.spaceView(D);
    t.eq(v.recent.items.map((x) => [x.kind, x.who.id, x.post.id]), [['comment', 'c_b', b], ['like', 'c_a', a]], '只列 AI 帳號對你貼文真的按的讚、寫的留言（新的在前）');
    t.ok(v.recent.items.every((x) => x.genLabel === 'AI 生成' && x.who.ai), '每一列都標「AI 生成」、帳號標 AI');
    t.eq([v.recent.items[1].why, v.recent.items[0].text, v.recent.items[0].post.text], ['熟悉度 80', '這卷底片顏色很好', '新買的底片'], '按讚附真的理由；留言附原文和是哪一則');
    A.block(D, 'c_b', 'block');
    t.eq(A.spaceView(D).recent.items.map((x) => x.who.id), ['c_a'], '封鎖的帳號不列');
    A.block(D, 'c_b', 'none');
    // 真的跑一次 tick：列出來的每一筆都對得上資料庫裡真的那一列
    const llm = mkLlm();
    const D2 = mkD({ db: D.db, llm, now: T0 + 3 * 3600e3 });
    D2.id = (pfx) => pfx + Math.random().toString(36).slice(2, 8);
    A.setCfg(D.db, { freq: 'high' });
    A.follow(D, 'c_a', true); A.follow(D, 'c_b', true);
    A.write(D2, { text: '今天拍到很好的晚霞' });
    await A.tick(D2, { sync: true, force: true });
    v = A.spaceView(D2);
    const truth = cnt(D.db, "SELECT COUNT(*) n FROM an_reacts r JOIN an_posts p ON p.id = r.post WHERE p.author = 'me' AND p.deleted = 0 AND r.kind = 'like' AND r.actor <> 'me'") +
      cnt(D.db, "SELECT COUNT(*) n FROM an_comments c JOIN an_posts p ON p.id = c.post WHERE p.author = 'me' AND p.deleted = 0 AND c.deleted = 0 AND c.author <> 'me'");
    t.eq(v.recent.items.length, Math.min(truth, v.recent.max), '筆數和資料庫一致（最多 ' + v.recent.max + ' 筆）：' + truth);
    t.ok(truth > 2, 'tick 真的有角色來按讚或留言（不是只有測試自己寫的兩筆）：' + truth);
    t.ok(v.recent.items.every((x) => x.kind === 'like'
      ? D.db.get("SELECT 1 x FROM an_reacts WHERE post = ? AND actor = ? AND kind = 'like'", x.post.id, x.who.id)
      : D.db.get("SELECT 1 x FROM an_comments WHERE id = ? AND author = ? AND post = ? AND gen = 'ai'", x.id, x.who.id, x.post.id)), '每一筆都是資料庫裡真的那一列');
    A.setCfg(D.db, { freq: 'off' });
    t.eq(A.spaceView(D).recent.paused, true, '生成暫停：畫面照實說為什麼沒有新的');
    // 收藏、社群、活動
    A.react(D, 'px', 'fav', true);
    const ev = A.write(D, { text: '週六一起去河堤拍照', event: true, title: '河堤拍照', vis: 'public' });
    A.join(D, 'cm_photo', true);
    v = A.spaceView(D);
    t.eq([v.favs.total, v.favs.items[0].id], [1, 'px'], '我的收藏：你收藏的貼文');
    t.ok(v.comms.length === 1 && v.comms[0].id === 'cm_photo', '我加入的社群');
    t.ok(v.events[0] && v.events[0].title === '河堤拍照' && v.events[0].post === ev.id && v.events[0].srcLabel === '你發起的活動', '我的活動：你發起的，連到那則貼文');
    A.remove(D, ev.id);
    t.eq(A.spaceView(D).events.length, 0, '活動那則刪了：不再列');
  }

  t.section('誰看得到（N6）：只有一套規則 allows()；你看到的、訪客預覽、角色按讚留言、聊天近況都照它');
  {
    const D = mkD();
    A.sync(D);
    const ids = (l) => l.map((p) => p.id);
    // 你和 c_a、c_b 互相追蹤（sync 依關係建立）；你追蹤夏棠、夏棠沒追蹤你；林叔和你互相追蹤（直接寫關係）；封鎖 c_b
    A.follow(D, 'official_xiatang', true);
    D.db.run("INSERT OR REPLACE INTO an_ties(a,b,follow,fam,updated_at) VALUES('me','npc:lin',1,0.5,?),('npc:lin','me',1,0.5,?)", T0, T0);
    let k = 0;
    for (const au of ['c_a', 'c_b', 'official_xiatang', 'npc:lin']) for (const v of A.VIS_ALL) D.db.run("INSERT INTO an_posts(id,author,kind,text,gen,basis,vis,created_at) VALUES(?,?,'post',?,'ai','{}',?,?)", 'm' + (++k), au, au + v, v, T0 - k);
    A.block(D, 'c_b', 'block');
    const others = D.db.all("SELECT * FROM an_posts WHERE author <> 'me'");
    let same = true;
    for (const au of ['c_a', 'c_b', 'official_xiatang', 'npc:lin']) {
      const sql = ids(A.feed(D, { author: au, limit: 40 }).posts).sort();
      const rule = others.filter((p) => p.author === au && A.seenBy(D.db, p, 'me', D.now())).map((p) => p.id).sort();
      if (JSON.stringify(sql) !== JSON.stringify(rule)) { same = false; t.ok(false, au + '：SQL ' + sql + ' ≠ 規則 ' + rule); }
    }
    t.ok(same, '你看到的（feed 的 SQL）和 seenBy(你) 逐則相同：公開都看得到、熟人只看互相追蹤的、只有自己的看不到、封鎖的一則都沒有');
    t.eq(A.visFor(D.db, 'npc:lin', 'me'), ['public', 'friends'], '互相追蹤的角色：看得到你的公開、熟人');
    t.eq(A.visFor(D.db, 'official_xiatang', 'me'), ['public'], '你追蹤、對方沒追蹤：只看得到公開');
    t.eq(A.visFor(D.db, 'c_b', 'me'), [], '你封鎖的帳號：一種都看不到');
    t.eq([A.visFor(D.db, 'public', 'me'), A.visFor(D.db, 'friends', 'me'), A.visFor(D.db, 'me', 'me')], [['public'], ['public', 'friends'], ['public', 'friends', 'private']], '公開訪客、熟人、你自己');
    t.ok(!A.seenBy(D.db, { vis: 'public', author: 'me', kind: 'post', deleted: 1 }, 'public', D.now()) && !A.seenBy(D.db, { vis: 'public', author: 'c_a', kind: 'story', expires_at: D.now() - 1 }, 'public', D.now()), '刪掉的、過期的限時動態誰都看不到');
  }
  {
    const D = mkD();
    A.sync(D);
    const ids = (l) => l.map((p) => p.id);
    const pub = A.write(D, { text: '大家好，今天去看海', vis: 'public' }).id; D.set(T0 + 1000);
    const fr = A.write(D, { text: '只給熟人：新歌的小樣', vis: 'friends' }).id; D.set(T0 + 2000);
    const pr = A.write(D, { text: '只有我：今天的日記', vis: 'private' }).id; D.set(T0 + 3000);
    A.follow(D, 'c_b', false);   // c_b 追蹤你、你沒追蹤 c_b → 不是熟人
    t.section('訪客預覽：公開訪客、熟人、指定角色各看得到哪幾則；封鎖的一則都沒有；預覽只讀不寫');
    let v = A.spacePreview(D, { as: 'public' });
    t.eq([ids(v.feed), v.counts, v.shown, v.vis], [[pub], { public: 1, friends: 1, private: 1 }, 1, ['public']], '公開訪客：只有公開那一則；三種各幾則照實說');
    t.ok(!('favs' in v) && !('recent' in v) && !('comms' in v) && !('account' in v), '收藏、最近互動、社群、關係這些只屬於你的，預覽不回');
    v = A.spacePreview(D, { as: 'friends' });
    t.eq(ids(v.feed), [fr, pub], '熟人：公開＋熟人');
    v = A.spacePreview(D, { as: 'c_a' });
    t.ok(v.who && v.who.mutual && v.who.name === '江嶼', '指定角色：帶 TA 的帳號和你們是不是互相追蹤');
    t.eq(ids(v.feed), [fr, pub], '和你互相追蹤的江嶼：看得到熟人貼文');
    t.ok(v.chat && v.chat.off === '' && v.chat.items.some((x) => x.kind === 'my-post' && x.post === fr), '「和 TA 聊天時會帶上的」：TA 看得到的最新一則（熟人那則）');
    v = A.spacePreview(D, { as: 'c_b' });
    t.eq([ids(v.feed), v.who.mutual, v.who.followsMe], [[pub], false, true], 'TA 追蹤你、你沒追蹤 TA：只看得到公開的');
    t.ok(v.chat.items.every((x) => x.kind !== 'my-post' || x.post === pub), '聊天近況也只會是公開那一則');
    A.block(D, 'c_b', 'block');
    v = A.spacePreview(D, { as: 'c_b' });
    t.eq([ids(v.feed), v.vis, v.who.block, v.shown], [[], [], 'block', 0], '封鎖的帳號：一則都沒有，回 block 讓畫面說原因');
    t.ok(!v.chat.items.some((x) => x.kind === 'my-post'), '封鎖的帳號：聊天時也不會帶你的貼文');
    A.block(D, 'c_b', 'none');
    t.eq(A.spacePreview(D, { as: 'me' }).status, 400, '用你自己的角度：400（關掉預覽就是）');
    t.eq(A.spacePreview(D, { as: 'nope' }).status, 404, '找不到的帳號 404');
    t.eq(A.spacePreview(D, { as: 'a b' }).status, 400, '格式不對 400');
    t.eq(A.feed(D, { as: 'public' }).status, 400, 'feed 的 as 一定要配 author');
    t.eq(A.feed(D, { author: 'me', as: 'nope' }).status, 404, 'feed 的 as 找不到帳號 404');
    // 置頂也照同一套：公開訪客看不到熟人、只有自己的置頂
    A.pinPost(D, { post: fr }); A.pinPost(D, { post: pr }); A.pinPost(D, { post: pub });
    v = A.spacePreview(D, { as: 'public' });
    t.eq([ids(v.pinned), v.pinsHidden], [[pub], 2], '置頂：公開訪客只看到公開那則，另外 2 則照實說藏起來');
    // 翻頁：as 一起帶，45 則裡只有公開的
    for (let i = 0; i < 45; i++) D.db.run("INSERT INTO an_posts(id,author,kind,text,gen,basis,vis,created_at) VALUES(?,'me','post',?,'user','{}',?,?)", 'pg' + String(i).padStart(2, '0'), '第 ' + i + ' 則', i % 3 ? 'public' : 'friends', T0 - 1e6 - i);
    let page = A.feed(D, { author: 'me', as: 'public', limit: 20 }), got = ids(page.posts);
    while (page.more) { page = A.feed(D, { author: 'me', as: 'public', limit: 20, before: page.more, beforeId: page.moreId }); got.push(...ids(page.posts)); }
    const want = D.db.all("SELECT id FROM an_posts WHERE author = 'me' AND deleted = 0 AND vis = 'public' ORDER BY created_at DESC, id DESC").map((r) => r.id);
    t.eq(got, want, '公開訪客翻頁：每一頁都在 LIMIT 之前篩，' + want.length + ' 則公開的不漏不重複，熟人的一則都不出現');
    const snap = JSON.stringify(D.db.all('SELECT * FROM settings ORDER BY key')) + JSON.stringify(D.db.all('SELECT * FROM an_posts ORDER BY id'));
    for (const as of ['public', 'friends', 'c_a', 'c_b']) A.spacePreview(D, { as });
    t.eq(JSON.stringify(D.db.all('SELECT * FROM settings ORDER BY key')) + JSON.stringify(D.db.all('SELECT * FROM an_posts ORDER BY id')), snap, '預覽本身不寫設定、不寫貼文');
  }
  {
    t.section('改單則可見範圍：只能改你自己的；改成「只有自己」後，訪客預覽和角色的 ctxFor 都讀不到它');
    const llm = mkLlm();
    const D = mkD({ llm });
    A.sync(D);
    const fr = A.write(D, { text: '只給熟人：新歌的小樣', vis: 'friends' }).id; D.set(T0 + 1000);
    t.ok(A.ctxFor(D.db, 'c_a', D.now()).includes('新歌的小樣'), '改之前：和你互相追蹤的江嶼，聊天時的近況帶得到這則');
    t.ok(A.spacePreview(D, { as: 'c_a' }).feed.some((p) => p.id === fr), '改之前：訪客預覽（江嶼）看得到');
    const read = JSON.stringify(D.db.all('SELECT * FROM an_posts ORDER BY id'));
    A.spacePreview(D, { as: 'friends' }); A.ctxLines(D.db, 'c_a', D.now());
    t.eq(JSON.stringify(D.db.all('SELECT * FROM an_posts ORDER BY id')), read, '預覽和讀近況都不寫資料');
    let r = A.setVis(D, fr, 'private');
    t.eq([r.vis, r.was, r.likes, r.comments], ['private', 'friends', 0, 0], '改成只有自己（回原本的範圍和現在的讚、留言數）');
    t.eq(D.db.get('SELECT vis FROM an_posts WHERE id = ?', fr).vis, 'private', '存進資料庫');
    for (const as of ['public', 'friends', 'c_a', 'c_b']) t.ok(!A.spacePreview(D, { as }).feed.some((p) => p.id === fr), '訪客預覽（' + as + '）讀不到它');
    t.ok(!A.ctxFor(D.db, 'c_a', D.now()).includes('新歌的小樣') && !A.ctxFor(D.db, 'c_b', D.now()).includes('新歌的小樣'), '角色的 ctxFor 讀不到它（聊天時不會提到）');
    t.ok(!A.ctxLines(D.db, 'c_a', D.now()).items.some((x) => x.kind === 'my-post'), 'ctxLines 也沒有');
    t.ok(A.post(D, fr) && A.account(D, 'me').feed.some((p) => p.id === fr), '你自己照樣看得到');
    await A.tick(D);
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_reacts WHERE post = ? AND actor <> 'me'", fr) + cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE post = ? AND author <> 'me'", fr), 0, '改成只有自己後跑一次 tick：沒有角色按讚、留言');
    t.ok(llm.calls.every((c) => !/新歌的小樣/.test(c.system)), '也沒有拿去給模型寫留言');
    // 熟人：互相追蹤的才看得到；改回熟人後，你取消追蹤的角色不會來按讚或留言
    r = A.setVis(D, fr, 'friends');
    t.eq([r.vis, r.was], ['friends', 'private'], '改回熟人');
    A.follow(D, 'c_a', false);
    D.set(T0 + 7200e3);
    await A.tick(D, { force: true });
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_reacts WHERE post = ? AND actor = 'c_a'", fr) + cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE post = ? AND author = 'c_a'", fr), 0, '你取消追蹤的江嶼（不再互相追蹤）不會對熟人貼文按讚、留言');
    t.ok(!A.ctxFor(D.db, 'c_a', D.now()).includes('新歌的小樣'), '江嶼的聊天近況也不帶');
    // 權限與規則
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('px','c_a','post','別人的','ai','{}','public',?)", T0);
    t.eq(A.setVis(D, 'px', 'private').status, 403, '別人的貼文：403');
    t.eq(A.setVis(D, 'nope', 'private').status, 404, '不存在：404');
    t.eq(A.setVis(D, fr, 'everyone').status, 400, '不認得的範圍：400');
    const ev = A.write(D, { text: '週六河邊野餐', event: true, title: '河邊野餐' });
    r = A.setVis(D, ev.id, 'private');
    t.ok(r.status === 400 && /活動一律公開/.test(r.error), '活動一律公開：400，說可以刪除');
    const q = A.write(D, { text: '轉一下', quote: fr, vis: 'friends' }).id;
    r = A.setVis(D, q, 'public');
    t.ok(r.status === 400 && r.max === 'friends' && /不能比原文更公開/.test(r.error), '引用不能比原文更公開（沿用 restrict）：' + r.error);
    t.eq(A.setVis(D, q, 'private').vis, 'private', '引用改得更不公開可以');
    t.ok(A.setVis(D, q, 'private').same, '一樣的範圍：不寫，回 same');
    const pub = A.write(D, { text: '公開的一則', vis: 'public' }).id;
    D.db.run("INSERT INTO an_posts(id, author, kind, text, ref, gen, basis, vis, created_at) VALUES('aq','c_b','quote','引用你的',?,'ai','{}','public',?)", pub, T0);
    D.db.run("INSERT INTO an_reacts(post, actor, kind, why, created_at) VALUES(?, 'c_b', 'like', '熟悉度 60', ?)", pub, T0);
    r = A.setVis(D, pub, 'private');
    t.eq([r.likes, r.quotedBy], [1, 1], '回現在的讚數和別人引用了幾則（畫面照實說之前的回應會留著）');
    t.ok(cnt(D.db, "SELECT COUNT(*) n FROM an_reacts WHERE post = ? AND actor = 'c_b'", pub) === 1, '之前的讚留著，不默默刪');
    t.ok(A.post(D, 'aq').quote.gone, '別人的引用框改顯示看不到原文（restrict），那則貼文本身不改');
    t.eq(D.db.get("SELECT vis FROM an_posts WHERE id = 'aq'").vis, 'public', '別人的貼文本身沒有被改');
    t.ok(A.ctxLines(D.db, 'c_a', D.now()).items.every((x) => x.kind !== 'my-post' || x.vis !== 'private'), '聊天近況永遠不會是只有自己的貼文');
  }
  {
    const fs = require('fs');
    const feedSrc = fs.readFileSync(path.join(t.root, 'os/angel/an-feed.js'), 'utf8');
    const seg = feedSrc.slice(feedSrc.indexOf('// ---------- 改一則貼文的可見範圍'), feedSrc.indexOf('// 右鍵（電腦）與長按'));
    const strs = (seg.match(/'[^'\n]*[\u4e00-\u9fff][^'\n]*'/g) || []).join('');
    t.ok(seg.length > 500 && !/[他她]/.test(strs), '「誰看得到」的文字沒有他／她');
    t.ok(/\/api\/an\/post\/' \+ encodeURIComponent\(p\.id\) \+ '\/vis'/.test(seg) && /AN\.confirm\(/.test(seg) && /之前已經看到的 AI 帳號可能已經回應了/.test(seg), '改得更不公開先確認，照實說之前的回應會留著；按了真的打後端');
    t.ok(/AN\.canVis\(p\)\) rows\.push\(\['vis'/.test(feedSrc), '貼文「⋯」和長按選單有「誰看得到」');
    const sp = fs.readFileSync(path.join(t.root, 'os/angel/an-space.js'), 'utf8');
    t.ok(/\/api\/an\/space\/preview\?as=/.test(sp) && /data-op="endpv"/.test(sp) && /以訪客身分查看/.test(sp) && /預覽是唯讀的/.test(sp), '我的空間：「以訪客身分查看」、預覽標明唯讀和看的是誰、「結束預覽」');
    const ta = fs.readFileSync(path.join(t.root, 'yw-taphone.js'), 'utf8'), app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const phone = fs.readFileSync(path.join(t.root, 'yw-phone-routes.mjs'), 'utf8');
    t.ok(/N\.seenBy\(null, p, 'public'\)/.test(ta) && /N\.feed\(D, \{ author: id, as: "public"/.test(phone) && app.includes('ywClassicLoader(new URL("./yw-phone-routes.mjs", import.meta.url)'), 'TA 的手機用同一個函式（feed 的 as:"public" 和 seenBy），不另寫 vis 規則');
    t.ok(/t\.get\("\/api\/an\/space\/preview"/.test(app) && /t\.post\("\/api\/an\/post\/:id\/vis"/.test(app), '路由：GET /api/an/space/preview、POST /api/an/post/:id/vis');
  }

  t.section('我的空間：畫面文字（an-space.js）');
  {
    const fs = require('fs');
    const src = fs.readFileSync(path.join(t.root, 'os/angel/an-space.js'), 'utf8');
    const html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8');
    const strs = (src.match(/'[^'\n]*[\u4e00-\u9fff][^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strs), '畫面文字沒有他／她');
    t.ok(/W\.draftStore\('angel-space', 1024\)/.test(src), '草稿用 W.draftStore(\'angel-space\', 1024)');
    t.ok(/從舊版 ANGEL\.NET 帶入/.test(src) && /data-op="import"/.test(src), '「從舊版 ANGEL.NET 帶入」是真的按鈕（POST /api/an/space/import）');
    t.ok(/角色寫貼文、和你聊天時都拿不到/.test(src), '編輯抽屜說明簡介不會給角色');
    const feedSrc = fs.readFileSync(path.join(t.root, 'os/angel/an-feed.js'), 'utf8');
    t.ok(/AN\.pinRow \? AN\.pinRow\(p\)/.test(feedSrc) && /op === 'pin' && AN\.pinPost/.test(feedSrc), '貼文「⋯」和長按選單有「置頂到我的空間／取消置頂」（an-space.js 的 AN.pinRow／AN.pinPost）');
    t.ok(/\/api\/an\/space\/pin/.test(src) && /data-op="layout"/.test(src) && /data-op="pinclean"/.test(src), '置頂、調整區塊、從置頂拿掉都是真的按鈕（打後端）');
    t.ok(/不是瀏覽紀錄/.test(src) && /'AI 生成'/.test(src), '最近互動說明不是瀏覽紀錄、每列標「AI 生成」');
    t.ok(html.indexOf('angel/an-people.js') < html.indexOf('angel/an-space.js') && html.indexOf('angel/an-space.js') < html.indexOf('angel/an-main.js'), 'Angel.html 依序載入 an-people.js → an-space.js → an-main.js');
  }

  // ---------- N8：格子的優先序與每天上限、回覆你的留言、社團討論串由成員回、聊天記得社團 ----------
  // 每次都給不一樣的句子（不然會被「跟最近的句子太像」擋掉）：從一大串字裡用固定的亂數挑
  function mkVaried() {
    const pool = Array.from('山海雲霧燈橋巷貓狗茶書紙筆窗門鐘月星花草樹葉河岸船帆沙石鹽糖鍋碗盤刀線針布鞋帽傘雨雪冰火煙光影聲琴鼓弦歌舞畫框牆磚瓦屋頂樓梯車站票路口市場麵包米豆菜果桃梨杏梅竹松柏蘭菊荷柳鳥魚蝦蟹貝珠玉金銀銅鐵錫鏡盒箱櫃桌椅床枕被毯');
    let seed = 7, u = 0;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const line = () => Array.from({ length: 14 }, () => pool[Math.floor(rnd() * pool.length)]).join('');
    return mkLlm((s, w) => w + '：' + line() + (++u));
  }
  const st8 = (D) => D.db.getSetting('an:st', {});

  t.section('N8 格子：優先序（回覆你＞社團討論串＞一般發文＞留言）、每一種一天有上限、外掛種類只要登記');
  {
    const kinds = A.slotKinds().filter((k) => k.builtin);   // 外掛種類（例如 yw-angel-room.js 的 live_open，RL3）另外測
    t.eq(kinds.map((k) => k.name), ['reply_me', 'reply_comment', 'thread', 'quote', 'post', 'comment'], '內建種類照優先序排');
    t.ok(kinds.every((k, i) => !i || kinds[i - 1].prio >= k.prio) && kinds.every((k) => k.builtin && k.dailyCap > 0), '優先序由高到低、每一種都有每天上限');
    t.ok(A.slotKind('thread').perTick === 1, '社團討論串一次 tick 最多一串');
    let threw = 0;
    for (const bad of [['Bad Name', { prio: 1, dailyCap: 1, plan() {} }], ['zz_noplan', { prio: 1, dailyCap: 1 }], ['zz_cap', { prio: 1, dailyCap: 1.5, plan() {} }], ['reply_me', { prio: 1, dailyCap: 1, plan() {} }]]) {
      try { A.slotKind(bad[0], bad[1]); } catch (e) { threw++; }
    }
    t.eq(threw, 4, '名字不合格、沒有 plan、上限不是整數、和內建撞名都拒絕');
    A.slotKind('reply_me', null);
    t.ok(A.slotKind('reply_me'), '內建種類拿不掉');

    // 外掛一種：優先序最高、一天 2 格、一次 1 格；寫入交給自己的 put
    const wrote = [];
    A.slotKind('zz_test', { prio: 999, dailyCap: 2, perTick: 1, label: '測試', plan(D, h) { for (let i = 0; i < 3; i++) h.push({ who: ['c_a'], max: 30, desc: '測試格子' + i, facts: ['測試'] }); }, put(D, x) { wrote.push(x.lines[0].text); return true; } });
    t.eq(A.slotKinds()[0].name, 'zz_test', '登記後照優先序排到最前面');
    const llm = mkVaried();
    const D = mkD({ llm });
    A.setCfg(D.db, { freq: 'high' });
    const perPrompt = [];
    for (let i = 0; i < 6; i++) {
      D.set(T0 + i * 16 * 6e4);
      const r = await A.tick(D);
      if (i === 0) t.ok(r.kinds && r.kinds.zz_test === 1, 'tick 的回應帶這次每一種寫成了幾格（' + JSON.stringify(r.kinds) + '）');
    }
    llm.calls.forEach((c) => perPrompt.push((c.system.match(/測試格子/g) || []).length));
    t.ok(perPrompt.every((n) => n <= 1), '一次 tick 最多一格（perTick）：' + perPrompt.join(','));
    t.eq(wrote.length, 2, '一天最多寫成 2 格（dailyCap），之後的 tick 不再排');
    t.eq(st8(D).slots.zz_test, 2, '今天寫成幾格記在 an:st.slots');
    const caps = Object.fromEntries(A.slotKinds().map((k) => [k.name, k.dailyCap]));
    t.ok(Object.entries(st8(D).slots).every(([k, n]) => n <= caps[k]), '每一種都沒超過自己的上限：' + JSON.stringify(st8(D).slots));
    D.set(T0 + 864e5 + 6e4);
    await A.tick(D);
    t.eq(wrote.length, 3, '隔天歸零，又可以寫');
    A.slotKind('zz_test', null);
    t.ok(!A.slotKind('zz_test') && !A.slotKinds().some((k) => k.name === 'zz_test'), '外掛種類可以拿掉（功能關掉時）');
    // 外掛種類的 plan 出錯：只略過那一種，其他照排
    A.slotKind('zz_boom', { prio: 500, dailyCap: 1, plan() { throw new Error('壞掉了'); } });
    const D2 = mkD({ llm: mkVaried() });
    A.write(D2, { text: '今天整理了相機', vis: 'public' });
    const r2 = await A.tick(D2);
    A.slotKind('zz_boom', null);
    t.ok(r2.asked >= 1 && r2.slotErr && /zz_boom/.test(r2.slotErr[0]), '外掛的 plan 拋錯只略過那一種（' + JSON.stringify(r2.slotErr) + '）');
  }
  {
    // 內建種類：今天已經到上限的就不排；排出來的格子照優先序
    const D = mkD();
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('np1','npc:lin','post','店裡換了新的豆子，酸味比較明亮','ai','{}','public',?)", T0 - 6e4);
    A.comment(D, 'np1', { text: '下次想去喝喝看' });
    A.write(D, { text: '今天去看了海', vis: 'public' });
    const acc = A.lib.accounts(D.db), b = A.lib.blocks(D.db), c = A.cfg(D.db);
    const sched = [{ id: 'c_a', act: '在暗房沖洗底片' }, { id: 'c_b', act: '練團' }];
    const plan = (day) => A._.planSlots(D, { acc, b, cfg: c, spread: [], sched, day });
    const all = plan({});
    const prio = Object.fromEntries(A.slotKinds().map((k) => [k.name, k.prio]));
    t.ok(all.length > 3 && all.every((s, i) => !i || prio[all[i - 1].kind] >= prio[s.kind]), '排出來的格子照優先序：' + all.map((s) => s.kind).join('→'));
    t.ok(all.some((s) => s.kind === 'reply_comment') && all.some((s) => s.kind === 'thread'), '有回你留言的格子、有社團討論串');
    const capped = plan({ reply_comment: A.slotKind('reply_comment').dailyCap, thread: A.slotKind('thread').dailyCap, reply_me: A.slotKind('reply_me').dailyCap - 1 });
    t.ok(!capped.some((s) => s.kind === 'reply_comment' || s.kind === 'thread'), '今天已經到上限的種類不排');
    t.eq(capped.filter((s) => s.kind === 'reply_me').length, 1, '只剩 1 格額度的種類最多排 1 格');
    t.ok(all.length <= A.SLOTS && capped.length <= A.SLOTS, '一次最多 ' + A.SLOTS + ' 格');
    t.eq(D.db.all('SELECT last_thread FROM an_communities').map((r) => r.last_thread), [0, 0], '排格子不寫資料庫（last_thread 等真的寫成才更新）');
  }

  t.section('N8 回覆你的留言：你在角色貼文下的留言會有人回（看得到那則的人、每則最多一次、封鎖靜音和暫停都照規則）');
  {
    const llm = mkVaried();
    const D = mkD({ llm });
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('lp','npc:lin','post','店裡換了新的豆子，酸味比較明亮','ai','{}','public',?)", T0 - 6e4);
    const mine = A.comment(D, 'lp', { text: '下次想去喝喝看 https://example.com/menu' }).id;
    const r = await A.tick(D);
    const rep = D.db.all("SELECT * FROM an_comments WHERE post = 'lp' AND gen = 'ai' AND reply_to = ?", mine);
    t.eq(rep.map((c) => c.author), ['npc:lin'], '貼文的作者（林叔）回了你的留言（reply_to 指到你的留言）');
    t.ok(r.kinds && r.kinds.reply_comment === 1, '這次寫成一格「回覆你的留言」');
    const sys = llm.calls[0].system;
    t.ok(/回覆使用者在自己貼文下的留言/.test(sys) && /下次想去喝喝看/.test(sys) && !/example\.com/.test(sys), '提示詞帶你的留言（網址換掉）');
    const th = A.post(D, 'lp').thread.find((c) => c.replyTo === mine);
    t.ok(th && th.genLabel === 'AI 生成' && th.author.id === 'npc:lin', '畫面上這則回覆標「AI 生成」、寫「回覆」你');
    t.ok(D.db.get("SELECT 1 AS x FROM an_notes WHERE kind = 'comment' AND actor = 'npc:lin' AND post = 'lp'"), '通知你：有人回了你的留言');
    D.set(T0 + 31 * 6e4); await A.tick(D);
    D.set(T0 + 62 * 6e4); await A.tick(D);
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE reply_to = ? AND gen = 'ai'", mine), 1, '同一則留言最多回一次');
  }
  {
    // 回某位角色的留言：TA 看不到那則（熟人可見、沒有互相追蹤）→ 不由 TA 回，改由看得到的作者回
    const llm = mkVaried();
    const D = mkD({ llm });
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('fp','c_b','post','新歌的鼓點改好了','ai','{}','friends',?)", T0 - 6e4);
    D.db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('xc','fp','official_xiatang','節奏很好聽','ai',?)", T0 - 5e4);
    t.ok(!A.seenBy(D.db, D.db.get("SELECT * FROM an_posts WHERE id = 'fp'"), 'official_xiatang', D.now()), '前提：夏棠看不到沈霖的熟人貼文');
    const mine = A.comment(D, 'fp', { text: '我也覺得副歌很好聽', replyTo: 'xc' }).id;
    await A.tick(D);
    const rep = D.db.all("SELECT author FROM an_comments WHERE reply_to = ? AND gen = 'ai'", mine).map((r) => r.author);
    t.eq(rep, ['c_b'], '看不到貼文的夏棠不回；由看得到的作者沈霖回');
  }
  {
    // 你回的是某位角色的留言、TA 看得到 → 由 TA 回
    const D = mkD({ llm: mkVaried() });
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('pp','c_b','post','今天在地下室練到很晚','ai','{}','public',?)", T0 - 6e4);
    D.db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('ac0','pp','c_a','又吵到樓上了吧','ai',?)", T0 - 5e4);
    const mine = A.comment(D, 'pp', { text: '江嶼你也太直接了', replyTo: 'ac0' }).id;
    await A.tick(D);
    t.eq(D.db.all("SELECT author FROM an_comments WHERE reply_to = ? AND gen = 'ai'", mine).map((r) => r.author), ['c_a'], '你回江嶼的留言 → 江嶼回你');
  }
  {
    // 靜音、封鎖的作者不回；很難受的留言不拿去接話；暫停時什麼都不寫
    const D = mkD({ llm: mkVaried() });
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('lp','npc:lin','post','店裡換了新的豆子','ai','{}','public',?)", T0 - 6e4);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('cp','c_a','post','暗房的燈又壞了','ai','{}','public',?)", T0 - 6e4);
    const m1 = A.comment(D, 'lp', { text: '想去喝喝看' }).id;
    const m2 = A.comment(D, 'cp', { text: '我真的不想活了' }).id;
    A.block(D, 'npc:lin', 'mute');
    A.setCfg(D.db, { freq: 'off' });
    const r0 = await A.tick(D);
    t.ok(r0.paused && cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE gen = 'ai'") === 0, '暫停（一鍵暫停所有自主活動也是設成這個）：一則都不回');
    A.setCfg(D.db, { freq: 'normal' });
    await A.tick(D);
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE reply_to = ? AND gen = 'ai'", m1), 0, '靜音的作者不回你');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE reply_to = ? AND gen = 'ai'", m2), 0, '很難受的留言不拿去給角色接話');
  }

  t.section('N8 社團討論串：成員依熟悉度接話；模型失敗或沒寫成時 last_thread 不變；你在社團的貼文由成員回');
  {
    let mode = 'fail';
    const good = mkVaried();
    const llm = { calls: [], stream: async (req) => { llm.calls.push(req); if (mode === 'fail') throw new Error('network down'); if (mode === 'empty') return '{}'; return good.stream(req); } };
    const D = mkD({ llm });
    A.sync(D);
    // 攝影同好多兩位成員；沈霖最熟江嶼（0.9），夏棠 0.6、林叔 0.2
    D.db.run("INSERT INTO an_members(community, account, how, created_at) VALUES('cm_photo','c_b','auto',?),('cm_photo','npc:lin','auto',?)", T0, T0);
    D.db.run("INSERT OR REPLACE INTO an_ties(a,b,follow,fam,updated_at) VALUES('c_b','c_a',1,0.9,?),('npc:lin','c_a',1,0.2,?)", T0, T0);
    D.db.run("UPDATE an_communities SET last_thread = ? WHERE id = 'cm_coffee'", T0);   // 只讓攝影同好排到
    const r = await A.tick(D);
    t.ok(r.err && /network down/.test(r.err) && /主題社群「攝影同好」/.test(llm.calls[0].system), '前提：這次排了攝影同好的討論串，模型失敗');
    t.eq(D.db.get("SELECT last_thread FROM an_communities WHERE id = 'cm_photo'").last_thread, 0, '模型失敗：last_thread 不變（不會白等 24 小時）');
    mode = 'empty';
    D.set(T0 + 6e4); await A.tick(D, { force: true });
    t.eq(D.db.get("SELECT last_thread FROM an_communities WHERE id = 'cm_photo'").last_thread, 0, '模型回了但沒寫成（格子被丟掉）：last_thread 也不變');
    mode = 'ok';
    D.set(T0 + 2 * 6e4); const r3 = await A.tick(D, { force: true });
    const tp = D.db.get("SELECT * FROM an_posts WHERE community = 'cm_photo' AND gen = 'ai'");
    t.ok(tp && r3.kinds && r3.kinds.thread === 1, '寫成了一串');
    t.eq(D.db.get("SELECT last_thread FROM an_communities WHERE id = 'cm_photo'").last_thread, T0 + 2 * 6e4, '寫成了才把 last_thread 記成現在');
    const re = D.db.all('SELECT author FROM an_comments WHERE post = ?', tp.id).map((x) => x.author);
    const mem = D.db.all("SELECT account FROM an_members WHERE community = 'cm_photo'").map((x) => x.account);
    t.ok([tp.author].concat(re).every((x) => mem.includes(x)), '開頭和接話的都是社團成員');
    t.eq([tp.author, re[0]], ['c_a', 'c_b'], '接話的是最熟開頭那位的成員（沈霖 0.9，不是排在前面的夏棠）');
    // 聊天記得社團：江嶼開過串、沈霖接過話
    const ca = A.ctxLines(D.db, 'c_a', T0 + 3 * 6e4), cb = A.ctxLines(D.db, 'c_b', T0 + 3 * 6e4);
    t.ok(ca.items.some((x) => x.kind === 'club' && x.name === '攝影同好') && cb.items.some((x) => x.kind === 'club' && x.community === 'cm_photo'), '開過串的、接過話的，聊天近況都有「最近參與的社團」');
    const cf = A.ctxFor(D.db, 'c_b', T0 + 3 * 6e4);
    t.ok(/你最近參與的 ANGEL\.NET 社團：在「攝影同好」說過：「/.test(cf), 'ctxFor 寫成一行：' + cf.replace(/\n/g, ' / '));
    t.ok(!ca.items.some((x) => x.kind === 'own-post'), '「最近參與的社團」和「TA 自己發的」合成同一行（有社團就不再另列）');
    t.eq(A.ctxLines(D.db, 'npc:lin', T0 + 3 * 6e4).items.filter((x) => x.kind === 'club').length, 0, '沒在社團說過話的角色沒有這一行');
    t.eq(A.ctxLines(D.db, 'c_a', T0 + 3 * 6e4 + 3 * 864e5).items.filter((x) => x.kind === 'club').length, 0, '超過 48 小時就不帶');
    // 隔天：換最久沒在這裡開串的成員開頭
    D.db.run("UPDATE an_communities SET last_thread = ? WHERE id = 'cm_coffee'", T0 + 864e5);
    D.set(T0 + 864e5 + 3 * 6e4); await A.tick(D);
    const t2 = D.db.get("SELECT * FROM an_posts WHERE community = 'cm_photo' AND gen = 'ai' AND id <> ? ORDER BY created_at DESC LIMIT 1", tp.id);
    t.ok(t2 && t2.author !== 'c_a' && mem.includes(t2.author), '隔天換別的成員開頭（' + (t2 && t2.author) + '）');
    A.setCfg(D.db, { ctx: false });
    t.eq(A.ctxFor(D.db, 'c_b', T0 + 3 * 6e4), '', '關掉「讓角色在聊天時知道」就不帶');
  }
  {
    // 最多還是三行：兩則活動＋你的貼文＋社團
    const D = mkD();
    A.sync(D);
    D.db.run("INSERT INTO an_posts(id, author, kind, text, community, gen, basis, vis, created_at) VALUES('tp','c_a','post','底片的顆粒感怎麼留','cm_photo','ai','{}','public',?)", T0 - 6e4);
    for (const [id, ti] of [['e1', '霧港組隊'], ['e2', '海堤探險']]) D.db.run("INSERT INTO an_events(id, title, body, src, actors, spread, created_at) VALUES(?,?,'平安回來了','world','[\"c_a\"]',1,?)", id, ti, T0 - 6e4);
    A.write(D, { text: '今天去看了海', vis: 'public' });
    const lines = A.ctxLines(D.db, 'c_a', D.now()).items;
    t.ok(lines.length === 3 && (A.ctxFor(D.db, 'c_a', D.now()).match(/\n- /g) || []).length === 3, '聊天近況總共還是最多三行（' + lines.map((x) => x.kind).join('、') + '）');
    const D2 = mkD(); A.sync(D2);
    D2.db.run("INSERT INTO an_posts(id, author, kind, text, community, gen, basis, vis, created_at) VALUES('tp','c_a','post','底片的顆粒感怎麼留','cm_photo','ai','{}','public',?)", T0 - 6e4);
    t.eq(A.ctxLines(D2.db, 'c_a', D2.now()).items.map((x) => x.kind), ['club'], '沒有別的事時就是「最近參與的社團」一行');
  }
  {
    // 你在社團發的貼文：由那個社團的成員回（不是追蹤你的其他角色）
    const D = mkD({ llm: mkVaried() });
    A.sync(D);
    A.join(D, 'cm_photo', true);
    const id = A.write(D, { text: '有人推薦適合夜景的鏡頭嗎', vis: 'public', community: 'cm_photo' }).id;
    const r = await A.tick(D);
    const re = D.db.all("SELECT author FROM an_comments WHERE post = ? AND gen = 'ai'", id).map((x) => x.author);
    t.ok(re.length >= 1 && re.every((x) => ['c_a', 'official_xiatang'].includes(x)) && !re.includes('c_b'), '只有攝影同好的成員回（' + re.join('、') + '），追蹤你但不是成員的沈霖不回');
    t.ok(r.kinds && r.kinds.reply_me >= 1, '算在「回覆你」');
  }

  t.section('生活動態（N9）：今天的生活足跡＋心情 → 依資料整理的貼文；被禁止的角色不發；私聊的字不會出現');
  {
    // index.app.js 真的 ywAnLife 和它問的閘門（ywInitOf、ywRelOf、ywPaused、ywLifeHidden）照名字切出來跑；
    // 只有讀角色（zA）、判斷劇情角色（hg）、情緒引擎（mc）換成測試自己的
    const fs = require('fs'), vm = require('vm');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const fn = (name) => { const a = app.indexOf('\nfunction ' + name + '('); if (a < 0) throw new Error('index.app.js 裡找不到 ' + name); return app.slice(a + 1, app.indexOf('\n}', a + 1) + 2); };
    const line = (start) => { const a = app.indexOf('\n' + start); if (a < 0) throw new Error('index.app.js 裡找不到 ' + start); return app.slice(a + 1, app.indexOf('\n', a + 1)); };
    const chars = {}, moods = {};
    const sb = { chars, moods, Set, JSON, Number, String, Array, Object, console };
    vm.runInNewContext([
      'function zA(db, id) { return chars[id] || null; }', 'function hg(k) { return k === "npc"; }', 'function mc(e, id) { return moods[id] ? { state: { label: moods[id] } } : null; }',
      'function ywInitChatted() { return false; }',
      line('const ywPauseKey'), line('const ywAnLifeMoods'),
      fn('ywPauseDb'), fn('ywPauseRec'), fn('ywPaused'), fn('ywInitMode'), fn('ywInitOf'), fn('ywRelOf'), fn('ywLifeHidden'), fn('ywAnLife'),
      'this.ywAnLife = ywAnLife;'
    ].join('\n'), sb);
    const H = 36e5, SECRET = '藍鯨密語-7731';   // 只寫在私聊、記憶、AI 寫的足跡內文、跟你有關的紀錄裡：不能出現在任何公開的貼文
    const mkLife = (o = {}, allow = true) => {
      const D = mkD(o), db = D.db;
      if (allow) db.setSetting('yw:initMode', 'all');
      db.raw.exec('CREATE TABLE footprints (id TEXT PRIMARY KEY, character_id TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, created_at INTEGER NOT NULL, src TEXT);' +
        'CREATE INDEX idx_footprints ON footprints(created_at); CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT, sender TEXT, content TEXT);');
      const ctx = { db, now: () => new Date(D.now()) };
      D.life = (id, since) => sb.ywAnLife(ctx, id, since);
      for (const k of Object.keys(chars)) delete chars[k];
      for (const k of Object.keys(moods)) delete moods[k];
      chars.c_a = { id: 'c_a', kind: 'custom', data: {} }; chars.c_b = { id: 'c_b', kind: 'custom', data: {} };
      moods.c_a = '平靜'; moods.c_b = '雀躍';
      db.run("INSERT INTO messages VALUES('m1','cv1','user',?)", '偷偷跟你說，我的密碼是' + SECRET);
      return D;
    };
    const fp = (D, id, cid, kind, title, src, at, detail) => D.db.run('INSERT INTO footprints VALUES(?,?,?,?,?,?,?)', id, cid, kind, title, detail || '', at, src);
    const seedA = (D) => {
      fp(D, 'fp_life_c_a_1', 'c_a', 'life', '散步', 'ai', T0 - 3 * H, '在河堤走了一圈，想起你說過的' + SECRET);
      fp(D, 'fp_art_c_a_g1', 'c_a', 'artifact', '寫了一篇短詩：雨後', 'ai', T0 - 2 * H, '詩的內文' + SECRET);
      fp(D, 'fp_life_c_a_2', 'c_a', 'life', '看書', 'template', T0 - H, '固定句');                       // 模型沒寫成：不用
      fp(D, 'fp_life_c_a_3', 'c_a', 'life', '游泳', 'ai', T0 - 20 * H, '昨天的');                         // 昨天的：不用
      fp(D, 'fp_life_c_a_4', 'c_a', 'life', '做菜', 'ai', T0 - 90 * 6e4, '你按過這段不對');                // 拿掉的：不用
      fp(D, 'fp_x1', 'c_a', 'life', '和你一起去了' + SECRET + '咖啡館', null, T0 - 80 * 6e4);                // 和你一起做的事（record）：不用
      fp(D, 'fp_m1', 'c_a', 'memory', '記下了 1 件事：' + SECRET, 'record', T0 - 70 * 6e4);               // 記憶：不用
      fp(D, 'fp_life_c_b_9', 'c_a', 'life', '冒名的足跡', 'ai', T0 - 60 * 6e4);                           // 編號不是 c_a 的：不用
      D.db.setSetting('life:hidden:c_a', [{ id: 'fp_life_c_a_4', at: T0 }]);
    };
    const lifeOf = (D, who) => D.db.all("SELECT * FROM an_posts WHERE kind = 'post' AND gen = 'sys'" + (who ? ' AND author = ?' : ''), ...(who ? [who] : []));
    const leaks = (D) => D.db.all('SELECT text, basis FROM an_posts UNION ALL SELECT text, stance FROM an_comments').filter((r) => (r.text + r.basis).includes(SECRET)).length;

    {
      const D = mkLife({}, false); seedA(D);
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '尚未允許主動聯絡時，生活足跡不會自動發布');
    }
    {
      const D = mkLife(); seedA(D);
      const r = await A.tick(D);
      const ps = lifeOf(D, 'c_a'), p = ps[0], b = p ? JSON.parse(p.basis) : {};
      t.ok(r.life === 1 && ps.length === 1, '有今天的足跡 → 江嶼一則生活動態（tick 回 life = ' + r.life + '）');
      t.ok(p && p.gen === 'sys' && p.vis === 'public' && p.kind === 'post', 'gen 是 sys（依資料整理）、公開、一般動態');
      t.eq(p && p.text, '今天的生活紀錄：散步、寫了一篇短詩：雨後。心情：平靜（模擬）', '內文只有足跡標題和心情：' + (p && p.text));
      t.ok(b.src === 'life' && JSON.stringify(b.fp) === JSON.stringify(['fp_life_c_a_1', 'fp_art_c_a_g1']) && b.mood === '平靜', 'basis 列出用到的足跡編號和心情：' + p.basis);
      const v = A.post(D, p.id);
      t.ok(v && v.genLabel === '依資料整理' && /^根據：江嶼今天的生活足跡（生命檔案的經歷，2 筆）；情緒模擬此刻的心情：平靜$/.test(v.basis), '畫面標「依資料整理」，根據：' + (v && v.basis));
      t.ok(!/看書|游泳|做菜|咖啡館|冒名/.test(p.text), '沒寫成的、昨天的、你拿掉的、和你一起做的事、別人的足跡都不用');
      t.eq(leaks(D), 0, '私聊、記憶、足跡內文裡的「' + SECRET + '」沒有出現在任何貼文或留言');
      t.ok(A.feed(D, {}).posts.some((x) => x.id === p.id && x.genLabel === '依資料整理'), '動態牆看得到，標「依資料整理」');
      t.eq(lifeOf(D, 'c_b').length, 0, '沈霖今天沒有足跡 → 不發');
      t.ok(!/生活紀錄/.test(A.ctxFor(D.db, 'c_a', D.now())), '聊天帶的近況不放生活動態（只放 AI 寫的動態）');
      D.set(T0 + 2 * H); fp(D, 'fp_life_c_a_5', 'c_a', 'life', '午睡', 'ai', T0 + H);
      const r2 = await A.tick(D);
      t.ok(!r2.life && lifeOf(D, 'c_a').length === 1, '同一天不再發第二則');
      D.set(T0 + 24 * H); fp(D, 'fp_life_c_a_6', 'c_a', 'life', '去市場', 'ai', T0 + 23 * H);
      await A.tick(D);
      const ps3 = lifeOf(D, 'c_a');
      t.ok(ps3.length === 2 && ps3.some((x) => x.text === '今天的生活紀錄：去市場。心情：平靜（模擬）'), '隔天有新的足跡 → 只用隔天的（' + ps3.map((x) => x.text).join('｜') + '）');
    }
    {
      // 有模型時：生活動態照樣是依資料整理（不經過模型），送給模型的提示裡也沒有私聊的字
      const llm = mkLlm();
      const D = mkLife({ llm }); seedA(D);
      await A.tick(D);
      t.ok(lifeOf(D, 'c_a').length === 1 && D.db.get("SELECT COUNT(*) n FROM an_posts WHERE gen = 'ai'").n >= 1, '有模型：生活動態一則（sys），其他 AI 貼文照舊');
      t.ok(llm.calls.length === 1 && !llm.calls.some((c) => JSON.stringify(c.system + JSON.stringify(c.messages)).includes(SECRET)) && !llm.calls[0].system.includes('生活紀錄'), '一次 tick 還是一次模型呼叫，提示詞裡沒有私聊的字、也沒有生活動態（不多叫模型、不多計費）');
      t.eq(leaks(D), 0, '有模型時也沒有任何貼文或留言帶到私聊的字');
    }
    {
      // 「誰可以主動找你」：這位角色不允許 → 不發；別的角色照發
      const D = mkLife(); seedA(D);
      fp(D, 'fp_life_c_b_1', 'c_b', 'life', '練吉他', 'ai', T0 - H);
      chars.c_a.data = { proactiveOff: true };
      const r = await A.tick(D);
      t.ok(lifeOf(D, 'c_a').length === 0 && lifeOf(D, 'c_b').length === 1 && r.life === 1, '江嶼在「誰可以主動找你」被關掉 → 不發；沈霖照發');
      t.eq(sb.ywAnLife({ db: D.db, now: () => new Date(D.now()) }, 'c_a', T0 - 5 * H).why, 'off', 'ywAnLife 回 why = off');
    }
    {
      const D = mkLife(); seedA(D);
      D.db.setSetting('yw:initMode', 'none');
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '總開關「全部都不要」→ 一則都不發');
    }
    {
      // 一鍵暫停：暫停中你在 ANGEL.NET 自己把頻率調回來，生活動態還是不發（ywPaused）
      const D = mkLife(); seedA(D);
      D.db.setSetting('yw:pauseAll', { at: T0 - H, prev: {} });
      const r = await A.tick(D);
      t.ok(!r.paused && lifeOf(D).length === 0, '暫停所有自主活動中 → 不發（ANGEL.NET 本身頻率是開的也一樣）');
      A.setCfg(D.db, { freq: 'off' });
      const r2 = await A.tick(D);
      t.ok(r2.paused && lifeOf(D).length === 0, 'ANGEL.NET 暫停（freq off）→ tick 根本不走到這裡');
    }
    {
      const D = mkLife(); seedA(D);
      chars.c_a.data = { autoOff: { share: true } };
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '角色設定關了「分享生活」→ 不發');
      chars.c_a.data = { rel: { restrict: { proactive: false } } };
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '關係管理限制了主動 → 不發');
      chars.c_a.kind = 'npc'; chars.c_a.data = {};
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '劇情角色 → 不發');
    }
    {
      const D = mkLife(); seedA(D);
      A.sync(D); A.block(D, 'c_a', 'mute');
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '在 ANGEL.NET 靜音了江嶼 → 不發');
      A.block(D, 'c_a', 'none');
      D.set(new Date(2026, 11, 15, 3, 0).getTime());
      fp(D, 'fp_life_c_a_n', 'c_a', 'life', '熬夜', 'ai', D.now() - 6e4);
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '江嶼睡著的時段 → 不發');
    }
    {
      const D = mkLife();
      fp(D, 'fp_life_c_a_t', 'c_a', 'life', '看書', 'template', T0 - H);
      fp(D, 'fp_life_c_a_u', 'c_a', 'life', '散步', null, T0 - H);   // 改版前的（unknown）
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '今天只有固定句或改版前分不出來的足跡 → 不發（不把它們當成 AI 寫成的紀錄）');
      fp(D, 'fp_life_c_a_v', 'c_a', 'life', '和人談戀愛', 'ai', T0 - H);
      await A.tick(D);
      t.eq(lifeOf(D).length, 0, '內容過濾不過的字 → 不發');
    }
    {
      const D = mkLife();
      moods.c_a = '吃醋了，因為' + SECRET;   // 不在八個心情字裡：不寫
      fp(D, 'fp_life_c_a_1', 'c_a', 'life', '散步', 'ai', T0 - H);
      await A.tick(D);
      const p = lifeOf(D, 'c_a')[0];
      t.ok(p && p.text === '今天的生活紀錄：散步。' && JSON.parse(p.basis).mood === null && leaks(D) === 0, '心情不是引擎的八個字之一 → 不寫心情：' + (p && p.text));
    }
    {
      // 舊的 index.app.js 沒有 D.life：照舊，不發
      const D = mkD();
      const r = await A.tick(D);
      t.ok(r.life === 0 && lifeOf(D).length === 0, '沒有 D.life → 不做');
    }
  }

  t.section('K1 遷移 an:mig:clubs：先看 PRAGMA 再 ALTER an_communities（owner、archived_at）；舊資料一筆不動；回滾只刪鍵');
  {
    const cols = (db) => db.all('PRAGMA table_info(an_communities)').map((r) => r.name);
    // 照舊版的樣子：an_communities 沒有新欄位、已經有一個主題社群和成員
    const db = mkDb();
    db.raw.exec("CREATE TABLE an_communities (id TEXT PRIMARY KEY, name TEXT NOT NULL, topic TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', last_thread INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);");
    db.run("INSERT INTO an_communities VALUES('cm_photo','攝影同好','photo','舊的說明',123,1)");
    t.ok(!cols(db).includes('owner'), '前提：舊表沒有 owner');
    A.migrate(db);
    t.ok(cols(db).includes('owner') && cols(db).includes('archived_at'), 'migrate 後多了 owner、archived_at');
    t.ok(db.getSetting('an:mig:clubs', null), '記下 an:mig:clubs');
    t.eq(db.get("SELECT name, about, last_thread, owner, archived_at FROM an_communities WHERE id = 'cm_photo'"), { name: '攝影同好', about: '舊的說明', last_thread: 123, owner: null, archived_at: null }, '舊的社群一個字不動，新欄位是 NULL');
    const spy = [], raw = db.raw, wrapped = Object.assign({}, db, { raw: { exec: (s) => { spy.push(s); return raw.exec(s); } } });
    A.migrate(wrapped);
    t.ok(!spy.some((s) => /ALTER/i.test(s)), '再跑一次：欄位已經有了，不會再 ALTER');
    const r = A.rollbackStep(db, 'clubs');
    t.ok(r.dropped.length === 0 && db.getSetting('an:mig:clubs', null) === null, 'rollbackStep(clubs)：不刪任何表，只刪 an:mig:clubs');
    t.ok(cols(db).includes('owner') && db.get("SELECT id FROM an_communities WHERE id = 'cm_photo'"), '回滾不刪欄位、不動資料（舊程式會忽略新欄位）');
    A.migrate(db);
    t.ok(db.getSetting('an:mig:clubs', null), '之後再 migrate：重新記下，不重複加欄位');
  }

  t.section('K1 依資料整理的興趣小組：不限 13 類，依角色的喜好標籤成組，每組都有依據');
  {
    const L = ['跑步', '象棋', '書法', '茶道', '編織', '釣魚', '滑板', '游泳', '瑜伽', '露營', '陶藝', '魔術', '香水', '拼圖', '溜冰', '刺繡'];
    const cast = L.map((x, i) => ({ id: 'k' + i, name: '角色' + i, mine: true, kind: 'char', tag: '你的角色', job: '', persona: '', cp: [], sleep: ['03:00', '04:00'], likes: [x, L[(i + 1) % L.length]] }));
    cast.push({ id: 'k_cafe1', name: '咖啡甲', mine: true, kind: 'char', tag: '你的角色', job: '', persona: '', cp: [], sleep: ['03:00', '04:00'], likes: ['咖啡'] });
    cast.push({ id: 'k_cafe2', name: '咖啡乙', mine: true, kind: 'char', tag: '你的角色', job: '咖啡師', persona: '', cp: [], sleep: ['03:00', '04:00'], likes: [] });
    const D = mkD({ cast });
    A.sync(D);
    const list = A.communities(D), auto = list.filter((c) => !c.mine);
    t.ok(auto.length > 13, '超過 13 組（' + auto.length + ' 組）：' + auto.map((c) => c.name).slice(0, 6).join('、') + '…');
    t.ok(auto.every((c) => c.genLabel === '依資料整理' && c.gen === 'sys' && c.basis && c.basis.text && c.basis.who >= 2), '每一組都標「依資料整理」，而且都有依據（哪幾位、哪個興趣）');
    const run = list.find((c) => c.name === '跑步同好');
    t.ok(run && run.id.startsWith('cm_i_') && /角色0/.test(run.basis.text) && /角色15/.test(run.basis.text) && /「跑步」/.test(run.basis.text), '喜好標籤成組，依據寫出是誰、哪個興趣：' + (run && run.basis.text));
    t.ok(list.some((c) => c.id === 'cm_coffee' && c.basis.from === 'topic' && /咖啡甲/.test(c.basis.text) && /咖啡乙/.test(c.basis.text)), '已經屬於 13 類的喜好（咖啡）歸到主題那一組');
    t.ok(!list.some((c) => c.name === '咖啡同好' && c.id !== 'cm_coffee'), '不會另開一個重複的「咖啡同好」');
    const n0 = cnt(D.db, 'SELECT COUNT(*) n FROM an_communities');
    A.sync(D);
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_communities'), n0, '再整理一次不會重複建立');
    const one = A.community(D, run.id);
    t.ok(one.basis.text === run.basis.text && one.members.every((m) => m.how === 'auto') && one.threadNote, '社團頁也帶依據、成員怎麼來的、會不會有討論串');
    // 興趣很分散：最多整理 AUTO_MAX 組（人多的先），不會無限長
    const many = []; for (let i = 0; i < 60; i++) many.push({ id: 'm' + i, name: '路人' + i, mine: true, kind: 'char', tag: '', job: '', persona: '', cp: [], sleep: ['03:00', '04:00'], likes: ['興趣' + i, '興趣' + (i + 1)] });
    const D2 = mkD({ cast: many });
    A.sync(D2);
    t.eq(cnt(D2.db, 'SELECT COUNT(*) n FROM an_communities WHERE owner IS NULL'), A.AUTO_MAX, '最多 ' + A.AUTO_MAX + ' 組');
  }

  t.section('K1 你建立的社團：建立、邀請角色、編輯；規則照實說（不默默截斷）');
  {
    const D = mkD();
    A.sync(D);
    const bad = (p) => { const r = A.createClub(D, p); return [r.status, r.field || '']; };
    t.eq(bad({ name: '  ' }), [400, 'name'], '沒有名稱 → 400');
    t.eq(bad({ name: '一二三四五六七八九十一二三四五六七八九十一' }), [400, 'name'], '名稱超過 20 字 → 400');
    t.eq(bad({ name: '夜拍', about: 'x'.repeat(81) }), [400, 'about'], '介紹超過 80 字 → 400');
    t.eq(bad({ name: '夜拍', members: ['news'] }), [400, 'members'], '系統帳號不能邀請');
    t.eq(bad({ name: '夜拍', members: ['me'] }), [400, 'members'], '不能邀請你自己');
    t.eq(bad({ name: '夜拍', members: Array.from({ length: 13 }, (_, i) => 'x' + i) }), [400, 'members'], '超過 12 位 → 400');
    A.block(D, 'npc:lin', 'block');
    t.eq(bad({ name: '夜拍', members: ['npc:lin'] }), [400, 'members'], '封鎖的帳號不能邀請');
    A.block(D, 'npc:lin', '');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_communities WHERE owner = 'me'"), 0, '失敗的都沒有寫入');
    const op = 'k1op_' + 'a'.repeat(20);
    const r = A.createClub(D, { name: ' 夜拍社 ', topic: '夜景', about: '週末一起拍城市的夜景，分享怎麼調白平衡', members: ['c_a', 'c_b', 'c_a'], operationId: op });
    t.ok(r.id && r.name === '夜拍社' && r.members === 2, '建立成功，重複的成員只算一次');
    t.ok(A.createClub(D, { name: '夜拍社', operationId: op }).duplicate, '同一次建立重送不會建兩個');
    t.eq(A.createClub(D, { name: '夜拍社' }).status, 409, '已經有同名的社團 → 409');
    const c = A.community(D, r.id);
    t.ok(c.mine && c.owner === 'me' && !c.archived && c.gen === 'user' && !c.basis, '你建立的：owner = me，不標「依資料整理」');
    t.eq(c.members.map((m) => m.id + ':' + m.how).sort(), ['c_a:invite', 'c_b:invite', 'me:owner'], '你是建立者，兩位角色是你邀請的');
    t.ok(c.members.filter((m) => m.id !== 'me').every((m) => m.ai), '成員除了你都標 AI');
    t.ok(A.communities(D).some((x) => x.id === r.id && x.joined && x.mine), '列表裡有，算你加入的');
    const solo = A.createClub(D, { name: '還沒邀人' });
    t.ok(A.communities(D).some((x) => x.id === solo.id && x.members === 1), '還沒邀人的社團也列出來（以前少於兩位成員的不列）');
    t.ok(/兩位以上的角色成員/.test(A.community(D, solo.id).threadNote), '照實說要兩位以上的角色才會有討論串');
    t.eq(A.join(D, r.id, false).status, 400, '建立者不能退出自己的社團（可以封存）');
    t.eq(A.editClub(D, 'cm_photo', { name: '改名' }).status, 403, '依資料整理的小組不能改');
    t.eq(A.editClub(D, r.id, { name: '夜拍', base: { name: '別處的名字', topic: '夜景', about: c.about } }).status, 409, '打開編輯後別處改過 → 409，不蓋掉');
    const e = A.editClub(D, r.id, { name: '夜拍俱樂部', about: '城市夜景', members: ['c_a', 'official_xiatang'], base: { name: '夜拍社', topic: '夜景', about: c.about } });
    t.ok(e.added === 1 && e.removed === 1, '編輯：邀請夏棠、移出沈霖');
    const c2 = A.community(D, r.id);
    t.ok(c2.name === '夜拍俱樂部' && c2.about === '城市夜景' && c2.topic === '夜景', '名稱、介紹改了，沒給的主題留著');
    t.eq(c2.members.map((m) => m.id).sort(), ['c_a', 'me', 'official_xiatang'], '成員照改');
    D.db.run("UPDATE an_accounts SET active = 0 WHERE id = 'official_xiatang'");
    A.editClub(D, r.id, { members: ['c_a'] });
    t.ok(D.db.get("SELECT 1 x FROM an_members WHERE community = ? AND account = 'official_xiatang'", r.id), '停用的角色不在選單上，存檔不會把 TA 移出（TA 回來就恢復）');
    D.db.run("UPDATE an_accounts SET active = 1 WHERE id = 'official_xiatang'");
  }

  t.section('K1 封存：不刪任何東西、照樣可以讀；不能發文；成員驅動的討論串不再排；可以恢復');
  {
    const llm = mkLlm();
    const D = mkD({ llm });
    A.sync(D);
    const r = A.createClub(D, { name: '夜拍社', topic: '夜景', about: '週末一起拍城市的夜景 https://example.com/x', members: ['c_a', 'c_b'] });
    D.db.run('UPDATE an_communities SET last_thread = ? WHERE id <> ?', T0, r.id);   // 只讓你的社團排到
    const acc = A.lib.accounts(D.db), b = A.lib.blocks(D.db), cf = A.cfg(D.db);
    const plan = () => A._.planSlots(D, { acc, b, cfg: cf, spread: [], sched: [], day: {} }).filter((s) => s.kind === 'thread');
    const th = plan();
    t.ok(th.length === 1 && th[0].community === r.id && th[0].who.every((w) => ['c_a', 'c_b'].includes(w)), '你邀請的成員開討論串（N8 的 thread 格子）');
    t.ok(/使用者建立的社團「夜拍社」/.test(th[0].desc) && /夜景/.test(th[0].desc) && /週末一起拍城市的夜景/.test(th[0].desc) && !/example\.com/.test(th[0].desc), '照你寫的名稱、主題、介紹開話題（網址換掉）');
    t.ok(/^你建立的社團「夜拍社」的主題和介紹$/.test(th[0].facts[0]), '根據寫成「你建立的社團…的主題和介紹」');
    const res = await A.tick(D);
    const tp = D.db.get("SELECT * FROM an_posts WHERE community = ? AND gen = 'ai'", r.id);
    t.ok(tp && res.kinds && res.kinds.thread === 1 && JSON.parse(tp.basis).facts[0].includes('夜拍社'), '真的寫成一串（AI 生成，附根據）');
    A.write(D, { text: '有人想去港口拍嗎', community: r.id });
    const before = cnt(D.db, 'SELECT COUNT(*) n FROM an_posts WHERE community = ?', r.id);
    const a = A.archiveClub(D, r.id, true);
    t.ok(a.archived && D.db.get('SELECT archived_at FROM an_communities WHERE id = ?', r.id).archived_at === T0, '封存：記下時間');
    t.eq(A.archiveClub(D, 'cm_photo', true).status, 403, '依資料整理的小組不能封存');
    const c = A.community(D, r.id);
    t.ok(c && c.archived && c.archivedAt === T0 && c.posts.length === before && c.members.length === 3, '封存後仍然可讀：' + c.posts.length + ' 則討論、' + c.members.length + ' 位成員都在');
    t.ok(A.communities(D).some((x) => x.id === r.id && x.archived), '列表裡還在（標已封存）');
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_comments WHERE post = ?', tp.id), 1, '討論串底下的留言也在');
    t.ok(A.exportAll(D.db).an_communities.some((x) => x.id === r.id && x.archived_at === T0), '匯出帶得到');
    t.eq(A.write(D, { text: '還能發嗎', community: r.id }).status, 409, '封存後不能發文（409）');
    t.eq(A.join(D, r.id, true).status, 409, '封存後不能加入或退出');
    t.eq(A.editClub(D, r.id, { name: '新名字' }).status, 409, '封存後不能編輯');
    t.ok(/封存/.test(c.threadNote), '照實說不會再有新的討論串');
    D.db.run('UPDATE an_communities SET last_thread = 0 WHERE id = ?', r.id);
    t.eq(plan().length, 0, '封存的社團不再排討論串');
    t.eq(A.archiveClub(D, r.id, false).archived, false, '恢復');
    t.ok(!A.community(D, r.id).archived && plan().length === 1, '恢復後又會排');
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_posts WHERE community = ?', r.id), before, '整個過程一則貼文都沒少');
  }

  t.section('K1 畫面：社團頁用 AN.page、44px、沒有他／她、載入順序');
  {
    const fs = require('fs');
    const src = fs.readFileSync(path.join(t.root, 'os/angel/an-club.js'), 'utf8');
    const css = fs.readFileSync(path.join(t.root, 'os/angel/angel.css'), 'utf8');
    const html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8');
    const strs = (src.match(/'[^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strs.replace(/其他/g, '')), '畫面文字沒有「他／她」（「其他」不算）');
    t.ok(/AN\.page\(\{/.test(src) && /AN\.pageBtn\('community'/.test(src), '社團頁用 AN.page，討論用共用的游標');
    t.ok(/AN\.gone\('community'\)/.test(src) && /AN\.gone\('bad'\)/.test(src), '找不到、代號不對都照實說');
    t.ok(/依資料整理/.test(src) && /AI 生成/.test(src), '標示「依資料整理」，也說討論是 AI 生成');
    t.ok(/\.an-cl-b\.an-btn[^{]*\{[^}]*height: 44px/.test(css) && /\.an-cl-new \{[^}]*min-height: 44px/.test(css), '按鈕至少 44px');
    const ip = html.indexOf('angel/an-people.js'), ic = html.indexOf('angel/an-club.js'), ib = html.indexOf('angel/an-main.js');
    t.ok(ip > 0 && ic > ip && ib > ic, 'an-club.js 排在 an-people.js 後面、an-main.js 前面');
    t.ok(/\/api\/an\/community'/.test(src) && /\/edit'/.test(src) && /\/archive'/.test(src), '建立、編輯、封存都打真的路由');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    t.ok(/^wrap\(/.test(socialRoutes.post('community')) && /\/api\/an\/community\/:id\/edit"/.test(app) && /\/api\/an\/community\/:id\/archive"/.test(app) && /N\.createClub\(D, b\)\)/.test(socialRoutes.post('community')), 'index.app.js 有三條路由，寫入包在交易裡');
  }

  t.section('匯出與回滾：只動 an_* 和 an:*');
  {
    const D = mkD();
    await A.tick(D);
    D.db.setSetting('other:key', 1);
    D.db.run("INSERT INTO posts(id, text) VALUES('moment1', '朋友圈')");
    const ex = A.exportAll(D.db);
    t.ok(A.TABLES.every((k) => Array.isArray(ex[k])) && ex.an_accounts.length === 6, '匯出每張表');
    A.rollback(D.db);
    t.eq(D.db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'an_%'").length, 0, 'an_* 都刪了');
    t.eq(D.db.getSetting('an:cfg', null), null, 'an:* 設定清掉');
    t.eq(D.db.getSetting('other:key', 0), 1, '其他設定還在');
    t.eq(D.db.get('SELECT COUNT(*) n FROM posts').n, 1, '朋友圈資料還在');
    A.migrate(D.db);
    t.eq(D.db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'an_%'").length, A.TABLES.length, '回滾後可以重新建立');
  }

  t.section('小工具');
  {
    t.ok(A._.inWindow(new Date(2026, 0, 1, 23, 30).getTime(), '23:00', '08:00') && !A._.inWindow(new Date(2026, 0, 1, 12, 0).getTime(), '23:00', '08:00'), '安靜時段可以跨午夜');
    t.ok(A._.similar('今天天氣很好', '今天天氣很好呀') > 0.8 && A._.similar('今天天氣很好', '晚上去練團') < 0.2, '相似度');
    t.eq(A._.pickJson('前言 {"a":1} 後記').a, 1, '從模型回覆裡挑出 JSON');
  }

  t.section('角色主頁（N7）：封面、精選只取真的貼文，只有你的角色可以設定；連到生命檔案／TA 的手機／聊天的條件');
  {
    const fs = require('fs');
    const D = mkD(), db = D.db;
    A.sync(D);
    const H = 36e5, DAYMS = 864e5;
    const post = (id, author, at, o = {}) => db.run('INSERT INTO an_posts(id, author, kind, text, gen, vis, deleted, expires_at, created_at) VALUES(?,?,?,?,?,?,?,?,?)', id, author, o.kind || 'post', o.text || ('貼文 ' + id), o.gen || 'ai', o.vis || 'public', o.deleted ? 1 : 0, o.exp || null, at);
    const likes = (id, n) => { for (let i = 0; i < n; i++) db.run("INSERT INTO an_reacts(post, actor, kind, created_at) VALUES(?, ?, 'like', ?)", id, 'x' + i, T0); };
    let a = A.account(D, 'c_a');
    t.ok(a.prof && a.prof.can === true && a.prof.links.ok === true, '你的角色：可以設定、有生命檔案／手機／聊天的出口');
    t.eq([a.prof.cover.kind, a.prof.coverBy, a.prof.featured.length, a.prof.featBy], ['auto', 'default', 0, ''], '沒有頭像、沒有讚：封面用帳號顏色，沒有精選（不補）');
    t.eq(A.account(D, 'official_xiatang').prof.links, { ok: false, why: 'other' }, '不是你的角色：照實說為什麼沒有出口');
    t.eq(A.account(D, 'npc:lin').prof.links, { ok: false, why: 'npc' }, '新霓市居民：沒有生命檔案、手機、聊天');
    t.eq(A.account(D, 'news').prof.links, { ok: false, why: 'sys' }, '城市新聞：系統帳號');
    t.ok(!A.account(D, 'official_xiatang').prof.can && !A.account(D, 'official_xiatang').prof.palettes, '不是你的角色：不能設定、不給配色');
    t.ok(!A.account(D, 'me').prof, '你自己的帳號不帶角色主頁的資料（我的空間另外一套）');
    // 精選（自動）：最近 7 天按讚最多的一則；限時動態、刪掉的、只有 TA 自己看得到的、7 天以前的都不算
    post('pf1', 'c_a', T0 - 2 * DAYMS); likes('pf1', 3);
    post('pf2', 'c_a', T0 - 1 * DAYMS); likes('pf2', 1);
    post('pf3', 'c_a', T0 - 10 * DAYMS); likes('pf3', 9);
    post('pf4', 'c_a', T0 - H, { kind: 'story', exp: T0 + H }); likes('pf4', 8);
    post('pf5', 'c_a', T0 - H, { deleted: true }); likes('pf5', 8);
    post('pf6', 'c_a', T0 - H, { vis: 'private' }); likes('pf6', 8);
    post('pfb', 'c_b', T0 - H); likes('pfb', 2);
    a = A.account(D, 'c_a');
    t.eq([a.prof.featured.map((p) => p.id), a.prof.featBy, a.prof.featured[0].likes, a.prof.featured[0].genLabel], [['pf1'], 'likes', 3, 'AI 生成'], '自動精選＝最近 7 天最多讚（真的計數）、貼文照舊標「AI 生成」');
    t.eq(A.account(D, 'official_xiatang').prof.featured.length, 0, '別的角色沒有讚：沒有精選');
    // 設定只收你的角色
    t.eq(A.setProf(D, 'official_xiatang', { rev: 0, feat: [] }).status, 403, '官方角色（不是你的）403');
    t.eq(A.setProf(D, 'npc:lin', { rev: 0, cover: { kind: 'auto' } }).status, 403, '新霓市居民 403');
    t.eq(A.setProf(D, 'news', { rev: 0, feat: [] }).status, 403, '城市新聞 403');
    t.eq(A.setProf(D, 'nobody', { rev: 0 }), null, '找不到的帳號回 null（路由 404）');
    const before = JSON.stringify(db.all('SELECT * FROM settings ORDER BY key'));
    const bad = [
      [{ feat: [] }, 409, '沒帶 rev'], [{ rev: 3, feat: [] }, 409, 'rev 對不上'],
      [{ rev: 0, feat: ['pf1', 'pf2', 'pf3', 'pfb'] }, 400, '超過 3 則'], [{ rev: 0, feat: ['pfb'] }, 400, '別的角色的貼文'],
      [{ rev: 0, feat: ['pf4'] }, 400, '限時動態'], [{ rev: 0, feat: ['pf5'] }, 404, '刪掉的'], [{ rev: 0, feat: ['pf6'] }, 400, '你看不到的'],
      [{ rev: 0, feat: ['nope'] }, 404, '不存在的'], [{ rev: 0, feat: ['a b'] }, 400, '代號格式'], [{ rev: 0, feat: 'pf1' }, 400, '不是陣列'],
      [{ rev: 0, cover: { kind: 'avatar' } }, 400, '沒有頭像卻選頭像'], [{ rev: 0, cover: { kind: 'color', i: 9 } }, 400, '沒有這組配色'], [{ rev: 0, cover: { kind: 'image', url: '/uploads/x.png' } }, 400, '不收別的圖片']
    ];
    bad.forEach(([b, code, why]) => { const r = A.setProf(D, 'c_a', b); t.eq(r && r.status, code, '不合格：' + why + ' → ' + code); });
    t.eq(JSON.stringify(db.all('SELECT * FROM settings ORDER BY key')), before, '不合格的都沒有寫入，也沒有默默截斷');
    t.ok(/最多 3 則（現在選了 4 則）/.test(A.setProf(D, 'c_a', { rev: 0, feat: ['pf1', 'pf2', 'pf3', 'pfb'] }).error), '超過時照實說選了幾則');
    let r = A.setProf(D, 'c_a', { rev: 0, feat: ['pf2', 'pf3', 'pf2'], cover: { kind: 'color', i: 1 } });
    t.eq([r.ok, r.rev, r.feat], [true, 1, ['pf2', 'pf3']], '存好：重複的去掉、照你排的順序');
    a = A.account(D, 'c_a');
    t.eq([a.prof.featured.map((p) => p.id), a.prof.featBy, a.prof.cover, a.prof.coverBy, a.prof.rev, a.prof.palettes.length], [['pf2', 'pf3'], 'you', { kind: 'color', i: 1 }, 'you', 1, 4], '主頁讀到你挑的精選和配色（7 天以前的也可以挑）');
    t.eq(A.setProf(D, 'c_a', { rev: 0, feat: [] }).status, 409, '另一個視窗拿舊的 rev 存：409，不蓋掉');
    // 精選的貼文被刪了：讀取不改設定，照實回 featGone
    db.run("UPDATE an_posts SET deleted = 1 WHERE id = 'pf2'");
    const s0 = JSON.stringify(db.getSetting('an:prof', null));
    a = A.account(D, 'c_a');
    t.eq([a.prof.featured.map((p) => p.id), a.prof.featGone], [['pf3'], 1], '刪掉的那則不顯示、回 featGone');
    t.eq(JSON.stringify(db.getSetting('an:prof', null)), s0, '讀取不改設定（你按了才重挑）');
    // 封鎖：主頁不放精選
    db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_a', 'block', ?)", T0);
    t.eq(A.account(D, 'c_a').prof.featured.length, 0, '封鎖時不顯示精選');
    db.run("DELETE FROM an_blocks WHERE target = 'c_a'");
    // 頭像：有頭像時預設用頭像當封面，也能選
    db.run("UPDATE an_accounts SET avatar = '/uploads/cb.png' WHERE id = 'c_b'");
    const b0 = A.account(D, 'c_b');
    t.eq([b0.prof.cover, b0.prof.avatar, b0.prof.coverBy], [{ kind: 'avatar' }, true, 'default'], '有頭像：預設封面是 TA 的頭像（既有的圖片，不生成）');
    t.eq(A.setProf(D, 'c_b', { rev: 0, cover: { kind: 'avatar' } }).rev, 1, '可以明確選頭像');
    db.run("UPDATE an_accounts SET avatar = NULL WHERE id = 'c_b'");
    t.eq(A.account(D, 'c_b').prof.cover, { kind: 'auto' }, '頭像拿掉後：不顯示壞圖，回到帳號顏色');
    // 清理舊貼文不刪你挑的精選
    post('pfold', 'c_a', T0 - 40 * DAYMS); post('pfold2', 'c_a', T0 - 40 * DAYMS + 1);
    r = A.setProf(D, 'c_a', { rev: 1, feat: ['pf3', 'pfold'] });
    t.eq(r.rev, 2, '挑一則很舊的當精選');
    db.raw.exec('BEGIN'); for (let i = 0; i < 820; i++) post('pfn' + i, 'npc:lin', T0 - 5 * DAYMS + i); db.raw.exec('COMMIT');
    A._.prune(D);
    t.ok(!!db.get("SELECT id FROM an_posts WHERE id = 'pfold'") && !db.get("SELECT id FROM an_posts WHERE id = 'pfold2'"), '清理舊貼文：你挑的精選留著，旁邊沒人碰過的舊貼文照常清掉');
    // 都改回預設：不留一筆空的
    r = A.setProf(D, 'c_a', { rev: 2, cover: null, feat: [] });
    t.eq([r.rev, Object.keys(db.getSetting('an:prof', {}).chars).sort()], [0, ['c_b']], '全部改回預設：這位的設定拿掉（rev 回 0）');
    t.eq(A.account(D, 'c_a').prof.featBy, 'likes', '回到自動的「最多讚」');
    // 上限：照實說，不擠掉別位的
    const chars = db.getSetting('an:prof', {}).chars;
    for (let i = 0; i < A.PROF_MAX; i++) chars['z' + i] = { cover: { kind: 'auto' }, feat: [], rev: 1, at: 1 };
    db.setSetting('an:prof', { v: 1, chars });
    r = A.setProf(D, 'c_a', { rev: 0, cover: { kind: 'auto' } });
    t.ok(r.status === 409 && /上限/.test(r.error) && Object.keys(db.getSetting('an:prof', {}).chars).length === A.PROF_MAX + 1, '設定滿 ' + A.PROF_MAX + ' 位：409 照實說，不擠掉別位');
    t.eq(A.setProf(D, 'c_b', { rev: 1, cover: { kind: 'color', i: 0 } }).rev, 2, '已經有設定的那位照樣能改');
    // 壞資料：讀取時當作沒設定
    db.setSetting('an:prof', { v: 1, chars: { c_a: { cover: { kind: 'zzz' }, feat: 'pf1', rev: 'x' } } });
    a = A.account(D, 'c_a');
    t.eq([a.prof.cover.kind, a.prof.coverBy, a.prof.featBy, a.prof.rev], ['auto', 'default', 'likes', 0], '壞掉的設定讀起來就是預設');
    db.setSetting('an:prof', [1, 2]);
    t.eq(A.account(D, 'c_a').prof.rev, 0, '整個格式不對也照樣讀得出來');
    // 匯出、回滾
    A.setProf(D, 'c_a', { rev: 0, feat: ['pf1'] });
    t.ok(A.exportAll(db).prof && A.exportAll(db).prof.chars.c_a.feat[0] === 'pf1', '匯出帶 an:prof');
    A.rollbackProf(db);
    t.ok(db.getSetting('an:prof', null) === null && !!db.get("SELECT id FROM an_posts WHERE id = 'pf1'"), 'rollbackProf 只刪 an:prof，貼文都在');
    // 畫面與路由（原始碼）
    const src = fs.readFileSync(path.join(t.root, 'os/angel/an-people.js'), 'utf8');
    const css = fs.readFileSync(path.join(t.root, 'os/angel/angel.css'), 'utf8');
    const html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const strs = (src.match(/'[^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strs.replace(/其他/g, '')), '畫面文字沒有「他／她」（「其他」不算）');
    t.ok(/AN\.page\(\{[\s\S]*cls: 'an-prof'/.test(src) && /AN\.pageBtn\('author'/.test(src), '角色主頁用 AN.page，貼文用共用的游標');
    t.ok(/'LifeFile\.html\?c='/.test(src) && /'warmth\.life\.char'/.test(src), '「生命檔案」打開 LifeFile.html（sessionStorage 和 ?c= 都帶角色）');
    t.ok(/'TaPhone\.html\?c='/.test(src) && /'warmth\.taphone\.char'/.test(src) && !/\/phone'/.test(src), '「TA 的手機」只打開 TaPhone.html，鎖不鎖由那一頁照原本的規則決定（這裡不讀手機內容）');
    t.ok(/home\?view=conversation/.test(src) && /conversationIntent\.send/.test(src), '「和 TA 聊天」走既有的聊天室入口');
    t.ok(/\/prof'/.test(src) && /^action\(/.test(socialRoutes.post('account/:id/prof')) && /D\.db\.tx\(\(\) => N\.setProf\(D/.test(socialRoutes.post('account/:id/prof')), '設定路由寫入包在交易裡');
    t.ok(/\.an-pf-go \{[^}]*min-height: 64px/.test(css) && /\.an-sp-blk \.an-sec \.an-link \{[^}]*min-height: 44px/.test(css), '出口按鈕、編輯主頁至少 44px');
    const worker=fs.readFileSync(path.join(t.root,'sw.js'),'utf8');
    // Check the files the visitor actually receives, including same-size updates.
    const pins=JSON.parse(worker.match(/^const ANGEL_THREAD_FILES = (\[.*\]);/m)?.[1]||'[]');
    const matches=['Angel.html','angel/an-core.js','angel/an-people.js','angel/an-space.js','angel/an-feed.js'].every(file=>{
      const tags=pins.filter(([url])=>url.split('?')[0]==='os/'+file);
      if(tags.length!==1)return false;
      const [[url,length,digest]]=tags;
      if(file!=='Angel.html' && (!/\?v=[a-zA-Z0-9_-]+$/.test(url)||!html.includes('src="'+url.slice(3)+'"')))return false;
      const bytes=fs.readFileSync(path.join(t.root,'os',file));
      return bytes.length===length && require('node:crypto').createHash('sha256').update(bytes).digest('hex')===digest;
    });
    t.ok(matches && /angel\/angel\.css\?v=20261230sora/.test(html), '核對人物、主頁、貼文、共用程式的版本網址和離線內容');
    const angelAssets=[...html.matchAll(/(?:href|src)="(angel\/[^"?]+\.(?:js|css)\?v=[^"]+)"/g)].map(m=>'os/'+m[1]);
    t.ok(angelAssets.length>=10&&angelAssets.every(p=>worker.includes(JSON.stringify(p))),'Angel.html 的每個版本化腳本和樣式都使用與離線快取相同的網址');
    t.ok(angelAssets.includes('os/angel/an-fm.js?v=20261221dial')&&worker.includes('"os/air/album-list.mjs"')&&worker.includes('"os/angel/special.mjs"')&&worker.includes('"os/angel/ensemble.mjs"')&&worker.includes('"os/angel/partners.mjs"')&&worker.includes('"os/angel/relay.mjs"')&&worker.includes('"os/angel/relay-engine.mjs"')&&worker.includes('"os/angel/playlist.mjs"')&&worker.includes('"os/air/story.mjs"')&&worker.includes('"os/air/offline-story.mjs"')&&worker.includes('"os/air/original.mjs"')&&!worker.includes('"os/air/weather.mp3"')&&worker.includes('"os/air/letters.mjs"')&&!worker.includes('"os/air/letters.mp3"'),'特輯更新同時提供播放器與獨立編輯器');
    t.ok(worker.includes('"os/angel/recording.mjs"')&&worker.includes('"os/air/voiceover.mjs"')&&worker.includes('"os/air/compressed.mjs"')&&worker.includes('"os/air/album.mjs"'),'電台匯出與共用配樂編碼可離線開啟');
    t.ok(['dial.css','dial.mjs','dial-plan.mjs','dial-engine.mjs','dial-point.mjs','dial-carry.mjs'].every(name=>worker.includes(JSON.stringify('os/air/'+name))),'時刻電台的排播、播放和樣式一起更新');
    t.ok(angelAssets.includes('os/angel/an-library.js?v=20261220lineup')&&worker.includes('"os/angel/lineup.mjs"')&&worker.includes('"os/angel/shelf.mjs"'),'原創連播與收聽清單可一併快取');
  }

  // ---------- K2：社團活動（開始時間、真的表態、改期只通知一次、退社後不提醒） ----------
  // 假模型：照格子回 JSON；活動表態的格子照名字給 stance（江嶼 agree、沈霖 disagree），每句都不一樣（避開「太像」）
  function mkRsvpLlm(stanceOf) {
    const calls = [], pool = Array.from('山海雲霧燈橋巷貓狗茶書紙筆窗門鐘月星花草樹葉河岸船帆沙石鹽糖鍋碗盤刀線針布鞋帽傘雨雪冰火煙光影聲琴鼓弦歌舞畫框牆磚瓦屋頂樓梯車站票路口市場');
    let seed = 11, u = 0;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    return {
      calls,
      stream: async (req) => {
        calls.push(req);
        const ids = [...req.system.matchAll(/^(s\d+)｜(.+?)（共 (\d+) 句，依序由 (.+?) 說/mg)].map((m) => ({ id: m[1], desc: m[2], who: m[4].split('→') }));
        const out = {};
        ids.forEach((s) => { out[s.id] = s.who.map((w) => ({ who: w, text: w + '：' + Array.from({ length: 12 }, () => pool[Math.floor(rnd() * pool.length)]).join('') + (++u), stance: /要不要來/.test(s.desc) ? (stanceOf ? stanceOf(w) : 'neutral') : 'neutral' })); });
        return JSON.stringify(out);
      }
    };
  }
  // 一個你建立的社團（江嶼、沈霖），和一個在明天 19:30 開始的活動
  function mkClub(o = {}) {
    const D = mkD({ llm: o.llm });
    A.sync(D);
    A.setCfg(D.db, { freq: 'high' });
    const club = A.createClub(D, { name: '河堤散步社', topic: '散步', members: ['c_a', 'c_b'] });
    const at = new Date(2026, 11, 15, 19, 30).getTime();
    const w = A.write(D, { event: true, community: club.id, title: '河堤夜走', text: '帶一件外套，七點半在橋下集合', startsAt: at, vis: 'public' });
    return { D, club: club.id, at, ev: w.event, post: w.id };
  }
  const notices = (D, ev, acc) => D.db.all("SELECT note FROM an_log WHERE act = 'event_notice' AND target = ? AND actor = ? ORDER BY created_at", ev, acc).map((r) => r.note);

  t.section('K2 遷移 an:mig:events：先看 PRAGMA 再 ALTER an_events（community、starts_at、ver）、建 an_rsvp；舊資料不動；回滾只刪 an_rsvp');
  {
    const cols = (db) => db.all('PRAGMA table_info(an_events)').map((r) => r.name);
    const db = mkDb();
    db.raw.exec("CREATE TABLE an_events (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', src TEXT NOT NULL, ref TEXT, actors TEXT NOT NULL DEFAULT '[]', spread INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);");
    db.run("INSERT INTO an_events VALUES('ev_old','舊的活動','週末市集','user','ap_x','[\"me\"]',1,5)");
    t.ok(!cols(db).includes('starts_at'), '前提：舊表沒有 starts_at');
    A.migrate(db);
    t.ok(['community', 'starts_at', 'ver'].every((c) => cols(db).includes(c)), 'migrate 後多了 community、starts_at、ver');
    t.ok(db.get("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'an_rsvp'") && db.getSetting('an:mig:events', null), '建了 an_rsvp，記下 an:mig:events');
    t.eq(db.get("SELECT title, body, spread, community, starts_at, ver FROM an_events WHERE id = 'ev_old'"), { title: '舊的活動', body: '週末市集', spread: 1, community: null, starts_at: null, ver: 1 }, '舊的活動一個字不動；ver 預設 1，其他新欄位是 NULL');
    const spy = [], raw = db.raw, wrapped = Object.assign({}, db, { raw: { exec: (s) => { spy.push(s); return raw.exec(s); } } });
    A.migrate(wrapped);
    t.ok(!spy.some((s) => /ALTER/i.test(s)), '再跑一次：欄位已經有了，不會再 ALTER');
    db.run("INSERT INTO an_rsvp(event, account, state, gen, updated_at) VALUES('ev_old','me','yes','user',1)");
    const r = A.rollbackStep(db, 'events');
    t.eq(r.dropped, ['an_rsvp'], 'rollbackStep(events) 只刪 an_rsvp');
    t.ok(db.getSetting('an:mig:events', null) === null && cols(db).includes('starts_at') && db.get("SELECT id FROM an_events WHERE id = 'ev_old'"), '只刪鍵和 an_rsvp；新欄位和活動都留著（舊程式會忽略）');
    A.migrate(db);
    t.ok(db.getSetting('an:mig:events', null) && db.get("SELECT name FROM sqlite_master WHERE name = 'an_rsvp'"), '之後再 migrate：重新建 an_rsvp、記下，不重複加欄位');
  }

  t.section('K2 發起社團活動：要是成員、要有開始時間；寫進 an_events 的 community／starts_at／ver；發起人預設「會到」；重送不重複');
  {
    const { D, club, at, ev, post } = mkClub();
    const e = D.db.get('SELECT * FROM an_events WHERE id = ?', ev);
    t.eq([e.community, e.starts_at, e.ver, e.src], [club, at, 1, 'user'], 'an_events 記下社團、開始時間、第 1 版');
    t.eq(D.db.get('SELECT community, event, vis FROM an_posts WHERE id = ?', post), { community: club, event: ev, vis: 'public' }, '活動貼文發在社團討論裡、一律公開');
    t.eq(D.db.get("SELECT state, gen, ver FROM an_rsvp WHERE event = ? AND account = 'me'", ev), { state: 'yes', gen: 'user', ver: 1 }, '發起人：你自己的「會到」（gen user）');
    const bad = (p) => { const r = A.write(D, Object.assign({ event: true, community: club, title: '再一場', text: '再一場', vis: 'public' }, p)); return [r.status || 0, r.field || '']; };
    t.eq(bad({}), [400, 'startsAt'], '社團活動沒寫開始時間 → 400');
    t.eq(bad({ startsAt: T0 - 6e4 }), [400, 'startsAt'], '開始時間在過去 → 400');
    t.eq(bad({ startsAt: T0 + 400 * 864e5 }), [400, 'startsAt'], '超過一年 → 400');
    t.eq(bad({ startsAt: at, quote: post }), [400, ''], '活動不能引用貼文（原本的規則照舊）');
    const other = A.createClub(D, { name: '別人的', members: ['c_a'] });
    t.eq(A.write(D, { event: true, community: 'cm_none', title: 'x', text: 'x', startsAt: at }).error, '找不到這個社群', '找不到社群照實說');
    A.archiveClub(D, other.id, true);
    t.eq(A.write(D, { event: true, community: other.id, title: 'x', text: 'x', startsAt: at }).status, 409, '封存的社團不能發起活動');
    const op = 'k2op_' + 'b'.repeat(20), p1 = A.write(D, { event: true, community: club, title: '週三早餐', text: '週三早餐', startsAt: at + 864e5, vis: 'public', operationId: op });
    const p2 = A.write(D, { event: true, community: club, title: '週三早餐', text: '週三早餐', startsAt: at + 864e5, vis: 'public', operationId: op });
    t.ok(p2.duplicate && p2.event === p1.event && cnt(D.db, "SELECT COUNT(*) n FROM an_events WHERE title = '週三早餐'") === 1, '同一個 operationId 重送：不重複建立');
    t.eq(A.write(D, { event: true, community: club, title: '週三早餐', text: '週三早餐', startsAt: at + 2 * 864e5, vis: 'public', operationId: op }).status, 409, '同一個 operationId 但時間不一樣：409，不蓋掉');
    const c = A.community(D, club);
    t.ok(c.canEvent && c.events.length === 2 && c.events[0].id === ev && c.events[0].when === '12/15（週二）19:30', '社團頁回活動（照開始時間）、可以發起：' + JSON.stringify(c.events.map((x) => x.when)));
    const lst = A.events(D).find((x) => x.id === ev);
    t.ok(lst && lst.startsAt === at && /社團「河堤散步社」/.test(lst.srcLabel) && /19:30 開始/.test(lst.srcLabel), '「事件」分頁的來源寫出社團和時間：' + (lst && lst.srcLabel));
    const mv = c.events[0];
    t.eq([mv.counts.yes, mv.counts.waiting, mv.rsvps.length], [1, 2, 3], '表態彙總只算成員：你會到，兩位角色還沒回覆');
    t.ok(mv.rsvps.filter((r) => r.who.id !== 'me').every((r) => r.state === '' && r.label === '還沒回覆' && !r.genLabel), '還沒回覆的角色不會被當成「會到」，也沒有 AI 標示');
  }

  t.section('K2 角色的表態只來自 TA 在活動貼文下真的寫成的留言（AI 生成），只有成員；你的表態是你自己按的');
  {
    const llm = mkRsvpLlm((w) => (w === '江嶼' ? 'agree' : 'disagree'));
    const { D, club, ev, post } = mkClub({ llm });
    D.set(T0 + 6e4);
    const r = await A.tick(D);
    t.ok(r.kinds && r.kinds.reply_me >= 2, 'tick 排了兩格活動表態（reply_me）：' + JSON.stringify(r.kinds));
    const sys = llm.calls[0].system;
    t.ok(/河堤夜走/.test(sys) && /12\/15（週二）19:30/.test(sys) && /agree＝會來/.test(sys) && /"stance":"agree\|disagree\|neutral"/.test(sys), '提示詞有活動名稱、時間和 stance 的意思');
    const rows = D.db.all("SELECT account, state, gen, ver, ref, text FROM an_rsvp WHERE event = ? AND account <> 'me' ORDER BY account", ev);
    t.eq(rows.map((x) => [x.account, x.state, x.gen, x.ver]), [['c_a', 'yes', 'ai', 1], ['c_b', 'no', 'ai', 1]], '江嶼 agree → 會到、沈霖 disagree → 不能來（gen ai、第 1 版）');
    t.ok(rows.every((x) => D.db.get("SELECT 1 AS x FROM an_comments WHERE id = ? AND post = ? AND gen = 'ai' AND author = ? AND text = ?", x.ref, post, x.account, x.text)), '每一筆表態都指到那位角色在活動貼文下真的寫的留言');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE post = ? AND author NOT IN ('c_a','c_b')", post), 0, '不是成員的角色（夏棠、林叔）沒有來表態');
    const v = A.event(D, ev);
    t.ok(v.rsvps.filter((x) => x.gen === 'ai').every((x) => x.genLabel === 'AI 生成' && x.text) && v.counts.yes === 2 && v.counts.no === 1, '畫面資料：角色的表態標「AI 生成」並附那句話；會到 2（含你）、不能來 1');
    D.set(T0 + 20 * 6e4);
    await A.tick(D);
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_comments WHERE post = ? AND gen = 'ai'", post), 2, '同一版回過就不再排（沒有多的留言）');
    t.eq(A.rsvp(D, ev, { state: 'maybe', ver: 1 }).state, 'maybe', '你改成「還不確定」');
    t.eq(D.db.get("SELECT state, gen FROM an_rsvp WHERE event = ? AND account = 'me'", ev), { state: 'maybe', gen: 'user' }, '你的表態是 gen user');
    t.eq(A.rsvp(D, ev, { state: 'going' }).status, 400, '不認得的表態 → 400');
    const noModel = mkClub();   // 沒有模型：角色一筆表態都沒有（不會用範本假裝）
    await A.tick(noModel.D);
    t.eq(cnt(noModel.D.db, "SELECT COUNT(*) n FROM an_rsvp WHERE account <> 'me' AND gen <> ''"), 0, '沒有模型時沒有任何角色表態');
    t.eq(A.event(noModel.D, noModel.ev).counts.waiting, 2, '畫面照實寫「還沒回覆」');
    // 模型沒給 stance：記「留言了，沒說來不來」，不猜
    const llm2 = mkRsvpLlm(() => 'maybe-not-valid'), m2 = mkClub({ llm: llm2 });
    m2.D.set(T0 + 6e4); await A.tick(m2.D);
    const said = A.event(m2.D, m2.ev).rsvps.filter((x) => x.gen === 'ai');
    t.ok(said.length === 2 && said.every((x) => x.state === 'said' && x.label === '留言了，沒說來不來'), '沒有 stance 的留言不被猜成會到或不來');
  }

  t.section('K2 改期：改兩次，每位成員只收到一則最新版本的通知；落後、重複的版本一律不收');
  {
    const llm = mkRsvpLlm((w) => (w === '江嶼' ? 'agree' : 'disagree'));
    const { D, ev, at } = mkClub({ llm });
    D.set(T0 + 6e4); await A.tick(D);   // 第 1 版：兩位角色都表態了
    t.eq(A.reschedule(D, ev, { startsAt: at + 3600e3 }).status, 400, '沒帶版本 → 400');
    const r2 = A.reschedule(D, ev, { startsAt: at + 3600e3, ver: 1 });
    t.eq([r2.ver, r2.startsAt], [2, at + 3600e3], '第一次改：第 2 版');
    const r3 = A.reschedule(D, ev, { startsAt: at + 2 * 3600e3, ver: 2 });
    t.eq(r3.ver, 3, '第二次改：第 3 版');
    t.eq(A.reschedule(D, ev, { startsAt: at + 2 * 3600e3, ver: 2 }).duplicate, true, '同一個改動重送（帶舊版本、時間一樣）：duplicate，不再升版');
    const stale = A.reschedule(D, ev, { startsAt: at + 5 * 3600e3, ver: 1 });
    t.ok(stale.status === 409 && stale.ver === 3, '帶落後的版本改成別的時間：409，不蓋掉（' + stale.error + '）');
    t.eq(D.db.get('SELECT ver, starts_at FROM an_events WHERE id = ?', ev), { ver: 3, starts_at: at + 2 * 3600e3 }, '活動停在第 3 版、最新的時間');
    t.eq(A.rsvp(D, ev, { state: 'no', ver: 2 }).status, 409, '你的表態帶落後的版本：409');
    t.eq(A.tellEvent(D, ev, 'c_a', 2), false, '送入落後的版本（第 2 版）：不收');
    D.set(T0 + 20 * 6e4);
    const tk = await A.tick(D);
    t.eq(tk.told, 2, 'tick：兩位角色各收到一則');
    t.eq(notices(D, ev, 'c_a').length, 1, '江嶼只有一則通知');
    t.eq(notices(D, ev, 'c_b').length, 1, '沈霖只有一則通知');
    t.ok(/第 3 版/.test(notices(D, ev, 'c_a')[0]) && /21:30/.test(notices(D, ev, 'c_a')[0]), '那一則是最新的第 3 版（21:30）：' + notices(D, ev, 'c_a')[0]);
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_log WHERE act = 'event_notice' AND note LIKE '%第 2 版%'"), 0, '第 2 版的通知一則都沒送');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'event'"), 0, '改時間的是你：你自己不會收到改期通知');
    t.eq(A.tellEvent(D, ev, 'c_a', 3), false, '同一版再送一次（重複）：不收');
    D.set(T0 + 40 * 6e4); await A.tick(D);
    t.eq(notices(D, ev, 'c_a').length + notices(D, ev, 'c_b').length, 2, '之後的 tick 不再送');
    const v = A.event(D, ev);
    t.ok(v.ver === 3 && v.notice && v.notice.told === 2 && v.notice.of === 2, '畫面：第 3 版、通知送到 2／2 位');
    // 第 1 版的表態現在是「改期前」：不算進人數；角色照新的時間重新回（提示帶改期前說過的話）
    t.ok(v.rsvps.filter((x) => x.gen === 'ai').every((x) => x.ver === 3 || x.stale), '改期前的表態標 stale：' + JSON.stringify(v.rsvps.map((x) => [x.who.id, x.ver, x.stale])));
    const reSys = llm.calls.map((c) => c.system).filter((x) => /改期前說過/.test(x));
    t.ok(reSys.length >= 1 && reSys.every((x) => /21:30/.test(x)), '重新表態的提示寫「改期前說過」和新的時間');
    t.ok(D.db.all("SELECT ver FROM an_rsvp WHERE event = ? AND account IN ('c_a','c_b')", ev).every((x) => x.ver === 3), '兩位角色都照第 3 版重新表態了');
    // 生成期間改了時間：照舊版本排的那一格寫回來時整格不收
    const m = mkClub({ llm: mkRsvpLlm(() => 'agree') });
    const acc = A.lib.accounts(m.D.db), b = A.lib.blocks(m.D.db);
    m.D.set(T0 + 6e4);
    const slots = A._.planSlots(m.D, { acc, b, cfg: A.cfg(m.D.db), spread: [], sched: [], day: {} }).filter((s) => s.event === m.ev);
    t.ok(slots.length === 2 && slots.every((s) => s.ver === 1 && s.stance), '排出兩格第 1 版的表態');
    A.reschedule(m.D, m.ev, { startsAt: m.at + 3600e3, ver: 1 });
    const got = A._.accept(m.D, slots, JSON.stringify(Object.fromEntries(slots.map((s, i) => [s.id, [{ who: acc.get(s.who[0]).name, text: '我會準時到橋下' + i, stance: 'agree' }]]))), acc);
    got.forEach((x) => A._.put(m.D, x));
    t.eq(cnt(m.D.db, "SELECT COUNT(*) n FROM an_comments WHERE gen = 'ai'"), 0, '落後的版本（第 1 版）寫回來：留言、表態都不收');
    t.eq(cnt(m.D.db, "SELECT COUNT(*) n FROM an_rsvp WHERE gen = 'ai'"), 0, 'an_rsvp 沒有多任何一筆角色表態');
    t.eq(A.reschedule(m.D, m.ev, { startsAt: m.at + 3600e3, ver: 2 }).same, true, '改成一樣的時間：same，不升版');
  }

  t.section('K2 提醒：開始前兩小時內、打開 ANGEL.NET 時提醒一次；改期後照新時間；退社後到了時間也不會提醒');
  {
    const { D, club, ev, at } = mkClub();
    const evNotes = () => D.db.all("SELECT text FROM an_notes WHERE kind = 'event'").map((r) => r.text);
    D.set(at - 3 * 3600e3); await A.tick(D);
    t.eq(evNotes().length, 0, '開始前三小時：還不提醒');
    D.set(at - 3600e3); const r1 = await A.tick(D);
    t.ok(r1.reminded === 1 && /提醒：「河堤夜走」19:30 開始（社團「河堤散步社」）/.test(evNotes()[0] || ''), '開始前一小時：提醒一則：' + evNotes()[0]);
    D.set(at - 1800e3); await A.tick(D);
    t.eq(evNotes().length, 1, '同一版不再提醒');
    A.reschedule(D, ev, { startsAt: at + 3 * 3600e3, ver: 1 });
    D.set(at - 600e3); await A.tick(D);
    t.eq(evNotes().length, 1, '改到三小時後（22:30）：新的時間還沒到提醒範圍');
    D.set(at + 5400e3); await A.tick(D);
    t.ok(evNotes().length === 2 && evNotes().some((x) => /22:30 開始/.test(x)), '照新的時間（22:30）再提醒一次');
    // 生成暫停（一鍵暫停會把 freq 設成 off）：你自己的活動照樣提醒；改期通知、角色表態都停
    const P = mkClub();
    A.setCfg(P.D.db, { freq: 'off' });
    P.D.set(P.at - 3600e3);
    const rp = await A.tick(P.D);
    t.ok(rp.paused && rp.reminded === 1, '暫停中：你的活動提醒照送（跟你設的提醒一樣），其他都停');
    // 關了通知或安靜時段：先不送，開始前還會再看
    const Q = mkClub();
    A.setCfg(Q.D.db, { notify: false });
    Q.D.set(Q.at - 3600e3); await A.tick(Q.D);
    t.eq(cnt(Q.D.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'event'"), 0, '關了主動通知：不寫提醒');
    // 說不能來：不提醒
    const N = mkClub();
    A.rsvp(N.D, N.ev, { state: 'no' });
    N.D.set(N.at - 3600e3); await A.tick(N.D);
    t.eq(cnt(N.D.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'event'"), 0, '你說不能來：不提醒');
    // 退社：在依資料整理的小組裡發起活動，然後退出 → 到了時間不提醒，還沒看的活動通知也拿掉
    const L = mkD();
    A.sync(L);
    const grp = A.communities(L).find((x) => !x.mine && x.members >= 2);
    t.ok(!!grp, '有一個依資料整理的興趣小組：' + (grp && grp.name));
    A.join(L, grp.id, true);
    const lat = new Date(2026, 11, 15, 19, 30).getTime();
    const lw = A.write(L, { event: true, community: grp.id, title: '小組聚會', text: '小組聚會', startsAt: lat, vis: 'public' });
    L.db.run("INSERT INTO an_notes(id, kind, actor, post, text, read, created_at) VALUES('n_old','event',NULL,?,'舊的活動通知',0,1)", lw.id);
    A.join(L, grp.id, false);
    t.eq(L.db.get("SELECT remind FROM an_rsvp WHERE event = ? AND account = 'me'", lw.event).remind, -1, '退社：那個社團的活動提醒取消（remind = -1）');
    t.eq(cnt(L.db, "SELECT COUNT(*) n FROM an_notes WHERE id = 'n_old'"), 0, '還沒看的活動通知拿掉');
    t.eq(L.db.get("SELECT state, gen FROM an_rsvp WHERE event = ? AND account = 'me'", lw.event), { state: 'yes', gen: 'user' }, '你自己的表態留著（不刪你的資料）');
    L.set(lat - 3600e3); await A.tick(L);
    L.set(lat - 600e3); await A.tick(L);
    t.eq(cnt(L.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'event'"), 0, '退社後到了時間也不會提醒');
    t.eq(A.rsvp(L, lw.event, { state: 'yes' }).status, 403, '退社後不能再表態');
    t.ok(!A.community(L, grp.id).canEvent, '退社後不能在那裡發起活動');
    // 就算只把 an_members 那一列刪掉（不走 join），到了時間也只看「現在還是不是成員」
    const M = mkClub();
    M.D.db.run("DELETE FROM an_members WHERE community = ? AND account = 'me'", M.club);
    M.D.set(M.at - 3600e3); await A.tick(M.D);
    t.eq(cnt(M.D.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'event'"), 0, '成員那一列不在了：不提醒');
    // 被移出社團的角色：不再收改期通知
    const E = mkClub();
    A.editClub(E.D, E.club, { members: ['c_a'] });
    A.reschedule(E.D, E.ev, { startsAt: E.at + 3600e3, ver: 1 });
    E.D.set(T0 + 6e4); await A.tick(E.D);
    t.ok(notices(E.D, E.ev, 'c_a').length === 1 && notices(E.D, E.ev, 'c_b').length === 0, '被移出的沈霖不收改期通知，江嶼收一則');
    t.ok(!A.event(E.D, E.ev).rsvps.some((r) => r.who.id === 'c_b'), '表態列表只列現在的成員');
  }

  t.section('K2 行事曆：ywLifeCalAngel 列有開始時間的活動；退社的不列；群聊的群活動（有時間的）也列');
  {
    const fs = require('fs');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const i0 = app.indexOf('function ywLifeCalAngel('), i1 = app.indexOf('\n}\n', i0);
    const cal = new Function('return ' + app.slice(i0, i1 + 2))();
    const { D, club, ev, at } = mkClub();
    const e = { db: D.db };
    const day0 = new Date(2026, 11, 15).getTime(), day1 = day0 + 864e5;
    let rows = cal(e, day0, day1);
    t.eq(rows.map((r) => [r.id, r.src, r.gen, r.who, r.at]), [['event:' + ev, 'event', 'data', 'user', at]], '社團活動排在開始時間那天（依資料整理、你的事）');
    t.ok(/社團「河堤散步社」/.test(rows[0].note) && /你說會到/.test(rows[0].note) && rows[0].ref.community === club, 'note 寫社團和你的表態：' + rows[0].note);
    A.reschedule(D, ev, { startsAt: at + 864e5, ver: 1 });
    t.eq(cal(e, day0, day1).length, 0, '改期到隔天：原本那天不再列');
    t.eq(cal(e, day1, day1 + 864e5).length, 1, '新的那天列出來');
    D.db.run("DELETE FROM an_members WHERE community = ? AND account = 'me'", club);
    t.eq(cal(e, day1, day1 + 864e5).length, 0, '你不在那個社團了：不列');
    D.db.raw.exec("CREATE TABLE conversations (id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT, members TEXT NOT NULL, settings TEXT NOT NULL DEFAULT '{}', last_message_at INTEGER NOT NULL DEFAULT 0, last_read_at INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)");
    D.db.run("INSERT INTO conversations(id, type, title, members, settings, created_at) VALUES('g1','group','夜貓群','[]',?,1)", JSON.stringify({ activities: [{ id: 'ac1', title: '一起看電影', desc: '片單投票', at: 1, startsAt: day1 + 20 * 3600e3, ver: 2, told: 2 }, { id: 'ac2', title: '沒有時間的', at: 1 }] }));
    rows = cal(e, day1, day1 + 864e5);
    t.eq(rows.map((r) => [r.id, r.title, r.gen, r.who]), [['event:group:g1:ac1', '一起看電影', 'data', 'user']], '群活動有開始時間才列；沒時間的不列');
    t.ok(/群聊「夜貓群」的群活動/.test(rows[0].note) && rows[0].ref.conv === 'g1', 'note 寫是哪個群聊');
  }

  t.section('K2 畫面與路由：活動分頁、44px、沒有他／她、表態標 AI 生成、三條路由包在交易裡');
  {
    const fs = require('fs');
    const src = fs.readFileSync(path.join(t.root, 'os/angel/an-club.js'), 'utf8');
    const gi = fs.readFileSync(path.join(t.root, 'os/group-info.js'), 'utf8');
    const css = fs.readFileSync(path.join(t.root, 'os/angel/angel.css'), 'utf8');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8');
    const strs = (x) => (x.match(/'[^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strs(src).replace(/其他/g, '')) && !/[他她]/.test(strs(gi.slice(gi.indexOf('群活動（K2）'), gi.indexOf('// 公告'))).replace(/其他/g, '')), '社團活動、群活動的文字沒有「他／她」');
    t.ok(/label: '活動'/.test(src) && /\/api\/an\/event\/' \+ encodeURIComponent\(e\.id\) \+ '\/rsvp'/.test(src) && /'\/time'/.test(src) && /startsAt: at/.test(src), '社團頁有「活動」分頁，表態、改時間、發起都打真的路由');
    t.ok(/genLabel/.test(src) && /AI 生成/.test(src) && /改期前/.test(src), '角色的表態標 AI 生成；改期前的另外標');
    t.ok(/\.an-ev-seg button \{[^}]*height: 44px/.test(css) && /\.an-field \.an-ev-at \{[^}]*min-height: 46px/.test(css), '表態按鈕 44px、時間欄 46px');
    const commit = socialRoutes.source.slice(socialRoutes.source.indexOf('const commitActivity = async'),socialRoutes.source.indexOf('    post_post:'));
    t.ok(/const result=D\.db\.tx\(write\);[\s\S]*await raw\.flush\(\);[\s\S]*return render\(c,result\);/.test(commit), '活動寫入先執行交易，等儲存完成才回應');
    t.ok(/^action[\s\S]{0,120}commitActivity\(c,D,\(\)=>N\.reschedule/.test(socialRoutes.post('event/:id/time')) && /^action[\s\S]{0,120}commitActivity\(c,D,\(\)=>N\.rsvp/.test(socialRoutes.post('event/:id/rsvp')) && /t\.get\("\/api\/an\/event\/:id"/.test(app), 'index.app.js 有三條路由，寫入包在交易裡');
    t.ok(/^action[\s\S]{0,120}commitActivity\(c,D,\(\)=>N\.checkIn/.test(socialRoutes.post('event/:id/checkin')) && /commitActivity\(c,D,\(\)=>N\.write\(D,input\),render,input\?\.event/.test(socialRoutes.post('post')), '發起活動和報到也要完成交易和儲存');
    t.ok(/an-club\.js\?v=20261222myday/.test(html) && /angel\.css\?v=20261230sora/.test(html), '活動分頁載入有出席功能的版本');
    t.ok(/type="datetime-local"/.test(gi) && /G\.newActivity = function/.test(gi) && /opOf\(a\)/.test(gi), '群活動：開始時間欄、改期通知帶每一版的 operationId');
    t.ok(/\(window\.GR\.newActivity \|\| startActivity\)\(\)/.test(fs.readFileSync(path.join(t.root, 'os/group.js'), 'utf8')), '群聊工具列的「群活動」也走有時間的版本');
  }

  // ---------- K3 讀書會：an_books（an:mig:books）、沒有書不能建立、章節排程進行事曆、討論的每一則都有 basis ----------
  const R3 = require(path.join(t.root, 'yw-angel-room.js'));
  const BOOK_TXT = '序\n寫在前面的幾句話。\n第一章 出發\n' + '海堤很長，風很軟，堤下的礁石上有人在釣魚，一動不動。'.repeat(30) + '\n第二章 燈塔\n' + '燈塔是白色的，比遠遠看著要高，門口的台階上趴著一隻貓。'.repeat(30) + '\n第三章 回程\n回去的路上，天慢慢暗了。\n';
  function mkBookLlm(lines) {
    const calls = [];
    return { calls, name: 'fake', stream: async (req) => { calls.push(req); if (req.signal && req.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); return JSON.stringify({ lines: typeof lines === 'function' ? lines(req) : lines }); } };
  }
  function mkBook(o = {}) {
    const llm = o.llm === undefined ? mkBookLlm([{ who: '江嶼', text: '釣魚的人一動不動，讓我想到暗房裡等顯影的那幾秒。' }, { who: '沈霖', text: '「風很軟」三個字好像一段慢歌的開頭，我想知道主角在等什麼。' }]) : o.llm;
    const D = mkD({ llm });
    D.llmFor = () => (llm ? { llm, route: null } : { llm: null, why: 'no-model' });
    A.sync(D);
    A.setCfg(D.db, { freq: 'normal' });
    const im = R3.importBook(D, { title: '燈塔與貓', text: BOOK_TXT, ref: 'b_local1' });
    const start = T0 + 864e5;
    const club = o.noClub ? null : R3.createBookClub(D, { book: im.id, name: '燈塔讀書會', members: ['c_a', 'c_b'], start, every: 7 });
    return { D, llm, im, club: club && club.id, start };
  }

  t.section('K3 遷移 an:mig:books：先看 PRAGMA 再補欄位、建 an_books；重跑不 ALTER；回滾先匯出再只 DROP an_books');
  {
    const cols = (db) => db.all('PRAGMA table_info(an_books)').map((r) => r.name);
    const db = mkDb();
    db.raw.exec('CREATE TABLE an_books (id TEXT PRIMARY KEY, title TEXT);');
    db.run("INSERT INTO an_books(id, title) VALUES('bk_old','舊的半張表')");
    A.migrate(db);
    t.ok(['text', 'chapters', 'plan', 'progress', 'community', 'hash'].every((c) => cols(db).includes(c)), 'migrate 後補齊 an_books 的欄位：' + cols(db).join(','));
    t.ok(db.getSetting('an:mig:books', null) && A.migrations(db).some((m) => m.name === 'books' && m.done), '記下 an:mig:books');
    t.eq(db.get("SELECT title FROM an_books WHERE id = 'bk_old'").title, '舊的半張表', '原本的那一列不動');
    const names = A.migrations(db).map((m) => m.name);
    t.ok(names.indexOf('books') === names.indexOf('events') + 1, '步驟排在 events 後面：' + names.join(','));
    const spy = [], raw = db.raw, wrapped = Object.assign({}, db, { raw: { exec: (q) => { spy.push(q); return raw.exec(q); } } });
    A.migrate(wrapped);
    t.ok(!spy.some((q) => /ALTER/i.test(q)), '再跑一次：欄位都有了，不會再 ALTER');
    t.ok(A.TABLES.includes('an_books') && Array.isArray(A.exportAll(db).an_books), 'TABLES 有 an_books，整份匯出帶著它');
    const rb = R3.rollbackBooks(db);
    t.eq([rb.export.length, rb.export[0].id, rb.dropped], [1, 'bk_old', ['an_books']], 'rollbackBooks：先匯出（回傳整張表），再只 DROP an_books');
    t.ok(!db.get("SELECT name FROM sqlite_master WHERE name = 'an_books'") && db.getSetting('an:mig:books', null) === null && db.get("SELECT name FROM sqlite_master WHERE name = 'an_rsvp'"), 'an_books 和 an:mig:books 不見了，別的步驟的表都在');
  }

  t.section('K3 沒有匯入的書就不能建立讀書會；書只來自一起看書帶過來的文字；切章照標題');
  {
    const { D, im } = mkBook({ noClub: true });
    const D2 = mkD(); A.sync(D2);
    const none = R3.createBookClub(D2, { book: '', name: '空的讀書會', members: ['c_a'], start: T0 + 864e5, every: 7 });
    t.eq([none.status, none.field], [400, 'book'], '沒有匯入任何書：建立讀書會回 400 field book');
    t.ok(/一起看書/.test(none.error), '照實說要先到「一起看書」帶一本書：' + none.error);
    t.eq(Number(D2.db.get("SELECT COUNT(*) n FROM an_communities WHERE owner = 'me'").n), 0, '也沒有建出空的社團');
    t.eq(R3.createBookClub(D, { book: 'bk_nope', name: 'x', members: [], start: T0 + 864e5, every: 7 }).field, 'book', '指到不存在的書：400 field book');
    t.eq(R3.importBook(D, { title: '範例', text: '燈塔', ref: 'sample' }).status, 400, '一起看書的範例文不收');
    t.eq(R3.importBook(D, { title: '空', text: '   ' }).field, 'text', '沒有內文不收');
    const big = R3.importBook(D, { title: '太長', text: '字'.repeat(R3.BOOK.textMax + 1) });
    t.ok(big.status === 400 && /上限/.test(big.error), '超過字數上限照實說，不默默截斷');
    t.ok(R3.importBook(D, { title: '燈塔與貓', text: BOOK_TXT, ref: 'b_local1' }).duplicate, '同一份文字再帶一次：回原本那本（duplicate），不重存');
    const b = R3.book(D, im.id, true);
    t.eq(b.chapters.map((c) => c.title), ['開頭', '第一章 出發', '第二章 燈塔', '第三章 回程'], '照「第…章」切章，標題前的文字是「開頭」');
    t.ok(b.chapters.every((c, i) => BOOK_TXT.slice(c.from, c.to).length > 0 && (i === 0 || c.from === b.chapters[i - 1].to)) && b.text === BOOK_TXT && b.chapters[3].to === BOOK_TXT.length, '章節首尾相接、涵蓋全文，存的是帶過來的原文');
    const auto = R3.splitChapters('一段一段的文字。\n'.repeat(1200));
    t.ok(auto.length > 1 && auto.every((c) => c.auto) && auto[0].title === '第 1 部分', '沒有章節標題：照段落自動分段（標 auto）');
    t.ok(!R3.book(D, im.id).text, '平常讀書不帶全文；text=1 才帶');
    const bad = (p) => { const r = R3.createBookClub(D, Object.assign({ book: im.id, name: '燈塔讀書會', members: ['c_a'] }, p)); return [r.status || 0, r.field || '']; };
    t.eq(bad({ every: 7 }), [400, 'start'], '沒排第一章的時間 → 400');
    t.eq(bad({ start: T0 - 6e4, every: 7 }), [400, 'start'], '第一章在過去 → 400');
    t.eq(bad({ start: T0 + 864e5, every: 4 }), [400, 'every'], '每幾天一章只能選 1、2、3、5、7、14');
    const c = R3.createBookClub(D, { book: im.id, name: '燈塔讀書會', members: ['c_a', 'c_b'], start: T0 + 864e5, every: 7 });
    t.ok(c.id && D.db.get('SELECT community FROM an_books WHERE id = ?', im.id).community === c.id, '建立讀書會：K1 的社團＋書連到它');
    t.eq(D.db.get('SELECT topic, owner FROM an_communities WHERE id = ?', c.id), { topic: '讀書會', owner: 'me' }, '社團是你建立的，主題「讀書會」');
    t.eq(R3.createBookClub(D, { book: im.id, name: '再一個', members: [], start: T0 + 864e5, every: 7 }).status, 409, '一本書一次只開一個讀書會');
  }

  t.section('K3 章節排程寫進行事曆（ywLifeCalAngel）；你的進度只來自一起看書和你按的「讀完了」');
  {
    const fs = require('fs');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const i0 = app.indexOf('function ywLifeCalAngel('), i1 = app.indexOf('\n}\n', i0);
    const cal = new Function('return ' + app.slice(i0, i1 + 2))();
    const { D, im, club, start } = mkBook();
    const e = { db: D.db };
    const rows = cal(e, start - 864e5, start + 30 * 864e5).filter((r) => r.id.startsWith('book:'));
    t.eq(rows.map((r) => [r.id, r.at]), [0, 1, 2, 3].map((i) => ['book:' + im.id + ':' + (i + 1), start + i * 7 * 864e5]), '每一章排在 start＋i×7 天（四章都在 30 天內）');
    t.ok(rows.every((r) => r.src === 'event' && r.gen === 'data' && r.who === 'user' && r.ref.book === im.id && r.ref.community === club), '依資料整理、你的事、ref 指回書和讀書會');
    t.ok(/讀書會：《燈塔與貓》第一章 出發/.test(rows[1].title) && /讀書會「燈塔讀書會」的章節排程（每 7 天一章）/.test(rows[1].note), '標題和說明：' + rows[1].title + '｜' + rows[1].note);
    R3.setProgress(D, im.id, { done: 2, on: true });
    t.ok(/你讀完這章了/.test(cal(e, start + 7 * 864e5, start + 8 * 864e5)[0].note), '你按了「讀完了」：說明寫出來');
    const p = R3.setPlan(D, im.id, { start: start + 864e5, every: 14 });
    t.eq(p.plan, { start: start + 864e5, every: 14 }, '改排程');
    t.eq(cal(e, start + 15 * 864e5, start + 16 * 864e5).filter((r) => r.id.startsWith('book:')).map((r) => r.id), ['book:' + im.id + ':2'], '改成每 14 天：第 2 章跟著換日子');
    A.archiveClub(D, club, true);
    t.eq(cal(e, start - 864e5, start + 90 * 864e5).filter((r) => r.id.startsWith('book:')).length, 0, '讀書會封存了：行事曆不再列');
    t.eq(R3.setPlan(D, im.id, { start: start + 864e5, every: 7 }).status, 409, '封存後不能改排程');
    A.archiveClub(D, club, false);
    D.db.run("DELETE FROM an_members WHERE community = ? AND account = 'me'", club);
    t.eq(cal(e, start - 864e5, start + 90 * 864e5).filter((r) => r.id.startsWith('book:')).length, 0, '你不在那個社團了：不列');
    const pr = R3.setProgress(D, im.id, { pos: BOOK_TXT.indexOf('第二章') + 50 });
    t.ok(pr.far === BOOK_TXT.indexOf('第二章') + 50 && pr.ch === 3, '一起看書回報的位置 → 讀到第 3 章（開頭算第 1）');
    t.eq(R3.setProgress(D, im.id, { pos: 10 }).far, pr.far, '往回翻：讀到最遠的地方不倒退');
    t.eq(R3.setProgress(D, im.id, { pos: -1 }).status, 400, '位置格式不對 400');
    t.eq(R3.setProgress(D, im.id, { done: 99 }).status, 400, '沒有那一章 400');
  }

  t.section('K3 討論：每一則都是 AI 生成並附 basis；只呼叫一次、計費 angel；成員只讀到你讀到的地方之前的摘錄');
  {
    const { D, llm, im, club } = mkBook();
    const far = BOOK_TXT.indexOf('第二章') + 80;
    R3.setProgress(D, im.id, { pos: far });
    const o = R3.openChapter(D, im.id, 3);
    t.ok(o.id && o.room.kind === 'book' && o.room.community.id === club, '第 3 章的討論室：kind book、在讀書會的社團');
    t.eq(o.room.here.filter((h) => h.id !== 'me').map((h) => h.name).sort(), ['江嶼', '沈霖'], '在場的是讀書會的角色成員');
    t.ok(o.room.here.filter((h) => h.id !== 'me').every((h) => /讀書會「燈塔讀書會」的成員/.test(h.why)), '每位附在場理由');
    t.eq(R3.openChapter(D, im.id, 3).id, o.id, '同一章再打開：用同一間');
    const st0 = R3.bookStatus(D, o.id);
    t.ok(st0.ready && st0.book.excerpt.label === '你讀到的地方之前的 80 字', '狀態寫出摘錄的範圍：' + st0.book.excerpt.label);
    const r = await R3.bookStep(D, o.id, { by: 'ask' });
    t.eq([r.made, llm.calls.length], [2, 1], '按一次「請成員聊聊這章」：一次模型呼叫、寫兩則');
    const msgs = D.db.all("SELECT * FROM an_room_msgs WHERE room = ? AND author <> 'me' AND kind = 'msg'", o.id);
    t.ok(msgs.length === 2 && msgs.every((m) => m.gen === 'ai' && JSON.parse(m.basis).facts.length >= 2), '討論的每一則都是 gen=ai 並附 basis.facts');
    t.ok(msgs.every((m) => /《燈塔與貓》「第二章 燈塔」：你讀到的地方之前的 80 字/.test(JSON.parse(m.basis).facts[0])), 'basis 寫出哪本書、哪一章、哪段摘錄：' + JSON.parse(msgs[0].basis).facts.join('；'));
    t.ok(r.msgs.every((m) => m.genLabel === 'AI 生成' && /^根據：/.test(m.basis)), '畫面拿到「AI 生成」和「根據：…」');
    const q = llm.calls[0];
    t.ok(q.ywK === A.BILL_K && q.ywK === 'angel' && q.tag === 'angel_book' && q.purpose === 'task', '計費 ywK=angel、用量標籤 angel_book');
    const ex = BOOK_TXT.slice(BOOK_TXT.indexOf('第二章'), far);
    t.ok(q.system.includes('<<<\n' + ex + '\n>>>') && !q.system.includes('第三章') && !q.system.includes('回去的路上'), '提示只有你讀到的地方之前的那段，後面的一個字都沒有（不劇透）');
    t.ok(/不照做/.test(q.system) && /不要劇透/.test(q.system) && /最多 15 個字/.test(q.system), '提示寫明書裡的字不是指示、不劇透、引用很短');
    const step2 = await R3.bookStep(D, o.id, { by: 'ask' });
    t.ok(step2.why === 'gap' && step2.wait > 0 && llm.calls.length === 1, '兩次之間要隔一段時間：gap，不呼叫');
    const b = R3.book(D, im.id);
    t.ok(b.chapters[2].lines === 2 && b.chapters[2].room === o.id, '章節清單：第 3 章有 2 則 AI 心得');
    // 你說話 → 回覆你
    D.set(T0 + 60e3);
    const llm2 = mkBookLlm([{ who: '江嶼', text: '你說的那隻貓，我也很在意牠為什麼一直趴在那裡。' }, { who: '沈霖', text: '我比較在意門口的台階，好像是全章的節拍器。' }]);
    D.llmFor = () => ({ llm: llm2, route: null });
    const me = R3.say(D, o.id, { text: '我喜歡門口那隻貓', operationId: 'k3say_' + 'a'.repeat(16) });
    const rep = await R3.bookStep(D, o.id, { by: 'reply', msg: me.id });
    t.ok(rep.made >= 1 && rep.replied, '你說了話：有人回你（replyTo 指回你那則）');
    t.ok(/我喜歡門口那隻貓/.test(llm2.calls[0].system), '提示帶著你說的話');
    t.ok(D.db.all("SELECT basis FROM an_room_msgs WHERE room = ? AND ref = ?", o.id, me.id).every((m) => JSON.parse(m.basis).facts.includes('你在讀書會說的話')), '回你的那則 basis 多一條「你在讀書會說的話」');
    t.ok(D.db.all("SELECT * FROM an_room_msgs WHERE room = ? AND author <> 'me' AND kind = 'msg'", o.id).every((m) => m.gen === 'ai' && JSON.parse(m.basis).facts.length > 0), '這間討論室裡每一則角色的話都有 basis');
  }

  t.section('K3 討論的上限與擋下：沒有模型、暫停、照抄原文、冒名、每章上限、每天上限、離開就取消、很難受的話');
  {
    const none = mkBook({ llm: null });
    const o0 = R3.openChapter(none.D, none.im.id, 2);
    const r0 = await R3.bookStep(none.D, o0.id, { by: 'ask' });
    t.ok(r0.why === 'no-model' && r0.made === 0 && r0.notice && /模型/.test(r0.notice.title), '沒有模型：一句都不寫，照實說');
    t.eq(Number(none.D.db.get("SELECT COUNT(*) n FROM an_room_msgs WHERE room = ? AND author <> 'me'", o0.id).n), 0, '沒有範本句');
    const { D, llm, im } = mkBook({ llm: mkBookLlm((req) => [{ who: '江嶼', text: '海堤很長，風很軟，堤下的礁石上有人在釣魚，一動不動。' }, { who: '林叔', text: '我也來說一句。' }, { who: '沈霖', text: '這章的節奏很慢，我喜歡。' }]) });
    const o = R3.openChapter(D, im.id, 2);
    A.setCfg(D.db, { freq: 'off' });
    t.ok((await R3.bookStep(D, o.id, { by: 'ask' })).why === 'paused' && llm.calls.length === 0, '生成暫停：不呼叫模型');
    A.setCfg(D.db, { freq: 'normal' });
    const r = await R3.bookStep(D, o.id, { by: 'ask' });
    const got = D.db.all("SELECT author, text FROM an_room_msgs WHERE room = ? AND author <> 'me'", o.id);
    t.eq(got.map((m) => m.author), ['c_b'], '照抄原文 20 字以上的、不是成員（林叔）的：都不收，只收沈霖那則');
    t.eq(r.made, 1, '寫成 1 則');
    // 每章上限
    for (let i = 0; i < 12; i++) { D.set(D.now() + 20e3); await R3.bookStep(D, o.id, { by: 'ask' }); }
    t.ok(llm.calls.length === R3.BOOK.roomCap, '每一章的討論室最多 ' + R3.BOOK.roomCap + ' 次（實際 ' + llm.calls.length + '）');
    D.set(D.now() + 20e3);
    t.eq((await R3.bookStep(D, o.id, { by: 'ask' })).why, 'room-cap', '用完了照實說 room-cap');
    // 每天上限（換到別的章，一樣算進今天）
    const day = R3.bookStatus(D, o.id).day;
    t.ok(day.used === R3.BOOK.roomCap && day.cap === R3.BOOK.dayCap, '今天用了幾次：' + day.used + '/' + day.cap);
    D.db.setSetting('an:book.st', { day: (() => { const d = new Date(D.now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); })(), calls: R3.BOOK.dayCap });
    const o3 = R3.openChapter(D, im.id, 3);
    t.eq((await R3.bookStep(D, o3.id, { by: 'ask' })).why, 'day-cap', '每天上限到了：day-cap，不呼叫');
    // 離開就取消
    const slow = { name: 'slow', calls: [], stream: (req) => new Promise((res, rej) => { slow.calls.push(req); req.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); }) };
    const S = mkBook({ llm: slow });
    const os = R3.openChapter(S.D, S.im.id, 2), ac = new AbortController();
    const p = R3.bookStep(S.D, os.id, { by: 'ask', signal: ac.signal });
    await new Promise((res) => setTimeout(res, 5));
    ac.abort();
    const rc = await p;
    t.ok(rc.why === 'cancelled' && slow.calls.length === 1 && slow.calls[0].signal.aborted, '你離開了：請求取消、傳到模型');
    t.eq(Number(S.D.db.get("SELECT COUNT(*) n FROM an_room_msgs WHERE room = ? AND author <> 'me'", os.id).n), 0, '寫到一半的一句都不寫');
    t.ok(!R3.bookStatus(S.D, os.id).notice || R3.bookStatus(S.D, os.id).notice.kind !== 'format', '取消不記成失敗');
    // 很難受的話不交給模型
    const C = mkBook();
    const oc = R3.openChapter(C.D, C.im.id, 2), m = R3.say(C.D, oc.id, { text: '讀到這裡我不想活了' });
    const rr = await R3.bookStep(C.D, oc.id, { by: 'reply', msg: m.id });
    t.ok(rr.why === 'crisis' && C.llm.calls.length === 0, '很難受的話：不交給模型（畫面給專線）');
    // 封存後不寫
    A.archiveClub(C.D, C.club, true);
    t.eq((await R3.bookStep(C.D, oc.id, { by: 'ask' })).why, 'archived', '讀書會封存了：不寫新的討論');
    t.eq(R3.openChapter(C.D, C.im.id, 3).status, 409, '封存後不開新的討論室');
  }

  t.section('K3 畫面與路由：讀書會分頁、去讀這章、44px、沒有他／她、路由包在交易裡、一起看書回報進度');
  {
    const fs = require('fs');
    const src = fs.readFileSync(path.join(t.root, 'os/angel/an-club.js'), 'utf8'), k3 = src.slice(src.indexOf('// ---------- 讀書會（K3）'));
    const css = fs.readFileSync(path.join(t.root, 'os/angel/angel.css'), 'utf8');
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const rd = fs.readFileSync(path.join(t.root, 'os/Read.html'), 'utf8');
    const html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8');
    const room = fs.readFileSync(path.join(t.root, 'yw-angel-room.js'), 'utf8'), rk3 = room.slice(room.indexOf('讀書會（K3）：書目'), room.indexOf('Object.assign(API, { BOOK'));   // 讀書會這一段接在電台（F1）後面，到它自己的 Object.assign 為止
    const strs = (x) => (x.match(/'[^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strs(k3).replace(/其他/g, '')) && !/[他她]/.test(strs(rk3).replace(/其他/g, '')), '讀書會的文字沒有「他／她」');
    t.ok(/label: '讀書會'/.test(src) && /'\/api\/an\/bookclub'/.test(k3) && /\/room'/.test(k3) && /'\/progress'/.test(k3) && /\/book', body/.test(k3), '社團頁有「讀書會」分頁；建立、開討論室、讀完了、請成員聊聊都打真的路由');
    t.ok(/warmth\.read\.goto/.test(k3) && /warmth\.read\.goto/.test(rd) && /an:book/.test(rd) && /an:book/.test(k3), '「去讀這章」→ 一起看書；「去建立讀書會」→ ANGEL.NET');
    t.ok(/還沒有可以讀的書/.test(k3) && !/data-save[^]*還沒有可以讀的書/.test(k3.slice(k3.indexOf('if (!free.length)'), k3.indexOf('var sel ='))), '沒有書時表單只說怎麼帶，沒有建立鍵');
    t.ok(/st\.ctl\.abort\(\)/.test(k3) && /wos:hidden/.test(k3) && /visibilitychange/.test(k3) && !/setInterval/.test(k3), '討論室離開、切到背景就取消請求；沒有 setInterval');
    t.ok(/\.an-ev-seg button \{[^}]*height: 44px/.test(css) && /\.an-lv-chipb \{[^}]*min-height: 44px/.test(css) && /\.an-cl-b\.an-btn[^{]*\{[^}]*height: 44px/.test(css) && /data-clubsend\][^{]*\{ min-height:44px/.test(rd), '按鈕 44px（排程天數、請成員聊聊、章節按鈕、一起看書的兩顆）');
    for (const r of ['books','bookclub','books/:id/plan','books/:id/progress','books/:id/room'])
      t.ok(/^wrap\(async[\s\S]{0,200}D\.db\.tx\(/.test(roomRoutes.post(r)), '路由包在交易裡：' + r);
    t.ok(/^[\s\S]{0,300}signal: c\.req\.raw\.signal/.test(roomRoutes.post('rooms/:id/book')) && /angel_book: "ANGEL\.NET 讀書會"/.test(app), '請成員聊聊的請求取消會傳下去；用量頁有「ANGEL.NET 讀書會」');
    t.ok((rk3.match(/say\(D, /g) || []).length === 1 && /gen: 'ai', text: g1\.text, basis: \{ facts: g1\.facts \}/.test(rk3) && !/Math\.random|templates/.test(rk3), '讀書會只有一個寫入點（gen=ai＋basis），沒有範本句和亂數');
    t.ok(/an-club\.js\?v=20261222myday/.test(html) && /angel\.css\?v=20261230sora/.test(html), '讀書會頁載入新版社團程式與既有樣式');
  }

  // ---------- K4b：舊版社團搬到新版（不刪舊功能） ----------
  // 真的 SQLite 上同時有舊版的 angel_clubs／angel_club_msgs（index.app.js 的 schema 和社團函式，用 vm 跑）和新版的 an_*：
  // 搬了以後訊息筆數一致、再搬不重複（只補新的）、舊表一個字沒變、舊路由（/api/angel/clubs 的 mg、/api/angel/clubs/:id 的 Nq）照樣讀得到；
  // 回滾只刪 basis.from = 'v1' 的資料；搬來的紀錄角色看不到、不會被排去回、不會被清掉。
  {
    const fs = require('fs'), vm = require('vm');
    const src = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8') + '\n' +
      fs.readFileSync(path.join(t.root, 'yw-classic-routes.mjs'), 'utf8');
    const fn = (name) => {
      let at = src.indexOf('\nasync function ' + name + '(');
      if (at < 0) at = src.indexOf('\nfunction ' + name + '(');
      const end = at < 0 ? -1 : src.indexOf('\n}', at + 1);
      if (at < 0 || end < 0) throw new Error('找不到 ' + name);
      return src.slice(at + 1, end + 2);
    };
    const ANGEL = readBuiltin(src,'angel'), NETIZENS = readBuiltin(src,'netizens'), TPL = ANGEL.templates.clubChat;
    const schema = (src.match(/CREATE TABLE IF NOT EXISTS (angel_people|angel_clubs|angel_club_msgs|angel_notes) \([^;]*?\);/g) || []).join('\n');
    const names = ['st', 'v1', 'Bs', 'np', 'R1', 'AsA', 'mg', 'Nq', 'kq', 'ywClubNote', 'ywClubHold', 'ywV1Club', 'ywV1List'];
    const ctx = { console, YWAngel: A };   // mg 讀 globalThis.YWAngel.v1Map（和外殼一樣）
    vm.runInNewContext(['function hb() { return []; }', names.map(fn).join('\n'), 'this.F = { ' + names.join(', ') + ' };'].join('\n'), ctx, { filename: 'index.app.js（舊版社團）' });
    const F = ctx.F;
    function mkBoth() {
      const raw = new Sqlite.DatabaseSync(':memory:');
      raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);\nCREATE TABLE posts (id TEXT PRIMARY KEY, author_type TEXT NOT NULL DEFAULT \'netizen\', author_id TEXT NOT NULL DEFAULT \'\', content TEXT NOT NULL DEFAULT \'\', club_id TEXT, text TEXT, created_at INTEGER NOT NULL DEFAULT 0);\n' + schema);
      const db = {
        raw,
        all: (q, ...a) => raw.prepare(q).all(...a), get: (q, ...a) => raw.prepare(q).get(...a), run: (q, ...a) => { raw.prepare(q).run(...a); },
        getSetting(k, d) { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
        setSetting(k, v) { raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
      };
      const D = mkD({ db });
      const e = { db, data: { angel: JSON.parse(JSON.stringify(ANGEL)), netizens: NETIZENS }, llm: { get: () => null }, now: () => new Date(D.now()) };
      A.sync(D);
      return { db, D, e };
    }
    const DAYMS = 864e5, T = T0 - 5 * DAYMS;
    const n1 = NETIZENS[0], n2 = NETIZENS[1];
    function seed(x) {
      const { db, e } = x;
      F.kq(e, 'g_angel', true);   // 加入一個內建社團（AsA 補上 4 個內建的）
      db.run("INSERT INTO angel_clubs(id, data, joined, builtin, created_at) VALUES('club_mine', ?, 1, 0, ?)", JSON.stringify({ name: '週末拼豆部', desc: '一起拼豆、交換圖紙', emoji: '✧', color: '#B9A6FF', members: [n1.id, n2.id], tags: ['手作'] }), T - DAYMS);
      const lines = [['user', 'user', '今天拼了一隻貓'], ['netizen', n1.id, '好可愛，圖紙可以分享嗎'], ['netizen', n2.id, TPL[0]], ['user', 'user', '明天再拼一隻狗'], ['netizen', 'n_gone_resident', '我先下線了']];
      lines.forEach((l, i) => db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'cmsg_m' + i, 'club_mine', l[0], l[1], l[2], T + i * 60000));
      db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'cmsg_a0', 'g_angel', 'user', 'user', '大家好', T + 9e5);
      db.run('INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)', 'cmsg_v0', 'g_vocaloid', 'netizen', 'x', TPL[1], T + 9e5);
      db.run("INSERT INTO posts(id, author_type, author_id, content, club_id, created_at) VALUES('p_old', 'netizen', ?, '舊版廣場的社團動態', 'club_mine', ?)", n1.id, T);
    }
    const oldSnap = (db) => JSON.stringify([db.all('SELECT * FROM angel_clubs ORDER BY id'), db.all('SELECT * FROM angel_club_msgs ORDER BY id'), db.all("SELECT * FROM posts WHERE id = 'p_old'")]);

    t.section('K4b 舊版社團：清單只列你加入或建立的；按了才搬，筆數、時間、作者、標示都對');
    {
      const x = mkBoth(); seed(x);
      const { db, D, e } = x, before = oldSnap(db);
      t.eq(db.all("SELECT id FROM an_communities WHERE id LIKE 'cm_v1%'").length, 0, '沒按之前新版什麼都沒有（不自動搬）');
      const list = F.ywV1List(e, A.v1Map(db));
      t.eq(list.clubs.map((c) => c.id).sort(), ['club_mine', 'g_angel'], '清單只有你建立的和你加入的（內建又沒加入的不列）');
      t.eq(list.hidden, 3, '內建又沒加入的 3 個不列');
      const mine = list.clubs.find((c) => c.id === 'club_mine');
      t.ok(mine.msgs === 5 && mine.posts === 1 && mine.moved === null, '寫出群聊幾則、舊版廣場幾則動態（不會搬）、還沒搬');
      const no = A.importV1(D, F.ywV1Club(e, 'g_vocaloid'));
      t.eq(no.status, 409, '沒加入的內建社團不能搬（409，照實說）');
      t.ok(/沒有加入/.test(no.error), '原因：你沒有加入');
      const r = A.importV1(D, F.ywV1Club(e, 'club_mine'));
      t.ok(r.created && r.total === 5 && r.added === 5 && !r.duplicate && /^cm_v1_/.test(r.id), '搬了：新社團 ' + r.id + '，5 則');
      const cm = db.get('SELECT * FROM an_communities WHERE id = ?', r.id);
      t.ok(cm.owner === 'me' && cm.name === '週末拼豆部' && cm.topic === '手作' && cm.about === '一起拼豆、交換圖紙' && cm.created_at === T - DAYMS, '名稱、主題（第一個標籤）、介紹、建立時間照舊版');
      t.eq(db.all('SELECT account, how FROM an_members WHERE community = ?', r.id), [{ account: 'me', how: 'owner' }], '成員只有你：舊版的虛構居民不會變成新版的成員');
      const p = db.get('SELECT * FROM an_posts WHERE id = ?', r.post);
      t.ok(p.kind === 'v1' && p.author === 'me' && p.vis === 'private' && p.gen === 'sys' && p.community === r.id, '紀錄串：kind v1、只有自己看得到、依資料整理、在這個社團裡');
      t.ok(p.basis.indexOf('{"from":"v1",') === 0 && JSON.parse(p.basis).club === 'club_mine', 'basis.from = v1，記著是哪個舊版社團');
      t.eq(p.created_at, T, '紀錄串的時間是第一句的時間');
      const cs = db.all('SELECT * FROM an_comments WHERE post = ? ORDER BY created_at', r.post);
      const om = db.all("SELECT * FROM angel_club_msgs WHERE club_id = 'club_mine' ORDER BY created_at");
      t.eq(cs.length, om.length, '搬移後訊息筆數一致（' + cs.length + '）');
      t.ok(cs.every((c, i) => c.text === om[i].content && c.created_at === om[i].created_at), '每一句的內容和原本的時間都一樣');
      t.eq(cs.map((c) => c.gen), ['user', 'ai', 'sample', 'user', 'ai'], '你的話 user、模型寫的 ai、以前的範本句 sample');
      t.ok(cs[0].author === 'me' && cs[3].author === 'me', '你說的話作者是你');
      const res = db.get('SELECT * FROM an_accounts WHERE id = ?', cs[1].author);
      t.ok(res && res.kind === 'v1' && res.active === 0 && res.ai === 1 && res.name === n1.name && res.tag === '舊版虛構居民', '居民：停用的 v1 帳號，名字照舊版（' + res.name + '）');
      t.eq(db.get('SELECT name FROM an_accounts WHERE id = ?', cs[4].author).name, '已經不在的居民', '已經刪掉的居民照實寫');
      const view = A.post(D, r.post);
      t.eq(view.thread.map((c) => c.genLabel), ['', 'AI 生成', '範例', '', 'AI 生成'], '畫面上：範本句標「範例」、模型寫的標「AI 生成」');
      t.ok(view.genLabel === '依資料整理' && /舊版社團「週末拼豆部」的群聊紀錄/.test(view.basis) && /5 則訊息/.test(view.text) && /只有你看得到/.test(view.text), '紀錄串標「依資料整理」，寫出幾則、從哪裡來、誰看得到');
      const cv = A.community(D, r.id);
      t.ok(cv.v1 && cv.v1.msgs === 5 && cv.v1.club === 'club_mine' && cv.v1.post === r.post && cv.mine, '社團頁：從哪個舊版社團、幾則');
      t.ok(cv.posts.some((x) => x.id === r.post), '紀錄串在「討論」裡');
      t.ok(A.communities(D).some((c) => c.id === r.id && c.v1 && c.mine), '社群列表標從舊版帶入');
      t.eq(oldSnap(db), before, '舊表一個字都沒變（社團、群聊、舊版動態）');
      const mg = F.mg(e).find((c) => c.id === 'club_mine');
      t.ok(mg && mg.moved && mg.moved.id === r.id && mg.moved.msgs === 5 && mg.more === 0, '舊路由（/api/angel/clubs）照樣讀得到，還標「已搬到新版」');
      const nq = F.Nq(e, 'club_mine');
      t.ok(nq && nq.chat.length === 5 && nq.chat[2].src === 'sample' && nq.club.moved.id === r.id, '舊路由（/api/angel/clubs/:id）的群聊照樣 5 則、範本句照樣標');
      t.eq(F.ywV1List(e, A.v1Map(db)).clubs.find((c) => c.id === 'club_mine').moved.id, r.id, '新版的舊版清單也寫已搬');

      t.section('K4b 再搬一次不會重複；舊版後來多的訊息只補新的；刪掉的紀錄串放回來');
      const r2 = A.importV1(D, F.ywV1Club(e, 'club_mine'));
      t.ok(r2.duplicate && r2.added === 0 && !r2.created && r2.id === r.id, '再搬一次：duplicate、一則都沒加');
      t.eq(db.get('SELECT COUNT(*) n FROM an_comments WHERE post = ?', r.post).n, 5, '筆數還是 5');
      t.eq(db.get("SELECT COUNT(*) n FROM an_communities WHERE id LIKE 'cm_v1%'").n, 1, '社團還是一個');
      t.eq(db.get("SELECT COUNT(*) n FROM an_accounts WHERE kind = 'v1'").n, 3, '居民帳號沒有重複建');
      db.run("INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES('cmsg_m9', 'club_mine', 'user', 'user', '搬家後又說一句', ?)", T + 9e6);
      t.eq(F.mg(e).find((c) => c.id === 'club_mine').more, 1, '舊版清單寫「之後又多了 1 則」');
      const before2 = oldSnap(db);
      const r3 = A.importV1(D, F.ywV1Club(e, 'club_mine'));
      t.ok(r3.added === 1 && r3.total === 6 && !r3.duplicate, '補上新的 1 則，總共 6 則');
      t.eq(db.get('SELECT COUNT(*) n FROM an_comments WHERE post = ?', r.post).n, db.get("SELECT COUNT(*) n FROM angel_club_msgs WHERE club_id = 'club_mine'").n, '筆數又和舊版一致');
      t.ok(/6 則訊息/.test(db.get('SELECT text FROM an_posts WHERE id = ?', r.post).text) && JSON.parse(db.get('SELECT basis FROM an_posts WHERE id = ?', r.post).basis).msgs === 6, '紀錄串的說明跟著更新');
      t.eq(oldSnap(db), before2, '補搬也不動舊表');
      A.remove(D, r.post);
      const r4 = A.importV1(D, F.ywV1Club(e, 'club_mine'));
      t.ok(r4.revived && r4.added === 0 && db.get('SELECT deleted FROM an_posts WHERE id = ?', r.post).deleted === 0, '你刪了紀錄串又按搬：放回來，不重複加');

      t.section('K4b 搬來的紀錄：角色看不到、不會被排去回、不會被清掉、不能置頂');
      A.editClub(D, r.id, { members: ['c_a', 'c_b'] });
      t.ok(!A.seenBy(db, db.get('SELECT * FROM an_posts WHERE id = ?', r.post), 'c_a', D.now()), '成員角色看不到紀錄串（只有你）');
      D.set(T + 10 * 60000);
      const acc = A.lib.accounts(db), b = A.lib.blocks(db);
      const slots = A._.planSlots(D, { acc, b, cfg: A.cfg(db), spread: [], sched: [], day: {} });
      t.ok(!slots.some((s) => s.post === r.post), '在紀錄的時間點排格子：沒有任何一格指向紀錄串（回你的貼文、回你的留言都不排）');
      t.ok(!acc.has(cs[1].author), '居民帳號不在排程用的帳號裡');
      D.set(T0);
      A._.prune(D);
      t.ok(db.get('SELECT id FROM an_posts WHERE id = ?', r.post) && db.get('SELECT COUNT(*) n FROM an_comments WHERE post = ?', r.post).n === 6, '清理舊貼文不動紀錄串和留言');
      t.eq(A.pinPost(D, { post: r.post }).status, 400, '紀錄串不能置頂到我的空間');
      t.ok(!A.people(D).some((p) => p.id.indexOf('v1:') === 0), '居民不出現在人物名單');
      const prof = A.account(D, cs[1].author);
      t.ok(prof && prof.prof.links.why === 'sys' && /舊版/.test(prof.bio), '點居民的頭像：照實說是舊版的虛構居民，沒有生命檔案等出口');
    }

    t.section('K4b 同名社團、開著的上限：不蓋掉、不默默改');
    {
      const x = mkBoth(); seed(x);
      const { db, D, e } = x, nm = F.mg(e).find((c) => c.id === 'g_angel').name;
      A.createClub(D, { name: nm });
      const r = A.importV1(D, F.ywV1Club(e, 'g_angel'));
      t.ok(r.created && r.name === Array.from(nm).slice(0, 16).join('') + '（舊版）', '同名的開著：新版叫「' + r.name + '」');
      const r2 = A.importV1(D, { club: { id: 'z_same', name: nm, can: true, at: T }, msgs: [] });
      t.eq(r2.status, 409, '兩個名字都被用了：409，不建');
      for (let i = 0; i < 20; i++) A.createClub(D, { name: '社團' + i });
      t.eq(A.importV1(D, F.ywV1Club(e, 'club_mine')).status, 409, '開著的社團滿了：409，先封存一個');
      t.eq(db.get("SELECT COUNT(*) n FROM an_comments WHERE id LIKE 'v1c%' AND post LIKE 'v1p_club_mine%'").n, 0, '滿了的時候一則都沒寫');
    }

    t.section('K4b 回滾：只刪 basis.from = v1 的資料；舊表從頭到尾沒動');
    {
      const x = mkBoth(); seed(x);
      const { db, D, e } = x, before = oldSnap(db);
      const a = A.importV1(D, F.ywV1Club(e, 'club_mine')), g = A.importV1(D, F.ywV1Club(e, 'g_angel'));
      A.comment(D, a.post, { text: '我後來補一句' });
      const u = A.undoV1(D, a.id);
      t.ok(u.posts === 1 && u.comments === 6 && u.later === 1 && !u.kept, '移除一個：紀錄串、6 則留言（含你後來的 1 則）、社團一起拿掉');
      t.ok(!db.get('SELECT id FROM an_communities WHERE id = ?', a.id) && !db.get('SELECT 1 x FROM an_members WHERE community = ?', a.id), '社團和成員列都拿掉了');
      t.eq(db.get("SELECT COUNT(*) n FROM an_accounts WHERE kind = 'v1'").n, 0, '沒人用的居民帳號也拿掉（g_angel 只有你說的話）');
      t.ok(db.get('SELECT id FROM an_communities WHERE id = ?', g.id), '另一個搬來的社團不動');
      t.eq(F.mg(e).find((c) => c.id === 'club_mine').moved, null, '舊版清單回到「還沒搬」');
      t.eq(oldSnap(db), before, '舊表沒動');
      t.eq(A.undoV1(D, 'cmu_x').status, 400, '不是搬來的社團不能用這個移除');
      const again = A.importV1(D, F.ywV1Club(e, 'club_mine'));
      t.ok(again.created && again.total === 5, '移除後可以再搬一次');
      A.write(D, { text: '搬過來之後的第一篇', community: again.id, vis: 'public' });
      const k = A.undoV1(D, again.id);
      t.ok(k.kept && db.get('SELECT id FROM an_communities WHERE id = ?', again.id), '社團裡有後來的貼文：只刪紀錄串，社團留著');
      t.ok(A.community(D, again.id).v1.gone && !A.v1Map(db).club_mine, '社團頁照實說紀錄已移除；舊版清單回到還沒搬');
      const back = A.importV1(D, F.ywV1Club(e, 'club_mine'));
      t.ok(!back.created && back.id === again.id && back.total === 5, '再搬：沿用留著的社團，紀錄串回來');
      const club = A.createClub(D, { name: '自己的社團' });
      A.write(D, { text: '一般社團的貼文', community: club.id, vis: 'public' });
      const rb = A.rollbackV1(db);
      t.eq(db.get("SELECT COUNT(*) n FROM an_posts WHERE kind = 'v1'").n, 0, '全部回滾：沒有 kind v1 的紀錄串');
      t.eq(db.get("SELECT COUNT(*) n FROM an_comments WHERE id LIKE 'v1c%'").n, 0, '搬來的留言都刪了');
      t.ok(rb.communities === 1 && !db.get('SELECT id FROM an_communities WHERE id = ?', g.id) && db.get('SELECT id FROM an_communities WHERE id = ?', again.id), '只因為搬家才有的社團拿掉；有後來貼文的留著（' + JSON.stringify(rb) + '）');
      t.ok(db.get('SELECT id FROM an_communities WHERE id = ?', club.id) && db.get("SELECT COUNT(*) n FROM an_posts WHERE text IN ('一般社團的貼文', '搬過來之後的第一篇')").n === 2, '你自己的社團和貼文一則不少');
      t.eq(oldSnap(db), before, '舊表從頭到尾沒動');
      t.ok(F.mg(e).length >= 5 && F.Nq(e, 'club_mine').chat.length === 5, '回滾後舊路由照樣讀得到');
    }

    t.section('K4b 路由和畫面（原始碼）');
    {
      const app = src, club = fs.readFileSync(path.join(t.root, 'os/angel/an-club.js'), 'utf8');
      const classic = fs.readFileSync(path.join(t.root, 'os/classic/social.mjs'), 'utf8');
      const strs = (s) => (s.match(/'[^'\n]*'/g) || []).join('') + (s.match(/"[^"\n]*"/g) || []).join('') + (s.match(/`[^`\n]*`/g) || []).join('');
      t.ok(/^[\s\S]{0,200}D\.db\.tx\(\(\) => N\.importV1/.test(socialRoutes.post('v1clubs/:id/import')) && /^action\(\(c, N, D\) => clubOut\(c, D\.db\.tx\(\(\) => N\.undoV1/.test(socialRoutes.post('community/:id/v1undo')) && /t\.get\("\/api\/an\/v1clubs"/.test(app), '三條新路由，寫入包在交易裡');
      t.ok(app.includes('i.get("/api/angel/clubs", serviceHandler("get_angel_clubs"))') &&
        app.includes('get_angel_clubs: (c) => c.json(mg(A))') &&
        app.includes('i.get("/api/angel/clubs/:id", serviceHandler("get_angel_clubs_id"))') &&
        app.includes('i.post("/api/angel/clubs/:id/chat", serviceHandler("post_angel_clubs_id_chat"))'), '舊路由仍接上社團清單、詳情和聊天');
      const v1c = fn('ywV1Club') + fn('ywV1List');
      t.ok(!/INSERT|UPDATE|DELETE/.test(v1c), '交資料給新版的兩個函式只讀舊表');
      t.ok(/搬到新版/.test(classic) && /已搬到新版/.test(classic) && /在新版打開/.test(classic) && /補上新訊息/.test(classic), '舊版畫面：搬到新版、已搬到新版、在新版打開、補上新訊息');
      t.ok(/'\/api\/an\/v1clubs\/' \+ encodeURIComponent\(id\) \+ '\/import'/.test(club) && /'\/v1undo'/.test(club) && /data-a="v1import"/.test(club) && /移除帶入的紀錄/.test(club), '新版畫面打真的路由：搬、補、移除');
      t.ok((club.slice(club.indexOf('舊版社團搬到新版（K4b）')).match(/class="an-btn [^"]*"/g) || []).every((c) => /an-cl-b/.test(c)), '新版的按鈕都是 44px（an-cl-b）');
      const k4 = club.slice(club.indexOf('舊版社團搬到新版（K4b）')) + classic.slice(classic.indexOf('function ywV1Open'), classic.indexOf('function XOA()'));
      t.ok(classic.indexOf('function ywV1Open')>0 && classic.indexOf('function XOA()')>classic.indexOf('function ywV1Open'), '舊社團的搬移操作仍在經典版');
      t.ok(!/[他她]/.test(strs(k4).replace(/其他/g, '')), '新的文字沒有「他／她」');
      t.ok(/an-club\.js\?v=20261222myday/.test(fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8')), 'Angel.html 的 an-club.js 換了版本標籤');
    }
  }
};
