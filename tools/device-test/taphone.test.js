/* TA 的手機（yw-taphone.js）：來源標示、範本判別、重試次數、同時只跑一次、相冊與音樂收藏、行事曆、動態。
   用 Node 內建的 SQLite 跑一個真的資料庫（資料表和 index.app.js 一樣的欄位）；角色、訊息、每天的內容都是測試自己編的，不碰網路。
   動態的作者篩選和封鎖規則直接執行 index.app.js 裡的 rtA／ywRelFeedOff（不是比對文案），ANGEL.NET 的用 yw-angel.js 的 feed。
   node tools/device-test/run.js taphone */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

module.exports = async function (t) {
  let Sqlite = null;
  try { Sqlite = require('node:sqlite'); } catch (e) { Sqlite = null; }
  if (!Sqlite || !Sqlite.DatabaseSync) { t.section('TA 的手機（這版 Node 沒有 node:sqlite，略過）'); t.ok(true, '略過'); return; }
  const TP = require(path.join(t.root, 'yw-taphone.js'));

  function mkDb() {
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec(`
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE conversations (id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT, members TEXT NOT NULL, settings TEXT NOT NULL DEFAULT '{}', last_message_at INTEGER NOT NULL DEFAULT 0, last_read_at INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
      CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, turn_id TEXT, variant INTEGER NOT NULL DEFAULT 0, sender TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'text', content TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, deleted_at INTEGER);
      CREATE TABLE turns (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, user_message_id TEXT, active_variant INTEGER NOT NULL DEFAULT 0, variant_count INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
      CREATE TABLE daily (date TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, PRIMARY KEY (date, kind, ref));
      CREATE TABLE ai_photos (id TEXT PRIMARY KEY, character_id TEXT NOT NULL, message_id TEXT, url TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
      CREATE TABLE jobs (id TEXT PRIMARY KEY, type TEXT NOT NULL, character_id TEXT, run_at INTEGER NOT NULL, payload TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at INTEGER NOT NULL);
      CREATE TABLE plans (id TEXT PRIMARY KEY, character_id TEXT NOT NULL, title TEXT NOT NULL, repeat TEXT NOT NULL DEFAULT 'once', time TEXT NOT NULL, date TEXT, weekday INTEGER, kind TEXT NOT NULL DEFAULT 'message', streak INTEGER NOT NULL DEFAULT 0, done_dates TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
      CREATE TABLE characters (id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}');
      CREATE TABLE posts (id TEXT PRIMARY KEY, author_type TEXT NOT NULL, author_id TEXT NOT NULL, content TEXT NOT NULL, mood TEXT, likes TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, images TEXT, repost_of TEXT, gen TEXT);
      CREATE TABLE comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, author_type TEXT NOT NULL, author_id TEXT NOT NULL, content TEXT NOT NULL, reply_to TEXT, created_at INTEGER NOT NULL);`);
    return {
      raw,
      all: (s, ...a) => raw.prepare(s).all(...a),
      get: (s, ...a) => raw.prepare(s).get(...a),
      run: (s, ...a) => { raw.prepare(s).run(...a); },
      getSetting(k, d) { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
      setSetting(k, v) { raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
    };
  }
  const at = (d, h = 12, m = 0) => new Date(d + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00').getTime();
  const conv = (db, id, type, members, settings) => db.run('INSERT INTO conversations (id, type, members, settings, created_at) VALUES (?, ?, ?, ?, ?)', id, type, JSON.stringify(members), JSON.stringify(settings || {}), 1);
  const msg = (db, o) => db.run('INSERT INTO messages (id, conversation_id, turn_id, variant, sender, kind, content, meta, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    o.id, o.conv, o.turn || null, o.variant || 0, o.sender, o.kind || 'action', o.content || '', JSON.stringify(o.meta || {}), o.at, o.deleted || null);
  const photo = (caption, extra) => ({ action: Object.assign({ type: 'photo', caption: caption, gradient: 'dawn' }, extra || {}) });
  const daily = (db, date, kind, ref, data) => db.run('INSERT OR REPLACE INTO daily (date, kind, ref, data) VALUES (?, ?, ?, ?)', date, kind, ref, JSON.stringify(data));

  // ---------------------------------------------------------------
  t.section('今天的歌單／備忘錄／搜尋（daily phone）：src 照存的；舊快取用重算的範本比對，範本永遠不給畫面');
  {
    const tplPl = TP.TPL.songs.slice(0, 3);
    const aiPl = [{ title: '晴天', artist: '周杰倫', why: '想起放學的路' }, { title: '突然好想你', artist: '五月天', why: '下雨了' }];
    t.eq(TP.daySrc({ src: 'ai', playlist: tplPl }), 'ai', '存了 src:ai 就照存的（就算剛好是範本裡的歌）');
    t.eq(TP.daySrc({ src: 'template', playlist: aiPl }), 'template', '存了 src:template 就照存的');
    t.eq(TP.daySrc({ memos: [{ title: 'x', body: 'y' }], playlist: tplPl }), 'template', '舊快取：歌單每一首都是範本的歌 → 範本');
    t.eq(TP.daySrc({ playlist: aiPl }, { playlist: tplPl }), 'ai', '舊快取：AI 寫的歌單 → ai');
    t.eq(TP.daySrc({ playlist: [{ title: '小幸運', artist: '田馥甄', why: '路上聽到，就加進來了' }, aiPl[0]] }), 'ai', '只有一首撞到範本不算範本');
    t.eq(TP.daySrc({ playlist: aiPl }, { playlist: aiPl }), 'template', '跟同一個種子重算的範本一模一樣 → 範本');
    t.eq(TP.daySrc(null), 'template', '沒有資料 → 範本');
    const hidden = TP.publicDay({ date: '2026-12-17', memos: [{ title: '買牛奶', body: '' }], searches: ['附近的咖啡店'], playlist: tplPl }, 'template');
    t.eq([hidden.memos.length, hidden.searches.length, hidden.playlist.length], [0, 0, 0], '範本：備忘錄、搜尋、歌單全部清空，不當成 TA 的');
    const shown = TP.publicDay({ date: '2026-12-17', memos: [{ title: '買牛奶', body: '' }], searches: ['附近的咖啡店'], playlist: aiPl }, 'ai');
    t.eq([shown.memos.length, shown.searches.length, shown.playlist.length], [1, 1, 2], 'AI 寫的照常給');
    t.ok(TP.TPL.songs.every((s) => TP.isTplSong(s)) && !TP.isTplSong(aiPl[0]), '範本歌單認得出來（rv 那十首）');
  }

  t.section('手機的生活痕跡（daily phone_extra）：聊天、花費、相冊文字照片各自記來源；舊快取靠重算比對與範本句子');
  {
    const tplPhotos = [{ kind: 'food', caption: '午餐，隨手拍的' }, { kind: 'scenery', caption: '回家路上的天空，顏色很好看' }];
    const aiPhotos = [{ kind: 'food', caption: '巷口新開的麵店，湯頭很濃' }];
    const tplNpc = [{ with: '阿哲', lines: [{ who: 'npc', text: '最近怎麼樣' }, { who: 'ta', text: '還好，老樣子' }] }];
    const aiNpc = [{ with: '阿哲', lines: [{ who: 'npc', text: '明天的提案你看了嗎' }, { who: 'ta', text: '看了，第三頁要改' }] }];
    const tplLed = [{ time: '08:10', place: '便利商店', amount: 45, purpose: '早餐' }, { time: '12:30', place: '公司樓下', amount: 120, purpose: '午餐' }];
    const kept = TP.extraSrc({ src: { npc: 'ai', ledger: 'template', photos: 'ai' }, photos: tplPhotos });
    t.eq([kept.npc, kept.ledger, kept.photos], ['ai', 'template', 'ai'], '存了 src 就照存的');
    const three = (x) => [x.npc, x.ledger, x.photos];
    t.eq(three(TP.extraSrc({ photos: tplPhotos, npc: tplNpc, ledger: tplLed })), ['template', 'template', 'template'], '舊快取：全是範本句子 → 三塊都是範本');
    t.eq(three(TP.extraSrc({ photos: aiPhotos, npc: aiNpc, ledger: tplLed })), ['ai', 'ai', 'ai'], '花費用途常見（早餐、午餐），但照片和聊天是 AI 寫的 → 花費也算 AI（同一次呼叫）');
    t.eq(three(TP.extraSrc({ photos: aiPhotos, npc: [], ledger: [] })), ['ai', 'ai', 'ai'], '空的區塊不算範本');
    t.eq(TP.extraSrc({ photos: aiPhotos, npc: aiNpc, ledger: tplLed }, { rerun: { photos: aiPhotos, npc: [], ledger: null } }).photos, 'template', '跟同一個種子重算的範本一模一樣 → 範本');
    t.ok(TP.isTplCaption('你低頭看手機的樣子，順手拍下來了') && TP.isTplCaption('你上次傳來的那張照片，我存起來了') && TP.isTplCaption('今天的拉麵，拍得不太好看但很好吃'), '新舊範本照片說明都認得');
    t.eq(TP.kindLabel('you', 'bond'), '拍了你', '親情線：拍了你');
    t.eq(TP.kindLabel('you', 'romance'), '偷拍你', '戀愛線：偷拍你');
    t.eq([TP.kindLabel('selfie'), TP.kindLabel('food'), TP.kindLabel('scenery'), TP.kindLabel('???')], ['自拍', '食物', '風景', '風景'], '其他種類');
  }

  t.section('行程、角色之間的私聊、日記：來源判別');
  {
    const tpl = [{ time: '08:00', activity: '起床' }, { time: '09:00', activity: '上班' }];
    t.eq(TP.scheduleSrc([], tpl), 'none', '沒有行程');
    t.eq(TP.scheduleSrc([{ time: '08:00', activity: '起床', source: 'fallback' }], tpl), 'template', '模型失敗時的範本（source:fallback）');
    t.eq(TP.scheduleSrc([{ time: '08:00', activity: '起床', source: 'local' }], tpl), 'template', '沒設定 AI 時的範本（source:local）');
    t.eq(TP.scheduleSrc([{ time: '07:30', activity: '晨跑', source: 'ai' }], tpl), 'ai', 'AI 排的（source:ai）');
    t.eq(TP.scheduleSrc([{ time: '08:00', activity: '起床' }, { time: '09:00', activity: '上班' }], tpl), 'template', '舊行程跟重算的範本一樣 → 範本');
    t.eq(TP.scheduleSrc([{ time: '08:00', activity: '起床' }, { time: '09:30', activity: '去花市' }], tpl), 'ai', '舊行程跟範本不一樣 → AI');
    t.eq(TP.aiChatSrc([{ who: 'a', text: '下班一起吃', src: 'ai' }]), 'ai', '每一行都標 ai');
    t.eq(TP.aiChatSrc([{ who: 'a', text: '今天過得怎樣', src: 'template' }]), 'template', '有一行標 template');
    t.eq(TP.aiChatSrc([{ who: 'a', text: '今天過得怎樣' }, { who: 'b', text: '小雨最近好像很忙' }]), 'template', '舊的：全是範本的句子');
    t.eq(TP.aiChatSrc([{ who: 'a', text: '你那張底片沖出來了嗎' }]), 'ai', '舊的：不是範本的句子');
    t.eq(TP.aiChatSrc([]), 'template', '空的不算 TA 的');
    t.eq(TP.diarySrc({ text: '今天在公司加班。\n晚上想起小雨說的話，忍不住笑了一下。\n明天也想早點聽到小雨的聲音。' }), 'template', '舊的示範日記認得出來');
    t.eq(TP.diarySrc({ text: '今天下雨。\n雨聲讓人想起以前住的地方。' }), 'ai', '真的日記');
    t.eq(TP.diarySrc({ text: '', src: 'ai' }), 'ai', '存了 src 就照存的');
    t.eq(TP.diarySrc({ text: '' }), 'template', '空白不算');
  }

  t.section('重試的結果併回去：AI 寫好的區塊永遠不被蓋掉；範本的區塊只有新的是 AI 才換');
  {
    const old = { date: '2026-12-17', at: 1, npc: [{ with: '阿哲', lines: [{ who: 'ta', text: 'AI 的對話' }] }], ledger: [{ purpose: '早餐' }], photos: [{ kind: 'food', caption: '午餐，隨手拍的' }], anomaly: { kind: 'late' }, track: 'romance',
      src: { npc: 'ai', ledger: 'template', photos: 'template' }, why: 'failed' };
    const fresh = { date: '2026-12-17', at: 9, npc: [{ with: '阿哲', lines: [{ who: 'ta', text: '範本' }] }], ledger: [{ purpose: '咖啡豆' }], photos: [{ kind: 'scenery', caption: '河堤的夕陽' }], track: 'bond',
      src: { npc: 'template', ledger: 'ai', photos: 'ai' }, why: 'failed' };
    const m = TP.mergeExtra(old, fresh);
    t.eq(m.npc, old.npc, 'AI 的聊天沒有被新的範本蓋掉');
    t.eq(m.ledger, fresh.ledger, '範本的花費換成新的 AI 花費');
    t.eq([m.photos, m.track, m.at], [fresh.photos, 'bond', 9], '範本的照片換成新的 AI 照片（連同線別與時間）');
    t.eq(m.src, { npc: 'ai', ledger: 'ai', photos: 'ai' }, '三塊都是 AI 了');
    t.eq([m.why, m.anomaly], ['', old.anomaly], '原因清掉、軌跡的小插曲沿用舊的');
    const m2 = TP.mergeExtra(old, Object.assign({}, fresh, { src: { npc: 'template', ledger: 'template', photos: 'template' } }));
    t.eq([m2.ledger, m2.photos, m2.src.ledger, m2.why], [old.ledger, old.photos, 'template', 'failed'], '新的也失敗：什麼都不換、原因留著');
  }

  t.section('重試次數：每位角色每天 3 次，換天重算，角色之間分開');
  {
    const db = mkDb();
    t.eq(TP.retryState(db, 'c1', '2026-12-17'), { used: 0, left: 3, max: 3 }, '一開始 3 次');
    t.eq(TP.retryUse(db, 'c1', '2026-12-17').left, 2, '用一次剩 2');
    TP.retryUse(db, 'c1', '2026-12-17'); TP.retryUse(db, 'c1', '2026-12-17');
    t.eq(TP.retryUse(db, 'c1', '2026-12-17'), null, '第 4 次不給');
    t.eq(TP.retryState(db, 'c1', '2026-12-17').left, 0, '今天用完了');
    t.eq(TP.retryState(db, 'c2', '2026-12-17').left, 3, '別的角色不受影響');
    t.eq(TP.retryState(db, 'c1', '2026-12-18').left, 3, '隔天又有 3 次');
    t.eq(db.getSetting('taphone:retry:c1', null), { date: '2026-12-17', n: 3 }, '存在設定 taphone:retry:<角色>');
  }

  t.section('同一件事同時只跑一次：兩邊同時按「重試」只叫一次模型，結果共用；跑完才能再跑');
  {
    const db = mkDb(), db2 = mkDb();
    let calls = 0, release;
    const gate = new Promise((r) => { release = r; });
    const job = () => { calls++; return gate.then(() => 'AI 的歌單'); };
    const a = TP.once(db, 'phone-day:c1:2026-12-17', job), b = TP.once(db, 'phone-day:c1:2026-12-17', job);
    t.ok(a === b, '第二次拿到同一個結果');
    t.ok(TP.running(db, 'phone-day:c1:2026-12-17'), '跑的時候看得到');
    await Promise.resolve();
    const other = TP.once(db2, 'phone-day:c1:2026-12-17', job);   // 不同的資料庫（另一個身分）各自算
    await Promise.resolve();
    release();
    t.eq(await Promise.all([a, b, other]), ['AI 的歌單', 'AI 的歌單', 'AI 的歌單'], '結果一樣');
    t.eq(calls, 2, '同一個資料庫只叫一次（另一個資料庫各自一次）');
    await new Promise((r) => setTimeout(r, 0));
    t.ok(!TP.running(db, 'phone-day:c1:2026-12-17'), '跑完就放掉');
    const bad = await TP.once(db, 'x', () => Promise.reject(new Error('逾時'))).then(() => 'ok', (e) => e.message);
    t.eq(bad, '逾時', '失敗照樣丟出來');
    await new Promise((r) => setTimeout(r, 0));
    t.eq(await TP.once(db, 'x', () => 'again'), 'again', '失敗之後可以再跑');
    t.eq(await TP.once(db, 'y', () => { throw new Error('同步丟錯'); }).then(() => 'ok', (e) => e.message), '同步丟錯', '同步丟錯也接得住');
  }

  // ---------------------------------------------------------------
  t.section('相冊：生圖照片＋聊天裡 TA 傳的照片＋最近 30 天 AI 文字照片；同一則訊息只出現一次，刪掉的、被換掉的版本、虛構模式、範本都不算');
  {
    const db = mkDb(), today = '2026-12-17';
    conv(db, 'c_dm', 'direct', ['ch1']);
    conv(db, 'c_grp', 'group', ['ch1', 'ch2']);
    conv(db, 'c_story', 'story', ['ch1']);
    conv(db, 'c_novel', 'direct', ['ch1'], { mode: 'novel' });
    conv(db, 'c_dm2', 'direct', ['ch2']);
    db.run('INSERT INTO turns (id, conversation_id, active_variant, variant_count, created_at) VALUES (?, ?, ?, ?, ?)', 't1', 'c_dm', 1, 2, 1);
    // 聊天裡的照片
    msg(db, { id: 'm_img', conv: 'c_dm', sender: 'ch1', at: at('2026-12-16', 20), meta: photo('樓下的貓', { image: '/uploads/g_cat.png' }) });   // 有 ai_photos，只算一次
    msg(db, { id: 'm_txt', conv: 'c_dm', sender: 'ch1', at: at('2026-12-15', 9), meta: photo('窗外在下雨') });
    msg(db, { id: 'm_del', conv: 'c_dm', sender: 'ch1', at: at('2026-12-15', 10), meta: photo('刪掉的'), deleted: at('2026-12-15', 11) });
    msg(db, { id: 'm_v0', conv: 'c_dm', sender: 'ch1', turn: 't1', variant: 0, at: at('2026-12-14', 8), meta: photo('被換掉的版本') });
    msg(db, { id: 'm_v1', conv: 'c_dm', sender: 'ch1', turn: 't1', variant: 1, at: at('2026-12-14', 8, 1), meta: photo('現在的版本') });
    msg(db, { id: 'm_story', conv: 'c_story', sender: 'ch1', at: at('2026-12-14', 9), meta: photo('故事裡的照片') });
    msg(db, { id: 'm_novel', conv: 'c_novel', sender: 'ch1', at: at('2026-12-14', 10), meta: photo('小說模式的照片') });
    msg(db, { id: 'm_user', conv: 'c_dm', sender: 'user', at: at('2026-12-14', 11), meta: photo('你傳的照片') });
    msg(db, { id: 'm_pet', conv: 'c_dm', sender: 'ch1', at: at('2026-12-14', 12), meta: photo('你兒子今天又拆家了') });
    msg(db, { id: 'm_grp', conv: 'c_grp', sender: 'ch1', at: at('2026-12-13', 12), meta: photo('大家一起吃的火鍋') });
    msg(db, { id: 'm_other', conv: 'c_dm2', sender: 'ch2', at: at('2026-12-13', 13), meta: photo('別的角色') });
    msg(db, { id: 'm_text', conv: 'c_dm', sender: 'ch1', kind: 'text', content: '晚安', at: at('2026-12-13', 14) });
    // 生圖服務的照片
    const ph = (id, mid, url, cap, t0) => db.run('INSERT INTO ai_photos (id, character_id, message_id, url, caption, created_at) VALUES (?, ?, ?, ?, ?, ?)', id, 'ch1', mid, url, cap, t0);
    ph('p_chat', 'm_img', '/uploads/g_cat.png', '樓下的貓', at('2026-12-16', 20, 1));
    ph('p_cam', null, '/uploads/g_cam.png', '請 TA 拍的晚霞', at(today, 9));
    ph('p_del', 'm_del', '/uploads/g_del.png', '跟著被刪掉的訊息', at('2026-12-15', 10));
    ph('p_bad', null, 'javascript:alert(1)', '網址不對', at(today, 8));
    ph('p_other', null, '/uploads/g_x.png', '別的角色', at(today, 7));
    db.run("UPDATE ai_photos SET character_id = 'ch2' WHERE id = 'p_other'");
    // 手機裡的文字照片
    daily(db, today, 'phone_extra', 'ch1', { date: today, at: at(today, 10), track: 'romance', src: { npc: 'ai', ledger: 'ai', photos: 'ai' }, photos: [{ kind: 'scenery', caption: '公司頂樓的風' }, { kind: 'you', caption: '你睡著的樣子' }] });
    daily(db, '2026-12-16', 'phone_extra', 'ch1', { date: '2026-12-16', at: at('2026-12-16', 10), track: 'romance', src: { npc: 'template', ledger: 'template', photos: 'template' }, photos: [{ kind: 'food', caption: '午餐，隨手拍的' }] });
    daily(db, '2026-12-12', 'phone_extra', 'ch1', { date: '2026-12-12', at: at('2026-12-12', 10), photos: [{ kind: 'food', caption: '午餐，隨手拍的' }, { kind: 'scenery', caption: '窗邊的光，下午四點' }] });   // 舊快取、範本
    daily(db, '2026-12-11', 'phone_extra', 'ch1', { date: '2026-12-11', at: at('2026-12-11', 10), photos: [{ kind: 'food', caption: '自己煮的番茄蛋' }] });   // 舊快取、AI
    daily(db, '2026-11-01', 'phone_extra', 'ch1', { date: '2026-11-01', at: at('2026-11-01', 10), src: { photos: 'ai' }, photos: [{ kind: 'food', caption: '超過 30 天' }] });
    const skip = ['你兒子一直盯著空碗看，肚子餓得不行了', '你兒子今天又拆家了'];
    const r = TP.album(db, { id: 'ch1', track: 'romance', today, days: 30, skipCaptions: skip });
    const ids = r.items.map((x) => x.id);
    t.eq(ids, ['x:2026-12-17:0', 'x:2026-12-17:1', 'p_cam', 'p_chat', 'm_txt', 'm_v1', 'm_grp', 'x:2026-12-11:0'], '收哪些、照時間排（新的在前；手機相冊照片的時間是那天寫的時候）');
    t.ok(!ids.includes('m_img'), '有生圖照片的那則訊息只出現一次');
    t.ok(!ids.includes('m_del') && !ids.includes('p_del'), '刪掉的訊息（連同它的生圖照片）不算');
    t.ok(!ids.includes('m_v0') && !ids.includes('m_story') && !ids.includes('m_novel'), '被換掉的版本、故事、小說模式不算');
    t.ok(!ids.includes('m_user') && !ids.includes('m_other') && !ids.includes('p_other'), '你傳的、別的角色的不算');
    t.ok(!ids.includes('m_pet'), '寵物提醒的範本照片不算');
    t.ok(!ids.some((x) => /2026-12-16|2026-12-12|2026-11-01/.test(x)), '範本的文字照片（新舊快取）、超過 30 天的都不算');
    t.ok(!ids.includes('p_bad'), '網址不對的不給');
    const by = Object.fromEntries(r.items.map((x) => [x.id, x]));
    t.eq([by.p_cam.type, by.p_cam.src, by.p_cam.origin, by.p_cam.messageId], ['image', 'ai-image', 'camera', null], '請 TA 拍的：真的圖片、沒有聊天可以回去');
    t.eq([by.p_chat.type, by.p_chat.origin, by.p_chat.messageId, by.p_chat.conversationId, by.p_chat.url], ['image', 'chat', 'm_img', 'c_dm', '/uploads/g_cat.png'], '聊天裡的生圖照片：帶訊息和聊天，可以回去看');
    t.eq([by.m_txt.type, by.m_txt.src, by.m_txt.conversationId], ['text', 'ai-text', 'c_dm'], '聊天裡沒有圖的照片：文字描述');
    t.eq([by['x:2026-12-17:1'].kindLabel, by['x:2026-12-17:1'].origin, by['x:2026-12-17:1'].type], ['偷拍你', 'phone', 'text'], '手機相冊的文字照片：戀愛線「偷拍你」');
    t.eq(r.next, null, '沒有下一頁');
    // 親情線：不收以前戀愛線時期的「偷拍你」；寫的時候就是親情線的「拍了你」照收
    daily(db, '2026-12-10', 'phone_extra', 'ch1', { date: '2026-12-10', at: at('2026-12-10', 10), track: 'bond', src: { photos: 'ai' }, photos: [{ kind: 'you', caption: '你在講電話' }] });
    const rb = TP.album(db, { id: 'ch1', track: 'bond', today, days: 30, skipCaptions: skip });
    const bids = rb.items.map((x) => x.id);
    t.ok(!bids.includes('x:2026-12-17:1') && bids.includes('x:2026-12-17:0'), '親情線：戀愛線時期的「偷拍你」不收，其他照收');
    t.eq(rb.items.filter((x) => x.id === 'x:2026-12-10:0').map((x) => x.kindLabel), ['拍了你'], '親情線寫的「拍了你」照收，標籤是「拍了你」');
    // 分頁：每頁 3 張，接著讀不重複、不漏
    let page = TP.album(db, { id: 'ch1', track: 'romance', today, days: 30, skipCaptions: skip, limit: 3 }), all = page.items.map((x) => x.id), guard = 0;
    t.eq(page.items.length, 3, '第一頁 3 張');
    t.ok(!!page.next, '有下一頁的游標');
    while (page.next && guard++ < 10) { page = TP.album(db, { id: 'ch1', track: 'romance', today, days: 30, skipCaptions: skip, limit: 3, before: page.next }); all = all.concat(page.items.map((x) => x.id)); }
    const full = TP.album(db, { id: 'ch1', track: 'romance', today, days: 30, skipCaptions: skip, limit: 60 }).items.map((x) => x.id);
    t.eq(all, full, '一頁一頁讀完跟一次讀完一樣');
    t.eq(new Set(all).size, all.length, '沒有重複');
    t.eq(TP.cursorOf('abc'), null, '壞掉的游標當作從頭');
  }

  t.section('音樂：最近常聽只算 AI 歌單、合併次數；分享過（兩個方向）和一起聽過是真的紀錄');
  {
    const db = mkDb(), today = '2026-12-17';
    const day = (d, src, pl) => daily(db, d, 'phone', 'ch1', Object.assign({ date: d, memos: [], searches: [], playlist: pl }, src ? { src } : {}));
    const S = (title, artist, why) => ({ title, artist, why: why || '' });
    day('2026-12-17', 'ai', [S('晴天', '周杰倫', '想起放學'), S('突然好想你', '五月天')]);
    day('2026-12-16', 'ai', [S('晴天', '周杰倫'), S('晴天', '周杰倫'), S('倔強', '五月天')]);   // 同一天重複只算一次
    day('2026-12-15', 'ai', [S('  晴天 ', '周杰倫'), S('倔強', '五月天')]);
    day('2026-12-14', 'template', [S('稻香', '周杰倫')]);
    day('2026-12-13', null, TP.TPL.songs.slice(0, 3));   // 舊快取的範本
    day('2026-11-01', 'ai', [S('很久以前', '某人')]);    // 超過 30 天
    conv(db, 'c_dm', 'direct', ['ch1'], { listenHist: [
      { at: at('2026-12-10', 22), songs: ['晴天', '倔強'], minutes: 18.4, note: 'TA 自己的感想，不給畫面' },
      { at: at('2026-12-16', 23), songs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], minutes: 40 },
      { at: 0, songs: ['壞的'] }
    ] });
    db.run('INSERT INTO turns (id, conversation_id, active_variant, variant_count, created_at) VALUES (?, ?, ?, ?, ?)', 't9', 'c_dm', 1, 2, 1);
    const mus = (o) => msg(db, Object.assign({ conv: 'c_dm', meta: { action: { type: 'music', title: o.title, artist: o.artist || '' }, song: { title: o.title, artist: o.artist || '', previewUrl: o.preview || '', artwork: o.art || '' } } }, o));
    mus({ id: 's_mine', sender: 'user', title: '小情歌', artist: '蘇打綠', at: at('2026-12-16', 21), preview: 'https://audio.example.test/a.m4a' });
    mus({ id: 's_theirs', sender: 'ch1', title: '給你們', artist: '張宇', at: at('2026-12-15', 21), preview: 'http://insecure.example.test/b.m4a' });
    mus({ id: 's_del', sender: 'ch1', title: '刪掉的', at: at('2026-12-15', 22), deleted: at('2026-12-15', 23) });
    mus({ id: 's_v0', sender: 'ch1', title: '被換掉的版本', at: at('2026-12-14', 21), turn: 't9', variant: 0 });
    mus({ id: 's_sys', sender: 'system', title: '系統', at: at('2026-12-14', 22) });
    msg(db, { id: 's_photo', conv: 'c_dm', sender: 'ch1', at: at('2026-12-14', 23), meta: photo('不是音樂') });
    const r = TP.music(db, { id: 'ch1', convId: 'c_dm', today, days: 30 });
    t.eq(r.recent.map((x) => [x.title, x.days, x.last]), [['晴天', 3, '2026-12-17'], ['倔強', 2, '2026-12-16'], ['突然好想你', 1, '2026-12-17']], '次數合併、範本和超過 30 天的不算');
    t.ok(!r.recent.some((x) => TP.isTplSong(x) || x.title === '稻香'), '範本的歌一首都沒有');
    t.eq(r.shared.map((x) => [x.id, x.dir, x.title, x.date]), [['s_mine', 'mine', '小情歌', '2026-12-16'], ['s_theirs', 'theirs', '給你們', '2026-12-15']], '分享過：方向、日期；刪掉的、被換掉的、系統的不算');
    t.eq([r.shared[0].previewUrl, r.shared[1].previewUrl], ['https://audio.example.test/a.m4a', ''], '試聽網址只收 https');
    t.eq(r.together.map((x) => [x.date, x.minutes, x.songs.length]), [['2026-12-16', 40, 8], ['2026-12-10', 18, 2]], '一起聽過：新的在前、分鐘取整、最多 8 首、壞的紀錄不收');
    t.ok(r.together.every((x) => !('note' in x)), 'TA 自己的感想不給畫面');
    const none = TP.music(db, { id: 'ch1', convId: null, today, days: 30 });
    t.eq([none.shared.length, none.together.length], [0, 0], '還沒有聊天：分享過、一起聽過都是空的');
  }

  // ---------------------------------------------------------------
  // 行事曆（GET /phone/calendar）：只排真的資料。2026-12-17（T2）起跟 TA 有關的都讀共用的行事曆 ywLifeCalendar（char=TA），
  // 所以這幾段直接跑 yw-phone-routes.mjs 裡的 ywTpCalendar（路由就是它）＋真的 ywLifeCalendar，資料庫用 index.app.js 的資料表結構（ECA＋QCA 遷移）
  const HOST = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
  const PHONE = fs.readFileSync(path.join(t.root, 'yw-phone-routes.mjs'), 'utf8');
  const DAILY = fs.readFileSync(path.join(t.root,'yw-life-routes.mjs'),'utf8');
  const APP = [HOST,PHONE,DAILY].join('\n');
  const cut = (name) => {
    const a = APP.indexOf('\nfunction ' + name + '(');
    if (a < 0) throw new Error('找不到 function ' + name);
    return APP.slice(a + 1, APP.indexOf('\n}', a + 1) + 2);
  };
  const cutLine = (start) => { const a = APP.indexOf(start); if (a < 0) throw new Error('找不到 ' + start); return APP.slice(a, APP.indexOf('\n', a)); };
  const ECA = (() => { const a = APP.indexOf('ECA = `'), b = APP.indexOf('`, QCA = [', a); return APP.slice(a + 7, b); })();
  const QCA = (() => {
    const a = APP.indexOf('QCA = [', APP.indexOf('ECA = `')), b = APP.indexOf('];', a), cx = {};
    vm.runInNewContext('var QCA = ' + APP.slice(a + 6, b + 1) + ';\n' + [...APP.matchAll(/^QCA\.push\((\[[^\n]*?\])\);/gm)].map((m) => 'QCA.push(' + m[1] + ');').join('\n') + '\nthis.Q = QCA;', cx);
    return cx.Q;
  })();
  const CAL_FNS = [
    cutLine('const Fx = '), cutLine('const ywLifeShareKey = '),
    cutLine('const ywLifeCalSrcs = '), cutLine('const ywLifeCalLabels = '), cutLine('const ywLifeCalMaxDays = '), cutLine('const ywLifeCalIcsQuery = '),
    cutLine('const ywCplDay = '), cutLine('const ywDaysKey = '), cutLine('const ywSideOf = '), cutLine('const ywMainSql = ')
  ].concat(['ywMainRow', 'ywTpCalendar', 'ac', 'ZNA', 'Mg', '_1', 'pi', 'ywLifeCalYmd', 'ywLifeCalHm', 'ywLifeCalWall', 'ywLifeCalAngel', 'ywCalendarGates', 'ywCalendarSchedules', 'ywLifeCalendar',
    'Ye', 'Fs', 'st', 'im', 'ub', 'ywDayRows', 'ywDayPublic', 'gJ', 'ywTpSchedSrc', 'QS', 'cu',
    'ywCplDn', 'ywCplDs', 'ywCplToday', 'ywCplYearDay', 'ywCplClip', 'ywDayClean', 'ywDayDate', 'ywDaysRaw', 'ywDaysOwn', 'ywDaysCouple', 'ywDayTitle', 'ywDayNext', 'ywDaysChar', 'ywDaysList'].map(cut)).join('\n');
  // 其他的用最少的替身：角色、使用者資料、關係階段、養成門檻（ba）、日記解鎖（cnA）、情侶空間、約會地點
  const CAL_STUBS = `
const WE = { schedule: 2 };
function zA(db, id) { const r = db.get("SELECT * FROM characters WHERE id = ?", id); return r ? { ...r, data: JSON.parse(r.data), createdAt: r.created_at } : null; }
function En(db) { return db.all("SELECT * FROM characters WHERE kind <> 'npc' ORDER BY pinned DESC, created_at").map((r) => ({ ...r, data: JSON.parse(r.data), createdAt: r.created_at })); }
function ot(db) { return { ...db.getSetting("user", {}) }; }
function bg(e, ch) { return { stage: e.db.get("SELECT stage FROM relationship WHERE character_id = ?", ch.id)?.stage ?? 0 }; }
function mQ(f) { return "到「朋友」就能看 TA 的" + (f === "diary" ? "日記" : "行程"); }
function wi(e, ch) { return ch.data.track === "bond" ? "bond" : "romance"; }
function SQ(e, id) { return { s_sea: { name: "海邊", bondName: "海邊散步" }, s_cafe: { name: "咖啡店" } }[id] ?? null; }
function IJ() { return []; }
function ba(e, id, f) { return GATE.open; }
function cnA(e, id) { return GATE.diary; }
function ywCplLive(e, id) { return GATE.couple ? { row: {} } : null; }
function ywCplData() { return { dates: GATE.couple.dates }; }
function ywCplStart() { return GATE.couple.start; }
`;
  function calEnv() {
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec(ECA);
    const seen = new Map();
    for (const [tb, c, d] of QCA) {
      if (!seen.has(tb)) seen.set(tb, new Set(raw.prepare(`PRAGMA table_info(${tb})`).all().map((r) => r.name)));
      if (!seen.get(tb).has(c)) { raw.exec(`ALTER TABLE ${tb} ADD COLUMN ${c} ${d}`); seen.get(tb).add(c); }
    }
    const reads = [], writes = [];
    const db = {
      raw,
      all: (s, ...a) => { reads.push(s); return raw.prepare(s).all(...a).map((r) => ({ ...r })); },
      get: (s, ...a) => { reads.push(s); const r = raw.prepare(s).get(...a); return r ? { ...r } : r; },
      run: (s, ...a) => { writes.push(s); raw.prepare(s).run(...a); },
      getSetting: (k, d) => { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); if (!r) return d; try { return JSON.parse(r.value); } catch (e) { return d; } },
      setSetting: (k, v) => { raw.prepare('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)').run(k, JSON.stringify(v)); }
    };
    const seed = (table, vals) => {
      const cols = raw.prepare(`PRAGMA table_info(${table})`).all(), row = Object.assign({}, vals);
      for (const c of cols) if (row[c.name] === undefined && c.notnull && c.dflt_value == null && !c.pk) row[c.name] = /INT|REAL/i.test(c.type) ? 0 : 'x';
      const ks = Object.keys(row);
      raw.prepare(`INSERT OR REPLACE INTO ${table}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`).run(...ks.map((k) => row[k]));
    };
    const NOW = at('2026-12-17', 12), GATE = { open: true, diary: true, couple: null };
    const cx = { console, Intl, YWTaPhone: TP, GATE };
    cx.globalThis = cx;
    vm.createContext(cx);
    vm.runInContext(CAL_STUBS + CAL_FNS + '\nthis.ywTpCalendar = ywTpCalendar; this.ywLifeCalendar = ywLifeCalendar;', cx);
    const A = { db, now: () => new Date(NOW), data: { tuning: { privacy: { cooldownSec: 60 } } }, llm: { get: () => ({ name: 'mock' }) }, bus: { publish() {} } };
    const call = (id, q) => {
      reads.length = 0;
      const r = cx.ywTpCalendar(A, id, (k) => (q || {})[k]);
      return { body: JSON.parse(JSON.stringify(r[0])), status: r[1], reads: reads.slice() };
    };
    // 角色：預設關係到了能看行程的階段（共用的行事曆照 relationship 算行程的門檻）
    const chr = (id, name, data, extra) => { seed('characters', Object.assign({ id, kind: 'custom', name, data: JSON.stringify(data || {}), created_at: at('2026-11-01', 9), updated_at: 1 }, extra || {})); seed('relationship', { character_id: id, stage: 3, stage_since: 1 }); };
    const convo = (id, members, settings) => seed('conversations', { id, type: 'direct', members: JSON.stringify(members), settings: JSON.stringify(settings || {}), created_at: 1 });
    const job = (id, type, cid, runAt, payload, status) => seed('jobs', { id, type, character_id: cid, run_at: runAt, payload: JSON.stringify(payload || {}), status: status || 'pending', created_at: 1 });
    const plan = (o) => seed('plans', { id: o.id, character_id: o.ch || 'ch1', title: o.title, repeat: o.repeat, time: o.time == null ? '08:00' : o.time, date: o.date || null, weekday: o.weekday == null ? null : o.weekday,
      kind: o.kind || 'message', done_dates: JSON.stringify(o.done || []), active: o.active === false ? 0 : 1, created_at: o.created || at('2026-11-01', 9) });
    const todo = (id, title, due, by, done) => seed('todos', { id, title, note: '', due_at: due, created_by: by, created_at: 1, done_at: done || null });
    const day = (date, kind, ref, data) => seed('daily', { date, kind, ref, data: JSON.stringify(data) });
    const msg = (o) => seed('messages', { id: o.id, conversation_id: o.conv, sender: o.sender || 'system', kind: o.kind || 'system', content: o.content || '', meta: JSON.stringify(o.meta || {}), created_at: o.at, deleted_at: o.deleted || null });
    const life = (q) => JSON.parse(JSON.stringify(cx.ywLifeCalendar(A, q)));
    return { db, raw, A, NOW, GATE, call, reads, writes, seed, chr, convo, job, plan, todo, day, msg, life };
  }
  const kinds = (r, k) => r.items.filter((x) => x.kind === k);
  const titles = (r, k) => kinds(r, k).map((x) => x.date + ' ' + x.title);
  const dd = (r, k, title) => kinds(r, k).filter((x) => x.title === title).map((x) => x.date.slice(8));
  const cal = (E, month, q) => E.call('ch1', Object.assign({ month }, q || {})).body;

  t.section('行事曆：月份（二月、閏年）、每年的那一天（2/29 遇到平年算 2/28）、「讓 TA 知道你的行程」的新舊格式');
  {
    t.eq([TP.monthOf('2024-02').days, TP.monthOf('2026-02').days, TP.monthOf('2000-02').days, TP.monthOf('2100-02').days], [29, 28, 29, 28], '二月：閏年 29 天、平年 28 天（2000 年是閏年、2100 年不是）');
    t.eq([TP.monthOf('2026-12').first, TP.monthOf('2026-12').last, TP.monthOf('2026-04').last], ['2026-12-01', '2026-12-31', '2026-04-30'], '月初、月底');
    t.eq([TP.monthOf('2026-13'), TP.monthOf('2026-00'), TP.monthOf('26-12'), TP.monthOf(''), TP.monthOf('2026-12-01')], [null, null, null, null, null], '不合法的月份');
    t.eq([TP.monthAdd('2026-12', 1), TP.monthAdd('2026-01', -1), TP.monthAdd('2024-02', 12)], ['2027-01', '2025-12', '2025-02'], '跨年加減月份');
    t.eq([TP.yearDay(2025, '2024-02-29'), TP.yearDay(2028, '2024-02-29'), TP.yearDay(2026, '12-31'), TP.yearDay(2026, '02-30')], ['2025-02-28', '2028-02-29', '2026-12-31', ''], '每年的那一天');
    t.eq(TP.calendar(mkDb(), { id: 'ch1', month: '2026-13' }), null, '月份不對就不算');
    const sh = (v) => { const o = TP.shareOf(v); return [o.todos, o.plans, o.journal, o.mood, o.saved]; };
    t.eq(sh(null), [true, null, null, null, false], '沒存過：開著（跟 index.app.js 的 ywLifeShare 一樣）');
    t.eq([sh(false), sh(true)], [[false, null, null, null, true], [true, null, null, null, true]], '更舊的布林值：當成待辦');
    t.eq(sh({ todos: false, at: 1 }), [false, null, null, null, true], 'W1 的 { todos }：只有待辦，其他幾類沒有說');
    t.eq(sh({ todos: true, plans: false, journal: true, mood: false }), [true, false, true, false, true], '之後多 plans／journal／mood 的格式也讀得懂');
    t.eq([sh({ todos: 'no' }), sh([false]), sh('false')], [[true, null, null, null, false], [true, null, null, null, false], [true, null, null, null, false]], '讀不懂的：當成沒存過（開著）');
  }

  t.section('行事曆（ywTpCalendar）・手機上鎖：只回 locked，不讀任何待辦、計畫、提醒、行程；先過鎖再過門檻');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼', { privacyLock: { phone: true } });
    E.todo('td_u', '繳電費', at('2026-12-18', 10), 'user');
    E.plan({ id: 'p1', title: '早睡', repeat: 'daily' });
    const lk = E.call('ch1', { month: '2026-12' });
    t.ok(lk.status === 200 && lk.body.locked === true && lk.body.privacy.locked === true && !('items' in lk.body), '上鎖：只回 locked，沒有 items', lk.body);
    t.ok(!lk.reads.some((s) => /\b(todos|plans|jobs|daily|messages|conversations)\b/.test(s)), '上鎖：沒有讀待辦、計畫、提醒、行程、聊天', lk.reads);
    E.db.setSetting('privacy:ch1:phone', { until: E.NOW + 3600e3 });
    t.ok(Array.isArray(E.call('ch1', { month: '2026-12' }).body.items), 'TA 答應讓你看（期限內）：讀得到');
    E.db.setSetting('privacy:ch1:phone', { until: E.NOW - 1 });
    t.eq(E.call('ch1', { month: '2026-12' }).body.locked, true, '答應的期限過了：又鎖上');
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ privacyLock: { phone: false, diary: true } }));
    E.GATE.open = false;
    const g = E.call('ch1', { month: '2026-12' });
    t.ok(g.body.gate && g.body.gate.feature === 'schedule' && !('items' in g.body), '沒上鎖、還沒到養成門檻：回 gate（跟日程同一個），不給內容', g.body);
    t.ok(!g.reads.some((s) => /\b(todos|plans|jobs|daily)\b/.test(s)), '門檻擋住時也沒有讀待辦、計畫、提醒、行程', g.reads);
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ privacyLock: { phone: true }, growth: { enabled: false } }));
    t.eq(E.call('ch1', { month: '2026-12' }).body.locked, true, '養成模式關掉：不用等關係，但 TA 設了上鎖還是先擋（鎖在門檻前面）');
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ growth: { enabled: false } }));
    t.ok(Array.isArray(E.call('ch1', { month: '2026-12' }).body.items), '養成模式關掉、沒上鎖：讀得到');
    t.eq(E.call('nobody', {}).status, 404, '找不到角色：404');
    t.eq(E.writes, [], '行事曆只讀：一列都沒寫');
  }

  t.section('行事曆・讓 TA 知道你的行程：關掉後你自己記的待辦不在 TA 的行事曆；TA 幫你記的照列；別的角色記的永遠不列');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼'); E.chr('ch2', '林知夏');
    E.todo('td_u', '繳電費', at('2026-12-18', 10), 'user');
    E.todo('td_done', '寄包裹', at('2026-12-16', 9), 'user', at('2026-12-16', 10));
    E.todo('td_ta', '買一把傘', at('2026-12-19', 9), 'ch1');
    E.todo('td_o', '林知夏記的事', at('2026-12-19', 11), 'ch2');
    E.todo('td_nodue', '沒有日期的待辦', null, 'user');
    const ts = (b) => kinds(b, 'todo').map((x) => [x.date, x.title, x.sub, x.state]);
    const on = cal(E, '2026-12');
    t.eq(on.share, { todos: true, saved: false }, '沒存過：開著（回傳 share 讓畫面說明）');
    t.eq(ts(on), [['2026-12-16', '寄包裹', '你自己記的待辦', 'done'], ['2026-12-18', '繳電費', '你自己記的待辦', ''], ['2026-12-19', '買一把傘', '江嶼 幫你記的待辦', '']],
      '開著：你自己記的、TA 幫你記的都在（做完的標完成）；別的角色記的、沒有日期的不列');
    for (const v of [{ todos: false, at: 1 }, false, { todos: false, plans: true, journal: true, mood: true }]) {
      E.db.setSetting('yw:lifeShare', v);
      const off = cal(E, '2026-12'), js = JSON.stringify(off);
      t.eq(ts(off), [['2026-12-19', '買一把傘', '江嶼 幫你記的待辦', '']], '關掉（' + JSON.stringify(v) + '）：只剩 TA 幫你記的');
      t.ok(!/繳電費|寄包裹|林知夏記的事/.test(js) && off.share.todos === false, '關掉：整份回傳裡沒有你自己記的、別的角色記的待辦標題', js.slice(0, 200));
    }
    E.db.setSetting('yw:lifeShare', { todos: true, plans: false });
    t.eq(ts(cal(E, '2026-12')).length, 3, '新格式 { todos:true, … }：照樣列你的待辦');
    const o2 = E.call('ch2', { month: '2026-12' }).body;
    t.eq(kinds(o2, 'todo').map((x) => x.title), ['寄包裹', '繳電費', '林知夏記的事'], '換一位 TA：只有你的和這位 TA 記的（江嶼記的不給）');
  }

  t.section('行事曆・來源：每一筆都標出處，跟共用的行事曆（char=TA）那一筆一樣；行程照 TA 那邊的日期；只讀');
  {
    const E = calEnv();
    E.db.setSetting('user', { nickname: '小雨', birthday: '2000-12-30' });
    E.chr('ch1', '江嶼', { birthday: '1998-12-31', anniversaries: [{ date: '2025-12-24', label: '跨年前的約定' }] });
    E.chr('ch2', '林知夏', { birthday: '12-20' });
    E.convo('c_dm', ['ch1']);
    E.todo('td_u', '繳電費', at('2026-12-18', 10), 'user');
    E.todo('td_ta', '買一把傘', at('2026-12-19', 9), 'ch1');
    E.plan({ id: 'p1', title: '交報告', repeat: 'once', date: '2026-12-24', time: '09:00' });
    E.plan({ id: 'p2', title: '林知夏的計畫', ch: 'ch2', repeat: 'daily' });
    E.job('j_r', 'reminder', 'ch1', at('2026-12-18', 8), { kind: 'message', label: '帶傘' });
    E.job('j_r2', 'reminder', 'ch2', at('2026-12-18', 9), { kind: 'message', label: '別人的提醒' });
    E.job('j_d', 'date_start', 'ch1', at('2026-12-20', 19), { sceneId: 's_sea' });
    E.day('2026-12-17', 'schedule', 'ch1', [{ time: '13:00', activity: '午休', place: '', source: 'ai' }, { time: '08:00', activity: '晨跑', place: '河堤', inner: '祕密內心話', source: 'ai' }]);
    E.day('2026-12-16', 'schedule', 'ch1', [{ time: '08:00', activity: '起床', source: 'local' }]);
    E.day('2026-12-17', 'schedule', 'ch2', [{ time: '09:00', activity: '林知夏的行程', source: 'ai' }]);
    E.day('2026-12-15', 'diary', 'ch1', { text: '今天下雨。\n雨聲讓人想起以前住的地方。', src: 'ai' });
    const r = E.call('ch1', { month: '2026-12' }), b = r.body, js = JSON.stringify(b);
    const lf = E.life({ from: '2026-11-30', to: '2027-01-01', char: 'ch1', all: true });
    const byId = {};
    lf.items.forEach((x) => { byId[x.id] = x; });
    const fromLife = b.items.filter((x) => x.from);
    t.ok(fromLife.length >= 6, '共用的行事曆有的（待辦、計畫、提醒、約會、生日、紀念日）都從它來', b.items.map((x) => x.kind + ':' + x.title));
    t.ok(fromLife.filter((x) => x.id !== 'todo:td_u' && x.id.indexOf('birthday:user') !== 0).every((x) => byId[x.id] && byId[x.id].gen === x.gen && byId[x.id].label === x.label && byId[x.id].date === x.date),
      '每一筆的 id、gen、label、日期跟 GET /api/life/calendar?char=TA 那一筆一樣', fromLife.map((x) => [x.id, x.gen, x.label]));
    t.eq(fromLife.map((x) => [x.from, x.kind, x.gen, x.label]).sort(), [
      ['anniversary', 'anniv', 'author', '作者設定'], ['birthday', 'bday', 'author', '作者設定'], ['birthday', 'bday', 'data', '依資料整理'],
      ['date', 'date', 'data', '依資料整理'], ['plan', 'plan', 'data', '依資料整理'], ['reminder', 'remind', 'data', '依資料整理'],
      ['todo', 'todo', 'data', '依資料整理'], ['todo', 'todo', 'data', '依資料整理']].sort(),
    '出處：待辦、計畫、提醒、約會、你的生日＝依資料整理；TA 的生日、你們的紀念日（角色設定裡寫的）＝作者設定');
    t.ok(b.items.every((x) => ['AI 生成', '依資料整理', '作者設定'].indexOf(x.label) >= 0 && x.src === x.gen), '每一筆都有畫面上的標籤（AI 生成／依資料整理／作者設定）');
    t.eq(kinds(b, 'diary').map((x) => [x.date, x.gen, x.label]), [['2026-12-15', 'ai', 'AI 生成']], 'TA 寫日記的日子：AI 生成（手機自己整理的）');
    t.eq(titles(b, 'bday'), ['2026-12-30 你的生日', '2026-12-31 江嶼 的生日'], '生日：你的、這位 TA 的（別的角色的生日不列）');
    t.eq(kinds(b, 'remind').map((x) => [x.date, x.time, x.title, x.sub, x.ref]), [['2026-12-18', '08:00', '江嶼會傳訊息提醒你', '帶傘', { conv: 'c_dm' }]], 'TA 答應的提醒：標題和內容分兩行，點了回到聊天；別的角色的提醒不列');
    t.eq(kinds(b, 'date').map((x) => [x.date, x.time, x.title, x.sub, x.ref]), [['2026-12-20', '19:00', '約會：海邊', '你們約好了', { conv: 'c_dm' }]], '約好的約會');
    t.eq(kinds(b, 'plan').map((x) => [x.date, x.title, x.sub]), [['2026-12-24', '交報告', '你的計畫（江嶼 幫你記著）']], '你的計畫（這位 TA 幫你記著）；別的角色盯的計畫不列');
    t.eq(b.days['2026-12-17'], { sched: 'ai', rows: [{ time: '08:00', activity: '晨跑', place: '河堤' }, { time: '13:00', activity: '午休', place: '' }] }, 'AI 排的行程（共用的行事曆標 AI 生成）照時間排好');
    t.eq(b.days['2026-12-16'], { sched: 'template', rows: [] }, '範本行程：只說是範本，不給內容');
    t.ok(!/祕密內心話|林知夏的行程|林知夏的計畫|別人的提醒/.test(js), 'TA 的內心話、別的角色的行程／計畫／提醒都不在回傳裡');
    t.ok(!Object.keys(b.days).some((d) => d > '2026-12-17'), '還沒到的日子沒有行程（不先編）');
    t.eq(b.closed, {}, '到了能看行程的關係：沒有「TA 沒有公開」');
    t.eq(E.writes, [], '只讀：一列都沒寫');
    // 共用的行事曆說還看不到行程（養成門檻，跟日程一樣算）：行程那一塊寫「TA 沒有公開」
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ birthday: '1998-12-31' }));
    E.raw.prepare("UPDATE relationship SET stage = 0 WHERE character_id = 'ch1'").run();
    const g = E.call('ch1', { month: '2026-12' }).body;
    t.ok(g.closed && /朋友/.test(g.closed.schedule || '') && !Object.keys(g.days).length, '還看不到 TA 的行程：closed.schedule 寫原因，一天的行程都不給', [g.closed, g.days]);
  }

  t.section('行事曆・時區：TA 住在別的時區時，行程照 TA 那邊的日期排；月份邊界那天也在（前後多讀一天）');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼', { timezone: 'Asia/Tokyo' });
    E.day('2027-01-01', 'schedule', 'ch1', [{ time: '00:30', activity: '跨年夜還沒睡', place: '家', source: 'ai' }]);
    E.day('2026-12-01', 'schedule', 'ch1', [{ time: '23:30', activity: '月初的晚上', place: '家', source: 'ai' }]);
    const dec = cal(E, '2026-12'), jan = cal(E, '2027-01');
    t.ok(!dec.days['2027-01-01'] && dec.days['2026-12-01'] && dec.days['2026-12-01'].rows[0].time === '23:30', '12 月：TA 那邊 12/1 23:30 的行程在 12/1（不管這台裝置在哪個時區），1/1 的不在', Object.keys(dec.days));
    t.eq(jan.days['2027-01-01'], { sched: 'ai', rows: [{ time: '00:30', activity: '跨年夜還沒睡', place: '家' }] }, '1 月：TA 那邊 1/1 00:30 的行程在 1/1，時間是 TA 那邊的');
  }

  t.section('行事曆・你的計畫照重複規則展開（每天、平日、每週、一次），建立之前的日子不算，停掉的不列');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼'); E.chr('ch2', '林知夏');
    E.plan({ id: 'p_daily', title: '早睡', repeat: 'daily', time: '23:00', created: at('2026-12-10', 9), done: ['2026-12-12'] });
    E.plan({ id: 'p_wd', title: '背單字', repeat: 'weekdays', time: '07:30' });
    E.plan({ id: 'p_wk', title: '打掃房間', repeat: 'weekly', weekday: 0, time: '10:00' });
    E.plan({ id: 'p_once', title: '交報告', repeat: 'once', date: '2026-12-24', time: '09:00', kind: 'call' });
    E.plan({ id: 'p_jan', title: '明年的事', repeat: 'once', date: '2027-01-05' });
    E.plan({ id: 'p_off', title: '停掉的每日計畫', repeat: 'daily', active: false });
    E.plan({ id: 'p_fired', title: '已經提醒過的', repeat: 'once', date: '2026-12-15', active: false });
    E.plan({ id: 'p_cancel', title: '取消的', repeat: 'once', date: '2026-12-28', active: false });
    E.plan({ id: 'p_other', ch: 'ch2', title: '別的角色', repeat: 'daily' });
    const r = cal(E, '2026-12');
    t.eq(dd(r, 'plan', '早睡'), Array.from({ length: 22 }, (_, i) => String(10 + i)), '每天：從建立那天（12/10）排到月底');
    t.eq(dd(r, 'plan', '背單字'), ['01', '02', '03', '04', '07', '08', '09', '10', '11', '14', '15', '16', '17', '18', '21', '22', '23', '24', '25', '28', '29', '30', '31'], '平日：週一到週五');
    t.eq(dd(r, 'plan', '打掃房間'), ['06', '13', '20', '27'], '每週：只在週日（weekday 0）');
    t.eq(kinds(r, 'plan').filter((x) => x.title === '交報告').map((x) => [x.date, x.time]), [['2026-12-24', '09:00']], '一次：只在那天');
    t.eq([dd(r, 'plan', '已經提醒過的'), dd(r, 'plan', '取消的'), dd(r, 'plan', '停掉的每日計畫'), dd(r, 'plan', '明年的事'), dd(r, 'plan', '別的角色')], [['15'], [], [], [], []],
      '提醒過的一次性計畫照列；還沒到就停掉的、停掉的重複計畫、別的月份、別的角色都不列');
    const p12 = kinds(r, 'plan').filter((x) => x.title === '早睡');
    t.eq([p12[2].date, p12[2].state, p12[3].state], ['2026-12-12', 'done', ''], '打卡過的那天標「完成了」');
    t.ok(kinds(r, 'plan').every((x) => x.sub === '你的計畫（江嶼 幫你記著）' && x.gen === 'data' && x.from === 'plan'), '寫明是你的計畫（TA 幫你記著），標「依資料整理」，出處是共用的行事曆');
    t.eq(dd(cal(E, '2027-01'), 'plan', '明年的事'), ['05'], '下個月才有的就在下個月');
    t.eq([dd(cal(E, '2026-11'), 'plan', '早睡').length, dd(cal(E, '2028-02'), 'plan', '早睡').length], [0, 29], '建立之前的月份一天都不列；之後的月份照排（2028 年 2 月有 29 天）');
    t.eq(dd(cal(E, '2026-11'), 'plan', '背單字').pop(), '30', '月底那天照列，不會被前後多讀的那一天擠進別的月份');
    const E2 = calEnv();
    E2.chr('ch1', '江嶼');
    E2.plan({ id: 'q1', title: '喝水', repeat: 'daily', created: at('2025-01-01', 9) });
    E2.plan({ id: 'q2', title: '週日散步', repeat: 'weekly', weekday: 0, created: at('2025-01-01', 9) });
    t.eq([dd(cal(E2, '2026-02'), 'plan', '喝水').length, dd(cal(E2, '2028-02'), 'plan', '喝水').length, dd(cal(E2, '2026-02'), 'plan', '喝水').pop(), dd(cal(E2, '2028-02'), 'plan', '喝水').pop()], [28, 29, '28', '29'], '每天的計畫：平年二月 28 天、閏年 29 天');
    t.eq(dd(cal(E2, '2026-02'), 'plan', '週日散步'), ['01', '08', '15', '22'], '每週：2026 年 2 月的四個週日（2/1 是週日）');
    t.eq(dd(cal(E2, '2026-03'), 'plan', '週日散步'), ['01', '08', '15', '22', '29'], '下個月接著算（3/1 也是週日）');
  }

  t.section('行事曆・生日跨年（12/31、1/1）、紀念日的週年、2/29 的紀念日');
  {
    const E = calEnv();
    E.db.setSetting('user', { birthday: '01-01' });
    E.chr('ch1', '江嶼', { birthday: '1998-12-31', anniversaries: [{ date: '2024-02-29', label: '第一次見面' }, { date: '2025-12-31', label: '跨年夜' }, { date: 'bad', label: '壞的' }, null] });
    const ann = (r) => kinds(r, 'anniv').map((x) => [x.date, x.title, x.sub]);
    t.eq(titles(cal(E, '2026-12'), 'bday'), ['2026-12-31 江嶼 的生日'], '12 月：TA 的生日在 12/31，你的生日（1/1，前後多讀的那一天）不會跑進來');
    t.eq(titles(cal(E, '2027-01'), 'bday'), ['2027-01-01 你的生日'], '隔年 1 月：你的生日；TA 的生日（12/31）不會跑進來');
    t.eq(titles(cal(E, '1997-12'), 'bday'), [], '出生之前的年份不列 TA 的生日');
    t.eq(ann(cal(E, '2026-12')), [['2026-12-31', '跨年夜', '你和江嶼的紀念日・1 週年']], '每年的紀念日算週年');
    t.eq(ann(cal(E, '2025-02')), [['2025-02-28', '第一次見面', '你和江嶼的紀念日・1 週年']], '2/29 的紀念日：平年算 2/28');
    t.eq(ann(cal(E, '2028-02')), [['2028-02-29', '第一次見面', '你和江嶼的紀念日・4 週年']], '閏年照樣在 2/29');
    t.eq(ann(cal(E, '2024-02')), [['2024-02-29', '第一次見面', '你和江嶼的紀念日']], '第一年：就是那一天，不算週年');
    t.eq(ann(cal(E, '2023-02')), [], '那一天之前的年份不列');
  }

  t.section('行事曆・約會（約好的、去過的）、TA 答應的提醒、一起聽；取消的不列、找不到地點的約好的約會不列、月份邊界');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼');
    E.convo('c_dm', ['ch1'], { listenHist: [
      { at: at('2026-12-16', 23, 10), songs: ['晴天', '倔強', '', '稻香', '夜曲', '七里香'], minutes: 18.4 },
      { at: 0, songs: ['壞的'] }, { at: at('2026-11-30', 22), songs: ['上個月的歌'] }, { at: at('2026-12-02', 22), songs: [] }
    ] });
    E.job('j_date', 'date_start', 'ch1', at('2026-12-20', 19), { sceneId: 's_sea' });
    E.job('j_date_x', 'date_start', 'ch1', at('2026-12-21', 19), { sceneId: 's_gone' });
    E.job('j_date_c', 'date_start', 'ch1', at('2026-12-22', 19), { sceneId: 's_cafe' }, 'cancelled');
    E.job('j_date_prep', 'reminder', 'ch1', at('2026-12-20', 18, 30), { kind: 'message', label: '約會：海邊', reason: '提醒對方晚上的約會' });
    E.job('j_went_prep', 'reminder', 'ch1', at('2026-12-05', 14, 30), { kind: 'message', label: '約會：海邊', reason: '提醒對方下午的約會' }, 'done');
    E.job('j_wake', 'reminder', 'ch1', at('2026-12-18', 7), { kind: 'call', label: '起床', reason: '叫對方起床' });
    E.job('j_ask', 'reminder', 'ch1', at('2026-12-10', 21), { kind: 'message', label: '提醒', reason: '對方請你這個時間提醒他：交報告' }, 'done');
    E.job('j_fail', 'reminder', 'ch1', at('2026-12-11', 21), { kind: 'call', callKind: 'ask', label: '打電話', reason: '' }, 'failed');
    E.job('j_cx', 'reminder', 'ch1', at('2026-12-12', 21), { kind: 'message', label: '取消的' }, 'cancelled');
    E.job('j_nov', 'reminder', 'ch1', at('2026-11-30', 23, 59), { kind: 'message', label: '上個月的提醒' });
    E.job('j_jan', 'reminder', 'ch1', at('2027-01-01', 0, 1), { kind: 'message', label: '下個月的提醒' });
    E.job('j_pro', 'proactive', 'ch1', at('2026-12-19', 9), {});
    E.msg({ id: 'm_went', conv: 'c_dm', content: '你們到了「海邊」', meta: { date: { sceneId: 's_sea', phase: 'start' } }, at: at('2026-12-05', 15) });
    E.msg({ id: 'm_end', conv: 'c_dm', content: '約會結束', meta: { date: { sceneId: 's_sea', phase: 'end' } }, at: at('2026-12-05', 18) });
    E.msg({ id: 'm_old', conv: 'c_dm', content: '你們到了「舊地點」', meta: { date: { sceneId: 's_old', phase: 'start' } }, at: at('2026-12-06', 15) });
    E.msg({ id: 'm_del', conv: 'c_dm', content: '你們到了「海邊」', meta: { date: { sceneId: 's_sea', phase: 'start' } }, at: at('2026-12-07', 15), deleted: at('2026-12-07', 16) });
    const r = cal(E, '2026-12');
    t.eq(kinds(r, 'date').map((x) => [x.date, x.time, x.title, x.sub, x.state]), [
      ['2026-12-05', '15:00', '約會：海邊', '你們去過了', 'done'],
      ['2026-12-06', '15:00', '約會：舊地點', '你們去過了', 'done'],
      ['2026-12-20', '19:00', '約會：海邊', '你們約好了', 'planned']
    ], '去過的（聊天裡「你們到了」那一則）、約好的；取消的、地點找不到的約好的約會、刪掉的訊息都不列');
    t.eq([kinds(r, 'date')[0].ref, kinds(r, 'date')[2].ref], [{ conv: 'c_dm', msg: 'm_went' }, { conv: 'c_dm' }], '點了回到聊天（去過的帶那一則訊息）');
    t.eq(kinds(r, 'remind').map((x) => [x.date, x.time, x.title, x.sub, x.state]), [
      ['2026-12-10', '21:00', '江嶼傳訊息提醒了你', '你說：「交報告」', 'done'],
      ['2026-12-11', '21:00', '江嶼原本要打電話給你', '', 'failed'],
      ['2026-12-18', '07:00', '江嶼會打電話叫你起床', '', 'planned']
    ], 'TA 答應的提醒：送出的、沒送出的、還沒到的說法不一樣；約會那天（約好的、去過的）的約會提醒不重複；取消的不列');
    t.eq(kinds(r, 'listen').map((x) => [x.date, x.time, x.title, x.sub]), [['2026-12-16', '23:10', '一起聽了 18 分鐘', '晴天、倔強、稻香、夜曲']], '一起聽：分鐘取整、最多列 4 首；壞的紀錄、沒有歌的、別的月份不列');
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ track: 'bond' }));
    t.eq(titles(cal(E, '2026-12'), 'date').map((x) => x.slice(11)), ['出門：海邊散步', '出門：舊地點', '出門：海邊散步'], '親情線叫「出門」（地點用親情線的名字）');
    E.raw.prepare("UPDATE characters SET data = '{}' WHERE id = 'ch1'").run();
    t.eq([kinds(cal(E, '2026-11'), 'remind').map((x) => x.date + ' ' + x.title + '／' + x.sub), kinds(cal(E, '2027-01'), 'remind').map((x) => x.date + ' ' + x.title + '／' + x.sub)],
      [['2026-11-30 江嶼會傳訊息提醒你／上個月的提醒'], ['2027-01-01 江嶼會傳訊息提醒你／下個月的提醒']], '月底 23:59、月初 00:01 的提醒各在自己的月份；內容是 TA 記下來的那句');
    t.ok(r.items.every((x) => (x.gen === 'data' || x.gen === 'ai' || x.gen === 'author') && x.title), '每一筆都有來源和標題');
  }

  t.section('行事曆・日記上鎖或還沒解鎖就不列，只列 AI 寫的日記');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼');
    E.day('2026-12-15', 'diary', 'ch1', { text: '今天下雨。\n雨聲讓人想起以前住的地方。', src: 'ai' });
    E.day('2026-12-16', 'diary', 'ch1', { text: '今天在公司加班。\n晚上想起小雨說的話，忍不住笑了一下。\n明天也想早點聽到小雨的聲音。' });
    E.day('2026-12-14', 'diary', 'ch2', { text: '別的角色的日記', src: 'ai' });
    const shown = cal(E, '2026-12');
    t.eq(kinds(shown, 'diary').map((x) => [x.date, x.title, x.src, x.ref]), [['2026-12-15', '江嶼 寫了日記', 'ai', { date: '2026-12-15' }]], '沒鎖：只列 AI 寫的那一天（示範日記、別的角色的不算），標 AI 生成，點了翻開那一頁');
    t.eq(shown.diary, { shown: true, why: '', hint: '' }, '日記看得到');
    E.GATE.diary = false;
    const st0 = cal(E, '2026-12');
    t.eq([kinds(st0, 'diary').length, st0.diary.why], [0, 'stage'], '還沒解鎖：一天都不列，說是還沒解鎖');
    E.GATE.diary = true;
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ privacyLock: { diary: true } }));
    const pv = cal(E, '2026-12');
    t.eq([kinds(pv, 'diary').length, pv.diary.why, Array.isArray(pv.items)], [0, 'privacy', true], '日記上鎖（TA 沒有公開）：一天都不列；手機沒鎖，其他照列');
  }

  t.section('行事曆・認識（在一起）第 N 天、情侶空間的日子；同一天同名的只留一筆；排序（整天的在前）');
  {
    const E = calEnv();
    E.chr('ch1', '江嶼', {}, { created_at: at('2026-12-01', 9) });
    t.eq(titles(cal(E, '2026-12'), 'mile'), ['2026-12-07 認識第 7 天', '2026-12-30 認識第 30 天'], '認識第 7、30 天（跟 os/bond.js 一樣，認識那天是第 1 天）');
    const cp = { start: '2026-09-09', dates: [{ id: 'd1', title: '第一次牽手', date: '2025-12-24', yearly: true }, { id: 'd2', title: '看展', date: '2026-12-26', yearly: false }, { id: 'd3', title: '明年的', date: '2027-12-26', yearly: false }, { id: 'x', title: '壞的', date: '2026-02-30' }] };
    E.GATE.couple = cp;
    const b = cal(E, '2026-12', { together: '2026-09-09' });
    t.eq(b.items.filter((x) => x.date === '2026-12-17' && /第 100 天/.test(x.title)).map((x) => x.title), ['在一起第 100 天'], '你選的在一起那天和情侶空間算出同一個「在一起第 100 天」：只留一筆');
    t.ok(!titles(b, 'mile').some((x) => /認識/.test(x)), '選了在一起的日子，就不算「認識第 N 天」');
    t.eq(kinds(b, 'couple').map((x) => [x.date, x.title, x.sub]), [['2026-12-24', '第一次牽手', '情侶空間・1 週年'], ['2026-12-26', '看展', '情侶空間']], '情侶空間你加的日子：每年的算週年、一次的只在那天、別的年份和壞的日期不列');
    t.eq(titles(cal(E, '2026-09'), 'couple'), ['2026-09-09 在一起'], '在一起的第一天');
    E.GATE.couple = null;
    t.eq(titles(cal(E, '2026-12'), 'couple'), [], '情侶空間不能用（沒有、沒解鎖）就不列');
    t.eq(titles(cal(E, '2026-12', { together: '2099-01-01' }), 'mile')[0], '2026-12-07 認識第 7 天', '在一起的日子寫在未來：不算，照認識那天');
    // 同一天好幾件事：整天的在前（生日、紀念日、情侶空間），再照時間
    E.GATE.couple = cp;
    E.raw.prepare("UPDATE characters SET data = ? WHERE id = 'ch1'").run(JSON.stringify({ birthday: '12-24', anniversaries: [{ date: '2020-12-24', label: '平安夜' }] }));
    E.plan({ id: 'p1', title: '交報告', repeat: 'once', date: '2026-12-24', time: '09:00' });
    E.job('j1', 'reminder', 'ch1', at('2026-12-24', 8), { kind: 'message', label: '帶傘' });
    E.todo('td1', '寄卡片', at('2026-12-24', 8, 30), 'user');
    const s = cal(E, '2026-12');
    t.eq(s.items.filter((x) => x.date === '2026-12-24').map((x) => x.kind + ' ' + (x.time || '整天')), ['bday 整天', 'anniv 整天', 'couple 整天', 'remind 08:00', 'todo 08:30', 'plan 09:00'], '整天的在前，再照時間');
  }

  // ---------------------------------------------------------------
  // 動態（GET /phone/feed）
  const src = APP;
  const fn = (name) => {
    const start = src.indexOf('function ' + name + '(');
    const end = src.indexOf('\n}', start);
    if (start < 0 || end < 0) throw new Error('找不到 ' + name);
    return src.slice(start, end + 2);
  };
  const fnames = ['ywRelFeedOff', 'ywHidAuth', 'ywFeedCursor', 'ywFeedAuthorVisible', 'ywLikedBy', 'ywVisiblePosts', 'rtA', 'st'];
  const ctx = {};
  // F1（貼文的畫面資料）換成只帶測試要看的欄位；其他照 index.app.js 原本的程式跑
  vm.runInNewContext(fnames.map(fn).join('\n') + '\nfunction F1(e, A) { return { id: String(A.id), authorId: String(A.author_id), createdAt: Number(A.created_at), gen: A.gen ?? null }; }\nthis.F = { ' + fnames.join(', ') + ' };', ctx);
  const F = ctx.F;

  t.section('動態：朋友圈貼文的來源標示（posts.gen）；看不到 TA 的原因跟 index.app.js 的 ywRelFeedOff 一致');
  {
    t.eq([TP.postGen(null, '新買的鋼筆很好寫'), TP.postGen('ai'), TP.postGen('mock'), TP.postGen('???')], ['ai', 'ai', 'tpl', 'tpl'], '舊的（NULL）不是範本句＝模型寫的；mock、認不得的來源＝範本');
    t.eq([TP.postGen(null, '下雨了，記得帶傘。'), TP.postGen(null, ' 今天的天空很好看。 '), TP.postGen('ai', '下雨了，記得帶傘。')], ['tpl', 'tpl', 'ai'], '舊的（NULL）跟範本句一字不差＝範本；記了 ai 的照記的');
    t.eq([TP.postGenLabel(null, 'x'), TP.postGenLabel('ai'), TP.postGenLabel('mock'), TP.postGenLabel(null, '下雨了，記得帶傘。')], ['AI 生成', 'AI 生成', '', ''], '標籤只有「AI 生成」；範本沒有標籤（不列出）');
    const NOW = at('2026-12-17', 12), E = { now: () => new Date(NOW) };
    const cases = [
      [{}, null], [{ blocked: { at: 1 } }, 'blocked'], [{ blocked: { at: 1, hideFeed: false } }, null], [{ blocked: { hideFeed: true } }, 'blocked'],
      [{ blockedMe: { until: NOW + 3600e3 } }, 'blockedMe'], [{ blockedMe: { until: NOW - 1 } }, null], [{ blockedMe: {} }, 'blockedMe'],
      [{ rel: { unfriend: true } }, 'unfriend'], [{ rel: { unfollow: true } }, 'unfollow'], [{ rel: { hidden: true } }, 'hidden'],
      [{ rel: { mute: true } }, null], [{ rel: { pause: { until: NOW + 1 } } }, null], [{ blocked: { at: 1 }, rel: { unfollow: true } }, 'blocked']
    ];
    t.eq(cases.map((c) => { const w = TP.feedWhy(c[0], NOW); return w ? w.why : null; }), cases.map((c) => c[1]), '原因：拉黑（同時隱藏動態）、被拉黑（還沒到期）、刪除好友、取消關注、隱藏；只是靜音、暫停不算');
    t.eq(cases.map((c) => F.ywRelFeedOff(E, { data: c[0] })), cases.map((c) => !!c[1]), '跟 index.app.js 的 ywRelFeedOff 判斷一致（那邊說看不到，這邊才說原因）');
    t.eq(TP.feedWhy({ blockedMe: { until: NOW + 5 } }, NOW), { why: 'blockedMe', until: NOW + 5 }, '被拉黑：帶到期時間');
  }

  t.section('動態（朋友圈）：只列 TA 自己的貼文（index.app.js 的 rtA）、照封鎖規則、可以往前翻頁');
  {
    const db = mkDb(), E = { db, now: () => new Date(at('2026-12-17', 12)) };
    const chr = (id, data) => db.run('INSERT OR REPLACE INTO characters (id, data) VALUES (?, ?)', id, JSON.stringify(data || {}));
    const post = (id, type, author, ts, gen) => db.run('INSERT INTO posts (id, author_type, author_id, content, created_at, gen) VALUES (?, ?, ?, ?, ?, ?)', id, type, author, '貼文 ' + id, ts, gen == null ? null : gen);
    chr('ch1'); chr('ch2');
    post('p1', 'character', 'ch1', at('2026-12-15', 9), 'ai');
    post('p2', 'character', 'ch1', at('2026-12-16', 9), 'mock');
    post('p3', 'character', 'ch1', at('2026-12-10', 9), null);
    post('p4', 'character', 'ch2', at('2026-12-16', 10), 'ai');
    post('p5', 'user', 'ch1', at('2026-12-16', 11), null);   // 你的貼文（作者 id 剛好一樣也不算）
    post('p6', 'character', 'ch1', at('2026-12-16', 9), 'ai');
    const ids = (rows) => rows.map((p) => p.id);
    t.eq(ids(F.rtA(E, 10, undefined, 'ch1')), ['p6', 'p2', 'p1', 'p3'], '只有 TA 的（別的角色、你的貼文都不算），新的在前；同一個時間照 id 排');
    const pg = F.rtA(E, 2, undefined, 'ch1'), last = pg[pg.length - 1];
    t.eq(ids(pg).concat(ids(F.rtA(E, 2, last.createdAt, 'ch1', last.id))), ['p6', 'p2', 'p1', 'p3'], '往前翻頁（時間＋id 的游標）不漏不重複');
    t.eq(F.rtA(E, 10, undefined, 'ch1').map((p) => TP.postGen(p.gen, '貼文 ' + p.id)), ['ai', 'tpl', 'ai', 'ai'], '來源：mock 是範本，舊的（NULL、不是範本句）是模型寫的（手機上只列 ai 的，見下一段 ywTpFeed）');
    chr('ch1', { blocked: { at: 1 } });
    t.eq([F.rtA(E, 10, undefined, 'ch1').length, F.ywRelFeedOff(E, { data: { blocked: { at: 1 } } })], [0, true], '你把 TA 拉黑了（同時隱藏動態）：一則都沒有，路由先照 ywRelFeedOff 說原因');
    chr('ch1', { blocked: { at: 1, hideFeed: false } });
    t.eq(F.rtA(E, 10, undefined, 'ch1').length, 4, '拉黑時沒勾「同時隱藏動態」：照樣看得到');
    chr('ch1', { rel: { unfollow: true } });
    t.eq(F.rtA(E, 10, undefined, 'ch1').length, 0, '取消關注：看不到');
    chr('ch1', { blockedMe: { until: at('2026-12-17', 11) } });
    t.eq(F.rtA(E, 10, undefined, 'ch1').length, 4, 'TA 的拉黑到期了：又看得到');
    t.eq(ids(F.rtA(E, 10, undefined, 'ch2')), ['p4'], '別的角色各自算');
  }

  t.section('動態（ANGEL.NET）：只列 TA 的貼文（yw-angel.js 的作者篩選），每則都有 genLabel；封鎖的看不到、靜音的照樣列');
  {
    const AN = require(path.join(t.root, 'yw-angel.js'));
    const db = mkDb();
    let n = 0;
    const D = {
      db, now: () => at('2026-12-17', 12), id: (p) => p + (++n).toString(36).padStart(4, '0'),
      cast: () => [{ id: 'ch1', name: '江嶼', mine: true, kind: 'char', tag: '你的角色', job: '攝影師', persona: '嘴硬心軟' }, { id: 'ch2', name: '沈霖', mine: true, kind: 'char', tag: '你的角色', job: '主唱', persona: '安靜' }],
      me: () => ({ name: '小雨' }), rels: () => [], bond: () => 0.5, worldFriends: () => []
    };
    AN.sync(D);
    const ap = (id, author, gen, ts, extra) => db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, vis, deleted, created_at) VALUES (?, ?, 'post', ?, ?, ?, ?, ?, ?)",
      id, author, '貼文 ' + id, gen, gen === 'sys' ? JSON.stringify({ facts: ['江嶼今天在暗房'] }) : '{}', (extra && extra.vis) || 'public', (extra && extra.deleted) || 0, ts);
    ap('a1', 'ch1', 'ai', at('2026-12-16', 9));
    ap('a2', 'ch1', 'sys', at('2026-12-15', 9));
    ap('a3', 'ch2', 'ai', at('2026-12-16', 10));
    ap('a4', 'ch1', 'ai', at('2026-12-14', 9), { deleted: 1 });
    const f = AN.feed(D, { author: 'ch1', limit: 20 });
    t.eq(f.posts.map((p) => [p.id, p.gen, p.genLabel]), [['a1', 'ai', 'AI 生成'], ['a2', 'sys', '依資料整理']], '只有 TA 的（別人的、刪掉的不算）；AI 寫的標「AI 生成」、照真的資料整理的標「依資料整理」');
    t.ok(/江嶼今天在暗房/.test(f.posts[1].basis), '依資料整理的帶「根據」');
    const p1 = AN.feed(D, { author: 'ch1', limit: 1 });
    t.eq([p1.posts.map((p) => p.id), AN.feed(D, { author: 'ch1', limit: 1, before: p1.more, beforeId: p1.moreId }).posts.map((p) => p.id)], [['a1'], ['a2']], '往前翻頁');
    db.run("INSERT INTO an_blocks (target, kind, created_at) VALUES ('ch1', 'mute', 1)");
    t.eq(AN.feed(D, { author: 'ch1' }).posts.length, 2, '靜音：ANGEL.NET 首頁看不到，TA 的頁面照樣列');
    db.run("UPDATE an_blocks SET kind = 'block' WHERE target = 'ch1'");
    t.eq(AN.feed(D, { author: 'ch1' }).posts.length, 0, '封鎖：一則都沒有');
    t.eq(AN.feed(D, { author: 'ch2' }).posts.map((p) => p.id), ['a3'], '別的帳號不受影響');
  }

  // ---------------------------------------------------------------
  // T1（2026-12-17）：路由 GET /phone/feed 就是 yw-phone-routes.mjs 的 ywTpFeed。這裡用真的資料庫跑它本人（隱私鎖 ac／ZNA、朋友圈的
  // ywFeedCursor＋ywVisiblePosts、ANGEL.NET 的 yw-angel.js feed 都是原本的程式）；只有讀角色（zA）、養成門檻（ba）、ywAnD 換成測試的。
  require(path.join(t.root, 'yw-nl.js'));   // 各語言的示範朋友圈（ywNL.LANGS[*].post）也是範本句
  t.section('動態的範本句：跟 index.app.js 離線示範模型的 "post"、yw-nl.js 各語言的示範朋友圈一字不差（從原始碼讀，不另外抄）');
  {
    const lists = [];
    const re = /case "post":\s*return (?:this|e)\.pick\((\[[^\]]*\])\);/g;
    for (let m; (m = re.exec(src));) lists.push(JSON.parse(m[1]));
    t.ok(lists.length >= 2, '讀到離線示範模型（wdA、ywKinGen）的 "post" 範本句', lists.length);
    const all = [].concat(...lists);
    t.ok(all.length >= 8 && all.every((x) => TP.isTplPost(x)), '每一句都認得出是範本', all.filter((x) => !TP.isTplPost(x)));
    const NL = globalThis.ywNL, codes = Object.keys(NL.LANGS).filter((k) => NL.LANGS[k] && NL.LANGS[k].post);
    t.ok(codes.length >= 5 && codes.every((k) => TP.isTplPost(NL.demo({ rand: () => 0 }, { kind: 'post', nl: k }))), '各語言示範模型寫的朋友圈（原文＋括號中文）也認得', codes);
    t.ok(!TP.isTplPost('今天的天空很好看。順便去買了咖啡') && !TP.isTplPost(''), '只多一點字、空字串都不算範本');
  }

  const tf = ['ywTpFeed', 'ywRelFeedOff', 'ywHidAuth', 'ywFeedCursor', 'ywFeedAuthorVisible', 'ywLikedBy', 'ywVisiblePosts', 'st', 'ac', 'ZNA', 'pi', 'Ib'];
  const fxLine = /^const Fx = .*$/m.exec(src);
  t.ok(!!fxLine, '找到隱私鎖的設定鍵 Fx');
  const AN = require(path.join(t.root, 'yw-angel.js'));
  // 一個角色、一個資料庫：q＝查詢參數；db.all/get 記下讀了哪幾張表（上鎖時一張貼文表都不能讀）
  function feedEnv(chars) {
    const db = mkDb(), NOW = at('2026-12-17', 12), reads = [];
    const wrap = (k) => { const f = db[k]; db[k] = (s, ...a) => { reads.push(s); return f(s, ...a); }; };
    let n = 0;
    const D = {
      db, now: () => NOW, id: (p) => p + (++n).toString(36).padStart(4, '0'),
      cast: () => chars.map((c) => ({ id: c.id, name: c.name, mine: true, kind: 'char', tag: '你的角色', job: '攝影師', persona: '嘴硬心軟' })),
      me: () => ({ name: '小雨' }), rels: () => [], bond: () => 0.5, worldFriends: () => []
    };
    AN.sync(D);
    wrap('all'); wrap('get');
    chars.forEach((c) => db.run('INSERT OR REPLACE INTO characters (id, data) VALUES (?, ?)', c.id, JSON.stringify(c.data || {})));
    const cx = {
      console, YWTaPhone: TP, YWAngel: AN, gateOpen: true,
      zA: (d, id) => { const r = d.get('SELECT * FROM characters WHERE id = ?', id); if (!r) return null; const data = JSON.parse(r.data); return { id: r.id, kind: data.kind || 'custom', name: data.name || r.id, data }; },
      ba: () => cx.gateOpen, mQ: (f) => '還沒解鎖：' + f, wi: () => 'romance', ywAnD: () => D,
      F1: (e, A) => ({ id: String(A.id), content: String(A.content), createdAt: Number(A.created_at), likes: ywLikedBy(A), comments: [], images: st(A.images, []), gen: A.gen ?? null })
    };
    const ywLikedBy = (p) => { try { const x = JSON.parse(p.likes || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
    const st = (v, d) => { if (!v) return d; try { return JSON.parse(v); } catch (e) { return d; } };
    vm.createContext(cx);
    vm.runInContext(fxLine[0] + '\n' + tf.map(fn).join('\n') + '\nthis.ywTpFeed = ywTpFeed;', cx);
    const A = { db, now: () => new Date(NOW), data: { tuning: { privacy: { cooldownSec: 60 } } } };
    const call = (id, q) => { reads.length = 0; const r = cx.ywTpFeed(A, id, (k) => (q || {})[k]); return { body: JSON.parse(JSON.stringify(r[0])), status: r[1], reads: reads.slice() }; };
    return { db, D, NOW, cx, call, reads };
  }

  t.section('動態（ywTpFeed）・手機上鎖：只回 locked，連貼文表都不讀；TA 答應了（期限內）才讀；過期又鎖上');
  {
    const E = feedEnv([{ id: 'ch1', name: '江嶼', data: { privacyLock: { phone: true } } }]);
    E.db.run("INSERT INTO posts (id, author_type, author_id, content, created_at, gen) VALUES ('p1', 'character', 'ch1', '今天的雲很低', ?, 'ai')", E.NOW - 3600e3);
    E.db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, vis, created_at) VALUES ('a1', 'ch1', 'post', '在 ANGEL.NET 說的', 'ai', '{}', 'public', ?)", E.NOW - 3600e3);
    for (const q of [{ src: 'moments' }, { src: 'angel' }, { src: 'angel', before: String(E.NOW), beforeId: 'a1' }]) {
      const r = E.call('ch1', q);
      t.ok(r.status === 200 && r.body.locked === true && r.body.privacy && r.body.privacy.locked === true && !('posts' in r.body), '上鎖（' + q.src + (q.before ? '，帶游標' : '') + '）：只回 locked，沒有 posts', r.body);
      t.ok(!r.reads.some((s) => /\b(posts|an_posts|an_accounts)\b/.test(s)), '上鎖：沒有讀任何貼文、帳號', r.reads);
    }
    E.db.setSetting('privacy:ch1:phone', { until: E.NOW + 3600e3 });
    const ok1 = E.call('ch1', { src: 'moments' }), ok2 = E.call('ch1', { src: 'angel' });
    t.eq([ok1.body.posts.map((p) => p.id), ok2.body.posts.map((p) => p.id)], [['p1'], ['a1']], 'TA 答應讓你看（期限內）：兩個分頁都讀得到');
    E.db.setSetting('privacy:ch1:phone', { until: E.NOW - 1 });
    t.eq(E.call('ch1', { src: 'angel' }).body.locked, true, '答應的期限過了：又鎖上');
    E.db.run("UPDATE characters SET data = ? WHERE id = 'ch1'", JSON.stringify({ privacyLock: { phone: false, diary: true } }));
    t.ok(Array.isArray(E.call('ch1', { src: 'moments' }).body.posts), '只鎖日記：動態照常（各管各的）');
    t.eq(E.call('nobody', {}).status, 404, '找不到角色：404');
  }

  t.section('動態（ywTpFeed）・養成門檻、看不到 TA：先過鎖再過門檻，都不給貼文');
  {
    const E = feedEnv([{ id: 'ch1', name: '江嶼', data: { growth: { enabled: true }, privacyLock: { phone: true } } }]);
    E.cx.gateOpen = false;
    t.eq(E.call('ch1', { src: 'moments' }).body.locked, true, '上鎖又沒到門檻：先說上鎖');
    E.db.run("UPDATE characters SET data = ? WHERE id = 'ch1'", JSON.stringify({ growth: { enabled: true } }));
    const g = E.call('ch1', { src: 'angel' });
    t.ok(g.body.gate && g.body.gate.feature === 'feed' && !('posts' in g.body) && !g.reads.some((s) => /\ban_posts\b/.test(s)), '沒到「動態」門檻：回 gate，不讀貼文', g.body);
    E.db.run("UPDATE characters SET data = ? WHERE id = 'ch1'", JSON.stringify({ growth: { enabled: false } }));
    t.ok(!E.call('ch1', { src: 'angel' }).body.gate, '養成模式關掉：不用等門檻');
    E.cx.gateOpen = true;
    E.db.run("UPDATE characters SET data = ? WHERE id = 'ch1'", JSON.stringify({ rel: { hidden: true } }));
    const off = E.call('ch1', { src: 'moments' }).body;
    t.eq([off.off && off.off.why, off.posts.length], ['hidden', 0], '朋友圈隱藏了 TA：回原因，不給貼文');
  }

  t.section('動態（ywTpFeed）・朋友圈：範本不列出、只說有幾則；在 LIMIT 之前篩，翻頁每一頁都滿、不漏不重複');
  {
    const E = feedEnv([{ id: 'ch1', name: '江嶼' }, { id: 'ch2', name: '沈霖', data: { sandbox: true } }]);
    const P = (id, author, mins, gen, text) => E.db.run('INSERT INTO posts (id, author_type, author_id, content, created_at, gen) VALUES (?, ?, ?, ?, ?, ?)', id, 'character', author, text, E.NOW - mins * 60e3, gen);
    const en = globalThis.ywNL.LANGS.en.post;
    P('ai1', 'ch1', 10, 'ai', '暗房的燈今天壞了一顆。');
    P('mk1', 'ch1', 20, 'mock', '今天的天空很好看。');
    P('old1', 'ch1', 30, null, '下雨了，記得帶傘。');                           // 加欄位以前的範本
    P('old2', 'ch1', 40, null, en[0] + '\n（' + en[1] + '）');                  // 加欄位以前、說英文的角色的範本
    P('old3', 'ch1', 50, null, '新買的鋼筆很好寫。');                            // 加欄位以前、模型寫的
    P('sb1', 'ch2', 10, null, '教學劇本的一句');
    P('sb2', 'ch2', 20, 'mock', '教學劇本的另一句');
    const r = E.call('ch1', { src: 'moments' }).body;
    t.eq(r.posts.map((p) => p.id), ['ai1', 'old3'], '只列模型寫的（新的 ai、舊的不是範本句）');
    t.eq(r.hidden, 3, '範本另外數：mock、舊的中文範本句、舊的外文範本句，共 3 則');
    t.ok(r.posts.every((p) => p.gen === 'ai' && p.genLabel === 'AI 生成'), '每一則都標「AI 生成」');
    t.ok(!/天空很好看|記得帶傘|Rainy day/.test(JSON.stringify(r)), '回應裡沒有任何範本句');
    const sb = E.call('ch2', { src: 'moments' }).body;
    t.eq([sb.posts.length, sb.hidden], [0, 2], '新手教學的角色：寫的都是教學劇本，一則都不列，說有 2 則');
    // 翻頁：25 則 AI 寫的，中間夾 30 則範本
    for (let i = 0; i < 55; i++) P('pg' + String(i).padStart(2, '0'), 'ch1', 100 + i, i % 11 < 5 ? 'ai' : 'mock', i % 11 < 5 ? 'AI 寫的第 ' + i + ' 則' : '今天被誇了，開心一下。');
    const want = E.db.all("SELECT id FROM posts WHERE author_id = 'ch1' AND (gen = 'ai' OR (gen IS NULL AND id = 'old3')) ORDER BY created_at DESC, id DESC").map((x) => x.id);
    const got = [];
    let q = { src: 'moments' }, pages = 0, sizes = [], hid = [];
    for (; pages < 10; pages++) {
      const b = E.call('ch1', q).body;
      sizes.push(b.posts.length); hid.push(b.hidden); got.push(...b.posts.map((p) => p.id));
      if (!b.next) break;
      q = { src: 'moments', before: String(b.next.before), beforeId: b.next.beforeId };
    }
    t.eq(got, want, '翻完：每一則 AI 寫的都在、順序對、沒有重複，範本一則都沒有');
    t.eq(sizes, [20, want.length - 20], '每一頁都是滿的（範本在 LIMIT 之前就篩掉了），最後一頁是剩下的');
    t.eq(hid, [33, null], '範本的數量只在第一頁給');
  }

  t.section('動態（ywTpFeed）・ANGEL.NET：只列公開（vis=public）、來源認得的；熟人、私人的不列（ANGEL.NET 自己的動態照樣看得到熟人的）');
  {
    const E = feedEnv([{ id: 'ch1', name: '江嶼' }]);
    const ap = (id, vis, gen, mins, kind) => E.db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, vis, expires_at, created_at) VALUES (?, 'ch1', ?, ?, ?, '{}', ?, ?, ?)",
      id, kind || 'post', '貼文 ' + id, gen, vis, kind === 'story' ? E.NOW + 3600e3 : null, E.NOW - mins * 60e3);
    ap('pub', 'public', 'ai', 10); ap('fr', 'friends', 'ai', 20); ap('pri', 'private', 'ai', 30); ap('sys', 'public', 'sys', 40); ap('odd', 'public', 'tpl', 50); ap('sto', 'public', 'sys', 5, 'story');
    t.ok(AN.feed(E.D, { author: 'ch1' }).posts.some((p) => p.id === 'fr'), '（對照）你和 TA 互相追蹤：ANGEL.NET 自己的個人頁看得到熟人貼文');
    const r = E.call('ch1', { src: 'angel' }).body;
    t.eq(r.posts.map((p) => [p.id, p.genLabel]), [['pub', 'AI 生成'], ['sys', '依資料整理']], 'TA 的手機只列公開的；標籤只有「AI 生成」「依資料整理」（認不得來源的、限時動態不列）');
    t.ok(r.account && r.account.id === 'ch1' && /^@/.test(r.account.handle), '帶 TA 的帳號（「看這則」「在 ANGEL.NET 打開」用）');
    // N6：可見範圍在 SQL 的 LIMIT 之前就用 ANGEL.NET 同一套規則（feed 的 as:'public'＝YWAngel.allows）篩掉：25 則熟人貼文不會佔掉第一頁
    for (let i = 0; i < 25; i++) ap('fx' + String(i).padStart(2, '0'), 'friends', 'ai', 1 + i / 100);
    const p1 = E.call('ch1', { src: 'angel' }).body;
    t.eq([p1.posts.map((p) => p.id), p1.next], [['pub', 'sys'], null], '最新 25 則都是熟人貼文：第一頁照樣是公開的那兩則，沒有空的一頁、也沒有多餘的 next', p1);
    // 和 ANGEL.NET 的訪客預覽、角色看得到的一致：每一則都問 YWAngel.seenBy(…, 'public')
    const all = E.db.all("SELECT * FROM an_posts WHERE author = 'ch1' AND deleted = 0 AND kind <> 'story'");
    const want = all.filter((p) => AN.seenBy(E.db, p, 'public', E.NOW) && (p.gen === 'ai' || p.gen === 'sys')).map((p) => p.id).sort();
    t.eq(p1.posts.map((p) => p.id).sort(), want, 'TA 的手機列的就是 seenBy(公開訪客) 看得到、來源認得的那幾則');
    t.eq(AN.feed(E.D, { author: 'ch1', as: 'public' }).posts.map((p) => p.id).filter((id) => id !== 'odd'), ['pub', 'sys'], 'ANGEL.NET 的 feed（as: public）同一份');
    t.ok(!TP.angelShown({ vis: 'public', kind: 'post', gen: 'ai', author: { id: 'ch1' } }, { seenBy: () => false }) && TP.angelShown({ vis: 'public', kind: 'post', gen: 'ai', author: { id: 'ch1' } }, AN) && !TP.angelShown({ vis: 'friends', kind: 'post', gen: 'ai', author: { id: 'ch1' } }, AN),
      'angelShown 的可見範圍問 seenBy（不是自己另寫一條 vis 規則）');
    const bad = E.call('ch1', { src: 'angel', before: 'x1', beforeId: 'a b' });
    t.ok(bad.status === 400 && /位置資料不對/.test(bad.body.error), '游標不合格：照 ANGEL.NET 的規則回 400，不默默從第一頁重來', bad);
    E.db.run("INSERT INTO an_blocks (target, kind, created_at) VALUES ('ch1', 'block', 1)");
    const blk = E.call('ch1', { src: 'angel' }).body;
    t.eq([blk.block, blk.posts.length], ['block', 0], '封鎖了 TA：一則都沒有，回 block 讓畫面說原因');
  }

  t.section('「看這則」：TA 的手機寫的 an:open（N3 深連結，帶 t、owner、post），ANGEL.NET 的 linkFrom 打開那一則；舊格式照收');
  {
    const ui = fs.readFileSync(path.join(t.root, 'os/ta-phone.js'), 'utf8'), main = fs.readFileSync(path.join(t.root, 'os/angel/an-main.js'), 'utf8');
    const oa = /  function openAngel\(id, post\) \{[\s\S]*?\n  \}\n/.exec(ui), lf = /  \/\/ <an-link>\n([\s\S]*?)  \/\/ <\/an-link>\n/.exec(main);
    t.ok(oa && lf, '找到 openAngel（os/ta-phone.js）和 linkFrom（os/angel/an-main.js）');
    const store = {}, went = [];
    const cx = { URLSearchParams, Date, JSON, sessionStorage: { setItem: (k, v) => { store[k] = v; } }, W: { draftOwner: () => 'acct_1' }, goPage: (p) => went.push(p) };
    vm.runInNewContext(oa[0] + lf[1] + 'this.openAngel = openAngel; this.linkFrom = linkFrom;', cx);
    cx.openAngel('ch1', 'ap_9');
    const o = JSON.parse(store['an:open']);
    t.ok(o.account === 'ch1' && o.post === 'ap_9' && o.owner === 'acct_1' && typeof o.t === 'number', 'an:open 帶 post、account、owner、t', o);
    t.eq(went, ['Angel.html'], '然後打開 ANGEL.NET');
    const L = (s, raw, owner, now) => JSON.parse(JSON.stringify(cx.linkFrom(s, raw, owner, now)));
    t.eq(L('', store['an:open'], 'acct_1', o.t + 1000), { kind: 'post', id: 'ap_9' }, 'ANGEL.NET 讀到：開那一則貼文（貼文優先）');
    t.eq(cx.linkFrom('', store['an:open'], 'acct_2', o.t + 1000), null, '換了登入帳號：不開');
    t.eq(cx.linkFrom('', store['an:open'], 'acct_1', o.t + 11 * 60e3), null, '超過 10 分鐘：不開');
    cx.openAngel('ch1');
    t.eq(L('', store['an:open'], 'acct_1', Date.now()), { kind: 'account', id: 'ch1' }, '「在 ANGEL.NET 打開」（沒有 post）：開 TA 的個人頁');
    t.eq(L('?p=ap_1'), { kind: 'post', id: 'ap_1' }, '網址 ?p= 也開那一則');
    t.eq(L('?p=a%20b').bad, true, '貼文代號不合格 → bad（開「這個連結打不開」）');
    t.eq(L('', JSON.stringify({ account: 'c_b' })), { kind: 'account', id: 'c_b' }, '舊格式 { account } 照收');
    t.ok(/if \(l\.kind === 'post'\) \{ if \(l\.bad\) AN\.panel\(\{ title: '貼文'[^\n]*AN\.gone\('bad'\) \}\); else AN\.openPost\(l\.id\); \}/.test(main), 'openLink：post → AN.openPost（看不到、刪掉的由貼文頁說「找不到」）');
  }

  t.section('App 清單、養成門檻、遷移：行事曆跟日程同一個門檻，動態照「動態」門檻（熟人）；/phone/open 收得下；posts.gen 用追加遷移');
  {
    t.ok(src.includes('{ id: "calendar", label: "行事曆", feature: "schedule", built: true }'), '行事曆：門檻跟日程一樣（schedule）');
    t.ok(src.includes('{ id: "feed", label: "動態", feature: "feed", built: true }'), '動態：門檻是 feed');
    t.ok(/WE = \{ feed: 1,/.test(src), '動態在「熟人」解鎖（WE.feed = 1），關係清單的「動態」解鎖現在是真的');
    const ok = /const OkA = (\[[^\]]*\])/.exec(src), list = ok ? JSON.parse(ok[1]) : [];
    t.ok(list.includes('calendar') && list.includes('feed'), '/phone/open 的白名單有行事曆和動態');
    t.ok(src.includes('if (pi(ch) && !ba(A, id, "schedule")) return [{ gate: { feature: "schedule"') && src.includes('if (pi(ch) && !ba(A, id, "feed")) return [{ gate: { feature: "feed"'), '兩個路由都先過養成門檻（順序在上面 ywTpCalendar、ywTpFeed 那幾段實際跑過）');
    t.ok(HOST.includes('i.get("/api/characters/:id/phone/calendar", phoneHandler("get_calendar"))') && /get_calendar: \(c\) => \{\n    const \[body, status\] = ywTpCalendar\(A, c\.req\.param\("id"\), \(k\) => c\.req\.query\(k\)\);/.test(PHONE), '路由 GET /phone/calendar 就是 ywTpCalendar（測的就是上線跑的那一段）');
    t.ok(HOST.includes('i.get("/api/characters/:id/phone/feed", phoneHandler("get_feed"))') && /get_feed: \(c\) => \{\n    const \[body, status\] = ywTpFeed\(A, c\.req\.param\("id"\), \(k\) => c\.req\.query\(k\)\);/.test(PHONE), '路由 GET /phone/feed 就是 ywTpFeed（測的就是上線跑的那一段）');
    t.ok(src.includes('QCA.push(["posts", "gen", "TEXT"]);'), 'posts.gen 用既有的追加遷移（舊資料是 NULL）');
    t.ok(/INSERT INTO posts\(id, author_type, author_id, content, created_at, gen\) VALUES\(\?, 'character', \?, \?, \?, \?\)/.test(src), '角色發朋友圈時記下 gen');
  }

  t.section('遷移 posts.gen：照 index.app.js 的建表語句和追加遷移清單（QCA）真的跑一次：新資料庫、舊資料庫、跑兩次、回滾後舊程式照樣寫得進去');
  {
    // 建表語句（index.app.js 原本的 posts）和 QCA 裡 posts 的那幾欄，都從原始碼讀，不另外抄
    const ddl = /CREATE TABLE IF NOT EXISTS posts \([\s\S]*?\n\);/.exec(src), qca = [];
    const re = /\["posts", ?"(\w+)", ?"([^"]*)"\]/g;
    for (let m; (m = re.exec(src));) qca.push([m[1], m[2]]);
    t.ok(!!ddl && qca.some((x) => x[0] === 'gen'), '讀到 posts 的建表語句和追加遷移', qca);
    // 跟 index.app.js 的 dCA.migrate 一樣：沒有這一欄才 ALTER TABLE ADD COLUMN
    const migrate = (raw) => {
      const known = new Set(raw.prepare('PRAGMA table_info(posts)').all().map((r) => r.name));
      for (const [col, decl] of qca) if (!known.has(col)) { raw.exec('ALTER TABLE posts ADD COLUMN ' + col + ' ' + decl); known.add(col); }
    };
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec(ddl[0]);
    // 還原記憶體測試庫到加入 gen 之前，避免在新版空表上略過實際升級。
    raw.exec('ALTER TABLE posts DROP COLUMN gen');
    t.ok(!raw.prepare('PRAGMA table_info(posts)').all().some((r) => r.name === 'gen'), '改版前的貼文還沒有生成方式');
    // 舊資料庫：還沒有 gen 的時候寫進去的角色貼文
    raw.prepare("INSERT INTO posts (id, author_type, author_id, content, created_at) VALUES ('old1', 'character', 'ch1', '舊的貼文', 1)").run();
    migrate(raw); migrate(raw);
    const cols = raw.prepare('PRAGMA table_info(posts)').all().map((r) => r.name);
    t.eq(cols.filter((c) => c === 'gen').length, 1, '舊資料庫：加上 gen 一欄（跑兩次也只加一次）');
    const old = raw.prepare("SELECT gen FROM posts WHERE id = 'old1'").get();
    t.eq([old.gen, TP.postGen(old.gen, '舊的貼文'), TP.postGenLabel(old.gen, '舊的貼文')], [null, 'ai', 'AI 生成'], '舊的角色貼文：gen 是 NULL，不是範本句就標「AI 生成」，內容沒動');
    raw.prepare("INSERT INTO posts(id, author_type, author_id, content, created_at, gen) VALUES('new1', 'character', 'ch1', '範本', 2, 'mock')").run();
    t.eq(TP.postGen(raw.prepare("SELECT gen FROM posts WHERE id = 'new1'").get().gen), 'tpl', '新程式寫的 mock 貼文是範本（手機上不列出）');
    // 回滾：舊程式的寫法（沒有 gen）在遷移過的資料庫照樣寫得進去，SELECT * 多一欄沒關係
    raw.prepare("INSERT INTO posts(id, author_type, author_id, content, created_at) VALUES('back1', 'character', 'ch1', '回滾後寫的', 3)").run();
    t.eq(raw.prepare('SELECT COUNT(*) n FROM posts').get().n, 3, '回滾後舊程式照樣能寫、能讀（gen 是 NULL）');
    const fresh = new Sqlite.DatabaseSync(':memory:');
    fresh.exec(ddl[0]);
    t.eq(fresh.prepare('PRAGMA table_info(posts)').all(), raw.prepare('PRAGMA table_info(posts)').all(), '直接建表和升級後的貼文欄位相同');
    migrate(fresh);
    t.ok(fresh.prepare('PRAGMA table_info(posts)').all().some((r) => r.name === 'gen'), '新資料庫：建表後同樣加上 gen');
    raw.close(); fresh.close();
  }
};
