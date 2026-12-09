/* 歲序簿 MONEY JOURNAL — 資料層與記帳邏輯（三套主題共用同一份）
 *
 * 資料只存在這台裝置的 IndexedDB「warmth-ledger」（寫法照 os/state-engine.js：開不起來就退回記憶體＋localStorage）。
 *   tx         收支／轉帳／存入儲蓄  { id, no, type, amount, cat, account, toAccount, goal, at, note, item, photo, demo }
 *   accounts   帳戶                  { id, name, type, initial, note, archived, demo }
 *   goals      儲蓄目標              { id, name, target, flower, created, done, collected, demo }
 *   specimens  消費標本              { id, cat, name, price, note, photo, at, tx, demo }
 *   photos     照片（縮過的 dataURL）{ id, data }
 *   meta       設定、預算、流水號    { k, v }
 *
 *   LG.D.ready                Promise，資料讀進記憶體後完成
 *   LG.D.S                    記憶體裡的整份資料（畫面直接讀；改動一律走下面的函式）
 *   addTx／updateTx／delTx、addAccount…、setBudget、addGoal／deposit、addSpecimen…
 *   month(ym)、budgetUse(ym)、trend(n)、report(ym)、search(f)、balance(id)、netWorth()
 *   loadDemo()／clearDemo()   示範資料（每一筆都標 demo:true，可一鍵清掉）
 *   exportJSON()／exportCSV()／importJSON(text, mode)／importCSV(text)
 */
(function () {
  'use strict';
  var LG = window.LG = window.LG || {};
  if (LG.D) return;

  // ---------- 分類（每一類配一種花、一個標本編號） ----------
  var CATS = [
    { id: 'food', zh: '餐飲', en: 'FOOD', type: 'expense', flower: 'valley' },
    { id: 'transit', zh: '交通', en: 'TRANSPORT', type: 'expense', flower: 'iris' },
    { id: 'home', zh: '居家', en: 'HOME', type: 'expense', flower: 'hydrangea' },
    { id: 'shopping', zh: '購物', en: 'SHOPPING', type: 'expense', flower: 'rose' },
    { id: 'leisure', zh: '娛樂', en: 'LEISURE', type: 'expense', flower: 'anemone' },
    { id: 'health', zh: '醫療', en: 'HEALTH', type: 'expense', flower: 'lily' },
    { id: 'study', zh: '學習', en: 'STUDY', type: 'expense', flower: 'iris' },
    { id: 'wear', zh: '服飾', en: 'CLOTHING', type: 'expense', flower: 'rose' },
    { id: 'gift', zh: '禮物', en: 'GIFT', type: 'expense', flower: 'anemone' },
    { id: 'other', zh: '其他', en: 'OTHER', type: 'expense', flower: 'valley' },
    { id: 'salary', zh: '薪資', en: 'SALARY', type: 'income', flower: 'lily' },
    { id: 'bonus', zh: '獎金', en: 'BONUS', type: 'income', flower: 'hydrangea' },
    { id: 'invest', zh: '投資', en: 'INVEST', type: 'income', flower: 'iris' },
    { id: 'income', zh: '其他收入', en: 'INCOME', type: 'income', flower: 'valley' }
  ];
  var CATBY = {}; CATS.forEach(function (c, i) { c.no = i + 1; CATBY[c.id] = c; });
  // 帳戶類型 → 晶體切割
  var ACCT_TYPES = [
    { id: 'cash', zh: '現金', en: 'CASH', cut: 'octa', cutZh: '五方原石' },
    { id: 'bank', zh: '銀行', en: 'BANK', cut: 'emerald', cutZh: '祖母綠切割' },
    { id: 'card', zh: '信用卡', en: 'CARD', cut: 'baguette', cutZh: '長階梯切割' },
    { id: 'ewallet', zh: '電子支付', en: 'E-WALLET', cut: 'hex', cutZh: '六方雙錐' },
    { id: 'invest', zh: '投資', en: 'INVEST', cut: 'brilliant', cutZh: '明亮式切割' }
  ];
  var ACCTBY = {}; ACCT_TYPES.forEach(function (a) { ACCTBY[a.id] = a; });
  var FLOWERS = [
    { id: 'lily', zh: '百合', en: 'LILIUM' },
    { id: 'rose', zh: '白薔薇', en: 'ROSA ALBA' },
    { id: 'iris', zh: '鳶尾', en: 'IRIS' },
    { id: 'valley', zh: '鈴蘭', en: 'CONVALLARIA' },
    { id: 'hydrangea', zh: '繡球', en: 'HYDRANGEA' },
    { id: 'anemone', zh: '銀蓮花', en: 'ANEMONE' }
  ];
  var FLBY = {}; FLOWERS.forEach(function (f, i) { f.no = i + 1; FLBY[f.id] = f; });
  var CURRENCIES = [
    { code: 'TWD', sym: 'NT$', zh: '新台幣', dec: 0 },
    { code: 'JPY', sym: '¥', zh: '日圓', dec: 0 },
    { code: 'USD', sym: '$', zh: '美元', dec: 2 },
    { code: 'HKD', sym: 'HK$', zh: '港幣', dec: 2 },
    { code: 'CNY', sym: '¥', zh: '人民幣', dec: 2 },
    { code: 'EUR', sym: '€', zh: '歐元', dec: 2 },
    { code: 'KRW', sym: '₩', zh: '韓元', dec: 0 }
  ];
  var CURBY = {}; CURRENCIES.forEach(function (c) { CURBY[c.code] = c; });
  var TYPE_ZH = { expense: '支出', income: '收入', transfer: '轉帳', saving: '存入儲蓄' };

  var S = {
    settings: { theme: 'fragments', currency: 'TWD', intro: true, sound: true, seq: 0, weekStart: 1, read: {} },
    budget: { total: 0, cats: {} },
    accounts: [], tx: [], goals: [], specimens: []
  };
  var ver = 0, subs = [];
  function emit(what) { ver++; cache = {}; subs.slice().forEach(function (f) { try { f(what || 'data'); } catch (e) { console.warn('[ledger] listener', e); } }); if (what !== 'ready' && what !== 'reload' && what !== 'settings') pingRev(); }
  // 帳變了：告訴外殼（os/ledger-agent.js 給 TA 的「這個月花了多少」摘要跟著更新）
  var revT = 0;
  function pingRev() { clearTimeout(revT); revT = setTimeout(function () { try { localStorage.setItem('warmth.ledger.rev', JSON.stringify({ t: Date.now(), by: 'page' })); } catch (e) { /* 略過 */ } }, 300); }
  function on(fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }
  var cache = {};

  // ---------- 小工具 ----------
  var uidN = 0;
  function uid(p) { uidN = (uidN + 1) % 1679616; return (p || 'x') + Date.now().toString(36) + uidN.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  function ymOf(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function ymdOf(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymParts(ym) { var p = String(ym).split('-'); return { y: +p[0], m: +p[1] }; }
  function ymShift(ym, k) { var p = ymParts(ym), d = new Date(p.y, p.m - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function daysIn(ym) { var p = ymParts(ym); return new Date(p.y, p.m, 0).getDate(); }
  function monthRange(ym) { var p = ymParts(ym); return [new Date(p.y, p.m - 1, 1).getTime(), new Date(p.y, p.m, 1).getTime()]; }
  function round2(n) { return Math.round((+n || 0) * 100) / 100; }
  function cur() { return CURBY[S.settings.currency] || CURRENCIES[0]; }
  function num(n, dec) {
    var c = cur(), d = dec == null ? c.dec : dec, v = Math.abs(+n || 0);
    var s = v.toFixed(d), i = s.split('.')[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','), f = s.split('.')[1];
    if (f && d > 0 && /^0+$/.test(f) && dec == null) f = '';
    return i + (f ? '.' + f : '');
  }
  /** 金額字串：fmt(1234) → "NT$ 1,234"；opts.sign 顯示正負號、opts.bare 不加幣別 */
  /** 窄欄位用的縮寫：七位數以上改成萬、億 */
  function short(n) { var v = Math.abs(+n || 0), sg = n < 0 ? '−' : ''; if (v >= 1e8) return sg + (v / 1e8).toFixed(1).replace(/\.0$/, '') + '億'; if (v >= 1e6) return sg + Math.round(v / 1e4) + '萬'; if (v >= 1e4) return sg + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'; return sg + num(v); }
  function fmt(n, opts) {
    opts = opts || {};
    var v = +n || 0, s = num(v);
    var sign = opts.sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '');
    return sign + (opts.bare ? '' : cur().sym + ' ') + s;
  }
  function seqNo(n) { return pad(n, 6); }

  // ---------- IndexedDB ----------
  var STORES = ['tx', 'accounts', 'goals', 'specimens', 'photos', 'meta'], DBP = null, mem = false, FB_KEY = 'warmth.ledger.fallback';
  function db() {
    if (DBP) return DBP;
    DBP = new Promise(function (res) {
      try {
        var rq = indexedDB.open('warmth-ledger', 1);
        rq.onupgradeneeded = function () {
          var d = rq.result;
          STORES.forEach(function (n) { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: n === 'meta' ? 'k' : 'id' }); });
        };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { res(null); };
        rq.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
    return DBP;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try {
          var t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
          t.oncomplete = function () { res(r && r.result !== undefined ? r.result : r); };
          t.onerror = function () { res(null); }; t.onabort = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  function all(store) { return tx(store, 'readonly', function (s) { return s.getAll(); }).then(function (r) { return Array.isArray(r) ? r : []; }); }
  var fbT = 0;
  function fallbackSave() {
    if (!mem) return;
    clearTimeout(fbT);
    fbT = setTimeout(function () { try { localStorage.setItem(FB_KEY, JSON.stringify({ settings: S.settings, budget: S.budget, accounts: S.accounts, tx: S.tx, goals: S.goals, specimens: S.specimens })); } catch (e) { /* 存不下就只留在記憶體 */ } }, 200);
  }
  function put(store, rec) { if (mem) { fallbackSave(); return Promise.resolve(rec); } return tx(store, 'readwrite', function (s) { s.put(rec); }).then(function () { return rec; }); }
  function del(store, id) { if (mem) { fallbackSave(); return Promise.resolve(); } return tx(store, 'readwrite', function (s) { s.delete(id); }); }
  function putMany(store, recs) { if (mem) { fallbackSave(); return Promise.resolve(); } if (!recs.length) return Promise.resolve(); return tx(store, 'readwrite', function (s) { recs.forEach(function (r) { s.put(r); }); }); }
  function delMany(store, ids) { if (mem) { fallbackSave(); return Promise.resolve(); } if (!ids.length) return Promise.resolve(); return tx(store, 'readwrite', function (s) { ids.forEach(function (i) { s.delete(i); }); }); }
  function clearStore(store) { if (mem) { fallbackSave(); return Promise.resolve(); } return tx(store, 'readwrite', function (s) { s.clear(); }); }
  function saveMeta(k, v) { return put('meta', { k: k, v: v }); }
  function saveSettings() { return saveMeta('settings', S.settings); }

  var ready = db().then(function (d) {
    if (!d) {
      mem = true;
      try { var o = JSON.parse(localStorage.getItem(FB_KEY) || 'null'); if (o && typeof o === 'object') adopt(o); } catch (e) { /* 略過 */ }
      return S;
    }
    return Promise.all([all('meta'), all('accounts'), all('tx'), all('goals'), all('specimens')]).then(function (r) {
      var m = {}; r[0].forEach(function (x) { m[x.k] = x.v; });
      adopt({ settings: m.settings, budget: m.budget, accounts: r[1], tx: r[2], goals: r[3], specimens: r[4] });
      return S;
    });
  }).then(function () { emit('ready'); return S; });
  function adopt(o) {
    if (o.settings && typeof o.settings === 'object') Object.keys(o.settings).forEach(function (k) { S.settings[k] = o.settings[k]; });
    if (!CURBY[S.settings.currency]) S.settings.currency = 'TWD';
    if (['fragments', 'astral', 'porcelain'].indexOf(S.settings.theme) < 0) S.settings.theme = 'fragments';
    if (!S.settings.read || typeof S.settings.read !== 'object') S.settings.read = {};
    if (o.budget && typeof o.budget === 'object') S.budget = { total: +o.budget.total || 0, cats: o.budget.cats && typeof o.budget.cats === 'object' ? o.budget.cats : {}, demo: !!o.budget.demo };
    S.accounts = (o.accounts || []).filter(okRec);
    S.tx = (o.tx || []).filter(okRec).sort(byAt);
    S.goals = (o.goals || []).filter(okRec);
    S.specimens = (o.specimens || []).filter(okRec);
  }
  // TA 在聊天裡幫你記的帳（外殼的 os/ledger-agent.js）直接寫進同一個資料庫，寫好會改 localStorage「warmth.ledger.rev」（by:'ta'）。
  // 這一頁開著的話重新讀一次，畫面跟著更新，流水號也不會撞。
  function reload() {
    if (mem) { try { var o = JSON.parse(localStorage.getItem(FB_KEY) || 'null'); if (o && typeof o === 'object') adopt(o); } catch (e) { /* 略過 */ } emit('reload'); return Promise.resolve(S); }
    return Promise.all([all('meta'), all('accounts'), all('tx'), all('goals'), all('specimens')]).then(function (r) {
      var m = {}; r[0].forEach(function (x) { m[x.k] = x.v; });
      adopt({ settings: m.settings, budget: m.budget, accounts: r[1], tx: r[2], goals: r[3], specimens: r[4] });
      emit('reload'); return S;
    });
  }
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key.slice(-17) !== 'warmth.ledger.rev' || !e.newValue || e.newValue.indexOf('"ta"') < 0) return;
    ready.then(reload);
  });
  function okRec(r) { return r && typeof r === 'object' && r.id; }
  function byAt(a, b) { return b.at - a.at || (b.no || 0) - (a.no || 0); }

  // ---------- 設定 ----------
  function setSetting(k, v) { S.settings[k] = v; saveSettings(); emit('settings'); }

  // ---------- 帳戶 ----------
  function accountById(id) { for (var i = 0; i < S.accounts.length; i++) if (S.accounts[i].id === id) return S.accounts[i]; return null; }
  function liveAccounts() { return S.accounts.filter(function (a) { return !a.archived; }); }
  function addAccount(o) {
    var a = { id: uid('a'), name: String(o.name || '').trim().slice(0, 20) || '新帳戶', type: ACCTBY[o.type] ? o.type : 'cash', initial: round2(o.initial), note: String(o.note || '').slice(0, 80), created: Date.now(), archived: false };
    if (o.demo) a.demo = true;
    S.accounts.push(a); put('accounts', a); emit('accounts'); return a;
  }
  function updateAccount(id, patch) {
    var a = accountById(id); if (!a) return null;
    if (patch.name != null) a.name = String(patch.name).trim().slice(0, 20) || a.name;
    if (patch.type != null && ACCTBY[patch.type]) a.type = patch.type;
    if (patch.initial != null) a.initial = round2(patch.initial);
    if (patch.note != null) a.note = String(patch.note).slice(0, 80);
    if (patch.archived != null) a.archived = !!patch.archived;
    put('accounts', a); emit('accounts'); return a;
  }
  function accountTx(id) { return S.tx.filter(function (t) { return t.account === id || t.toAccount === id; }); }
  /** 沒有任何交易才能刪；有交易的請改成封存 */
  function delAccount(id) {
    if (accountTx(id).length) return false;
    S.accounts = S.accounts.filter(function (a) { return a.id !== id; });
    del('accounts', id); emit('accounts'); return true;
  }
  function balances() {
    if (cache.bal) return cache.bal;
    var b = {}; S.accounts.forEach(function (a) { b[a.id] = +a.initial || 0; });
    S.tx.forEach(function (t) {
      var v = +t.amount || 0;
      if (t.type === 'income') { if (b[t.account] != null) b[t.account] += v; }
      else if (t.type === 'expense' || t.type === 'saving') { if (b[t.account] != null) b[t.account] -= v; }
      else if (t.type === 'transfer') { if (b[t.account] != null) b[t.account] -= v; if (b[t.toAccount] != null) b[t.toAccount] += v; }
    });
    Object.keys(b).forEach(function (k) { b[k] = round2(b[k]); });
    return (cache.bal = b);
  }
  function balance(id) { var b = balances(); return b[id] == null ? 0 : b[id]; }
  /** 把帳戶餘額改成指定數字（調整期初金額，不產生交易） */
  function setBalance(id, value) { var a = accountById(id); if (!a) return; a.initial = round2((+a.initial || 0) + (round2(value) - balance(id))); put('accounts', a); emit('accounts'); }
  function savedTotal() { var s = 0; S.tx.forEach(function (t) { if (t.type === 'saving') s += +t.amount || 0; }); return round2(s); }
  function netWorth() { var b = balances(), s = 0; Object.keys(b).forEach(function (k) { s += b[k]; }); return round2(s + savedTotal()); }

  // ---------- 交易 ----------
  function txById(id) { for (var i = 0; i < S.tx.length; i++) if (S.tx[i].id === id) return S.tx[i]; return null; }
  function cleanTx(o, base) {
    var t = base || { id: uid('t'), created: Date.now() };
    t.type = TYPE_ZH[o.type] ? o.type : (t.type || 'expense');
    t.amount = Math.abs(round2(o.amount != null ? o.amount : t.amount));
    t.at = +o.at || t.at || Date.now();
    t.account = o.account != null ? o.account : t.account;
    if (t.type === 'transfer') { t.toAccount = o.toAccount != null ? o.toAccount : t.toAccount; t.cat = ''; }
    else delete t.toAccount;
    if (t.type === 'saving') { t.goal = o.goal != null ? o.goal : t.goal; t.cat = ''; } else delete t.goal;
    if (t.type === 'expense' || t.type === 'income') {
      var c = o.cat != null ? o.cat : t.cat;
      if (!CATBY[c] || CATBY[c].type !== t.type) c = t.type === 'income' ? 'income' : 'other';
      t.cat = c;
    }
    t.note = String(o.note != null ? o.note : (t.note || '')).slice(0, 200);
    t.item = String(o.item != null ? o.item : (t.item || '')).slice(0, 60);
    if (o.photo !== undefined) { if (o.photo) t.photo = o.photo; else delete t.photo; }
    if (o.demo) t.demo = true;
    return t;
  }
  function addTx(o) {
    var t = cleanTx(o);
    if (!(t.amount > 0)) return null;
    S.settings.seq = (+S.settings.seq || 0) + 1; t.no = S.settings.seq;
    S.tx.push(t); S.tx.sort(byAt);
    put('tx', t); saveSettings();
    if (t.type !== 'saving' && !o.demo) { S.settings.lastAccount = t.account; saveSettings(); }
    emit('tx'); return t;
  }
  function updateTx(id, patch) {
    var t = txById(id); if (!t) return null;
    cleanTx(patch, t); S.tx.sort(byAt); put('tx', t); emit('tx'); return t;
  }
  function delTx(id) {
    var t = txById(id); if (!t) return null;
    S.tx = S.tx.filter(function (x) { return x.id !== id; });
    del('tx', id);
    if (t.type === 'saving') syncGoal(t.goal);
    emit('tx'); return t;
  }
  /** 把剛刪掉的交易放回去（「復原」用），編號不變 */
  function restoreTx(t) { if (!t || txById(t.id)) return; S.tx.push(t); S.tx.sort(byAt); put('tx', t); if (t.type === 'saving') syncGoal(t.goal); emit('tx'); }

  // ---------- 月份彙總 ----------
  function month(ym) {
    var key = 'm' + ym; if (cache[key]) return cache[key];
    var r = monthRange(ym), list = [], inc = 0, exp = 0, sav = 0, cats = {}, days = {};
    for (var i = 0; i < S.tx.length; i++) {
      var t = S.tx[i]; if (t.at < r[0] || t.at >= r[1]) continue;
      list.push(t);
      var dk = ymdOf(t.at), d = days[dk] || (days[dk] = { date: dk, income: 0, expense: 0, list: [] });
      d.list.push(t);
      if (t.type === 'income') { inc += t.amount; d.income += t.amount; }
      else if (t.type === 'expense') { exp += t.amount; d.expense += t.amount; }
      else if (t.type === 'saving') sav += t.amount;
      if (t.type === 'income' || t.type === 'expense') { var c = cats[t.cat] || (cats[t.cat] = { id: t.cat, type: t.type, sum: 0, n: 0 }); c.sum += t.amount; c.n++; }
    }
    var byCat = Object.keys(cats).map(function (k) { cats[k].sum = round2(cats[k].sum); return cats[k]; }).sort(function (a, b) { return b.sum - a.sum; });
    var out = { ym: ym, list: list, income: round2(inc), expense: round2(exp), saving: round2(sav), net: round2(inc - exp), byCat: byCat, expCats: byCat.filter(function (c) { return c.type === 'expense'; }), incCats: byCat.filter(function (c) { return c.type === 'income'; }), days: days, count: list.length };
    return (cache[key] = out);
  }
  function trend(n, endYm) {
    endYm = endYm || ymOf(Date.now()); var out = [];
    for (var i = n - 1; i >= 0; i--) { var ym = ymShift(endYm, -i), m = month(ym); out.push({ ym: ym, income: m.income, expense: m.expense, net: m.net }); }
    return out;
  }
  /** 有紀錄的月份（新到舊） */
  function months() {
    var seen = {}, out = [];
    S.tx.forEach(function (t) { var k = ymOf(t.at); if (!seen[k]) { seen[k] = 1; out.push(k); } });
    return out.sort().reverse();
  }

  // ---------- 預算 ----------
  function setBudget(b) {
    var cats = {}; Object.keys(b.cats || {}).forEach(function (k) { var v = round2(b.cats[k]); if (CATBY[k] && CATBY[k].type === 'expense' && v > 0) cats[k] = v; });
    S.budget = { total: Math.max(0, round2(b.total)), cats: cats };
    saveMeta('budget', S.budget); emit('budget');
  }
  function budgetUse(ym) {
    var key = 'b' + ym; if (cache[key]) return cache[key];
    var m = month(ym), total = +S.budget.total || 0, n = daysIn(ym), nowYm = ymOf(Date.now());
    var day = ym === nowYm ? new Date().getDate() : ym < nowYm ? n : 0;
    var used = m.expense, left = round2(total - used), remain = Math.max(1, n - day + (ym === nowYm ? 1 : 0));
    var catMap = {}; m.expCats.forEach(function (c) { catMap[c.id] = c.sum; });
    var cats = Object.keys(S.budget.cats || {}).map(function (id) { var lim = +S.budget.cats[id] || 0, u = catMap[id] || 0; return { id: id, limit: lim, used: u, left: round2(lim - u), pct: lim > 0 ? u / lim : 0 }; }).sort(function (a, b) { return b.pct - a.pct; });
    var out = { ym: ym, total: total, used: used, left: left, pct: total > 0 ? used / total : 0, days: n, day: day, pace: n ? day / n : 0, perDay: total > 0 && ym === nowYm ? Math.max(0, round2(left / remain)) : 0, cats: cats, over: total > 0 && used > total, set: total > 0 };
    return (cache[key] = out);
  }

  // ---------- 儲蓄目標 ----------
  function goalById(id) { for (var i = 0; i < S.goals.length; i++) if (S.goals[i].id === id) return S.goals[i]; return null; }
  function goalSaved(id) { var s = 0; S.tx.forEach(function (t) { if (t.type === 'saving' && t.goal === id) s += +t.amount || 0; }); return round2(s); }
  function goalDeposits(id) { return S.tx.filter(function (t) { return t.type === 'saving' && t.goal === id; }); }
  function addGoal(o) {
    var g = { id: uid('g'), name: String(o.name || '').trim().slice(0, 24) || '新的願望', target: Math.max(1, round2(o.target)), flower: FLBY[o.flower] ? o.flower : 'lily', created: o.created || Date.now(), done: 0, collected: false, note: String(o.note || '').slice(0, 80) };
    if (o.demo) g.demo = true;
    S.goals.push(g); put('goals', g); emit('goals'); return g;
  }
  function updateGoal(id, patch) {
    var g = goalById(id); if (!g) return null;
    if (patch.name != null) g.name = String(patch.name).trim().slice(0, 24) || g.name;
    if (patch.target != null) g.target = Math.max(1, round2(patch.target));
    if (patch.flower != null && FLBY[patch.flower]) g.flower = patch.flower;
    if (patch.note != null) g.note = String(patch.note).slice(0, 80);
    if (patch.collected != null) g.collected = !!patch.collected;
    syncGoal(id, true); put('goals', g); emit('goals'); return g;
  }
  function syncGoal(id, quiet) {
    var g = goalById(id); if (!g) return;
    var full = goalSaved(id) >= g.target;
    if (full && !g.done) g.done = Date.now();
    if (!full && g.done) { g.done = 0; g.collected = false; }
    if (!quiet) put('goals', g);
  }
  /** 刪掉願望：存進去的錢回到原本的帳戶（存入紀錄一併刪除） */
  function delGoal(id) {
    var ids = goalDeposits(id).map(function (t) { return t.id; });
    S.tx = S.tx.filter(function (t) { return ids.indexOf(t.id) < 0; });
    S.goals = S.goals.filter(function (g) { return g.id !== id; });
    delMany('tx', ids); del('goals', id); emit('goals');
  }
  function deposit(goalId, amount, accountId, at, demo) {
    var g = goalById(goalId); if (!g || !(amount > 0)) return null;
    var t = addTx({ type: 'saving', amount: amount, account: accountId, goal: goalId, at: at || Date.now(), note: g.name, demo: demo });
    syncGoal(goalId); emit('goals'); return t;
  }

  // ---------- 消費標本 ----------
  function specimenById(id) { for (var i = 0; i < S.specimens.length; i++) if (S.specimens[i].id === id) return S.specimens[i]; return null; }
  function addSpecimen(o) {
    var s = { id: uid('s'), cat: CATBY[o.cat] ? o.cat : 'other', name: String(o.name || '').trim().slice(0, 40) || '未命名的收藏', price: Math.max(0, round2(o.price)), note: String(o.note || '').slice(0, 600), at: +o.at || Date.now(), created: Date.now() };
    if (o.photo) s.photo = o.photo; if (o.tx) s.tx = o.tx; if (o.demo) s.demo = true;
    S.settings.specSeq = (+S.settings.specSeq || 0) + 1; s.no = S.settings.specSeq; saveSettings();
    S.specimens.push(s); put('specimens', s); emit('specimens'); return s;
  }
  function updateSpecimen(id, patch) {
    var s = specimenById(id); if (!s) return null;
    if (patch.cat != null && CATBY[patch.cat]) s.cat = patch.cat;
    if (patch.name != null) s.name = String(patch.name).trim().slice(0, 40) || s.name;
    if (patch.price != null) s.price = Math.max(0, round2(patch.price));
    if (patch.note != null) s.note = String(patch.note).slice(0, 600);
    if (patch.at != null) s.at = +patch.at || s.at;
    if (patch.photo !== undefined) { if (patch.photo) s.photo = patch.photo; else delete s.photo; }
    put('specimens', s); emit('specimens'); return s;
  }
  function delSpecimen(id) { S.specimens = S.specimens.filter(function (s) { return s.id !== id; }); del('specimens', id); emit('specimens'); }

  // ---------- 照片（縮到長邊 1080 以內再存） ----------
  var photoMem = {};
  function shrink(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error('讀不到這張照片')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { rej(new Error('這個檔案不是可用的圖片')); };
        img.onload = function () {
          var k = Math.min(1, 1080 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
          var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
          try { res(c.toDataURL('image/jpeg', 0.82)); } catch (e) { rej(e); }
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function putPhoto(data) { var p = { id: uid('p'), data: data }; photoMem[p.id] = data; return put('photos', p).then(function () { return p.id; }); }
  function addPhotoFile(file) { return shrink(file).then(putPhoto); }
  function getPhoto(id) {
    if (!id) return Promise.resolve('');
    if (photoMem[id]) return Promise.resolve(photoMem[id]);
    if (mem) return Promise.resolve('');
    return tx('photos', 'readonly', function (s) { return s.get(id); }).then(function (r) { if (r && r.data) photoMem[id] = r.data; return r && r.data ? r.data : ''; });
  }
  function delPhoto(id) { delete photoMem[id]; return del('photos', id); }

  // ---------- 搜尋與篩選 ----------
  function search(f) {
    f = f || {};
    var q = String(f.q || '').trim().toLowerCase(), names = {};
    S.accounts.forEach(function (a) { names[a.id] = a.name; });
    return S.tx.filter(function (t) {
      if (f.type && f.type !== 'all' && t.type !== f.type) return false;
      if (f.cat && t.cat !== f.cat) return false;
      if (f.account && t.account !== f.account && t.toAccount !== f.account) return false;
      if (f.from && t.at < f.from) return false;
      if (f.to && t.at >= f.to) return false;
      if (f.min != null && f.min !== '' && t.amount < +f.min) return false;
      if (f.max != null && f.max !== '' && t.amount > +f.max) return false;
      if (q) {
        var c = CATBY[t.cat], hay = [t.note, t.item, c ? c.zh + ' ' + c.en : TYPE_ZH[t.type], names[t.account], names[t.toAccount], String(t.amount), seqNo(t.no || 0), ymdOf(t.at)].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  /** 常用分類：依最近 90 天的使用次數排序 */
  function topCats(type) {
    var since = Date.now() - 90 * 864e5, n = {};
    S.tx.forEach(function (t) { if (t.type === type && t.at >= since && !t.demo) n[t.cat] = (n[t.cat] || 0) + 1; });
    if (!Object.keys(n).length) S.tx.forEach(function (t) { if (t.type === type) n[t.cat] = (n[t.cat] || 0) + 1; });
    return CATS.filter(function (c) { return c.type === type; }).slice().sort(function (a, b) { return (n[b.id] || 0) - (n[a.id] || 0) || a.no - b.no; });
  }

  /** 常記的項目：最近 120 天裡，同一個分類＋備註＋金額出現兩次以上的（給「記一筆」一鍵帶入）。 */
  function presets(type, n) {
    var since = Date.now() - 120 * 864e5, own = S.tx.some(function (t) { return !t.demo; }), by = {}, out = [];
    S.tx.forEach(function (t) {
      if (t.type !== type || t.at < since || (own && t.demo)) return;
      var label = String(t.item || t.note || '').trim(); if (!label) return;
      var k = t.cat + '|' + label + '|' + t.amount, p = by[k];
      if (!p) { p = by[k] = { cat: t.cat, note: t.note || '', item: t.item || '', label: label, amount: t.amount, account: t.account, n: 0, last: 0 }; out.push(p); }
      p.n++; if (t.at > p.last) { p.last = t.at; p.account = t.account; }
    });
    return out.filter(function (p) { return p.n >= 2; }).sort(function (a, b) { return b.n - a.n || b.last - a.last; }).slice(0, n || 6);
  }

  // ---------- 月末報告 ----------
  function report(ym) {
    var key = 'r' + ym; if (cache[key]) return cache[key];
    var m = month(ym), n = daysIn(ym), nowYm = ymOf(Date.now()), closed = ym < nowYm;
    var elapsed = closed ? n : ym === nowYm ? new Date().getDate() : 0;
    var exps = m.list.filter(function (t) { return t.type === 'expense'; });
    var maxTx = null; exps.forEach(function (t) { if (!maxTx || t.amount > maxTx.amount) maxTx = t; });
    var maxDay = null, spendDays = 0, weekend = 0;
    Object.keys(m.days).forEach(function (k) { var d = m.days[k]; if (d.expense > 0) { spendDays++; if (!maxDay || d.expense > maxDay.expense) maxDay = d; } });
    exps.forEach(function (t) { var w = new Date(t.at).getDay(); if (w === 0 || w === 6) weekend += t.amount; });
    var freq = m.expCats.slice().sort(function (a, b) { return b.n - a.n; })[0] || null;
    var prev = month(ymShift(ym, -1));
    var r = monthRange(ym);
    var out = {
      ym: ym, closed: closed, days: n, elapsed: elapsed, income: m.income, expense: m.expense, net: m.net, saving: m.saving,
      rate: m.income > 0 ? (m.income - m.expense) / m.income : 0, count: m.count,
      avgPerDay: elapsed ? round2(m.expense / elapsed) : 0, spendDays: spendDays, quietDays: Math.max(0, elapsed - spendDays),
      top: m.expCats.slice(0, 5).map(function (c) { return { id: c.id, sum: c.sum, n: c.n, pct: m.expense ? c.sum / m.expense : 0 }; }),
      maxTx: maxTx, maxDay: maxDay, weekendPct: m.expense ? weekend / m.expense : 0, freq: freq,
      prevExpense: prev.expense, delta: prev.expense > 0 ? (m.expense - prev.expense) / prev.expense : null,
      specimens: S.specimens.filter(function (s) { return s.at >= r[0] && s.at < r[1]; }),
      budget: budgetUse(ym)
    };
    return (cache[key] = out);
  }

  // ---------- 示範資料（每一筆都標 demo:true） ----------
  function hasDemo() { return S.tx.some(function (t) { return t.demo; }) || S.accounts.some(function (a) { return a.demo; }) || S.goals.some(function (g) { return g.demo; }) || S.specimens.some(function (s) { return s.demo; }); }
  function loadDemo() {
    if (hasDemo()) return Promise.resolve(false);
    var seed = 20261201; function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    var A = {
      cash: addAccountQuiet({ name: '錢包現金', type: 'cash', initial: 3200 }),
      bank: addAccountQuiet({ name: '薪轉帳戶', type: 'bank', initial: 86000 }),
      card: addAccountQuiet({ name: '信用卡', type: 'card', initial: 0 }),
      pay: addAccountQuiet({ name: '行動支付', type: 'ewallet', initial: 24000 }),
      inv: addAccountQuiet({ name: '定期定額', type: 'invest', initial: 42000 })
    };
    var G = {
      kyoto: addGoalQuiet({ name: '京都賞楓', target: 60000, flower: 'anemone' }),
      camera: addGoalQuiet({ name: '底片相機', target: 18000, flower: 'iris' }),
      rainy: addGoalQuiet({ name: '緊急預備金', target: 120000, flower: 'lily' })
    };
    var now = new Date(), y = now.getFullYear(), mo = now.getMonth(), today = now.getDate(), list = [];
    function at(mOff, d, h, mi) { return new Date(y, mo + mOff, d, h, mi).getTime(); }
    function tx(o) { o.demo = true; list.push(o); }
    var BREAK = [['蛋餅與豆漿', 55], ['飯糰', 45], ['鮪魚三明治', 60], ['燕麥拿鐵', 85]];
    var LUNCH = [['排骨便當', 110], ['牛肉麵', 160], ['鍋燒意麵', 95], ['雞腿飯', 120], ['咖哩飯', 140], ['涼麵與味噌湯', 85]];
    var DINNER = [['自己煮・超市採買', 320], ['拉麵', 260], ['火鍋', 480], ['居酒屋', 720], ['水餃與酸辣湯', 130], ['義大利麵', 290], ['滷味', 150]];
    var CAFE = [['手沖咖啡', 150], ['拿鐵', 120], ['可頌與紅茶', 165]];
    for (var mOff = -3; mOff <= 0; mOff++) {
      var n = new Date(y, mo + mOff + 1, 0).getDate(), last = mOff === 0 ? today : n;
      for (var d = 1; d <= last; d++) {
        var wd = new Date(y, mo + mOff, d).getDay(), wk = wd === 0 || wd === 6;
        if (!(mOff === 0 && d === today && now.getHours() < 9)) { if (rnd() < 0.72) { var b = pick(BREAK); tx({ type: 'expense', cat: 'food', amount: b[1], note: b[0], account: rnd() < 0.5 ? A.cash.id : A.pay.id, at: at(mOff, d, 8, 10 + Math.floor(rnd() * 30)) }); } }
        if (!(mOff === 0 && d === today && now.getHours() < 13)) { var l = pick(LUNCH); tx({ type: 'expense', cat: 'food', amount: l[1], note: l[0], account: rnd() < 0.6 ? A.pay.id : A.cash.id, at: at(mOff, d, 12, 15 + Math.floor(rnd() * 30)) }); }
        if (!(mOff === 0 && d === today && now.getHours() < 20)) { if (rnd() < 0.86) { var dn = pick(DINNER); tx({ type: 'expense', cat: 'food', amount: dn[1] + Math.floor(rnd() * 5) * 10, note: dn[0], account: dn[1] > 400 ? A.card.id : pick([A.cash.id, A.pay.id]), at: at(mOff, d, 19, Math.floor(rnd() * 50)) }); } }
        if (mOff === 0 && d === today) continue;
        if (!wk) tx({ type: 'expense', cat: 'transit', amount: 50 + Math.floor(rnd() * 3) * 10, note: '捷運通勤', account: A.pay.id, at: at(mOff, d, 8, 40) });
        if (rnd() < 0.3) { var c = pick(CAFE); tx({ type: 'expense', cat: 'food', amount: c[1], note: c[0], account: A.pay.id, at: at(mOff, d, 15, Math.floor(rnd() * 50)) }); }
        if (wk && rnd() < 0.5) tx({ type: 'expense', cat: 'leisure', amount: pick([320, 450, 280, 600]), note: pick(['電影', '展覽門票', '桌遊店', 'Live house']), account: A.card.id, at: at(mOff, d, 14, 30) });
        if (rnd() < 0.09) tx({ type: 'expense', cat: 'shopping', amount: pick([390, 680, 1250, 899, 2380]), note: pick(['香氛蠟燭', '文具與筆記本', '藍牙耳機', '陶杯', '檯燈']), item: '', account: A.card.id, at: at(mOff, d, 20, 30) });
        if (rnd() < 0.05) tx({ type: 'expense', cat: 'wear', amount: pick([790, 1280, 1680, 2480]), note: pick(['針織衫', '牛仔褲', '帆布鞋', '風衣']), account: A.card.id, at: at(mOff, d, 16, 20) });
        if (rnd() < 0.04) tx({ type: 'expense', cat: 'health', amount: pick([200, 350, 520]), note: pick(['診所掛號', '藥局', '牙科洗牙']), account: A.cash.id, at: at(mOff, d, 18, 10) });
        if (rnd() < 0.06) tx({ type: 'expense', cat: 'study', amount: pick([380, 450, 1200]), note: pick(['設計年鑑', '線上課程月費', '小說兩本']), account: A.card.id, at: at(mOff, d, 21, 5) });
        if (rnd() < 0.03) tx({ type: 'expense', cat: 'gift', amount: pick([650, 980, 1500]), note: pick(['朋友生日禮物', '花束', '伴手禮']), account: A.card.id, at: at(mOff, d, 17, 45) });
      }
      if (mOff < 0 || today >= 1) tx({ type: 'expense', cat: 'home', amount: 13500, note: '房租', account: A.bank.id, at: at(mOff, 1, 10, 0) });
      if (mOff < 0 || today >= 5) tx({ type: 'income', cat: 'salary', amount: 52000, note: '薪資入帳', account: A.bank.id, at: at(mOff, 5, 9, 0) });
      if (mOff < 0 || today >= 8) { tx({ type: 'expense', cat: 'home', amount: 699, note: '光纖網路', account: A.card.id, at: at(mOff, 8, 9, 30) }); tx({ type: 'expense', cat: 'home', amount: 499, note: '手機月租', account: A.card.id, at: at(mOff, 8, 9, 31) }); }
      if (mOff < 0 || today >= 12) tx({ type: 'expense', cat: 'home', amount: 820 + Math.floor(rnd() * 30) * 10, note: '水電瓦斯', account: A.bank.id, at: at(mOff, 12, 11, 0) });
      if (mOff < 0 || today >= 6) { tx({ type: 'transfer', amount: 3000, note: '儲值', account: A.bank.id, toAccount: A.pay.id, at: at(mOff, 6, 20, 0) }); tx({ type: 'transfer', amount: 4000, note: '提款', account: A.bank.id, toAccount: A.cash.id, at: at(mOff, 6, 20, 5) }); tx({ type: 'transfer', amount: 5000, note: '每月扣款', account: A.bank.id, toAccount: A.inv.id, at: at(mOff, 6, 9, 0) }); }
      if (mOff < 0 || today >= 10) { tx({ type: 'saving', amount: 6000, account: A.bank.id, goal: G.kyoto.id, note: '京都賞楓', at: at(mOff, 10, 21, 0) }); tx({ type: 'saving', amount: 4000, account: A.bank.id, goal: G.rainy.id, note: '緊急預備金', at: at(mOff, 10, 21, 2) }); }
      if (mOff < 0) tx({ type: 'saving', amount: 6000, account: A.bank.id, goal: G.camera.id, note: '底片相機', at: at(mOff, 18, 21, 0) });
      if (mOff === -2) tx({ type: 'income', cat: 'bonus', amount: 12000, note: '專案獎金', account: A.bank.id, at: at(mOff, 20, 9, 0) });
      if (mOff === -1) tx({ type: 'income', cat: 'invest', amount: 1860, note: '股利', account: A.inv.id, at: at(mOff, 22, 9, 0) });
    }
    tx({ type: 'saving', amount: 14000, account: A.bank.id, goal: G.kyoto.id, note: '京都賞楓', at: at(-3, 2, 21, 0) });
    tx({ type: 'expense', cat: 'wear', amount: 4280, note: '冬季羊毛大衣', item: '羊毛大衣', account: A.card.id, at: at(-1, 14, 16, 30) });
    tx({ type: 'expense', cat: 'transit', amount: 1490, note: '高鐵・回家', account: A.card.id, at: at(-1, 24, 18, 10) });
    // 今天稍晚才會發生的固定支出（例如一號早上十點的房租）不要排到未來
    var nowT = Date.now(); list.forEach(function (o, i) { if (o.at > nowT) o.at = nowT - (i % 40 + 2) * 60000; });
    list.sort(function (a, b) { return a.at - b.at; });
    var seq = +S.settings.seq || 0, recs = list.map(function (o) { var t = cleanTx(o); t.no = ++seq; return t; });
    S.settings.seq = seq; S.tx = S.tx.concat(recs).sort(byAt);
    Object.keys(G).forEach(function (k) { syncGoal(G[k].id, true); });
    G.camera.collected = true;
    var sp = [
      { cat: 'wear', name: '羊毛大衣', price: 4280, note: '試穿的時候外面剛好下雨。深藍色，袖口有一點點長，但走路的時候很好看。', at: at(-1, 14, 16, 30) },
      { cat: 'shopping', name: '白瓷陶杯', price: 680, note: '市集上最後一只。杯緣有一個小小的氣泡，老闆說那是窯給的記號。', at: at(-1, 3, 15, 0) },
      { cat: 'study', name: '設計年鑑', price: 1200, note: '放在床頭，睡前翻三頁。', at: at(-2, 9, 21, 5) },
      { cat: 'food', name: '手沖・耶加雪菲', price: 150, note: '靠窗的位子，店裡在放很輕的鋼琴。', at: at(0, Math.max(1, today - 1), 15, 20) }
    ].map(function (o) { var s = { id: uid('s'), cat: o.cat, name: o.name, price: o.price, note: o.note, at: Math.min(o.at, Date.now()), created: Date.now(), demo: true }; S.settings.specSeq = (+S.settings.specSeq || 0) + 1; s.no = S.settings.specSeq; return s; });
    S.specimens = S.specimens.concat(sp);
    var hadBudget = S.budget.total > 0;
    if (!hadBudget) S.budget = { total: 50000, cats: { food: 15000, home: 17000, wear: 6000, transit: 3500, leisure: 3000 }, demo: true };
    S.settings.demoAt = Date.now();
    return Promise.all([putMany('tx', recs), putMany('accounts', S.accounts), putMany('goals', S.goals), putMany('specimens', sp), saveMeta('budget', S.budget), saveSettings()]).then(function () { emit('demo'); return true; });
  }
  function addAccountQuiet(o) { var a = { id: uid('a'), name: o.name, type: o.type, initial: o.initial, note: '', created: Date.now(), archived: false, demo: true }; S.accounts.push(a); return a; }
  function addGoalQuiet(o) { var g = { id: uid('g'), name: o.name, target: o.target, flower: o.flower, created: Date.now() - 100 * 864e5, done: 0, collected: false, note: '', demo: true }; S.goals.push(g); return g; }
  /** 清掉示範資料；你自己記的帳會留下（如果用到了示範帳戶，那個帳戶也會留下來並歸零期初金額） */
  function clearDemo() {
    var txIds = S.tx.filter(function (t) { return t.demo; }).map(function (t) { return t.id; });
    S.tx = S.tx.filter(function (t) { return !t.demo; });
    var used = {}, usedGoal = {}; S.tx.forEach(function (t) { used[t.account] = 1; if (t.toAccount) used[t.toAccount] = 1; if (t.goal) usedGoal[t.goal] = 1; });
    var accDel = [], accKeep = [];
    S.accounts = S.accounts.filter(function (a) { if (!a.demo) return true; if (used[a.id]) { delete a.demo; a.initial = 0; accKeep.push(a); return true; } accDel.push(a.id); return false; });
    var goalDel = [], goalKeep = [];
    S.goals = S.goals.filter(function (g) { if (!g.demo) return true; if (usedGoal[g.id]) { delete g.demo; goalKeep.push(g); return true; } goalDel.push(g.id); return false; });
    goalKeep.forEach(function (g) { syncGoal(g.id, true); });
    var spDel = S.specimens.filter(function (s) { return s.demo; }).map(function (s) { return s.id; });
    S.specimens = S.specimens.filter(function (s) { return !s.demo; });
    if (S.budget.demo) S.budget = { total: 0, cats: {} };
    delete S.settings.demoAt;
    return Promise.all([delMany('tx', txIds), delMany('accounts', accDel), putMany('accounts', accKeep), delMany('goals', goalDel), putMany('goals', goalKeep), delMany('specimens', spDel), saveMeta('budget', S.budget), saveSettings()]).then(function () { emit('demo'); return true; });
  }
  /** 清空全部資料（設定留著） */
  function wipe() {
    S.tx = []; S.accounts = []; S.goals = []; S.specimens = []; S.budget = { total: 0, cats: {} }; S.settings.seq = 0; S.settings.specSeq = 0; S.settings.read = {}; delete S.settings.demoAt; delete S.settings.lastAccount; photoMem = {};
    return Promise.all(['tx', 'accounts', 'goals', 'specimens', 'photos'].map(clearStore).concat([saveMeta('budget', S.budget), saveSettings()])).then(function () { emit('wipe'); });
  }

  // ---------- 匯出／匯入 ----------
  function allPhotos() { if (mem) return Promise.resolve(Object.keys(photoMem).map(function (k) { return { id: k, data: photoMem[k] }; })); return all('photos'); }
  function exportJSON() {
    return allPhotos().then(function (ph) {
      return JSON.stringify({ app: 'warmth-ledger', version: 1, exportedAt: new Date().toISOString(), currency: S.settings.currency, settings: { theme: S.settings.theme, currency: S.settings.currency, seq: S.settings.seq, specSeq: S.settings.specSeq }, budget: S.budget, accounts: S.accounts, tx: S.tx, goals: S.goals, specimens: S.specimens, photos: ph }, null, 1);
    });
  }
  function csvCell(v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  var CSV_HEAD = ['編號', '日期', '時間', '類型', '分類', '帳戶', '轉入帳戶', '金額', '商品名稱', '備註'];
  function exportCSV(list) {
    var names = {}; S.accounts.forEach(function (a) { names[a.id] = a.name; });
    var rows = [CSV_HEAD.join(',')];
    (list || S.tx).slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (t) {
      var d = new Date(t.at), c = CATBY[t.cat], g = t.goal ? goalById(t.goal) : null;
      rows.push([seqNo(t.no || 0), ymdOf(t.at), pad(d.getHours()) + ':' + pad(d.getMinutes()), TYPE_ZH[t.type], c ? c.zh : (g ? g.name : ''), names[t.account] || '', names[t.toAccount] || '', t.amount, t.item || '', t.note || ''].map(csvCell).join(','));
    });
    return '﻿' + rows.join('\r\n') + '\r\n';
  }
  function parseCSV(text) {
    text = String(text || '').replace(/^﻿/, '');
    var rows = [], row = [], cell = '', q = false, i = 0, ch;
    for (; i < text.length; i++) {
      ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else cell += ch;
    }
    row.push(cell); if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows;
  }
  var HEAD_MAP = { '日期': 'date', 'date': 'date', '時間': 'time', 'time': 'time', '類型': 'type', 'type': 'type', '分類': 'cat', 'category': 'cat', '帳戶': 'account', 'account': 'account', '轉入帳戶': 'to', 'to': 'to', '金額': 'amount', 'amount': 'amount', '商品名稱': 'item', 'item': 'item', '備註': 'note', 'note': 'note', '說明': 'note', 'memo': 'note', '編號': 'no', 'no': 'no' };
  var TYPE_IN = { '支出': 'expense', 'expense': 'expense', '收入': 'income', 'income': 'income', '轉帳': 'transfer', 'transfer': 'transfer', '存入儲蓄': 'saving', 'saving': 'saving' };
  /** 匯入 CSV：欄位至少要有「日期」和「金額」。回傳 { added, skipped, errors[] } */
  function importCSV(text) {
    var rows = parseCSV(text), res = { added: 0, skipped: 0, errors: [] };
    if (rows.length < 2) { res.errors.push('檔案裡沒有資料列。第一列要是欄位名稱（日期、金額…），第二列開始才是紀錄。'); return Promise.resolve(res); }
    var idx = {}; rows[0].forEach(function (h, i) { var k = HEAD_MAP[String(h).trim().toLowerCase()] || HEAD_MAP[String(h).trim()]; if (k && idx[k] == null) idx[k] = i; });
    if (idx.date == null || idx.amount == null) { res.errors.push('找不到「日期」或「金額」欄位。請確認第一列的欄位名稱。'); return Promise.resolve(res); }
    var byName = {}; S.accounts.forEach(function (a) { byName[a.name] = a; });
    var catZh = {}; CATS.forEach(function (c) { catZh[c.zh] = c; catZh[c.en.toLowerCase()] = c; catZh[c.id] = c; });
    function acc(name) {
      name = String(name || '').trim(); if (!name) return null;
      if (byName[name]) return byName[name];
      var a = { id: uid('a'), name: name.slice(0, 20), type: 'bank', initial: 0, note: '匯入時建立', created: Date.now(), archived: false };
      S.accounts.push(a); byName[name] = a; newAcc.push(a); return a;
    }
    var newAcc = [], recs = [], seq = +S.settings.seq || 0, dflt = null, have = {};
    S.tx.forEach(function (x) { have[x.at + '|' + x.amount + '|' + x.account + '|' + (x.note || '') + '|' + x.type] = 1; });
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], get = function (k) { return idx[k] == null ? '' : String(r[idx[k]] == null ? '' : r[idx[k]]).trim(); };
      var ds = get('date').replace(/[./]/g, '-'), mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(ds), amt = parseFloat(get('amount').replace(/[^\d.\-]/g, ''));
      if (!mt || !isFinite(amt) || amt === 0) { res.skipped++; if (res.errors.length < 5) res.errors.push('第 ' + (i + 1) + ' 列：' + (!mt ? '日期要寫成 2026-12-01 這種格式' : '金額不是數字')); continue; }
      var tm = /^(\d{1,2}):(\d{2})/.exec(get('time')) || [0, 12, 0];
      var type = TYPE_IN[get('type').toLowerCase()] || TYPE_IN[get('type')] || (amt < 0 ? 'expense' : null);
      var c = catZh[get('cat')] || catZh[get('cat').toLowerCase()];
      if (!type) type = c ? c.type : 'expense';
      var a = acc(get('account'));
      if (!a) { if (!dflt) dflt = liveAccounts()[0] || acc('匯入的帳戶'); a = dflt; }
      var o = { type: type, amount: Math.abs(amt), at: new Date(+mt[1], +mt[2] - 1, +mt[3], +tm[1], +tm[2]).getTime(), account: a.id, note: get('note'), item: get('item') };
      if (type === 'transfer') { var to = acc(get('to')); if (!to || to.id === a.id) { res.skipped++; if (res.errors.length < 5) res.errors.push('第 ' + (i + 1) + ' 列：轉帳要有不同的「轉入帳戶」'); continue; } o.toAccount = to.id; }
      else if (type === 'saving') { var gname = get('cat') || get('note'), g = S.goals.filter(function (x) { return x.name === gname; })[0]; if (!g) { res.skipped++; if (res.errors.length < 5) res.errors.push('第 ' + (i + 1) + ' 列：找不到名叫「' + gname + '」的儲蓄目標'); continue; } o.goal = g.id; }
      else o.cat = c && c.type === type ? c.id : (type === 'income' ? 'income' : 'other');
      var dk = o.at + '|' + o.amount + '|' + o.account + '|' + (o.note || '') + '|' + type; if (have[dk]) { res.dups = (res.dups || 0) + 1; continue; } have[dk] = 1;
      var t = cleanTx(o); t.no = ++seq; recs.push(t);
    }
    S.settings.seq = seq; S.tx = S.tx.concat(recs).sort(byAt); res.added = recs.length;
    S.goals.forEach(function (g) { syncGoal(g.id, true); });
    return Promise.all([putMany('tx', recs), putMany('accounts', newAcc), putMany('goals', S.goals), saveSettings()]).then(function () { emit('import'); return res; });
  }
  // 匯入的備份可能是別人傳來的：畫面有不少地方把編號、類型、數字直接接進 HTML（data-id="…"、class、N°…），
  // 所以先整理成程式自己會產生的樣子：編號只能是英數、類型只收認得的、數字轉成數字、照片只收整段 base64 的圖。其他欄位原樣保留
  var IMP_ID = /^[A-Za-z0-9_.:-]{1,64}$/, IMP_PHOTO = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/;
  function impId(v) { return typeof v === 'string' && IMP_ID.test(v); }
  function impRecs(arr, fix) {
    return (Array.isArray(arr) ? arr : []).filter(function (r) { return r && typeof r === 'object' && impId(r.id); }).map(function (r) {
      ['account', 'toAccount', 'goal', 'tx', 'photo'].forEach(function (k) { if (r[k] != null && !impId(r[k])) delete r[k]; });
      ['name', 'note', 'item'].forEach(function (k) { if (r[k] != null) r[k] = String(r[k]); });
      if (r.no != null) r.no = Math.max(0, Math.floor(+r.no) || 0);
      if (r.created != null) r.created = +r.created || Date.now();
      if (r.at != null) r.at = +r.at || Date.now();
      fix(r); return r;
    });
  }
  function impClean(o) {
    return {
      accounts: impRecs(o.accounts, function (r) { if (!ACCTBY[r.type]) r.type = 'cash'; r.initial = round2(r.initial); r.archived = !!r.archived; r.name = (r.name || '').slice(0, 20) || '帳戶'; if (r.note != null) r.note = r.note.slice(0, 80); }),
      goals: impRecs(o.goals, function (r) { if (!FLBY[r.flower]) r.flower = 'lily'; r.target = Math.max(1, round2(r.target)); r.done = round2(r.done); r.collected = !!r.collected; r.name = (r.name || '').slice(0, 24) || '願望'; if (r.note != null) r.note = r.note.slice(0, 80); }),
      specimens: impRecs(o.specimens, function (r) { if (!CATBY[r.cat]) r.cat = 'other'; r.price = Math.max(0, round2(r.price)); r.name = (r.name || '').slice(0, 40) || '收藏'; if (r.note != null) r.note = r.note.slice(0, 600); }),
      tx: impRecs(o.tx, function (r) {
        if (!TYPE_ZH[r.type]) r.type = 'expense';
        if (r.type === 'expense' || r.type === 'income') { if (!CATBY[r.cat] || CATBY[r.cat].type !== r.type) r.cat = r.type === 'income' ? 'income' : 'other'; } else r.cat = '';
        if (r.note != null) r.note = r.note.slice(0, 200); if (r.item != null) r.item = r.item.slice(0, 60);
      }),
      photos: (Array.isArray(o.photos) ? o.photos : []).filter(function (p) { return p && impId(p.id) && typeof p.data === 'string' && IMP_PHOTO.test(p.data); }),
      budget: o.budget && typeof o.budget === 'object' ? (function (b) { var cats = {}; if (b.cats && typeof b.cats === 'object') Object.keys(b.cats).forEach(function (k) { var v = round2(b.cats[k]); if (CATBY[k] && CATBY[k].type === 'expense' && v > 0) cats[k] = v; }); return { total: Math.max(0, round2(b.total)), cats: cats }; })(o.budget) : null
    };
  }
  /** 匯入 JSON（歲序簿自己匯出的檔案）。mode：'merge' 只加入沒有的紀錄；'replace' 先清空再放入 */
  function importJSON(text, mode) {
    var o; try { o = JSON.parse(text); } catch (e) { return Promise.reject(new Error('這不是有效的 JSON 檔。')); }
    if (!o || o.app !== 'warmth-ledger' || !Array.isArray(o.tx) || !Array.isArray(o.accounts)) return Promise.reject(new Error('這個檔案不是歲序簿匯出的備份。'));
    var C = impClean(o);
    var pre = mode === 'replace' ? wipe() : Promise.resolve();
    return pre.then(function () {
      var res = { added: 0, skipped: 0 };
      function merge(key, arr) { var have = {}; S[key].forEach(function (r) { have[r.id] = 1; }); var add = (arr || []).filter(function (r) { if (!okRec(r)) return false; if (have[r.id]) { res.skipped++; return false; } return true; }); S[key] = S[key].concat(add); res.added += add.length; return add; }
      var a = merge('accounts', C.accounts), g = merge('goals', C.goals), s = merge('specimens', C.specimens);
      var seq = +S.settings.seq || 0, t = merge('tx', C.tx).map(function (r) { r.amount = Math.abs(round2(r.amount)); r.at = +r.at || Date.now(); if (mode !== 'replace' || !r.no) r.no = ++seq; else seq = Math.max(seq, r.no); return r; });
      S.settings.seq = seq; S.tx.sort(byAt);
      S.settings.specSeq = Math.max(+S.settings.specSeq || 0, S.specimens.reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0));
      if (mode === 'replace' && C.budget) S.budget = C.budget;
      else if (!S.budget.total && C.budget && C.budget.total) S.budget = C.budget;
      if (o.settings && CURBY[o.settings.currency] && mode === 'replace') S.settings.currency = o.settings.currency;
      var ph = C.photos;
      ph.forEach(function (p) { photoMem[p.id] = p.data; });
      return Promise.all([putMany('accounts', a), putMany('goals', g), putMany('specimens', s), putMany('tx', t), putMany('photos', ph), saveMeta('budget', S.budget), saveSettings()]).then(function () { emit('import'); return res; });
    });
  }

  LG.D = {
    ready: ready, S: S, on: on, reload: reload,
    CATS: CATS, CATBY: CATBY, ACCT_TYPES: ACCT_TYPES, ACCTBY: ACCTBY, FLOWERS: FLOWERS, FLBY: FLBY, CURRENCIES: CURRENCIES, TYPE_ZH: TYPE_ZH,
    cur: cur, fmt: fmt, num: num, seqNo: seqNo, pad: pad, ymOf: ymOf, ymdOf: ymdOf, ymShift: ymShift, ymParts: ymParts, daysIn: daysIn, monthRange: monthRange, round2: round2,
    setSetting: setSetting,
    accountById: accountById, liveAccounts: liveAccounts, addAccount: addAccount, updateAccount: updateAccount, delAccount: delAccount, accountTx: accountTx, balance: balance, balances: balances, setBalance: setBalance, netWorth: netWorth, savedTotal: savedTotal,
    txById: txById, addTx: addTx, updateTx: updateTx, delTx: delTx, restoreTx: restoreTx,
    month: month, trend: trend, months: months, setBudget: setBudget, budgetUse: budgetUse,
    goalById: goalById, goalSaved: goalSaved, goalDeposits: goalDeposits, addGoal: addGoal, updateGoal: updateGoal, delGoal: delGoal, deposit: deposit,
    specimenById: specimenById, addSpecimen: addSpecimen, updateSpecimen: updateSpecimen, delSpecimen: delSpecimen,
    addPhotoFile: addPhotoFile, putPhoto: putPhoto, getPhoto: getPhoto, delPhoto: delPhoto,
    search: search, topCats: topCats, presets: presets, report: report,
    hasDemo: hasDemo, loadDemo: loadDemo, clearDemo: clearDemo, wipe: wipe,
    short: short, exportJSON: exportJSON, exportCSV: exportCSV, importJSON: importJSON, importCSV: importCSV, parseCSV: parseCSV
  };
})();
