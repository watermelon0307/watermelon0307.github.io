/* WARMTH QUICK｜餘溫快捷中心 · 資料與規則（window.YWQuick）
   外殼（yw-quick.js）和聊天頁（os/quick-chat.js）共用這一份；這裡不畫畫面、不碰網路、不花虹幣。
   - 角色的備註、簽名、標籤……存在 warmth.quick.chars（跟著雲端存檔與身分走），**和角色原始設定分開**：
     不寫回 /api/characters，AI 看到的名字、人設、記憶都不變；清掉這一份就回到原本的樣子。
   - 介面設定（工具列、手勢、快捷鍵、工具箱、工作流）存在 warmth.quick.cfg。
   - 只屬於這台裝置的（浮窗位置、剪貼簿、記事本、最近操作）存在 warmth.local.quick。 */
(function (root) {
  'use strict';
  if (root.YWQuick) return;
  var CK = 'warmth.quick.chars', GK = 'warmth.quick.cfg', LK = 'warmth.local.quick';
  var SIG_MAX = 200, HIS_MAX = 20, POOL_MAX = 30, OPS_MAX = 40;

  // ---------- 讀寫 ----------
  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  var cache = {};
  function read(k,strict) {
    var s = ls(), raw = null;
    if (strict && !s) return null;
    try { raw = s ? s.getItem(k) : (cache[k] ? cache[k].raw : null); }
    catch (e) { if (strict) return null; }
    var c = cache[k];
    if (c && c.raw === raw) return strict && c.invalid ? null : c.val;
    var v = null;
    try { v = raw ? JSON.parse(raw) : null; } catch (e) { v = null; }
    var invalid = !v || typeof v !== 'object' || Array.isArray(v);
    if (invalid) v = {};
    cache[k] = {raw:raw, val:v, invalid:invalid && raw!==null};
    return strict && cache[k].invalid ? null : v;
  }
  var subs = [];
  function canChange() {
    try {
      return root.YWIdn?.isCurrent?.()!==false && root.WOS?.isCurrentProfile?.()!==false;
    } catch (_) { return false; }
  }
  function write(k, v, why) {
    if (!canChange()) return false;
    var raw, s = ls();
    if (!s) return false;
    try {
      raw = JSON.stringify(v);
      s.setItem(k, raw);
      if (s.getItem(k) !== raw) return false;
    } catch (e) { return false; }
    cache[k] = { raw: raw, val: v };
    notify(k,why);
    return true;
  }
  function notify(k,why) {
    subs.slice().forEach(function (f) { try { f(k, why || ''); } catch (e) { console.warn('[quick]', e); } });
  }
  function on(f) { subs.push(f); return function () { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; }
  if (root.addEventListener) root.addEventListener('storage', function (e) {
    if (e.key === null || e.key === CK || e.key === GK || e.key === LK) subs.slice().forEach(function (f) { try { f(e.key || CK, 'storage'); } catch (er) { /* 略過 */ } });
  });
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function cut(t, n) { return Array.from(String(t == null ? '' : t)).slice(0, n).join(''); }
  function len(t) { return Array.from(String(t || '')).length; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hex(v) { return /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : ''; }

  // ---------- 角色 ----------
  // Display code can use defaults. Editors must distinguish a missing row
  // from an unreadable book, including the first read used to build a patch.
  function editable(id) {
    if (!id) return null;
    var all = read(CK,true);
    if (!all || (Object.hasOwn(all,id) && obj(all[id]) !== all[id])) return null;
    return all;
  }
  function char(id,strict) {
    var all = strict===true ? editable(id) : read(CK);
    return !all ? null : Object.hasOwn(all,id) ? obj(all[id]) : {};
  }
  function chars() { return read(CK); }
  // Clear just the matching deadlines in a single storage write, retaining
  // notes, tags and changes made while a save was pending.
  function clearMutes(due) {
    var all=read(CK,true), next=null;
    if (!all) return false;
    for(var pair of due){
      var id=pair[0], end=pair[1];
      if(!Object.hasOwn(all,id) || all[id]?.mu!==end || end>Date.now())continue;
      if(!next)next=Object.assign(Object.create(null),all);
      var entry=Object.assign({},all[id]);
      delete entry.mu;
      if(Object.keys(entry).length)next[id]=entry;else delete next[id];
    }
    return !next || write(CK,next,'mute-expired');
  }
  /** 改一位角色的快捷資料。label 有給就記進「最近操作」，可以撤銷 */
  function setChar(id, patch, label) {
    return saveChar(editable(id), id, patch, label);
  }
  function saveChar(book,id,patch,label) {
    if (!book) return false;
    var all = Object.assign(Object.create(null), book);
    var was = {}, next = Object.assign({}, obj(all[id]));
    if (label) for (var field of Object.keys(patch)) was[field]=clone(next[field]);
    Object.keys(patch).forEach(function (k) { if (patch[k] === undefined || patch[k] === '' || patch[k] === null || (Array.isArray(patch[k]) && !patch[k].length)) delete next[k]; else next[k] = patch[k]; });
    if (Object.keys(next).length) all[id] = next; else delete all[id];
    if (!write(CK, all, 'char')) return false;
    if (label) logOp({ t: label, k: 'char', id: id, was:was, fields:Object.keys(patch) });
    return true;
  }
  /** 改備註：舊的記進暱稱歷史 */
  function setRemark(id, name) {
    name = cut(String(name || '').replace(/\s+/g, ' ').trim(), 24);
    var book = editable(id);
    if (!book) return false;
    var c = obj(book[id]), h = arr(c.nh).filter(function (x) { return x && x[0] !== c.rk; });
    if (c.rk && c.rk !== name) h.unshift([c.rk, Date.now()]);
    return saveChar(book, id, { rk: name, nh: h.slice(0, HIS_MAX) }, name ? '備註改成「' + name + '」' : '清除備註');
  }
  /** 列表和聊天室頂端顯示的名字 */
  function nameOf(id, orig, entry) { var c = entry || char(id); return c.rk || c.nick || orig || ''; }

  // ---------- 簽名 ----------
  var DECO = ['', '🌙', '🖤', '🦋', '☁️', '🪐', '🎧', '🫧', '🥀', '🐈‍⬛', '✦'];
  var SIG_TYPES = [
    ['daily', '日常', ['今天的咖啡有點苦。', '洗好的衣服曬到太陽了。', '晚一點再回你，別等太久。']],
    ['cold', '冷淡', ['忙。', '有事說事。', '不在。別問。']],
    ['lit', '文藝', ['風把整條街吹成了海。', '我把月亮摺好，放進抽屜。', '有些話只適合寫在起霧的窗上。']],
    ['ele', '電子', ['SYSTEM ONLINE_', 'signal lost … retry', '01:27 // still awake']],
    ['fun', '搞怪', ['本人已被貓徵用。', '正在假裝很忙。', '電量 3%，嘴硬 100%。']],
    ['jp', '日文', ['また明日ね。', '静かな夜が好き。', '眠れない夜のラジオ。']],
    ['kao', '顏文字', ['( ˘ω˘ ) zZ', '(´-ω-`)…', '٩(ˊᗜˋ*)و']],
    ['plot', '劇情', ['如果你看到這行字，代表我還沒走遠。', '第七天，雨還沒停。', '鑰匙在老地方。']],
    ['blank', '留白', ['……', '——', '。']],
    ['own', '自訂', []]
  ];
  var FEST = { '01-01': '新年', '02-14': '情人節', '10-31': '萬聖節', '12-24': '平安夜', '12-25': '聖誕節', '12-31': '跨年' };
  function md(d) { return ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function slot(d) { var h = d.getHours(); return h >= 5 && h < 12 ? 'am' : h >= 12 && h < 18 ? 'pm' : 'nt'; }
  function seed(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /** 現在該顯示哪一句。順序：世界線 → 節日 → 定時 → 隨機池 → 手動寫的（沒過期）→ 角色原本的
      回傳 { t, deco, fx, show, from }；from=orig 表示用的是角色自己的簽名 */
  function sigOf(id, orig, opt, entry) {
    var s = obj((entry || char(id)).sig), o = opt || {}, d = new Date(o.now || Date.now()), t = '', from = '';
    var wl = o.conv && obj(s.wl)[o.conv];
    if (wl) { t = wl; from = 'world'; }
    else if (s.fest && obj(s.fest)[md(d)]) { t = s.fest[md(d)]; from = 'fest'; }
    else if (s.schOn && obj(s.sch)[slot(d)]) { t = s.sch[slot(d)]; from = 'sched'; }
    else if (s.poolOn && arr(s.pool).length) { t = s.pool[seed(id + d.toDateString() + (o.salt || 0)) % s.pool.length]; from = 'pool'; }
    else if (s.t && !(s.until && s.until <= d.getTime())) { t = s.t; from = 'own'; }
    else if (s.until && s.until <= d.getTime() && s.prev) { t = s.prev; from = 'own'; }
    else { t = orig || ''; from = 'orig'; }
    return { t: t, deco: DECO.indexOf(s.deco) > 0 ? s.deco : '', fx: /^(type|grad|star)$/.test(s.fx) ? s.fx : '', show: s.show !== false, from: from, by: s.by || '' };
  }
  function sigLine(id, orig, opt, entry) { var s = sigOf(id, orig, opt, entry); return s.show ? (s.deco ? s.deco + ' ' : '') + String(s.t || '').replace(/\s*\n+\s*/g, ' ') : ''; }
  /** 寫一句新的簽名；by：me（你）或 ai（AI 生成，標示虛構） */
  function signatureBook(id) {
    var book=editable(id), sig=book?.[id]?.sig;
    return sig!=null && obj(sig)!==sig ? null : book;
  }
  function setSig(id, text, opt) {
    var book = signatureBook(id);
    if (!book) return false;
    var o = opt || {}, s = Object.assign({}, obj(book[id]?.sig)), t = cut(String(text || '').replace(/\r/g, '').trim(), SIG_MAX);
    if (o.by === 'ai' && s.lock) return false;
    if (s.t && s.t !== t) s.h = [[s.t, Date.now(), s.by || 'me']].concat(arr(s.h).filter(function (x) { return x && x[0] !== s.t && x[0] !== t; })).slice(0, HIS_MAX);
    if (o.until) { s.prev = s.until ? s.prev || '' : s.t || ''; s.until = o.until; } else { delete s.until; delete s.prev; }
    if (t) s.t = t; else delete s.t;
    s.by = o.by === 'ai' ? 'ai' : 'me';
    ['deco', 'fx', 'ty'].forEach(function (k) { if (k in o) { if (o[k]) s[k] = o[k]; else delete s[k]; } });
    if ('show' in o) { if (o.show === false) s.show = false; else delete s.show; }
    return saveChar(book,id, { sig: s }, o.quiet ? '' : t ? '簽名改成「' + cut(t.replace(/\n/g, ' '), 12) + '」' : '恢復原本的簽名');
  }
  function patchSig(id, p, label) {
    var book = signatureBook(id);
    if (!book) return false;
    var s = Object.assign({}, obj(book[id]?.sig));
    Object.keys(p).forEach(function (k) { if (p[k] === undefined || p[k] === null || p[k] === '') delete s[k]; else s[k] = p[k]; });
    return saveChar(book,id, { sig: Object.keys(s).length ? s : undefined }, label);
  }
  /** AI 自動更新：預設關；只有 mode=auto、沒鎖、隔夠久、今天沒到上限才會動 */
  function sigAuto(id, now) {
    var s = obj(char(id).sig), a = obj(s.ai), t = now || Date.now(), day = new Date(t).toDateString();
    if (a.mode !== 'auto') return { ok: false, why: 'off' };
    if (s.lock) return { ok: false, why: 'lock' };
    var gap = Math.max(6, Number(a.every) || 24) * 3600000;
    if (a.last && t - a.last < gap) return { ok: false, why: 'gap' };
    var used = a.day === day ? Number(a.used) || 0 : 0, cap = Number(a.cap);
    if (!(cap > 0)) return { ok: false, why: 'cap' };
    if (used >= cap) return { ok: false, why: 'cap' };
    return { ok: true, used: used, cap: cap, ask: a.ask !== false };
  }
  function sigSpent(id, rc, now) {
    var book = signatureBook(id);
    if (!book) return false;
    var s = obj(book[id]?.sig), a = Object.assign({}, obj(s.ai)), t = now || Date.now(), day = new Date(t).toDateString();
    a.used = (a.day === day ? Number(a.used) || 0 : 0) + (Number(rc) || 0); a.day = day; a.last = t;
    return saveChar(book,id,{sig:Object.assign({},s,{ai:a})});
  }

  // ---------- 狀態、免打擾 ----------
  var PRES = [['🎧', '戴著耳機'], ['☕', '喝咖啡'], ['📖', '看書中'], ['🌙', '準備睡了'], ['🚶', '在路上'], ['🖤', '不想說話'], ['🎮', '遊戲中'], ['🫧', '發呆']];
  function statusOf(id, now, entry) { var s = obj((entry || char(id)).st); return s.t && !(s.until && s.until <= (now || Date.now())) ? { e: cut(s.e, 4), t: s.t } : null; }
  function muteLeft(id, now) { var m = Number(char(id).mu) || 0; return m ? m - (now || Date.now()) : 0; }

  // ---------- 搜尋：名字、備註、暱稱、別名、標籤、代號、分組 ----------
  function haystack(id, orig, entry) {
    var c = entry || char(id);
    return [orig, c.rk, c.nick, c.code, c.grp, c.desc, c.src].concat(arr(c.al), arr(c.tags).map(function (t) { return t && t[0]; })).filter(Boolean).join('\n').toLowerCase();
  }
  function match(id, orig, q, entry) { q = String(q || '').trim().toLowerCase(); return !q || haystack(id, orig, entry).indexOf(q) >= 0; }
  function allTags() { var m = {}, all = read(CK); Object.keys(all).forEach(function (id) { arr(all[id].tags).forEach(function (t) { if (t && t[0] && !m[t[0]]) m[t[0]] = hex(t[1]) || '#8FB2D6'; }); }); return Object.keys(m).map(function (k) { return [k, m[k]]; }); }
  var GROUPS0 = [['收藏', '#E7A8B8'], ['OC', '#A9B8F0'], ['遊戲角色', '#8FCFC4'], ['學習助手', '#E3C68C']];
  function groups(strict) {
    var rows=groupNames(read(GK,strict===true));
    return rows || (strict===true ? null : GROUPS0);
  }
  // 分組資訊沿用角色與設定的兩個存檔。整批只寫一次名冊，兩份都
  // 確認成功才通知訂閱者。第二份失敗時只還原本輪寫入、未被改過的值。
  function commitGroups(book,settings) {
    var s = ls(), touched = [];
    if (!s || !canChange()) return false;
    try {
      for (var [key,value] of [[CK,book],[GK,settings]]) {
        if (!value) continue;
        var before = cache[key].raw;
        if (s.getItem(key)!==before) throw Error('分組資料已變更');
        var raw = JSON.stringify(value);
        if (raw===before) continue;
        s.setItem(key,raw);
        touched.push({key,raw,before,value});
        if (s.getItem(key)!==raw) throw Error('分組尚未儲存');
      }
    } catch (e) {
      for (var item of touched.reverse()) {
        try {
          if (s.getItem(item.key)!==item.raw) continue;
          if (item.before===null) s.removeItem(item.key); else s.setItem(item.key,item.before);
        } catch (_) { /* 重新讀取實際保留的版本 */ }
      }
      return false;
    }
    for (var row of touched) cache[row.key] = {raw:row.raw,val:row.value};
    for (var update of touched) notify(update.key,'groups');
    return true;
  }
  function groupNames(c) {
    if (!c || (c.groups!=null && !Array.isArray(c.groups))) return null;
    var rows = c.groups?.length ? c.groups : GROUPS0;
    if (!rows.every(g=>Array.isArray(g) && typeof g[0]==='string' && g[0])) return null;
    return rows;
  }
  function assignGroup(book,id,name) {
    var entry = Object.assign({},book[id]);
    if (name) entry.grp=name; else delete entry.grp;
    if (Object.keys(entry).length) book[id]=entry; else delete book[id];
  }
  // Select from the latest book, including characters added while the sheet
  // was open. The undo record includes only memberships, never whole cards.
  function changeGroups(ids,to,before,next,offerUndo) {
    var c=read(GK,true), rows=groupNames(c), from='', settings=null;
    if (!rows || typeof to!=='string') return false;
    if (next) {
      if (JSON.stringify(rows)!==JSON.stringify(before) || !groupNames({groups:next}) ||
          !next.length || next.length>12 || new Set(next.map(x=>x[0])).size!==next.length) return false;
      var added=next.filter(x=>!rows.some(y=>x[0]===y[0]));
      var removed=rows.filter(x=>!next.some(y=>x[0]===y[0]));
      if (removed.length>1 || added.length>1) return false;
      from=removed[0]?.[0] || '';
      to=added[0]?.[0] || '';
      settings=Object.assign({},c,{groups:clone(next)});
    } else if (to && !rows.some(g=>g[0]===to)) return false;
    var original=read(CK,true), book=null, previous=[];
    if (!original) return false;
    var selected=next ? (from ? Object.keys(original).filter(id=>original[id]?.grp===from) : []) : new Set(ids);
    for (var id of selected) {
      if (!id || typeof id!=='string' || (Object.hasOwn(original,id) && obj(original[id])!==original[id])) return false;
      var was=original[id]?.grp || '';
      if (typeof was!=='string') return false;
      if (was===to) continue;
      if (!book) book=Object.assign(Object.create(null),original);
      previous.push([id,was]);
      assignGroup(book,id,to);
    }
    if (!book && (!next || JSON.stringify(rows)===JSON.stringify(next))) return true;
    if (!commitGroups(book,settings)) return false;
    var title=next ? '改了分組' : (to ? '移到「'+to+'」' : '移出分組')+' · '+previous.length+' 位';
    var op={t:title,k:'groups',previous,to,after:settings?.groups,rawGroups:next ? c.groups : undefined};
    var logged=logOp(op), used=false;
    // Bind Undo to this edit, even after a later operation in another pane.
    // If local history was full the committed change still has its own
    // in-memory receipt. restoreGroups rejects intervening membership edits.
    if (typeof offerUndo==='function') offerUndo(function () {
      if (used || !canChange()) return false;
      used=true;
      if (!logged) return restoreGroups(op);
      var found=arr(local(true)?.ops).find(row=>row?.i===op.i);
      return !!found && JSON.stringify(found)===JSON.stringify(op) && !!undo(op.i);
    });
    return true;
  }
  function restoreGroups(o) {
    var c=read(GK,true), rows=groupNames(c), settings=null, original=read(CK,true);
    if (!original || !rows || !Array.isArray(o.previous) || typeof o.to!=='string') return false;
    if (o.after) {
      if (JSON.stringify(rows)!==JSON.stringify(o.after)) return false;
      settings=Object.assign({},c);
      if (o.rawGroups===undefined) delete settings.groups; else settings.groups=o.rawGroups;
      if (!groupNames(settings)) return false;
    }
    var book=Object.assign(Object.create(null),original);
    for (var pair of o.previous) {
      if (!Array.isArray(pair) || typeof pair[0]!=='string' || typeof pair[1]!=='string') return false;
      var id=pair[0], name=pair[1];
      if ((original[id]?.grp || '')!==o.to || (Object.hasOwn(original,id) && obj(original[id])!==original[id])) return false;
      if (!settings && name && !rows.some(g=>g[0]===name)) return false;
      assignGroup(book,id,name);
    }
    // Do not orphan someone added to this group after the original action.
    if (settings) {
      var prior=groupNames(settings);
      var removed=rows.filter(x=>!prior.some(y=>x[0]===y[0]));
      if (removed.some(g=>Object.values(book).some(c=>c?.grp===g[0]))) return false;
    }
    return commitGroups(o.previous.length ? book : null,settings);
  }

  // ---------- 介面設定 ----------
  var DEF = {
    bar: { items: ['theme', 'memory', 'model', 'note', 'voice', 'world', 'search', 'fav'], hide: [], pins: [] },
    box: ['theme', 'memory', 'model', 'save', 'translate', 'newnote'],
    ges: { swipeL: ['pin', 'mute', 'archive'], swipeR: 'read', dbl: 'card', name: 'remark', blank: 'batch', pull: 'search', sig: 'sig', hold: 'menu' },
    keys: { spot: 'Mod+K', theme: 'Mod+T', memory: 'Mod+M', save: 'Mod+Shift+S', find: 'Mod+Shift+F', tab: 'Mod+1', panel: 'Mod+J', note: 'Mod+Shift+N' },
    float: { on: false, drag: true, snap: true, dock: true, keep: true, pages: true, dodge: true, full: true, turn: true, day: true, low: true, lowAt: 100, priv: false, rooms: false, alpha: 25, size: 'm', disp: 'full', est: true },
    long: true
  };
  function cfg() {
    var c = read(GK), o = {};
    Object.keys(DEF).forEach(function (k) {
      var d = DEF[k], v = c[k];
      o[k] = Array.isArray(d) ? (Array.isArray(v) ? v : d.slice()) : d && typeof d === 'object' ? Object.assign({}, d, obj(v)) : v === undefined ? d : v;
    });
    Object.keys(c).forEach(function (k) { if (!(k in o)) o[k] = c[k]; });
    return o;
  }
  function setCfg(patch, label) {
    var current = read(GK,true);
    if (!current) return false;
    var c = Object.assign(Object.create(null),current), was = {};
    Object.keys(patch).forEach(function (k) { was[k] = clone(c[k]); if (patch[k] === undefined || patch[k] === null) delete c[k]; else c[k] = patch[k]; });
    var ok = write(GK, c, 'cfg');
    if (ok && label) logOp({ t: label, k: 'cfg', was: was, ks: Object.keys(patch) });
    return ok;
  }
  /** 工具箱：先看這位角色有沒有自己的，再看這台裝置，最後才是共用的 */
  function box(id) {
    var c = id && arr(char(id).box).length ? char(id).box : arr(local().box).length ? local().box : cfg().box;
    return c.filter(function (k) { return TOOLS[k]; }).slice(0, 8);
  }
  function local(strict) { return read(LK, strict===true); }
  function setLocal(p) {
    // The local key also contains clips and undo history. Never rebuild it
    // from defaults when a read failed, even for a single position change.
    var current = local(true);
    if (!current) return false;
    var next = Object.assign({}, current);
    var keys = Object.keys(p);
    keys.forEach(function(k) {
      if (p[k] == null) delete next[k]; else next[k] = p[k];
    });
    var visit = keys.length && keys.every(function (k) { return k === 'recent' || k === 'lr'; });
    return write(LK, next, visit ? 'chat-visit' : 'local');
  }

  // ---------- 最近操作與撤銷 ----------
  function logOp(o) {
    var current = local(true);
    if (!current || (current.ops!=null && !Array.isArray(current.ops))) return false;
    o.at = Date.now();
    o.i = o.at.toString(36) + Math.random().toString(36).slice(2,5);
    return write(LK,Object.assign({},current,{ops:[o].concat(arr(current.ops)).slice(0,OPS_MAX)}),'ops');
  }
  function ops() { return arr(local().ops); }
  function undo(i) {
    if (!canChange()) return null;
    var l = arr(local(true)?.ops);
    if (l.some(x=>!x || !x.i)) return null;
    var o = i ? l.find(x=>x.i===i) : l[0];
    if (!o) return null;
    if (o.k === 'groups') {
      if (!restoreGroups(o)) return null;
      setLocal({ops:l.filter(x=>x!==o)});
      return o;
    }
    // 同一筆資料後來又改過：從最新的一路退回去，不會把中間的改動蓋成奇怪的樣子
    var back = l.slice(0, l.indexOf(o) + 1).filter(function (x) { return x.k === o.k && x.id === o.id && x.key === o.key && (o.k !== 'cfg' || (x.ks || []).some(function (k) { return (o.ks || []).indexOf(k) >= 0; })); });
    if (o.k === 'char') {
      var book = editable(o.id);
      if (!book || (o.was != null && obj(o.was) !== o.was)) return null;
      var all = Object.assign(Object.create(null),book);
      // Older records hold a complete card. New records restore only fields
      // changed by the operation, so an independent group edit survives.
      for (var op of back) {
        if (!Array.isArray(op.fields)) {
          if (op.was) all[o.id]=op.was; else delete all[o.id];
          continue;
        }
        var entry = Object.assign({},all[o.id]);
        for (var field of op.fields) {
          if (op.was?.[field]===undefined) delete entry[field]; else entry[field]=op.was[field];
        }
        if (Object.keys(entry).length) all[o.id]=entry; else delete all[o.id];
      }
      if (!write(CK, all, 'undo')) return null;
    } else if (o.k === 'cfg') {
      var current = read(GK,true);
      if (!current) return null;
      var c = Object.assign(Object.create(null),current);
      back.forEach(function (x) {
        Object.keys(obj(x.was)).concat(x.ks || []).forEach(function (k) {
          if (x.was && x.was[k] !== undefined) c[k] = x.was[k]; else delete c[k];
        });
      });
      if (!write(GK, c, 'undo')) return null;
    }
    // 別的模組存的一整份設定（例如聊天外觀）：把那一份放回去，再通知開著的畫面
    else if (o.k === 'ls' && o.key === 'warmth.chat.look') { var st = ls(), v = back.length ? o.was : null; try { if (v == null) st.removeItem(o.key); else st.setItem(o.key, v); } catch (e) { return null; } subs.slice().forEach(function (f) { try { f(o.key, 'undo'); } catch (e) { /* 略過 */ } }); }
    else return null;
    setLocal({ ops: l.filter(function (x) { return back.indexOf(x) < 0; }) });
    return o;
  }

  // ---------- 全局剪貼簿（只在這台裝置） ----------
  function clip(t) {
    t = cut(String(t || '').trim(), 2000);
    if (!t) return false;
    var current = local(true);
    if (!current || (current.clip!=null && !Array.isArray(current.clip))) return false;
    var l = arr(current.clip).filter(x=>x && x[0]!==t);
    return write(LK,Object.assign({},current,{clip:[[t,Date.now()]].concat(l).slice(0,20)}),'local');
  }

  // ---------- 快捷鍵 ----------
  var isMac = /Mac|iP(hone|ad|od)/.test((root.navigator && (root.navigator.platform || root.navigator.userAgent)) || '');
  function combo(e) {
    var k = e.key;
    if (!k || /^(Control|Meta|Shift|Alt|Dead|Process|Unidentified)$/.test(k)) return '';
    if (e.code && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3); else if (e.code && /^Digit\d$/.test(e.code)) k = e.code.slice(5);
    k = k.length === 1 ? k.toUpperCase() : k;
    return (e.ctrlKey || e.metaKey ? 'Mod+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
  }
  function showKey(c) { return String(c || '').replace(/Mod/, isMac ? '⌘' : 'Ctrl').replace(/Shift/, isMac ? '⇧' : 'Shift').replace(/Alt/, isMac ? '⌥' : 'Alt').replace(/\+/g, isMac ? ' ' : ' + '); }
  var KEYN = { spot: '全域搜尋', theme: '更換主題', memory: '記憶管理', save: '建立存檔', find: '搜尋目前聊天', tab: '切換角色分頁（1–9）', panel: '打開快捷面板', note: '浮動記事本' };
  // 分頁瀏覽器自己留著、網頁攔不到的組合（安裝成 App 之後才會交給餘溫）
  var HELD = ['Mod+T', 'Mod+N', 'Mod+W', 'Mod+Shift+N', 'Mod+Shift+T', 'Mod+Shift+W', 'Mod+Tab', 'Mod+Q'];
  // 不能拿來用：會蓋掉打字時的基本編輯
  var BASIC = ['Mod+A', 'Mod+C', 'Mod+V', 'Mod+X', 'Mod+Z', 'Mod+Shift+Z', 'Mod+Y', 'Mod+R', 'Mod+Shift+R'];
  function conflict(id, c) {
    if (!/^(Mod|Alt)\+/.test(c) || /^(Mod|Alt)(\+(Alt|Shift))*$/.test(c)) return '要包含 ' + (isMac ? '⌘' : 'Ctrl') + ' 或 Alt，才不會跟打字混在一起';
    if (BASIC.indexOf(c) >= 0) return showKey(c) + ' 是複製、貼上、復原這類基本鍵';
    var ks = cfg().keys, tab = /^(.*\+)1$/.exec(ks.tab || ''), hit = '';
    Object.keys(ks).forEach(function (k) { if (k !== id && ks[k] === c) hit = k; });
    if (!hit && id !== 'tab' && tab && c.indexOf(tab[1]) === 0 && /^[1-9]$/.test(c.slice(tab[1].length))) hit = 'tab';
    if (id === 'tab' && !/\+1$/.test(c)) return '分頁切換要設在 1 上，2–9 會跟著';
    return hit ? '「' + (KEYN[hit] || hit) + '」已經用了 ' + showKey(c) : '';
  }
  function keyAction(c) {
    var ks = cfg().keys, ids = Object.keys(KEYN);
    for (var i = 0; i < ids.length; i++) if (ids[i] !== 'tab' && ks[ids[i]] === c) return { id: ids[i] };
    var t = /^(.*\+)1$/.exec(ks.tab || '');
    if (t && c.indexOf(t[1]) === 0 && /^[1-9]$/.test(c.slice(t[1].length))) return { id: 'tab', n: +c.slice(t[1].length) };
    return null;
  }

  // ---------- 工具（工具列、工具箱、全域搜尋、斜線指令都從這裡拿名字和圖示） ----------
  // where：chat＝要在聊天室裡、any＝哪裡都行；cost＝會花虹幣（照原本的價錢與確認）
  var P = {
    theme: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.3 0 1.9-1 1.4-2-.6-1.2.2-2.4 1.6-2.4h2a3.5 3.5 0 0 0 3.5-3.6c0-5-3.8-9-8.5-9zM7.6 11.4h.01M10.4 7.6h.01M14.8 7.8h.01',
    memory: 'M12 20c-5-3.4-8-6.3-8-10a4.2 4.2 0 0 1 8-2 4.2 4.2 0 0 1 8 2c0 3.700-3 6.600-8 10z', model: 'M7 7h10v10H7zM10 3.500V7M14 3.500V7M10 17v3.500M14 17v3.500M3.500 10H7M3.500 14H7M17 10h3.500M17 14h3.500',
    note: 'M4.500 19.500l1-4L16 5l3 3L8.500 18.500zM14 7l3 3', voice: 'M5 10v4M8.500 7v10M12 4.500v15M15.500 8v8M19 10.500v3', world: 'M6 4v9a4 4 0 0 0 4 4h8M6 8h7a3 3 0 0 0 3-3V4M15 14l3 3-3 3',
    search: 'M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500L20 20', fav: 'M12 4l2.400 5 5.500.700-4 3.800 1 5.500-4.900-2.700L7.100 19l1-5.500-4-3.800 5.500-.700z', more: 'M5.500 12h.01M12 12h.01M18.500 12h.01',
    save: 'M5 4.500h11l3 3v12H5zM8.500 4.500V9h6V4.500M8.500 19.500V14h7v5.500', branch: 'M7 5v14M7 12c6 0 10-1 10-6M14.500 8L17 5.500 19.500 8', translate: 'M4 6h9M8.500 4v2M11 6c-.8 4-3.200 6.500-6.500 8M6 9c1 2.300 3 4 5.500 5M13 20l3.700-9.500L20.500 20M14.300 17h4.800',
    newnote: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 8.500h7M8.500 12h4', balance: 'M4 8a8 4.500 0 0 1 16 0M4 8v8a8 4.500 0 0 0 16 0V8M4 8a8 4.500 0 0 0 16 0M4 12a8 4.500 0 0 0 16 0', plan: 'M4.500 6h15v13.500h-15zM4.500 10h15M8.500 3.500V7M15.500 3.500V7M12 12.500v4M10 14.500h4',
    alt: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 19.500c.5-3.500 2.800-5.500 6-5.500M15 13l-2.500 2.500L15 18M12.500 15.500H20M18 19l2.500 2.500', game: 'M7 8h10a4 4 0 0 1 4 4.500c-.3 3-1 5-2.700 5-1.500 0-1.800-2.500-3.300-2.500H9c-1.500 0-1.800 2.500-3.300 2.500C4 17.500 3.300 15.500 3 12.500A4 4 0 0 1 7 8zM8.500 10.500v3M7 12h3M15.500 11h.01M17 13h.01',
    closet: 'M12 7.500V6.300A1.800 1.800 0 1 0 10.200 4.500M12 7.500l8.500 6.500c.8.600.4 2-.6 2H4.100c-1 0-1.400-1.400-.6-2z', album: 'M4.500 5.500h15v13h-15zM8.500 10h.01M19.500 15l-4.500-4.500-7.500 8', panel: 'M12 3l1.800 5.400L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.600zM18.500 15.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z',
    tpl: 'M4 5.500h16v10H10l-4.500 4v-4H4zM8 9h8M8 12h5', draft: 'M5 4h10l4 4v12H5zM15 4v4h4M8.500 13l2 2 4.500-4.500', cont: 'M5 7h9M5 12h6M5 17h9M16 9l4 3-4 3', regen: 'M19 12a7 7 0 1 1-2.200-5.100M19.500 4v4h-4', back: 'M9 6L4 11l5 5M4 11h10a5.500 5.500 0 0 1 0 8h-2', cal: 'M4.500 6h15v13.500h-15zM4.500 10h15M8.500 3.500V7M15.500 3.500V7',
    last: 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 20h14', shot: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600z', multi: 'M4 7l2 2 3.500-3.500M4 16l2 2 3.500-3.500M13 7.500h7M13 16.500h7', ghost: 'M6 20V11a6 6 0 0 1 12 0v9l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500zM10 11h.01M14 11h.01',
    usage: 'M5 19V11M10 19V5M15 19v-6M20 19V8', limit: 'M4.500 16a7.500 7.500 0 1 1 15 0M12 16l4-5M4 19.500h16', clip: 'M8 5h8v3H8zM16 6h2.500v14h-13V6H8M9 12h6M9 15.500h4', pad: 'M6 4h12v16H6zM9 4v16M12 8.500h3.500M12 12h3.500', split: 'M4 5h16v14H4zM12 5v14', tabs: 'M4 8h16v11H4zM4 8V5h6v3', ops: 'M12 5a7 7 0 1 1-6.500 4.500M5 5v4.500h4.500M12 8.500V12l2.500 2',
    backup: 'M12 4v10M8 10.500l4 4 4-4M5 17v2.500h14V17', short: 'M7 7h10v10M17 7L6 18', flow: 'M13 2.500L4.500 13.500H11L10 21.500l8.500-11H12z', lang: 'M4 5h16v14H4zM8 15l2.500-6.500L13 15M8.800 13h3.400M16 9v6', keys: 'M3.500 7h17v10h-17zM7 10.500h.01M10.500 10.500h.01M14 10.500h.01M17.500 10.500h.01M8 14h8', sig: 'M4 17c3-8 5-11 6.500-11 2 0-2.500 9.500-.5 9.500 1.500 0 2.500-3 4-3s0 3 1.500 3 2-1.500 4.500-1.500M4 20.500h16',
    float: 'M12 12m-7.500 0a7.500 7.500 0 1 0 15 0 7.500 7.500 0 1 0-15 0M8 12a4 4 0 0 1 4-4', status: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9 10h.01M15 10h.01M8.700 14.200a4.200 4.200 0 0 0 6.600 0', avatar: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.7-4 3.500-6 7.500-6s6.800 2 7.500 6', tag: 'M4 4.500h8l8 8-7.500 7.500-8.500-8zM8 8.500h.01', pin: 'M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6', mute: 'M6 16.500V11a6 6 0 0 1 9.500-4.900M18 10.500v6M4.500 18h13M10.500 20.500a1.800 1.800 0 0 0 3 0M4 4l16 16',
    exp: 'M12 14V4M8 8l4-4 4 4M5 13v6.500h14V13', help: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9.700 9.500a2.400 2.400 0 1 1 3.300 2.200c-.7.300-1 .8-1 1.600M12 16.300h.01', swit: 'M4 9h14l-3.500-3.500M20 15H6l3.500 3.500'
  };
  function T(n, s, p, x) { return Object.assign({ n: n, s: s, p: P[p] }, x); }
  var TOOLS = {
    theme: T('更換主題', '換聊天主題，套用前都能反悔', 'theme', { w: 'chat', sh: '主題', a: '主題 換主題 theme' }),
    memory: T('記憶管理', '看 TA 記得的事，改或刪', 'memory', { w: 'chat', sh: '記憶', a: '記憶 memory' }),
    model: T('模型切換', '這位角色用哪個模型，對話不會斷', 'model', { w: 'chat', sh: '模型', a: '模型 model' }),
    note: T('角色備註', '列表上顯示的名字', 'note', { w: 'chat', sh: '備註', a: '修改備註 備註 name' }),
    sig: T('個人簽名', '改 TA 名字下面那一句', 'sig', { w: 'chat', sh: '簽名', a: '簽名 sign' }),
    voice: T('音色', '調整 TA 的聲音', 'voice', { w: 'chat', sh: '音色', a: '音色 聲音 voice' }),
    world: T('世界線', '話題頻道與分支', 'world', { w: 'chat', sh: '世界線', a: '世界線 頻道 分支' }),
    search: T('搜尋記錄', '找這段聊天裡的話', 'search', { w: 'chat', sh: '搜尋', a: '搜尋記錄 search' }),
    fav: T('聊天收藏', '收藏過的訊息', 'fav', { w: 'any', sh: '收藏', a: '收藏 favorites' }),
    more: T('快捷中心', '全部功能與設定', 'more', { w: 'chat', sh: '更多', hub: 1 }),
    look: T('快速美化', '背景、氣泡、頭像框一項一項調', 'theme', { w: 'chat', sh: '美化', a: '快速美化 美化 氣泡 背景' }),
    save: T('聊天存檔', '把現在這一刻存起來，之後可以回來', 'save', { w: 'chat', sh: '存檔', a: '建立存檔 存檔 save' }),
    branch: T('劇情分支', '從最新一則開一條新的線', 'branch', { w: 'chat', sh: '分支', a: '分支 branch' }),
    translate: T('翻譯', '翻譯輸入框裡的草稿', 'translate', { w: 'chat', sh: '翻譯', cost: 1, a: '翻譯 translate' }),
    newnote: T('建立筆記', '寫一則備忘錄', 'newnote', { w: 'any', sh: '筆記', a: '新筆記 筆記 note' }),
    balance: T('虹幣餘額', '看餘額與今天用了多少', 'balance', { w: 'any', sh: '虹幣', a: '虹幣餘額 錢包 balance' }),
    plan: T('新增日程', '加一件有時間的事', 'plan', { w: 'any', sh: '日程', a: '新增日程 行程 待辦' }),
    alt: T('小號切換', '切換身分或帳號', 'alt', { w: 'any', sh: '小號', a: '切換帳號 小號 身分' }),
    game: T('聯機遊戲', '和朋友或 TA 一起玩', 'game', { w: 'any', sh: '遊戲', a: '聯機遊戲 game' }),
    closet: T('角色衣櫃', '換衣服', 'closet', { w: 'any', sh: '衣櫃', a: '衣櫃 換裝' }),
    album: T('角色相冊', '照片與回憶', 'album', { w: 'any', sh: '相冊', a: '相冊 相簿' }),
    panel: T('角色快捷', '備註、簽名、頭像、標籤，一張卡改完', 'panel', { w: 'chat', sh: '角色', a: '角色快捷 資料' }),
    swit: T('切換角色', '最近、置頂、分組、已封存', 'swit', { w: 'chat', sh: '切換', a: '切換角色' }),
    tpl: T('快速回覆', '常用的句子', 'tpl', { w: 'chat', sh: '回覆', a: '快速回覆 模板' }),
    draft: T('草稿箱', '還沒送出的話', 'draft', { w: 'chat', sh: '草稿', a: '草稿箱' }),
    cont: T('一鍵續寫', '讓 TA 接著說', 'cont', { w: 'chat', sh: '續寫', cost: 1, a: '續寫 繼續' }),
    regen: T('重新生成', '最後一則換個說法，舊的留著', 'regen', { w: 'chat', sh: '重生成', cost: 1, a: '重新生成' }),
    cal: T('時間跳轉', '用日曆跳到某一天', 'cal', { w: 'chat', sh: '跳轉', a: '時間跳轉 日曆' }),
    last: T('回到上次閱讀', '回到你離開時看到的地方', 'last', { w: 'chat', sh: '上次', a: '上次閱讀' }),
    shot: T('聊天截圖', '選幾則，拼成一張圖', 'shot', { w: 'chat', sh: '截圖', a: '截圖' }),
    multi: T('批量收藏', '一次選好幾則', 'multi', { w: 'chat', sh: '多選', a: '批量收藏 多選' }),
    ghost: T('本次不記憶', '接下來聊的不留進記憶', 'ghost', { w: 'chat', sh: '不記憶', a: '臨時聊天 本次不記憶' }),
    usage: T('用量查詢', '虹幣用在哪裡', 'usage', { w: 'any', sh: '用量', a: '用量 統計' }),
    limit: T('消耗上限', '每天最多用多少', 'limit', { w: 'any', sh: '上限', a: '消耗上限' }),
    clip: T('剪貼簿', '最近複製過的 20 段文字', 'clip', { w: 'any', sh: '剪貼簿', a: '剪貼簿' }),
    pad: T('浮動記事本', '邊聊邊寫', 'pad', { w: 'any', sh: '記事本', a: '浮動記事本' }),
    split: T('分割視窗', '兩個畫面並排（寬螢幕）', 'split', { w: 'any', sh: '分割', a: '分割視窗' }),
    tabs: T('聊天分頁', '把常聊的人排成分頁', 'tabs', { w: 'chat', sh: '分頁', a: '分頁' }),
    ops: T('最近操作', '看改過什麼，可以撤銷', 'ops', { w: 'any', sh: '撤銷', a: '最近操作 撤銷' }),
    backup: T('快速備份', '到備份頁存一份檔案', 'backup', { w: 'any', sh: '備份', a: '備份' }),
    short: T('捷徑', 'iPhone 捷徑與主畫面入口', 'short', { w: 'any', sh: '捷徑', a: '桌面捷徑' }),
    flow: T('快捷工作流', '一鍵換成深夜、學習、專注……', 'flow', { w: 'any', sh: '工作流', a: '工作流 模式' }),
    lang: T('語言學習', '單字卡與課程', 'lang', { w: 'any', sh: '語言', a: '語言學習 單字' }),
    keys: T('快捷鍵', '查看與更改', 'keys', { w: 'any', sh: '快捷鍵', a: '快捷鍵' }),
    float: T('Rainbow Float', '浮在畫面上的虹幣小球', 'float', { w: 'any', sh: '浮球', a: '虹幣浮窗 rainbow float' })
  };

  // ---------- 工作流 ----------
  // 每一步只做現有的開關，會記住原本的值，按「還原」就回去；付費功能照原本的價錢與確認
  var STEPS = {
    dark: '介面換成深色', quiet: '打開深夜勿擾', nonotify: '關閉訊息通知', volume: '音樂音量降到 30%', big: '聊天字體放大', short: '回覆長度設成精簡', long: '回覆長度設成長篇',
    limit: '打開消耗上限', model: '打開模型切換', save: '打開聊天存檔', trans: '打開單字與語言頁', notes: '打開備忘錄', card: '打開角色資料', voice: '打開音色', trpg: '打開跑團', focus: '打開專注計時'
  };
  var FLOWS = [
    { id: 'night', n: '深夜模式', e: '🌙', c: '#8E9BE0', s: ['dark', 'volume', 'quiet'] },
    { id: 'study', n: '學習模式', e: '📖', c: '#E3C68C', s: ['nonotify', 'trans', 'notes'] },
    { id: 'write', n: '創作模式', e: '🖋️', c: '#D9A5C0', s: ['long', 'save', 'card'] },
    { id: 'trpg', n: '跑團模式', e: '🗝️', c: '#A99BD8', s: ['trpg'] },
    { id: 'thrift', n: '省虹幣模式', e: '🪙', c: '#9CC9B0', s: ['short', 'model', 'limit'] },
    { id: 'read', n: '沉浸閱讀', e: '🕯️', c: '#D8B48F', s: ['big'] },
    { id: 'voice', n: '語音模式', e: '🎧', c: '#8FCBE0', s: ['voice'] },
    { id: 'focus', n: '專注模式', e: '🫧', c: '#B4C3D6', s: ['nonotify', 'focus'] }
  ];
  function flows() {
    var own = arr(cfg().flows), hid = arr(cfg().flowHide), ord = arr(cfg().flowOrd);
    var m = FLOWS.map(function (f) { var o = own.filter(function (x) { return x && x.id === f.id; })[0]; return o ? Object.assign({}, f, o) : f; }).concat(own.filter(function (x) { return x && !FLOWS.some(function (f) { return f.id === x.id; }); }));
    m = m.filter(function (f) { return hid.indexOf(f.id) < 0; });
    return m.sort(function (a, b) { var i = ord.indexOf(a.id), j = ord.indexOf(b.id); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
  }
  function num(n) { n = Math.round(Number(n) || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function short(n) { n = Number(n) || 0; var a = Math.abs(n); return a < 10000 ? num(n) : a < 1e6 ? (Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, '') + 'K' : (Math.floor(n / 1e5) / 10).toFixed(1).replace(/\.0$/, '') + 'M'; }

  // ---------- 主題分享碼：只收認得的欄位 ----------
  function themeCode(o) { var s = JSON.stringify(o), b = unescape(encodeURIComponent(s)); return 'WQ1.' + (root.btoa ? root.btoa(b) : Buffer.from(b, 'binary').toString('base64')); }
  function themeParse(t) {
    var m = /^WQ1\.([A-Za-z0-9+/=]{4,4000})$/.exec(String(t || '').trim()); if (!m) return null;
    try {
      var b = root.atob ? root.atob(m[1]) : Buffer.from(m[1], 'base64').toString('binary'), o = JSON.parse(decodeURIComponent(escape(b))), r = {}, id = /^[\w-]{1,40}$/;
      if (!o || typeof o !== 'object') return null;
      ['th', 'wall', 'bub', 'fs', 'frame', 'font', 'top', 'inp', 'tool', 'fx', 'snd', 'pend', 'live'].forEach(function (k) { if (typeof o[k] === 'string' && id.test(o[k])) r[k] = o[k]; });
      if (o.n) r.n = cut(String(o.n).replace(/[<>]/g, ''), 16);
      return Object.keys(r).some(function (k) { return k !== 'n'; }) ? r : null;
    } catch (e) { return null; }
  }

  // ================= 共用的面板：手機是底部半屏、平板與電腦是右側浮動面板 =================
  function svg(d, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var open = [];
  function sheet(o) {
    var d = root.document, el = d.createElement('div'), back = d.activeElement, armed = false, shut = false;
    el.className = 'yq yq-s ' + (o.cls || '') + (o.dim === false ? ' yq-nodim' : '');
    el.innerHTML = '<div class="yq-dim" data-q="close"></div><section class="yq-card" tabindex="-1" role="dialog" aria-modal="' + (o.dim !== false) + '" aria-label="' + esc(o.label || '快捷面板') + '"><i class="yq-grab" aria-hidden="true"></i><button type="button" class="yq-x" data-q="close" aria-label="關閉">' + svg('M6 6l12 12M18 6L6 18') + '</button><div class="yq-body"></div></section>';
    var card = el.querySelector('.yq-card'), body = el.querySelector('.yq-body');
    var ctl = { el: el, card: card, body: body, set: function (h) { var y = body.scrollTop, a = d.activeElement, k = a && body.contains(a) ? a.getAttribute('data-fk') || '' : ''; body.innerHTML = h; body.scrollTop = y; if (k) { var n = body.querySelector('[data-fk="' + k + '"]'); if (n) n.focus({ preventScroll: true }); } }, close: close, get open() { return !shut; } };
    function close(why) {
      if (shut) return;
      if (o.beforeClose && o.beforeClose(why) === false) return;
      shut = true; open = open.filter(function (x) { return x !== ctl; });
      el.classList.remove('in');
      d.removeEventListener('wos:hidden', close);
      setTimeout(function () { el.remove(); }, 260);
      if (o.onClose) o.onClose(why);
      if (back && back.isConnected && back !== d.body) try { back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }
    // 長按放開時手指底下剛好是面板：那一下 click 不算
    el.addEventListener('pointerdown', function () { armed = true; }, true);
    el.addEventListener('click', function (e) {
      if (!armed && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); return; }
      var b = e.target.closest && e.target.closest('[data-q]'); if (!b || b.disabled) return;
      var k = b.getAttribute('data-q');
      if (k === 'close') { close('x'); return; }
      if (o.act) o.act(k, b, e, ctl);
    });
    ['input', 'change'].forEach(function (t) { el.addEventListener(t, function (e) { if (o[t]) o[t](e.target, e, ctl); }); });
    el.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229) { e.stopPropagation(); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close('esc'); return; }
      if (e.key === 'Tab' && o.dim !== false) {
        var f = Array.prototype.filter.call(card.querySelectorAll('button,input,textarea,select,[tabindex="0"]'), function (x) { return !x.disabled && x.getClientRects().length; });
        if (!f.length) return;
        if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      e.stopPropagation();
    });
    // 按住上緣往下拉收起來
    var g = null;
    card.addEventListener('pointerdown', function (e) { if (e.target.closest('.yq-grab') || (e.clientY - card.getBoundingClientRect().top < 26 && !e.target.closest('button'))) { g = { y: e.clientY, id: e.pointerId, d: 0 }; try { card.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } } });
    card.addEventListener('pointermove', function (e) { if (!g || e.pointerId !== g.id) return; g.d = Math.max(0, e.clientY - g.y); card.style.transition = 'none'; card.style.transform = 'translateY(' + g.d + 'px)'; });
    ['pointerup', 'pointercancel'].forEach(function (t) { card.addEventListener(t, function () { if (!g) return; var far = g.d > 90; g = null; card.style.transition = ''; card.style.transform = ''; if (far) close('drag'); }); });
    d.addEventListener('wos:hidden', close);
    (o.host || d.body).appendChild(el); open.push(ctl);
    body.innerHTML = o.html || '';
    root.requestAnimationFrame(function () { root.requestAnimationFrame(function () { if (!shut) el.classList.add('in'); }); });
    setTimeout(function () { if (shut || o.focus === false) return; var f = card.querySelector('[data-first]') || card; if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
    return ctl;
  }
  /** 清單拖曳排序：box 裡每一列要有 [data-i]，握把是 .yq-hd2；放手把新的順序（data-i 的陣列）交出去 */
  function sortable(box, done) {
    if (!box) return;
    var m = null;
    box.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('.yq-hd2'); if (!h) return;
      var r = h.closest('[data-i]'); if (!r) return;
      e.preventDefault(); m = { r: r, id: e.pointerId }; r.classList.add('drag'); try { box.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    });
    box.addEventListener('pointermove', function (e) {
      if (!m || e.pointerId !== m.id) return;
      var rows = Array.prototype.filter.call(box.querySelectorAll('[data-i]'), function (x) { return x !== m.r; });
      for (var i = 0; i < rows.length; i++) {
        var b = rows[i].getBoundingClientRect();
        if (e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom) { var after = m.r.compareDocumentPosition(rows[i]) & 4; box.insertBefore(m.r, after ? rows[i].nextSibling : rows[i]); break; }
      }
    });
    function end(e) { if (!m || e.pointerId !== m.id) return; m.r.classList.remove('drag'); m = null; done(Array.prototype.map.call(box.querySelectorAll('[data-i]'), function (x) { return x.getAttribute('data-i'); })); }
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    // 鍵盤也排得動
    box.addEventListener('keydown', function (e) {
      var h = e.target.closest('.yq-hd2'); if (!h || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
      var r = h.closest('[data-i]'), up = /Up|Left/.test(e.key), s = up ? r.previousElementSibling : r.nextElementSibling;
      if (!s || !s.hasAttribute('data-i')) return;
      e.preventDefault(); e.stopPropagation(); box.insertBefore(r, up ? s : s.nextSibling); h.focus();
      done(Array.prototype.map.call(box.querySelectorAll('[data-i]'), function (x) { return x.getAttribute('data-i'); }));
    });
  }
  /** 按住：手指移動超過 8px 就不算 */
  function hold(el, sel, fn, ms) {
    var t = 0, s = null, hit = false;
    function off() { clearTimeout(t); t = 0; s = null; }
    el.addEventListener('pointerdown', function (e) {
      hit = false; if (e.button > 0) return;
      var n = e.target.closest && e.target.closest(sel); if (!n) return;
      s = { x: e.clientX, y: e.clientY };
      t = setTimeout(function () { t = 0; hit = true; try { root.navigator.vibrate && root.navigator.vibrate(10); } catch (er) { /* 略過 */ } fn(n, e); }, ms || 480);
    }, true);
    el.addEventListener('pointermove', function (e) { if (s && t && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) off(); }, true);
    ['pointerup', 'pointercancel', 'scroll'].forEach(function (k) { el.addEventListener(k, off, true); });
    el.addEventListener('click', function (e) { if (hit && e.target.closest && e.target.closest(sel)) { hit = false; e.preventDefault(); e.stopPropagation(); } }, true);
    el.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest(sel)) { e.preventDefault(); if (!hit && !t) fn(e.target.closest(sel), e); } }, true);
  }

  var API = {
    svg: svg, sheet: sheet, sheets: function () { return open.slice(); }, sortable: sortable, hold: hold,
    v: 1, KEYS: { chars: CK, cfg: GK, local: LK }, on: on, esc: esc, cut: cut, len: len, hex: hex, arr: arr, obj: obj, clone: clone, num: num, short: short,
    char: char, chars: chars, clearMutes: clearMutes, setChar: setChar, setRemark: setRemark, nameOf: nameOf,
    SIG_MAX: SIG_MAX, DECO: DECO, SIG_TYPES: SIG_TYPES, FEST: FEST, POOL_MAX: POOL_MAX, slot: slot, sigOf: sigOf, sigLine: sigLine, setSig: setSig, patchSig: patchSig, sigAuto: sigAuto, sigSpent: sigSpent,
    PRES: PRES, statusOf: statusOf, muteLeft: muteLeft, match: match, haystack: haystack, allTags: allTags, groups: groups,
    editGroups:(before,next,offerUndo)=>changeGroups(null,'',before,next,offerUndo),
    moveGroup:(ids,to)=>changeGroups(ids,to),
    DEF: DEF, cfg: cfg, setCfg: setCfg, box: box, local: local, setLocal: setLocal, logOp: logOp, ops: ops, undo: undo, clip: clip,
    combo: combo, showKey: showKey, KEYN: KEYN, HELD: HELD, conflict: conflict, keyAction: keyAction, isMac: isMac,
    P: P, TOOLS: TOOLS, STEPS: STEPS, FLOWS: FLOWS, flows: flows, themeCode: themeCode, themeParse: themeParse
  };
  root.YWQuick = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
