/* 餘溫・桌遊俱樂部 — 儲存層（os/bg-store.js）
 * 一般 <script> 載入後是 window.BGStore；Node 可以 require（沒有 IndexedDB 時自動用記憶體，測試就是這樣跑的）。
 *
 * 資料放哪裡：
 *   IndexedDB「warmth-boardgame」（第一次用到才開，不擋第一個畫面）
 *     projects  企劃（工坊的專案）            versions  凍結的發布版本（發布後不再改動）
 *     matches   對局的「頭」（清單用，很小）    saves     對局的快照或紀錄（大，只在續玩與重播時讀）
 *     profiles  角色與玩家的戰績               reports   工坊測試室的報告
 *     assets    使用者匯入的圖片                meta      其他零碎（結算過哪些對局…）
 *   localStorage['warmth.boardgame.<鍵>']       小設定（BGStore.prefs）
 *   不能用 IndexedDB（無痕模式、被擋、Node）→ 全部放記憶體，並盡量備份到 localStorage['warmth.boardgame.fallback']；
 *   備份放不下時只留在記憶體，BGStore.mode() 會是 'memory'，畫面要老實說「這次的資料關掉就沒了」。
 *
 * 每個方法都回傳 Promise，而且不會 reject：讀不到回 null／[]，寫不進去回 null。
 * 完整的紀錄形狀見 ARCH.md i 節。
 */
(function (root) {
  'use strict';

  var DB_NAME = 'warmth-boardgame', DB_VERSION = 1, PREFIX = 'warmth.boardgame.', FB_KEY = PREFIX + 'fallback';
  var STORES = {
    projects: { keyPath: 'id', indexes: ['updatedAt'] },
    versions: { keyPath: 'id', indexes: ['projectId'] },
    matches: { keyPath: 'id', indexes: ['status', 'updatedAt', 'gameId'] },
    saves: { keyPath: 'id', indexes: [] },
    profiles: { keyPath: 'id', indexes: [] },
    reports: { keyPath: 'id', indexes: ['projectId'] },
    assets: { keyPath: 'id', indexes: ['projectId'] },
    meta: { keyPath: 'k', indexes: [] }
  };
  var NAMES = Object.keys(STORES);
  var FALLBACK_LIMIT = 3 * 1024 * 1024;   // 備份到 localStorage 的上限（位元組，估算）

  var hasLS = (function () { try { return typeof localStorage !== 'undefined' && !!localStorage; } catch (e) { return false; } })();
  var hasIDB = (function () { try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch (e) { return false; } })();

  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function now() { return Date.now(); }   // 只用來蓋時間戳記；跟對局結果無關
  var idN = 0;
  /** 產生不重複的 id：BGStore.id('m') → m_lz3k9x_4f2a。只給介面與儲存用；規則與機器人不可以用（會破壞重播）。 */
  function makeId(prefix) {
    var r = '';
    try { var a = new Uint32Array(1); (root.crypto || require('crypto').webcrypto).getRandomValues(a); r = a[0].toString(36); } catch (e) { r = Math.floor(Math.random() * 1e9).toString(36); }
    return (prefix || 'id') + '_' + now().toString(36) + '_' + ('000' + r).slice(-4) + (idN++ ? idN.toString(36) : '');
  }

  // ───────── 底層：IndexedDB 或記憶體 ─────────
  var DBP = null, mode = 'unknown', mem = null, fbTimer = 0, fbTooBig = false;
  function memInit() {
    mem = {}; NAMES.forEach(function (n) { mem[n] = {}; });
    if (!hasLS) return;
    try {
      var o = JSON.parse(localStorage.getItem(FB_KEY) || 'null');
      if (o && typeof o === 'object') NAMES.forEach(function (n) { if (o[n] && typeof o[n] === 'object') mem[n] = o[n]; });
    } catch (e) { /* 備份壞了就當作沒有 */ }
  }
  function memFlush() {
    if (!hasLS || !mem) return;
    clearTimeout(fbTimer);
    fbTimer = setTimeout(function () {
      try {
        // 快照與圖片最大：備份放不下時先丟掉它們，至少留住企劃與戰績
        var s = JSON.stringify(mem);
        if (s.length > FALLBACK_LIMIT) { var slim = clone(mem); slim.saves = {}; slim.assets = {}; s = JSON.stringify(slim); fbTooBig = true; } else fbTooBig = false;
        if (s.length > FALLBACK_LIMIT) throw new Error('too big');
        localStorage.setItem(FB_KEY, s);
        mode = fbTooBig ? 'memory' : 'local';
      } catch (e) { mode = 'memory'; }
    }, 250);
    if (fbTimer && fbTimer.unref) fbTimer.unref();
  }
  function useMemory() { if (!mem) memInit(); mode = hasLS ? 'local' : 'memory'; return null; }
  /** IndexedDB 這次打得開，但上次（打不開或開太慢）資料寫進了 localStorage 備份：照 updatedAt 併回 IndexedDB 再清掉備份，
   *  不然那段時間建的企劃、存檔下次就「不見了」。 */
  function mergeFallback(d) {
    return new Promise(function (res) {
      var o = null;
      if (hasLS) { try { o = JSON.parse(localStorage.getItem(FB_KEY) || 'null'); } catch (e) { o = null; } }
      if (!o || typeof o !== 'object') { res(); return; }
      try {
        var t = d.transaction(NAMES, 'readwrite');
        NAMES.forEach(function (n) {
          var recs = o[n]; if (!recs || typeof recs !== 'object') return;
          var st = t.objectStore(n), kp = STORES[n].keyPath;
          Object.keys(recs).forEach(function (k) {
            var rec = recs[k];
            if (!rec || typeof rec !== 'object' || rec[kp] !== k) return;
            var g = st.get(k);
            g.onsuccess = function () { var cur = g.result; if (!cur || (rec.updatedAt || 0) > (cur.updatedAt || 0)) st.put(rec); };
          });
        });
        t.oncomplete = function () { try { localStorage.removeItem(FB_KEY); } catch (e) { /* 略過 */ } res(); };
        t.onerror = function () { res(); }; t.onabort = function () { res(); };
      } catch (e) { res(); }
    });
  }

  function db() {
    if (DBP) return DBP;
    DBP = new Promise(function (res) {
      if (!hasIDB) { res(useMemory()); return; }
      var done = false, to = setTimeout(function () { if (!done) { done = true; res(useMemory()); } }, 4000);   // 有些環境 open 永遠不回來
      function finish(v) { if (done) { try { if (v) v.close(); } catch (e) { /* 略過 */ } return; } done = true; clearTimeout(to); if (v) mode = 'idb'; res(v || useMemory()); }
      try {
        var rq = indexedDB.open(DB_NAME, DB_VERSION);
        rq.onupgradeneeded = function () {
          var d = rq.result;
          NAMES.forEach(function (n) {
            var st = d.objectStoreNames.contains(n) ? rq.transaction.objectStore(n) : d.createObjectStore(n, { keyPath: STORES[n].keyPath });
            STORES[n].indexes.forEach(function (ix) { if (!st.indexNames.contains(ix)) st.createIndex(ix, ix, { unique: false }); });
          });
        };
        rq.onsuccess = function () {
          var d = rq.result;
          d.onversionchange = function () { try { d.close(); } catch (e) { /* 略過 */ } DBP = null; };   // 另一頁要升級資料庫：讓路，下次再開
          mergeFallback(d).then(function () { finish(d); });
        };
        rq.onerror = function () { finish(null); };
        rq.onblocked = function () { finish(null); };
      } catch (e) { finish(null); }
    });
    return DBP;
  }
  function tx(store, mode_, fn) {
    return db().then(function (d) {
      if (!d) return undefined;
      return new Promise(function (res) {
        try {
          var t = d.transaction(store, mode_), s = t.objectStore(store), r = fn(s);
          t.oncomplete = function () { res(r ? (r.result === undefined ? null : r.result) : null); };
          t.onerror = function () { res(null); }; t.onabort = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  function keyOf(store, rec) { return rec ? rec[STORES[store].keyPath] : undefined; }

  /** 寫入一筆（同 id 會蓋掉）。自動蓋 createdAt／updatedAt。回傳寫進去的紀錄；失敗回 null。 */
  function put(store, rec) {
    if (!STORES[store] || !rec || typeof rec !== 'object') return Promise.resolve(null);
    var k = keyOf(store, rec);
    if (typeof k !== 'string' || !k) return Promise.resolve(null);
    var out;
    try { out = clone(rec); } catch (e) { return Promise.resolve(null); }
    if (!out.createdAt) out.createdAt = now();
    out.updatedAt = now();
    return db().then(function (d) {
      if (!d) { mem[store][k] = out; memFlush(); return clone(out); }
      return tx(store, 'readwrite', function (s) { s.put(out); return { result: true }; }).then(function (ok) { return ok ? clone(out) : null; });
    });
  }
  function get(store, id) {
    if (!STORES[store] || typeof id !== 'string') return Promise.resolve(null);
    return db().then(function (d) {
      if (!d) return mem[store][id] ? clone(mem[store][id]) : null;
      return tx(store, 'readonly', function (s) { return s.get(id); }).then(function (r) { return r || null; });
    });
  }
  /** 整個 store，或某個索引等於某個值的那些：all('versions', { index:'projectId', value:id })。預設照 updatedAt 新到舊。 */
  function all(store, q) {
    if (!STORES[store]) return Promise.resolve([]);
    q = q || {};
    return db().then(function (d) {
      if (!d) {
        var list = Object.keys(mem[store]).map(function (k) { return clone(mem[store][k]); });
        return q.index ? list.filter(function (r) { return r[q.index] === q.value; }) : list;
      }
      return tx(store, 'readonly', function (s) {
        if (q.index && STORES[store].indexes.indexOf(q.index) >= 0) return s.index(q.index).getAll(q.value);
        return s.getAll();
      }).then(function (r) {
        r = Array.isArray(r) ? r : [];
        return q.index && STORES[store].indexes.indexOf(q.index) < 0 ? r.filter(function (x) { return x[q.index] === q.value; }) : r;
      });
    }).then(function (list) {
      if (q.sort !== false) list.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0) || String(keyOf(store, a)).localeCompare(String(keyOf(store, b))); });
      return list;
    });
  }
  function del(store, id) {
    if (!STORES[store] || typeof id !== 'string') return Promise.resolve(false);
    return db().then(function (d) {
      if (!d) { var had = !!mem[store][id]; delete mem[store][id]; memFlush(); return had; }
      return tx(store, 'readwrite', function (s) { s.delete(id); return { result: true }; }).then(function (ok) { return !!ok; });
    });
  }
  function clear(store) {
    if (!STORES[store]) return Promise.resolve(false);
    return db().then(function (d) {
      if (!d) { mem[store] = {}; memFlush(); return true; }
      return tx(store, 'readwrite', function (s) { s.clear(); return { result: true }; }).then(function (ok) { return !!ok; });
    });
  }

  // ───────── 小設定（localStorage） ─────────
  var prefMem = {};
  var prefs = {
    get: function (key, def) {
      try { var v = hasLS ? localStorage.getItem(PREFIX + key) : prefMem[key]; return v == null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set: function (key, val) {
      var s = JSON.stringify(val);
      try { if (hasLS) localStorage.setItem(PREFIX + key, s); else prefMem[key] = s; return true; } catch (e) { prefMem[key] = s; return false; }
    },
    del: function (key) { try { if (hasLS) localStorage.removeItem(PREFIX + key); } catch (e) { /* 略過 */ } delete prefMem[key]; }
  };

  // ───────── 企劃與版本 ─────────
  var projects = {
    /** 清單（不含企劃本體，只有卡片要顯示的欄位） */
    list: function () {
      return all('projects').then(function (l) { return l.map(function (p) { var o = clone(p); o.size = p.data ? JSON.stringify(p.data).length : 0; delete o.data; return o; }); });
    },
    get: function (id) { return get('projects', id); },
    /** 存一份企劃。rec＝{ id?, name, data（企劃 JSON，ARCH.md d 節）, origin?, templateId? }；沒有 id 會配一個。 */
    save: function (rec) {
      if (!rec || typeof rec !== 'object' || !rec.data || typeof rec.data !== 'object') return Promise.resolve(null);
      var o = clone(rec);
      o.id = typeof o.id === 'string' && o.id ? o.id : makeId('prj');
      o.name = String(o.name || (o.data.manifest && o.data.manifest.name) || '未命名企劃').slice(0, 40);
      o.schemaVersion = o.data.schemaVersion || 1;
      o.published = o.published || 0;
      return put('projects', o);
    },
    remove: function (id) {
      return all('versions', { index: 'projectId', value: id }).then(function (vs) {
        return Promise.all(vs.map(function (v) { return del('versions', v.id); }).concat([del('projects', id)])).then(function () { return true; });
      });
    },
    /** 複製一份（模板 →「我的企劃」也是走這裡）：新的 id、發布次數歸零 */
    duplicate: function (id, name) {
      return get('projects', id).then(function (p) {
        if (!p) return null;
        var o = clone(p); o.id = makeId('prj'); o.name = String(name || p.name + ' 副本').slice(0, 40); o.published = 0; o.origin = 'copy:' + id; delete o.createdAt; delete o.updatedAt;
        return put('projects', o);
      });
    }
  };
  var versions = {
    /** 發布＝凍結：把現在的企劃 JSON 連同雜湊存成 <projectId>@<n>。之後再改企劃，不會動到這一份，也不會動到用它開的對局。
     *  hash 由呼叫的人算好帶進來（BGRules.hash(project) 或 BGEngine.hashOf(project)），這裡不依賴別的模組。 */
    publish: function (projectId, hash, note) {
      return get('projects', projectId).then(function (p) {
        if (!p) return null;
        var n = (p.published || 0) + 1;
        var v = { id: projectId + '@' + n, projectId: projectId, n: n, hash: String(hash || ''), note: String(note || '').slice(0, 200), name: p.name, schemaVersion: p.schemaVersion || 1, data: clone(p.data) };
        return put('versions', v).then(function (saved) {
          if (!saved) return null;
          p.published = n;
          return put('projects', p).then(function () { return saved; });
        });
      });
    },
    list: function (projectId) { return all('versions', { index: 'projectId', value: projectId }).then(function (l) { return l.sort(function (a, b) { return b.n - a.n; }); }); },
    get: function (id) { return get('versions', id); }
  };

  // ───────── 對局 ─────────
  var STATUS = ['RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED'];
  function headOf(match, extra) {
    var o = match.observe('spectator'), M = match.manifest, c = match.host.counts();
    return Object.assign({
      id: match.id, gameId: M.id, gameName: M.name, category: M.category, rulesVersion: M.rulesVersion,
      status: o.over ? 'COMPLETED' : (o.paused ? 'PAUSED' : 'RUNNING'),
      seats: o.seats.map(function (s) { return { seatId: s.seatId, name: s.name, controller: s.controller, characterId: s.characterId || null, color: s.color || null }; }),
      phase: o.phase, current: o.current, stateVersion: o.stateVersion, accepted: c.accepted,
      result: o.over ? match.result() : null
    }, extra || {});
  }
  var matches = {
    /** 存檔：寫「頭」（清單用）＋快照（續玩用）。每接受一個行動就可以叫一次；extra 可以帶 humanSeat、demo、summary、projectVersionId、options。
     *  已經結束的對局改存紀錄（種子＋依序的行動，很小），快照丟掉。 */
    save: function (match, extra) {
      var head, over;
      try { head = headOf(match, extra); over = match.isOver(); } catch (e) { return Promise.resolve(null); }
      var body = over ? { id: match.id, kind: 'log', log: match.host.log(), resultHash: head.result && head.result.resultHash } : { id: match.id, kind: 'snapshot', snapshot: match.host.snapshot({ lite: true }) };
      return get('matches', match.id).then(function (old) {
        if (old) { head.createdAt = old.createdAt; ['humanSeat', 'demo', 'summary', 'projectVersionId', 'options', 'title', 'mode', 'undos'].forEach(function (k) { if (head[k] === undefined && old[k] !== undefined) head[k] = old[k]; }); }
        return put('saves', body).then(function (b) { return b ? put('matches', head) : null; });
      });
    },
    /** 清單。q＝{ status:'RUNNING'｜['RUNNING','PAUSED'], gameId, limit } */
    list: function (q) {
      q = q || {};
      var st = q.status ? (Array.isArray(q.status) ? q.status : [q.status]) : null;
      return all('matches').then(function (l) {
        l = l.filter(function (m) { return (!st || st.indexOf(m.status) >= 0) && (!q.gameId || m.gameId === q.gameId); });
        return q.limit ? l.slice(0, q.limit) : l;
      });
    },
    get: function (id) { return get('matches', id); },
    /** 讀回來續玩或重播 → { head, snapshot? , log? }；沒有就是 null */
    load: function (id) {
      return Promise.all([get('matches', id), get('saves', id)]).then(function (r) {
        if (!r[0] || !r[1]) return null;
        return { head: r[0], snapshot: r[1].snapshot || null, log: r[1].log || null };
      });
    },
    /** 改「頭」上的欄位（例如使用者放棄：status → CANCELLED） */
    update: function (id, patch) {
      return get('matches', id).then(function (m) {
        if (!m) return null;
        Object.keys(patch || {}).forEach(function (k) { if (k !== 'id') m[k] = patch[k]; });
        if (STATUS.indexOf(m.status) < 0) m.status = 'RUNNING';
        return put('matches', m);
      });
    },
    remove: function (id) { return Promise.all([del('matches', id), del('saves', id)]).then(function () { return true; }); }
  };

  // ───────── 戰績（只在對局結束、結果驗證過之後寫；同一場只算一次） ─────────
  function blank() { return { played: 0, wins: 0, draws: 0, losses: 0, lastAt: 0 }; }
  var profiles = {
    get: function (id) { return get('profiles', id); },
    list: function () { return all('profiles'); },
    /** 結算一場對局。entries＝[{ id（角色 id 或 'user'）, name, outcome:'win'｜'draw'｜'loss' }]。
     *  同一個 matchId 第二次叫什麼都不會變（回傳 { ok:true, duplicate:true }）。對局沒結束、被放棄的不要叫。 */
    settle: function (matchId, gameId, entries) {
      if (typeof matchId !== 'string' || !matchId || !Array.isArray(entries)) return Promise.resolve({ ok: false });
      var key = 'settled:' + matchId;
      return get('meta', key).then(function (done) {
        if (done) return { ok: true, duplicate: true };
        return put('meta', { k: key, gameId: gameId, n: entries.length }).then(function (mark) {
          if (!mark) return { ok: false };
          var chain = Promise.resolve();
          entries.forEach(function (e) {
            if (!e || typeof e.id !== 'string' || ['win', 'draw', 'loss'].indexOf(e.outcome) < 0) return;
            chain = chain.then(function () { return get('profiles', e.id); }).then(function (p) {
              p = p || { id: e.id, name: e.name || '', total: blank(), games: {} };
              if (e.name) p.name = e.name;
              var g = p.games[gameId] = p.games[gameId] || blank(), f = e.outcome === 'win' ? 'wins' : e.outcome === 'draw' ? 'draws' : 'losses';
              [p.total, g].forEach(function (x) { x.played++; x[f]++; x.lastAt = now(); });
              return put('profiles', p);
            });
          });
          return chain.then(function () { return { ok: true, duplicate: false }; });
        });
      });
    }
  };

  // ───────── 測試報告、素材 ─────────
  var reports = {
    add: function (rec) { var o = clone(rec || {}); o.id = typeof o.id === 'string' && o.id ? o.id : makeId('rep'); return put('reports', o); },
    list: function (projectId) { return projectId ? all('reports', { index: 'projectId', value: projectId }) : all('reports'); },
    get: function (id) { return get('reports', id); },
    remove: function (id) { return del('reports', id); }
  };
  var assets = {
    add: function (rec) { var o = clone(rec || {}); o.id = typeof o.id === 'string' && o.id ? o.id : makeId('ast'); return put('assets', o); },
    list: function (projectId) { return projectId ? all('assets', { index: 'projectId', value: projectId }) : all('assets'); },
    get: function (id) { return get('assets', id); },
    remove: function (id) { return del('assets', id); }
  };

  // ───────── 匯出、匯入 ─────────
  var IMPORT_MAX = 2 * 1024 * 1024;   // 匯入的企劃檔最大 2 MB（文字）
  /** 匯出一份企劃成文字（JSON）。opts.version＝'<projectId>@<n>' 匯出凍結的那一版。 */
  function exportProject(id, opts) {
    var p = opts && opts.version ? get('versions', opts.version) : get('projects', id);
    return p.then(function (rec) {
      if (!rec) return null;
      return JSON.stringify({ fmt: 'warmth-boardgame-project', v: 1, exportedAt: new Date(now()).toISOString(), name: rec.name, version: rec.n || null, hash: rec.hash || null, project: rec.data }, null, 1);
    });
  }
  /** 匯入：先量大小 → JSON.parse → 擋危險的鍵 → 交給 validate(project)（就是 BGValidate.project）→ 全部過了才存成一份新的企劃。
   *  validate 必須給：沒有驗證器就不匯入（「匯入的檔案一律先做 schema 驗證，不信任任何外來資料」）。
   *  回傳 { ok, project?（存好的紀錄）, errors:[{ code, msg, path? }], warnings:[] }。 */
  function importProject(text, validate) {
    var bad = function (code, msg) { return Promise.resolve({ ok: false, errors: [{ code: code, msg: msg }], warnings: [] }); };
    if (typeof validate !== 'function') return bad('NO_VALIDATOR', '驗證模組還沒載入，不能匯入。');
    if (typeof text !== 'string') return bad('NOT_TEXT', '檔案內容讀不出來。');
    if (text.length > IMPORT_MAX) return bad('TOO_LARGE', '檔案太大（上限 2 MB）。');
    var doc;
    try {
      doc = JSON.parse(text, function (k, v) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw new Error('danger:' + k); return v; });
    } catch (e) {
      return /^danger:/.test(e.message) ? bad('DANGEROUS_KEY', '檔案裡有不允許的欄位名稱（' + e.message.slice(7) + '）。') : bad('NOT_JSON', '這不是有效的 JSON 檔。');
    }
    if (!doc || typeof doc !== 'object' || doc.fmt !== 'warmth-boardgame-project' || !doc.project || typeof doc.project !== 'object') return bad('NOT_PROJECT', '這不是桌遊工坊的企劃檔。');
    var res;
    try { res = validate(doc.project); } catch (e2) { return bad('VALIDATOR_ERROR', '驗證時出錯：' + String(e2 && e2.message || e2).slice(0, 120)); }
    if (!res || !res.ok) return Promise.resolve({ ok: false, errors: (res && res.errors) || [{ code: 'INVALID', msg: '企劃內容不合格。' }], warnings: (res && res.warnings) || [] });
    var data = res.project || doc.project;
    return projects.save({ name: String(doc.name || (data.manifest && data.manifest.name) || '匯入的企劃').slice(0, 40), data: data, origin: 'import' }).then(function (saved) {
      return saved ? { ok: true, project: saved, errors: [], warnings: res.warnings || [] } : { ok: false, errors: [{ code: 'STORE_FAILED', msg: '存不進這台裝置的儲存空間。' }], warnings: [] };
    });
  }

  /** 儲存空間用了多少（瀏覽器願意講的話）→ { usage, quota }｜null */
  function usage() {
    try { if (root.navigator && navigator.storage && navigator.storage.estimate) return navigator.storage.estimate().then(function (e) { return { usage: e.usage || 0, quota: e.quota || 0 }; }, function () { return null; }); } catch (e) { /* 略過 */ }
    return Promise.resolve(null);
  }

  var API = {
    DB: DB_NAME, VERSION: DB_VERSION, STORES: NAMES.slice(), STATUS: STATUS, PREFIX: PREFIX, IMPORT_MAX: IMPORT_MAX,
    /** 開啟資料庫（第一次用到任何方法時也會自己開）→ { mode } */
    open: function () { return db().then(function () { return { mode: mode }; }); },
    /** 'idb'＝IndexedDB；'local'＝退到 localStorage 備份；'memory'＝只在記憶體（關掉就沒了）；'unknown'＝還沒開 */
    mode: function () { return mode; },
    id: makeId,
    put: put, get: get, all: all, del: del, clear: clear,
    prefs: prefs, projects: projects, versions: versions, matches: matches, profiles: profiles, reports: reports, assets: assets,
    exportProject: exportProject, importProject: importProject, usage: usage,
    /** 測試用：把記憶體模式的資料清空 */
    _reset: function () { if (mem) { NAMES.forEach(function (n) { mem[n] = {}; }); } prefMem = {}; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGStore = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
