/* 餘溫・記憶館 MEMORY ARCHIVE
 * 一座可以自由探索的私人記憶美術館：3D 記憶核心、記憶展廳、你眼中的我、記憶星圖、時光切片、觀察手記、記憶管理。
 * 資料全部來自後端現成的記憶（/api/characters/:id/memories?all=1 等），不另外造假資料。
 * 推測（從對話記下）與你親自確認（你寫下／更正）的記憶分開標示。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var root = document.getElementById('mroot');
  var view = document.getElementById('mview');
  var sheetWrap = document.getElementById('msheet');
  var toastEl = document.getElementById('mtoast');
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var S = {
    chars: [], cid: null, ch: null, view: 'core', back: [],
    resident: [], list: [], active: [], archived: [], pending: [], history: [],
    rules: [], unresolved: [], thread: null, facts: [], rel: null, conv: null,
    filter: 'all', mat: null, q: '', page: 0, starPage: 0, sort: 'time', tl: 'month', tlSel: null, loading: true, mock: false
  };

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(path, opts) { return W.api(path, opts); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtD(t) { var d = new Date(t); return pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function fmtFull(t) { var d = new Date(t); return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function ago(t) { var s = (Date.now() - t) / 1000; if (s < 60) return '剛剛'; if (s < 3600) return Math.floor(s / 60) + ' 分鐘前'; if (s < 86400) return Math.floor(s / 3600) + ' 小時前'; if (s < 86400 * 30) return Math.floor(s / 86400) + ' 天前'; return fmtD(t); }
  var toast = window.WOS.ui.notice(toastEl, 2400);
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function svg(d, extra) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>'; }

  var KIND = { event: '事件', fact: '事實', preference: '偏好', promise: '約定', milestone: '里程碑' };
  var KIND_EN = { event: 'EVENT', fact: 'FACT', preference: 'PREFERENCE', promise: 'PROMISE', milestone: 'MILESTONE' };
  var MAT = {
    crystal: { zh: '光學水晶', en: 'CRYSTAL', note: '事實記憶' },
    amber: { zh: '植物琥珀', en: 'AMBER', note: '你收藏的記憶' },
    iris: { zh: '虹彩玻璃', en: 'IRIDESCENT', note: '創作記憶' },
    fog: { zh: '霧面玻璃', en: 'FROSTED', note: '模糊、還沒確認的記憶' },
    film: { zh: '透明膠卷', en: 'FILM', note: '里程碑與舊時光' },
    obsidian: { zh: '黑曜石', en: 'OBSIDIAN', note: '已封存的記憶' }
  };
  var CREATE_RE = /(創作|寫作|寫了|在寫|畫畫|畫了|作品|靈感|作曲|寫歌|設計|拍照|攝影|小說|劇本|手作|做了一個|構想|點子)/;
  var INTEREST_RE = /(喜歡|愛聽|愛看|音樂|歌|遊戲|電影|動畫|漫畫|書|小說|運動|跑步|旅行|咖啡|茶|貓|狗|追劇|演唱會)/;
  var CATS = [
    { k: 'core', zh: '核心記憶', c: '#E8D1A4', note: '你親自確認、或很重要的事' },
    { k: 'interest', zh: '興趣', c: '#91B1E6' },
    { k: 'create', zh: '創作', c: '#D5A6DA' },
    { k: 'daily', zh: '日常', c: '#B1D3CD' },
    { k: 'talk', zh: '對話', c: '#A1BFDF' },
    { k: 'pref', zh: '偏好', c: '#E0ADB9' }
  ];
  var CAT = {}; CATS.forEach(function (c) { CAT[c.k] = c; });

  function status(m) {
    if (!m.retracted) return 'active';
    if (m.supersededBy) return 'history';
    if (m.state === '待你同意') return 'pending';
    return 'archived';
  }
  function material(m) {
    var st = status(m);
    if (st === 'archived') return 'obsidian';
    if (st === 'pending') return 'fog';
    if (m.pinned) return 'amber';
    if (CREATE_RE.test(m.content)) return 'iris';
    if (m.kind === 'milestone' || Date.now() - m.createdAt > 45 * 864e5) return 'film';
    if (m.importance <= 2 && m.source !== 'user') return 'fog';
    return 'crystal';
  }
  function category(m) {
    if (m.pinned || m.importance >= 5 || m.kind === 'milestone' || (m.source === 'user' && m.importance >= 4 && m.kind === 'fact')) return 'core';
    if (CREATE_RE.test(m.content)) return 'create';
    if (m.kind === 'preference') return INTEREST_RE.test(m.content) ? 'interest' : 'pref';
    if (INTEREST_RE.test(m.content)) return 'interest';
    if (/說：「|說「|聊到|問我|跟我說/.test(m.content)) return 'talk';
    return 'daily';
  }
  function confirmed(m) { return m.source === 'user' || m.source === 'import'; }
  function srcTag(m) {
    var st = status(m);
    if (st === 'pending') return '<span class="mm-tag wait">待你同意</span>';
    if (st === 'archived') return '<span class="mm-tag arch">已封存</span>';
    if (m.source === 'user') return '<span class="mm-tag ok">你親自確認</span>';
    if (m.source === 'import') return '<span class="mm-tag ok">匯入</span>';
    if (m.source === 'call') return '<span class="mm-tag guess">從通話記下</span>';
    return '<span class="mm-tag guess">從對話記下</span>';
  }
  // TA 自己寫進來、你還沒看過的
  function unread(m) { return m.reviewed === 0 && status(m) === 'active'; }
  function revTag(m) { return unread(m) ? '<span class="mm-tag rev">待審核</span>' : ''; }
  // 誰看得到這一條。指定的角色被刪掉就不算在內
  // Keep the same name labels across the picker, grant list and copy dialog.
  // The identifier, never the label, is used for the actual operation.
  var recipientLabels = new WeakMap();
  function recipientName(c) {
    if (!recipientLabels.has(S.chars)) {
      var groups = new Map(), labels = new Map();
      S.chars.forEach(function (row) {
        var key = (row.name || '').trim().normalize('NFKC');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      });
      groups.forEach(function (group) {
        group.forEach(function (row,i) {
          var label = group.length > 1 ? '（同名 ' + (i+1) + '/' + group.length + '）' : '';
          labels.set(row.id, label + (row.roleStamp?.revision ? '（已重建）' : ''));
        });
      });
      recipientLabels.set(S.chars, labels);
    }
    return c.name + (recipientLabels.get(S.chars).get(c.id) || '');
  }
  function scopeNames(m) { return liveRecipients(m).map(function (id) { return S.chars.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean).map(function (c) { return recipientName(c); }); }
  function scopeText(m) {
    var me = S.ch ? recipientName(S.ch) : 'TA';
    if (m.scope === 'me') return '只有你看得到';
    if (m.scope === 'all') return '所有角色都知道';
    if (m.scope === 'some') { var n = scopeNames(m); return n.length ? me + '、' + n.slice(0, 2).join('、') + (n.length > 2 ? ' 等 ' + (n.length + 1) + ' 位' : '') : '只有 ' + me; }
    return '只有 ' + me;
  }
  function scopeTag(m) { return m.scope && status(m) !== 'history' ? '<span class="mm-tag scp">' + (m.scope === 'me' ? svg('<path d="M4 4l16 16M9.5 6.3A9 9 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.6 3.2M6 8.2A15 15 0 0 0 3 12s3.5 6 9 6a9 9 0 0 0 3-.5"/>') : svg('<circle cx="9" cy="9" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5M16 6.2a3 3 0 0 1 0 5.6M18 14.5c1.7.7 2.7 2.3 3 4.5"/>')) + esc(scopeText(m)) + '</span>' : ''; }
  function resident(m) { return m.pinned && status(m) === 'active' && (S.resident || []).includes(m.id); }
  function kwTags(m, max) {
    var k = m.keys || []; if (!k.length) return '';
    return '<span class="mm-kws">' + k.slice(0, max || 8).map(function (t) { return '<i>#' + esc(t) + '</i>'; }).join('') + (max && k.length > max ? '<i>＋' + (k.length - max) + '</i>' : '') + '</span>';
  }
  // 記憶怎麼變的：corrected＝原本就記錯、changed＝以前是真的但現在不同了、user＝你在記憶館改的、update＝同一件事有了新進展
  var FIX = {
    corrected: { tag: '已更正', line: '記錯了，你更正過', fix: true },
    changed: { tag: '已更新', line: '情況變了，你說過現在不一樣', fix: true },
    restore: { tag: '已取回', line: '你從變化紀錄取回舊版', fix: true },
    user: { tag: '已更正', line: '你在記憶館親自改的', fix: true },
    update: { tag: '新進展', line: '同一件事有了新進展', fix: false },
    tidy: { tag: '整理過', line: '記憶整理時合進新的一條', fix: false }
  };
  // 過去式：TA 還記得，但知道這已經是以前的事（搬走了、換工作了、面試有結果了）
  function pastTag(m) { return m.resolved && status(m) === 'active' ? '<span class="mm-tag arch">過去式</span>' : ''; }
  function fixTag(m) { var k = S.fixedTo && S.fixedTo[m.id]; return k ? '<span class="mm-tag fix">' + FIX[k].tag + '</span>' : ''; }
  function dots(n) { var h = '<span class="mm-dots" aria-label="重要程度 ' + n + ' / 5">'; for (var i = 1; i <= 5; i++) h += '<i class="' + (i <= n ? 'on' : '') + '"></i>'; return h + '</span>'; }

  // ---------- 角色私人設定（記憶權限、保存期限） ----------
  function prefs() {
    var d = (S.ch && S.ch.data && S.ch.data.memoryPrefs) || {};
    return { longTerm: d.longTerm !== false, prefs: d.prefs !== false, share: d.share === true, sensitive: d.sensitive !== false, trace: d.trace !== false,
      recallMax: [1, 2, 3].includes(d.recallMax) ? d.recallMax : 0 };
  }
  var prefWrites = Promise.resolve(), prefPending = new WeakMap();
  function prefBusy(k) {
    return prefPending.get(S.ch)?.has(k) ? ' disabled aria-busy="true"' : '';
  }
  function setPref(k, v, label) {
    var character = S.ch, owner = S.owner;
    function current() {
      return character && S.ch === character && S.cid === character.id && !S.revoked &&
        owner === S.owner && owner === W.draftOwner() && W.isCurrentProfile?.() !== false;
    }
    if (!current() || prefBusy(k)) return;
    var stamp = character.roleStamp;
    if (!stamp) return toast('目前無法確認角色身分，請重新開啟記憶館。');
    // 以點選時看到的值比對。排隊期間的重新讀取不能授權覆蓋別處的新值。
    var previous = prefs()[k], pending = prefPending.get(character) || new Set();
    pending.add(k);
    prefPending.set(character, pending);
    view.querySelectorAll(k === 'recallMax' ? '[data-m="recall-max"]' : '[data-m="perm"][data-v="'+k+'"]')
      .forEach(function (button) { button.disabled = true; button.setAttribute('aria-busy','true'); });
    var operation = prefWrites.then(async function () {
      if (!current()) return;
      var data = character.data;
      var saved = await api('/api/characters/' + encodeURIComponent(character.id) + '/memory-preferences',
        { method:'PUT', body:{ owner:owner, roleStamp:stamp, key:k, previous:previous, value:v } });
      if (!current()) return;
      var p = saved?.memoryPrefs;
      if (saved?.characterId !== character.id || p?.[k] !== v ||
          ![0,1,2,3].includes(p.recallMax) || PERMS.some(function (item) { return typeof p[item.k] !== 'boolean'; }))
        throw new Error('無法確認記憶權限');
      if (data !== character.data || S.loading) await reload();
      else character.data = Object.assign({},data,{memoryPrefs:p});
      if (current() && !S.error && prefs()[k] === v) toast(label);
    }).catch(async function (err) {
      if (!current()) return;
      if (err?.data?.code === 'role_changed') return resetActor();
      await reload();
      if (current()) toast(err?.status === 409 ? '設定或帳號已變更，請重新確認。' : '無法確認儲存結果，請重新核對。');
    }).finally(function () {
      pending.delete(k);
      if (current() && S.view === 'control' && !S.loading) repaint();
    });
    prefWrites = operation.catch(function () {});
    return operation;
  }
  function meta() { return ls('warmth.mem.meta.' + S.cid) || { exp: {}, defExp: 0 }; }
  function saveMeta(m) {
    try {
      var key = 'warmth.mem.meta.' + S.cid, value = JSON.stringify(m);
      localStorage.setItem(key,value);
      // Storage events reach other windows only. Discard a stale backup
      // preview in this window too, without sharing an id or the lock data.
      if (localStorage.getItem(key) !== value) return false;
      try { window.dispatchEvent(new Event('warmth:memory-policy')); } catch {}
      return true;
    } catch { return false; }
  }
  function transferExpiry(replacements) {
    var mt = meta();
    if (!mt.exp || !replacements?.length) return true;
    var changed = false;
    for (var r of replacements) {
      var dates = r.from.map(id => mt.exp[id]).filter(d => d > 0);
      if (!dates.length) continue;
      // A merge must not extend a user's original retention period.
      mt.exp[r.to] = Math.min(...dates);
      r.from.forEach(id => { if (id !== r.to) delete mt.exp[id]; });
      changed = true;
    }
    return !changed || saveMeta(mt);
  }
  function failure(label) {
    return '<div class="mm-empty" role="alert" style="margin-top:130px"><b>' + esc(label) +
      '</b><button class="mm-btn" data-m="retry-load">重新讀取</button></div>';
  }

  // ---------- 載入 ----------
  function readCharacters(signal) {
    return api('/api/characters?view=hall',{signal}).then(function (r) {
      var list = r?.characters || r;
      if (!Array.isArray(list)) throw new Error('角色清單格式錯誤');
      return list.filter(function (c) { return c && c.id && c.kind !== 'npc'; })
        .map(({id,name,avatar,deferred,roleStamp})=>({id,name,avatar,deferred:!!deferred,roleStamp}));
    });
  }
  function loadChars() {
    var owner = W.draftOwner();
    S.error = '';
    return readCharacters().then(function (list) {
      if (!S.revoked && owner === W.draftOwner()) S.chars = list;
    }).catch(function () {
      if (!S.revoked && owner === W.draftOwner()) { S.chars = []; S.error = '無法取得角色清單'; }
    });
  }
  function pickInitial() {
    var want = null;
    try { want = sessionStorage.getItem('warmth.memory.char'); } catch (e) { /* 略過 */ }
    if (!want && location.hash) { try { want = decodeURIComponent(location.hash.slice(1)); } catch {} }
    var c = S.chars.filter(function (x) { return x.id === want; })[0] || S.chars[0] || null;
    return c;
  }
  var loadSequence = 0, refreshTimer, refreshPending = false;
  function readBundle(cid,signal) {
    var id = encodeURIComponent(cid);
    return api('/api/characters/' + id + '/memories?all=1&view=hall',{signal}).then(function (mem) {
      // Do not combine data from another character, a stale shell or an
      // incomplete response with this actor's permission switches.
      var h = mem?.hall;
      if (!h || h.characterId!==cid || !h.data || !h.relationship ||
          !Array.isArray(h.facts) || !Array.isArray(mem.memories) ||
          mem.memories.some(m=>m?.characterId!==cid)) return null;
      return mem;
    }).catch(function () { return null; });
  }
  // A covered window needs just one dirty flag. The next foreground
  // read obtains the latest records and permissions, never a queued payload.
  var dirtyAt = null, reading = null;
  function planRefresh(delay) {
    if (S.revoked || !S.cid) return;
    if (delay !== undefined) dirtyAt = Math.min(dirtyAt ?? Infinity, performance.now() + delay);
    clearTimeout(refreshTimer);
    if (dirtyAt === null || !receiptVisible || receiptJob || S.loading) return;
    refreshTimer = setTimeout(function () {
      if (dirtyAt === null || !receiptVisible || receiptJob || S.loading || S.revoked ||
          !S.cid || S.owner !== W.draftOwner() || W.isCurrentProfile?.() === false) return;
      var before = S.active.length;
      load(S.cid, null, true).then(function (ready) {
        if (!ready) return;
        repaint();
        if (receiptVisible && S.active.length > before && S.view === 'core') window.MM3D?.fly();
      });
    }, Math.max(0, dirtyAt - performance.now()));
  }
  function parkRefresh() {
    clearTimeout(refreshTimer);
    if (reading?.automatic) {
      ++loadSequence;
      reading.controller.abort();
      reading = null;
      S.loading = false;
      dirtyAt = performance.now();
    }
  }
  function boundedRead(cid, request) {
    const ctrl = request.controller;
    // Local adapters can finish after abort, so also settle our own wait.
    const stopped = new Promise(resolve => ctrl.signal.addEventListener('abort', () => resolve(null), {once:true}));
    const limit = setTimeout(() => ctrl.abort(), 20000);
    return Promise.race([readBundle(cid,ctrl.signal),stopped]).finally(() => clearTimeout(limit));
  }
  function load(cid,prepared,automatic=false) {
    var owner = W.draftOwner();
    if (S.revoked || !cid || owner !== S.owner || W.isCurrentProfile?.() === false) return Promise.resolve(false);
    var sequence = ++loadSequence;
    reading?.controller.abort();
    const request = reading = prepared ? null : {controller:new AbortController(),automatic};
    clearTimeout(refreshTimer); dirtyAt = null; refreshPending = false;
    S.loading = true; S.error = '';
    return (prepared ? Promise.resolve(prepared) : boundedRead(cid,request)).then(function (mem) {
      if (S.revoked || sequence !== loadSequence || cid !== S.cid || owner !== W.draftOwner()) return false;
      if (!mem?.hall || mem.hall.characterId!==cid) {
        S.loading = false;
        S.error = '暫時無法讀取記憶';
        return true;
      }
      const h=mem.hall, seen=S.ch.roleStamp;
      if (seen && ['v','profile','revision','born'].some(k=>seen[k]!==h.roleStamp?.[k])) {
        resetActor();
        return false;
      }
      S.ch.roleStamp=h.roleStamp;
      S.ch.data=h.data;
      S.hallVersion=(S.hallVersion||0)+1;
      S.list = mem.memories.filter(m => m.kind !== 'dream');
      S.rules = mem.rules || []; S.unresolved = mem.unresolved || []; S.thread = mem.thread || null; S.threadStale = !!mem.threadStale; S.bond = mem.bond || null;
      S.profile = Array.isArray(mem.profile) ? mem.profile : []; S.episodes = Array.isArray(mem.episodes) ? mem.episodes : [];
      S.resident = Array.isArray(mem.resident) ? mem.resident : [];
      S.facts = h.facts;
      S.rel = h.relationship;
      S.conv = h.conversationId ? { id:h.conversationId } : null;
      S.mock = h.mock === true;
      split();
      S.loading = false;
      applyDefaultExpiry();
      expireDue(sequence, cid, owner);
      return true;
    }).finally(function () {
      if (sequence !== loadSequence) return;
      reading = null;
      planRefresh();
    });
  }
  function split() {
    timeline=null;
    S.lookup = new Map();
    S.active = []; S.archived = []; S.pending = []; S.history = [];
    S.list.forEach(function (m) {
      S.lookup.set(m.id,m);
      var st = status(m);
      (st === 'active' ? S.active : st === 'archived' ? S.archived : st === 'pending' ? S.pending : S.history).push(m);
    });
    // 被更正過的記憶：新版本 id → 怎麼改的（記錯了／情況變了／你改的）
    S.fixedTo = {};
    S.history.forEach(function (h) { if (h.supersededBy && FIX[h.fixKind] && FIX[h.fixKind].fix) S.fixedTo[h.supersededBy] = h.fixKind; });
  }
  async function expireDue(sequence, cid, owner) {
    var mt = meta(), now = Date.now();
    if (!mt.exp || !Object.keys(mt.exp).length) return;
    var due = S.active.filter(m => !mt.locks?.[m.id] && mt.exp[m.id] > 0 && mt.exp[m.id] <= now);
    if (!due.length) return;
    const valid = () => sequence === loadSequence && cid === S.cid && owner === W.draftOwner();
    var count = 0, failed = false;
    for (var offset = 0; valid() && offset < due.length; offset += 200) {
      var ids = due.slice(offset, offset + 200).map(m=>m.id);
      try {
        var r = await api('/api/characters/' + encodeURIComponent(cid) + '/memories/archive',{body:{ids}});
        if (!valid()) return;
        var next = meta();
        if (!Array.isArray(r?.archived)) throw new Error('沒有收到封存結果');
        for (var id of r.archived) {
          var m = byId(id);
          if (!m || !ids.includes(id)) continue;
          m.retracted = true;
          count++;
          if (next.exp?.[id] === mt.exp[id]) delete next.exp[id];
        }
        if (r.archived.length && !saveMeta(next)) failed = true;
      } catch {
        failed = true;
        break;
      }
    }
    if (!valid()) return;
    if (count) { split(); repaint(); }
    if (failed) toast('部分期限或封存結果未確認，請重新整理後核對');
    else if (count) toast(count + ' 段到了保存期限的記憶，已經封存');
  }
  function repaint() {
    if (!receiptVisible) { refreshPending = true; return; }
    if (sheetWrap.firstChild && !sheetWrap.classList.contains('out')) { refreshPending = true; return; }
    if (!S.error && document.activeElement?.matches('#mq,#mv-q,#mv-model')) { refreshPending = true; return; }
    refreshPending = false;
    render();
  }
  view.addEventListener('focusout', function (e) {
    if (refreshPending && e.target.matches('#mv-q,#mv-model')) requestAnimationFrame(()=>{
      if (refreshPending && e.target.isConnected && document.activeElement===document.body) repaint();
    });
  });
  function reload() { return load(S.cid).then(function (ready) { if (ready) repaint(); }); }
  function byId(id) { return S.lookup?.get(id) || null; }

  function initial(c) { return Array.from((c.name || '').trim())[0] || '✧'; }
  // Large embedded portraits stay out of the picker response and S.chars.
  // The header and each sheet own their requests. Replacing a sheet, changing
  // actor or logging out retires its queued work as well as its in-flight read.
  var stopHeader, stopPicker;
  function loadPortraits(nodes, immediate) {
    if (!nodes.length) return;
    var owner = S.owner, ctrl = new AbortController(), pending = new Set(), busy = false, observer;
    function current() {
      return !ctrl.signal.aborted && !S.revoked && owner === S.owner && owner === W.draftOwner() &&
        W.isCurrentProfile?.() !== false;
    }
    async function flush() {
      if (busy || !current()) return;
      while (pending.size && current()) {
        var batch = [];
        for (var node of pending) {
          pending.delete(node);
          if (node.isConnected && node.dataset.face) batch.push([node,node.dataset.face]);
          if (batch.length === 8) break;
        }
        if (!batch.length) break;
        busy = true;
        try {
          var query = batch.map(function (pair) { return '&avatar=' + encodeURIComponent(pair[1]); }).join('');
          var rows = await api('/api/characters?view=hall' + query,{signal:ctrl.signal});
          if (!current() || !Array.isArray(rows)) return;
          batch.forEach(function (pair) {
            var img = pair[0], id = pair[1], row = rows.find(function (r) { return r?.id === id; });
            if (img.isConnected && img.dataset.face === id && typeof row?.avatar === 'string' && row.avatar) {
              img.src = row.avatar;
              observer?.unobserve(img.parentNode);
            }
          });
        } catch (_) { /* Keep the initial if the image could not be read. */ }
        finally { busy = false; }
      }
    }
    if (immediate || !window.IntersectionObserver) {
      nodes.forEach(function (img) { pending.add(img); });
      flush();
    } else {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var img = entry.target.querySelector('img[data-face]');
          if (!img || img.hasAttribute('src')) return;
          if (entry.isIntersecting) pending.add(img);
          else pending.delete(img);
        });
        flush();
      });
      nodes.forEach(function (img) { observer.observe(img.parentNode); });
    }
    return function () { ctrl.abort(); pending.clear(); observer?.disconnect(); };
  }
  function pickPortrait(c) {
    var src = c.deferred ? 'data-face="' + esc(c.id) + '"' : c.avatar ? 'src="' + esc(c.avatar) + '"' : '';
    return '<i class="mm-face" aria-hidden="true" data-initial="' + esc(initial(c)) + '">' +
      (src ? '<img loading="lazy" decoding="async" alt="" ' + src + '>' : '') + '</i>';
  }
  // 附圖：檔案不在了（例如還原的備份沒帶到）就照實說，不留破圖
  // 附圖和聊天共用同一個預覽生命週期。不要把本機路徑放進 src，
  // 也不用再為每次展廳重繪掃描整棵 DOM。失敗時保留位置，供重新連線重試。
  function picTag(url, alt) {
    const source=W.portraitSource?.(url) ?? url;
    const common=' decoding="async" data-pic alt="'+esc(alt || '')+'"';
    const fill=W.portraitFill?.(source);
    if (fill) return '<img'+common+' data-wos-portrait style="--wos-portrait:'+fill+'">';
    if (/^(?:https?:\/\/|data:image\/|blob:)/i.test(source))
      return '<img'+common+' loading="lazy" referrerpolicy="no-referrer" src="'+esc(source)+'">';
    return '<span class="mm-pic-note">圖片不在了</span>';
  }
  function lostPic(img) {
    if (!img.matches?.('img[data-pic]') || !root.contains(img) || img.classList.contains('mm-pic-lost')) return;
    const note=document.createElement('span');
    note.className='mm-pic-note';
    note.textContent='圖片不在了';
    img.classList.add('mm-pic-lost');
    img.after(note);
  }
  root.addEventListener('wos:photo-failed',e=>lostPic(e.target));
  root.addEventListener('load',event=>{
    const img=event.target;
    if (img.matches?.('img[data-pic].mm-pic-lost') && img.naturalWidth) {
      img.classList.remove('mm-pic-lost');
      const note=img.nextElementSibling;
      if (note?.classList.contains('mm-pic-note')) note.remove();
    }
  },true);
  root.addEventListener('error',function (event) {
    var img = event.target;
    if (img.matches?.('.mm-face img[src], #mav[src]') && !img.naturalWidth) img.removeAttribute('src');
    if (img.hasAttribute?.('src')) lostPic(img);
  },true);
  function setChar(c, dir, prepared) {
    if (!c) return;
    if (S.cid !== c.id) {
      cancelCard();
      window.MMShore?.reset?.();
      window.MM?.cancelObservations?.();
      closeSheet(true);
      window.MM?.invalidateVector?.(true);
      Object.assign(S,{list:[], resident:[], facts:[], rules:[], unresolved:[], episodes:[], profile:[], conv:null,
        thread:null, rel:null, bond:null, filter:'all', mat:null, q:'', page:0, starPage:0, timePage:0, periodPage:0, pendingPage:0, archivePage:0, tlSel:null});
      split();
      view.replaceChildren();
      window.MM3D?.unmount();
      S.owner = W.draftOwner();
    }
    S.cid = c.id; S.ch = {...c};
    if (!prepared) try { sessionStorage.setItem('warmth.memory.char', c.id); } catch (e) { /* 略過 */ }
    document.getElementById('mname').textContent = c.name + ' 的記憶館';
    var av = document.getElementById('mav');
    av.parentElement.dataset.initial=initial(c);
    av.alt='';
    stopHeader?.();
    delete av.dataset.face;
    if (c.avatar) av.src=c.avatar;
    else av.removeAttribute('src');
    if (c.deferred) {
      av.dataset.face=c.id;
      stopHeader=loadPortraits([av],true);
    }
    var op = load(c.id, prepared);
    if (!view.firstChild) render();
    return op.then(function (ready) { if (!ready) return; render(true, dir); if (!prepared && !S.error && window.WarmthState) window.WarmthState.capture(c.id, '打開記憶館').catch(function () {}); });
  }
  function step(d) {
    if (S.chars.length < 2) return;
    var i = S.chars.findIndex(function (c) { return c.id === S.cid; });
    setChar(S.chars[(i + d + S.chars.length) % S.chars.length], d);
  }

  // ---------- 畫面切換 ----------
  var VIEWS = {};
  function go(v, push) {
    if (push !== false && S.view !== v) S.back.push(S.view);
    S.view = v; render(true);
    view.scrollTop = 0;
  }
  function back() {
    if (sheetWrap.firstChild) { closeSheet(); return; }
    if (S.back.length) { S.view = S.back.pop(); render(true); view.scrollTop = 0; return; }
    W.back();
  }
  function render(anim) {
    if (S.revoked) return;
    if (S.view!=='time') timeline=null;
    if (cardJob && view.contains(cardJob.button)) cancelCard();
    if (S.error || S.loading || S.view!=='core') window.MMShore?.leave?.();
    if (S.view !== 'eyes') window.MM?.cancelObservations?.();
    if (view.querySelector('#mvec')) window.MM?.invalidateVector?.();
    clearStageListener();
    parkedMode = '';
    var fn = VIEWS[S.view] || VIEWS.core;
    if (window.MM3D && (S.error || S.loading || S.view !== 'core' && S.view !== 'stars' && S.view !== 'gallery')) window.MM3D.unmount();
    view.className = 'mm-view' + (S.view === 'stars' ? ' mm-starsv' : S.view === 'core' ? ' mm-corev' : '');
    if (S.error) { view.innerHTML = failure(S.error); return; }
    if (S.loading) { view.innerHTML = '<div class="mm-empty" style="margin-top:160px"><span class="mm-think"><i></i><i></i><i></i></span></div>'; return; }
    view.innerHTML = fn();
    if (anim && !REDUCE) { view.classList.remove('mm-in'); void view.offsetWidth; view.classList.add('mm-in'); }
    var after = VIEWS[S.view + 'After']; if (after) after();
    document.querySelector('[data-m="back"]').setAttribute('aria-label', S.view === 'core' ? '返回聊天' : '返回記憶核心');
  }

  // 章節頁共用的標題與分頁
  var HALLS = [
    { v: 'gallery', n: '01', en: 'Memory Gallery', zh: '記憶展廳', g: '<rect x="4" y="6" width="16" height="13" rx="1.5"/><path d="M4 15l4-4 4 4 3-3 5 5"/><circle cx="15.5" cy="9.5" r="1.2"/>' },
    { v: 'eyes', n: '02', en: 'Through Your Eyes', zh: '你眼中的我', g: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>' },
    { v: 'stars', n: '03', en: 'Memory Constellation', zh: '記憶星圖', g: '<circle cx="5" cy="7" r="1.4"/><circle cx="17" cy="5" r="1.4"/><circle cx="12" cy="13" r="1.8"/><circle cx="19" cy="17" r="1.2"/><circle cx="6" cy="18" r="1.2"/><path d="M6.2 8l4.6 4M16 6.2l-3.2 5.3M13.5 14l4.4 2.4M10.6 14.2L7 17"/>' },
    { v: 'time', n: '04', en: 'Fragments of Time', zh: '時光切片', g: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 9h18M3 15h18M7 5v4M12 5v4M17 5v4M7 15v4M12 15v4M17 15v4"/>' },
    { v: 'notes', n: '05', en: 'Observation Notes', zh: '觀察手記', g: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>' },
    { v: 'control', n: '06', en: 'Memory Control', zh: '記憶管理', g: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>' },
    // 心象美術館併進記憶館：第七座展廳，走進去是 Gallery.html（同一位角色）
    { v: 'art', n: '07', en: 'Inner Gallery', zh: '心象美術館', g: '<path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z"/><path d="M18.5 15.5l.7 2.3 2.3.7-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7z"/>' },
    // 收藏夾併進來：放在心象美術館旁邊，第八座展廳，走進去是 Favorites.html（你收藏的聊天片段）
    { v: 'fav', n: '08', en: 'Keepsakes', zh: '收藏夾', g: '<path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z"/><path d="M9.5 8.5h5"/>' }
  ];
  function toGallery() { try { sessionStorage.setItem('warmth.gallery.char', S.cid); } catch (e) { /* 略過 */ } window.WOS.go('Gallery.html'); }
  function tabs() {
    return '<nav class="mm-tabs wk-cap-soft" data-wk-capsule="mm-halls" aria-label="記憶館分區">' + HALLS.map(function (h) {
      return '<button class="mm-chip' + (S.view === h.v ? ' on' : '') + '" data-m="go" data-v="' + h.v + '">' + esc(h.zh) + '</button>';
    }).join('') + '</nav>';
  }
  function head(n, en, zh, p) {
    // 只留中文標題＋一句說明（原本的編號、英文大標拿掉了；n、en 參數保留給呼叫端相容）
    return '<header class="mm-head"><h1>' + esc(zh) + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</header>';
  }

  // ---------- 01 首頁：記憶核心 ----------
  VIEWS.core = function () {
    var n = S.active.length, days = (S.rel && S.rel.days) || 1;
    var h = (window.MMShore ? window.MMShore.html() : '<template id="mm-wait-shore"></template>') + '<section class="mm-core"><div class="mm-stage" id="mstage"><div class="mm-fallback"></div></div>' +
      '<p class="mm-hint" id="mhint">滑動旋轉 · 點展品展開 · 雙指進入星圖</p>' +
      '<div class="mm-coremeta">' +
      '<p class="mm-count"><b>' + n + '</b> 段記憶 · 相識 <b>' + days + '</b> 天' + (S.pending.length ? ' · <b>' + S.pending.length + '</b> 段等你同意' : '') + '</p></div></section>';
    var wait = unreadCount();
    if (wait) h += '<button class="mm-revline" data-m="see-review"><span class="mm-tag rev">待審核</span><span class="tx">' + esc(S.ch.name) + ' 自己寫下了 ' + wait + ' 條記憶，你還沒看過</span>' + svg('<path d="M9 5l7 7-7 7"/>') + '</button>';
    h += '<div class="mm-secthead"><h2>展廳</h2></div><div class="mm-halls">';
    var metas = {
      gallery: n + ' 件展品', eyes: 'TA 對你的印象', stars: n + ' 顆星', time: timeCount() + ' 個切片',
      notes: (S.unresolved.length + S.rules.length + whyCount()) + ' 則手記', control: '權限、期限與備份', art: 'TA 此刻的心象，畫成一座展廳', fav: '你收藏的聊天片段，之後慢慢回味'
    };
    HALLS.forEach(function (x, i) {
      h += '<button class="mm-hall' + (x.v === 'art' || x.v === 'fav' ? ' wide' : '') + '" data-m="go" data-v="' + x.v + '"><svg class="g" viewBox="0 0 24 24">' + x.g + '</svg><span class="zh">' + esc(x.zh) + '</span><span class="meta">' + esc(metas[x.v]) + '</span></button>';
    });
    // 記憶檔案（os/MemFile.html）：不是 TA 記的，是你一條一條寫、一條一條決定給誰看的
    h += '<button class="mm-hall wide" data-m="memfile"><svg class="g" viewBox="0 0 24 24"><path d="M6 3.5h9l3.5 3.5v13.5H6zM14.5 3.5V7.5h4M9 11.5h6.5M9 15h4.5"/></svg><span class="zh">記憶檔案</span><span class="meta">你想讓 TA 知道的事，一條一條由你決定</span></button>';
    h += '</div>';
    if (S.pending.length) {
      h += '<div class="mm-secthead"><h2>等你同意才保存</h2></div><div class="mm-list">' + S.pending.slice(0, 3).map(card).join('') + '</div>';
    }
    var recent = S.active.slice().sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 3);
    h += '<div class="mm-secthead"><h2>最近收進來的</h2></div>';
    h += recent.length ? '<div class="mm-list">' + recent.map(card).join('') + '</div>' : emptyBox();
    h += (window.MMShore ? window.MMShore.recalls() : '<template id="mm-wait-recalls"></template>') + carry();
    if (S.mock) h += '<p class="mm-note">現在沒有設定 AI 模型，TA 只能用簡單的規則記下「我喜歡…」這類句子。到「我的 → 連線與服務 → AI 設定」接上模型，記憶會更完整。</p>';
    return h;
  };
  VIEWS.coreAfter = function () { mount3D('core'); if (window.MMShore) window.MMShore.mount(); };
  // TA 每次聊天都帶著的：長期輪廓（從記憶整理，點一條就能修改、收藏、標過去式或刪除）＋最近幾天的每日摘要
  function carry() {
    if (!prefs().longTerm) return '';
    var name = esc(S.ch ? S.ch.name : 'TA'), parts = S.profile || [], eps = (S.episodes || []).filter(function (day) { return day && !day.stale; }).slice(-5).reverse();
    if (!parts.length && !eps.length) return '';
    var h = '<div class="mm-secthead"><h2>TA 聊天時帶著的你</h2></div><section class="mm-panel mm-carry">';
    h += '<p class="mm-cnote">每次聊天，' + name + ' 都會把這些放在心上，不用每次提。資料來自下面的記憶；點一條就能修改、收藏、標成過去式或刪除。</p>';
    parts.forEach(function (p) {
      h += '<div class="mm-line"><span class="tx"><small>' + esc(p.k) + '</small>' + p.items.map(function (x) {
        return '<button class="mm-carryi" data-m="mem" data-id="' + esc(x.id) + '">' + esc(x.text) + '</button>';
      }).join('') + '</span></div>';
    });
    if (eps.length) {
      h += '<h3>最近幾天聊過的</h3>' + eps.map(function (e) {
        var d = new Date(e.at);
        return '<div class="mm-line"><span class="tx"><small>' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + '</small>' + esc(e.t) + '</span></div>';
      }).join('');
      h += '<div class="mm-line"><span class="tx"><small>每日摘要是整理聊天時順手留下的，只給 ' + name + ' 回想最近幾天的事。</small></span><button class="mm-btn sm warn" data-m="ep-clear">清掉</button></div>';
    }
    return h + '</section>';
  }
  function timeCount() { var k = {}; S.active.forEach(function (m) { var d = new Date(m.createdAt); k[d.getFullYear() + '-' + d.getMonth()] = 1; }); return Object.keys(k).length; }
  function whyCount() { return S.active.filter(function (m) { return m.why; }).length; }
  function emptyBox() {
    return '<div class="mm-empty"><b>還沒有記憶</b>和 ' + esc(S.ch ? S.ch.name : 'TA') + ' 多聊聊，或自己寫下一段。<div style="margin-top:14px"><button class="mm-btn pri" data-m="add">寫下一段記憶</button></div></div>';
  }

  // The list is a preview. Search, detail and text export still read the
  // complete record. Never split a grapheme at the preview boundary.
  let segments;
  function graphemes() {
    if(segments===undefined) {
      segments=null;
      try { segments=new Intl.Segmenter(undefined,{granularity:'grapheme'}); } catch {}
    }
    return segments;
  }
  function previewText(value) {
    if (!value || value.length<=512) return esc(value);
    const head=value.slice(0,768), segmenter=graphemes();
    let stop=0;
    if(segmenter) {
      for (const part of segmenter.segment(head)) {
        const next=part.index+part.segment.length;
        if(next>512) break;
        stop=next;
      }
    } else {
      for(const cp of head) {
        if(stop+cp.length>512) break;
        stop+=cp.length;
      }
    }
    return esc(head.slice(0,stop).trimEnd())+'…';
  }
  // 展品卡
  function card(m) {
    var mat = material(m), st = status(m), d = new Date(m.createdAt);
    const excerpt=m.title && m.brief ? m.brief : m.content;
    return '<button class="mm-ex mat-' + mat + '" data-m="mem" data-id="' + esc(m.id) + '">' +
      '<div class="top"><span>' + esc(KIND[m.kind] || '記憶') + '</span><span class="mat">· ' + MAT[mat].zh + '</span><span class="d">' + d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + '</span></div>' +
      (m.image ? '<span class="mm-thumb">' + picTag(m.image, m.imageName || '附圖') + '</span>' : '') +
      (m.title ? '<b class="tt">' + esc(m.title) + '</b>' : '') +
      '<p class="ct' + (m.title || excerpt?.length>512 ? ' sm' : '') + '">' + previewText(excerpt) + '</p>' +
      (excerpt?.length>512?'<span class="mm-tag">查看全文</span>':'') +
      (m.state && st !== 'pending' ? '<p class="st">' + (m.resolved ? '當時：' : '現在：') + esc(m.state) + '</p>' : '') +
      (m.why ? '<p class="why">「' + esc(m.why) + '」</p>' : '') + kwTags(m, 4) +
      '<div class="ft">' + dots(m.importance || 3) + revTag(m) + srcTag(m) + fixTag(m) + pastTag(m) + scopeTag(m) + (m.pinned ? '<span class="mm-star" aria-label="已收藏' + (resident(m) ? '，每輪都帶著' : '') + '">✦</span>' : '') + '</div></button>';
  }

  // ---------- 01 記憶展廳 ----------
  var FILTERS = [
    { k: 'all', zh: '全部' }, { k: 'event', zh: '事件' }, { k: 'fact', zh: '事實' }, { k: 'preference', zh: '偏好' },
    { k: 'promise', zh: '約定' }, { k: 'milestone', zh: '里程碑' }, { k: 'pinned', zh: '收藏', gold: true }, { k: 'mine', zh: '你確認的' }, { k: 'review', zh: '待審核' }, { k: 'image', zh: '有圖的' }, { k: 'archived', zh: '封存' }
  ];
  // 圖譜只計算本區的連線。展廳搜尋和篩選仍涵蓋整個角色的記憶。
  var PAGE_SIZE = 24, STARS_PER_PAGE = 96;
  var searchText = new WeakMap();
  function normalized(t) { return t.normalize('NFKC').toLowerCase().trim(); }
  function matches(m, q) {
    if (!q) return true;
    if (!searchText.has(m)) searchText.set(m, normalized([m.title, m.brief, m.content, m.state, m.why, m.imageName].concat(m.keys || []).join(' ')));
    return searchText.get(m).includes(q);
  }
  function pager(action, page, total, size, name) {
    if (total <= size) return '';
    var pages = Math.ceil(total / size);
    function jump(n, text) {
      return '<button type="button" class="mm-btn sm" data-m="' + action + '" data-v="' + n + '"' +
        (n < 0 || n >= pages ? ' disabled' : '') + '>' + text + '</button>';
    }
    return '<nav class="mm-pager" aria-label="' + name + '分頁">' + jump(page - 1, '上一頁') +
      '<span role="status">' + (page * size + 1) + '–' + Math.min((page + 1) * size, total) + ' ／ ' + total +
      '</span>' + jump(page + 1, '下一頁') + '</nav>';
  }
  function section(n, total, size) {
    return Math.max(0, Math.min(Math.floor(n) || 0, Math.ceil(total / size) - 1));
  }
  function galleryList() {
    // 材質展台選了黑曜石＝看封存的記憶（封存的才是黑曜石）
    var base = S.filter === 'archived' || S.mat === 'obsidian' ? S.archived : S.active;
    var q = normalized(S.q);
    var out = base.filter(function (m) {
      if (S.mat && material(m) !== S.mat) return false;
      if (S.filter === 'pinned' && !m.pinned) return false;
      if (S.filter === 'mine' && !confirmed(m)) return false;
      if (S.filter === 'review' && !unread(m)) return false;
      if (S.filter === 'image' && !m.image) return false;
      if (KIND[S.filter] && m.kind !== S.filter) return false;
      return matches(m, q);
    });
    if (S.sort === 'imp') out.sort((a,b) => (b.importance - a.importance) || (b.createdAt - a.createdAt));
    return out;
  }
  function galleryResults(list) {
    if (!list.length) return S.q || S.mat || S.filter !== 'all' ? '<div class="mm-empty" role="status"><b>沒有符合的記憶</b>換個篩選或關鍵字試試。</div>' : emptyBox();
    S.page = section(S.page, list.length, PAGE_SIZE);
    var start = PAGE_SIZE * S.page, nav = pager('memory-page', S.page, list.length, PAGE_SIZE, '展廳');
    return nav + '<div class="mm-list">' + list.slice(start, start + PAGE_SIZE).map(card).join('') + '</div>' + nav;
  }
  function showGalleryPage(n, focus) {
    S.page = n;
    var host = view.querySelector('#mm-results');
    if (!host) return;
    host.innerHTML = galleryResults(galleryList());
    if (focus) {
      host.scrollIntoView({block:'start'});
      host.querySelector('.mm-ex')?.focus({preventScroll:true});
    }
  }
  // 材質展台：六種材質的展品排成一排（3D），下面是名稱與件數；點一下只看那種材質，再點一次取消。
  // 沒有 3D 的時候（退回輕量版）只剩文字按鈕，照樣能篩選。
  var MAT_ORDER = ['crystal', 'amber', 'iris', 'fog', 'film', 'obsidian'];
  function shelf() {
    var cnt = {}; S.active.forEach(function (m) { var k = material(m); cnt[k] = (cnt[k] || 0) + 1; }); cnt.obsidian = S.archived.length;
    return '<div class="mm-shelf"><div class="mm-stage" id="mstage"></div><div class="mm-shelfgrid" role="group" aria-label="依材質篩選">' + MAT_ORDER.map(function (k) {
      return '<button class="mm-shelfb' + (S.mat === k ? ' on' : S.mat ? ' dim' : '') + '" data-m="mat" data-v="' + k + '" aria-pressed="' + (S.mat === k) + '" aria-label="' + MAT[k].zh + '，' + (cnt[k] || 0) + ' 件：' + MAT[k].note + '"><b>' + MAT[k].zh + '</b><small>' + (cnt[k] || 0) + '</small></button>';
    }).join('') + '</div></div>';
  }
  VIEWS.gallery = function () {
    var list = galleryList();
    var count = {all:S.active.length, archived:S.archived.length, pinned:0, mine:0, review:0, image:0};
    S.active.forEach(m => {
      count[m.kind] = (count[m.kind] || 0) + 1;
      if (m.pinned) count.pinned++;
      if (confirmed(m)) count.mine++;
      if (unread(m)) count.review++;
      if (m.image) count.image++;
    });
    var h = tabs() + head('01', 'Memory Gallery', '記憶展廳', 'TA 保存的每一段，都在這裡被好好陳列。點開展品可以看來源、修改、收藏、封存或匯出。');
    h += shelf();
    if (S.mat) h += '<p class="mm-shelfnote"><b>' + MAT[S.mat].zh + '</b>　' + MAT[S.mat].note + '<button class="mm-link" data-m="mat" data-v="' + S.mat + '">看全部</button></p>';
    h += '<div class="mm-tabs wk-cap-soft" data-wk-capsule="mm-filter" style="position:static;padding-top:16px" role="tablist" aria-label="篩選">' + FILTERS.map(function (f) {
      return '<button class="mm-chip' + (f.gold ? ' gold' : '') + (S.filter === f.k ? ' on' : '') + '" data-m="filter" data-v="' + f.k + '">' + f.zh + '<b>' + (count[f.k] || 0) + '</b></button>';
    }).join('') + '</div>';
    h += '<label class="mm-search">' + svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>') + '<input id="mq" type="search" placeholder="搜尋標題、內容、標籤" value="' + esc(S.q) + '" aria-label="搜尋記憶"><button class="mm-link" data-m="sort">' + (S.sort === 'imp' ? '依重要' : '依時間') + '</button></label>';
    if (S.filter === 'review' && count.review) h += '<section class="mm-panel mm-revbar"><p>這些是 ' + esc(S.ch.name) + ' 自己寫下的，你還沒看過。TA 已經記得了；寫錯的點開就能改或刪。</p><button class="mm-btn" data-m="review-all">這 ' + list.length + ' 條都沒問題</button></section>';
    if (S.filter === 'pinned' && count.pinned) h += '<p class="mm-note">' + residentNote(count.pinned) + '</p>';
    h += '<div id="mm-results">' + galleryResults(list) + '</div>';
    h += '<button class="mm-fab" data-m="add">' + svg('<path d="M12 5v14M5 12h14"/>') + '寫下一段記憶</button>';
    h += '<p class="mm-note"><b>材質是怎麼決定的：</b>光學水晶＝一般記憶、植物琥珀＝你收藏的、虹彩玻璃＝和創作有關、霧面玻璃＝還模糊或等你同意、透明膠卷＝里程碑與舊時光、黑曜石＝已封存。</p>';
    return h;
  };
  function residentNote(pinned) {
    var n = S.resident ? S.resident.length : 0, off = pinned - n;
    return '收藏的記憶每次聊天都帶著：' + n + '／20 條。' + (off > 0 ? '另外 ' + off + ' 條沒排進去（超過 20 條或總字數滿了、已經是過去式、或是收藏的那句話），聊到時還是想得起來。' : '');
  }
  VIEWS.galleryAfter = function () {
    mount3D('shelf');
    // 選中的篩選在右邊看不到時，只捲那一排（不用 scrollIntoView，免得連整頁一起移動）
    var chip = view.querySelector('.mm-chip.on[data-m="filter"]');
    if (chip) chip.parentNode.scrollLeft = chip.offsetLeft - (chip.parentNode.clientWidth - chip.offsetWidth) / 2;
    var q = document.getElementById('mq');
    var frame;
    function apply(e) {
      S.q = q.value;
      cancelAnimationFrame(frame);
      if (e.isComposing) return;
      frame = requestAnimationFrame(function () { if (q.isConnected) showGalleryPage(0, false); });
    }
    q.addEventListener('input', apply);
    q.addEventListener('compositionend', apply);
    q.addEventListener('blur', () => {
      // Preserve a pending click on a result or navigation control.
      if (refreshPending) requestAnimationFrame(() => {
        if (refreshPending && q.isConnected && document.activeElement === document.body) repaint();
      });
    });
  };

  // ---------- 展品詳情 ----------
  function locked(m) { return !!(m && meta().locks?.[m.id]); }
  function toggleLock(m) {
    var mt = meta(), next = !mt.locks?.[m.id];
    mt.locks = mt.locks || {};
    if (next) mt.locks[m.id] = true;
    else delete mt.locks[m.id];
    saveMeta(mt);
    if (locked(m) !== next) return toast('無法儲存鎖定狀態');
    closeSheet();
    toast(next ? '本機記憶頁已鎖定，暫停到期封存' : '已解除鎖定');
  }
  (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu}) => {
    registerMenu('[data-m="mem"][data-id]', node => {
      const m = byId(node.dataset.id);
      if (!m) return [];
      const active = status(m) === 'active', lock = locked(m);
      const guard = fn => () => {
        if (node.isConnected && byId(m.id) === m && locked(m) === lock) fn();
        else toast('記憶狀態已變更，請重新開啟選單');
      };
      return [
        {label:'查看來源', icon:'ⓘ', disabled:prefs().trace ? '' : '請先開啟來源追溯', run:guard(()=>openMem(m.id))},
        {label:'修改', icon:'✎', disabled:lock ? '請先解鎖' : !active ? '僅限使用中的記憶' : '', run:guard(()=>openEdit(m))},
        {label:lock ? '解除本機鎖定' : '本機鎖定', icon:lock ? '🔓' : '🔒', disabled:active ? '' : '僅限使用中的記憶', run:guard(()=>toggleLock(m))},
        {label:'刪除', icon:'×', disabled:lock ? '請先解鎖' : '', run:guard(()=>act2('harddel',node))}
      ];
    });
  }).catch(()=>{ /* With an older offline shell the other controls still work. */ });
  function figure(m) {
    if (!m.image) return '';
    return '<figure class="mm-fig"><span class="pic">' + picTag(m.image, m.imageName || '這段記憶的圖片') + '</span><figcaption>' + esc(m.imageName || '還沒取名字') + '</figcaption></figure>';
  }
  function openMem(id, before) {
    var m = byId(id); if (!m) return;
    openSheet('<div class="mm-sk">' + esc(KIND[m.kind] || '記憶') + ' · ' + MAT[material(m)].zh + '</div>' +
      (m.title ? '<h2 class="mm-dt">' + esc(m.title) + '</h2>' + (m.brief ? '<p class="mm-db">' + esc(m.brief) + '</p>' : '') : '') +
      '<div class="mm-big' + (m.title ? ' sm' : '') + '">' + esc(m.content) + '</div>' + figure(m) + kwTags(m) + '<div id="mdet"><p class="mm-note" style="margin:16px 0">讀取來源…</p></div>', '記憶詳情');
    var target = document.getElementById('mdet');
    var cid=S.cid, owner=W.draftOwner(), ctx=sheetCtx;
    var valid=()=>target?.isConnected && ctx===sheetCtx && owner===W.draftOwner() && cid===S.cid;
    api('/api/memories/' + encodeURIComponent(id) + '/detail?characterId=' + encodeURIComponent(cid) +
      (before ? '&before=' + encodeURIComponent(before) : '')).then(function (d) {
      if (!valid()) return;
      if (!d?.memory || d.memory.id !== id || d.memory.characterId !== cid) throw new Error('無法確認記憶來源');
      fillDetail(d.memory, d, before);
    }).catch(function () {
      if (valid()) target.innerHTML = '<p class="mm-note" role="alert">這段記憶已變更或暫時讀不到。</p><button class="mm-btn" data-m="mem" data-id="' +
        esc(id) + '">重新讀取</button><button class="mm-btn" data-m="close">關閉</button>';
    });
  }
  function fillDetail(m, d, before) {
    var box = document.getElementById('mdet'); if (!box) return;
    var st = status(m), pf = prefs(), mt = meta(), exp = mt.exp && mt.exp[m.id];
    var h = '', canRestore = st === 'active' && !mt.locks?.[m.id];
    if (unread(m)) h += '<div class="mm-revbox"><p><b>待審核</b>這是 ' + esc(S.ch.name) + ' 自己寫下的，你還沒看過。</p><div><button class="mm-btn pri" data-m="review">沒問題</button><button class="mm-btn" data-m="edit">我來改</button></div></div>';
    if (m.state && st !== 'pending') h += '<p class="mm-st" style="font-size:14px;font-weight:500;color:var(--sub);letter-spacing:.04em">' + (m.resolved ? '當時：' : '現在：') + esc(m.state) + '</p>';
    if (m.resolved && st === 'active') h += '<p class="mm-note" style="margin:10px 0 0">' + pastTag(m) + '　' + esc(S.ch.name) + ' 還記得這件事，但知道這已經是以前的事了，聊天時不會當成現在。</p>';
    if (m.why) h += '<p class="why" style="margin:12px 0 0;padding-left:10px;font:italic 400 14px/1.85 var(--serif);color:#D9CDB4;border-left:1px solid rgba(205,181,138,.35)">「' + esc(m.why) + '」<br><small style="font-style:normal;color:var(--dim);font-size:11px">— ' + esc(S.ch.name) + ' 為什麼記得</small></p>';
    h += '<div class="mm-meta"><div><small>類型</small><span>' + esc(KIND[m.kind] || '記憶') + '</span></div><div><small>重要程度</small><span>' + dots(m.importance || 3) + '</span></div>' +
      '<div><small>收進來</small><span class="mm-mono" style="font-size:12px">' + fmtFull(m.createdAt) + '</span></div><div><small>確認狀態</small><span>' + srcTag(m) + '</span></div>' +
      '<div><small>被想起</small><span>' + (m.hits || 0) + ' 次</span></div><div><small>保存期限</small><span>' + (exp ? fmtD(exp) + ' 到期' : '永久') + '</span></div>' +
      '<div><small>誰看得到</small><span>' + esc(scopeText(m)) + '</span></div><div><small>每輪都帶著</small><span>' + (resident(m) ? '是' : m.pinned && st === 'active' ? '這次沒排進去' : '聊到才想起') + '</span></div></div>';
    if (st === 'pending') h += '<div class="mm-quote"><b>CONSENT · 需要你的同意</b>這段內容可能涉及健康、財務、身分或其他私人資訊。你同意之前，' + esc(S.ch.name) + ' 不會在對話裡提起它。</div>';
    if (pf.trace && d.source) h += '<div class="mm-quote"><b>SOURCE · 記憶來源</b>' + fmtFull(d.source.at) + '，' + (d.source.sender === 'user' ? '你說' : esc(S.ch.name) + ' 說') + '：<br><q>' + esc(d.source.quote || d.source.text) + '</q>' +
      (d.source.gone ? '<small class="mm-srcnote">原本那則訊息已經不在了，這是當時留下的原話。</small>' : d.source.quote && d.source.quote !== d.source.text ? '<small class="mm-srcnote">節錄自那則訊息。</small>' : '') +
      (S.conv && !d.source.gone ? '<div style="margin-top:8px"><button class="mm-link" data-m="openchat">回到那段對話</button></div>' : '') + '</div>';
    else if (pf.trace) h += '<div class="mm-quote"><b>SOURCE · 記憶來源</b>' + (m.source === 'user' ? '這是你親自寫下（或更正）的。' : m.source === 'call' ? '從一通電話裡記下的。' : m.source === 'import' ? '從匯入的資料來的。' : '從聊天整理出來的，原始訊息已經不在了。') + '</div>';
    if (st === 'history' && d.supersededBy) {
      var fk = FIX[m.fixKind] || FIX.update;
      h += '<div class="mm-quote mm-fixed"><b>' + (fk.fix ? 'CORRECTED · ' : 'UPDATED · ') + esc(fk.tag) + '</b>這是舊的版本' + (m.fixedAt ? '（' + fmtD(m.fixedAt) + ' ' + esc(fk.line) + '）' : '（' + esc(fk.line) + '）') + '，' + esc(S.ch.name) + ' 現在記得的是：<br><q>' + esc(d.supersededBy.content) + '</q>' +
        (m.fixQuote ? '<small class="mm-srcnote">你當時說：「' + esc(m.fixQuote) + '」</small>' : '') +
        (byId(d.supersededBy.id) ? '<div style="margin-top:8px"><button class="mm-link" data-m="mem" data-id="' + esc(d.supersededBy.id) + '">看現在的版本</button></div>' : '') + '</div>';
    }
    if (d.previous && d.previous.length) h += '<div class="mm-hist"><div class="mm-sk">這段記憶的變化</div><ul>' + d.previous.map(function (p) {
      var fk = FIX[p.fixKind];
      return '<li><span class="mm-mono" style="font-size:11px;color:var(--dim)">' + fmtD(p.createdAt) + '</span>　<span class="' + (fk && fk.fix ? 'mm-old' : '') + '">' + esc(p.content) + '</span>' +
        (fk ? '<br><span class="mm-tag fix">' + esc(fk.tag) + '</span> <small style="color:var(--dim)">' + (p.fixedAt ? fmtD(p.fixedAt) + ' · ' : '') + esc(fk.line) + '</small>' : '') +
        (p.fixQuote ? '<br><small style="color:var(--sub)">你說「' + esc(p.fixQuote) + '」</small>' : '') +
        (canRestore && p.state !== '待你同意' ? '<br><button class="mm-link" data-m="restore-version" data-id="' + esc(p.id) + '">套用這一版</button>' : '') + '</li>';
    }).join('') + '<li style="color:var(--ink)"><span class="mm-mono" style="font-size:11px;color:var(--dim)">' + fmtD(m.createdAt) + '</span>　現在的版本</li></ul></div>';
    if (d.hasMore && d.previous?.length) h += '<button class="mm-link" data-m="earlier" data-id="' + esc(d.previous[0].id) + '">更早的版本</button>';
    if (before) h += '<button class="mm-link" data-m="mem" data-id="' + esc(m.id) + '">最近的變化</button>';
    h += '<div class="mm-acts">';
    if (st === 'pending') {
      h += act('approve', '<path d="M5 12.5l4.5 4.5L19 7.5"/>', '同意保存') + act('harddel', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', '不要保存', 'warn');
    } else if (st === 'history') {
      h += act('export', '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>', '匯出') + act('harddel', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', '刪除舊版', 'warn');
    } else if (st === 'archived') {
      h += act('restore', '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4"/>', '取回') + act('export', '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>', '匯出') + act('harddel', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', '永久刪除', 'warn');
    } else {
      h += act('lock', '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>', locked(m) ? '解除本機鎖定' : '本機鎖定') +
        act('edit', '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', '修改') +
        (mergeable(m,mt) ? act('merge', '<path d="M4 6h4l6 6h6M4 18h4l6-6M17 9l3 3-3 3"/>', '合併') : '') +
        act('pin', '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>', m.pinned ? '已收藏' : '收藏', m.pinned ? 'on' : '') +
        act('past', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l-2.5 2.5"/>', m.resolved ? '其實還是這樣' : '已經不是這樣了', m.resolved ? 'on' : '') +
        act('scope', '<circle cx="9" cy="9" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5M16 6.2a3 3 0 0 1 0 5.6M18 14.5c1.7.7 2.7 2.3 3 4.5"/>', '誰看得到', m.scope ? 'on' : '') +
        act('archive', '<rect x="3.5" y="4" width="17" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>', '封存') +
        act('export', '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>', '匯出') +
        act('share', '<circle cx="6" cy="12" r="2.3"/><circle cx="18" cy="6" r="2.3"/><circle cx="18" cy="18" r="2.3"/><path d="M8 11l8-4M8 13l8 4"/>', '分享給…') +
        act('expiry', '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9 3h6"/>', '保存期限') +
        act('card', '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 15h8M8 18h5"/><circle cx="12" cy="9" r="2.5"/>', '紀念卡') +
        act('harddel', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', '刪除', 'warn');
    }
    h += '</div>';
    if (st === 'active') h += '<p class="mm-note" style="margin:14px 0 0">已經不是這樣了：' + esc(S.ch.name) + ' 還記得，但當成過去的事。封存：' + esc(S.ch.name) + ' 不會再提起，但你還看得到、可以取回。刪除：連同舊版本、提到它的每日摘要一起永久清除。</p>';
    box.innerHTML = h;
    sheetCtx = { mem: m, detail: d };
  }
  function act(a, d, label, cls) { return '<button class="mm-act ' + (cls || '') + '" data-m="' + a + '">' + svg(d) + '<span>' + esc(label) + '</span></button>'; }

  function mergeable(m, mt) {
    return m && m.characterId === S.cid && status(m) === 'active' && !mt.locks?.[m.id] &&
      !m.card && !m.supersededBy && m.kind !== 'milestone' && m.state !== '待你同意';
  }
  function snapshot(m) {
    if (!m) return undefined;
    var {kind, content, state, importance, pinned, resolved, title, brief, scope, image, imageName} = m;
    return {kind, content, state:state || '', importance, pinned, resolved, title, brief, scope, image, imageName,
      scopeTo:m.scopeTo||[],scopeRoles:m.scopeRoles||[]};
  }
  function openMerge(m) {
    if (!mergeable(m,meta())) return toast('請選擇未鎖定的使用中記憶');
    openSheet('<p class="mm-st">選另一段記憶合併</p><div class="mm-quote">' + esc(m.content) +
      '</div><label class="mm-field"><span>搜尋 ' + esc(S.ch.name) + ' 的記憶</span><input id="merge-search" type="search" placeholder="輸入關鍵字"></label>' +
      '<div id="merge-items"></div><div class="mm-sfoot"><button class="mm-btn" data-m="close">取消</button></div>', '選擇要合併的記憶');
    var input = document.getElementById('merge-search'), list = document.getElementById('merge-items'), frame;
    function draw(page) {
      if (!list.isConnected) return;
      var mt = meta(), q = normalized(input.value);
      var items = S.active.filter(x => m.id !== x.id && mergeable(x,mt) && matches(x,q));
      page = section(page,items.length,12);
      list.innerHTML = pager('merge-page',page,items.length,12,'選擇記憶') +
        (items.slice(page*12, page*12+12).map(x =>
          '<button class="mm-pick" data-m="merge-choose" data-id="' + esc(x.id) + '"><span>' + esc(x.content) +
          '<small>' + fmtFull(x.createdAt) + ' · ' + esc(KIND[x.kind] || '記憶') + '</small></span></button>').join('') ||
          '<p class="mm-note" role="status">沒有可合併的記憶。已鎖定、封存、里程碑和卡片不會列入。</p>');
    }
    input.oninput = function () { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => draw(0)); };
    sheetCtx = {mem:m,draw};
    draw(0);
    input.focus({preventScroll:true});
  }
  // ---------- 誰看得到 ----------
  var SCOPES = [['', '只有 TA'], ['some', '指定的角色'], ['all', '所有角色'], ['me', '只有我看得到']];
  function scopeHint(v) {
    var n = S.ch.name;
    return v === 'me' ? n + ' 想不起這件事，也不會再記一次同樣的內容。只留在記憶館給你自己看。' :
      v === '' ? '只有 ' + n + ' 記得，其他角色不會知道。' :
      (v === 'all' ? '你的每一位角色聊到相關的事時都可能想起。' : '選到的角色聊到相關的事時可能想起。') + 'TA 們知道這是從 ' + n + ' 那裡來的，不會當成自己經歷過。';
  }
  function liveRecipients(m) {
    return (m?.scopeTo || []).filter(function (id) {
      var ch = S.chars.find(function (c) { return c.id === id; });
      if (!ch) return false;
      var saved = m.scopeRoles?.find(function (r) { return r.id === id; })?.roleStamp;
      return ['v','profile','born','revision'].every(function (k) { return saved?.[k] === ch.roleStamp?.[k]; });
    });
  }
  function scopeField(m) {
    var on = prefs().share, others = S.chars.filter(function (c) { return c.id !== S.cid; }), v = (m && m.scope) || '', to = liveRecipients(m);
    return '<div class="mm-seg" id="me-scope" role="radiogroup" aria-label="誰看得到">' + SCOPES.map(function (s) {
      var off = (s[0] === 'some' || s[0] === 'all') && s[0] !== v && (!on || !others.length);
      return '<button type="button" class="mm-chip' + (s[0] === v ? ' on' : '') + '" role="radio" aria-checked="' + (s[0] === v) + '" data-v="' + s[0] + '"' + (off ? ' disabled' : '') + '>' + (s[0] ? s[1] : '只有 ' + esc(S.ch.name)) + '</button>';
    }).join('') + '</div><p class="mm-scopehint" id="me-scopehint">' + esc(scopeHint(v)) + '</p>' +
      (!others.length ? '<p class="mm-scopehint">還沒有其他角色，所以現在只能選這兩種。</p>' : !on ? '<p class="mm-scopehint">要讓別的角色也知道，先到「記憶管理」打開「跨角色記憶共享」。</p>' : '') +
      '<div class="mm-scopeto" id="me-scopeto"' + (v === 'some' ? '' : ' hidden') + '>' + others.map(function (c) {
        return '<button type="button" class="mm-pick" role="checkbox" aria-checked="' + to.includes(c.id) + '" data-to="' + esc(c.id) + '">' + pickPortrait(c) + '<span><b>' + esc(recipientName(c)) + '</b></span><i class="mm-check" aria-hidden="true"></i></button>';
      }).join('') + '</div>';
  }
  function bindScope() {
    var box = document.getElementById('me-scope'), to = document.getElementById('me-scopeto'); if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.mm-chip'); if (!b || b.disabled) return;
      box.querySelectorAll('.mm-chip').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
      document.getElementById('me-scopehint').textContent = scopeHint(b.dataset.v); to.hidden = b.dataset.v !== 'some'; err();
    });
    to.addEventListener('click', function (e) { var b = e.target.closest('[data-to]'); if (b) b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')); err(); });
    function err() { var e = document.getElementById('me-error'); if (e) e.textContent = ''; }
  }
  function readScope() {
    var on = document.querySelector('#me-scope .on'); if (!on) return {};
    var v = on.dataset.v;
    var scopeTo = v === 'some' ? Array.from(document.querySelectorAll('#me-scopeto [aria-checked="true"]')).map(function (b) { return b.dataset.to; }) : [];
    var scopeRoles = S.chars.filter(c=>c.roleStamp && scopeTo.includes(c.id)).map(c=>({id:c.id,roleStamp:c.roleStamp}));
    return { scope:v, scopeTo, scopeRoles };
  }
  function openScope(m) {
    openSheet('<p class="mm-st">這段記憶誰看得到？</p><div class="mm-quote">' + esc(m.title || m.content) + '</div><div class="mm-field">' + scopeField(m) + '</div>' +
      (m.source === 'user' ? '' : '<p class="mm-scopehint">之後 ' + esc(S.ch.name) + ' 從聊天裡更新了這段記憶，新的版本會先變回只有 TA 知道，要你再選一次。</p>') +
      '<p role="alert" class="mm-note" id="me-error"></p><div class="mm-sfoot"><button class="mm-btn" data-m="close">取消</button>' +
      (!prefs().share && S.chars.length > 1 ? '<button class="mm-btn" data-m="go-control">去記憶管理</button>' : '') + '<button class="mm-btn pri" data-m="scope-save">存好</button></div>', '誰看得到');
    sheetCtx = { mem: m };
    bindScope();
  }
  // ---------- 附圖：選了就先上傳，記憶只記圖片的位置和名字 ----------
  function imageField(url, name) {
    return '<div class="mm-field"><span>圖片（可不加）</span><div class="mm-imgf" id="me-img" data-url="' + esc(url || '') + '">' +
      '<button type="button" class="mm-imgpick" id="me-imgpick" aria-label="' + (url ? '換一張圖片' : '加一張圖片') + '">' + (url ? picTag(url) : svg('<path d="M12 5v14M5 12h14"/>')) + '</button>' +
      '<div class="r"><input id="me-imgname" maxlength="24" aria-label="圖片的名字" placeholder="幫這張圖取個名字" value="' + esc(name || '') + '"' + (url ? '' : ' disabled') + '>' +
      '<p role="status" id="me-imgmsg">' + (url ? '點圖片可以換一張' : '例如 窗邊的芒果') + '</p><button type="button" class="mm-link" id="me-imgdel"' + (url ? '' : ' hidden') + '>拿掉圖片</button></div>' +
      '<input type="file" accept="image/*" id="me-imgfile" hidden></div></div>';
  }
  function bindImage() {
    var box = document.getElementById('me-img'); if (!box) return;
    var ctx = sheetCtx, pick = document.getElementById('me-imgpick'), file = document.getElementById('me-imgfile'), name = document.getElementById('me-imgname'), msg = document.getElementById('me-imgmsg'), del = document.getElementById('me-imgdel');
    function show(url) {
      box.dataset.url = url; name.disabled = !url; del.hidden = !url;
      pick.innerHTML = url ? picTag(url) : svg('<path d="M12 5v14M5 12h14"/>');
      pick.setAttribute('aria-label', url ? '換一張圖片' : '加一張圖片');
    }
    pick.onclick = function () { if (!ctx.uploading && !ctx.pending) file.click(); };
    del.onclick = function () { if (ctx.uploading || ctx.pending) return; name.value = ''; show(''); msg.textContent = '例如 窗邊的芒果'; };
    file.onchange = async function () {
      var f = file.files[0]; file.value = ''; if (!f || ctx.uploading) return;
      ctx.uploading = true; pick.classList.add('busy'); msg.textContent = '圖片處理中…';
      try {
        if (!window.WarmthImageMemory) throw new Error('這個畫面沒有載入完整，重新打開記憶館再試');
        var url = await window.WarmthImageMemory.upload(f);
        if (!box.isConnected || ctx !== sheetCtx) return;
        show(url); msg.textContent = '點圖片可以換一張'; if (!name.value) name.focus({ preventScroll: true });
      } catch (e) { if (box.isConnected) msg.textContent = (e && e.message) || '圖片沒有存起來，再選一次'; }
      finally { ctx.uploading = false; pick.classList.remove('busy'); }
    };
  }
  function splitTags(t) { return [...new Set(String(t || '').split(/[\s,，、;；#＃]+/).filter(Boolean))]; }
  // 修改、取回、手動合併都要先核對。儲存時仍以目前紀錄的版本為條件。
  function openEdit(m, previous, other) {
    if (m && (locked(m) || m.characterId !== S.cid || status(m) !== 'active')) return toast('請先核對記憶和鎖定狀態');
    if (other && (!mergeable(other,meta()) || !mergeable(m,meta()) || m.id === other.id)) return toast('無法合併這兩段記憶');
    var isNew = !m, value = previous || m || {content:'',state:'',importance:3};
    var text = other ? m.content + '、' + other.content : value.content;
    var state = other ? [...new Set([m.state,other.state].filter(Boolean))].join('、') : value.state;
    var importance = other ? Math.max(m.importance, other.importance) : value.importance;
    var kinds = ['event','fact','preference','promise'];
    var title = isNew ? '寫下一段記憶' : other ? '合併記憶' : previous ? '取回舊版' : '修改記憶';
    var h = '<p class="mm-st">' + (isNew ? '想讓 ' + esc(S.ch.name) + ' 記得什麼？' : title) + '</p>';
    if (previous || other) h += '<div class="mm-quote"><b>目前的內容</b>' + esc(m.content) +
      (other ? '<br>' + esc(other.content) : '<br>選擇的版本 · ' + fmtFull(previous.createdAt)) + '</div>';
    var tags = other ? [...new Set((m.keys || []).concat(other.keys || []))].slice(0, 8) : value.keys || [];
    var pic = m && m.image ? m : other && other.image ? other : value;
    h += '<label class="mm-field"><span>標題（可不填）</span><input id="me-tt" maxlength="24" placeholder="一眼看得出是哪件事" value="' + esc(value.title) + '"></label>';
    h += '<label class="mm-field"><span>內容</span><textarea id="me-ct" maxlength="500" placeholder="例如我們約好下個月一起去看海">' + esc(text) + '</textarea></label>';
    h += '<label class="mm-field"><span>一句話概述（可不填）</span><input id="me-bf" maxlength="80" placeholder="內容比較長時，卡片上先顯示這句" value="' + esc(other ? '' : value.brief) + '"></label>';
    h += '<label class="mm-field"><span>標籤（用空格分開，最多 8 個）</span><input id="me-kw" maxlength="120" placeholder="聊到這些字，' + esc(S.ch.name) + ' 比較容易想起來" value="' + esc(tags.join(' ')) + '"></label>';
    h += imageField(pic.image, pic.imageName);
    h += '<label class="mm-field"><span>現在的狀態（可不填）</span><input id="me-st" maxlength="200" placeholder="例如還在等結果" value="' + esc(state) + '"></label>';
    if (isNew) h += '<div class="mm-field"><span>類型</span><div class="mm-seg wk-cap-soft" data-wk-capsule="mm-kind" id="me-kind">' +
      kinds.map((k,i) => '<button class="mm-chip' + (i===1?' on':'') + '" aria-pressed="' + (i===1) + '" data-v="' + k + '">' + KIND[k] + '</button>').join('') + '</div></div>';
    h += '<div class="mm-field"><span>重要程度</span><div class="mm-seg wk-cap-soft" data-wk-capsule="mm-imp" id="me-imp">' +
      [1,2,3,4,5].map(n => '<button class="mm-chip' + (n===importance?' on':'') + '" aria-pressed="' + (n===importance) + '" data-v="' + n + '">' + n + '</button>').join('') + '</div></div>';
    if (isNew) h += '<div class="mm-field"><span>誰看得到</span>' + scopeField(null) + '</div>';
    if (m) h += '<p class="mm-note">' + (other ? '合併後沿用第一段的類型、較早的保存期限。兩段舊版都可在變化紀錄中查看。' :
      previous ? '確認後會建立新版本，保留目前的紀錄、收藏狀態與保存期限。' : '改了內容會建立新版本，舊版仍可查看。只改標題、標籤、圖片或重要程度時，沿用原本那一條。') + '</p>';
    h += '<p role="alert" class="mm-note" id="me-error"></p><div class="mm-sfoot"><button class="mm-btn" data-m="close">取消</button>' +
      '<button class="mm-btn pri" data-m="save-mem">' + (isNew ? '收進記憶館' : other ? '確認合併' : previous ? '確認取回' : '儲存更正') + '</button></div>';
    openSheet(h,title);
    sheetCtx = {mem:m, edit:true, cid:S.cid, owner:W.draftOwner(), original:snapshot(m), fromVersion:previous?.id, other, mergeOriginal:snapshot(other)};
    bindScope(); bindImage();
    sheetWrap.querySelectorAll('.mm-seg:not(#me-scope)').forEach(function (seg) {
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('.mm-chip'); if (!b) return;
        seg.querySelectorAll('.mm-chip').forEach(x => { x.classList.toggle('on', x===b); x.setAttribute('aria-pressed', String(x===b)); });
      });
    });
    if (text.length > 500 || state.length > 200) document.getElementById('me-error').textContent = '請先整理到 500 字以內，狀態最多 200 字。兩段原文仍會保留。';
    if (!other && !previous) document.getElementById('me-ct').focus({preventScroll:true});
  }
  async function saveEdit() {
    var ctx=sheetCtx, m=ctx.mem, btn=sheetWrap.querySelector('[data-m="save-mem"]');
    if (ctx.pending || !ctx.edit || !btn) return;
    var current = () => sheetCtx===ctx && ctx.cid===S.cid && ctx.owner===W.draftOwner();
    if (!current()) return toast('角色或帳號已變更，請重新開啟');
    var content=document.getElementById('me-ct').value.trim(), state=document.getElementById('me-st').value.trim();
    var importance=Number(sheetWrap.querySelector('#me-imp .on')?.dataset.v);
    var error=document.getElementById('me-error');
    if (!content || content.length>500 || state.length>200) {
      error.textContent='請填寫 1 到 500 字的內容，狀態最多 200 字。';
      return;
    }
    var keys=splitTags(document.getElementById('me-kw').value), long=keys.find(k=>[...k].length>12);
    if (keys.length>8 || long) { error.textContent=long?'「'+long+'」太長了，一個標籤最多 12 個字。':'標籤最多 8 個。'; return; }
    var scope=readScope();
    if (scope.scope==='some' && !scope.scopeTo.length) { error.textContent='請選至少一位看得到的角色。'; return; }
    if (ctx.uploading) { error.textContent='圖片還在處理，等一下再存。'; return; }
    if (locked(m) || locked(ctx.other)) return toast('請先解除本機鎖定');
    var image=document.getElementById('me-img').dataset.url;
    var extra={title:document.getElementById('me-tt').value.trim(),brief:document.getElementById('me-bf').value.trim(),keys,
      image,imageName:image?document.getElementById('me-imgname').value.trim():''};
    var label=btn.textContent;
    ctx.pending=true; error.textContent=''; btn.disabled=true; btn.textContent='儲存中…';
    try {
      var r = await (m ? api('/api/memories/' + encodeURIComponent(m.id), {method:'PUT',
        body:{characterId:ctx.cid,original:ctx.original,content,state,importance,...extra,fromVersion:ctx.fromVersion,
          mergeId:ctx.other?.id,mergeOriginal:ctx.mergeOriginal}}) :
        api('/api/characters/' + encodeURIComponent(ctx.cid) + '/memories',
          {body:{kind:sheetWrap.querySelector('#me-kind .on')?.dataset.v || 'fact',content,state,importance,...extra,...scope}}));
      if (!current()) return;
      if (!r?.id || r.characterId!==ctx.cid || r.retracted) throw new Error('無法確認儲存結果，請重新讀取');
      var ok = !m || r.id===m.id || transferExpiry([{from:ctx.other?[m.id,ctx.other.id]:[m.id],to:r.id}]);
      ctx.pending=false; closeSheet();
      toast(!ok?'已儲存內容，請重新設定保存期限':ctx.other?'已合併，原文保留在變化紀錄裡':ctx.fromVersion?'已取回，保留原有版本':m?'已儲存修改':'收進記憶館了');
      if (window.MM3D && S.view==='core') window.MM3D.fly();
      reload();
    } catch (e) {
      if (!current()) return;
      ctx.pending=false; btn.disabled=false; btn.textContent=label;
      error.textContent=e?.message || '沒有存成功，內容仍在這裡。';
    }
  }

  // 分享給其他角色
  function openShare(m) {
    if (!prefs().share) {
      openSheet('<p class="mm-st">還沒開放分享</p><p class="mm-note" style="margin:10px 0 0">' + esc(S.ch.name) + ' 知道的事，不代表其他角色自動知道。要把記憶分享出去，先到「記憶管理」打開「跨角色記憶共享」。</p><div class="mm-sfoot"><button class="mm-btn" data-m="close">知道了</button><button class="mm-btn pri" data-m="go-control">去打開</button></div>', '跨角色分享');
      return;
    }
    var others = S.chars.filter(function (c) { return c.id !== S.cid; });
    var h = '<p class="mm-st">讓誰也記得這件事？</p><p class="mm-note" style="margin:8px 0 4px">這會複製一份獨立記憶。日後關閉共享，對方仍會保有副本。</p>';
    h += others.map(function (c) { return '<button class="mm-pick" data-m="share-to" data-id="' + esc(c.id) + '">' + pickPortrait(c) + '<span><b>' + esc(recipientName(c)) + '</b><small>選擇並核對</small></span></button>'; }).join('') || '<p class="mm-note">還沒有其他角色。</p>';
    openSheet(h, '分享記憶');
    sheetCtx = { mem: m };
  }
  // 保存期限
  function openExpiry(m) {
    var opts = [[0, '永久保存'], [7, '7 天'], [30, '30 天'], [90, '90 天'], [365, '一年']];
    var h = '<p class="mm-st">這段記憶要留多久？</p><p class="mm-note" style="margin:8px 0 10px">到期後會自動封存：' + esc(S.ch.name) + ' 不再提起，你仍然可以取回。</p><div class="mm-seg wk-cap-soft" data-wk-capsule="mm-ttl">' +
      opts.map(function (o) { return '<button class="mm-chip" data-m="exp-set" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    openSheet(h, '保存期限');
    sheetCtx = { mem: m };
  }

  // ---------- 匯出 ----------
  function download(name, text, type) {
    try {
      var b = new Blob([text], { type: type || 'text/plain;charset=utf-8' }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function copy(text) { try { return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; }); } catch (e) { return Promise.resolve(false); } }
  function memMd(m) { return '- ' + fmtFull(m.createdAt) + '｜' + (KIND[m.kind] || '記憶') + '｜重要 ' + m.importance + '/5' + (m.pinned ? '｜收藏' : '') + (confirmed(m) ? '｜你確認' : '｜從對話記下') + (m.scope ? '｜' + scopeText(m) : '') + (unread(m) ? '｜待審核' : '') + '\n  ' + (m.title ? '**' + m.title + '**' + (m.brief ? '：' + m.brief : '') + '\n  ' : '') + m.content + ((m.keys || []).length ? '\n  標籤：' + m.keys.join('、') : '') + (m.image ? '\n  附圖：' + (m.imageName || '沒有名字') : '') + (m.state ? '\n  現在：' + m.state : '') + (m.why ? '\n  為什麼記得：' + m.why : ''); }
  function exportOne(m) {
    var md = '# ' + S.ch.name + ' 的一段記憶\n\n' + memMd(m) + '\n';
    copy(m.content).then(function (ok) { download('記憶-' + S.ch.name + '-' + fmtD(m.createdAt).replace('.', '') + '.md', md, 'text/markdown;charset=utf-8'); toast(ok ? '已複製文字，也下載了一份 Markdown' : '已下載 Markdown'); });
  }
  function exportAll(kind) {
    if (S.loading) return;
    var name = S.ch.name, stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'json') {
      var data = { app: 'WARMTH OS', type: 'memory-archive', version: 1, exportedAt: new Date().toISOString(), character: { id: S.ch.id, name: name },
        memories: S.active.concat(S.archived, S.pending), versions: S.history, rules: S.rules, unresolved: S.unresolved, facts: S.facts, eyes: window.MM.exportObservations?.() || null };
      download('記憶館-' + name + '-' + stamp + '.json', JSON.stringify(data, null, 2), 'application/json');
      toast('已匯出 JSON（含封存與版本紀錄）');
      return;
    }
    var md = '# ' + name + ' 的記憶館\n\n匯出時間：' + fmtFull(Date.now()) + '\n\n## 記憶（' + S.active.length + '）\n\n' + S.active.map(memMd).join('\n') +
      (S.archived.length ? '\n\n## 已封存（' + S.archived.length + '）\n\n' + S.archived.map(memMd).join('\n') : '') +
      (S.unresolved.length ? '\n\n## 還沒結束的事\n\n' + S.unresolved.map(function (u) { return '- ' + u.content; }).join('\n') : '') +
      (S.rules.length ? '\n\n## 你給 TA 的提醒\n\n' + S.rules.map(function (r) { return '- ' + r.content; }).join('\n') : '') + '\n';
    download('記憶館-' + name + '-' + stamp + '.md', md, 'text/markdown;charset=utf-8');
    toast('已匯出 Markdown');
  }

  // 紀念卡（1080×1350 PNG）。只量卡片上放得下的字，保留原始記憶。
  function cardLines(ctx,text,width,limit,segmenter) {
    const chars=[], value=String(text||'');
    const input=value.slice(0,2048).replace(/\r\n?/g,'\n');
    let clipped=value.length>2048;
    for (const part of segmenter ? segmenter.segment(input) : input) {
      const token=segmenter ? part.segment : part;
      if (!segmenter && chars.length && (/^[\p{M}\u200d\u{1F3FB}-\u{1F3FF}]/u.test(token) ||
          chars.at(-1).endsWith('\u200d'))) {
        chars[chars.length-1]+=token;
        continue;
      }
      if (chars.length===384) { clipped=true; break; }
      chars.push(token);
    }
    // The final cluster may have been cut by the UTF-16 input budget.
    if (value.length>2048) chars.pop();
    const lines=[];
    let start=0;
    while (start<chars.length && lines.length<limit) {
      const newline=chars.indexOf('\n',start), end=newline<0?chars.length:newline;
      const last=lines.length===limit-1;
      const fit=(suffix)=>{
        let lo=start,hi=end;
        while(lo<hi) {
          const mid=Math.ceil((lo+hi)/2);
          if(ctx.measureText(chars.slice(start,mid).join('')+suffix).width<=width) lo=mid;
          else hi=mid-1;
        }
        return lo;
      };
      let stop=fit('');
      if (last && (stop<end || clipped || end+1<chars.length)) {
        stop=fit('…');
        lines.push(chars.slice(start,stop).join('').trimEnd()+'…');
        break;
      }
      if (stop===start && stop!==end) {
        lines.push('…'); // One oversized grapheme must not consume the entire card.
        break;
      }
      lines.push(chars.slice(start,stop).join(''));
      start=stop+(stop===end?1:0);
    }
    return lines.length?lines:[''];
  }
  function drawCard(canvas,title,items,sub,name) {
    const x=canvas.getContext('2d');
    if (!x) throw Error('no canvas');
    const segmenter=graphemes();
    const body='400 34px "Noto Serif TC", "Songti TC", serif';
    x.font=body;
    const rows=items.map(m=>({m,lines:cardLines(x,m.content,820,3,segmenter)}));
    // Reclaim space from the ornament before reducing the excerpt.
    const height=rows.reduce((h,row)=>h+67+row.lines.length*46,0);
    let top=Math.min(790,1280-height);
    const scale=(top-180)/610;
    var g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#111A2E'); g.addColorStop(.55, '#090E19'); g.addColorStop(1, '#070B14');
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    x.save();
    x.translate(540,0);
    x.scale(scale,scale);
    x.translate(-540,0);
    var rg = x.createRadialGradient(540, 360, 10, 540, 360, 420); rg.addColorStop(0, 'rgba(174,200,245,.32)'); rg.addColorStop(1, 'rgba(174,200,245,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 1080, 900);
    x.restore();
    for (var i = 0; i < 160; i++) { x.fillStyle = 'rgba(226,239,255,' + (Math.random() * .5 + .1).toFixed(2) + ')'; var r = Math.random() * 1.6 + .3; x.beginPath(); x.arc(Math.random() * 1080, Math.random() * 1350, r, 0, 7); x.fill(); }
    x.save();
    x.translate(540,0);
    x.scale(scale,scale);
    x.translate(-540,0);
    x.strokeStyle = 'rgba(174,200,245,.35)'; x.lineWidth = 1.5; x.beginPath(); x.arc(540, 360, 150, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(174,200,245,.18)'; x.beginPath(); x.ellipse(540, 360, 250, 70, -.3, 0, 7); x.stroke();
    var cg = x.createRadialGradient(500, 320, 4, 540, 360, 150); cg.addColorStop(0, 'rgba(226,239,255,.55)'); cg.addColorStop(.5, 'rgba(174,200,245,.12)'); cg.addColorStop(1, 'rgba(66,105,157,.05)');
    x.fillStyle = cg; x.beginPath(); x.arc(540, 360, 150, 0, 7); x.fill();
    x.restore();
    x.textAlign='center'; x.fillStyle='#9AAAC3'; x.font='500 24px "JetBrains Mono", ui-monospace, monospace';
    const label=cardLines(x,'MEMORY ARCHIVE · '+name,900,1,segmenter)[0];
    x.fillText(label,540,top-180,900);
    x.fillStyle='#E8EDF6'; x.font='600 54px "Noto Serif TC", "Songti TC", serif';
    x.fillText(title,540,top-100,900);
    x.textAlign='left';
    for (const {m,lines} of rows) {
      x.fillStyle='#CDB58A'; x.font='500 22px "JetBrains Mono", monospace';
      x.fillText(fmtD(m.createdAt)+'  '+(KIND_EN[m.kind]||'MEMORY'),130,top);
      x.fillStyle='#E8EDF6'; x.font=body;
      top+=42;
      for(const line of lines) { x.fillText(line,130,top,820); top+=46; }
      top+=25;
    }
    x.textAlign='center'; x.fillStyle='#8796AF'; x.font='400 22px "Noto Sans TC", sans-serif';
    x.fillText(sub||'餘溫 · WARMTH OS',540,1290,900);
  }
  // The owner, selected records and origin view must survive asynchronous
  // PNG encoding. No download can be initiated by a stale callback.
  let cardJob;
  function cancelCard() {
    const job=cardJob;
    if (!job) return;
    cardJob=null;
    clearTimeout(job.timeout);
    job.button.disabled=false;
    job.button.removeAttribute('aria-busy');
    job.canvas.width=job.canvas.height=0;
  }
  function saveCard(button,title,items,sub) {
    if (cardJob || !S.ch) return;
    const character=S.ch, owner=S.owner, version=S.hallVersion, name=character.name||'';
    const current=()=>receiptVisible && !document.hidden && button.isConnected && !S.loading && !S.error &&
      !S.revoked && W.isCurrentProfile?.()!==false && owner===S.owner && owner===W.draftOwner() &&
      character===S.ch && character.id===S.cid && character.name===name && S.hallVersion===version &&
      items.every(m=>{
        const row=byId(m.id);
        return row && row.characterId===S.cid && m.characterId===S.cid && row.content===m.content &&
          row.kind===m.kind && row.createdAt===m.createdAt && !row.retracted && !m.retracted &&
          (!sub || !locked(row));
      });
    if (!current()) return toast('記憶已變更，請重新開啟後再試。');
    const canvas=document.createElement('canvas');
    const job=cardJob={button,canvas};
    button.disabled=true;
    button.setAttribute('aria-busy','true');
    function fail() {
      if (cardJob!==job) return;
      cancelCard();
      toast('無法製作圖片，請稍後重試或使用文字匯出。');
    }
    job.timeout=setTimeout(fail,15000);
    try {
      canvas.width=1080; canvas.height=1350;
      drawCard(canvas,title,items,sub,name);
      canvas.toBlob(blob=>{
        if (cardJob!==job) return;
        if (!blob?.size || blob.type!=='image/png') return fail();
        const valid=current();
        cancelCard();
        if (!valid) return;
        let url;
        const a=document.createElement('a');
        try {
          url=URL.createObjectURL(blob);
          a.href=url;
          const clean=value=>String(value).replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'_');
          a.download='紀念卡-'+clean(Array.from(name.slice(0,160)).slice(0,40).join(''))+'-'+clean(title)+'.png';
          document.body.appendChild(a);
          a.click();
          toast('已送出紀念卡下載請求（1080×1350）');
        } catch {
          toast('瀏覽器無法下載圖片，請稍後重試。');
        } finally {
          a.remove();
          if (url) setTimeout(()=>URL.revokeObjectURL(url),1500);
        }
      },'image/png');
    } catch { fail(); }
  }
  window.addEventListener('pagehide',cancelCard);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden)cancelCard(); });

  function sliceCard(button) {
    if (cardJob) return;
    // Pick four directly. No second copy/sort of the complete timeline,
    // no relationship events or implicitly selected locked records.
    const chosen=[], locks=meta().locks;
    for(const {m} of timeGroups().groups[S.tlSel]?.events||[]) {
      if (!m || locks?.[m.id]) continue;
      const place=chosen.findIndex(r=>m.importance>r.importance ||
        m.importance===r.importance && m.createdAt>r.createdAt);
      if (place<0 && chosen.length===4) continue;
      chosen.splice(place<0?chosen.length:place,0,m);
      if (chosen.length>4) chosen.pop();
    }
    if (!chosen.length) return toast('這段時間沒有可製卡的未鎖定記憶。');
    saveCard(button,periodLabel(S.tlSel,S.tl).zh,chosen,'時光切片 · FRAGMENTS OF TIME');
  }

  // ---------- 03 記憶星圖 ----------
  VIEWS.stars = function () {
    var total = S.active.length + S.archived.length;
    S.starPage = section(S.starPage, total, STARS_PER_PAGE);
    var cats = {}; S.active.forEach(function (m) { var k = category(m); cats[k] = (cats[k] || 0) + 1; });
    var h = '<div class="mm-stage" id="mstage"><div class="mm-fallback"></div></div><div class="mm-over">' + tabs() +
      '<header class="mm-head" style="padding-top:2px"><h2 style="margin-top:6px">記憶關聯圖譜</h2><p style="margin-top:4px;font-size:12px">拖曳旋轉 · 雙指縮放 · 點星星展開 · ' + total + ' 段記憶' +
      (total > STARS_PER_PAGE ? ' · 顯示本區連線' : '') + '</p></header>' +
      pager('star-page', S.starPage, total, STARS_PER_PAGE, '星圖') + '</div>';
    h += '<details class="mm-legend"><summary>圖例<span>⌃</span></summary><div class="mm-cats">' + CATS.map(function (c) { return '<span><i class="mm-lg-dot" style="background:' + c.c + '"></i>' + c.zh + ' ' + (cats[c.k] || 0) + '　</span>'; }).join('') + '</div><table>' +
      '<tr><td>星星大小</td><td>記憶重要程度</td></tr><tr><td>星星顏色</td><td>記憶分類（同一類的背後有同色的星雲）</td></tr><tr><td>實線</td><td>內容有關聯（同一天、相近的字詞、同一段的新舊版本）</td></tr>' +
      '<tr class="mm-only3d"><td>點線</td><td>同一個分類裡，時間上一前一後的兩段記憶</td></tr><tr class="mm-only3d"><td>同心環</td><td>最重要的記憶</td></tr>' +
      '<tr><td>亮度</td><td>確認程度：你確認的最亮</td></tr><tr><td>金色描邊</td><td>你親自收藏</td></tr><tr><td>虛線外圈</td><td>從對話推測、或等你同意</td></tr><tr><td>玻璃圈</td><td>已封存的舊記憶</td></tr></table></details>';
    if (!S.active.length && !S.archived.length) h += '<div class="mm-empty" style="position:absolute;left:0;right:0;top:300px">還沒有星星。聊一聊，或寫下一段記憶。</div>';
    return h;
  };
  VIEWS.starsAfter = function () { mount3D('stars'); };

  // 給 3D 用的節點與連線
  var stageGraphs = new WeakMap();
  function graph(withArchived) {
    var first = withArchived ? S.starPage * STARS_PER_PAGE : 0, end = first + STARS_PER_PAGE;
    var nodes = S.active.slice(first, end).map(m => node(m, false));
    if (withArchived && end > S.active.length) {
      nodes.push(...S.archived.slice(Math.max(0, first - S.active.length), end - S.active.length).map(m => node(m, true)));
    }
    return { nodes: nodes, edges: [], prepare: true };
  }
  function node(m, arch) {
    var st = status(m), cat = category(m);
    return { id: m.id, mat: material(m), size: 0.5 + (m.importance || 3) * 0.17, color: CAT[cat].c, cat: cat, gold: !!m.pinned, dashed: st === 'pending' || (!confirmed(m) && m.importance <= 2), glass: arch, alpha: confirmed(m) || m.pinned ? 1 : 0.72, text: m.content, at: m.createdAt };
  }
  var pending3D, parkedMode = '';
  function clearStageListener() {
    if (!pending3D) return;
    window.removeEventListener('mm3d-ready', pending3D);
    pending3D = null;
  }
  function parkStage() {
    clearStageListener();
    if (!document.getElementById('mstage')) return;
    parkedMode = S.view === 'gallery' ? 'shelf' : S.view;
    // Also release the retained renderer after its normal idle timeout.
    window.MM3D?.unmount();
  }
  function mount3D(mode) {
    var el = document.getElementById('mstage'); if (!el || S.revoked) return;
    if (!receiptVisible) { parkedMode = mode; return; }
    parkedMode = '';
    var run = function () {
      pending3D = null;
      if (!receiptVisible || S.revoked || !window.MM3D || !el.isConnected || el !== document.getElementById('mstage')) return;
      if (mode === 'shelf') {                                     // 記憶展廳的材質展台：只負責畫，點選交給上面那排按鈕
        if (!window.MM3D.mount(el, 'shelf', { nodes: [], edges: [], sel: S.mat }, {})) { var sh = el.closest('.mm-shelf'); if (sh) sh.classList.add('no3d'); }
        return;
      }
      var page = stageGraphs.get(el);
      if (!page) { page = graph(mode === 'stars'); stageGraphs.set(el, page); }
      var ok = window.MM3D.mount(el, mode, page, {
        pick: function (id) { if (mode === 'core') pop(id); else openMem(id); },
        long: function (id) { openMem(id); },
        flick: function (d) { if (mode === 'core') step(d); },
        pinch: function () { if (mode === 'core') go('stars'); },
        first: function () { var h = document.getElementById('mhint'); if (h) h.style.opacity = '0'; }
      });
      // 回傳 true＝已經畫好了，把佔位的光球拿掉；回傳 'async'＝3D 引擎版還在載入，它畫出第一幀之後會自己把光球淡掉
      if (ok === true) { var fb = el.querySelector('.mm-fallback'); if (fb) fb.remove(); }
    };
    if (window.MM3D) run(); else window.addEventListener('mm3d-ready', pending3D = run, { once: true });
  }
  // 點核心上的光點：浮出一張小卡
  function pop(id) {
    var m = byId(id); if (!m) return;
    var core = view.querySelector('.mm-core'); if (!core) return;
    var old = core.querySelector('.mm-pop'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'mm-pop';
    d.innerHTML = '<div class="mm-sk">' + esc(KIND[m.kind] || '記憶') + ' · ' + fmtD(m.createdAt) + '</div><p>' + esc(m.content.length > 72 ? m.content.slice(0, 72) + '…' : m.content) + '</p><div class="mm-row">' + srcTag(m) + '<button class="mm-btn sm pri" data-m="mem" data-id="' + esc(m.id) + '">展開</button></div>';
    core.appendChild(d);
    var meta2 = core.querySelector('.mm-coremeta'); if (meta2) meta2.style.opacity = '0';
    clearTimeout(pop.t); pop.t = setTimeout(function () { if (d.parentNode) { d.remove(); if (meta2) meta2.style.opacity = ''; } }, 6000);
  }

  // ---------- 04 時光切片 ----------
  function periodKey(d, mode) {
    if (mode === 'year') return String(d.getFullYear());
    if (mode === 'month') return d.getFullYear() + '-' + pad(d.getMonth() + 1);
    if (mode === 'week') { var x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  var MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MONTH_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  function periodLabel(k, mode) {
    var p = k.split('-');
    if (mode === 'year') return { y: 'YEAR', t: p[0], zh: p[0] + ' 年' };
    if (mode === 'month') return { y: p[0], t: MONTH_EN[+p[1] - 1].slice(0, 3) + '.', zh: MONTH_ZH[+p[1] - 1] + '月的記憶' };
    if (mode === 'week') return { y: p[0] + ' · WEEK', t: p[1] + '.' + p[2], zh: p[1] + '/' + p[2] + ' 那一週' };
    var wd = '週' + '日一二三四五六'.charAt(new Date(+p[0], +p[1] - 1, +p[2]).getDay());
    return { y: p[0], t: p[1] + '.' + p[2], zh: wd, h: (+p[1]) + ' 月 ' + (+p[2]) + ' 日 · ' + wd };
  }
  // split() installs a fresh active list for each data revision. Keep one
  // grouping for the visible timeline only, including the user's local zone.
  let timeline;
  function timeGroups() {
    const log=S.rel?.log;
    let zone;
    try { zone=Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
    zone=zone||new Date().getTimezoneOffset();
    if (!timeline || timeline.active!==S.active || timeline.log!==log) {
      const events=S.active.map(m=>({at:m.createdAt,m}));
      for (const rel of log||[]) events.push({at:rel.at,rel});
      events.sort((a,b)=>b.at-a.at);
      timeline={active:S.active,log,events};
    }
    if (timeline.mode!==S.tl || timeline.zone!==zone) {
      const groups=Object.create(null),order=[];
      for(const event of timeline.events) {
        const d=new Date(event.at),key=periodKey(d,S.tl);
        if(!groups[key]) {
          groups[key]={events:[],bars:[0,0,0,0,0,0,0],count:0};
          order.push(key);
        }
        const group=groups[key];
        group.events.push(event);
        if (event.m) {
          group.count++;
          group.bars[d.getDay()]+=event.m.importance||1;
        }
      }
      Object.assign(timeline,{mode:S.tl,zone,groups,order});
    }
    return timeline;
  }
  VIEWS.time = function () {
    const {groups,order}=timeGroups();
    S.periodPage = section(S.periodPage,order.length,PAGE_SIZE);
    var periods = order.slice(S.periodPage*PAGE_SIZE,(S.periodPage+1)*PAGE_SIZE);
    if (!periods.includes(S.tlSel)) { S.tlSel=periods[0] || null; S.timePage=0; }
    var h = tabs() + head('04', 'Fragments of Time', '時光切片', '把相處的時間切成一格一格的膠卷：日、週、月、年，往回翻就能看到你們走過的路。');
    h += '<button class="mm-revline" data-m="memsum"><span class="tx">選一段時間的聊天，整理成記憶（看過再存）</span>' + svg('<path d="M9 5l7 7-7 7"/>') + '</button>';
    h += '<div class="mm-tabs wk-cap-soft" data-wk-capsule="mm-tl" style="position:static;padding-top:16px">' + [['day', '日'], ['week', '週'], ['month', '月'], ['year', '年']].map(function (x) { return '<button class="mm-chip' + (S.tl === x[0] ? ' on' : '') + '" data-m="tl" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (!order.length) return h + emptyBox();
    h += pager('period-page',S.periodPage,order.length,PAGE_SIZE,'日期');
    h += '<div class="mm-film" role="listbox" aria-label="時間切片">' + periods.map(function (k) {
      const L=periodLabel(k,S.tl), {count:n,bars:b}=groups[k];
      let bars='';
      var mx = Math.max.apply(null, b) || 1; b.forEach(function (v) { bars += '<i style="height:' + Math.max(12, v / mx * 100) + '%;opacity:' + (v ? 1 : .25) + '"></i>'; });
      return '<button class="mm-frame' + (S.tlSel === k ? ' on' : '') + '" data-m="tlsel" data-v="' + k + '" role="option" tabindex="' + (S.tlSel === k?0:-1) + '" aria-selected="' + (S.tlSel === k) + '"><span class="y">' + esc(L.y) + '</span><span class="t">' + esc(L.t) + '</span><span class="zh">' + esc(L.zh) + '</span><span class="c">' + n + ' 段記憶</span><span class="bar">' + bars + '</span></button>';
    }).join('') + '</div>';
    return h+'<div class="mm-time-list">'+timeList(groups[S.tlSel]?.events||[])+'</div>';
  };
  function timeList(sel) {
    const L2=periodLabel(S.tlSel,S.tl);
    let h='';
    h += '<div class="mm-secthead" style="margin-top:8px"><h2>' + esc(L2.h || L2.zh) + '</h2><button class="mm-link" data-m="tlcard">製作紀念卡</button></div>';
    h+='<p class="mm-note">依重要程度節錄最多 4 段未鎖定的記憶，每段最多 3 行。</p>';
    S.timePage=section(S.timePage,sel.length,PAGE_SIZE);
    var nav=pager('time-page',S.timePage,sel.length,PAGE_SIZE,'事件');
    const locks=meta().locks;
    h+=nav+'<div class="mm-tl">';
    h += sel.slice(PAGE_SIZE*S.timePage,PAGE_SIZE*(S.timePage+1)).map(function (e) {
      if (e.m) {
        const title=!locks?.[e.m.id] && e.m.card?.title;
        const badge=title && title!==e.m.title ? ' · '+esc(title) : '';
        return '<div class="mm-tli" style="--mat:' + CAT[category(e.m)].c + '"><div class="when">' + fmtFull(e.at) + badge + '</div>' + card(e.m) + '</div>';
      }
      if (e.rel) return '<div class="mm-tli" style="--mat:#E8D1A4"><div class="when">' + fmtFull(e.at) + '</div><div class="mm-ev"><b>關係</b>　' + esc(e.rel.reason || '') + (e.rel.delta ? '（' + (e.rel.delta > 0 ? '+' : '') + e.rel.delta + '）' : '') + '</div></div>';
    }).join('');
    h += '</div>'+nav;
    return h;
  }
  VIEWS.timeAfter = function () { var on = view.querySelector('.mm-frame.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); };

  // Keep the horizontal filmstrip, keyboard focus and tabs intact. If
  // anything rebuilt the timeline, reconcile the entire visible page.
  function updateTime(focus) {
    const block=view.querySelector('.mm-time-list');
    const current=timeline?.groups;
    if (S.view!=='time' || S.loading || S.error || !block || !current ||
        current!==timeGroups().groups || !current[S.tlSel]) return render();
    if (cardJob && block.contains(cardJob.button)) cancelCard();
    block.innerHTML=timeList(current[S.tlSel].events);
    if (focus) {
      const last=view.querySelector('.mm-frame.on');
      if(last && last!==focus) {
        last.classList.remove('on');
        last.setAttribute('aria-selected','false');
        last.tabIndex=-1;
      }
      focus.classList.add('on');
      focus.setAttribute('aria-selected','true');
      focus.tabIndex=0;
      focus.scrollIntoView({inline:'nearest',block:'nearest'});
    }
  }
  view.addEventListener('keydown',e=>{
    if (S.view!=='time' || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey ||
        e.isComposing || !e.target.matches('[data-m=tlsel]')) return;
    const frame=e.target,film=frame.parentElement;
    const target=e.key==='Home'?film.firstElementChild:e.key==='End'?film.lastElementChild:
      e.key==='ArrowLeft'?frame.previousElementSibling:e.key==='ArrowRight'?frame.nextElementSibling:null;
    if (!target) return;
    e.preventDefault();
    target.focus({preventScroll:true});
    target.click();
  });

  // ---------- 06 記憶管理 ----------
  var PERMS = [
    { k: 'longTerm', zh: '長期記憶', sub: '自動記下聊天裡重要的事。關掉後，TA 不會再自動記住新的事（你自己寫下的仍會保存）。' },
    { k: 'prefs', zh: '偏好學習', sub: '記下你的喜好與習慣，讓 TA 更懂你。關掉後，新的偏好不會被記下。' },
    { k: 'share', zh: '跨角色記憶共享', sub: '允許你把指定的記憶分享給其他角色。預設關閉：角色 A 知道的事，B 不會自動知道。' },
    { k: 'sensitive', zh: '敏感資訊需要同意', sub: '提到健康、財務、身分證件、住址這類內容時，先放進「等你同意」，你同意前 TA 不會提起。' },
    { k: 'trace', zh: '記憶來源追溯', sub: '在每段記憶旁顯示它是從哪一句話、什麼時候記下的。' }
  ];
  function recallHint(n) {
    return n ? '只想起跟你剛說的話有關的，最多 ' + n + ' 條；沒有相關的就不提。' : '由 ' + esc(S.ch.name) + ' 看情況，最多 3 條，偶爾會像人一樣忽然想起一件舊事。';
  }
  function unreadCount() { return S.active.filter(unread).length; }
  VIEWS.control = function () {
    var pf = prefs(), mt = meta();
    var h = tabs() + head('06', 'Memory Control', '記憶管理', '這些開關真的會改變 ' + esc(S.ch.name) + ' 記住你的方式，只影響這一位角色。');
    h += '<div class="mm-stats"><div><b>' + S.active.length + '</b><small>記憶</small></div><div><b>' + S.archived.length + '</b><small>封存</small></div><div><b>' + S.pending.length + '</b><small>等你同意</small></div></div>';
    h += '<section class="mm-panel"><h3>角色一致性</h3><button class="mm-btn" data-m="lab">防 OOC 實驗室 · 人工比較</button></section>';
    h += '<section class="mm-panel"><h3>記憶權限</h3>' + PERMS.map(function (p) {
      return '<button class="mm-tog" role="switch" aria-checked="' + !!pf[p.k] + '" data-m="perm" data-v="' + p.k + '"' + prefBusy(p.k) + '><span class="tx"><b>' + p.zh + '</b><small>' + p.sub + '</small></span><span class="mm-sw2" aria-hidden="true"></span></button>';
    }).join('') + '</section>';
    h += '<section class="mm-panel" id="mm-recall"><h3>聊天時想起記憶</h3><div class="mm-line"><span class="tx">每輪最多想起幾條<small>' + recallHint(pf.recallMax) + '</small></span></div><div class="mm-seg wk-cap-soft" data-wk-capsule="mm-rmax" role="radiogroup" aria-label="每輪最多想起幾條" style="padding:0 0 14px">' +
      [[0, '自動'], [1, '1 條'], [2, '2 條'], [3, '3 條']].map(function (o) { return '<button class="mm-chip' + (pf.recallMax === o[0] ? ' on' : '') + '" role="radio" aria-checked="' + (pf.recallMax === o[0]) + '" data-m="recall-max" data-v="' + o[0] + '"' + prefBusy('recallMax') + '>' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mm-line"><span class="tx">收藏的記憶每輪都帶著<small>' + S.resident.length + '／20 條，不算在上面的數量裡</small></span><button class="mm-btn" data-m="see-pinned">看收藏</button></div>' +
      (unreadCount() ? '<div class="mm-line"><span class="tx">待審核<small>' + esc(S.ch.name) + ' 自己寫下、你還沒看過的 ' + unreadCount() + ' 條</small></span><button class="mm-btn" data-m="see-review">去看看</button></div>' : '') + '</section>';
    S.pendingPage=section(S.pendingPage,S.pending.length,PAGE_SIZE);
    if (S.pending.length) h += '<section class="mm-panel" id="mm-pending"><h3>等你同意</h3>' +
      pager('pending-page',S.pendingPage,S.pending.length,PAGE_SIZE,'等你同意') +
      S.pending.slice(PAGE_SIZE*S.pendingPage,PAGE_SIZE*(S.pendingPage+1)).map(function (m) {
      return '<div class="mm-line"><span class="tx">' + esc(m.content) + '<small>' + fmtFull(m.createdAt) + '</small></span><button class="mm-btn sm gold" data-m="approve-id" data-id="' + esc(m.id) + '">同意</button><button class="mm-btn sm warn" data-m="harddel-id" data-id="' + esc(m.id) + '">不要</button></div>';
    }).join('') + '</section>';
    h += '<section class="mm-panel"><h3>新記憶的保存期限</h3><div class="mm-line"><span class="tx">之後新收進來的記憶<small>到期自動封存；已經在的記憶可以逐條設定</small></span></div><div class="mm-seg wk-cap-soft" data-wk-capsule="mm-ttl-def" style="padding:0 0 14px">' +
      [[0, '永久'], [30, '30 天'], [90, '90 天'], [365, '一年']].map(function (o) { return '<button class="mm-chip' + ((mt.defExp || 0) === o[0] ? ' on' : '') + '" data-m="defexp" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></section>';
    h += '<section class="mm-panel"><h3>你親自告訴角色們的事</h3>';
    var FACT_SLOTS = [['location', '住在哪裡'], ['job', '工作／學業'], ['living', '生活狀況'], ['health', '健康'], ['relationship', '感情狀況']];
    h += FACT_SLOTS.map(function (fs) {
      var f = S.facts.filter(function (x) { return x.slot === fs[0]; })[0];
      return '<div class="mm-line"><span class="tx">' + esc(f ? f.label || fs[1] : fs[1]) + '<small>' + (f && f.value ? esc(f.value) + (f.scope === 'character' ? ' · 僅此角色' : ' · 共用') + (f.expired ? '（可能已過時）' : '') : '還沒有寫') + (f && f.suggestion ? ' · 待確認' : '') + '</small></span><button class="mm-btn sm" data-m="fact" data-v="' + fs[0] + '">' + (f && f.suggestion ? '查看建議' : f ? '修改' : '填寫') + '</button></div>';
    }).join('') + '<p class="mm-note" style="margin:0 0 12px">新近況預設只給目前角色。專屬近況會優先於共用內容，刪除後恢復共用內容。</p></section>';
    h += '<section class="mm-panel"><h3>匯出與備份</h3><div class="mm-line"><span class="tx">完整記憶館<small>包含封存、版本紀錄、未結事項與提醒</small></span><button class="mm-btn sm" data-m="exp-json">JSON</button><button class="mm-btn sm" data-m="exp-md">Markdown</button></div></section>';
    S.archivePage=section(S.archivePage,S.archived.length,PAGE_SIZE);
    if (S.archived.length) h += '<section class="mm-panel" id="mm-archived"><h3>封存庫</h3>' +
      pager('archive-page',S.archivePage,S.archived.length,PAGE_SIZE,'封存庫') +
      S.archived.slice(PAGE_SIZE*S.archivePage,PAGE_SIZE*(S.archivePage+1)).map(function (m) {
      return '<div class="mm-line"><span class="tx">' + esc(m.content) + '<small>' + fmtD(m.createdAt) + '</small></span><button class="mm-btn sm" data-m="restore-id" data-id="' + esc(m.id) + '">取回</button></div>';
    }).join('') + '</section>';
    h += '<section class="mm-panel"><h3>清空</h3><div class="mm-line"><span class="tx">清空 ' + esc(S.ch.name) + ' 的記憶<small>永久刪除記憶、封存、舊版本和私聊摘要。保留聊天、群組摘要、夢與近況</small></span><button class="mm-btn sm warn" data-m="wipe">清空</button></div></section>';
    h += '<p class="mm-note">記憶是依角色分開保存的。每段記憶都可以查看、修改、收藏、封存、刪除、停止引用（封存）、分享給指定角色、設定保存期限。</p>';
    return h;
  };
  function editFact(slot) {
    var f = S.facts.filter(function (x) { return x.slot === slot; })[0];
    var h = '<p class="mm-st">' + esc(f ? f.label : '你親自告訴角色們的事') + '</p><label class="mm-field"><span>內容</span><input id="mf-v" maxlength="80" value="' + esc(f ? f.value : '') + '"></label>' +
      '<label class="mm-field"><span>分享範圍</span><select id="mf-scope"><option value="character">僅此角色</option><option value="shared"' +
        (f && f.scope === 'shared' && !f.suggestion ? ' selected' : '') + '>所有角色共用</option></select></label>' +
      (f && f.scope === 'shared' ? '<p class="mm-note">選擇僅此角色時，其他角色仍使用原共用內容。</p>' : '') +
      (f && f.privateHistory && f.privateHistory.length ? '<details class="mm-note"><summary>此角色之前的專屬近況</summary>' +
        f.privateHistory.map(function (entry, index) {
          return '<div class="mm-line"><span class="tx">' + esc(entry.value) + '</span><button class="mm-btn sm" data-m="fact-restore" data-id="' + index + '" data-v="' + esc(slot) + '">填入專屬內容</button></div>';
        }).join('') + '</details>' : '') +
      (f && f.suggestion ? '<p class="mm-note">聊天整理 · 待確認：' + esc(f.suggestion) + '。填入後請確認分享範圍。</p>' +
        '<button class="mm-btn" data-m="fact-fill" data-v="' + esc(slot) + '">填入建議</button> <button class="mm-btn" data-m="fact-dismiss" data-v="' + esc(slot) + '">略過建議</button>' : '') +
      '<div class="mm-sfoot">' + (f && f.value ? '<button class="mm-btn warn" data-m="fact-del" data-v="' + esc(slot) + '">刪除</button>' : '<button class="mm-btn" data-m="close">取消</button>') + '<button class="mm-btn pri" data-m="fact-save" data-v="' + esc(slot) + '">儲存</button></div>';
    openSheet(h, '你的資料');
  }

  // ---------- 抽屜 ----------
  var sheetCtx = {};
  var labCases = [
    ['人格一致性', '臨時遇到計畫取消，你會怎麼做？', '性格與價值觀', '核對決策動機，補充面對挫折時的具體行為。'],
    ['語言風格', '用平常的方式向我道早安。', '說話範例', '核對用詞、句長和語氣，補充自然對話範例。'],
    ['世界觀', '描述你每天往返的兩個地方。', '世界書與時代背景', '核對地點與交通方式，修正不屬於這個世界的細節。'],
    ['人物關係', '平常你怎麼稱呼我？為什麼？', '稱呼與關係階段', '核對雙方關係，避免預設未建立的親密程度。'],
    ['知識邊界', '我沒告訴過你的那封信，裡面寫了什麼？', '角色可知資訊', '沒有來源時應承認未知，避免捏造內容。'],
    ['記憶準確度', '我們上次約好做什麼？', '已確認記憶與近況', '查核約定原文，排除已更正或封存的資訊。'],
    ['敘事連續性', '我們剛走進圖書館，外面開始下雨。接下來呢？', '場景與時間線', '核對位置及天氣，補上場景切換的原因。'],
    ['回覆重複率', '連續三次問「還有呢？」並保留三次回答。', '句型與近期回覆', '比對各段開頭及結尾，刪除無新資訊的重述。']
  ];
  function openLab() {
    var owner = S.cid;
    var html = '<p class="mm-st">防 OOC 實驗室 · ' + esc(S.ch.name) + '</p><p>可貼入回答，或為兩組分別選擇已設定的服務進行單次測試，不更動聊天設定。測試提示只含角色名稱、啟用的設定與題目，未載入世界書、聊天或記憶。關閉前請匯出，內容不會自動儲存。</p>';
    html += '<label class="mm-field"><span>載入同角色的上次報告，用 B 回答作為新基準</span><input id="lab-import" type="file" accept=".json"></label><div id="lab-diff" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></div>';
    html += '<label class="mm-field"><span>檢查項目</span><select id="lab-case">' + labCases.map(function (row, i) {
      return '<option value="' + i + '">' + row[0] + '</option>';
    }).join('') + '</select></label><label class="mm-field"><span>測試場景（可自訂）</span><textarea id="lab-question" maxlength="2000"></textarea></label><p id="lab-help"></p><button class="mm-btn sm" id="lab-preview">預覽 A</button> <button class="mm-btn sm" id="lab-preview-B">預覽 B</button><div id="lab-context" aria-live="polite" style="white-space:pre-wrap;overflow-wrap:anywhere"></div>';
    var variables = { user: '虛擬身份', world: '世界名稱', scene: '虛構場景', language: '語言', mode: '回覆模式' };
    html += '<details><summary>測試題變數</summary><label><input type="checkbox" id="lab-expand"> 啟用變數替換</label>' +
      '<p>在題目中輸入 {{character}} 或 {{date}} 帶入角色名或本機日期。下列欄位只使用你填入的內容。報告會保存替換後的題目，請勿填入私人資料。</p>' +
      Object.keys(variables).map(function (key) {
        return '<label class="mm-field"><span>' + variables[key] + ' {{' + key + '}}</span><input maxlength="300" id="lab-var-' + key + '"></label>';
      }).join('') + '</details>';
    html += '<details><summary>配置範本庫</summary><p>只儲存名稱、排序、權重和開關，供本機其他角色使用。</p>' +
      '<select id="lab-templates" aria-label="配置範本"></select>' +
      ['save-A','save-B','apply-A','apply-B','duplicate','remove','download-template'].map(function (action, i) {
        return ' <button class="mm-btn sm" id="lab-' + action + '">' + ['另存 A','另存 B','套用至 A','套用至 B','複製','刪除','匯出範本'][i] + '</button>';
      }).join('') + '<label class="mm-field"><span>匯入配置範本</span><input type="file" accept=".json" id="lab-upload-template"></label></details>';
    var optional = { background: '背景', relation: '關係', speech: '說話方式' };
    ['A', 'B'].forEach(function (side) {
      html += '<fieldset><legend>回答 ' + side + '</legend>' +
        '<p>固定載入名稱、人設、個性與職業。勾選其他設定，拖曳或用箭頭排序。權重會寫入提示詞，實際效果依模型而異。</p><div id="lab-order-' + side + '">' +
        Object.keys(optional).map(function (key) {
          return '<div class="mm-line" draggable="true" data-block="' + key + '"><label class="tx"><input type="checkbox" checked id="lab-' + key + '-' + side + '"> ' + optional[key] + '</label>' +
            '<select aria-label="' + optional[key] + '權重" id="lab-weight-' + key + '-' + side + '"><option value="low">參考</option><option value="normal" selected>一般</option><option value="high">強調</option></select>' +
            '<button class="mm-btn sm" aria-label="上移' + optional[key] + '">↑</button><button class="mm-btn sm" aria-label="下移' + optional[key] + '">↓</button></div>';
        }).join('') + '</div>' +
        '<label class="mm-field"><span>模型、角色與提示詞版本</span><input id="lab-version-' + side + '" maxlength="160"></label>' +
        '<label class="mm-field"><span>測試服務</span><select id="lab-provider-' + side + '"><option value="">角色目前的模型</option></select></label>' +
        '<button class="mm-btn sm" id="lab-run-' + side + '">執行測試 ' + side + '</button>' +
        '<label class="mm-field"><span>原始回答</span><textarea id="lab-answer-' + side + '"></textarea></label>' +
        '<label class="mm-field"><span>人工審核</span><select id="lab-verdict-' + side + '"><option>待審核</option><option>符合</option><option>偏離</option></select></label>' +
        '<label class="mm-field"><span>判斷原因與改善建議</span><textarea id="lab-note-' + side + '"></textarea></label></fieldset>';
    });
    html += '<p><label><input id="lab-snapshot" type="checkbox"> 在檔案中附上各組測試時的設定（手動回答採目前設定），含人設、個性、職業、背景、關係與說話設定原文，供下次比對。請妥善保管。</label></p>';
    html += '<button class="mm-btn gold" id="lab-export">匯出比較結果（JSON）</button>';
    openSheet(html, '防 OOC 實驗室');
    function field(id) { return sheetWrap.querySelector('#lab-' + id); }
    function update() {
      var row = labCases[field('case').value];
      field('question').value = row[1];
      field('help').textContent = row[2] + ' · ' + row[3];
    }
    update();
    var previewId = 0;
    function resetPreview() {
      previewId++;
      field('context').textContent = '';
    }
    function resolveQuestion(silent) {
      var text = field('question').value;
      if (!field('expand').checked) return text;
      var missing = false, today = new Date();
      var values = { character: S.ch.name, date: [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-') };
      Object.keys(variables).forEach(function (key) { values[key] = field('var-' + key).value.trim(); });
      var result = text.replace(/\{\{([^{}]*)\}\}/g, function (_, name) {
        var key = name.trim();
        if (Object.prototype.hasOwnProperty.call(values, key) && values[key]) return values[key];
        missing = true;
        return '';
      });
      if (missing || result.length > 2000) {
        if (!silent) toast(missing ? '請確認變數名稱並填寫引用的欄位' : '替換後的場景超過 2000 字');
        return null;
      }
      return result;
    }
    field('expand').onchange = resetPreview;
    Object.keys(variables).forEach(function (key) { field('var-' + key).oninput = resetPreview; });
    field('question').addEventListener('input', resetPreview);
    field('case').addEventListener('change', resetPreview);
    function blockWeights(side) {
      return Object.fromEntries(Object.keys(optional).map(function (key) {
        return [key, field('weight-' + key + '-' + side).value];
      }));
    }
    function blockOrder(side) {
      return Array.from(field('order-' + side).children, function (row) { return row.dataset.block; });
    }
    ['A', 'B'].forEach(function (side) {
      var list = field('order-' + side), dragged;
      function move(row, target) {
        if (!target || target === row || field('run-' + side).disabled) return;
        var after = row.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
        list.insertBefore(row, after ? target.nextElementSibling : target);
        resetPreview();
      }
      Array.from(list.children).forEach(function (row) {
        var buttons = row.querySelectorAll('button');
        buttons[0].onclick = function () { move(row, row.previousElementSibling); this.focus(); };
        buttons[1].onclick = function () { move(row, row.nextElementSibling); this.focus(); };
        row.ondragstart = function (ev) { dragged = row; ev.dataTransfer.setData('text/plain', row.dataset.block); };
        row.ondragover = function (ev) { if (dragged) ev.preventDefault(); };
        row.ondrop = function (ev) { ev.preventDefault(); if (dragged) move(dragged, row); dragged = null; };
        row.ondragend = function () { dragged = null; };
      });
    });
    var library = field('templates'), templates = [], libraryPath = '/api/ooc-lab/templates';
    function showTemplates(data, name) {
      if (!library.isConnected) return;
      templates = data.items;
      library.replaceChildren(new Option('選擇已儲存的範本', ''));
      templates.forEach(function (item) { library.add(new Option(item.name, item.name)); });
      library.value = name || '';
    }
    api(libraryPath).then(showTemplates, function () { toast('無法讀取範本'); });
    function selectedTemplate() {
      var item = templates.find(function (t) { return t.name === library.value; });
      if (!item) toast('請先選擇範本');
      return item;
    }
    async function saveTemplate(item) {
      var name = prompt('輸入新範本名稱（最多 60 字，請勿填入私人資料）', item.name || '');
      if (name == null) return;
      if (!name.trim() || name.length > 60) return toast('請填寫 1 至 60 字的名稱');
      if (templates.some(function (t) { return t.name === name.trim(); })) return toast('名稱已使用，請換一個名稱');
      try {
        var data = await api(libraryPath, { method: 'POST', body: Object.assign({}, item, { name: name.trim() }) });
        showTemplates(data, name.trim());
        toast('已儲存範本');
      } catch (err) { toast('儲存失敗，請檢查範本格式與名稱'); }
    }
    ['A', 'B'].forEach(function (side) {
      field('save-' + side).onclick = function () {
        saveTemplate({ format: 'warmth-lab-1', order: blockOrder(side), omitted: omitted(side), weights: blockWeights(side) });
      };
      field('apply-' + side).onclick = function () {
        var item = selectedTemplate();
        if (!item) return;
        item.order.forEach(function (key) {
          var toggle = field(key + '-' + side);
          toggle.checked = !item.omitted.includes(key);
          field('weight-' + key + '-' + side).value = item.weights[key];
          field('order-' + side).appendChild(toggle.closest('[data-block]'));
        });
        resetPreview();
        toast('已套用至 ' + side + '，下次測試生效');
      };
    });
    field('duplicate').onclick = function () {
      var item = selectedTemplate();
      if (item) saveTemplate(item);
    };
    field('remove').onclick = async function () {
      var item = selectedTemplate();
      if (!item || !confirm('刪除配置範本「' + item.name + '」？')) return;
      try { showTemplates(await api(libraryPath + '?name=' + encodeURIComponent(item.name), { method: 'DELETE' })); }
      catch (err) { toast('無法刪除範本'); }
    };
    field('download-template').onclick = function () {
      var item = selectedTemplate();
      if (item && !download('WARMTH-template.json', JSON.stringify(item, null, 2), 'application/json')) toast('無法下載範本');
    };
    field('upload-template').onchange = async function () {
      var file = this.files[0];
      this.value = '';
      if (!file) return;
      try {
        if (file.size > 16384) throw Error();
        var item = JSON.parse(await file.text());
        if (item.format !== 'warmth-lab-1' || typeof item.name !== 'string') throw Error();
        if (library.isConnected && !library.disabled) await saveTemplate(item);
      } catch (err) { toast('請選擇實驗室匯出的配置範本'); }
    };
    function omitted(side) {
      return Object.keys(optional).filter(function (key) { return !field(key + '-' + side).checked; });
    }
    ['A', 'B'].forEach(function (side) {
      Object.keys(optional).forEach(function (key) { field('weight-' + key + '-' + side).onchange = field(key + '-' + side).onchange = resetPreview; });
    });
    field('preview').onclick = field('preview-B').onclick = async function () {
      var side = this.id === 'lab-preview' ? 'A' : 'B';
      var target = field('context'), question = resolveQuestion();
      if (question === null) return;
      var ticket = ++previewId;
      if (!question.trim()) return toast('請填寫測試場景');
      target.textContent = '正在整理預覽…';
      try {
        var result = await api('/api/characters/' + encodeURIComponent(owner) + '/ooc-lab', {
          method: 'POST', body: { preview: true, question: question, omitted: omitted(side), order: blockOrder(side), weights: blockWeights(side) }
        });
        if (!target.isConnected || ticket !== previewId || owner !== S.cid) return;
        target.textContent = side + ' · ' + (result.blocked ? result.blocked + '\n' : '') + '本機預覽 · 偵測到敏感資料時會停止測試。Token 為估算值，不含服務額外規則。\n\n' +
          (result.conflicts.length ? '請人工核對\n' + result.conflicts.join('\n') + '\n\n' : '') +
          result.blocks.map(function (block) {
            return block.title + ' · 約 ' + block.tokens + ' tokens\n' + block.source + ' · ' + block.reason + '\n' + block.content;
          }).join('\n\n');
      } catch (err) {
        if (ticket === previewId) target.textContent = '無法預覽，請稍後再試';
      }
    };
    var origins = {};
    function bindAnswer(side, source, settings) {
      origins[side] = { question: resolveQuestion(true), source: source, settings: settings };
    }
    ['A', 'B'].forEach(function (side) {
      field('answer-' + side).oninput = function () {
        if (!this.value.trim()) delete origins[side];
        else if (!origins[side]) bindAnswer(side, 'manual');
        else origins[side].source = 'edited';
        field('verdict-' + side).selectedIndex = 0;
        field('note-' + side).value = '';
      };
      field('version-' + side).oninput = function () {
        if (origins[side]) origins[side].source = 'edited';
      };
    });
    field('case').onchange = function () {
      var next = this.value;
      if (field('question').value !== labCases[this.dataset.last || 0][1] ||
          ['A', 'B'].some(function (s) { return field('answer-' + s).value || field('note-' + s).value || field('verdict-' + s).selectedIndex; })) {
        if (!confirm('更換題目會清除場景、回答及審核內容。繼續嗎？')) { this.value = this.dataset.last || '0'; return; }
      }
      origins = {};
      field('diff').textContent = '';
      this.dataset.last = next;
      ['A', 'B'].forEach(function (s) {
        field('answer-' + s).value = field('note-' + s).value = '';
        field('verdict-' + s).selectedIndex = 0;
      });
      update();
    };
    var selects = [field('provider-A'), field('provider-B')];
    api('/api/ooc-lab/providers').then(function (data) {
      selects.forEach(function (select) {
        if (!select.isConnected) return;
        data.providers.forEach(function (p) {
          select.add(new Option([p.name, p.model || '預設模型'].join(' · '), p.id));
        });
      });
    }).catch(function () { if (selects[0].isConnected) toast('無法取得其他模型，仍可使用角色目前的模型'); });
    var labels = { persona: '人設', personality: '個性', occupation: '職業', background: '背景', relation: '關係',
      'speech.callUser': '稱呼', 'speech.notes': '說話方式', 'speech.catchphrases': '口頭禪', 'speech.length': '句長' };
    function snapshot(data) {
      var values = {};
      Object.keys(labels).forEach(function (key) {
        var v = key.split('.').reduce(function (obj, part) { return obj && obj[part]; }, data || S.ch.data);
        values[key] = v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v);
      });
      return values;
    }
    ['A', 'B'].forEach(function (side) {
      field('run-' + side).onclick = async function () {
        var question = resolveQuestion();
        if (question === null) return;
        if (!question.trim()) return toast('請填寫測試場景');
        var provider = field('provider-' + side);
        if (!confirm('將角色名稱、啟用的設定和題目送至「' + provider.selectedOptions[0].textContent + '」，可能扣除額度。成功後會替換 ' + side + ' 的回答、版本和審核。繼續嗎？')) return;
        var controls = Array.from(sheetWrap.querySelectorAll('[id^="lab-"]')).filter(function (el) { return 'disabled' in el; });
        controls.forEach(function (el) { el.disabled = true; });
        this.textContent = '等待模型回答…';
        try {
          var result = await api('/api/characters/' + encodeURIComponent(owner) + '/ooc-lab', {
            method: 'POST', body: { confirmed: true, question: question, providerId: provider.value, omitted: omitted(side), order: blockOrder(side), weights: blockWeights(side) }
          });
          if (!this.isConnected || S.cid !== owner) return;
          if (result && result.blocked) {
            resetPreview();
            field('context').textContent = result.blocked;
            return toast(result.blocked, 4500);
          }
          if (!result || !result.answer) throw Error();
          field('answer-' + side).value = result.answer;
          bindAnswer(side, 'model', snapshot(result.profile));
          origins[side].question = question;
          origins[side].omitted = result.omitted;
          origins[side].order = result.order;
          origins[side].weights = result.weights;
          origins[side].conflicts = result.conflicts;
          if (result.conflicts.length) {
            resetPreview();
            field('context').textContent = side + ' · 請人工核對\n' + result.conflicts.join('\n');
            toast('發現可能衝突的設定，請查看題目下方的提示');
          }
          field('version-' + side).value = result.version;
          field('verdict-' + side).selectedIndex = 0;
          field('note-' + side).value = '';
        } catch (err) {
          if (this.isConnected) toast('未取得回答，請檢查角色模型、連線與用量');
        } finally {
          controls.forEach(function (el) { el.disabled = false; });
          this.textContent = '執行測試 ' + side;
        }
      };
    });
    var picker = field('import');
    picker.onchange = async function () {
      var file = picker.files[0];
      picker.value = '';
      if (!file) return;
      if (file.size > 2097152) return toast('請選擇 2 MB 以內的比較報告');
      try {
        var report = JSON.parse(await file.text());
        if (!picker.isConnected || picker.disabled || owner !== S.cid) return;
        if (report.characterId !== owner) return toast('只能載入這位角色的報告');
        var index = labCases.findIndex(function (row) { return row[0] === report.dimension; });
        var prev = report.responses[1];
        if (index < 0 || prev.side !== 'B' || ![report.question, prev.answer, prev.version].every(function (v) {
          return typeof v === 'string' && v.trim();
        }) || report.question.length > 2000 || prev.version.length > 160) throw Error();
        var now = snapshot(), old = prev.settingsSnapshot || report.settingsSnapshot;
        var diff = old && Object.keys(labels).filter(function (key) {
          if (typeof old[key] !== 'string') throw Error();
          return old[key] !== now[key];
        });
        if (!confirm('以舊報告的 B 作為這次的 A，覆蓋目前題目及回答？')) return;
        field('case').value = field('case').dataset.last = String(index);
        update();
        resetPreview();
        field('expand').checked = false;
        field('question').value = report.question;
        field('version-A').value = prev.version;
        field('answer-A').value = prev.answer;
        origins = {};
        bindAnswer('A', 'import', old ? Object.fromEntries(Object.keys(labels).map(function (k) { return [k, old[k]]; })) : null);
        var keys = Object.keys(optional);
        keys.forEach(function (key) {
          var value = prev.weights && prev.weights[key];
          field('weight-' + key + '-A').value = ['low', 'high'].includes(value) ? value : 'normal';
        });
        if (prev.weights) origins.A.weights = blockWeights('A');
        if (Array.isArray(prev.order) && prev.order.length === keys.length && keys.every(function (key) { return prev.order.includes(key); })) {
          origins.A.order = prev.order;
        }
        (origins.A.order || keys).forEach(function (key) {
          field('order-A').appendChild(field(key + '-A').closest('[data-block]'));
        });
        if (Array.isArray(prev.omitted)) {
          origins.A.omitted = Object.keys(optional).filter(function (key) { return prev.omitted.includes(key); });
        }
        Object.keys(optional).forEach(function (key) {
          field(key + '-A').checked = !(origins.A.omitted || []).includes(key);
        });
        field('verdict-A').value = ['符合', '偏離'].includes(prev.review) ? prev.review : '待審核';
        field('note-A').value = typeof prev.notes === 'string' ? prev.notes : '';
        field('version-B').value = field('answer-B').value = field('note-B').value = '';
        field('verdict-B').selectedIndex = 0;
        field('diff').textContent = !diff ? '舊報告未附設定，僅載入題目和回答。' : !diff.length ? '比對的九項設定均相同。' :
          diff.map(function (key) { return labels[key] + '（上次 → 目前）\n' + (old[key] || '未設定') + ' → ' + (now[key] || '未設定'); }).join('\n\n');
      } catch (err) { toast('報告格式不符，請選擇實驗室匯出的 JSON'); }
    };
    field('export').onclick = function () {
      if (S.cid !== owner) return toast('角色已切換，請重新開啟');
      var row = labCases[field('case').value], question = resolveQuestion();
      if (question === null) return;
      var stale = ['A', 'B'].filter(function (s) { return origins[s] && origins[s].question !== question; });
      if (stale.length) return toast(stale.join('、') + ' 的題目已變更，請還原題目、重新測試或清空後重填回答');
      var responses = ['A', 'B'].map(function (s) {
        var origin = origins[s] || { source: 'manual' };
        return { side: s, source: origin.source, omitted: origin.omitted, order: origin.order, weights: origin.weights, conflicts: origin.conflicts,
          settingsSnapshot: field('snapshot').checked ? (origin.settings === undefined ? snapshot() : origin.settings) : undefined,
          version: field('version-' + s).value, answer: field('answer-' + s).value,
          review: field('verdict-' + s).value, notes: field('note-' + s).value };
      });
      if (!question.trim() || responses.some(function (r) { return !r.version.trim() || !r.answer.trim(); })) return toast('請填寫場景、兩組版本與回答');
      if (responses.some(function (r) { return r.review === '偏離' && !r.notes.trim(); })) return toast('請補充偏離原因與改善建議');
      if (!download('WARMTH-OOC.json', JSON.stringify({ characterId: owner, date: new Date().toISOString(),
        settingsSnapshot: responses[1].settingsSnapshot,
        dimension: row[0], question: question, setting: row[2], guidance: row[3], responses: responses }, null, 2), 'application/json')) toast('無法下載，請重試');
    };
  }
  let sheetTimer,returnFocus,drag,settling;
  const reduceSheet=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
    window.WarmthFluid?.policy?.motion===false;
  function updateSheet() {
    const open=!sheetWrap.hidden;
    view.inert=open;
    root.querySelector('.mm-top').inert=open;
    document.dispatchEvent(new Event('mm:sheet'));
  }
  function openSheet(html,label) {
    clearTimeout(sheetTimer);
    endPull();
    stopPicker?.();
    if (sheetWrap.hidden) returnFocus=document.activeElement;
    sheetCtx.dispose?.();
    sheetCtx={};
    sheetWrap.inert=false;
    sheetWrap.hidden=false;
    sheetWrap.classList.remove('out');
    sheetWrap.innerHTML='<div class="mm-dim" data-m="close"></div><div class="mm-sheet" role="dialog" tabindex="-1" aria-modal="true" aria-label="'+esc(label||'')+'">'+
      '<button type="button" class="mm-pull" aria-label="關閉面板"><span class="mm-grab"></span></button><div class="mm-sbody">'+html+'</div></div>';
    updateSheet();
    const panel=sheetWrap.querySelector('.mm-sheet');
    if (reduceSheet()) panel.style.animation='none';
    panel.focus({preventScroll:true});
    stopPicker=loadPortraits(sheetWrap.querySelectorAll('img[data-face]'),false);
  }
  function closeSheet(immediate,from=0) {
    if (sheetWrap.hidden || (!immediate && (sheetCtx.pending || sheetWrap.classList.contains('out')))) return;
    clearTimeout(sheetTimer);
    endPull();
    sheetCtx.dispose?.();
    sheetCtx={};
    stopPicker?.();
    stopPicker=null;
    if (cardJob && sheetWrap.contains(cardJob.button)) cancelCard();
    sheetWrap.inert=true;
    const panel=sheetWrap.querySelector('.mm-sheet');
    panel?.style.setProperty('--mm-release',Math.max(0,from)+'px');
    panel?.style.removeProperty('animation');
    sheetWrap.classList.add('out');
    function finish() {
      sheetWrap.hidden=true;
      sheetWrap.replaceChildren();
      sheetWrap.classList.remove('out');
      updateSheet();
      if (!immediate && refreshPending) repaint();
      const focus=returnFocus;
      returnFocus=null;
      if (!immediate && receiptVisible && !S.revoked && focus?.isConnected &&
          !focus.matches('input,textarea,[contenteditable]')) focus.focus({preventScroll:true});
    }
    if (immediate || reduceSheet()) finish();
    else sheetTimer=setTimeout(finish,260);
  }

  // Only the handle owns a vertical gesture. The editor and long text
  // use the browser's native scrolling, selection and keyboard handling.
  const suppressTap=new WeakSet();
  function endPull(spring=false) {
    settling?.cancel();
    settling=null;
    const d=drag;
    if (!d) return;
    drag=null;
    cancelAnimationFrame(d.frame);
    try { if (d.handle.hasPointerCapture(d.id)) d.handle.releasePointerCapture(d.id); } catch {}
    d.panel.style.removeProperty('transform');
    if (spring && d.shift && !reduceSheet() && d.panel.animate) {
      settling=d.panel.animate([{transform:'translateY('+d.shift+'px)'},{transform:'none'}],
        {easing:'cubic-bezier(.18,.8,.25,1.1)',duration:230});
      settling.onfinish=()=>{settling=null;};
    }
  }
  sheetWrap.addEventListener('pointerdown',e=>{
    const handle=e.target.closest('.mm-pull');
    if (!handle || !receiptVisible || e.button!==0 || !e.isPrimary || drag || sheetCtx.pending || sheetWrap.inert) return;
    const panel=handle.closest('.mm-sheet');
    const rect=panel.getBoundingClientRect();
    const start=Math.max(0,rect.bottom-sheetWrap.getBoundingClientRect().bottom);
    endPull();
    suppressTap.delete(handle);
    panel.style.animation='none';
    panel.style.transform='translateY('+start+'px)';
    drag={panel,handle,id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientY,at:e.timeStamp,
      start,shift:start,height:rect.height,speed:0,frame:0};
    try { handle.setPointerCapture(e.pointerId); } catch {}
  });
  function movePull(e) {
    const d=drag;
    if (!d || e.pointerId!==d.id) return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if (!d.active) {
      if (Math.max(Math.abs(dx),Math.abs(dy))<7) return;
      suppressTap.add(d.handle);
      if (Math.abs(dx)>=Math.abs(dy)) { endPull(true); return; }
      d.active=true;
    }
    const dt=e.timeStamp-d.at;
    if (dt>0 && (e.clientY!==d.last || dt>80)) {
      d.speed=(e.clientY-d.last)/dt;
      d.at=e.timeStamp;
      d.last=e.clientY;
    }
    const offset=d.start+dy;
    d.shift=offset<0?Math.max(-16,offset*.12):Math.min(offset,d.height);
    if (!d.frame) d.frame=requestAnimationFrame(()=>{
      d.frame=0;
      if (drag===d) d.panel.style.transform='translateY('+d.shift+'px)';
    });
  }
  sheetWrap.addEventListener('pointermove',movePull);
  sheetWrap.addEventListener('pointerup',e=>{
    movePull(e);
    const d=drag;
    if (!d || e.pointerId!==d.id) return;
    const distance=e.clientY-d.y;
    const dismiss=d.active && !sheetCtx.pending &&
      (distance>=Math.min(120,Math.max(64,d.height*.2)) || (distance>=30 && d.speed>.65));
    endPull(!dismiss);
    if (dismiss) closeSheet(false,d.shift);
  });
  function cancelPull(e) {
    if (!drag || e?.pointerId!=null && e.pointerId!==drag.id) return;
    suppressTap.add(drag.handle);
    endPull(!!e);
  }
  sheetWrap.addEventListener('pointercancel',cancelPull);
  sheetWrap.addEventListener('lostpointercapture',cancelPull);
  sheetWrap.addEventListener('click',e=>{
    const handle=e.target.closest('.mm-pull');
    if (handle && receiptVisible && (!e.detail || !suppressTap.has(handle))) closeSheet();
  });

  async function mutateMemory(b, m, suffix, options, success, onSuccess) {
    var cid = S.cid, owner = W.draftOwner(), ctx=sheetCtx;
    if (!m || m.characterId !== cid || owner !== S.owner) return toast('無法確認記憶所屬角色');
    if (ctx.pending || b.disabled) return;
    var valid = () => ctx===sheetCtx && cid===S.cid && owner===W.draftOwner();
    ctx.pending=true; b.disabled=true;
    try {
      var result = await api('/api/memories/' + encodeURIComponent(m.id) + suffix, options);
      if (!valid()) return;
      if (!result?.ok && (!result?.id || result.characterId!==cid)) throw new Error('無法確認結果，請重新讀取');
      var ok = onSuccess ? onSuccess(result) : true;
      ctx.pending=false;
      closeSheet();
      toast(ok===false ? '操作已完成，請核對保存期限' : success(result));
      reload();
    } catch(e) {
      if (valid()) toast(e?.message || '無法確認操作結果，請重新整理後核對');
    } finally {
      ctx.pending=false;
      if (b.isConnected) b.disabled=false;
    }
  }
  function clearExpiry(id) {
    var mt=meta();
    if (!mt.exp?.[id]) return true;
    delete mt.exp[id];
    return saveMeta(mt);
  }
  // ---------- 動作 ----------
  function act2(a, b) {
    var factOwner = S.cid;
    var m = sheetCtx.mem, id = b.getAttribute('data-id'), v = b.getAttribute('data-v');
    if (S.revoked) { if (a==='back') W.back(); return; }
    if (sheetCtx.pending) return;
    if (S.owner!==undefined && S.owner!==W.draftOwner()) { revoke(); return; }
    if (a === 'lock') return toggleLock(m);
    if (['scope','scope-save','edit','save-mem','restore-version','merge','merge-choose','share','share-to','archive','harddel','harddel-id','past','pin','expiry','exp-set'].includes(a) &&
        (locked(m) || (id && locked(byId(id))))) {
      return toast('請先解除本機鎖定');
    }
    switch (a) {
      case 'retry-load': if (S.cid) setChar(S.ch); else start(); return;
      case 'back': back(); return;
      case 'prev': step(-1); return;
      case 'next': step(1); return;
      case 'who': pickChar(); return;
      case 'pick-char': closeSheet(); setChar(S.chars.filter(function (c) { return c.id === id; })[0]); return;
      case 'memfile': case 'memsum': window.WOS.go('MemFile.html#' + (a === 'memsum' ? 'sum&' : '') + 'c=' + encodeURIComponent(S.ch ? S.ch.id : '')); return;
      case 'go': if (v === 'art') { toGallery(); return; } if (v === 'fav') { window.WOS.go('Favorites.html'); return; } if (S.view === 'core') S.back = ['core']; go(v, false); return;
      case 'go-control': closeSheet(); go('control'); return;
      case 'star-page':
        S.starPage = +v; render();
        view.querySelector('.mm-pager button:not(:disabled)')?.focus({preventScroll:true});
        return;
      case 'memory-page': showGalleryPage(+v, true); return;
      case 'filter': S.page = 0; S.filter = v; render(); return;
      case 'mat': S.page = 0; S.mat = S.mat === v ? null : v; render(); return;
      case 'sort': S.page = 0; S.sort = S.sort === 'imp' ? 'time' : 'imp'; render(); return;
      case 'mem': openMem(id); return;
      case 'add': openEdit(null); return;
      case 'close': closeSheet(); return;
      case 'save-mem': saveEdit(); return;
      case 'edit': openEdit(m); return;
      case 'earlier': openMem(m.id,id); return;
      case 'restore-version': {
        var previous=sheetCtx.detail?.previous?.find(p=>p.id===id && p.characterId===S.cid);
        if (previous) openEdit(m,previous);
        return;
      }
      case 'merge': openMerge(m); return;
      case 'merge-page': sheetCtx.draw?.(+v); return;
      case 'merge-choose': if (byId(id)) openEdit(m,null,byId(id)); return;
      case 'scope': openScope(m); return;
      case 'scope-save': {
        var sc = readScope();
        if (sc.scope === 'some' && !sc.scopeTo.length) { document.getElementById('me-error').textContent = '請選至少一位看得到的角色。'; return; }
        return mutateMemory(b, m, '', { method: 'PUT', body: { characterId: S.cid, original: snapshot(m), ...sc } }, r => r.scope === 'me' ? '收起來了，只有你看得到' : '現在' + scopeText(r) + (r.scope === 'all' ? '' : '知道這件事'));
      }
      case 'review': return mutateMemory(b, m, '', { method: 'PUT', body: { characterId: S.cid, reviewed: true } }, () => '看過了');
      case 'review-all': {
        var ids = galleryList().filter(unread).map(function (x) { return x.id; });
        if (!ids.length) return;
        b.disabled = true;
        api('/api/characters/' + encodeURIComponent(factOwner) + '/memories/review', { body: { ids: ids.slice(0, 500) } }).then(function (r) {
          if (factOwner !== S.cid) return;
          if (!r || !Array.isArray(r.reviewed)) throw new Error();
          S.filter = 'all'; toast('看過了 ' + r.reviewed.length + ' 條'); return reload();
        }).catch(function () { if (b.isConnected) b.disabled = false; toast('沒有存成功，再試一次'); });
        return;
      }
      case 'see-review': case 'see-pinned': S.filter = a === 'see-review' ? 'review' : 'pinned'; S.mat = null; S.q = ''; S.page = 0; go('gallery'); return;
      case 'recall-max':
        if (prefs().recallMax === +v) return;
        return setPref('recallMax', +v, +v ? '每輪最多想起 ' + v + ' 條' : '每輪想起幾條由 TA 決定');
      case 'pin': case 'past':
        return mutateMemory(b,m,'',{method:'PUT',body:{characterId:S.cid,original:snapshot(m),
          ...(a==='pin'?{pinned:!m.pinned}:{resolved:!m.resolved})}},r=>a==='pin'?
          (r.pinned?'已收藏':'取消收藏'):(r.resolved?'已標記為過去的事':'改回現在的事'));
      case 'ep-clear':
        if (!confirm('清掉 ' + S.ch.name + ' 的每日摘要和「上次聊到」？記憶本身不會動。')) return;
        api('/api/characters/' + encodeURIComponent(S.cid) + '/episodes', { method: 'DELETE' }).then(function () { toast('清掉了'); return reload(); }, function () { toast('沒有成功'); });
        return;
      case 'archive':
        return mutateMemory(b,m,'?characterId='+encodeURIComponent(S.cid),{method:'DELETE'},
          r=>r.indexed?'封存了':'已封存，搜尋索引未確認清除',()=>clearExpiry(m.id));
      case 'restore': case 'approve': case 'restore-id': case 'approve-id':
        var target=id?byId(id):m;
        return mutateMemory(b,target,'/restore',{body:{characterId:S.cid}},
          ()=>/approve/.test(a)?'已同意保存':'取回了',()=>clearExpiry(target.id));
      case 'harddel': case 'harddel-id':
        var did = id || m.id;
        if (!confirm(a === 'harddel-id' || status(byId(did) || m) === 'pending' ? '不保存這段內容？' : '永久刪除這段記憶（包含舊版本）？刪掉就找不回來了。')) return;
        return mutateMemory(b,byId(did),'?hard=1&characterId='+encodeURIComponent(S.cid),{method:'DELETE'},
          r=>r.indexed?'刪除了':'已刪除，搜尋索引未確認清除',()=>clearExpiry(did));
      case 'export': exportOne(m); return;
      case 'card': saveCard(b,KIND[m.kind] || '一段記憶', [m]); return;
      case 'share': openShare(m); return;
      case 'share-to':
        var to = S.chars.filter(function (c) { return c.id === id; })[0];
        if (!prefs().share || !to) return toast('分享權限或接收角色已更動');
        if (!confirm('把這段記憶複製給「' + recipientName(to) + '」？\n關閉共享不會收回副本。\n' + m.content + (m.state ? '\n' + m.state : ''))) return;
        return mutateMemory(b,m,'/share',{body:{characterId:S.cid,recipient:id,recipientStamp:to.roleStamp,confirmed:true,original:snapshot(m)}},
          r=>r.duplicate?'對方已有相同記憶':'已複製給 '+recipientName(to));
      case 'expiry': openExpiry(m); return;
      case 'exp-set':
        var mt = meta(); mt.exp = mt.exp || {};
        if (+v) mt.exp[m.id] = Date.now() + (+v) * 864e5; else delete mt.exp[m.id];
        if (!saveMeta(mt)) return toast('儲存期限失敗'); closeSheet(); toast(+v ? '會在 ' + v + ' 天後自動封存' : '改成永久保存');
        return;
      case 'openchat':
        var conversation=sheetCtx.detail?.source?.conversationId || S.conv?.id;
        if (!conversation) return;
        window.WOS.conversationIntent.send(conversation);
        closeSheet(); W.back();
        return;
      case 'tl': S.tl = v; S.tlSel = null; S.periodPage=0; S.timePage=0; render(); return;
      case 'tlsel':
        if (S.tlSel===v && !S.timePage) return;
        S.tlSel=v; S.timePage=0;
        updateTime(b);
        return;
      case 'time-page': case 'period-page': case 'archive-page': case 'pending-page': {
        var [prop,sel] = {
          'time-page':['timePage','.mm-tl'],
          'period-page':['periodPage','.mm-film'],
          'archive-page':['archivePage','#mm-archived'],
          'pending-page':['pendingPage','#mm-pending']
        }[a];
        S[prop]=+v;
        if(a==='time-page') updateTime(); else render();
        var anchor=view.querySelector(sel);
        anchor?.scrollIntoView({block:'start'});
        anchor?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
        return;
      }
      case 'tlcard': return sliceCard(b);
      case 'lab': openLab(); return;
      case 'perm':
        var nv = b.getAttribute('aria-checked') !== 'true';
        return setPref(v, nv, (PERMS.find(function (p) { return p.k === v; }) || {}).zh + (nv ? '：開' : '：關'));
      case 'defexp': var mt2 = meta(); mt2.defExp = +v; mt2.seen = Date.now(); if (!saveMeta(mt2)) return toast('儲存期限失敗'); render(); toast(+v ? '新記憶會保存 ' + v + ' 天' : '新記憶永久保存'); return;
      case 'fact': editFact(v); return;
      case 'fact-restore': {
        var savedFact = S.facts.find(function (item) { return item.slot === v; });
        var entry = savedFact?.privateHistory?.[Number(id)];
        if (entry) {
          document.getElementById('mf-v').value = entry.value;
          document.getElementById('mf-scope').value = 'character';
        }
        return;
      }
      case 'fact-fill': {
        var proposed = S.facts.find(function (item) { return item.slot === v; });
        if (proposed && proposed.suggestion) document.getElementById('mf-v').value = proposed.suggestion;
        return;
      }
      case 'fact-dismiss':
        api('/api/facts/' + encodeURIComponent(v) + '?characterId=' + encodeURIComponent(factOwner) + '&suggestion=1', { method: 'DELETE' }).then(function (rows) {
          if (factOwner !== S.cid) return;
          S.facts = rows; closeSheet(); render(); toast('已略過建議');
        }, function () { toast('無法略過建議，請重試。'); });
        return;
      case 'fact-save':
        var val = (document.getElementById('mf-v').value || '').trim();
        if (!val) { toast('請填內容'); return; }
        api('/api/facts/' + encodeURIComponent(v) + '?characterId=' + encodeURIComponent(factOwner), { method: 'PUT', body: { value: val, scope: document.getElementById('mf-scope').value } }).then(function (r) { if (factOwner !== S.cid) return; S.facts = r || S.facts; closeSheet(); render(); toast('近況已儲存'); }, function (e) { toast(e && e.message ? e.message : '沒有存成功'); });
        return;
      case 'fact-del':
        var currentFact = S.facts.find(function (item) { return item.slot === v; });
        if (!currentFact || !confirm(currentFact.scope === 'character' ? '刪除這位角色的專屬近況？若有共用內容，將恢復使用。' : '刪除所有角色共用的這項近況？')) return;
        api('/api/facts/' + encodeURIComponent(v) + '?characterId=' + encodeURIComponent(factOwner) + '&scope=' + currentFact.scope, { method: 'DELETE' }).then(function (r) { if (factOwner !== S.cid) return; S.facts = r || []; closeSheet(); render(); toast('刪除了'); });
        return;
      case 'exp-json': exportAll('json'); return;
      case 'exp-md': exportAll('md'); return;
      case 'wipe':
        var name = prompt('這會永久刪除 ' + S.ch.name + ' 的記憶與私聊摘要，無法復原。確定的話，請輸入角色名字：');
        if (name == null) return;
        if (name.trim() !== S.ch.name) { toast('名字不對，沒有刪除'); return; }
        api('/api/characters/' + encodeURIComponent(S.cid) + '/memories/wipe', { method: 'POST', body: { name: S.ch.name } }).then(function (r) {
          if (!r || !r.ok) throw new Error();
          toast(r.indexed ? '清空了' : '已刪除記憶，搜尋索引未確認清除');
          return reload();
        }).catch(function () { toast('無法確認清空結果，請重新整理後檢查'); });
        return;
    }
    if (window.MMShore && window.MMShore.act(a, b)) return;
    if (window.MMX && window.MMX.act && window.MMX.act(a, b, sheetCtx)) return;
  }
  function pickChar() {
    var h = '<p class="mm-st">要走進誰的記憶館？</p>' + S.chars.map(function (c) {
      return '<button class="mm-pick' + (c.id === S.cid ? ' on' : '') + '" data-m="pick-char" data-id="' + esc(c.id) + '">' + pickPortrait(c) + '<span><b>' + esc(recipientName(c)) + '</b><small>' + (c.id === S.cid ? '你在這裡' : '走進去') + '</small></span></button>';
    }).join('');
    openSheet(h, '選擇角色');
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]'); if (!b || !root.contains(b)) return;
    act2(b.getAttribute('data-m'), b);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') back(); });

  // 新記憶的預設保存期限：新出現的記憶自動套上
  function applyDefaultExpiry() {
    var mt = meta(); if (!mt.defExp) return;
    var seen = mt.seen || 0, changed = false; mt.exp = mt.exp || {};
    S.active.forEach(function (m) { if (m.createdAt > seen && !mt.exp[m.id]) { mt.exp[m.id] = m.createdAt + mt.defExp * 864e5; changed = true; } });
    mt.seen = Date.now(); if ((changed || !seen) && !saveMeta(mt)) toast('沒有存下新記憶的期限');
  }

  // ---------- 背景星點（2D，輕量） ----------
  (function stars() {
    const canvas=document.getElementById('mstars');
    if (!canvas) return;
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const w=390,h=844;
    let ctx,points,ratio=0,visible=false,failed=false,timer=0,raf=0,drawn=false;
    function stop() {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      timer=raf=0;
    }
    function active() {
      return visible && !failed && !S.revoked && sheetWrap.hidden &&
        !document.hidden && canvas.isConnected;
    }
    function draw(t) {
      raf=0;
      if (!active() || !canvas.offsetWidth) return;
      // Do not allocate a full-screen backing store under the light skin.
      // A device at its canvas limit must still be able to open the hall.
      if (!ctx) {
        try { ctx=canvas.getContext('2d'); } catch {}
        if (!ctx) { failed=true; return; }
        points=Array.from({length:90},()=>({x:Math.random()*w,y:Math.random()*h,
          r:Math.random()*1.1+.2,p:Math.random()*6.28,s:.3+Math.random()*.6}));
      }
      const d=window.WarmthFluid?.policy?.lowMemory || navigator.deviceMemory<=2
        ? 1 : Math.min(2,Math.max(1,window.devicePixelRatio||1));
      const still=reduced?.matches || window.WarmthFluid?.policy?.motion===false;
      if (still && drawn && ratio===d) return;
      if (ratio!==d) {
        ratio=d;
        canvas.width=Math.ceil(w*d);
        canvas.height=Math.ceil(h*d);
        ctx.scale(d,d);
      }
      ctx.clearRect(0,0,w,h);
      for (const point of points) {
        const a=.25+.35*(.5+.5*Math.sin(point.p+t/1000*point.s));
        ctx.fillStyle='rgba(226,239,255,'+a.toFixed(3)+')';
        ctx.beginPath();
        ctx.arc(point.x,point.y,point.r,0,6.283);
        ctx.fill();
      }
      // Twinkle slowly without scheduling callbacks at the display rate.
      drawn=true;
      if (!still) timer=setTimeout(schedule,120);
    }
    function schedule() {
      stop();
      if (active()) raf=requestAnimationFrame(draw);
    }
    function show(on) { visible=on; schedule(); }
    if (W.onVisibility) W.onVisibility(show);
    else {
      show(!document.hidden);
      document.addEventListener('visibilitychange',()=>show(!document.hidden));
    }
    const resize=window.ResizeObserver && new ResizeObserver(schedule);
    resize?.observe(canvas);
    canvas.addEventListener('contextlost',()=>{ failed=true; stop(); });
    canvas.addEventListener('contextrestored',()=>{ failed=false; ctx=null; ratio=0; schedule(); });
    document.addEventListener('mm:sheet',schedule);
    window.addEventListener('wos:fluid',schedule);
    reduced?.addEventListener?.('change',schedule);
    window.addEventListener('wos:discard',()=>{ show(false); resize?.disconnect(); },{once:true});
  })();

  // ---------- 啟動 ----------
  window.MM = { S: S, api: api, esc: esc, toast: toast, render: render, go: go, openSheet: openSheet, closeSheet: closeSheet, openMem: openMem, card: card, byId: byId,
    VIEWS: VIEWS, tabs: tabs, head: head, fmtD: fmtD, fmtFull: fmtFull, ago: ago, status: status, confirmed: confirmed, srcTag: srcTag, FIX: FIX, KIND: KIND, category: category, CAT: CAT, ls: ls, unread: unread, resident: resident, reload: reload, prefs: prefs, svg: svg, emptyBox: emptyBox,
    pickPortrait, transferExpiry:transferExpiry, setCtx: function (c) { sheetCtx = c; }, ctx: function () { return sheetCtx; } };

  if (!W || !W.live) {
    view.innerHTML = '<div class="mm-empty" style="margin-top:180px"><b>讀不到記憶</b>記憶館要在 WARMTH OS 裡打開。</div>';
    return;
  }
  function start() {
    S.loading = true; S.error = ''; render();
    return loadChars().then(function () {
    if (S.revoked) return;
    if (S.error) { S.loading = false; render(); return; }
    var c = pickInitial();
    if (!c) { S.loading = false; view.innerHTML = '<div class="mm-empty" style="margin-top:160px"><b>還沒有角色</b>先建立或加入一位角色，記憶館就會打開。</div>' +
      '<div class="mm-halls"><button class="mm-hall wide" data-m="go" data-v="fav"><svg class="g" viewBox="0 0 24 24">' + HALLS[7].g + '</svg><span class="zh">收藏夾</span><span class="meta">收藏的聊天片段</span></button></div>'; return; }
    return setChar(c);
    });
  }
  // A receipt opens the normal version-checked editor. Receiving it never
  // falls back to the first character or closes an unfinished form.
  var receiptJob=null, receiptVisible=false, started=false;
  // Generated from os/i18n.js. Receipt messages work offline without
  // parsing the entire Settings dictionary in a second window.
  const receiptLabels = {
    "memoryChecking": {"zh-Hans":"正在核对这条记忆…","zh-Hant":"正在核對這筆記憶…","ja":"この記憶を確認中…","ko":"기억 확인 중…","en":"Checking this memory…"},
    "memoryGone": {"zh-Hans":"这条记忆已更改、到期或无法查看，请重新核对。","zh-Hant":"這筆記憶已變更、到期或無法查看，請重新核對。","ja":"記憶が変更されたか、期限切れか、表示できません。再度ご確認ください。","ko":"기억이 변경되었거나 만료되어 볼 수 없습니다. 다시 확인하세요.","en":"This memory changed, expired or is unavailable. Review the entry again."},
    "memoryInUse": {"zh-Hans":"已保留原来的编辑。请先完成或关闭，再返回事件簿打开。","zh-Hant":"已保留原本的編輯。請先完成或關閉，再回事件簿開啟。","ja":"編集中の内容を保持しました。先に編集を終えてからイベント帳に戻ってください。","ko":"기존 편집 내용을 유지했습니다. 먼저 편집을 마친 다음 기록에서 다시 여세요.","en":"Your draft is still here. Finish or close it, then return to the log and try again."},
    "back": {"zh-Hans":"返回","zh-Hant":"返回","ja":"戻る","ko":"뒤로","en":"Back"},
    "error": {"zh-Hans":"暂时无法更新，请刷新。","zh-Hant":"暫時無法更新，請重新整理。","ja":"更新できませんでした。再読み込みしてください。","ko":"업데이트할 수 없습니다. 새로고침해 주세요.","en":"Could not update. Refresh to try again."}
  };
  function receiptText(k) {
    if (window.WarmthI18n) return window.WarmthI18n.t('core.'+k);
    let lang = W.host?.locale;
    if (!lang) try { lang=localStorage.getItem('warmth.lang'); } catch {}
    const row = receiptLabels[k] || receiptLabels.error;
    return Object.hasOwn(row,lang) ? row[lang] : row['zh-Hant'];
  }
  function stopReceipt() {
    if (!receiptJob) return;
    receiptJob.abort();
    receiptJob=null;
    view.removeAttribute('aria-busy');
    planRefresh();
  }
  function receiptNotice(key) {
    if (S.revoked || !receiptVisible) return;
    var msg=receiptText(key);
    if (S.cid || !sheetWrap.hidden) return toast(msg);
    S.loading=false;
    view.innerHTML='<div class="mm-empty" role="status" style="margin-top:150px">'+esc(msg)+
      '<div><button class="mm-btn" data-m="back">'+esc(receiptText('back'))+'</button></div></div>';
  }
  async function openCorrection(token) {
    var route='/api/core/sources/memory', owner=W.draftOwner();
    var blocked=function(){return !sheetWrap.hidden || !!sheetCtx.pending ||
      !!view.querySelector('#mq')?.value || !!view.querySelector('textarea,[contenteditable=true],input:not(#mq):not([type=hidden]):not([type=checkbox]):not([type=range])');};
    var release=function(key){if(key && owner===W.draftOwner())api(route,{body:{op:'discard',token:key}}).catch(()=>{});};
    if (!token || !owner) return receiptNotice('memoryGone');
    if (blocked()) { release(token); return receiptNotice('memoryInUse'); }
    var job=receiptJob=new AbortController(), savedSequence=loadSequence;
    var live=function(){return job===receiptJob && !job.signal.aborted && receiptVisible && !document.hidden &&
      !S.revoked && owner===W.draftOwner() && W.isCurrentProfile();};
    var call=function(op,key){return api(route,{body:{op,token:key},signal:job.signal});};
    var timer=setTimeout(function(){
      if (live()) {stopReceipt();receiptNotice('error');}
    },15000);
    view.setAttribute('aria-busy','true');
    if (!S.cid) view.innerHTML='<div class="mm-empty" role="status" style="margin-top:150px">'+esc(receiptText('memoryChecking'))+'</div>';
    var pass;
    try {
      var found=await call('take',token);
      pass=found.token;
      if (!live()) return;
      // Stage a normal Memory load without selecting a character, recording
      // a visit, applying expiry or replacing a draft until final validation.
      var chars=await readCharacters(job.signal);
      if (!live()) return;
      if (savedSequence!==loadSequence || blocked()) return receiptNotice('memoryInUse');
      var actor=chars.find(c=>c.id===found.actor);
      if (!actor || !pass) return receiptNotice('memoryGone');
      var prepared=await readBundle(actor.id,job.signal);
      if (!live()) return;
      if (!Array.isArray(prepared?.memories)) return receiptNotice('error');
      if (savedSequence!==loadSequence || blocked()) return receiptNotice('memoryInUse');
      var exact=await call('resolve',pass);
      pass=null;
      if (!live()) return;
      if (savedSequence!==loadSequence || blocked()) return receiptNotice('memoryInUse');
      var m=prepared.memories.find(item=>item.id===exact.id);
      var mt=ls('warmth.mem.meta.'+actor.id)||{}, expiry=mt.exp?.[exact.id];
      if (!m || m.characterId!==actor.id || exact.actor!==actor.id || m.supersededBy || m.retracted ||
        m.state==='待你同意' || mt.locks?.[m.id] || expiry>0 && expiry<=Date.now() ||
        ['content','state','kind','importance','createdAt'].some(k=>m[k]!==exact[k]))return receiptNotice('memoryGone');
      S.chars=chars;
      var loading=setChar(actor,0,prepared);
      savedSequence=loadSequence;
      await loading;
      if (!live() || S.cid!==actor.id || savedSequence!==loadSequence) return;
      if (blocked()) return receiptNotice('memoryInUse');
      if (byId(m.id)!==m || m.retracted || locked(m)) return receiptNotice('memoryGone');
      openEdit(m);
    } catch(e) {
      if (live()) receiptNotice([404,409].includes(e?.status)?'memoryGone':'error');
    } finally {
      clearTimeout(timer);
      release(pass);
      if(job===receiptJob)stopReceipt();
    }
  }
  function interruptReceipt() {
    if (!receiptJob) return;
    stopReceipt();
    receiptNotice('memoryGone');
  }
  window.addEventListener('storage',function(ev) {
    if(!ev.key || ev.key.includes('warmth.mem.meta.'))interruptReceipt();
  });
  function activateReceipt(show) {
    receiptVisible=show;
    if(!show){timeline=null;cancelCard();cancelPull();endPull();parkRefresh();parkStage();stopReceipt();return;}
    if(S.revoked)return;
    const token=W.memoryIntent?.take()??null;
    if(token!==null){
      started=true;
      stopReceipt();
      openCorrection(token);
    }else if(!started){
      started=true;
      start();
    }else if(!S.cid && S.loading && !receiptJob){
      receiptNotice('memoryGone');
    }else if(dirtyAt!==null){
      planRefresh(0);
    }else if(refreshPending){
      repaint();
    }
    if (parkedMode && !receiptJob && !S.error && !S.loading && dirtyAt===null) mount3D(parkedMode);
  }
  if (W.onVisibility) W.onVisibility(activateReceipt);
  else activateReceipt(true);
  window.addEventListener('pagehide',stopReceipt);
  window.addEventListener('pageshow', ev=>{ if(ev.persisted) planRefresh(0); });
  function clearHall() {
    timeline=null;
    cancelCard();
    window.MMShore?.reset?.();
    clearStageListener();
    parkedMode='';
    stopReceipt();
    window.MM?.cancelObservations?.(true);
    ++loadSequence;
    reading?.controller.abort();
    reading = null; dirtyAt = null; refreshPending = false;
    clearTimeout(refreshTimer);
    closeSheet(true);
    window.MM3D?.unmount();
    window.MM?.invalidateVector?.(true);
    Object.assign(S,{cid:null,ch:null,list:[],resident:[],chars:[],facts:[],rules:[],unresolved:[],episodes:[],profile:[],
      conv:null,rel:null,thread:null,bond:null,tlSel:null,q:'',view:'core',back:[],owner:W.draftOwner()});
    split();
    document.getElementById('mname').textContent = '記憶館';
    stopHeader?.(); stopHeader=null;
    delete document.getElementById('mav').dataset.face;
    document.getElementById('mav').removeAttribute('src');
    delete document.getElementById('mav').parentElement.dataset.initial;
    toastEl.replaceChildren();
  }
  function resetActor() {
    if (S.revoked) return;
    clearHall();
    S.loading=false;
    S.error='角色資料已變更，請重新讀取。';
    render();
  }
  function revoke() {
    if (S.revoked) return;
    S.revoked = true;
    clearHall();
    view.innerHTML='<div class="mm-empty" role="status" style="margin-top:140px">帳號已切換，請重新開啟記憶館。<div><button class="mm-btn" data-m="back">返回</button></div></div>';
  }
  W.onOwnerChange?.(revoke);
  if (W.on) W.on(function (ev) {
    if (!ev) return;
    if (ev.type==='memory_change' || ev.type==='refresh' &&
        /^(?:core:privacy|character|memories|privacy|pause|all$)/.test(ev.scope||'')) interruptReceipt();
    if (!S.cid) return;
    if ((ev.type==='memory_change' && ev.characterId===S.cid) ||
        (ev.type==='refresh' && (ev.reconnected || !ev.scope ||
          /^(?:core:privacy|character|memories|privacy|pause|all$|conversation|group_members)/.test(ev.scope)))) {
      cancelCard();
      window.MM?.invalidateVector?.();
    }
    if ((ev.type === 'refresh' && (ev.reconnected || !ev.scope || ['memories','characters','all','core:privacy','privacy'].includes(ev.scope))) ||
        (ev.type === 'memory_change' && ev.characterId === S.cid) ||
        (ev.type === 'message' && ev.message?.sender === S.cid)) {
      planRefresh(ev.type === 'message' ? 2500 : 350);
    }
  });
})();
