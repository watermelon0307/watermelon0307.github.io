/* 角色的小號（分身帳號）：資料、頭像、給 AI 的提示（window.YWCharAlts）
 *
 * 每位角色 0～3 個小號：自己的暱稱、頭像、簡介、說話風格（例如主號溫柔、小號毒舌）。
 *   - 使用者在角色資料卡「TA 的小號」（os/Alts.html）建立／編輯，或按「讓 TA 自己開一個」用 AI 生成；
 *     TA 自己開的可以選「不要告訴我」：小號照常出沒，要你自己在朋友圈認出來（secret）。
 *   - 出現在：朋友圈（os/alts-moments.js，小號發動態、偶爾按讚或留言你的動態）、ANGEL TALK 論壇（os/Forum.dc.html 的「讓 TA 發一篇／留言」可以選小號）。
 *   - 「我知道是你」：在小號資料頁按下去（猜對才算），下一次聊天 TA 會照人設反應（被抓包）。
 *   - 主號聊天：index.app.js 的 Vi.actionNote 呼叫 note(角色)，TA 知道自己有哪些小號、用小號說過什麼、哪些已經被你認出來。
 * 資料：localStorage「warmth.charalts」（每個身分各一份；雲端存檔 yw-cloud-save.js 會一起帶走）
 *   { v:1, alts:[{ id, cid, cname, nick, bio, style, voice, why, av:{ hue, img }, made:'user'|'ta', secret, caught, at,
 *                  where:{ moments, forum }, freq:0|1|2, log:[{ k:'moments'|'forum'|'cmt'|'fcmt', t, at }] }],
 *     pend:{ 角色id:{ id, at, turns } }（被抓包、還沒在聊天裡反應完的）, guess:{ 小號id:[猜錯的角色id] },
 *     queue:[{ id, alt, text, at }]（在小號頁寫好、等朋友圈頁貼上去的動態） }
 * 這支檔案在外殼（index.html，給 note 用）和 os 頁面（Alts、Moments、Forum）都會載入；AI 生成只在 os 頁面（要 WOS.api）。 */
(function (root) {
  'use strict';
  if (root.YWCharAlts) return;
  var KEY = 'warmth.charalts', MAX = 3, LOGN = 16;
  var STYLES = [
    { id: 'snark', n: '毒舌吐槽', d: '嘴很壞、愛吐槽，跟主號反差很大', voice: '講話很毒、很直，愛吐槽和反諷，不太顧形象；主號不敢說的話都在這裡說' },
    { id: 'tree', n: '匿名樹洞', d: '說心裡話、不敢對你說的', voice: '像匿名樹洞，坦白、有點脆弱，會寫平常不會說出口的心事和在意的事，句子短、常在深夜發' },
    { id: 'meme', n: '廢文迷因', d: '碎碎念、發廢文、玩梗', voice: '發廢文和碎碎念，愛用網路用語、玩梗、顏文字，很隨便很鬆' },
    { id: 'cool', n: '高冷文青', d: '話很少、很有距離感', voice: '話少、冷淡、有點文藝，喜歡用短句和留白，不太回應別人' },
    { id: 'fan', n: '興趣專門號', d: '只聊某個興趣（追星、遊戲、美食…）', voice: '只聊自己的某個興趣，很投入、很宅，對同好很熱情' },
    { id: 'custom', n: '自訂', d: '自己寫這個帳號說話的樣子', voice: '' }
  ];
  var FREQ = ['很少', '普通', '常常'];

  // ---------- 存取 ----------
  function clean(db) {
    db = db && typeof db === 'object' && db.v === 1 ? db : { v: 1 };
    if (!Array.isArray(db.alts)) db.alts = [];
    db.alts = db.alts.filter(function (a) { return a && a.id && a.cid && a.nick; });
    if (!db.pend || typeof db.pend !== 'object') db.pend = {};
    if (!db.guess || typeof db.guess !== 'object') db.guess = {};
    if (!Array.isArray(db.queue)) db.queue = [];
    return db;
  }
  function load() { var d = null; try { d = JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; } return clean(d); }
  function save(db) {
    try { root.localStorage.setItem(KEY, JSON.stringify(clean(db))); return true; } catch (e) { return false; }
  }
  function edit(fn) { var db = load(), r = fn(db); return save(db) ? (r === undefined ? true : r) : false; }
  function all() { return load().alts; }
  function of(cid) { return all().filter(function (a) { return a.cid === cid; }); }
  function get(id) { return all().filter(function (a) { return a.id === id; })[0] || null; }
  function key(a) { return 'alt_' + (a && a.id ? a.id : a); }
  function byKey(k) { return /^alt_/.test(String(k || '')) ? get(String(k).slice(4)) : null; }
  function newId() { return Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6); }
  function styleOf(a) { return STYLES.filter(function (s) { return s.id === (a && a.style); })[0] || STYLES[STYLES.length - 1]; }
  function voiceOf(a) {
    var s = styleOf(a), v = String((a && a.voice) || '').trim();
    return v || s.voice || '跟主號不一樣的口吻';
  }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }
  // 新增或更新（每位角色最多 3 個）
  function put(a) {
    return edit(function (db) {
      var i = -1;
      db.alts.forEach(function (x, j) { if (x.id === a.id) i = j; });
      if (i < 0 && db.alts.filter(function (x) { return x.cid === a.cid; }).length >= MAX) return false;
      var base = i >= 0 ? db.alts[i] : { id: a.id || newId(), at: Date.now(), log: [], caught: 0, made: 'user', secret: false, where: { moments: true, forum: true }, freq: 1, av: { hue: Math.floor(Math.random() * 360), img: '' } };
      var n = Object.assign({}, base, a);
      n.nick = clip(n.nick, 16); n.bio = clip(n.bio, 60); n.voice = String(n.voice || '').trim().slice(0, 200); n.why = String(n.why || '').trim().slice(0, 120);
      n.where = Object.assign({ moments: true, forum: true }, n.where || {});
      n.freq = [0, 1, 2].indexOf(n.freq) >= 0 ? n.freq : 1;
      n.av = Object.assign({ hue: 0, img: '' }, n.av || {});
      if (!Array.isArray(n.log)) n.log = [];
      if (i >= 0) db.alts[i] = n; else db.alts.push(n);
      return n;
    });
  }
  function del(id) { return edit(function (db) { db.alts = db.alts.filter(function (a) { return a.id !== id; }); delete db.guess[id]; db.queue = db.queue.filter(function (q) { return q.alt !== id; }); Object.keys(db.pend).forEach(function (c) { if (db.pend[c] && db.pend[c].id === id) delete db.pend[c]; }); }); }
  function log(id, k, t) {
    t = String(t || '').trim(); if (!t) return;
    edit(function (db) { db.alts.forEach(function (a) { if (a.id === id) a.log = [{ k: k, t: t.slice(0, 300), at: Date.now() }].concat(a.log || []).slice(0, LOGN); }); });
  }
  // 「我知道是你」：猜這是 cid 的小號。猜對＝抓包（TA 下一次聊天會反應），猜錯記下來
  function guess(id, cid) {
    return edit(function (db) {
      var a = db.alts.filter(function (x) { return x.id === id; })[0];
      if (!a) return { ok: false, gone: true };
      if (a.cid !== cid) { var g = db.guess[id] || []; if (g.indexOf(cid) < 0) g.push(cid); db.guess[id] = g; return { ok: false, wrong: g.length }; }
      if (!a.caught) a.caught = Date.now();
      db.pend[a.cid] = { id: a.id, at: Date.now(), turns: 0 };
      return { ok: true, alt: a };
    });
  }
  function uncatch(id) { return edit(function (db) { db.alts.forEach(function (a) { if (a.id === id) a.caught = 0; }); Object.keys(db.pend).forEach(function (c) { if (db.pend[c] && db.pend[c].id === id) delete db.pend[c]; }); }); }
  function known(a) { return !!a && (!a.secret || !!a.caught); }   // 使用者知不知道這是誰的帳號
  function enqueue(id, text, author) {
    return edit(function (db) {
      var item={id:newId(),alt:id,text:String(text||'').slice(0,600),at:Date.now()};
      if (author) item.automaticAuthor=author;
      db.queue.push(item);
    });
  }
  function takeQueue(receive) {
    var db = load(), pending = db.queue;
    if (!pending.length) return [];
    // Keep the old no-argument API. A timeline can commit its batch first,
    // then acknowledge only the entries it actually saved.
    var batch = receive ? pending.filter(function (x) {
      if (!x || !x.id || !x.alt || !x.text) return false;
      // Explicit posts and older queue entries remain deliverable. Pause
      // autonomous ones until this same author may publish again.
      if (!x.automaticAuthor) return true;
      var alt = db.alts.find(a=>a.id===x.alt);
      return alt?.cid===x.automaticAuthor && canPost(alt);
    }).slice(0, 50) : pending;
    if (!batch.length || (receive && !receive(batch))) return [];
    var accepted = new Set(batch.map(function (item) { return item.id; }));
    return edit(function (db) {
      var done = [];
      db.queue = db.queue.filter(function (item) {
        if (!item || !accepted.has(item.id)) return true;
        done.push(item);
        return false;
      });
      if (receive) done.forEach(function (item) {
        var a = db.alts.find(function (alt) { return alt.id === item.alt; });
        if (!a) return;
        var recent = Array.isArray(a.log) ? a.log : [];
        if (recent.some(function (row) { return row && row.queueId === item.id; })) return;
        a.log = [{ k:'moments', queueId:item.id, t:String(item.text).slice(0,300), at:Date.now() }].concat(recent).slice(0,LOGN);
      });
      return done;
    }) || [];
  }

  // ---------- 頭像 ----------
  function hsl(h, s, l) { return 'hsl(' + Math.round(((h % 360) + 360) % 360) + ',' + s + '%,' + l + '%)'; }
  function safeImg(u) { u = String(u || '').trim(); return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : ''; }
  /** { bg: CSS background, mark: 字（有圖就空）, ink } */
  function face(a) {
    var img = safeImg(a && a.av && a.av.img), h = Number(a && a.av && a.av.hue) || 0;
    if (img) return { bg: 'url("' + img + '") center / cover no-repeat', mark: '', ink: '#fff', img: img };
    return { bg: 'linear-gradient(135deg,' + hsl(h, 70, 78) + ',' + hsl(h + 38, 58, 60) + ')', mark: Array.from(String((a && a.nick) || '?'))[0] || '?', ink: hsl(h, 45, 16), img: '' };
  }
  function drawSquare(img, px) {
    var cv = document.createElement('canvas'); cv.width = px; cv.height = px;
    var cx = cv.getContext('2d'), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, s = Math.min(w, h);
    cx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, px, px);
    return { cv: cv, cx: cx };
  }
  function out(cv) { var d = cv.toDataURL('image/webp', 0.82); if (!/^data:image\/webp/.test(d)) d = cv.toDataURL('image/jpeg', 0.85); return d; }
  function loadImg(src, cors) {
    return new Promise(function (res, rej) {
      var im = new Image();
      if (cors) im.crossOrigin = 'anonymous';
      im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('讀不到這張圖')); };
      im.src = src;
    });
  }
  /** 角色頭像換個顏色（canvas 的 color 混合）；跨網域的圖讀不到就 reject */
  function tint(src, hue) {
    return loadImg(src, !/^data:/.test(src)).then(function (im) {
      var d = drawSquare(im, 160), cx = d.cx;
      cx.globalCompositeOperation = 'color'; cx.fillStyle = 'hsla(' + Math.round(hue) + ',75%,55%,.62)'; cx.fillRect(0, 0, 160, 160);
      cx.globalCompositeOperation = 'destination-in'; cx.drawImage(drawSquare(im, 160).cv, 0, 0);
      try { return out(d.cv); } catch (e) { throw new Error('這張頭像不能變色（圖片來自別的網站），改用上傳或顏色'); }
    });
  }
  function fromFile(file) {
    if (!file || !/^image\//.test(file.type || '')) return Promise.reject(new Error('只能用圖片'));
    var url = URL.createObjectURL(file);
    return loadImg(url, false).then(function (im) { URL.revokeObjectURL(url); return out(drawSquare(im, 160).cv); }, function (e) { URL.revokeObjectURL(url); throw e; });
  }

  // ---------- 給主號聊天的提示（外殼的 Vi.actionNote 每次回覆前呼叫） ----------
  function ago(t) { var m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.round(m / 60) + ' 小時前' : Math.round(m / 1440) + ' 天前'; }
  var WHERE = { moments: '朋友圈', forum: '論壇', cmt: '在對方的朋友圈留言', fcmt: '論壇留言', world: '世界頻道' };
  function note(character) {
    var id = character && (character.id || character);
    if (!id || typeof id !== 'string') return '';
    var db = load(), list = db.alts.filter(function (a) { return a.cid === id; });
    if (!list.length) return '';
    var t = '\n【你的小號】你在社群（朋友圈、論壇）上另外開了 ' + list.length + ' 個帳號，用不同的名字和口吻說話。這些都是你自己，你記得用它們說過的話：';
    list.forEach(function (a) {
      var recent = (a.log || []).slice(0, 2).map(function (l) { return (WHERE[l.k] || '') + '「' + clip(l.t, 40) + '」'; });
      t += '\n・「' + a.nick + '」' + (a.bio ? '（簡介：' + clip(a.bio, 40) + '）' : '') + '：用這個帳號時' + clip(voiceOf(a), 70) + (a.why ? '；開這個帳號是因為' + clip(a.why, 40) : '') +
        (a.caught ? '。對方已經認出這是你（' + ago(a.caught) + '）。' : '。對方不知道這是你。') + (recent.length ? '最近用它發過：' + recent.join('、') : '');
    });
    t += '\n沒被認出來的小號：平常聊天不要主動說出來，也不要一直暗示；對方問起某個帳號時，照你的性格決定裝傻、心虛還是承認。已經被認出來的可以自然地聊。';
    var p = db.pend[id], a0 = p && list.filter(function (a) { return a.id === p.id; })[0];
    if (p && a0 && Date.now() - p.at < 6 * 3600000 && (p.turns || 0) < 3) {
      t += '\n【被抓包了】' + ago(p.at) + '，對方在「' + a0.nick + '」的資料頁按了「我知道是你」——對方發現這個小號是你了。' +
        ((p.turns || 0) === 0 ? '這一則回覆先對這件事反應：照你的性格和你們現在的關係（慌張否認、嘴硬、害羞、乾脆攤牌、反過來調侃對方都可以），可以說說你為什麼開這個帳號、或對方是怎麼認出來的。' : '如果被抓包的事還沒聊完可以接著聊，但不要每一句都繞回這件事。');
      p.turns = (p.turns || 0) + 1;
      if (p.turns >= 3) delete db.pend[id];
      save(db);
    } else if (p && (!a0 || Date.now() - p.at >= 6 * 3600000)) { delete db.pend[id]; save(db); }
    return t;
  }

  // ---------- AI（os 頁面：WOS.api 走使用者目前選的 AI） ----------
  // 外殼（index.html）裡沒有 WOS：改用 WarmthOS.fetch 打頁內後端，一樣走使用者目前選的 AI
  var SHELL = null;
  function shellApi(p, o) {
    o = o || {};
    var init = o.body !== undefined ? { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body) } : { method: o.method || 'GET' };
    if (o.signal) init.signal=o.signal;
    return root.WarmthOS.fetch(p, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) throw new Error((d && d.error) || ('HTTP ' + r.status));
        return d;
      });
    });
  }
  function WOS() {
    if (root.WOS && root.WOS.api) return root.WOS;
    if (root.WarmthOS && typeof root.WarmthOS.fetch === 'function') return SHELL || (SHELL = { api: shellApi });
    return null;
  }
  function api(p, o) { var W = WOS(); return W ? W.api(p, o) : Promise.reject(new Error('要從餘溫主畫面打開，才能用你的 AI')); }
  function ready(signal) {
    return api('/api/providers',signal ? {signal} : undefined).then(function (r) {
      var a = r && r.active;
      if (!a || !a.provider || a.provider === 'mock') throw new Error('還沒設定 AI：先到「設定 → AI 設定」選一個模型');
    });
  }
  var chars = null, charsAt = 0, ctxCache = {};
  function loadChars(force) {
    if (chars && !force && Date.now() - charsAt < 60000) return Promise.resolve(chars);
    return api('/api/characters').then(function (r) {
      var l = (r && (r.characters || r)) || [];
      chars = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }); charsAt = Date.now();
      return chars;
    });
  }
  function charOf(cid) { return (chars || []).filter(function (c) { return c.id === cid; })[0] || null; }
  var PF = [['occupation', '職業'], ['age', '年齡'], ['tagline', '一句話介紹'], ['personality', '個性'], ['persona', '人設'], ['likes', '喜歡'], ['dislikes', '討厭'], ['relation', '和對方的關係'], ['background', '背景']];
  function flat(v) {
    if (v == null || typeof v === 'boolean') return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
    if (Array.isArray(v)) return v.map(flat).filter(Boolean).join('、');
    return '';
  }
  function profile(c) {
    var d = (c && c.data) || {}, sp = d.speech || {}, out = ['名字：' + c.name];
    PF.forEach(function (p) { var t = flat(d[p[0]]); if (t) out.push(p[1] + '：' + clip(t, 260)); });
    if (sp.notes) out.push('平常說話的方式：' + clip(sp.notes, 160));
    if (Array.isArray(sp.catchphrases) && sp.catchphrases.length) out.push('主號的口頭禪：' + sp.catchphrases.slice(0, 4).join('、'));
    return out.join('\n');
  }
  // 角色背景：設定＋記得的事＋最近聊天（10 分鐘內重用）
  function ctx(cid) {
    var c0 = ctxCache[cid];
    if (c0 && Date.now() - c0.at < 600000) return Promise.resolve(c0);
    return loadChars().then(function () {
      var c = charOf(cid);
      if (!c) throw new Error('找不到這位角色');
      var mem = api('/api/characters/' + encodeURIComponent(cid) + '/memories').then(function (r) {
        var l = ((r && r.memories) || []).filter(function (m) { return m && !m.retracted && m.scope !== 'me' && m.kind !== 'dream' && m.content; });
        l.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.importance || 0) - (a.importance || 0); });
        return l.slice(0, 8).map(function (m) { return '・' + clip(m.content, 100); }).join('\n');
      }, function () { return ''; });
      var chat = api('/api/conversations').then(function (r) {
        var l = r && (r.conversations || r), cv = (Array.isArray(l) ? l : []).filter(function (x) { return x && x.type === 'direct' && ((x.members || []).indexOf(cid) >= 0 || x.characterId === cid); })[0];
        if (!cv) return '';
        return api('/api/conversations/' + encodeURIComponent(cv.id) + '/messages?limit=14').then(function (m) {
          var ms = Array.isArray(m) ? m : (m && m.messages) || [];
          return ms.filter(function (x) { return x && x.sender !== 'system' && (x.kind || 'text') === 'text'; }).map(function (x) {
            var tx = clip(String(x.content || '').replace(/\[\[[^\]]*\]\]/g, ''), 90);
            return tx ? (x.sender === 'user' ? '對方：' : c.name + '：') + tx : '';
          }).filter(Boolean).join('\n');
        });
      }).catch(function () { return ''; });
      return Promise.all([mem, chat]).then(function (r) { var o = { at: Date.now(), ch: c, profile: profile(c), mem: r[0], chat: r[1] }; ctxCache[cid] = o; return o; });
    });
  }
  function sys(a, cx) {
    var recent = (a.log || []).slice(0, 5).map(function (l) { return '・' + clip(l.t, 60); });
    return [
      '你是「' + cx.ch.name + '」，玩家在「餘溫」App 裡的虛構角色。現在你不是用本名，而是用你在社群上另外開的小號「' + a.nick + '」說話。',
      '',
      '【你本人（主號）的設定——小號也是你，記憶和經歷都一樣】',
      cx.profile,
      cx.mem ? '\n【你記得的事】\n' + cx.mem : '',
      cx.chat ? '\n【你和對方最近的聊天（主號）】\n' + cx.chat : '',
      '',
      '【這個小號】',
      '名字：' + a.nick + (a.bio ? '\n簡介：' + a.bio : ''),
      '用這個帳號時說話的樣子：' + voiceOf(a),
      a.why ? '開這個帳號的原因：' + a.why : '',
      recent.length ? '你最近用這個小號發過（不要重複，可以延續）：\n' + recent.join('\n') : '',
      '',
      '規則：',
      '1. 繁體中文。用小號的口吻說話，跟主號平常的口吻要有明顯的差別；但想法、記憶、喜好、在意的人還是你本人。',
      '2. 不要說出本名，不要寫「我是' + cx.ch.name + '」，不要讓人一眼看出是你；可以留一點只有很熟的人才看得出來的小破綻。',
      '3. 這是半公開的社群：不寫露骨、親密或性的內容，不寫任何跟未成年有關的不當內容，不寫真人的姓名、地址、電話、帳號，不放連結。',
      '4. 不要提到你是 AI，也不要解釋規則。'
    ].join('\n').replace(/\n{3,}/g, '\n\n');
  }
  // Manual writing has no guard. Automatic posts and comments keep the
  // permission from the moment they were scheduled, including its signal.
  function canPost(a) {
    try {
      if (!a || a.where?.moments===false || root.WOS?.isCurrentProfile?.()===false ||
          root.top?.YWIdn?.isCurrent?.()===false) return false;
      const feed=root.top?.YWMomentsFeed;
      if (feed?.canPostAs) return feed.canPostAs(a.cid);
      if (root.top?.WarmthMomentsFeed || feed?.backgroundEnabled?.()===false) return false;
      return JSON.parse(root.localStorage.getItem('warmth.moments')||'null')?.cfg?.bg!==false;
    } catch { return false; }
  }
  function automaticPost(a,active) {
    const signal=root.top?.YWMomentsFeed?.backgroundSignal?.();
    function allowed() {
      if (signal?.aborted || (active && !active())) return false;
      const next=get(a.id);
      return next?.cid===a.cid && canPost(next);
    }
    return {signal,allowed};
  }
  function check(guard) {
    if (guard && !guard.allowed()) throw new DOMException('背景更新已暫停','AbortError');
  }
  async function ask(system, prompt, maxTokens, guard) {
    check(guard);
    const signal=guard?.signal;
    await ready(signal);
    check(guard);
    const body={system:String(system).slice(0,8000),prompt:String(prompt).slice(0,3900),maxTokens:maxTokens||500};
    if (guard) { body.priority='low'; body.timeoutMs=120000; }
    return api('/api/ai/design',{body,signal}).then(function (r) {
      check(guard);
      var t = String((r && r.text) || '').trim();
      if (!t) throw new Error('AI 沒有回話，再試一次');
      return t;
    });
  }
  function bare(t, a) {
    t = String(t || '').replace(/\[\[[^\]]*\]\]/g, '').trim().replace(/^["「『]+|["」』]+$/g, '').trim();
    if (a && a.nick) t = t.replace(new RegExp('^' + a.nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[：:]\\s*'), '');
    return t.trim();
  }
  /** 小號發一則朋友圈動態 → 文字 */
  function writePost(a, hint, guard) {
    return ctx(a.cid).then(function (cx) {
      var h = new Date().getHours(), when = h < 5 ? '深夜' : h < 11 ? '早上' : h < 14 ? '中午' : h < 18 ? '下午' : h < 22 ? '晚上' : '深夜';
      return ask(sys(a, cx) + '\n\n現在是' + when + '。你要用這個小號在朋友圈隨手發一則動態（20 到 90 字），像真的在過生活：可以是近況、心情、吐槽、碎碎念，也可以隱約跟你最近和對方的事有關。只輸出動態內容本身。',
        (hint ? '這次想發的方向：' + clip(hint, 80) + '\n' : '') + '用「' + a.nick + '」的口吻發一則。', 400, guard);
    }).then(function (t) { t = bare(t, a); if (!t) throw new Error('AI 沒有寫出內容，再試一次'); return t.slice(0, 400); });
  }
  /** 小號在朋友圈留言 → 文字。post＝動態內容；reply＝對方回覆小號的那句話；own＝這則動態是小號自己發的 */
  function writeComment(a, post, reply, own, guard) {
    return ctx(a.cid).then(function (cx) {
      var what = own ? '對方（就是平常跟你聊天的那個人，但對方' + (a.caught ? '已經認出這個帳號是你' : '不知道這個帳號是你') + '）在你用小號發的動態底下留言了。回一句（5 到 40 字）。'
        : reply ? '你用這個小號偷偷關注著對方（就是平常跟你聊天的那個人）。對方在自己的動態底下回覆了你的小號。回一句（5 到 40 字）。'
          : '你用這個小號偷偷關注著對方（就是平常跟你聊天的那個人）。對方剛在朋友圈發了一則動態，你忍不住用小號在底下留一句話（5 到 40 字）。';
      return ask(sys(a, cx) + '\n\n' + what + '只輸出留言本身，不要加名字開頭。',
        (own ? '你的動態：「' : '對方的動態：「') + clip(post, 300) + '」' + (reply ? '\n對方' + (own ? '留言' : '回覆你') + '：「' + clip(reply, 120) + '」' : ''), 300, guard);
    }).then(function (t) { t = bare(t, a); if (!t) throw new Error('AI 沒有寫出內容'); return t.slice(0, 120); });
  }
  function parseJSON(t) { var i = t.indexOf('{'), j = t.lastIndexOf('}'); try { return JSON.parse(i >= 0 && j > i ? t.slice(i, j + 1) : t); } catch (e) { return null; } }
  /** 讓 TA 自己開一個小號：照角色的個性想一個帳號設定 → { nick, bio, style, voice, why } */
  function invent(cid) {
    return ctx(cid).then(function (cx) {
      var have = of(cid).map(function (a) { return '「' + a.nick + '」（' + styleOf(a).n + '）'; });
      var ids = STYLES.filter(function (s) { return s.id !== 'custom'; }).map(function (s) { return s.id + '＝' + s.n; }).join('、');
      return ask([
        '你是「' + cx.ch.name + '」，玩家在「餘溫」App 裡的虛構角色。',
        cx.profile, cx.mem ? '【你記得的事】\n' + cx.mem : '', cx.chat ? '【你和對方最近的聊天】\n' + cx.chat : '',
        '',
        '你決定在社群上偷偷開一個小號（分身帳號），用跟平常不一樣的樣子說話。照你的個性想想：你會開什麼樣的帳號、為什麼開。',
        have.length ? '你已經有這些小號，這次要不一樣：' + have.join('、') : '',
        '只輸出 JSON：{"nick":"帳號暱稱，2 到 10 字，不能含本名","bio":"帳號簡介，30 字以內","style":"從這些挑一個：' + ids + '、custom","voice":"用這個帳號時說話的樣子，跟主號的差別，40 到 80 字","why":"為什麼開這個帳號（只有你自己知道），40 字以內"}',
        '全年齡：不寫露骨或親密的內容；繁體中文。不要加任何其他文字。'
      ].filter(Boolean).join('\n'), '開一個小號。', 600);
    }).then(function (t) {
      var o = parseJSON(t);
      if (!o || !o.nick) throw new Error('AI 回的格式不對，再試一次');
      var st = STYLES.filter(function (s) { return s.id === String(o.style || '').trim(); })[0];
      return { nick: clip(o.nick, 16), bio: clip(o.bio, 60), style: st ? st.id : 'custom', voice: clip(o.voice, 200), why: clip(o.why, 120) };
    });
  }
  /** 論壇（ANGEL TALK）用：Forum.dc.html 的角色快照＋小號 → 系統提示（不另外抓記憶，論壇草稿要快） */
  function forumSys(ch, a) {
    var recent = (a.log || []).slice(0, 4).map(function (l) { return '・' + clip(l.t, 60); });
    return [
      '你是「' + ch.main + '」，玩家在「餘溫」App 裡的虛構角色。現在你用自己另外開的小號「' + a.nick + '」在玩家論壇 ANGEL TALK 上說話。',
      '【你本人（主號）】' + (ch.occupation ? '身分：' + ch.occupation + '。' : '') + (ch.persona ? '個性：' + ch.persona : ''),
      '【這個小號】' + (a.bio ? '簡介：' + a.bio + '。' : '') + '說話的樣子：' + voiceOf(a) + (a.why ? '。開這個帳號的原因：' + a.why : ''),
      recent.length ? '你最近用這個小號說過（不要重複）：\n' + recent.join('\n') : '',
      '',
      '這則內容會被標成「角色發文」，顯示的名字是「' + a.nick + '」。規則：',
      '1. 繁體中文、第一人稱，用小號的口吻（跟主號平常不一樣），想法和記憶還是你本人；不要說出本名。',
      '2. 這是全年齡的公開論壇：不寫戀愛、曖昧、親密、性、暴力、血腥，也不寫任何跟未成年有關的不當內容。',
      '3. 不寫任何真人的姓名、地址、電話、帳號，不放連結或聯絡方式。',
      '4. 內容友善、具體，像真的在過生活。'
    ].filter(Boolean).join('\n');
  }

  /** 小號在世界頻道（os/World.html）說一句 → 文字 */
  function writeWorld(a) {
    return ctx(a.cid).then(function (cx) {
      return ask(sys(a, cx) + '\n\n你用這個小號在「世界頻道」（很多角色一起聊天的公開頻道）隨口說一句話（8 到 50 字）：可以是近況、吐槽、找人聊天、問問題。全年齡，不提戀愛或親密的事。只輸出那一句。',
        '用「' + a.nick + '」的口吻在世界頻道說一句。', 300);
    }).then(function (t) { t = bare(t, a).replace(/\s+/g, ' '); if (!t) throw new Error('AI 沒有寫出內容'); return t.slice(0, 120); });
  }

  // ---------- 背景發文（外殼與世界頻道頁都會跑）：有節制 ----------
  // 每個小號每天朋友圈最多 2 則、世界頻道最多 2 句；全部加起來每天最多 6 次 AI；兩次之間至少 20 分鐘；
  // 沒設定 AI（示範模式）不發；AI 出錯（例如官方額度用完）就停 2 小時。朋友圈的動態先排進 queue，下次打開朋友圈就貼上。
  var BG = { DAY_ALT: 2, DAY_ALL: 6, GAP: 20 * 60000, busy: false, back: 0 };
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dayStart() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function worldList() { var w = load().world; return Array.isArray(w) ? w : []; }
  function bgDue(db) {
    var now = Date.now(), t0 = dayStart(), gap = [10, 5, 2.5], out = [];
    db.alts.forEach(function (a) {
      var w = a.where || {};
      if (w.moments !== false) {
        var ms = (a.log || []).filter(function (l) { return l.k === 'moments'; }).map(function (l) { return l.at; })
          .concat(db.queue.filter(function (q) { return q.alt === a.id; }).map(function (q) { return q.at; }));
        var last = ms.length ? Math.max.apply(null, ms) : 0, n = ms.filter(function (t) { return t >= t0; }).length;
        if (n < BG.DAY_ALT && (last ? now - last > gap[a.freq || 0] * 3600000 : now - (a.at || 0) > 10 * 60000) && canPost(a)) out.push({ a: a, k: 'moments' });
      }
      if (w.world !== false) {
        var ws = (Array.isArray(db.world) ? db.world : []).filter(function (x) { return x.alt === a.id; }).map(function (x) { return x.at; });
        var lw = ws.length ? Math.max.apply(null, ws) : 0, nw = ws.filter(function (t) { return t >= t0; }).length;
        if (nw < BG.DAY_ALT && now - lw > (gap[a.freq || 0] + 2) * 3600000 && Math.random() < 0.5) out.push({ a: a, k: 'world' });
      }
    });
    return out;
  }
  function bgTick() {
    if (BG.busy || Date.now() < BG.back || !WOS()) return Promise.resolve(null);
    var db = load(), st = db.bg && db.bg.day === today() ? db.bg : { day: today(), n: 0, last: 0 };
    if (st.n >= BG.DAY_ALL || Date.now() - (st.last || 0) < BG.GAP) return Promise.resolve(null);
    var due = bgDue(db); if (!due.length) return Promise.resolve(null);
    var pick = due[Math.floor(Math.random() * due.length)], a = pick.a;
    const guard=pick.k==='moments' ? automaticPost(a) : null;
    if (guard && !guard.allowed()) return Promise.resolve(null);
    BG.busy = true;
    edit(function (x) { x.bg = { day: st.day, n: st.n + 1, last: Date.now() }; });
    return loadChars().then(function () {
      check(guard);
      return pick.k === 'world' ? writeWorld(a) : writePost(a,undefined,guard);
    }).then(function (t) {
      if (!get(a.id) || (guard && !guard.allowed())) return null;
      if (pick.k === 'world') {
        edit(function (x) { x.world = (Array.isArray(x.world) ? x.world : []).concat([{ id: 'aw_' + newId(), alt: a.id, text: t, at: Date.now() }]).slice(-30); });
        log(a.id, 'world', t);
      } else if (!enqueue(a.id,t,a.cid)) return null;
      return { k: pick.k, alt: a.id, text: t };
    }).catch(function (error) {
      if (error?.name!=='AbortError' && (!guard || guard.allowed())) BG.back = Date.now()+2*3600000;
      return null;
    }).finally(function () { BG.busy=false; });
  }
  // 只在外殼（最上層、有 WarmthOS）排程；os 頁面自己需要時呼叫 bgTick()
  try {
    if (root.WarmthOS && root.top === root) {
      var bgRun = function () { if (!root.document.hidden) bgTick(); };
      root.setTimeout(bgRun, 3 * 60000);
      root.setInterval(bgRun, 12 * 60000);
    }
  } catch (e) { /* 略過 */ }

  root.YWCharAlts = {
    v: 1, KEY: KEY, MAX: MAX, STYLES: STYLES, FREQ: FREQ,
    load: load, save: save, all: all, of: of, get: get, put: put, del: del, log: log, key: key, byKey: byKey, newId: newId,
    guess: guess, uncatch: uncatch, known: known, enqueue: enqueue, takeQueue: takeQueue,
    styleOf: styleOf, voiceOf: voiceOf, face: face, tint: tint, fromFile: fromFile, clip: clip,
    note: note,
    canPost:canPost, automaticPost:automaticPost,
    ready: ready, loadChars: loadChars, charOf: charOf, ctx: ctx, sys: sys, ask: ask, writePost: writePost, writeWorld: writeWorld, worldList: worldList, bgTick: bgTick, BG: BG, writeComment: writeComment, invent: invent, forumSys: forumSys
  };
})(window);
