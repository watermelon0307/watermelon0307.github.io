/* TA 的手機（yw-taphone.js）：手機裡每一塊內容的來源標示、範本判別、重試次數、相冊與音樂收藏的整理
 *
 * 誰在用：index.app.js 的 TA 手機（GET /api/characters/:id/phone、/phone/extras、/phone/album、/phone/music、
 * POST /phone/retry）和日記（sm）。畫面在 os/TaPhone.html（os/ta-phone.js）。
 * 這個檔不碰網路、不碰 DOM，Node 也載得進來（tools/device-test/taphone.test.js 用 node:sqlite 測）。
 *
 * 原則（2026-12-17）
 * - 每天生成的區塊（歌單、備忘錄、搜尋紀錄、行程、相冊的文字照片、花費、和身邊的人的聊天、角色之間的私聊、日記）都記 src：
 *   'ai'＝模型寫的、'template'＝沒接上 AI（沒設定，或這次失敗、逾時）時的範本。
 *   範本永遠不當成 TA 的內容交給畫面（publicDay 等會清空），畫面說實話（這次沒有接上 AI）並給「重試」「去設定 AI」。
 * - 舊快取沒有 src：先用同一份範本（同樣的種子）重算一次比對；比對不到再看範本的句子（例如歌單每一首都在範本歌單裡）。
 * - 重試：每位角色每天最多 3 次（設定 taphone:retry:<角色 id>）；src 已經是 'ai' 的區塊永遠不覆蓋；
 *   同一件事同時按好幾次只跑一次（once）。
 * - 相冊只收真的東西：ai_photos（生圖服務真的生成的）、TA 在聊天裡傳的照片（刪掉的訊息、被換掉的版本、虛構模式、
 *   寵物提醒的範本照片都不算；同一則訊息只出現一次）、最近 30 天 AI 寫的文字照片（範本的不算；
 *   親情線不收以前戀愛線時期「偷拍你」那類照片）。
 * - 音樂收藏：最近常聽只算 AI 歌單；分享過、一起聽過是聊天裡真的紀錄（依資料整理）。
 *
 * db：all(sql, ...args)／get(sql, ...args)／getSetting(key, def)／setSetting(key, value)
 *     （index.app.js 的 e.db；測試用 node:sqlite 包一層）
 */
(function (G) {
  'use strict';

  var MAX_RETRY = 3, DAY = 864e5;

  // ---------- 範本（和 index.app.js 的 rv、TkA、UkA、xkA、tuning.peek.ledger、示範日記一樣；只拿來認出舊快取裡的範本） ----------
  var TPL_SONGS = [
    { title: '小幸運', artist: '田馥甄', why: '路上聽到，就加進來了' }, { title: '慢慢喜歡你', artist: '莫文蔚', why: '最近常循環這首' },
    { title: '想見你想見你想見你', artist: '八三夭', why: '副歌一直在腦中轉' }, { title: '如果可以', artist: '韋禮安', why: '睡前聽很安靜' },
    { title: '刻在我心底的名字', artist: '盧廣仲', why: '聽了會想起一些事' }, { title: '魚仔', artist: '盧廣仲', why: '下雨天很適合' },
    { title: '我們不一樣', artist: '大壯', why: '同事放的，洗腦了' }, { title: '稻香', artist: '周杰倫', why: '累的時候聽' },
    { title: '好不容易', artist: '告五人', why: '歌詞有點像現在的心情' }, { title: '披星戴月的想你', artist: '告五人', why: '加班回家的路上聽' }
  ];
  // 相冊的範本照片說明（「你上次傳來的那張照片…」是 2026-12-17 以前親情線「拍了你」用的，標籤和內容對不上，已改成新的那句）
  var TPL_CAPTIONS = ['午餐，隨手拍的', '回家路上的天空，顏色很好看', '鏡子前拍了一張，頭髮有點亂', '你上次傳來的那張照片，我存起來了',
    '你低頭看手機的樣子，順手拍下來了', '你認真說話的樣子，忍不住拍了一張', '窗邊的光，下午四點', '路過買的甜點，只剩最後一個'];
  var TPL_CAPTION_RE = new RegExp('^今天的[\\s\\S]+，拍得不太好看但很好吃$');
  var TPL_NPC = ['最近怎麼樣', '還好，老樣子', '嗯，幾乎每天', '難怪你最近心情不錯', '有那麼明顯嗎', '問你一件事', '說', '送對方平常捨不得買的',
    '有道理，我再想想', '週末要不要出來', '可能不行，有事', '又是工作？', '嗯，忙完再約'];
  var TPL_NPC_RE = [new RegExp('^跟[\\s\\S]+還在聊嗎$'), new RegExp('生日快到了，送什麼好$')];
  var TPL_AICHAT = ['嗯，昨天很晚才回訊息', '你有提醒要早點睡嗎', '說了，不知道有沒有聽', '下次一起吃飯叫上吧', '好，我來問', '感覺最近心情不錯',
    '應該是事情告一段落了', '今天過得怎樣', '還行，就是有點累', '週末有空嗎', '看情況，可能要加班', '上次那間店還不錯', '對，下次再去',
    '最近天氣變好快', '記得多穿一點'];
  var TPL_AICHAT_RE = new RegExp('^[\\s\\S]{1,40}最近好像很忙$');
  var TPL_PURPOSES = ['早餐', '咖啡', '午餐', '交通', '日用品', '晚餐', '飲料', '書', '心情不好，買了一直想買的東西', '一個人去吃了很貴的一餐', '衝動買了衣服'];
  var TPL_DIARY = [new RegExp('^今天[\\s\\S]*。$'), new RegExp('^晚上想起[\\s\\S]{1,40}說的話，忍不住笑了一下。$'),
    new RegExp('^明天也想早點聽到[\\s\\S]{1,40}的聲音。$'), new RegExp('^明天也要好好過。$')];

  // ---------- 小工具 ----------
  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }
  function norm(v) { return str(v).replace(/\s+/g, ' ').trim(); }
  function has(list, v) { return list.indexOf(v) >= 0; }
  function isSrc(v) { return v === 'ai' || v === 'template'; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function parse(t) { if (t && typeof t === 'object') return t; try { return JSON.parse(str(t)); } catch (e) { return null; } }
  function ymd(ms) { var t = new Date(ms); return t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate()); }
  function addDays(d, n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(d));
    if (!m) return '0000-00-00';
    var t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * DAY);
    return t.getUTCFullYear() + '-' + p2(t.getUTCMonth() + 1) + '-' + p2(t.getUTCDate());
  }
  function sameList(a, b, keys) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) for (var k = 0; k < keys.length; k++) if (norm(a[i] && a[i][keys[k]]) !== norm(b[i] && b[i][keys[k]])) return false;
    return true;
  }
  function qa(db, sql, args) { return db.all.apply(db, [sql].concat(args || [])); }   // 資料庫包裝的參數要一個一個傳

  // ---------- 來源判別 ----------
  function isTplSong(x) {
    if (!x || typeof x !== 'object') return false;
    for (var i = 0; i < TPL_SONGS.length; i++) {
      var t = TPL_SONGS[i];
      if (norm(x.title) === t.title && norm(x.artist) === t.artist && norm(x.why) === t.why) return true;
    }
    return false;
  }
  // 今天的備忘錄、搜尋紀錄、歌單（daily 'phone'）。rerun：用同一個種子重算的範本（index.app.js 的 wGA）
  function daySrc(row, rerun) {
    if (!row || typeof row !== 'object') return 'template';
    if (isSrc(row.src)) return row.src;
    var pl = Array.isArray(row.playlist) ? row.playlist : [];
    if (rerun && sameList(pl, rerun.playlist, ['title', 'artist', 'why'])) return 'template';
    return pl.length && pl.every(isTplSong) ? 'template' : 'ai';
  }
  function isTplCaption(c) { c = norm(c); return has(TPL_CAPTIONS, c) || TPL_CAPTION_RE.test(c); }
  function isTplNpcLine(t) { t = norm(t); return has(TPL_NPC, t) || TPL_NPC_RE.some(function (r) { return r.test(t); }); }
  function npcIsTpl(npc) {
    return Array.isArray(npc) && npc.length > 0 && npc.every(function (c) {
      return c && Array.isArray(c.lines) && c.lines.length > 0 && c.lines.every(function (l) { return l && isTplNpcLine(l.text); });
    });
  }
  function sameNpc(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (norm(a[i] && a[i].with) !== norm(b[i] && b[i].with) || !sameList(a[i] && a[i].lines, b[i] && b[i].lines, ['who', 'text'])) return false;
    return true;
  }
  function ledgerAllTpl(ledger, purposes) {
    var p = Array.isArray(purposes) && purposes.length ? purposes : TPL_PURPOSES;
    return Array.isArray(ledger) && ledger.length > 0 && ledger.every(function (x) { return x && has(p, norm(x.purpose)); });
  }
  // 手機的生活痕跡（daily 'phone_extra'）：{ npc, ledger, photos } 各自的來源。
  // o.rerun：同一個種子重算的範本 { npc, ledger, photos }；o.purposes：範本花費的用途（tuning.peek.ledger）
  function extraSrc(row, o) {
    o = o || {};
    var r = row && typeof row === 'object' ? row : {}, s = r.src && typeof r.src === 'object' ? r.src : {}, rr = o.rerun || null, out = {};
    var ph = Array.isArray(r.photos) ? r.photos : [], npc = Array.isArray(r.npc) ? r.npc : [], led = Array.isArray(r.ledger) ? r.ledger : [];
    out.photos = isSrc(s.photos) ? s.photos : !ph.length ? 'ai'
      : (rr && sameList(ph, rr.photos, ['kind', 'caption'])) || ph.every(function (p) { return p && isTplCaption(p.caption); }) ? 'template' : 'ai';
    out.npc = isSrc(s.npc) ? s.npc : !npc.length ? 'ai' : (rr && sameNpc(npc, rr.npc)) || npcIsTpl(npc) ? 'template' : 'ai';
    // 花費和照片、聊天是同一次模型呼叫寫的：模型失敗時三塊一起用範本。用途全是範本的用途、而且同一列的照片或聊天是範本，就算範本
    out.ledger = isSrc(s.ledger) ? s.ledger : !led.length ? 'ai'
      : (rr && sameList(led, rr.ledger, ['time', 'place', 'amount', 'purpose'])) || (ledgerAllTpl(led, o.purposes) && (out.photos === 'template' || out.npc === 'template')) ? 'template' : 'ai';
    return out;
  }
  // 行程：rows[0].source 是 2026-12-15 起的標記（fallback＝模型失敗、local＝沒設定 AI）；更舊的用同一個種子重算的範本（IJ）比對
  function scheduleSrc(rows, tpl) {
    if (!Array.isArray(rows) || !rows.length) return 'none';
    var f = rows[0] && rows[0].source;
    if (f === 'fallback' || f === 'local') return 'template';
    if (f === 'ai') return 'ai';
    return sameList(rows, tpl, ['time', 'activity']) ? 'template' : 'ai';
  }
  // 角色之間的私聊（ai_chats.lines）：新的每一行都帶 src；舊的看是不是範本的句子
  function aiChatSrc(lines) {
    if (!Array.isArray(lines) || !lines.length) return 'template';
    var tags = lines.map(function (l) { return l && l.src; });
    if (has(tags, 'template')) return 'template';
    if (tags.every(function (t) { return t === 'ai'; })) return 'ai';
    return lines.every(function (l) { var t = norm(l && l.text); return has(TPL_AICHAT, t) || TPL_AICHAT_RE.test(t); }) ? 'template' : 'ai';
  }
  // 日記：舊的示範日記是固定的三行（今天…／晚上想起…說的話，忍不住笑了一下。／明天…）
  function diarySrc(entry) {
    if (!entry || typeof entry !== 'object') return 'template';
    if (isSrc(entry.src)) return entry.src;
    var lines = str(entry.text).split(/\r?\n/).map(norm).filter(Boolean);
    if (!lines.length) return 'template';
    var hit = lines.some(function (l) { return TPL_DIARY[1].test(l); });
    return hit && lines.every(function (l) { return TPL_DIARY.some(function (r) { return r.test(l); }); }) ? 'template' : 'ai';
  }

  // ---------- 給畫面的樣子：範本一律不給 ----------
  function publicDay(row, src) {
    var r = row && typeof row === 'object' ? row : {};
    return src === 'ai' ? { date: r.date, memos: r.memos || [], searches: r.searches || [], playlist: r.playlist || [] }
      : { date: r.date, memos: [], searches: [], playlist: [] };
  }
  // 重試的結果併回舊的那一列：src 已經是 'ai' 的區塊不動；範本的區塊只有新的是 'ai' 才換掉；anomaly（軌跡的小插曲）沿用舊的
  function mergeExtra(old, fresh) {
    var o = old && typeof old === 'object' ? old : {}, f = fresh && typeof fresh === 'object' ? fresh : {}, os = o.src || {}, fs = f.src || {}, out = {}, k;
    for (k in o) if (Object.prototype.hasOwnProperty.call(o, k)) out[k] = o[k];
    out.src = {};
    ['npc', 'ledger', 'photos'].forEach(function (s) {
      if (os[s] === 'ai') out.src[s] = 'ai';
      else if (fs[s] === 'ai') { out[s] = f[s]; out.src[s] = 'ai'; if (s === 'photos') { out.track = f.track || o.track; out.at = f.at || o.at; } }
      else out.src[s] = isSrc(os[s]) ? os[s] : 'template';
    });
    var all = out.src.npc === 'ai' && out.src.ledger === 'ai' && out.src.photos === 'ai';
    out.why = all ? '' : str(f.why || o.why);
    return out;
  }

  // ---------- 重試次數（每位角色每天最多 3 次） ----------
  function retryKey(id) { return 'taphone:retry:' + id; }
  function retryState(db, id, date) {
    var s = null;
    try { s = db.getSetting(retryKey(id), null); } catch (e) { s = null; }
    var used = s && s.date === date ? Math.max(0, Math.floor(+s.n) || 0) : 0;
    return { used: used, left: Math.max(0, MAX_RETRY - used), max: MAX_RETRY };
  }
  // 用掉一次；沒有次數了回 null
  function retryUse(db, id, date) {
    var st = retryState(db, id, date);
    if (st.left <= 0) return null;
    db.setSetting(retryKey(id), { date: date, n: st.used + 1 });
    return retryState(db, id, date);
  }

  // ---------- 同一件事同時只跑一次（同一個資料庫、同一個 key 的人共用同一個結果） ----------
  var RUNS = typeof WeakMap === 'function' ? new WeakMap() : null, RUNS0 = {};
  function runs(db) {
    if (!RUNS || !db || typeof db !== 'object') return RUNS0;
    var m = RUNS.get(db);
    if (!m) RUNS.set(db, m = {});
    return m;
  }
  function once(db, key, fn) {
    var m = runs(db);
    if (Object.prototype.hasOwnProperty.call(m, key)) return m[key];
    var start, p = new Promise(function (res) { start = res; });
    m[key] = p;
    var done = function () { if (m[key] === p) delete m[key]; };
    p.then(done, done);
    start(Promise.resolve().then(fn));
    return p;
  }
  function running(db, key) { return Object.prototype.hasOwnProperty.call(runs(db), key); }

  // ---------- 相冊 ----------
  var KIND = { selfie: '自拍', food: '食物', scenery: '風景' };
  function kindLabel(kind, track) { return kind === 'you' ? (track === 'bond' ? '拍了你' : '偷拍你') : KIND[kind] || '風景'; }
  function okUrl(u) { u = str(u).trim(); return /^(https:\/\/|\/uploads\/[\w.-]+$|data:image\/)/i.test(u) ? u : ''; }
  function cursorOf(s) { var m = /^(\d{1,16}):([\w:.-]{1,80})$/.exec(str(s)); return m ? { at: +m[1], id: m[2] } : null; }
  function before(it, at, id) { return it.at < at || (it.at === at && it.id < id); }
  function byTime(x, y) { return y.at - x.at || (x.id < y.id ? 1 : x.id > y.id ? -1 : 0); }
  var FICTION = "(c.type = 'story' OR COALESCE(c.settings, '') LIKE '%\"mode\":\"novel\"%')";
  // o：{ id, track, today:'YYYY-MM-DD'（角色當地）, days:30, before:'時間:id', limit:40, skipCaptions:[寵物提醒的範本說明], purposes }
  function album(db, o) {
    o = o || {};
    var id = str(o.id), lim = Math.max(1, Math.min(60, Math.floor(+o.limit) || 40)), cur = cursorOf(o.before);
    var cAt = cur ? cur.at : 9e15, cId = cur ? cur.id : '\uffff', skip = (o.skipCaptions || []).filter(function (x) { return typeof x === 'string' && x; });
    // (a) 生圖服務真的生成的照片：聊天裡傳的（訊息還在、是現在這個版本、不是虛構模式）或在相簿請 TA 拍的（沒有訊息）
    var a = qa(db,
      "SELECT p.id, p.url, p.caption, p.message_id AS mid, m.conversation_id AS conv, COALESCE(m.created_at, p.created_at) AS at " +
      "FROM ai_photos p LEFT JOIN messages m ON m.id = p.message_id LEFT JOIN conversations c ON c.id = m.conversation_id " +
      "WHERE p.character_id = ? AND (p.message_id IS NULL OR (m.id IS NOT NULL AND m.deleted_at IS NULL AND c.id IS NOT NULL AND NOT " + FICTION + " " +
      "AND (m.turn_id IS NULL OR m.variant = (SELECT t.active_variant FROM turns t WHERE t.id = m.turn_id)))) " +
      "AND (COALESCE(m.created_at, p.created_at) < ? OR (COALESCE(m.created_at, p.created_at) = ? AND p.id < ?)) " +
      "ORDER BY at DESC, p.id DESC LIMIT ?", [id, cAt, cAt, cId, lim + 1]);
    // (b) TA 在聊天裡傳的照片（已經有 ai_photos 的那則不重複）
    var b = qa(db,
      "SELECT m.id, m.conversation_id AS conv, m.created_at AS at, m.meta FROM conversations c JOIN messages m ON m.conversation_id = c.id " +
      "LEFT JOIN turns t ON t.id = m.turn_id " +
      "WHERE instr(c.members, ?) > 0 AND NOT " + FICTION + " AND m.sender = ? AND m.kind = 'action' AND m.deleted_at IS NULL " +
      "AND (m.turn_id IS NULL OR m.variant = t.active_variant) AND json_valid(m.meta) AND json_extract(m.meta, '$.action.type') = 'photo' " +
      "AND NOT EXISTS (SELECT 1 FROM ai_photos p WHERE p.message_id = m.id) " +
      (skip.length ? "AND COALESCE(json_extract(m.meta, '$.action.caption'), '') NOT IN (" + skip.map(function () { return '?'; }).join(', ') + ") " : '') +
      "AND (m.created_at < ? OR (m.created_at = ? AND m.id < ?)) ORDER BY m.created_at DESC, m.id DESC LIMIT ?",
      ['"' + id + '"', id].concat(skip).concat([cAt, cAt, cId, lim + 1]));
    var items = [];
    a.forEach(function (r) {
      var u = okUrl(r.url);
      if (u) items.push({ id: r.id, type: 'image', url: u, caption: norm(r.caption), at: +r.at, date: ymd(+r.at), src: 'ai-image', origin: r.mid ? 'chat' : 'camera', messageId: r.mid || null, conversationId: r.conv || null });
    });
    b.forEach(function (r) {
      var m = parse(r.meta) || {}, ac = m.action && typeof m.action === 'object' ? m.action : {}, img = okUrl(ac.image);
      items.push(img ? { id: r.id, type: 'image', url: img, caption: norm(ac.caption), at: +r.at, date: ymd(+r.at), src: 'ai-image', origin: 'chat', messageId: r.id, conversationId: r.conv }
        : { id: r.id, type: 'text', caption: norm(ac.caption), at: +r.at, date: ymd(+r.at), src: 'ai-text', origin: 'chat', gradient: str(ac.gradient), messageId: r.id, conversationId: r.conv });
    });
    // (c) 最近 30 天手機相冊裡 AI 寫的文字照片（範本的不收）
    if (o.today) {
      qa(db, "SELECT date, data FROM daily WHERE kind = 'phone_extra' AND ref = ? AND date >= ? AND date <= ? ORDER BY date DESC",
        [id, addDays(o.today, -Math.max(1, +o.days || 30) + 1), o.today]).forEach(function (r) {
        var d = parse(r.data);
        if (!d || !Array.isArray(d.photos) || extraSrc(d, { purposes: o.purposes }).photos !== 'ai') return;
        var base = +d.at || Date.parse(r.date + 'T12:00:00') || 0;
        d.photos.forEach(function (p, i) {
          if (!p || !norm(p.caption)) return;
          if (o.track === 'bond' && p.kind === 'you' && d.track !== 'bond') return;   // 親情線不收戀愛線時期的「偷拍你」
          var it = { id: 'x:' + r.date + ':' + i, type: 'text', caption: norm(p.caption), at: base - i, date: r.date, src: 'ai-text', origin: 'phone', kind: str(p.kind), kindLabel: kindLabel(p.kind, o.track), gradient: str(p.gradient) };
          if (before(it, cAt, cId)) items.push(it);
        });
      });
    }
    items.sort(byTime);
    var page = items.slice(0, lim), more = items.length > lim || a.length > lim || b.length > lim, last = page[page.length - 1];
    return { items: page, next: more && last ? last.at + ':' + last.id : null };
  }

  // ---------- 音樂收藏 ----------
  function songKey(t, a) { return norm(t).toLowerCase() + '|' + norm(a).toLowerCase(); }
  function httpsOnly(u) { u = str(u).trim(); return /^https:\/\//i.test(u) ? u : ''; }
  // o：{ id, convId（和 TA 的私聊，沒有就 null）, today:'YYYY-MM-DD', days:30, recentMax:30, sharedMax:60 }
  function music(db, o) {
    o = o || {};
    var id = str(o.id), map = {}, order = [];
    if (o.today) {
      qa(db, "SELECT date, data FROM daily WHERE kind = 'phone' AND ref = ? AND date >= ? AND date <= ? ORDER BY date DESC",
        [id, addDays(o.today, -Math.max(1, +o.days || 30) + 1), o.today]).forEach(function (r) {
        var d = parse(r.data);
        if (!d || daySrc(d) !== 'ai') return;   // 最近常聽只算 AI 寫的歌單
        var seen = {};
        (Array.isArray(d.playlist) ? d.playlist : []).forEach(function (x) {
          if (!x || !norm(x.title)) return;
          var k = songKey(x.title, x.artist);
          if (seen[k]) return;
          seen[k] = 1;
          var s = map[k];
          if (!s) { s = map[k] = { title: norm(x.title), artist: norm(x.artist), days: 0, last: r.date, why: norm(x.why) }; order.push(s); }
          s.days++;
        });
      });
    }
    order.sort(function (x, y) { return y.days - x.days || (x.last < y.last ? 1 : x.last > y.last ? -1 : 0); });
    var shared = [], together = [];
    if (o.convId) {
      qa(db, "SELECT m.id, m.sender, m.created_at AS at, m.meta FROM messages m LEFT JOIN turns t ON t.id = m.turn_id " +
        "WHERE m.conversation_id = ? AND m.kind = 'action' AND m.deleted_at IS NULL AND m.sender IN ('user', ?) " +
        "AND (m.turn_id IS NULL OR m.variant = t.active_variant) AND json_valid(m.meta) AND json_extract(m.meta, '$.action.type') = 'music' " +
        "ORDER BY m.created_at DESC, m.id DESC LIMIT ?", [o.convId, id, Math.max(1, +o.sharedMax || 60)]).forEach(function (r) {
        var m = parse(r.meta) || {}, ac = m.action && typeof m.action === 'object' ? m.action : {}, sg = m.song && typeof m.song === 'object' ? m.song : {};
        var title = norm(ac.title) || norm(sg.title);
        if (!title) return;
        shared.push({ id: r.id, dir: r.sender === 'user' ? 'mine' : 'theirs', title: title, artist: norm(ac.artist) || norm(sg.artist), at: +r.at, date: ymd(+r.at),
          artwork: httpsOnly(sg.artwork), previewUrl: httpsOnly(sg.previewUrl) });
      });
      var cv = db.get("SELECT settings FROM conversations WHERE id = ?", o.convId), set = cv ? parse(cv.settings) || {} : {};
      (Array.isArray(set.listenHist) ? set.listenHist : []).forEach(function (h) {
        if (!h || !(+h.at) || !Array.isArray(h.songs)) return;
        var songs = h.songs.map(norm).filter(Boolean);
        if (songs.length) together.push({ at: +h.at, date: ymd(+h.at), songs: songs.slice(0, 8), minutes: Math.max(0, Math.round(+h.minutes || 0)) });
      });
      together.sort(function (x, y) { return y.at - x.at; });
    }
    return { recent: order.slice(0, Math.max(1, +o.recentMax || 30)), shared: shared, together: together };
  }

  var API = {
    MAX_RETRY: MAX_RETRY,
    TPL: { songs: TPL_SONGS, captions: TPL_CAPTIONS, npc: TPL_NPC, aichat: TPL_AICHAT, purposes: TPL_PURPOSES },
    isTplSong: isTplSong, isTplCaption: isTplCaption, daySrc: daySrc, extraSrc: extraSrc, scheduleSrc: scheduleSrc, aiChatSrc: aiChatSrc, diarySrc: diarySrc,
    publicDay: publicDay, mergeExtra: mergeExtra, retryState: retryState, retryUse: retryUse, once: once, running: running,
    album: album, music: music, kindLabel: kindLabel, addDays: addDays, cursorOf: cursorOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (G) G.YWTaPhone = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
