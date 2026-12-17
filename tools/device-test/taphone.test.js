/* TA 的手機（yw-taphone.js）：來源標示、範本判別、重試次數、同時只跑一次、相冊與音樂收藏。
   用 Node 內建的 SQLite 跑一個真的資料庫（資料表和 index.app.js 一樣的欄位）；角色、訊息、每天的內容都是測試自己編的，不碰網路。
   node tools/device-test/run.js taphone */
'use strict';
const path = require('path');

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
      CREATE TABLE ai_photos (id TEXT PRIMARY KEY, character_id TEXT NOT NULL, message_id TEXT, url TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);`);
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
};
