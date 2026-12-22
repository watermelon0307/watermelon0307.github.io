/* TA 的手機（yw-taphone.js）：手機裡每一塊內容的來源標示、範本判別、重試次數、相冊與音樂收藏的整理
 *
 * 誰在用：index.app.js 的 TA 手機（GET /api/characters/:id/phone、/phone/extras、/phone/album、/phone/music、/phone/calendar、
 * /phone/feed、POST /phone/retry）和日記（sm）。畫面在 os/TaPhone.html（os/ta-phone.js）。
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
 * - 行事曆：只排真的資料（約好的和去過的約會、TA 答應的提醒、你的計畫照重複規則展開、生日、紀念日、情侶空間的日子、
 *   認識第 N 天、一起聽、日記沒鎖時 AI 寫的日記）；行程只讀已經生成過的那幾天，不替未來先編；不收經期之類的健康紀錄。
 *   2026-12-17（T2）起，共用的行事曆 GET /api/life/calendar 有的（待辦、計畫、提醒、約好的約會、行程、生日、紀念日）由
 *   index.app.js 的 ywTpCalendar 用 char=TA 讀好交給 calendar(o.life)，這裡只換成手機的格式，不再自己查一次；
 *   只屬於你的（你自己記的待辦）要你開著「讓 TA 知道你的行程」才列（shareOf 讀 yw:lifeShare，新舊格式都認得）。
 * - 動態：朋友圈貼文的來源標示（posts.gen：'ai'／'mock'，舊的 NULL 當 AI 生成）、朋友圈看不到 TA 的原因。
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
    if (f === 'weekly' || f === 'once') return f;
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

  // ---------- 行事曆（GET /phone/calendar?month=YYYY-MM） ----------
  // 只把真的資料排進月曆，不新增資料、不替未來先編行程。每一筆：
  //   { id?, date:'YYYY-MM-DD', time:'HH:MM'（''＝整天）, kind, title, sub, src, gen, label, from?, ref, state }
  //   kind：date 約會（親情線叫出門）｜remind TA 答應的提醒｜todo 待辦（TA 幫你記的；你自己記的要你允許分享）｜
  //         plan 你的計畫（TA 幫你記著）｜bday 生日｜anniv 你們的紀念日｜
  //         couple 情侶空間的日子｜mile 認識（在一起）第 N 天｜listen 一起聽｜diary TA 寫了日記
  //   src／gen：'data'＝照真的紀錄整理（依資料整理）、'ai'＝AI 寫的（日記）、'author'＝角色設定裡寫的（作者設定：TA 的生日、紀念日）；
  //   label 是畫面上的字；from＝共用的行事曆的來源（todo／plan／reminder／date／birthday／anniversary），手機自己整理的沒有
  //   state：'planned' 還沒到／'done' 做過了（約會去過、提醒送出、計畫打卡、待辦做完）／'failed' 提醒沒有送出
  // days：{ 'YYYY-MM-DD'（TA 那邊的日期）: { sched:'ai'|'weekly'|'once'|'template', rows } }：已存的日程或指定的每週作息。舊範本只標記來源。
  // closed：{ schedule: 原因 }｜{}：共用的行事曆說還看不到 TA 的行程（養成門檻），畫面寫「TA 沒有公開」
  // 不收經期之類的健康紀錄。
  var MILES = [7, 30, 100, 200, 365, 500, 1000];   // 跟 os/bond.js 的紀念日一樣
  var KORD = { bday: 0, anniv: 1, couple: 2, mile: 3, diary: 4, date: 5, remind: 6, todo: 7, plan: 8, listen: 9, social: 10 };
  var LABELS = { ai: 'AI 生成', data: '依資料整理', author: '作者設定' };   // 跟 index.app.js 的 ywLifeCalLabels 一樣
  var LIFE_KIND = { todo: 'todo', plan: 'plan', reminder: 'remind', date: 'date', birthday: 'bday', anniversary: 'anniv' };
  var GENERIC = ['提醒', '打電話', '起床'];
  function isLeap(y) { return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0); }
  function ymdOk(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s));
    if (!m) return false;
    var t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3];
  }
  // 'YYYY-MM' → { key, y, m, days, first, last }；不合法回 null
  function monthOf(s) {
    var m = /^(\d{4})-(\d{2})$/.exec(str(s));
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1900 || +m[1] > 2999) return null;
    var y = +m[1], mo = +m[2], n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return { key: m[0], y: y, m: mo, days: n, first: m[0] + '-01', last: m[0] + '-' + p2(n) };
  }
  function monthAdd(key, n) {
    var x = monthOf(key);
    if (!x) return '';
    var t = new Date(Date.UTC(x.y, x.m - 1 + n, 1));
    return t.getUTCFullYear() + '-' + p2(t.getUTCMonth() + 1);
  }
  function weekdayOf(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(d)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : -1; }
  function dayNum(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(d)); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN; }
  // 每年的這一天：md 是 'MM-DD' 或 'YYYY-MM-DD'（取月日），回 y 年的那一天；2/29 遇到平年算 2/28（跟情侶空間 ywCplYearDay 一樣）
  function yearDay(y, md) {
    var m = /(?:^|-)(\d{2})-(\d{2})$/.exec(str(md));
    if (!m) return '';
    var mo = +m[1], d = +m[2];
    if (mo < 1 || mo > 12 || d < 1) return '';
    if (mo === 2 && d === 29 && !isLeap(y)) d = 28;
    return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate() ? y + '-' + p2(mo) + '-' + p2(d) : '';
  }
  // 你的計畫（plans）照重複規則展開到 [from, to]（含兩端）；since：建立那天（更早的日子不算）。規則跟 index.app.js 的 htA 一樣：
  // once 只在 date 那天；weekdays 週一到週五；weekly 只在 weekday（0＝週日）那天；其他都當每天
  function planDays(p, from, to, since) {
    var out = [];
    if (!p || !ymdOk(from) || !ymdOk(to) || from > to) return out;
    if (p.repeat === 'once') { if (ymdOk(p.date) && p.date >= from && p.date <= to) out.push(p.date); return out; }
    var wd = p.weekday == null || p.weekday === '' ? -1 : Number(p.weekday);
    for (var d = ymdOk(since) && since > from ? since : from, i = 0; d <= to && i < 400; d = addDays(d, 1), i++) {
      var w = weekdayOf(d);
      if (p.repeat === 'weekdays' && (w === 0 || w === 6)) continue;
      if (p.repeat === 'weekly' && w !== wd) continue;
      out.push(d);
    }
    return out;
  }
  // 時間戳記 → 當地的日期和時間（o.local(ms) 回一個 Date，它的 getHours… 是當地時間；沒給就用這台裝置的時間）
  function localOf(o, ms) {
    var t = o && typeof o.local === 'function' ? o.local(ms) : new Date(ms);
    return { date: t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate()), time: p2(t.getHours()) + ':' + p2(t.getMinutes()) };
  }
  // TA 答應的提醒：標題寫誰、怎麼提醒（還沒到／已經送出／沒有送出，說法不一樣）；副標是提醒什麼（通用的字就改用你當時說的話）
  // who：誰會提醒（沒給就是「TA 」；GET /api/life/calendar 列好幾位角色時給名字）
  function remindTitle(p, status, who) {
    var w = norm(who) || 'TA ', lb = norm(p.label), how = p.kind !== 'call' ? ['傳訊息提醒你', '傳訊息提醒了你'] : p.callKind === 'ask' ? ['打電話給你', '打了電話給你'] :
      lb === '起床' ? ['打電話叫你起床', '打了電話叫你起床'] : ['打電話提醒你', '打了電話提醒你'];
    return status === 'done' ? w + how[1] : status === 'failed' ? w + '原本要' + how[0] : w + '會' + how[0];
  }
  function remindSub(p) {
    var lb = norm(p.label), m = /提醒他：([\s\S]{1,60})$/.exec(norm(p.reason));
    if (lb && !has(GENERIC, lb)) return lb;
    return m ? '你說：「' + m[1] + '」' : '';
  }
  // 「讓 TA 知道你的行程」（設定鍵 yw:lifeShare）讀成 { todos, plans, journal, mood, saved }。
  // W1 存的是 { todos, at, from? }；個人工作空間之後可能多 plans／journal／mood；更舊的布林值當成 todos。
  // 沒存過（或讀不懂）＝開著，跟 index.app.js 的 ywLifeShare 一樣。沒寫的那幾類是 null（＝沒有說，用的地方照它原本的規則）。
  function shareOf(v) {
    var o = { todos: true, plans: null, journal: null, mood: null, saved: false };
    if (typeof v === 'boolean') { o.todos = v; o.saved = true; return o; }
    if (!v || typeof v !== 'object' || Array.isArray(v)) return o;
    if (typeof v.todos === 'boolean') { o.todos = v.todos; o.saved = true; }
    ['plans', 'journal', 'mood'].forEach(function (k) { if (typeof v[k] === 'boolean') o[k] = v[k]; });
    return o;
  }
  // 共用的行事曆（ywLifeCalendar）的一筆 → 手機的一筆。行程另外收進 days（照 TA 那邊的日期），這裡不處理
  //   dated：這天已經列了約會（約會前那一則提醒不重複）；o：{ name, convId }
  function lifeRow(it, o, dated) {
    var kind = LIFE_KIND[it.src], gen = LABELS[it.gen] ? it.gen : 'data', title = norm(it.title), sub = norm(it.note), ref = null, state = str(it.state);
    if (!kind || !ymdOk(it.date)) return null;
    if (kind === 'remind') {
      // 標題是「某某會傳訊息提醒你：內容」（內容是你說的那句時放在 note）：手機上標題和內容分兩行
      var who = norm(it.charName), k = title.indexOf('：', who.length);
      if (k > 0) { sub = title.slice(k + 1); title = title.slice(0, k); }
      if (/^約會：/.test(sub) && dated[it.date]) return null;
      ref = { conv: o.convId || null };
    } else if (kind === 'date') {
      sub = '你們約好了'; ref = { conv: o.convId || null };
    } else if (kind === 'todo') {
      var by = it.ref && it.ref.by;
      sub = by && by !== 'user' ? (norm(o.name) || 'TA') + ' 幫你記的待辦' : '你自己記的待辦';
      ref = { todo: it.ref && it.ref.todo ? str(it.ref.todo) : null };
      if (it.done) state = 'done';
    } else if (kind === 'plan') {
      state = it.done ? 'done' : '';
      ref = { plan: it.ref && it.ref.plan ? str(it.ref.plan) : null };
    }
    return { id: str(it.id), from: it.src, date: it.date, time: it.allDay ? '' : str(it.time), kind: kind, title: title, sub: sub, src: gen, gen: gen, label: LABELS[gen], ref: ref, state: state, call: false };
  }
  // o：{ id, month:'YYYY-MM', today, convId（和 TA 的私聊）, name（TA 的名字）, track:'romance'|'bond',
  //      local(ms)（見 localOf）,
  //      life：{ items, notes }＝共用的行事曆 ywLifeCalendar 這個月前後多一天的結果（char=TA 那一段，加上你允許分享的、只屬於你的；
  //            index.app.js 的 ywTpCalendar 挑好）。待辦、計畫、提醒、約好的約會、行程、生日、紀念日都從這裡來，這裡不再查一次；
  //            沒給就沒有這幾類（不會自己去讀）。
  //      scene(id) → 約會地點的名字（只給去過的約會用；找不到就用聊天那一則裡寫的地名）,
  //      met（認識那天）, together（你選的在一起那天，os/bond.js）,
  //      couple:{ start, dates:[{ id, title, date, yearly }] }｜null（情侶空間：能用才給）,
  //      diary:{ shown }（日記沒鎖、也解鎖了才列 AI 寫的日記；範本的不算） }
  function calendar(db, o) {
    o = o || {};
    var mo = monthOf(o.month);
    if (!mo) return null;
    var id = str(o.id), from = mo.first, to = mo.last, name = norm(o.name) || 'TA', items = [], days = {}, dated = {};
    var t0 = new Date(mo.y, mo.m - 1, 1).getTime() - 2 * DAY, t1 = new Date(mo.y, mo.m, 1).getTime() + 2 * DAY;   // 多抓兩天，時區不同也不會漏
    var inM = function (d) { return d >= from && d <= to; };
    // An explicit second clock projects only the rows that were already
    // available to this phone. Date-only memories stay on their civil day.
    var paired = typeof o.clock === 'function';
    function stamp(at) {
      return paired && Number.isSafeInteger(at) && Number.isFinite(new Date(at).getTime()) ?
        o.clock(at) : localOf(o, at);
    }
    function appendClock(row, value) {
      if (paired && value && value.clock && row.time) row.clock = value.clock;
      return row;
    }
    var put = function (it) {
      if (!inM(it.date)) return;
      var g = it.src || 'data';
      items.push(appendClock({ date: it.date, time: it.time || '', kind: it.kind, title: it.title, sub: it.sub || '', src: g, gen: g, label: LABELS[g], ref: it.ref || null, state: it.state || '', call: !!it.call }, it));
    };
    // 每年的這一天落在這個月（since：第一次的那天，之前的年份不列）
    var yearly = function (md, since, fn) {
      var d = yearDay(mo.y, md);
      if (d && inM(d) && (!ymdOk(since) || d >= since)) fn(d, ymdOk(since) ? mo.y - +since.slice(0, 4) : 0);
    };
    var scene = function (sceneId) { return typeof o.scene === 'function' ? norm(o.scene(str(sceneId))) : ''; };
    var dateWord = o.track === 'bond' ? '出門' : '約會';

    // 去過的約會（聊天裡「你們到了「…」」那一則系統訊息）。約好的（jobs date_start）在共用的行事曆裡
    if (o.convId) {
      qa(db, "SELECT id, created_at AS at, content, meta FROM messages WHERE conversation_id = ? AND kind = 'system' AND deleted_at IS NULL " +
        "AND created_at >= ? AND created_at < ? AND json_valid(meta) AND json_extract(meta, '$.date.phase') = 'start' ORDER BY created_at, id", [o.convId, t0, t1]).forEach(function (r) {
        var m = parse(r.meta) || {}, dt = m.date && typeof m.date === 'object' ? m.date : {}, l = stamp(+r.at), said = /「([^」]{1,40})」/.exec(str(r.content));
        var place = scene(dt.sceneId) || (said ? norm(said[1]) : '');
        if (!inM(l.date)) return;
        dated[l.date] = 1;
        put({ date: l.date, time: l.time, clock:l.clock, kind: 'date', title: dateWord + (place ? '：' + place : ''), sub: '你們去過了', ref: { conv: o.convId, msg: r.id }, state: 'done' });
      });
    }
    // 共用的行事曆（char=TA）：約好的約會、TA 答應的提醒、待辦、你的計畫、生日、紀念日、行程
    var life = o.life && typeof o.life === 'object' ? o.life : null, closed = {};
    var shared = life && Array.isArray(life.items) ? life.items : [];
    if (paired) shared = shared.map(function (it) {
      if (!it || it.allDay || !it.time || !Number.isSafeInteger(it.at)) return it;
      return Object.assign({}, it, stamp(it.at));
    });
    shared.forEach(function (it) { if (it && it.src === 'date' && inM(it.date)) dated[it.date] = 1; });
    shared.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      if (it.src === 'schedule') {
        // 行程照 TA 那邊的日期和時間（TA 在別的時區時共用的行事曆放在 local）
        var lc = it.local && typeof it.local === 'object' && ymdOk(it.local.date) ? it.local : null, d = lc ? lc.date : str(it.date);
        if (!inM(d)) return;
        var source = it.gen!=='data' ? 'ai' : it.ref?.once===true ? 'once' : it.ref?.weekly===true ? 'weekly' : null;
        if (!source) return;
        var x = days[d] || (days[d] = { sched: source, rows: [] });
        if (x.sched === source) x.rows.push(appendClock({ time: lc ? str(lc.time) : str(it.time), activity: norm(it.title), place: norm(it.note) }, it));
        return;
      }
      var row = inM(it.date) ? lifeRow(it, { name: name, convId: o.convId }, dated) : null;
      if (row) items.push(appendClock(row, it));
    });
    (life && Array.isArray(life.notes) ? life.notes : []).forEach(function (n) {
      if (!n || n.src !== 'schedule') return;
      if (n.why === 'clock' && inM(n.date)) {
        var day = days[n.date] || (days[n.date] = { sched:'clock', rows:[] });
        day.clockGap = true;
      }
      if (n.why === 'template' && inM(n.date) && !days[n.date]) days[n.date] = { sched: 'template', rows: [] };
      else if (n.why === 'gate') closed.schedule = norm(n.text) || '還沒到能看 TA 行程的關係';
    });
    Object.keys(days).forEach(function (d) { days[d].rows.sort(function (x, y) { return x.time < y.time ? -1 : x.time > y.time ? 1 : 0; }); });
    // 認識（在一起）第 N 天：跟 os/bond.js 的紀念日一樣（有你選的在一起那天就從那天算）
    var tg = ymdOk(o.together) ? o.together : '', base = tg || (ymdOk(o.met) ? o.met : ''), tw = tg ? '在一起' : '認識';
    if (base) MILES.forEach(function (n) {
      put({ date: addDays(base, n - 1), kind: 'mile', title: tw + '第 ' + n + ' 天', sub: '從 ' + base.replace(/-/g, '/') + ' ' + tw + (tg ? '（你選的第一天）' : '') });
    });
    // 情侶空間：在一起那天、每 100 天、週年、你加的日子（每年的、只有一次的）
    var cp = o.couple && typeof o.couple === 'object' ? o.couple : null;
    if (cp && ymdOk(cp.start)) {
      var sn = dayNum(cp.start), a = dayNum(from), b = dayNum(to), k = mo.y - +cp.start.slice(0, 4);
      put({ date: cp.start, kind: 'couple', title: '在一起', sub: '情侶空間・在一起的第一天' });
      for (var n = Math.max(100, Math.ceil((a - sn + 1) / 100) * 100); sn + n - 1 <= b; n += 100) put({ date: addDays(cp.start, n - 1), kind: 'couple', title: '在一起第 ' + n + ' 天', sub: '情侶空間' });
      if (k >= 1) put({ date: yearDay(mo.y, cp.start), kind: 'couple', title: '在一起 ' + k + ' 週年', sub: '情侶空間' });
      (Array.isArray(cp.dates) ? cp.dates : []).forEach(function (x) {
        if (!x || !ymdOk(x.date)) return;
        if (x.yearly) yearly(x.date, x.date, function (d, kk) { put({ date: d, kind: 'couple', title: norm(x.title) || '紀念日', sub: '情侶空間' + (kk > 0 ? '・' + kk + ' 週年' : '') }); });
        else put({ date: x.date, kind: 'couple', title: norm(x.title) || '紀念日', sub: '情侶空間' });
      });
    }
    // 一起聽（聊天室的長期紀錄 listenHist）
    if (o.convId) {
      var cv = db.get("SELECT settings FROM conversations WHERE id = ?", o.convId), set = cv ? parse(cv.settings) || {} : {};
      (Array.isArray(set.listenHist) ? set.listenHist : []).forEach(function (h) {
        if (!h || !(+h.at) || !Array.isArray(h.songs)) return;
        var songs = h.songs.map(norm).filter(Boolean), min = Math.max(0, Math.round(+h.minutes || 0)), l = stamp(+h.at);
        if (songs.length) put({ date: l.date, time: l.time, clock:l.clock, kind: 'listen', title: min ? '一起聽了 ' + min + ' 分鐘' : '一起聽了歌', sub: songs.slice(0, 4).join('、'), ref: { conv: o.convId } });
      });
    }
    // 日記：沒鎖、也解鎖了才列；只列 AI 寫的（範本日記不算 TA 寫的）
    if (o.diary && o.diary.shown) {
      qa(db, "SELECT date, data FROM daily WHERE kind = 'diary' AND ref = ? AND date >= ? AND date <= ? ORDER BY date", [id, from, to]).forEach(function (r) {
        var d = parse(r.data);
        if (d && diarySrc(d) === 'ai') put({ date: r.date, kind: 'diary', title: name + ' 寫了日記', sub: '點開看這一頁', src: 'ai', ref: { date: r.date } });
      });
    }
    // Optional, read-only ANGEL events. Use the character's date just
    // like schedule rows. No references to other accounts or messages.
    if (typeof o.social === 'function') {
      var social=o.social(t0,t1);
      if (Array.isArray(social)) social.forEach(function (v) {
        if (!v || !Number.isSafeInteger(v.at) || !has(['world','club'],v.source) ||
            !has(['attended','accepted'],v.state) || !norm(v.title)) return;
        var socialTime=typeof o.socialClock === 'function' ? o.socialClock(v.at) : localOf({local:o.socialLocal},v.at);
        put({date:socialTime.date,time:socialTime.time,clock:socialTime.clock,kind:'social',title:norm(v.title),
          sub:(v.source==='world'?'城市活動':'社團活動')+' · '+(v.state==='attended'?'已出席':'已答應')+' · 角色當地時間',
          state:v.state});
      });
    }
    // 同一天同一個名字的紀念日只留一筆（例如情侶空間和你選的在一起那天算出同一個「在一起第 100 天」）
    var seen = {};
    items = items.filter(function (it) {
      if (!has(['bday', 'anniv', 'couple', 'mile'], it.kind)) return true;
      var k = it.date + '|' + it.title;
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    }).sort(function (x, y) {
      if (x.date !== y.date) return x.date < y.date ? -1 : 1;
      // During the repeated hour, sort by the instant instead of the
      // displayed clock reading. Date-only rows still come first.
      if (x.clock && y.clock) {
        var utcMinute = function (it) { return +it.time.slice(0,2) * 60 + +it.time.slice(3) - it.clock.there; };
        return utcMinute(x) - utcMinute(y) || KORD[x.kind] - KORD[y.kind];
      }
      return x.time < y.time ? -1 : x.time > y.time ? 1 : KORD[x.kind] - KORD[y.kind];
    });
    return { month: mo.key, first: from, last: to, items: items, days: days, closed: closed };
  }

  // ---------- 動態（GET /phone/feed） ----------
  // 朋友圈貼文的來源（posts.gen，2026-12-17 起）：'ai'＝模型寫的、'mock'＝沒接上 AI 時的範本（或新手教學的劇本）。
  // 加欄位以前的角色貼文是 NULL：那時沒接上 AI 也會寫進朋友圈，寫的是離線示範模型固定的幾句（index.app.js 的 wdA、ywKinGen 的 "post"，
  // 和 yw-nl.js 每種語言的 post）。內容跟這些一字不差的就是範本；其他的才是模型寫的。
  // 範本不是 TA 寫的：手機上不列出（只說有幾則），也不給標籤（畫面上的標籤只有「AI 生成」「依資料整理」）。
  var TPL_POSTS = ['今天的天空很好看。', '加班到現在，想喝熱可可。', '路過一間很香的麵包店，下次帶某人來。', '下雨了，記得帶傘。', '今天被誇了，開心一下。',
    '今天學到一件新的事，開心。', '路過一間很香的麵包店。'];
  function tplPosts() {
    var out = TPL_POSTS.slice(), L = G && G.ywNL && G.ywNL.LANGS;
    if (L && typeof L === 'object') Object.keys(L).forEach(function (k) {
      var p = L[k] && L[k].post;
      if (Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string') out.push(p[0] + '\n（' + p[1] + '）');   // 跟 ywNL.demo 的 post 一樣的寫法
    });
    return out;
  }
  function isTplPost(text) { return tplPosts().indexOf(str(text).trim()) >= 0; }
  // 'tpl'＝範本（不列出）、'ai'＝模型寫的
  function postGen(g, text) { return g === 'mock' || (g == null && isTplPost(text)) ? 'tpl' : g == null || g === 'ai' ? 'ai' : 'tpl'; }
  function postGenLabel(g, text) { return postGen(g, text) === 'ai' ? 'AI 生成' : ''; }
  // 朋友圈分頁只讀模型寫的貼文：放進 SQL 的條件（在分頁的 LIMIT 之前篩，翻頁不會出現空的一頁）。
  // 新手教學的角色（data.sandbox）寫的都是教學劇本，一則都不算。args 照順序綁定（範本句用 json_each，不拼字串）。
  // 條件永遠是真或假、不會是 NULL（gen 先 COALESCE），所以 NOT 這個條件就是「範本」，數範本也用同一句
  function postShownSql(sandbox) {
    if (sandbox) return { sql: "(COALESCE(gen, '') = 'ai')", args: [] };
    return { sql: "(COALESCE(gen, '') = 'ai' OR (gen IS NULL AND content NOT IN (SELECT value FROM json_each(?))))", args: [JSON.stringify(tplPosts())] };
  }
  // ANGEL.NET：TA 的手機只列「公開訪客」看得到的貼文，而且來源要是畫面認得的（ai→「AI 生成」、sys→「依資料整理」）。
  // 看得到與否不在這裡另寫一份：問 yw-angel.js 的 seenBy(…, 'public')（和 ANGEL.NET 的畫面、角色按讚留言、訪客預覽同一套規則）。
  // ANGEL.NET 自己的動態會讓雙方互相追蹤的人看到「熟人」貼文；這裡是 TA 的手機給你看的公開動態，不放。N 沒有載入時一則都不放。
  function angelShown(p, N) {
    N = N || G.YWAngel;
    return !!(p && N && N.seenBy && N.seenBy(null, p, 'public') && p.kind !== 'story' && (p.gen === 'ai' || p.gen === 'sys'));
  }
  // 朋友圈看不到 TA 的原因（條件跟 index.app.js 的 ywRelFeedOff 一樣；那邊說看不到才問這裡為什麼）：回 null＝看得到
  function feedWhy(data, now) {
    var d = data && typeof data === 'object' ? data : {}, r = d.rel && typeof d.rel === 'object' ? d.rel : {}, bm = d.blockedMe;
    if (d.blocked && d.blocked.hideFeed !== false) return { why: 'blocked' };
    if (bm && (!bm.until || bm.until > now)) return { why: 'blockedMe', until: bm.until || null };
    if (r.unfriend) return { why: 'unfriend' };
    if (r.unfollow) return { why: 'unfollow' };
    if (r.hidden) return { why: 'hidden' };
    return null;
  }

  // 同一角色可有很多朋友，但一天只排入一段角色之間的對話。
  // 同時打開三支手機也要鎖住兩位參與者。只共用完成通知，讀者各自重新查權限。
  const pairsInFlight=new WeakMap();
  function withPair(db,a,b,job) {
    let set=pairsInFlight.get(db);
    if(!set)pairsInFlight.set(db,set=new Map());
    const busy=set.get(a)||set.get(b);
    if(busy)return busy.then(()=>false,()=>false);
    const work=Promise.resolve().then(job);
    set.set(a,work);set.set(b,work);
    const done=()=>{ for(const key of [a,b])if(set.get(key)===work)set.delete(key); };
    work.then(done,done);
    return work;
  }
  function peerKey(a,b) {
    if(!a || !b || a.id===b.id || ![a,b].every(x=>typeof x.id==='string' && x.id.length>0 &&
        x.id.length<=120 && Number.isSafeInteger(x.createdAt) && x.createdAt>0))return '';
    return JSON.stringify((a.id<b.id?[a,b]:[b,a]).map(x=>[x.id,x.createdAt]));
  }
  function peerGrant(setting,source,proof='') {
    // There is no implicit grant for a meeting. Changing or withdrawing the
    // shared occurrence ends that grant. A per-pair refusal covers all sources.
    if(!['relation','friend','meeting'].includes(source))return '';
    if(source==='meeting' && !proof)return '';
    if(setting===null)return source==='meeting'?'':'direct';
    if(setting?.v!==1 || setting.on!==true || typeof setting.version!=='string' || !/^pl_[a-z0-9_-]{5,80}$/i.test(setting.version))return '';
    if(source==='meeting' ? setting.proof!==proof : setting.proof!=='')return '';
    return setting.version;
  }
  function peerLines(value,a,b,rule) {
    let lines=Array.isArray(value)?value:value?.lines;
    if(!lines && value && typeof value==='object'){
      const slots=Array.from({length:rule.roundsMin*2},(_,i)=>(i%2?'B':'A')+(1+(i>>1)));
      if(Object.keys(value).length!==slots.length || !slots.every(k=>Object.hasOwn(value,k)))return null;
      lines=slots.map(k=>({speaker:k[0],text:value[k]}));
    }
    if(!Array.isArray(lines) || lines.length<rule.roundsMin*2 || lines.length>rule.roundsMax*2 || lines.length%2)return null;
    const out=[];
    for(const line of lines) {
      if(!line || typeof line.speaker!=='string' || typeof line.text!=='string')return null;
      const label=line.speaker.trim(), text=line.text.replace(/\s+/g,' ').trim();
      // Speaker keys never come from a model-generated ID. Accept names from
      // the old format only if they cannot be confused with the two keys.
      const named=a.name!==b.name && !['A','B'].includes(a.name) && !['A','B'].includes(b.name);
      const speaker=label==='A'||named && label===a.name?a.id:label==='B'||named && label===b.name?b.id:null;
      if(!speaker || out.at(-1)?.speaker===speaker || !text || Array.from(text).length>rule.maxLineChars ||
          /^(?:\.{2,}|…+|[AB]\s*[：:]|【[AB]】|<\|)/.test(text))return null;
      out.push({speaker,text,src:'ai'});
    }
    return out;
  }
  function peerTranscript(row,link,permit) {
    if(!link?.grant || !row || row.a===row.b || ![row.a,row.b].every(k=>k===link.a || k===link.b))return null;
    let lines;
    try {lines=JSON.parse(row.lines);} catch {return null;}
    if(!Array.isArray(lines) || !lines.length || lines.length>80 || aiChatSrc(lines)!=='ai')return null;
    const mark=lines[0]?.link;
    if(mark!==undefined) {
      if(mark?.key!==link.key || mark.grant!==link.grant)return null;
      // An outing is a second, revocable grant. Older phone readers with
      // no live occurrence check cannot open this record.
      if(mark.v===2){
        if(typeof mark.scene!=='string' || !mark.scene || typeof permit!=='function' || permit(mark.scene)!==true)return null;
      }else if(mark.v!==1 || Object.hasOwn(mark,'scene'))return null;
    }else if(link.grant!=='direct' || link.source==='meeting' || row.created_at<link.born)return null;
    if(!lines.every(l=>l && [row.a,row.b].includes(l.speaker) && typeof l.text==='string' &&
        l.text.trim() && l.text.length<=1000))return null;
    return lines.map(l=>({self:l.speaker===link.a,text:l.text}));
  }
  const peers=Object.freeze({key:peerKey,grant:peerGrant,parse:peerLines,transcript:peerTranscript,run:withPair});

  var API = {
    peers:peers,
    MAX_RETRY: MAX_RETRY,
    TPL: { songs: TPL_SONGS, captions: TPL_CAPTIONS, npc: TPL_NPC, aichat: TPL_AICHAT, purposes: TPL_PURPOSES },
    isTplSong: isTplSong, isTplCaption: isTplCaption, daySrc: daySrc, extraSrc: extraSrc, scheduleSrc: scheduleSrc, aiChatSrc: aiChatSrc, diarySrc: diarySrc,
    publicDay: publicDay, mergeExtra: mergeExtra, retryState: retryState, retryUse: retryUse, once: once, running: running,
    album: album, music: music, kindLabel: kindLabel, addDays: addDays, cursorOf: cursorOf,
    calendar: calendar, monthOf: monthOf, monthAdd: monthAdd, yearDay: yearDay, planDays: planDays, weekdayOf: weekdayOf, MILES: MILES, shareOf: shareOf, lifeRow: lifeRow,
    ymdOk: ymdOk, remindTitle: remindTitle, remindSub: remindSub,   // GET /api/life/calendar（index.app.js 的 ywLifeCal*）也用
    postGen: postGen, postGenLabel: postGenLabel, feedWhy: feedWhy, TPL_POSTS: TPL_POSTS, tplPosts: tplPosts, isTplPost: isTplPost, postShownSql: postShownSql, angelShown: angelShown
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (G) G.YWTaPhone = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
