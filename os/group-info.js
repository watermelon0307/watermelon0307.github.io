/* WARMTH OS · 群聊資訊頁與子頁（共用 group.js 的 window.GR）
   群組資料（成員、頭像與封面、名稱、簡介與標籤、公告、群規、群號與邀請）、群組空間（相冊、文件、活動、群組記憶、搜尋）、
   個人化（我的群暱稱、聊天主題、免打擾、置頂、提示音）、進階管理（AI 成員設定、群組權限、入群審核）、清空與解散。 */
(function () {
  'use strict';
  var G = window.GR; if (!G) return;
  var $ = G.$, esc = G.esc, ico = G.ico, S = G.S, st = G.st, I = G.I;
  var MEMK = [['history', '群組歷史'], ['shared', '共同經歷'], ['slang', '群內用語'], ['consensus', '群組共識'], ['relation', '成員關係'], ['knowledge', '共享知識'], ['milestone', '群組大事記']];
  var TONES = [['', '預設（無聲）'], ['crystal', '水晶'], ['bell', '小鈴'], ['soft', '柔和'], ['wood', '木琴'], ['none', '關閉']];
  var LV = ['初識', '熟絡', '熱鬧', '默契', '老友', '家人', '傳說'];
  function g() { return S.conv; }
  function level() { var n = S.msgs.filter(function (m) { return m.kind !== 'system'; }).length; var lv = Math.min(10, 1 + Math.floor(n / 12)); return { lv: lv, name: LV[Math.min(LV.length - 1, Math.floor((lv - 1) / 1.5))] }; }
  function row(act, title, sub, right) { return '<button type="button" class="g-irow" data-g="' + act + '"><span class="t"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (right || '') + ico(I.chev, 'ch') + '</button>'; }
  function swRow(act, title, sub, on) { return '<button type="button" class="g-irow sw" data-g="' + act + '" role="switch" aria-checked="' + !!on + '"><span class="t"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i class="g-swi" aria-hidden="true"></i></button>'; }
  function sec(t, n) { return '<h3 class="g-isec"><span>' + t + '</span>' + (n ? '<em>' + n + '</em>' : '') + '</h3>'; }

  G.infoHtml = function () {
    var c = g(), s = st(c), t = G.tint(c), ty = G.typeOf(c), lv = level();
    var cover = s.cover && s.cover.image ? 'url("' + String(s.cover.image).replace(/"/g, '') + '") center/cover' : 'radial-gradient(120% 90% at 20% 0%, rgba(255,255,255,.35), transparent 60%), linear-gradient(150deg,' + t.a + ',' + t.b + ')';
    var own = !!(s.cover && s.cover.image) || G.owns(c);   // 沒換過封面又跟著聊天主題的群：封面就是那一款聊天室的底圖
    var anns = (s.announcements || []).length || (s.announcement ? 1 : 0);
    var h = G.bar('群聊資訊', '<button type="button" class="g-pill" data-g="i-back" aria-label="返回聊天室">' + ico(I.back) + '聊天</button>');
    h += '<main class="g-scroll g-info">';
    h += '<section class="g-ihero">' + (own ? '<div class="g-icover" style="background:' + cover + '"></div>' : '<div class="g-icover gk-cover cr-room" aria-hidden="true"></div>') + '<div class="g-iid">' + G.gIcon(c, 78) +
      '<h2>' + esc(c.title || '群組') + '</h2><p class="meta"><span class="ty">' + esc(ty.zh) + '</span><span class="mono">群號 ' + esc(G.groupNo(c)) + '</span><span class="lv">Lv.' + lv.lv + ' ' + lv.name + '</span></p>' +
      (s.intro ? '<p class="intro">' + esc(s.intro) + '</p>' : '') + ((s.tags || []).length ? '<p class="tags">' + s.tags.map(function (x) { return '<span>#' + esc(x) + '</span>'; }).join('') + '</p>' : '') + '</div></section>';
    h += '<div class="g-iquick">' + [['search', '搜尋紀錄', I.search], ['i-album', '群相冊', I.photo], ['i-files', '群文件', 'M6 3.5h8l4 4V20H6zM14 3.5V8h4M9 13h6M9 16.5h6'], ['i-acts', '群活動', I.act]].map(function (x) { return '<button type="button" data-g="' + x[0] + '"><span>' + ico(x[2]) + '</span>' + x[1] + '</button>'; }).join('') + '</div>';
    // 成員
    var mem = c.members.slice(0, 7);
    h += sec('群聊成員', (c.members.length + 1) + ' 位');
    h += '<div class="g-icard"><div class="g-imembers"><button type="button" class="g-im me" data-g="i-me">' + G.av({ name: s.myNick || '我' }, 46) + '<b>' + esc(s.myNick || '我') + '</b><i class="g-role own">群主</i></button>' +
      mem.map(function (id) { var ch = S.byId[id], ro = (s.roles || {})[id] === 'admin', mu = G.voiceOf(s, id) !== 'on'; return '<button type="button" class="g-im" data-g="who" data-id="' + esc(id) + '">' + G.av(ch, 46) + '<b>' + esc(G.nameOf(id)) + '</b>' + (mu ? '<i class="g-role mu">' + VOICE[G.voiceOf(s, id)][0] + '</i>' : ro ? '<i class="g-role">管理員</i>' : '') + '</button>'; }).join('') +
      '<button type="button" class="g-im add" data-g="i-add" aria-label="邀請成員"><span class="g-addc">' + ico(I.plus) + '</span><b>邀請</b></button></div>' +
      (c.members.length > 7 ? '<button type="button" class="g-imore" data-g="i-members">查看全部 ' + (c.members.length + 1) + ' 位成員' + ico(I.chev) + '</button>' : '<button type="button" class="g-imore" data-g="i-members">管理成員、群暱稱與頭銜' + ico(I.chev) + '</button>') + '</div>';
    h += sec('群組資料');
    h += '<div class="g-icard">' + row('i-name', '群聊名稱', esc(c.title || '')) + row('i-look', '群頭像與封面', s.cover && s.cover.image ? '自訂封面' : own ? '主題漸層' : esc(YWRoomLook.t('follow'))) + row('i-intro', '群簡介與標籤', esc(s.intro || '還沒有簡介')) +
      row('i-ties',esc(WarmthI18n.t('group.new.ties')),String(s.roomTies?.length||0))+
      row('ann', '群公告', anns ? anns + ' 篇' : '還沒有公告') + row('i-rules', '群規', esc(s.rules ? String(s.rules).slice(0, 26) : '還沒有群規')) + row('i-invite', '群號與邀請', 'No. ' + esc(G.groupNo(c))) + '</div>';
    h += sec('群組空間');
    h += '<div class="g-icard">' + row('i-album', '群相冊', albumItems().length + ' 張') + row('i-files', '群文件', '存在這台裝置') + row('i-acts', '群活動', (s.activities || []).length + ' 個') +
      row('mem', '群組記憶', (s.sharedMemory === false ? '已關閉 · ' : '') + (s.groupMemory || []).filter(function (x) { return !x.archived; }).length + ' 條') + row('pins', '置頂訊息', (s.pins || []).length + ' 則') + row('search', '搜尋聊天紀錄', '關鍵字與日期') + '</div>';
    h += sec('個人化設定');
    h += '<div class="g-icard">' + row('i-mynick', '我的群暱稱', esc(s.myNick || '還沒設定')) +
      '<div class="g-irow static gk-irow"><span class="t"><b>群聊外觀</b></span>' + G.lookPick(G.owns(c), s.theme || 'mist', 'i-theme') + '</div>' +
      swRow('i-dnd', '訊息免打擾', '不響提示音、不顯示未讀數字', s.dnd) + swRow('i-top', '置頂聊天', '在群聊列表的最上面', c.pinned) +
      swRow('i-typing', '泡泡逐字出現', '關掉就一次整句出現；系統開了減少動態時也是整句', s.typing !== 'whole') +
      row('i-tone', '專屬提示音', (TONES.filter(function (x) { return x[0] === (s.tone || ''); })[0] || TONES[0])[1]) + '</div>';
    h += sec('進階管理');
    var md = G.MODES.filter(function (x) { return x.id === (s.speakMode || 'natural'); })[0] || G.MODES[1];
    h += '<div class="g-icard">' + row('i-ai', 'AI 成員設定', esc(md.zh) + (s.activity && s.activity.enabled ? ' · 定時活動 ' + esc(s.activity.time) : '')) + row('i-perm', '群組權限', '群主、管理員、普通成員') +
      row('i-priv', '入群審核', esc((G.PRIVACY.filter(function (x) { return x[0] === (s.privacy || 'private'); })[0] || G.PRIVACY[0])[1])) + '</div>';
    h += '<div class="g-idanger"><button type="button" class="g-btn" data-g="i-clear">清空聊天紀錄</button><button type="button" class="g-btn bad" data-g="i-del">解散群組</button></div>';
    return h + '</main>';
  };

  // ---------- 子頁 ----------
  function save(patch, msg, extra) { return G.saveSettings(patch, extra).then(function () { if (msg) G.toast(msg); if (S.view === 'info') keepRender(); }, function (e) { G.toast('沒有存成功：' + e.message); }); }
  function keepRender() { var sc = $('.g-scroll'), y = sc ? sc.scrollTop : 0; G.render(); var sc2 = $('.g-scroll'); if (sc2) sc2.scrollTop = y; }
  function textSheet(title, sub, val, max, rows, cb) {
    G.sheet(G.sheetHead(title, sub) + '<div class="g-sbody">' + (rows > 1 ? '<textarea class="g-ta" data-in="v" rows="' + rows + '" maxlength="' + max + '" data-first>' + esc(val || '') + '</textarea>' : '<input class="g-inp" type="text" data-in="v" maxlength="' + max + '" value="' + esc(val || '') + '" data-first>') +
      '<div class="g-row2"><button type="button" class="g-btn" data-sx="close">取消</button><button type="button" class="g-btn p" data-sx="ok">儲存</button></div></div>', title, function (k) { if (k !== 'ok') return; var v = ($('[data-in="v"]') || {}).value || ''; G.closeSheet(); cb(v.trim()); });
  }
  function albumItems() {
    var s = st(g()), out = (s.album || []).map(function (a) { return { url: a.url, at: a.at, by: a.by }; });
    S.msgs.forEach(function (m) { if (m.kind === 'image') { var u = /^\/uploads\//.test(String(m.content).trim()) ? String(m.content).trim() : (m.meta && (m.meta.url || m.meta.image)) || ''; if (u && !out.some(function (x) { return x.url === u; })) out.push({ url: u, at: m.createdAt, by: m.sender }); } });
    return out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function album() {
    var items = albumItems();
    G.sheet(G.sheetHead('群相冊', items.length + ' 張 · 群裡傳過的照片也會收進來') + '<div class="g-sbody"><label class="g-upl"><input type="file" accept="image/*" data-in="al-file" hidden><span>' + ico(I.plus) + ' 上傳照片到相冊</span></label><div class="g-album">' +
      (items.length ? items.map(function (a) { return '<button type="button" class="g-ph" data-sx="view" data-u="' + esc(a.url) + '" style="background-image:url(&quot;' + esc(a.url) + '&quot;)" aria-label="看大圖"></button>'; }).join('') : '<p class="g-hint">還沒有照片</p>') + '</div></div>', '群相冊', function (k, b) {
      if (k === 'view') { var u = b.getAttribute('data-u'); G.sheet(G.sheetHead('照片') + '<div class="g-sbody"><img class="g-big" src="' + esc(u) + '" alt=""><div class="g-row2"><button type="button" class="g-btn" data-sx="back">返回相冊</button><button type="button" class="g-btn p" data-sx="share">傳到群裡</button></div></div>', '照片', function (kk) { if (kk === 'back') album(); if (kk === 'share') { G.closeSheet(); G.api('/api/conversations/' + encodeURIComponent(g().id) + '/messages', { body: { text: '', image: u } }).then(function () { G.toast('已傳到群裡'); G.loadMsgs(); }); } }); }
    });
  }
  // 群文件：存在這台裝置的 IndexedDB（後端只收圖片與音訊）
  function fdb() { return new Promise(function (res, rej) { var r = indexedDB.open('warmth-group-files', 1); r.onupgradeneeded = function () { r.result.createObjectStore('files', { keyPath: 'id' }); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function fAll(gid) { return fdb().then(function (d) { return new Promise(function (res) { var q = d.transaction('files').objectStore('files').getAll(); q.onsuccess = function () { res((q.result || []).filter(function (f) { return f.gid === gid; }).sort(function (a, b) { return b.at - a.at; })); }; q.onerror = function () { res([]); }; }); }).catch(function () { return []; }); }
  function fPut(o) { return fdb().then(function (d) { return new Promise(function (res, rej) { var q = d.transaction('files', 'readwrite').objectStore('files').put(o); q.onsuccess = function () { res(o); }; q.onerror = function () { rej(q.error); }; }); }); }
  function fDel(id) { return fdb().then(function (d) { return new Promise(function (res) { var q = d.transaction('files', 'readwrite').objectStore('files').delete(id); q.onsuccess = q.onerror = function () { res(); }; }); }); }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function files() {
    fAll(g().id).then(function (list) {
      G.sheet(G.sheetHead('群文件', '存在這台裝置，可以分享給大家讀') + '<div class="g-sbody"><label class="g-upl"><input type="file" data-in="fi-file" hidden><span>' + ico(I.plus) + ' 上傳文件（10MB 以內）</span></label><div class="g-files">' +
        (list.length ? list.map(function (f) { return '<div class="g-file"><span class="fic">' + esc((f.name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase()) + '</span><span class="t"><b>' + esc(f.name) + '</b><small>' + kb(f.size) + ' · ' + G.dayLabel(f.at) + '</small></span><button type="button" data-sx="dl" data-id="' + esc(f.id) + '" aria-label="下載">' + ico('M12 4v11M7 10l5 5 5-5M5 20h14') + '</button><button type="button" data-sx="share" data-id="' + esc(f.id) + '" aria-label="分享到群">' + ico('M15 5l5 5-5 5M20 10H9a5 5 0 0 0-5 5v4') + '</button><button type="button" data-sx="rm" data-id="' + esc(f.id) + '" aria-label="刪除">' + ico('M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13') + '</button></div>'; }).join('') : '<p class="g-hint">還沒有文件</p>') + '</div></div>', '群文件', function (k, b) {
        var id = b.getAttribute('data-id'), f = list.filter(function (x) { return x.id === id; })[0]; if (!f) return;
        if (k === 'dl') { var u = URL.createObjectURL(f.blob), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
        if (k === 'rm') { fDel(id).then(files); }
        if (k === 'share') {
          var D = window.YWDocSend, gid = g().id;
          if (!D) { G.toast('讀檔工具還沒載入，請重新打開群聊'); return; }
          G.toast('正在讀《' + f.name + '》…');
          D.read(new File([f.blob], f.name, { type: f.type })).then(function (d) {
            if (!g() || g().id !== gid) return;
            var h = G.docHost();
            D.compose(h, { to: g().title || '群組', ready: [d], send: function (packed, cap) {
              if (!g() || g().id !== gid) { h.close(); G.toast('群組已切換，文件沒有送出'); return; }
              return G.sendFiles(packed, cap).then(function () { G.toast('已經分享到群裡'); });
            } });
          }, function (e) {   // 讀不到文字（影片、壓縮檔、掃描的 PDF…）：照實說，要不要只告訴大家檔名由使用者決定
            if (!g() || g().id !== gid) return;
            G.docHost().open(G.sheetHead('讀不到這個檔案的內容', f.name) + '<div class="g-sbody"><p class="g-hint">' + esc((e && e.message) || '讀不出來') + '</p><p class="g-hint">可以只告訴大家有這個檔案，TA 們會知道檔名，看不到內容。</p><div class="g-row2"><button type="button" class="g-btn" data-sx="back" data-first>返回</button><button type="button" class="g-btn p" data-sx="name">只傳檔名</button></div></div>', '讀不到內容', function (k2) {
              if (k2 === 'back') { files(); return; }
              if (k2 !== 'name') return;
              G.closeSheet(); G.send('分享了文件《' + f.name + '》（' + kb(f.size) + '，讀不到內容，只有檔名）');
            });
          });
        }
      });
    });
  }
  // ---------- 群活動（K2）：開始時間（選填）、改時間；改期通知每一版只送一次 ----------
  // 活動存在群聊設定 activities：{ id, title, desc, at（建立時間）, startsAt?（開始時間，毫秒）, ver（第幾版，改一次時間 +1）, told（通知送到第幾版） }。
  // 有開始時間的會出現在共用行事曆（GET /api/life/calendar 的 event，index.app.js 的 ywLifeCalAngel），設定 › 待辦與行事曆看得到。
  // 發起、改時間都用群事件（POST /api/conversations/:id/event）告訴成員，TA 們真的用模型回覆要不要來；改期的事件帶 operationId
  // act-<活動>-v<版>：同一版重送，後端只記一次（ywPriorOperation），所以每一次改期只有一則通知；通知沒送出時列表照實寫、可以重送。
  // 存之前先重讀這個群：活動在別處改過（版本比你打開時新）就不蓋掉。成員的表態只在群聊裡（TA 們的回覆），這裡不替 TA 們整理成「會來／不來」。
  var ACT_KINDS = ['一起看電影', '讀書會', '深夜聊天', '桌遊之夜', '散步拍照', '自訂'], WD = '日一二三四五六';
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function whenOf(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + '（週' + WD.charAt(d.getDay()) + '）' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function localVal(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function parseLocal(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(v || ''));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  function timeErr(t) { return t == null ? '' : t <= Date.now() ? '開始時間要在現在之後' : t > Date.now() + 366 * 864e5 ? '開始時間最多排到一年後' : ''; }
  function fresh() {   // 重讀這個群（別的裝置、別的分頁可能剛改過活動）
    var c = g();
    return G.api('/api/conversations/' + encodeURIComponent(c.id)).then(function (x) { return x && x.id === c.id ? x : c; }, function () { return c; });
  }
  function opOf(a) { return ('act-' + String(a.id).replace(/[^a-zA-Z0-9_-]/g, '') + '-v' + (a.ver || 1)).slice(0, 80); }
  function tell(a, was) {   // 改期通知：同一版只送一次（operationId），送成了記 told
    var note = '群主把群活動「' + a.title + '」的時間改成 ' + whenOf(a.startsAt) + (was ? '（原本是 ' + whenOf(was) + '）' : '') + '。成員們看到後各自簡短回應新的時間能不能來，以新的時間為準。';
    return G.groupEvent(note, '你把「' + a.title + '」改到 ' + whenOf(a.startsAt), null, opOf(a)).then(function () {
      var list = (st(g()).activities || []).map(function (x) { return x.id === a.id && (x.ver || 1) === (a.ver || 1) ? Object.assign({}, x, { told: a.ver || 1 }) : x; });
      return G.saveSettings({ activities: list });
    });
  }
  function acts() {
    var list = st(g()).activities || [], now = Date.now();
    G.sheet(G.sheetHead('群活動', '發起後 TA 們會在群裡討論、表態') + '<div class="g-sbody"><button type="button" class="g-btn p g-wide" data-sx="new">' + ico(I.plus) + ' 發起新活動</button>' +
      '<p class="g-hint">有開始時間的活動會出現在「我的 › 聊天與 AI › 待辦與行事曆」。TA 們要不要來，看群聊裡的回覆。</p><div class="g-acts-list">' +
      (list.length ? list.map(function (a) {
        var has = a.startsAt != null && isFinite(a.startsAt), past = has && a.startsAt <= now, owe = has && (a.ver || 1) > 1 && (a.told || 1) < (a.ver || 1);
        var blk = 'display:block;margin-top:2px';   // 每一行各自換行（.g-actc small 預設是行內）
        return '<div class="g-actc"><b>' + esc(a.title) + '</b><small style="' + blk + '">' + (has ? esc(whenOf(a.startsAt) + (past ? ' · 已經開始' : ' 開始') + ((a.ver || 1) > 1 ? ' · 改過時間' : '')) : '沒有寫開始時間') + '</small>' +
          '<small style="' + blk + '">' + esc('發起於 ' + G.dayLabel(a.at)) + (a.desc ? ' · ' + esc(a.desc) : '') + '</small>' +
          (owe ? '<small style="' + blk + ';color:#FFC9D4">改期通知還沒送進群聊</small>' : '') +
          (!past ? '<div class="g-row2" style="margin-top:10px">' + '<button type="button" class="g-btn" data-sx="time" data-id="' + esc(a.id) + '">' + (has ? '改時間' : '加上時間') + '</button>' +
            (owe ? '<button type="button" class="g-btn p" data-sx="tell" data-id="' + esc(a.id) + '">重送改期通知</button>' : '') + '</div>' : '') + '</div>';
      }).join('') : '<p class="g-hint">還沒有活動</p>') + '</div></div>', '群活動', function (k, b) {
      if (k === 'new') { G.newActivity(); return; }
      var id = b.getAttribute('data-id'), a = (st(g()).activities || []).filter(function (x) { return x.id === id; })[0];
      if (!a) return;
      if (k === 'time') retime(a);
      if (k === 'tell') { b.disabled = true; tell(a).then(function () { G.toast('已把改期通知送進群聊'); acts(); }, function (e) { b.disabled = false; G.toast('沒有送出：' + e.message); }); }
    });
  }
  function timeField(v) {
    return '<label class="g-fld"><span>開始時間<em>選填，有寫才會進行事曆</em></span><input class="g-inp" type="datetime-local" data-in="ac-at" value="' + (v ? esc(localVal(v)) : '') + '" min="' + esc(localVal(Date.now())) + '" style="min-height:46px"></label><p class="g-hint" data-in="ac-err" role="alert" hidden></p>';
  }
  function showErr(m) { var e = $('[data-in="ac-err"]'); if (e) { e.textContent = m || ''; e.hidden = !m; e.style.color = m ? '#FFC9D4' : ''; } }
  // 發起群活動（群聊工具列「群活動」和這裡的「發起新活動」都走這個）
  G.newActivity = function () {
    G.sheet(G.sheetHead('發起群活動', '大家會一起討論怎麼安排') + '<div class="g-sbody"><div class="g-chips">' + ACT_KINDS.map(function (k, i) { return '<button type="button" class="g-chip" style="min-height:44px" data-sx="kind" data-v="' + k + '" aria-pressed="' + (i === 0) + '">' + k + '</button>'; }).join('') + '</div>' +
      '<label class="g-fld"><span>活動名稱</span><input type="text" data-in="ac-t" maxlength="30" value="一起看電影"></label>' + timeField(null) +
      '<label class="g-fld"><span>說明（選填）</span><input type="text" data-in="ac-d" maxlength="80" placeholder="例如：片單大家投票"></label><button type="button" class="g-btn p g-wide" data-sx="go">發起</button></div>', '群活動', function (k, b) {
      if (k === 'kind') { G.$$('[data-sx="kind"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); var v = b.getAttribute('data-v'); $('[data-in="ac-t"]').value = v === '自訂' ? '' : v; return; }
      if (k !== 'go') return;
      var t = (($('[data-in="ac-t"]') || {}).value || '').trim(), dsc = (($('[data-in="ac-d"]') || {}).value || '').trim(), raw = ($('[data-in="ac-at"]') || {}).value || '';
      var at = raw ? parseLocal(raw) : null;
      if (!t) { G.toast('寫一下活動名稱'); return; }
      if (raw && at == null) { showErr('開始時間的格式不對'); return; }
      if (timeErr(at)) { showErr(timeErr(at)); return; }
      var a = { id: 'ac' + Date.now().toString(36), title: t, desc: dsc, at: Date.now(), ver: 1, told: 1 };
      if (at != null) a.startsAt = at;
      b.disabled = true;
      fresh().then(function (c) {
        G.closeSheet();
        return G.saveSettings({ activities: [a].concat(st(c).activities || []).slice(0, 50) });
      }).then(function () {
        return G.groupEvent('群主發起了群活動「' + t + '」' + (at != null ? '，時間是 ' + whenOf(at) : '') + (dsc ? '：' + dsc : '') + '。成員們各自表態要不要參加、提出想法，像真的在約一樣。', '你發起了群活動「' + t + '」' + (at != null ? '（' + whenOf(at) + '）' : ''));
      }).then(function () { G.toast(at != null ? '活動已發起，也排進了行事曆' : '活動已發起'); }, function (e) { b.disabled = false; G.toast(e.message); });
    });
  };
  function retime(a) {
    var was = a.startsAt != null && isFinite(a.startsAt) ? a.startsAt : null;
    G.sheet(G.sheetHead(was ? '改時間' : '加上時間', a.title) + '<div class="g-sbody">' + timeField(was) +
      '<p class="g-hint">' + (was ? '改了之後會在群裡通知一次，TA 們照新的時間回覆。' : '加上時間後會出現在行事曆，也會在群裡說一聲。') + '</p>' +
      '<div class="g-row2"><button type="button" class="g-btn" data-sx="close">取消</button><button type="button" class="g-btn p" data-sx="ok">儲存</button></div></div>', '改時間', function (k, b) {
      if (k !== 'ok') return;
      var raw = ($('[data-in="ac-at"]') || {}).value || '', at = parseLocal(raw);
      if (at == null) { showErr('選一個開始時間'); return; }
      if (timeErr(at)) { showErr(timeErr(at)); return; }
      b.disabled = true;
      fresh().then(function (c) {
        var list = (st(c).activities || []).slice(), i = list.findIndex(function (x) { return x.id === a.id; });
        if (i < 0) throw new Error('這個活動已經不在了');
        var cur = list[i];
        if ((cur.ver || 1) !== (a.ver || 1)) throw new Error('這個活動剛剛在別的地方改過了：看過最新的時間再改');   // 落後的版本不蓋掉
        if (cur.startsAt === at) return null;   // 一樣的時間：不算改期，不再通知
        var next = Object.assign({}, cur, { startsAt: at, ver: (cur.ver || 1) + 1, told: cur.told || 1 });
        list[i] = next;
        G.closeSheet();
        return G.saveSettings({ activities: list }).then(function () { return tell(next, was); }).then(function () { return next; });
      }).then(function (n) { G.toast(n ? '已改成 ' + whenOf(n.startsAt) + '，群裡通知了一次' : '時間沒有變'); if (n) acts(); },
        function (e) { b.disabled = false; G.toast(e.message); if (S.view === 'info') keepRender(); });
    });
  }
  // 公告：多篇、置頂、請大家確認（成員之後的回覆有「收到／好／確認…」就算確認）
  function acks(a) {
    var c = g(); if (!a || !a.at) return [];
    return c.members.filter(function (id) { return S.msgs.some(function (m) { return m.sender === id && m.createdAt > a.at && /收到|確認|知道|了解|好的|OK|ok|沒問題|👌|👍|看到了/.test(String(m.content)); }); });
  }
  function announcements() {
    var s = st(g()), list = (s.announcements || []).slice();
    if (!list.length && s.announcement) list = [{ id: 'legacy', text: s.announcement, pinned: true, at: 0 }];
    list.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.at || 0) - (a.at || 0); });
    var n = g().members.length;
    G.sheet(G.sheetHead('群公告', '可以有多篇，置頂的會顯示在聊天室上方') + '<div class="g-sbody"><div class="g-anns">' +
      (list.length ? list.map(function (a) { var ak = acks(a); return '<article class="g-anni' + (a.pinned ? ' pin' : '') + '"><p>' + esc(a.text) + '</p><footer><span>' + (a.at ? esc(G.dayLabel(a.at) + ' ' + G.hm(a.at)) : '') + (a.pinned ? ' · 置頂' : '') + '</span><span class="ack">' + (a.at ? '已確認 ' + ak.length + '/' + n + ' ' + ak.map(function (id) { return G.av(S.byId[id], 18); }).join('') : '') + '</span></footer><div class="g-annbtns"><button type="button" data-sx="pin" data-id="' + esc(a.id) + '">' + (a.pinned ? '取消置頂' : '置頂') + '</button><button type="button" data-sx="ask" data-id="' + esc(a.id) + '">請大家確認</button><button type="button" data-sx="rm" data-id="' + esc(a.id) + '">刪除</button></div></article>'; }).join('') : '<p class="g-hint">還沒有公告</p>') + '</div>' +
      '<label class="g-fld"><span>發布新公告</span><textarea class="g-ta" data-in="an" rows="3" maxlength="300" placeholder="例如：星期五舉辦電影鑑賞會 🎬"></textarea></label><button type="button" class="g-btn p g-wide" data-sx="post">發布並置頂</button></div>', '群公告', function (k, b) {
      var all = (st(g()).announcements || []).slice(); if (!all.length && st(g()).announcement) all = [{ id: 'legacy', text: st(g()).announcement, pinned: true, at: Date.now() }];
      var id = b.getAttribute('data-id'), i = all.findIndex(function (x) { return x.id === id; });
      if (k === 'post') {
        var t = (($('[data-in="an"]') || {}).value || '').trim(); if (!t) { G.toast('寫一下公告內容'); return; }
        var a = { id: 'an' + Date.now().toString(36), text: t, pinned: true, at: Date.now() };
        all = [a].concat(all.map(function (x) { return Object.assign({}, x, { pinned: false }); })).slice(0, 30);
        G.closeSheet();
        G.saveSettings({ announcements: all, announcement: '' }).then(function () {
          G.render(); return G.groupEvent('群主發布了新的群公告：「' + t + '」。成員們看到後各自簡短回應（例如收到、好、有問題就問），符合自己的個性。', '你發布了群公告');
        }).then(function () { G.toast('公告已發布'); }, function (e) { G.toast(e.message); });
        return;
      }
      if (i < 0) return;
      if (k === 'pin') { all[i] = Object.assign({}, all[i], { pinned: !all[i].pinned }); G.saveSettings({ announcements: all, announcement: '' }).then(function () { announcements(); }); }
      if (k === 'rm') { all.splice(i, 1); G.saveSettings({ announcements: all, announcement: '' }).then(function () { announcements(); }); }
      if (k === 'ask') { G.closeSheet(); G.groupEvent('群主請大家確認公告：「' + all[i].text + '」。還沒回應的成員各自簡短回覆表示收到。', '你請大家確認公告').then(function () { G.toast('已提醒大家'); }); }
    });
  }
  function pins() {
    var list = st(g()).pins || [];
    G.sheet(G.sheetHead('置頂訊息', '長按訊息可以置頂') + '<div class="g-sbody">' + (list.length ? list.map(function (p) { return '<div class="g-pinr"><button type="button" class="t" data-sx="go" data-id="' + esc(p.id) + '"><b>' + esc(p.sender === 'user' ? '你' : G.nameOf(p.sender)) + '</b><p>' + esc(p.text) + '</p></button><button type="button" class="x" data-sx="un" data-id="' + esc(p.id) + '">取消置頂</button></div>'; }).join('') : '<p class="g-hint">還沒有置頂訊息</p>') + '</div>', '置頂訊息', function (k, b) {
      var id = b.getAttribute('data-id');
      if (k === 'un') { G.saveSettings({ pins: (st(g()).pins || []).filter(function (p) { return p.id !== id; }) }).then(function () { pins(); if (S.view === 'room') G.render(); }); }
      if (k === 'go') { G.closeSheet(); if (S.view !== 'room') { S.view = 'room'; G.render(); } setTimeout(function () { var el = G.findRow(id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1600); } else G.toast('這則在比較早的紀錄裡'); }, 80); }
    });
  }
  // 群組記憶：和角色個人記憶分開，打開共享時後端會寫進群裡每個人都知道的「共同記憶」
  function memory(kindFilter) {
    const room=g().id;
    var s = st(g()), list = (s.groupMemory || []).slice().reverse(), kf = kindFilter || '';
    var shown = list.filter(function (x) { return !kf || x.kind === kf; });
    G.sheet(G.sheetHead('群組記憶', '屬於這個群的共同歷史，和角色的個人記憶分開') + '<div class="g-sbody">' +
      '<button type="button" class="g-irow sw" data-sx="share" role="switch" aria-checked="' + (s.sharedMemory !== false) + '"><span class="t"><b>啟用群組共享記憶</b><small>開著時，群裡每位成員都會記得這些事</small></span><i class="g-swi"></i></button>' +
      '<div class="g-chips g-mk">' + [['', '全部']].concat(MEMK).map(function (k) { var n = k[0] ? list.filter(function (x) { return x.kind === k[0]; }).length : list.length; return '<button type="button" class="g-chip" data-sx="kf" data-v="' + k[0] + '" aria-pressed="' + (kf === k[0]) + '">' + k[1] + (n ? ' ' + n : '') + '</button>'; }).join('') + '</div>' +
      '<div class="g-mems">' + (shown.length ? shown.map(function (m) { var kn = (MEMK.filter(function (x) { return x[0] === m.kind; })[0] || ['', '記憶'])[1]; return '<div class="g-memr' + (m.archived ? ' arc' : '') + '"><span class="k k-' + esc(m.kind) + '">' + kn + '</span><p>' + esc(m.text) + '</p><footer><span>' + esc(G.dayLabel(m.at)) + (m.src === 'ai' ? (m.pending ? ' · 待確認，未共享' : m.confirmed ? ' · AI 整理，已確認' : ' · AI 整理') : m.src === 'message' ? ' · 來自訊息' : m.src === 'system' ? ' · 系統' : ' · 你加的') + (m.archived ? ' · 已封存' : '') + '</span><span>' + (m.src === 'ai' && !m.confirmed && !m.archived && !m.private && !m.deleted ? '<button type="button" data-sx="accept-memory" data-id="' + esc(m.id) + '">確認內容</button>' : '') + '<button type="button" data-sx="arc" data-id="' + esc(m.id) + '">' + (m.archived ? '取消封存' : '封存') + '</button><button type="button" data-sx="rm" data-id="' + esc(m.id) + '">刪除</button></span></footer></div>'; }).join('') : '<p class="g-hint">還沒有這類記憶</p>') + '</div>' +
      '<div class="g-sec">新增一條</div><div class="g-chips">' + MEMK.slice(1).map(function (k, i) { return '<button type="button" class="g-chip" data-sx="nk" data-v="' + k[0] + '" aria-pressed="' + (i === 0) + '">' + k[1] + '</button>'; }).join('') + '</div>' +
      '<textarea class="g-ta" data-in="mt" rows="2" maxlength="160" placeholder="例如：大家都叫顧聞舟「隊長」"></textarea>' +
      '<div class="g-row2"><button type="button" class="g-btn" data-sx="ai">從最近聊天整理</button><button type="button" class="g-btn p" data-sx="add">加入</button></div></div>', '群組記憶', function (k, b) {
      if (g()?.id!==room) return;
      var all = (st(g()).groupMemory || []).slice(), id = b.getAttribute('data-id'), i = all.findIndex(function (x) { return x.id === id; });
      if (k === 'kf') { memory(b.getAttribute('data-v')); return; }
      if (k === 'share') { G.saveSettings({ sharedMemory: st(g()).sharedMemory === false }).then(function () { memory(kf); }); return; }
      if (k === 'nk') { G.$$('[data-sx="nk"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); return; }
      if (k === 'add' && all.length >= 200) { G.toast('群組記憶已滿，請先整理記憶'); return; }
      if (k === 'add') { var t = (($('[data-in="mt"]') || {}).value || '').trim(); if (!t) { G.toast('寫一下內容'); return; } var nk = (document.querySelector('[data-sx="nk"][aria-pressed="true"]') || {}).getAttribute ? document.querySelector('[data-sx="nk"][aria-pressed="true"]').getAttribute('data-v') : 'shared'; all.push({ id: 'gm' + Date.now().toString(36), kind: nk, text: t, at: Date.now(), src: 'user' }); G.saveSettings({ groupMemory: all }).then(function () { memory(kf); }); return; }
      if (k === 'rm' && i >= 0) { all.splice(i, 1); G.saveSettings({ groupMemory: all }).then(function () { memory(kf); }); return; }
      if (k === 'accept-memory' && i >= 0) {
        const item=all[i], current=g();
        if (item.src!=='ai'||item.archived||item.private||item.deleted||item.confirmed||!list.some(x=>x.id===id&&x.text===item.text)) return;
        all[i]={...item,confirmed:true,pending:false};
        b.disabled=true;
        G.saveSettings({groupMemory:all},null,current).then(function () {
          if (g()?.id===current.id) memory(kf);
        },function () { b.disabled=false; G.toast('確認失敗，請稍後重試'); });
        return;
      }
      if (k === 'arc' && i >= 0) { all[i] = Object.assign({}, all[i], { archived: !all[i].archived }); G.saveSettings({ groupMemory: all }).then(function () { memory(kf); }); return; }
      if (k === 'ai') { distill(); }
    });
  }
  const distilling=new Set();
  async function distill() {
    if (S.mock) { G.toast('整理群組記憶要用 AI，先到「我的 → 連線與服務 → AI 設定」設定'); return; }
    const c=g();
    if (!c || distilling.has(c.id)) return;
    let audience=c;
    if(st(c).joinedAt){
      try{audience=(await G.groupTurns()).sharedHistory(c,c.members);}
      catch{G.toast('暫時無法核對群組成員，請重試');return;}
      if(g()!==c||distilling.has(c.id))return;
    }
    const entries=st(c).groupMemory||[], revision=JSON.stringify(entries), seal=st(audience).sealAt;
    const scope=JSON.stringify([c.members,st(c).joinedAt,st(c).sealAt]);
    if (entries.length>=200) { G.toast('群組記憶已滿，請先整理記憶'); return; }
    const eligible=m=>(m.kind==='text'||m.kind==='voice') && !m.deletedAt && !m.meta?.recalled &&
      !m.meta?.visit && !m.meta?.noMem && !m.meta?.error && (!seal || m.createdAt>seal);
    const source=S.msgs.filter(eligible).slice(-70);
    const original=new Map(source.map(m=>[m.id,m.content]));
    const lines=source.map(m=>(m.sender==='user'?'群主':G.realName(m.sender))+'：'+String(m.content).slice(0,160)).join('\n');
    if (!lines) { G.toast('還沒有可以整理的聊天'); return; }
    G.toast('整理中…');
    distilling.add(c.id);
    var have = (st(audience).groupMemory||[]).filter(x=>x && !x.pending && !x.private && !x.archived && !x.deleted &&
      ((!x.mid && x.src!=='message') || original.has(x.mid))).map(x=>x.text).slice(-40).join('\n');
    return G.api('/api/ai/design', { body: { system: '你是群組記憶整理員。從群組聊天紀錄找出值得這個群長期記住的事，分類：shared（共同經歷）、slang（群內用語、梗、暱稱）、consensus（群組共識、共同決定）、relation（成員之間的關係變化）、knowledge（成員分享的資訊）、milestone（群組大事）。只記確實發生、被說出來的事，不要推測心理或貼標籤；一條一句、繁體中文、40 字內；最多 6 條；已經記過的不要重複。只輸出 JSON 陣列：[{"kind":"shared","text":"..."}]', prompt: '群組：「' + (c.title || '') + '」\n已經記住的：\n' + (have || '（無）') + '\n\n最近的聊天：\n' + lines.slice(-3600), maxTokens: 900 } }).then(function (r) {
      if (g()?.id!==c.id) return;
      if (revision!==JSON.stringify(st(g()).groupMemory||[]) || scope!==JSON.stringify([g().members,st(g()).joinedAt,st(g()).sealAt]) ||
          S.msgs.filter(m=>eligible(m)&&original.has(m.id)&&original.get(m.id)===m.content).length!==original.size) {
        G.toast('聊天或群組記憶已變更，請重新整理'); return;
      }
      var t = String(r && r.text || ''), a = t.indexOf('['), b2 = t.lastIndexOf(']'), arr = [];
      try { arr = JSON.parse(t.slice(a, b2 + 1)); } catch (e) { arr = []; }
      var all = (st(g()).groupMemory || []).slice(), added = 0, kinds = MEMK.map(function (x) { return x[0]; });
      const key=t=>t.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
      const known=new Set(all.map(y=>key(String(y.text||''))));
      for (const x of (Array.isArray(arr) ? arr : []).slice(0, 6)) {
        if (all.length>=200) break;
        if (typeof x?.text!=='string' || kinds.indexOf(x.kind)<1) continue;
        const text=Array.from(x.text.trim()).slice(0,160).join('');
        if (!text || known.has(key(text))) continue;
        known.add(key(text));
        all.push({ id:'gm'+Date.now().toString(36)+added, kind:x.kind, text, at:Date.now(), src:'ai', pending:true });
        added++;
      }
      if (!added) { G.toast('這次沒有新的群組記憶'); return; }
      const current=g();
      return G.saveSettings({ groupMemory: all },null,current).then(function () {
        if (g()?.id!==c.id) return;
        G.toast('已整理 ' + added + ' 條，確認內容後才會共享'); memory();
      });
    }).catch(function () { if(g()?.id===c.id)G.toast('整理失敗，請稍後重試'); })
      .finally(function () { distilling.delete(c.id); });
  }
  // 成員能不能說話：正常／被 @ 才說（settings.quietMembers）／禁言（settings.muted）
  var VOICE = { on: ['正常', '照群的發言模式，想說就說'], call: ['被 @ 才說', '平常安靜聽著，被 @ 到才開口'], mute: ['禁言', '暫時不能說話，被 @ 也不會回'] };
  G.voiceOf = function (s, id) { return (s.muted || []).indexOf(id) >= 0 ? 'mute' : (s.quietMembers || []).indexOf(id) >= 0 ? 'call' : 'on'; };
  // 成員
  function members() {
    var c = g(), s = st(c);
    G.sheet(G.sheetHead('群聊成員', (c.members.length + 1) + ' 位 · 點一下設定群暱稱、頭銜、管理員') + '<div class="g-sbody"><div class="g-mlist">' +
      '<button type="button" class="g-mrow" data-sx="me">' + G.av({ name: s.myNick || '我' }, 42) + '<span class="t"><b>' + esc(s.myNick || '我') + '</b><small>群主 · 你</small></span><i class="g-role own">群主</i></button>' +
      c.members.map(function (id) { var ch = S.byId[id], ro = (s.roles || {})[id] === 'admin', mu = G.voiceOf(s, id) !== 'on', tt = (s.titles || {})[id]; return '<button type="button" class="g-mrow" data-sx="m" data-id="' + esc(id) + '">' + G.av(ch, 42) + '<span class="t"><b>' + esc(G.nameOf(id)) + '</b><small>' + esc((ch ? ch.name : '') + (tt ? ' · 頭銜「' + tt + '」' : '')) + '</small></span>' + (ro ? '<i class="g-role">管理員</i>' : '') + (mu ? '<i class="g-role mu">' + VOICE[G.voiceOf(s, id)][0] + '</i>' : '') + '</button>'; }).join('') +
      '</div><button type="button" class="g-btn p g-wide" data-sx="add">' + ico(I.plus) + ' 邀請更多角色</button></div>', '成員', function (k, b) {
      if (k === 'm') G.memberSheet(b.getAttribute('data-id'));
      if (k === 'me') myNick();
      if (k === 'add') addMembers();
    });
  }
  G.memberSheet = function (id) {
    var c = g(), s = st(c), ch = S.byId[id]; if (!ch) return;
    var ro = (s.roles || {})[id] === 'admin', vo = G.voiceOf(s, id);
    G.sheet('<div class="g-mhero">' + G.av(ch, 72) + '<b>' + esc(ch.name) + '</b><small>' + esc((ch.data && (ch.data.occupation || '')) || 'AI 角色') + '</small></div>' + G.sheetHead('成員設定') +
      '<div class="g-sbody"><label class="g-fld"><span>群暱稱<em>在這個群裡的名字</em></span><input class="g-inp" type="text" data-in="nk" maxlength="12" value="' + esc((s.nicknames || {})[id] || '') + '" placeholder="' + esc(ch.name) + '"></label>' +
      '<label class="g-fld"><span>頭銜<em>顯示在名字旁邊</em></span><input class="g-inp" type="text" data-in="tt" maxlength="8" value="' + esc((s.titles || {})[id] || '') + '" placeholder="例如：氣氛組、隊長"></label>' +
      '<button type="button" class="g-irow sw" data-sx="admin" role="switch" aria-checked="' + ro + '"><span class="t"><b>設為管理員</b><small>TA 會知道自己是管理員，說話時會照顧群裡秩序</small></span><i class="g-swi"></i></button>' +
      '<div class="g-fld"><span>發言</span><div class="g-seg3" role="group" aria-label="發言">' + Object.keys(VOICE).map(function (k) { return '<button type="button" data-sx="voice" data-v="' + k + '" aria-pressed="' + (k === vo) + '">' + VOICE[k][0] + '</button>'; }).join('') + '</div><p class="g-note" data-voice>' + VOICE[vo][1] + '</p></div>' +
      '<div class="g-row2"><button type="button" class="g-btn bad" data-sx="kick">移出群組</button><button type="button" class="g-btn p" data-sx="save">儲存</button></div></div>', '成員設定', function (k, b) {
      var s2 = st(g());
      if (k === 'voice') { b.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $('[data-voice]').textContent = VOICE[b.getAttribute('data-v')][1]; return; }
      if (k === 'admin') { b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')); return; }
      if (k === 'save') {
        var nks = Object.assign({}, s2.nicknames || {}), tts = Object.assign({}, s2.titles || {}), roles = Object.assign({}, s2.roles || {}), rest = function (x) { return x !== id; }, muted = (s2.muted || []).filter(rest), calm = (s2.quietMembers || []).filter(rest);
        var nk = (($('[data-in="nk"]') || {}).value || '').trim(), tt = (($('[data-in="tt"]') || {}).value || '').trim();
        if (nk) nks[id] = nk; else delete nks[id];
        if (tt) tts[id] = tt; else delete tts[id];
        if (document.querySelector('[data-sx="admin"]').getAttribute('aria-checked') === 'true') roles[id] = 'admin'; else delete roles[id];
        var pick = document.querySelector('[data-sx="voice"][aria-pressed="true"]').getAttribute('data-v');
        if (pick === 'mute') muted.push(id);
        if (pick === 'call') calm.push(id);
        G.closeSheet();
        save({ nicknames: nks, titles: tts, roles: roles, muted: muted, quietMembers: calm }, '已更新 ' + ch.name).then(function () { if (S.view === 'room') G.repaintMsgs(); });
      }
      if (k === 'kick') {
        if (g().members.length <= 2) { G.toast('群組至少要 2 位角色'); return; }
        G.closeSheet();
        var left = g().members.filter(function (x) { return x !== id; });
        updateMembers(g(),left,ch.name+' 已移出群組');
      }
    });
  };
  async function updateMembers(room,members,success){
    const here=()=>g()?.id===room.id&&S.view!=='retired';
    try{
      G.toast(WarmthI18n.t('group.new.updating'));
      await G.saveSettings({}, {members},room);
      if(here()){G.toast(success);keepRender();}
    }catch(err){
      if(!here())return;
      G.toast(err.status===409?WarmthI18n.t('group.new.stale'):WarmthI18n.t('group.new.unconfirmed'));
      try{await G.loadAll();if(here())keepRender();}catch{}
    }
  }
  function addMembers() {
    var c = g(), rest = S.chars.filter(function (x) { return c.members.indexOf(x.id) < 0; }), pick = [];
    G.sheet(G.sheetHead('邀請角色', rest.length ? '選幾位加進來' : WarmthI18n.t('group.new.none')) + '<div class="g-sbody"><p class="g-note">'+esc(WarmthI18n.t('group.new.history'))+'</p><div class="g-plist">' + rest.map(function (x) { return '<button type="button" class="g-prow" data-sx="p" data-id="' + esc(x.id) + '" aria-pressed="false"><i class="ck">' + ico('M5 12.5l4.5 4.5L19 7.5') + '</i>' + G.av(x, 40) + '<span><b>' + esc(x.name) + '</b></span></button>'; }).join('') + '</div><button type="button" class="g-btn p g-wide" data-sx="ok"' + (rest.length ? '' : ' disabled') + '>邀請</button></div>', '邀請角色', function (k, b) {
      if (k === 'p') { var id = b.getAttribute('data-id'), i = pick.indexOf(id); if (i >= 0) pick.splice(i, 1); else pick.push(id); b.setAttribute('aria-pressed', String(i < 0)); return; }
      if (k === 'ok') {
        if (!pick.length) { G.toast('選一位以上'); return; }
        if (c.members.length + pick.length > 12) { G.toast('群組最多 12 位角色'); return; }
        G.closeSheet();
        updateMembers(c,c.members.concat(pick),'已邀請 '+pick.map(G.realName).join('、'));
      }
    });
  }
  function myNick() { textSheet('我的群暱稱', 'TA 們在這個群裡會這樣叫你', st(g()).myNick || '', 12, 1, function (v) { save({ myNick: v }, '已更新群暱稱'); }); }
  function look() {
    var s = st(g()), a = s.avatar || null, mode = a && a.image ? 'image' : a && a.emoji ? 'emoji' : 'mosaic';
    G.sheet(G.sheetHead('群頭像與封面') + '<div class="g-sbody"><div class="g-sec">群頭像</div><div class="g-seg3" data-wk-capsule="g-am">' + [['mosaic', '成員拼圖'], ['emoji', '圖示'], ['image', '上傳圖片']].map(function (x) { return '<button type="button" data-sx="am" data-v="' + x[0] + '" aria-pressed="' + (mode === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="g-emos" data-box="emo"' + (mode === 'emoji' ? '' : ' hidden') + '>' + G.EMO.map(function (e) { return '<button type="button" data-sx="em" data-v="' + e + '" aria-pressed="' + (a && a.emoji === e) + '">' + e + '</button>'; }).join('') + '</div>' +
      '<label class="g-upl"' + (mode === 'image' ? '' : ' hidden') + ' data-box="img"><input type="file" accept="image/*" data-in="av-file" hidden><span>選擇頭像圖片</span></label>' +
      '<div class="g-sec">群封面</div><div class="g-seg3" data-wk-capsule="g-cv">' + [['grad', '主題漸層'], ['image', '上傳圖片']].map(function (x) { return '<button type="button" data-sx="cv" data-v="' + x[0] + '" aria-pressed="' + ((s.cover && s.cover.image ? 'image' : 'grad') === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div><label class="g-upl" data-box="cimg"' + (s.cover && s.cover.image ? '' : ' hidden') + '><input type="file" accept="image/*" data-in="cv-file" hidden><span>選擇封面圖片</span></label></div>', '群頭像與封面', function (k, b) {
      var v = b.getAttribute('data-v');
      if (k === 'am') { G.$$('[data-sx="am"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $('[data-box="emo"]').hidden = v !== 'emoji'; $('[data-box="img"]').hidden = v !== 'image'; if (v === 'mosaic') save({ avatar: null }, '改成成員拼圖'); return; }
      if (k === 'em') { save({ avatar: { emoji: v } }, '已更新群頭像').then(look); return; }
      if (k === 'cv') { G.$$('[data-sx="cv"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $('[data-box="cimg"]').hidden = v !== 'image'; if (v === 'grad') save({ cover: null }, '改成主題漸層'); }
    });
  }
  function introTags() {
    var s = st(g());
    G.sheet(G.sheetHead('群簡介與標籤') + '<div class="g-sbody"><label class="g-fld"><span>群簡介</span><textarea class="g-ta" data-in="in" rows="3" maxlength="160" data-first>' + esc(s.intro || '') + '</textarea></label><label class="g-fld"><span>標籤<em>用空格分開，最多 8 個</em></span><input class="g-inp" type="text" data-in="tg" maxlength="80" value="' + esc((s.tags || []).join(' ')) + '" placeholder="例如：音樂 深夜 電影"></label><div class="g-row2"><button type="button" class="g-btn" data-sx="close">取消</button><button type="button" class="g-btn p" data-sx="ok">儲存</button></div></div>', '群簡介', function (k) {
      if (k !== 'ok') return; var it = (($('[data-in="in"]') || {}).value || '').trim(), tg = (($('[data-in="tg"]') || {}).value || '').split(/[\s,，#]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8);
      G.closeSheet(); save({ intro: it, tags: tg }, '已更新');
    });
  }
  function invite() {
    var c = g(), t = G.tint(c);
    G.sheet(G.sheetHead('群號與邀請') + '<div class="g-sbody"><div class="g-invite" style="--ga:' + t.a + ';--gb:' + t.b + '">' + G.gIcon(c, 64) + '<b>' + esc(c.title || '群組') + '</b><span class="mono">No. ' + esc(G.groupNo(c)) + '</span><small>' + esc(G.typeOf(c).zh) + ' · ' + (c.members.length + 1) + ' 位成員</small></div>' +
      '<p class="g-note">邀請真人好友（二維碼、邀請連結）需要雲端多人功能，目前還沒有開放；群號是這個群的唯一編號。要加 AI 角色，請用「邀請成員」。</p><div class="g-row2"><button type="button" class="g-btn" data-sx="cp">複製群號</button><button type="button" class="g-btn p" data-sx="add">邀請角色</button></div></div>', '群號', function (k) {
      if (k === 'cp') G.copy(G.groupNo(c)); if (k === 'add') addMembers();
    });
  }
  function tones() {
    var cur = st(g()).tone || '';
    G.sheet(G.sheetHead('專屬提示音', '群裡有新訊息時（開著群聊、沒有免打擾）') + '<div class="g-sbody"><div class="g-radios">' + TONES.map(function (x) { return '<button type="button" class="g-radio" data-sx="t" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '"><i></i><b>' + x[1] + '</b></button>'; }).join('') + '</div></div>', '提示音', function (k, b) {
      if (k !== 't') return; var v = b.getAttribute('data-v'); G.$$('[data-sx="t"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); G.tone(v); save({ tone: v }, '');
    });
  }
  function aiSet() {
    var s = st(g()), act = s.activity || { enabled: false, time: '20:30' }, md = s.speakMode || 'natural', ctx = Number(s.contextSize) || 40, style = s.mode || 'chat';
    const order=['parallel','chain'].includes(s.speakerOrder)?s.speakerOrder:'shared';
    const chip=(key,id,text,current)=>'<button type="button" class="g-chip" data-sx="'+key+'" data-v="'+id+'" aria-pressed="'+(id===current)+'">'+text+'</button>';
    const scheduling=S.ownModel ?
      '<div class="g-chips">'+chip('order','shared','一次回覆',order)+chip('order','parallel','各自回覆',order)+chip('order','chain','依序接話',order)+'</div>'+
      '<div class="g-limit"'+(order==='parallel'?'':' hidden')+'><div class="g-sec">同時回覆上限</div><div class="g-chips">'+[2,3].map(n=>chip('limit',n,n+' 位',s.parallelism===3?3:2)).join('')+'</div></div>'+
      '<p class="g-note">「各自回覆」只讀本人的設定。「依序接話」還會讀前一位的發言。兩者會向自接 API 為每位發言者各送一次請求，每輪最多 5 位，費用依供應商計算。群組活動沿用單次請求。</p>' :
      '<p class="g-note">目前使用單次請求。改用自接 API 後，可選擇各自回覆或依序接話，每位成員分開計算用量。</p>';
    G.sheet(G.sheetHead('AI 成員設定', '決定 TA 們在群裡怎麼說話') + '<div class="g-sbody"><div class="g-sec">發言模式</div><div class="g-radios">' + G.MODES.map(function (x) { return '<button type="button" class="g-radio" data-sx="md" data-v="' + x.id + '" aria-pressed="' + (md === x.id) + '"><i></i><b>' + x.zh + '</b><small>' + x.d + '</small></button>'; }).join('') + '</div>' +
      '<div class="g-sec">多人生成方式</div>'+scheduling+
      '<div class="g-sec">回覆長短</div><div class="g-chips">' + [['chat', '閒聊'], ['face', '面對面'], ['novel', '小說'], ['long', '長篇']].map(function (x) { return '<button type="button" class="g-chip" data-sx="sty" data-v="' + x[0] + '" aria-pressed="' + (style === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="g-sec">記得多少對話</div><div class="g-chips">' + [20, 40, 60, 80].map(function (n) { return '<button type="button" class="g-chip" data-sx="ctx" data-v="' + n + '" aria-pressed="' + (ctx === n) + '">' + n + ' 則</button>'; }).join('') + '</div>' +
      '<label class="g-fld"><span>世界觀與場景<em>劇情模式會照這個演出</em></span><textarea class="g-ta" data-in="wd" rows="3" maxlength="600">' + esc(s.world || '') + '</textarea></label>' +
      '<button type="button" class="g-irow sw" data-sx="act" role="switch" aria-checked="' + !!act.enabled + '"><span class="t"><b>定時群組活動</b><small>每天到了時間，打開群聊時大家會開啟一個話題</small></span><i class="g-swi"></i></button>' +
      '<label class="g-fld"><span>活動時間</span><input class="g-inp" type="time" data-in="at" value="' + esc(act.time || '20:30') + '"></label>' +
      '<div class="g-row2"><button type="button" class="g-btn" data-sx="close">取消</button><button type="button" class="g-btn p" data-sx="ok">儲存</button></div></div>', 'AI 成員設定', function (k, b) {
      if(k==='order')$('.g-limit').hidden=b.dataset.v!=='parallel';
      if (k === 'md' || k === 'sty' || k === 'ctx' || k==='order' || k==='limit') { G.$$('[data-sx="' + k + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); return; }
      if (k === 'act') { b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')); return; }
      if (k === 'ok') {
        var pick = function (n) { var el = document.querySelector('[data-sx="' + n + '"][aria-pressed="true"]'); return el ? el.getAttribute('data-v') : null; };
        var on = document.querySelector('[data-sx="act"]').getAttribute('aria-checked') === 'true', tm = ($('[data-in="at"]') || {}).value || '20:30';
        var patch = { speakMode: pick('md') || md, mode: pick('sty') || style, contextSize: +(pick('ctx') || ctx), world: (($('[data-in="wd"]') || {}).value || '').trim(), activity: Object.assign({}, act, { enabled: on, time: tm }) };
        if(S.ownModel){patch.speakerOrder=pick('order')||'shared';patch.parallelism=Number(pick('limit'))===3?3:2;}
        G.closeSheet(); save(patch, '已更新 AI 成員設定');
      }
    });
  }
  var PERMS = [
    ['send', '傳送訊息', '✓', '✓', '✓'], ['invite', '邀請成員', '✓', '✓', 'cfg'], ['announce', '發布群公告', '✓', '✓', '—'], ['editInfo', '修改群資料', '✓', 'cfg', '—'],
    ['files', '管理群文件', '✓', '✓', 'cfg'], ['mute', '禁言與移除成員', '✓', '✓', '—'], ['aiRules', '修改 AI 發言規則', '✓', 'cfg', '—'], ['transfer', '轉讓及解散群組', '✓', '—', '—']
  ];
  function perms() {
    var p = st(g()).perms || {};
    var cell = function (v, key, who) { if (v !== 'cfg') return '<td>' + (v === '✓' ? '<i class="ok">✓</i>' : '<i class="no">—</i>') + '</td>'; var on = !!p[key + '_' + who]; return '<td><button type="button" class="g-cfg" data-sx="cfg" data-k="' + key + '_' + who + '" aria-pressed="' + on + '">' + (on ? '允許' : '不允許') + '</button></td>'; };
    G.sheet(G.sheetHead('群組權限', '「可設定」的項目可以自己決定') + '<div class="g-sbody"><table class="g-perm"><thead><tr><th>權限</th><th>群主</th><th>管理員</th><th>成員</th></tr></thead><tbody>' +
      PERMS.map(function (r) { return '<tr><th>' + r[1] + '</th>' + cell(r[2], r[0], 'owner') + cell(r[3], r[0], 'admin') + cell(r[4], r[0], 'member') + '</tr>'; }).join('') + '</tbody></table>' +
      '<p class="g-note">目前群裡只有你一位真人，你是群主。管理員身分會讓那位角色在群裡更照顧秩序；真人成員的權限要等雲端多人功能開放後才會用到。</p></div>', '群組權限', function (k, b) {
      if (k !== 'cfg') return; var key = b.getAttribute('data-k'), np = Object.assign({}, st(g()).perms || {}); np[key] = !np[key];
      G.saveSettings({ perms: np }).then(perms);
    });
  }
  function privacy() {
    var cur = st(g()).privacy || 'private';
    G.sheet(G.sheetHead('入群審核') + '<div class="g-sbody"><div class="g-radios">' + G.PRIVACY.map(function (x) { return '<button type="button" class="g-radio" data-sx="p" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '"><i></i><b>' + x[1] + '</b><small>' + x[2] + '</small></button>'; }).join('') + '</div><p class="g-note">真人加入（申請、搜尋）需要雲端多人功能，目前還沒開放；設定會先保存。</p></div>', '入群審核', function (k, b) {
      if (k !== 'p') return; G.$$('[data-sx="p"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); save({ privacy: b.getAttribute('data-v') }, '已更新');
    });
  }
  function confirmSheet(title, sub, label, cb) { G.sheet(G.sheetHead(title, sub) + '<div class="g-sbody"><div class="g-row2"><button type="button" class="g-btn" data-sx="close" data-first>取消</button><button type="button" class="g-btn bad" data-sx="ok">' + label + '</button></div></div>', title, function (k) { if (k === 'ok') { G.closeSheet(); cb(); } }); }

  G.onClick = function (a, b) {
    if (a === 'info') { S.view = 'info'; G.render(); var sc = $('.g-scroll'); if (sc) sc.scrollTop = 0; return true; }
    if (a === 'i-back') { S.view = 'room'; G.render(); return true; }
    if (a === 'ann') { var t = $('#gtools'); if (t) t.hidden = true; announcements(); return true; }
    if (a === 'pins') { pins(); return true; }
    if (a === 'mem') { var t2 = $('#gtools'); if (t2) t2.hidden = true; memory(); return true; }
    if (a === 'who') { G.memberSheet(b.getAttribute('data-id')); return true; }
    if (!/^i-/.test(a)) return false;
    var c = g();
    if (a === 'i-name') textSheet('群聊名稱', '可以用 Emoji 和特殊符號', c.title, 24, 1, function (v) { if (!v) return; var old = c.title; save({}, '已改名', { title: v }).then(function () { G.addHistory('群名從「' + old + '」改成「' + v + '」'); }); });
    else if (a === 'i-look') look();
    else if (a === 'i-intro') introTags();
    else if (a === 'i-ties') G.editTies();
    else if (a === 'i-rules') textSheet('群規', '所有成員都會遵守', st(c).rules, 300, 4, function (v) { save({ rules: v }, '已更新群規'); });
    else if (a === 'i-invite') invite();
    else if (a === 'i-album') album();
    else if (a === 'i-files') files();
    else if (a === 'i-acts') acts();
    else if (a === 'i-mynick' || a === 'i-me') myNick();
    else if (a === 'i-theme') save({ theme: b.getAttribute('data-v'), themeOwn: true }, '');
    else if (a === 'i-theme-own') { if ((b.getAttribute('data-v') === '1') !== G.owns(c)) save({ themeOwn: b.getAttribute('data-v') === '1' }, ''); }
    else if (a === 'i-dnd') save({ dnd: !st(c).dnd }, st(c).dnd ? '已取消免打擾' : '已開啟免打擾');
    else if (a === 'i-top') save({}, c.pinned ? '已取消置頂' : '已置頂', { pinned: !c.pinned });
    else if (a === 'i-typing') save({ typing: st(c).typing === 'whole' ? 'char' : 'whole' }, st(c).typing === 'whole' ? 'TA 們的字會一個一個出來' : '改成一次整句出現');
    else if (a === 'i-tone') tones();
    else if (a === 'i-ai') aiSet();
    else if (a === 'i-perm') perms();
    else if (a === 'i-priv') privacy();
    else if (a === 'i-members') members();
    else if (a === 'i-add') addMembers();
    else if (a === 'i-clear') confirmSheet('清空聊天紀錄？', '群組設定、公告與群組記憶會保留', '清空', function () { G.api('/api/conversations/' + encodeURIComponent(c.id) + '/clear', { body: {} }).then(function () { S.msgs = []; G.toast('已清空'); }, function (e) { G.toast(e.message); }); });
    else if (a === 'i-del') confirmSheet('解散「' + (c.title || '群組') + '」？', '聊天紀錄會一起刪掉，不能復原', '解散', function () { G.api('/api/conversations/' + encodeURIComponent(c.id), { method: 'DELETE' }).then(function () { S.conv = null; S.view = 'list'; return G.loadAll().then(G.render); }, function (e) { G.toast(e.message); }); });
    return true;
  };
  document.addEventListener('change', function (e) {
    var t = e.target, f = t.files && t.files[0]; if (!f) return;
    if (t.matches('[data-in="al-file"]')) { G.toast('上傳中…'); G.uploadImage(f).then(function (u) { var al = (st(g()).album || []).slice(); al.push({ url: u, at: Date.now(), by: 'user' }); return G.saveSettings({ album: al.slice(-300) }); }).then(function () { G.toast('已加入相冊'); album(); }, function (er) { G.toast(er.message); }); }
    if (t.matches('[data-in="fi-file"]')) { if (f.size > 10 * 1024 * 1024) { G.toast('請選 10MB 以內的文件'); return; } fPut({ id: 'f' + Date.now().toString(36), gid: g().id, name: f.name, size: f.size, type: f.type, at: Date.now(), blob: f }).then(function () { G.toast('已加入群文件'); files(); }, function () { G.toast('存不了，這台裝置的空間可能不夠'); }); }
    if (t.matches('[data-in="av-file"]')) { G.toast('上傳中…'); G.uploadImage(f).then(function (u) { return save({ avatar: { image: u } }, '已更新群頭像'); }, function (er) { G.toast(er.message); }); }
    if (t.matches('[data-in="cv-file"]')) { G.toast('上傳中…'); G.uploadImage(f).then(function (u) { return save({ cover: { image: u } }, '已更新群封面'); }, function (er) { G.toast(er.message); }); }
  });
})();
