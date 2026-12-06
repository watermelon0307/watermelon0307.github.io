/* 餘溫・桌遊俱樂部 — AI 共用底座（os/bg-ai-core.js）
 * 一般 <script> 載入後是 window.BGAI；Node 可以 require（測試用 BGAI._use(假的 WOS) 注入）。
 * 要先載入 tabletop-ai.js（角色的遊戲個性都從那裡來）。不碰 DOM（face()／hydrate() 例外，只在瀏覽器裡叫）。
 *
 * 這個檔案只做四件事，別的模組不用再各寫一份：
 *
 * 1 現在有沒有 AI（三態）
 *     BGAI.detect() → Promise<{ state, mode, offline, provider, model }>
 *     BGAI.state()  → 'ai'（接上了真的模型）｜'demo'（在 WARMTH 裡，但還沒設定 AI）｜'offline'（單獨開這一頁，連不上 WARMTH）｜'unknown'（還沒偵測）
 *     BGAI.notice() → 給畫面用的老實說明 { state, tag, title, text, action, canSetup }
 *     BGAI.setup()  → 開「AI 與語音」設定頁（只有在 WARMTH 裡才有用）；BGAI.watch(fn) → 設定變了、頁面回來時重新偵測
 *
 * 2 叫模型（POST /api/ai/design 的薄包裝）
 *     BGAI.ask(system, prompt, { maxTokens, timeoutMs, token, budget, fast }) → Promise<string>
 *         逾時、取消旗標、<think> 過濾、空回覆都處理好；失敗丟出的 Error 帶 why（offline｜demo｜cancelled｜timeout｜budget｜empty｜…）與 message（繁體中文）
 *     BGAI.askJSON(system, prompt, opts) → Promise<object｜null>　　BGAI.json(text)　BGAI.clean(text)
 *     BGAI.token() → { cancelled, cancel() }　　BGAI.budget(max) → { calls, max, left() }
 *     示範模式（state 不是 'ai'）一律不叫模型——後端的假模型只會回一份固定的人設 JSON，拿來當台詞就是造假。
 *
 * 3 角色
 *     BGAI.cast() → Promise<[person]>　角色庫的角色（不含 NPC）；讀不到就是六位內建角色（BGAI.castInfo.fallback＝true）
 *         person＝{ id, name, avatar, isChar, guest, fallback, occupation, persona, notes, catch[], tagline, gender, personality, voice }
 *     BGAI.profile(person, difficulty, salt) → TabletopAI.profile（十二種風格、八項能力、八項氣質）
 *     BGAI.persona(profile) → 使用者企劃的十種遊戲人格之一 { id, zh, note, lean }；BGAI.PERSONAS 是清單
 *     BGAI.avatarSrc(avatar) → 可以直接放進 <img src> 的網址（'/avatars/…' 會改成相對路徑；'/uploads/…' 回空字串，要用 avatarURL）
 *     BGAI.avatarURL(personOrAvatar) → Promise<string>　'/uploads/…' 透過外殼抓成 blob 網址
 *     BGAI.face(person, size) → 頭像的 HTML（先顯示名字第一個字，圖載得到才蓋上去）；BGAI.hydrate(el) 把 '/uploads/…' 的頭像補上
 *
 * 4 AI 席位（只能從引擎給的合法行動裡選）
 *     BGAI.policy.register(key, fn)　　fn(obs, actions, ctx) → legalActionId｜{ legalActionId, payload?, ranked?[], weight? }（可以回 Promise）
 *         key＝遊戲 id（'gomoku'）或 'source:project'（規則圖專案的通用策略）；都沒有就用內建的「挑一個合法的」
 *         ctx＝{ seatId, gameId, profile, persona, difficulty, rng（這個席位的機器人亂數流）, T（TabletopAI） }
 *         obs 是這個席位自己的觀測（port.observe()）——策略拿不到別人的手牌，也拿不到引擎亂數
 *     BGAI.turn(port, { profile, rng, gameId, source, policy, llm, token, thinkMs, speed }) → Promise<{ ok, action, source, reason, result, tries }>
 *         流程：port.legal() → 策略選一步（這一步同時是保底）→ 想一下 → （選用）請模型在前幾名裡挑 → 檢查取消旗標與租約 → port.act()
 *         模型只能回 legalActionId，而且必須是我們給它的那幾個之一；回別的、逾時、出錯，一律用策略選的那一步，並在 reason 記下原因
 *     BGAI.talk({ profile, event, ctx, game, situation, rng, token, budget }) → Promise<{ text, source, demo, reason? }>
 *         席位說一句話。有 AI：請模型用角色的口吻說（8 秒沒回就用固定句子）；沒有 AI：固定句子，demo＝true，畫面要標「示範回覆」
 *     BGAI.line(profile, event, ctx, rng) → 固定句子（同步，不叫模型）
 */
(function (root) {
  'use strict';

  var T = root.TabletopAI || (typeof require === 'function' ? (function () { try { return require('./tabletop-ai.js'); } catch (e) { return null; } })() : null);
  var injected = null;   // 測試用的假 WOS：{ live, api(path, opts), host:{ fetch }, go(page) }
  function W() { return injected || root.WOS || null; }
  function isLive() { var w = W(); return !!(w && w.live && typeof w.api === 'function'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ───────── 錯誤：每一種都說得出「怎麼了」 ─────────
  var WHY = {
    offline: '沒有連上 WARMTH（請從 App 裡打開）。',
    demo: '還沒設定 AI，現在是示範模式。',
    cancelled: '已經取消。',
    timeout: '模型想太久了，這次先不等。',
    budget: '這一局可以請模型說話的次數用完了。',
    empty: '模型沒有輸出任何內容。',
    format: '模型回了內容，但不是約定的格式。',
    key: '金鑰不對、過期，或沒有使用這個模型的權限。請到 AI 設定重新貼一次金鑰。',
    quota: '供應商說額度用完了。請到供應商的後台確認餘額，或換一把金鑰。',
    model: '供應商找不到這個模型或網址。請到 AI 設定確認模型名稱。',
    busy: '供應商說請求太頻繁。等幾秒再試一次。',
    server: '模型供應商現在不太穩定。等一下再試一次。',
    net: '連不上模型供應商。請檢查網路。',
    unknown: '這次沒有生成成功。'
  };
  var QUOTA = /quota|balance|credit|billing|insufficient|額度|餘額|余额|欠費|欠费/i;
  function fail(why, msg) { var e = new Error(msg || WHY[why] || WHY.unknown); e.why = why; e.settings = ['key', 'quota', 'model', 'net', 'demo'].indexOf(why) >= 0; e.again = ['busy', 'server', 'net', 'timeout', 'empty'].indexOf(why) >= 0; return e; }
  /** 把後端或網路丟出來的錯誤整理成帶 why 的 Error（已經整理過的原樣回傳） */
  function explain(e) {
    if (e && e.why && WHY[e.why]) return e;
    var d = (e && e.data) || {}, raw = String((e && e.message) || '').trim(), st = +d.status || 0, why = d.why || '';   // st＝供應商回的狀態碼（後端包在 data 裡）
    if (raw === 'offline' || !isLive()) return fail('offline');
    if (why === 'timeout') return fail('timeout');
    if (why === 'net') return fail('net');
    if (st === 401 || st === 403) return fail('key');
    if (st === 402 || QUOTA.test(raw)) return fail('quota');
    if (st === 404) return fail('model');
    if (st === 429) return fail('busy');
    if (st >= 500) return fail('server');
    var out = fail('unknown', raw ? '這次沒有生成成功：' + raw.slice(0, 80) : WHY.unknown);
    out.raw = raw;
    return out;
  }

  // ───────── 1 有沒有 AI ─────────
  var ENV = { mode: 'unknown', offline: false, provider: '', model: '' }, detecting = null;
  function stateOf() { return ENV.mode === 'ai' ? 'ai' : ENV.mode === 'unknown' ? 'unknown' : (ENV.offline ? 'offline' : 'demo'); }
  function envCopy() { return { state: stateOf(), mode: ENV.mode, offline: ENV.offline, provider: ENV.provider, model: ENV.model }; }
  function detect() {
    if (detecting) return detecting;
    if (!isLive()) { ENV.mode = 'demo'; ENV.offline = true; ENV.provider = ''; ENV.model = ''; return Promise.resolve(envCopy()); }
    detecting = Promise.resolve().then(function () { return W().api('/api/providers'); }).then(function (r) {
      var a = r && r.active;
      ENV.provider = (a && a.provider) || ''; ENV.model = (a && a.model) || '';
      ENV.mode = a && a.provider && a.provider !== 'mock' ? 'ai' : 'demo';
      ENV.offline = false;
    }, function () { ENV.mode = 'demo'; ENV.offline = true; ENV.provider = ''; ENV.model = ''; }).then(function () { detecting = null; return envCopy(); });
    return detecting;
  }
  function ensure() { return ENV.mode === 'unknown' ? detect() : Promise.resolve(envCopy()); }
  /** 給畫面的說明。用字和其他 App 一致：示範模式／示範回覆／去設定 */
  function notice() {
    var s = stateOf();
    if (s === 'ai') return { state: s, tag: 'AI', title: '已連上 AI', text: (ENV.model ? ENV.model + '・' : '') + '角色會用自己的口吻說話；下哪一步仍然只能從規則允許的行動裡選。', action: '管理', canSetup: true };
    if (s === 'offline') return { state: s, tag: '示範回覆', title: '示範模式：沒有連上 WARMTH', text: 'AI 席位照規則下棋；角色說的話是固定句子。請從 WARMTH 裡打開，才能設定 AI。', action: '', canSetup: false };
    if (s === 'demo') return { state: s, tag: '示範回覆', title: '示範模式：還沒設定 AI', text: 'AI 席位照規則下棋；角色說的話是固定句子，會標示「示範回覆」。', action: '去設定', canSetup: true };
    return { state: s, tag: '', title: '正在確認 AI 設定', text: '', action: '', canSetup: false };
  }
  function setup() { var w = W(); if (w && w.live && typeof w.go === 'function') { w.go('AI.html'); return true; } return false; }
  /** 設定頁存檔之後、頁面被外殼叫回來之後，重新偵測一次再通知 fn(env)。回傳取消函式。 */
  function watch(fn) {
    if (typeof fn !== 'function' || typeof root.addEventListener !== 'function') return function () {};
    function again() { detect().then(fn, function () {}); }
    function onStorage(e) { if (e && e.key === 'warmth.ai.rev') again(); }
    root.addEventListener('storage', onStorage);
    var doc = root.document;
    if (doc && doc.addEventListener) doc.addEventListener('wos:shown', again);
    return function () { root.removeEventListener('storage', onStorage); if (doc && doc.removeEventListener) doc.removeEventListener('wos:shown', again); };
  }

  // ───────── 2 叫模型 ─────────
  /** 取消把手：cancel() 之後，正在「想」（sleep）的那一步立刻醒來，不會晚好幾秒才回來跟新的回合撞在一起 */
  function token() {
    return { cancelled: false, _w: [], cancel: function () { this.cancelled = true; var w = this._w || []; this._w = []; w.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); } };
  }
  function budget(max) { return { calls: 0, max: Math.max(0, Math.floor(max) || 0), left: function () { return Math.max(0, this.max - this.calls); } }; }
  /** 去掉模型的思考過程與程式碼框。沒收尾的 <think> 代表後面全是思考，整段丟掉。 */
  function clean(text, o) {
    var t = String(text == null ? '' : text).replace(/^﻿/, '');
    t = t.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
    t = t.replace(/<think(?:ing)?>[\s\S]*$/i, '').replace(/<\/?think(?:ing)?>/gi, '');
    if (!(o && o.keepFences)) t = t.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '');
    return t.trim();
  }
  /** 從模型的回覆裡挖出一個 JSON 物件；挖不到回 null（不丟錯） */
  function json(text) {
    var s = clean(text, { keepFences: true });
    if (!s) return null;
    var f = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (f) s = f[1].trim();
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    s = s.slice(a, b + 1);
    var v = null;
    try { v = JSON.parse(s); } catch (e) { try { v = JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch (e2) { v = null; } }
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  }
  var setT = typeof setTimeout === 'function' ? setTimeout : null;
  function sleep(ms, tk) {
    return new Promise(function (res) {
      if (!(ms > 0) || !setT || (tk && tk.cancelled)) { res(); return; }
      var done = false, id = setT(fin, ms);
      function fin() { if (done) return; done = true; if (typeof clearTimeout === 'function') clearTimeout(id); res(); }
      if (tk && Array.isArray(tk._w)) tk._w.push(fin);
    });
  }
  function ask(system, prompt, o) {
    o = o || {};
    var tk = o.token, bd = o.budget;
    if (tk && tk.cancelled) return Promise.reject(fail('cancelled'));
    if (!isLive()) return Promise.reject(fail('offline'));
    return ensure().then(function () {
      if (ENV.mode !== 'ai') throw fail(ENV.offline ? 'offline' : 'demo');
      if (tk && tk.cancelled) throw fail('cancelled');
      if (bd) { if (bd.calls >= bd.max) throw fail('budget'); bd.calls++; }
      var ms = clamp(Math.round(o.timeoutMs || 20000), 1000, 150000);
      var body = { system: String(system || '').slice(0, 8000), prompt: String(prompt || '').slice(0, 4000), maxTokens: clamp(Math.round(o.maxTokens || 300), 200, 2000), timeoutMs: ms };
      if (o.fast !== false) body.fast = true;   // 桌邊的短句與選擇：請模型把思考降到最低
      var timer = 0, done = false;
      var late = new Promise(function (_, rej) { timer = setT(function () { if (!done) rej(fail('timeout')); }, ms + 1500); });
      return Promise.race([W().api('/api/ai/design', { body: body }), late]).then(function (r) {
        done = true; clearTimeout(timer);
        if (tk && tk.cancelled) throw fail('cancelled');
        var t = clean(r && typeof r.text === 'string' ? r.text : '', { keepFences: !!o.keepFences });
        if (!t) throw fail('empty');
        return t;
      }, function (e) { done = true; clearTimeout(timer); throw (tk && tk.cancelled ? fail('cancelled') : explain(e)); });
    });
  }
  function askJSON(system, prompt, o) { return ask(system, prompt, Object.assign({}, o, { keepFences: true })).then(json); }

  // ───────── 3 角色 ─────────
  var FALLBACK = [
    ['official_shenyan', '沈硯', 'shenyan', '建築師', '外冷內熱，話少、做事精準。', '句子很短，常用句號。', ['嗯。', '隨你。']],
    ['official_jiangyubai', '江逾白', 'jiangyubai', '大學生、樂團主唱', '溫暖、穩重的大狗狗系，直球但不吵。', '說話自然，句子完整，不會一直用驚嘆號。', ['我在', '我跟你說']],
    ['official_guwenzhou', '顧聞舟', 'guwenzhou', '急診科主治醫師', '溫柔、沉穩，說話慢條斯理。', '語氣溫和，句子完整。', ['慢慢來', '我在']],
    ['official_jiangyu', '江嶼', 'jiangyu', '廣告公司創意總監', '毒舌、機智、反應快，辯論很強。', '生活化的短句，冷幽默。', ['哈？', '嘖……行吧']],
    ['official_gen', '玄', 'gen', '白雪神社的守護神', '清冷、威嚴、淡然。', '帶淡淡古風，語速慢。', ['嗯……原來如此。', '哦？']],
    ['official_zero', '零號', 'zero', '仿生人・維修助理', '禮貌、冷靜、精準，對人類情感充滿好奇。', '禮貌、完整、精準。', ['原來如此……', '唔……']]
  ].map(function (r) { return { id: r[0], kind: 'official', name: r[1], avatar: '/avatars/' + r[2] + (/^(jiangyu|gen|zero)$/.test(r[2]) ? '.webp' : '.svg'), data: { occupation: r[3], persona: r[4], speech: { notes: r[5], catchphrases: r[6] }, voice: {} } }; });
  /** 角色庫的一筆 → 放進提示詞與席位用的精簡版（不帶記憶、秘密、額外設定） */
  function snap(c, fallback) {
    var d = c.data || {}, sp = d.speech || {};
    return {
      id: String(c.id), name: String(c.name || '角色').slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', kind: c.kind || 'custom',
      isChar: true, guest: false, fallback: !!fallback,
      occupation: String(d.occupation || '').slice(0, 60), persona: String(d.persona || '').slice(0, 300), notes: String(sp.notes || '').slice(0, 200),
      catch: (Array.isArray(sp.catchphrases) ? sp.catchphrases : []).slice(0, 4).map(String),
      tagline: String(d.tagline || '').slice(0, 60), gender: String(d.gender || ''), personality: d.personality && typeof d.personality === 'object' ? JSON.parse(JSON.stringify(d.personality)) : null,
      voice: d.voice && typeof d.voice === 'object' ? JSON.parse(JSON.stringify(d.voice)) : {}
    };
  }
  var castInfo = { fallback: false, loaded: false, list: [] };
  function cast(o) {
    o = o || {};
    if (castInfo.loaded && !o.reload) return Promise.resolve(castInfo.list.slice());
    var get = isLive() ? Promise.resolve().then(function () { return W().api('/api/characters'); }).catch(function () { return null; }) : Promise.resolve(null);
    return get.then(function (arr) {
      if (arr && !Array.isArray(arr) && Array.isArray(arr.characters)) arr = arr.characters;
      var list = (Array.isArray(arr) ? arr : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; });
      castInfo.fallback = !list.length;
      castInfo.list = (list.length ? list : FALLBACK).map(function (c) { return snap(c, !list.length); });
      castInfo.loaded = true;
      return castInfo.list.slice();
    });
  }
  /** 使用者自己的席位 */
  var USER = { id: 'user', name: '你', avatar: '', kind: 'user', isChar: false, user: true, guest: false, fallback: false, occupation: '', persona: '', notes: '', catch: [], tagline: '', gender: '', personality: null, voice: {} };
  /** person → TabletopAI 要的形狀 → profile。同一位角色＋同一個 salt（用對局 id）結果固定。 */
  function profile(person, difficulty, salt) {
    if (!T) throw new Error('BGAI.profile：要先載入 tabletop-ai.js');
    var p = person || {};
    var ch = { id: p.id, name: p.name, guest: !!p.guest, persona: p.persona, notes: p.notes, catch: p.catch, tagline: p.tagline, occupation: p.occupation,
      data: { persona: p.persona, occupation: p.occupation, tagline: p.tagline, personality: typeof p.personality === 'string' ? p.personality : '', speech: { notes: p.notes, catchphrases: p.catch }, voice: p.voice } };
    return T.profile(ch, difficulty || 'normal', salt || '');
  }

  /* 十種遊戲人格（使用者的企劃）。它只影響：合法行動之間的偏好、搜尋深度、風險評估、反應時間、說話；
     絕不影響：骰子與發牌、起始資源、看得到的資訊。lean 給各遊戲的策略參考（-1…1，depth 是搜尋深度加減幾層，err 是失誤率倍數）。 */
  var PERSONAS = [
    { id: 'strategy', zh: '策略型', note: '看得遠，願意為了後面幾步放棄眼前的好處', lean: { risk: -0.1, depth: 1, err: 0.8, collect: 0, story: 0, coop: 0, compete: 0.2 } },
    { id: 'intuition', zh: '直覺型', note: '憑感覺下得快，偶爾神來一筆，偶爾看漏', lean: { risk: 0.2, depth: -1, err: 1.15, collect: 0, story: 0.2, coop: 0, compete: 0 } },
    { id: 'cautious', zh: '保守型', note: '先顧好自己，手上喜歡留餘裕', lean: { risk: -0.6, depth: 0, err: 0.9, collect: 0.2, story: 0, coop: 0.2, compete: -0.2 } },
    { id: 'risky', zh: '冒險型', note: '有機會就賭一把，大起大落', lean: { risk: 0.7, depth: 0, err: 1.1, collect: 0, story: 0.1, coop: -0.1, compete: 0.3 } },
    { id: 'coop', zh: '合作型', note: '願意讓利、少針對人，合作遊戲裡很可靠', lean: { risk: -0.1, depth: 0, err: 1, collect: 0, story: 0.1, coop: 0.7, compete: -0.5 } },
    { id: 'compete', zh: '競爭型', note: '盯著領先的人打，分數咬得很緊', lean: { risk: 0.2, depth: 0, err: 1, collect: 0, story: 0, coop: -0.4, compete: 0.7 } },
    { id: 'collector', zh: '收藏型', note: '喜歡湊成一套，為了收藏可以繞遠路', lean: { risk: -0.1, depth: 0, err: 1, collect: 0.8, story: 0.2, coop: 0, compete: 0 } },
    { id: 'story', zh: '劇情型', note: '偏好事件與有故事的選項，話也比較多', lean: { risk: 0.1, depth: -1, err: 1.1, collect: 0.2, story: 0.8, coop: 0.2, compete: -0.2 } },
    { id: 'novice', zh: '新手型', note: '還在摸索規則，會走出合法但不太好的一步', lean: { risk: 0, depth: -1, err: 1.6, collect: 0, story: 0, coop: 0, compete: 0 } },
    { id: 'expert', zh: '專家型', note: '計算深、失誤少，會記住前面發生的事', lean: { risk: 0, depth: 2, err: 0.5, collect: 0, story: 0, coop: 0, compete: 0.2 } }
  ];
  var PERSONA = {}; PERSONAS.forEach(function (p) { PERSONA[p.id] = p; });
  var KW = { collector: /(收藏|古董|蒐集|珍藏|標本|博物|圖鑑|典藏|鑑定)/, story: /(故事|劇情|小說|作家|詩|戲劇|編劇|浪漫|夢|說書|童話)/ };
  /** profile → 十種人格裡最像的那一種（固定算法，不用亂數） */
  function persona(prof) {
    if (!prof || !prof.styles) return PERSONA.cautious;
    var s = prof.styles, t = prof.temper || {}, a = prof.ab || {}, text = (prof.persona || '') + ' ' + (prof.occupation || '') + ' ' + (prof.notes || '');
    var c = function (k) { return (t[k] == null ? 0.5 : t[k]) - 0.5; };
    var top = prof.top || [], has = function (id) { return top.indexOf(id) === 0 ? 1 : top.indexOf(id) > 0 ? 0.6 : 0; };
    var score = {
      strategy: has('logic') * 1.0 + ((a.logic || 60) - 60) / 60 + c('focus') * 0.4,
      intuition: has('intuition') * 1.1 + c('patience') * -0.3,
      cautious: has('cautious') * 1.0 + c('risk') * -0.9 + has('quiet') * 0.2,
      risky: has('risky') * 1.0 + c('risk') * 0.9,
      coop: has('follower') * 0.9 + c('generous') * 0.8 - c('compete') * 0.5,
      compete: has('leader') * 0.8 + has('contrarian') * 0.4 + c('compete') * 0.9,
      collector: (KW.collector.test(text) ? 1.3 : 0) + has('observer') * 0.5 + c('patience') * 0.3,
      story: (KW.story.test(text) ? 1.2 : 0) + has('humor') * 0.3 + c('talk') * 0.5,
      novice: has('novice') * 1.3 + (prof.diff === 'easy' ? 0.5 : 0),
      expert: has('expert') * 1.2 + (prof.diff === 'expert' ? 0.5 : 0)
    };
    var best = 'cautious', bv = -Infinity;
    PERSONAS.forEach(function (p) { if (score[p.id] > bv + 1e-9) { bv = score[p.id]; best = p.id; } });
    return PERSONA[best];
  }

  /** 可以直接放進 <img src> 的網址；'/uploads/…' 需要經過外殼，這裡回空字串 */
  function avatarSrc(a) {
    a = String(a && typeof a === 'object' ? a.avatar || '' : a || '').trim();
    if (!a || /^\/uploads\//.test(a)) return '';
    if (/^(data:image\/|blob:|https:\/\/)/i.test(a)) return a;
    if (/^\/avatars\/[A-Za-z0-9_.-]+$/.test(a)) return '..' + a;
    return '';
  }
  var blobs = {};
  function avatarURL(a) {
    a = String(a && typeof a === 'object' ? a.avatar || '' : a || '').trim();
    if (!/^\/uploads\/[A-Za-z0-9_./-]+$/.test(a) || a.indexOf('..') >= 0) return Promise.resolve(avatarSrc(a));
    if (blobs[a]) return blobs[a];
    var w = W(), get = w && w.host && typeof w.host.fetch === 'function' ? w.host.fetch(a) : null;
    if (!get || !root.URL || !root.URL.createObjectURL) return Promise.resolve('');
    blobs[a] = Promise.resolve(get).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); }).then(function (b) { return root.URL.createObjectURL(b); }).catch(function () { delete blobs[a]; return ''; });
    return blobs[a];
  }
  /** 頭像的 HTML。樣式在 bg.css 的 .bg-face；size 是直徑（設計像素）。圖片載不到就留著名字的第一個字。 */
  function face(person, size, cls) {
    var p = person || {}, nm = String(p.name || '?'), src = avatarSrc(p.avatar), up = /^\/uploads\//.test(String(p.avatar || ''));
    return '<span class="bg-face' + (p.user ? ' me' : '') + (cls ? ' ' + esc(cls) : '') + '" style="--s:' + (Math.round(size) || 44) + 'px" aria-hidden="true"><i>' + esc(nm.slice(0, 1)) + '</i>' +
      (src ? '<img src="' + esc(src) + '" alt="" draggable="false" onerror="this.remove()">' : '') +
      (up ? '<img data-bg-avatar="' + esc(p.avatar) + '" alt="" draggable="false" hidden>' : '') + '</span>';
  }
  /** 把 el 底下還沒載入的上傳頭像補上（face() 之後叫一次） */
  function hydrate(el) {
    if (!el || !el.querySelectorAll) return;
    Array.prototype.forEach.call(el.querySelectorAll('img[data-bg-avatar]'), function (img) {
      var a = img.getAttribute('data-bg-avatar'); img.removeAttribute('data-bg-avatar');
      avatarURL(a).then(function (u) { if (u) { img.onerror = function () { img.remove(); }; img.src = u; img.hidden = false; } else img.remove(); });
    });
  }

  // ───────── 4 AI 席位 ─────────
  var policies = {};
  function defaultPayload(la, rng) {
    var inp = la && la.input;
    if (!inp) return undefined;
    if (inp.kind === 'int') return { value: Number.isInteger(inp.default) ? inp.default : inp.min };
    if (inp.kind === 'pick') { var min = Number.isInteger(inp.min) ? inp.min : 1; return { picked: (Array.isArray(inp.default) ? inp.default : inp.from.slice(0, min)).slice() }; }
    return undefined;
  }
  /** 內建策略：在合法行動裡挑一個。轉接器標了 isDefault 的那個稍微吃香；其餘靠角色的能力與一點雜訊。 */
  function builtin(obs, actions, ctx) {
    var pick = T ? T.choose(ctx.profile, actions, function (a) { return a.isDefault ? 0.6 : 0.5; }, { r: ctx.rng }) : actions[Math.floor(ctx.rng() * actions.length)];
    return { legalActionId: pick.legalActionId };
  }
  var policy = {
    /** key＝遊戲 id，或 'source:project'（所有規則圖專案共用） */
    register: function (key, fn) { if (typeof key !== 'string' || !key || typeof fn !== 'function') throw new Error('BGAI.policy.register(key, fn)'); policies[key] = fn; return API; },
    get: function (gameId, source) { return policies[gameId] || (source ? policies['source:' + source] : null) || builtin; },
    has: function (key) { return !!policies[key]; },
    builtin: builtin
  };
  function byId(actions, id) { for (var i = 0; i < actions.length; i++) if (actions[i].legalActionId === id) return actions[i]; return null; }
  function describe(obs, actions, k, o) {
    // 給模型看的局面：只有這個席位自己的觀測，加上我們挑出來的前幾步
    var view = { phase: obs.phase, public: obs.public };
    if (obs.private !== undefined) view.mine = obs.private;
    var s = JSON.stringify(view);
    if (s.length > 2400) s = s.slice(0, 2400) + '…';
    return (o.situation ? '【局面】' + String(o.situation).slice(0, 600) + '\n' : '') + '【你看得到的狀態】' + s + '\n【可以選的行動】\n' +
      k.map(function (a) { return '- ' + a.legalActionId + '：' + String(a.label || a.type).slice(0, 60); }).join('\n') +
      '\n只輸出 JSON，不要其他文字：{"legalActionId":"上面其中一個 id"}';
  }
  /** 一個 AI 席位走一步（細節見檔頭）。永遠不會丟錯；ok＝false 時 reason 說明為什麼沒走成。 */
  function turn(port, o) {
    o = o || {};
    var tk = o.token || null, tries = 0, maxTries = o.maxTries || 3, speed = o.speed > 0 ? o.speed : 1;
    var rng = typeof o.rng === 'function' ? o.rng : (T ? T.rng(T.hash('bgai|' + (port && port.seatId))) : function () { return 0.5; });
    var prof = o.profile || profile({ id: port && port.seatId, name: '玩家', guest: true }, o.difficulty || 'normal', '');
    var M = port.manifest || {}, gameId = o.gameId || M.id, fn = typeof o.policy === 'function' ? o.policy : policy.get(gameId, o.source);
    var ctx = { seatId: port.seatId, gameId: gameId, profile: prof, persona: persona(prof), difficulty: prof.diff || 'normal', rng: rng, T: T };
    var out = { ok: false, action: null, source: 'bot', reason: '', result: null, tries: 0 };
    function stop(reason) { out.reason = out.reason || reason; out.tries = tries; return out; }
    function attempt() {
      if (tk && tk.cancelled) return Promise.resolve(stop('CANCELLED'));
      if (typeof port.valid === 'function' && !port.valid()) return Promise.resolve(stop('LEASE'));
      if (port.isOver()) return Promise.resolve(stop('MATCH_ENDED'));
      tries++;
      var L = port.legal(), obs = port.observe(), actions = L.actions;
      if (!actions.length) return Promise.resolve(stop(obs.paused ? 'PAUSED' : 'NOT_MY_TURN'));
      var fallback = null;
      for (var i = 0; i < actions.length && !fallback; i++) if (actions[i].isDefault) fallback = actions[i];
      fallback = fallback || actions[0];
      return Promise.resolve().then(function () { return fn(obs, actions, ctx); }).then(function (res) { return res; }, function () { out.reason = 'POLICY_ERROR'; return null; }).then(function (res) {
        var id = res && typeof res === 'object' ? res.legalActionId : res, la = byId(actions, id), payload = res && typeof res === 'object' ? res.payload : undefined;
        if (!la) { if (res != null && !out.reason) out.reason = 'POLICY_INVALID'; la = fallback; payload = undefined; }
        if (la.input && payload === undefined) payload = defaultPayload(la, rng);
        var ranked = res && Array.isArray(res.ranked) ? res.ranked.map(function (x) { return byId(actions, x); }).filter(Boolean) : [];
        var weight = res && typeof res.weight === 'number' ? clamp(res.weight, 0, 1) : (actions.length > 1 ? 0.5 : 0);
        var ms = typeof o.thinkMs === 'number' ? o.thinkMs : (T ? T.thinkTime(prof, weight, rng) : 600);
        return sleep(ms / speed, o.token).then(function () {
          // 請模型在前幾名裡挑一個（選用）。沒有輸入框的行動才問；要填數字或多選的照策略走。
          var L2 = o.llm && typeof o.llm === 'object' ? o.llm : (o.llm ? {} : null);
          if (!L2 || la.input || actions.length < 2) return null;
          if (stateOf() !== 'ai') { out.reason = out.reason || 'DEMO'; return null; }
          var k = (ranked.length ? ranked : [la].concat(actions.filter(function (a) { return a !== la && !a.input; }))).filter(function (a) { return !a.input; }).slice(0, clamp(L2.topK || 3, 2, 6));
          if (k.indexOf(la) < 0) k[k.length - 1] = la;
          if (k.length < 2) return null;
          var sys = (T ? T.promptBlock(prof, { game: M.name }) + '\n' : '') + '【規則】你只能從清單裡選一個行動。不能自己發明行動、不能指定骰子或抽牌的結果、不能宣布勝負。' + (L2.system ? '\n' + String(L2.system).slice(0, 1200) : '');
          return askJSON(sys, describe(obs, k, k, L2), { maxTokens: 200, timeoutMs: L2.timeoutMs || 8000, token: tk, budget: L2.budget }).then(function (j) {
            var pick = j && typeof j.legalActionId === 'string' ? byId(k, j.legalActionId) : null;
            if (!pick) { out.reason = out.reason || (j ? 'NOT_LEGAL' : 'INVALID_OUTPUT'); return null; }
            return pick;
          }, function (e) { out.reason = out.reason || (e.why === 'timeout' ? 'TIMEOUT' : e.why === 'budget' ? 'BUDGET_EXCEEDED' : e.why === 'cancelled' ? 'CANCELLED' : 'LLM_ERROR'); return null; });
        }).then(function (pick) {
          if (tk && tk.cancelled) return stop('CANCELLED');
          if (typeof port.valid === 'function' && !port.valid()) return stop('LEASE');
          if (pick) { la = pick; payload = undefined; out.source = 'llm'; }
          var r = port.act(la.legalActionId, payload === undefined ? { stateVersion: L.stateVersion } : { stateVersion: L.stateVersion, payload: payload });
          out.result = r; out.action = { legalActionId: la.legalActionId, type: la.type, label: la.label, payload: payload === undefined ? null : payload };
          if (r.accepted) { out.ok = true; out.tries = tries; return out; }
          if (r.code === 'STALE_STATE' && tries < maxTries) { out.source = 'bot'; return attempt(); }   // 局面在我們想的時候變了：重新看、重新選
          return stop(r.code);
        });
      });
    }
    return attempt().catch(function (e) { return stop('ERROR:' + String(e && e.message || e).slice(0, 80)); });
  }

  function line(prof, event, ctx, rng) { return T ? T.say(prof, event, ctx || {}, rng) : ''; }
  var AS_AI = /(作為|身為|我是)\s*(一個|一名)?\s*(AI|人工智慧|語言模型|助理)/i;
  /** 把模型回的台詞整理成一句：去引號、去開頭的名字、只留第一行、太長就在標點切掉 */
  function tidyLine(t, prof, maxLen) {
    t = clean(t).split(/\n+/)[0].trim();
    if (prof && prof.name) t = t.replace(new RegExp('^' + prof.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[：:]\\s*'), '');
    t = t.replace(/^[「『"'“]+/, '').replace(/[」』"'”]+$/, '').trim();
    var cap = Math.round(maxLen * 1.5);
    if (t.length > cap) { var cut = t.slice(0, cap), m = cut.match(/^[\s\S]*[。！？!?…～]/); t = m && m[0].length >= maxLen * 0.5 ? m[0] : cut.slice(0, maxLen) + '…'; }
    return AS_AI.test(t) ? '' : t;
  }
  function talk(o) {
    o = o || {};
    var prof = o.profile, rng = o.rng, maxLen = o.maxLen || 40;
    var canned = function (reason) { return { text: line(prof, o.event || 'turn', o.ctx, rng), source: 'template', demo: stateOf() !== 'ai', reason: reason || '' }; };
    if (!prof) return Promise.resolve({ text: '', source: 'template', demo: stateOf() !== 'ai', reason: 'NO_PROFILE' });
    return ensure().then(function () {
      if (stateOf() !== 'ai') return canned('DEMO');
      var sys = T.promptBlock(prof, { game: o.game }) + '\n【規則】只說一句你自己的台詞（' + maxLen + ' 個字以內），用繁體中文。不要旁白、不要動作描寫、不要加自己的名字、不要用引號包起來、不要提到自己是 AI。' +
        '你只是在桌邊說話：不能宣布骰子點數、勝負或任何還沒發生的事。';
      var pr = (o.situation ? '【現在的局面】' + String(o.situation).slice(0, 800) + '\n' : '') + '【現在發生的事】' + String(o.prompt || EVENT_ZH[o.event] || '輪到你了').slice(0, 300) + '\n請說一句話。';
      return ask(sys, pr, { maxTokens: 200, timeoutMs: o.timeoutMs || 8000, token: o.token, budget: o.budget }).then(function (t) {
        var s = tidyLine(t, prof, maxLen);
        return s ? { text: s, source: 'llm', demo: false, reason: '' } : canned('INVALID_OUTPUT');
      }, function (e) { return canned(e.why === 'timeout' ? 'TIMEOUT' : e.why === 'budget' ? 'BUDGET_EXCEEDED' : e.why === 'cancelled' ? 'CANCELLED' : 'LLM_ERROR'); });
    });
  }
  var EVENT_ZH = {
    join: '你剛入座', turn: '輪到你了', think: '你正在想下一步', good: '你運氣不錯', bad: '你運氣不太好', gain: '你剛得到好處', loss: '你剛吃了虧',
    win: '你贏了這一局', lose: '你輸了這一局', praise: '對手下了一步好棋', tease: '對手出了差錯', wait: '你在等別人', pass: '你這回合只能略過', risk: '你決定冒險一搏'
  };

  var API = {
    version: '1.0.0',
    detect: detect, state: stateOf, env: envCopy, notice: notice, setup: setup, watch: watch,
    ask: ask, askJSON: askJSON, json: json, clean: clean, token: token, budget: budget, explain: explain, WHY: WHY,
    cast: cast, castInfo: castInfo, USER: USER, FALLBACK_IDS: FALLBACK.map(function (c) { return c.id; }),
    profile: profile, persona: persona, PERSONAS: PERSONAS,
    avatarSrc: avatarSrc, avatarURL: avatarURL, face: face, hydrate: hydrate,
    policy: policy, turn: turn, talk: talk, line: line, defaultPayload: defaultPayload,
    DIFFICULTY: T ? T.DIFFICULTY : {}, EVENTS: Object.keys(EVENT_ZH),
    /** 測試用：換掉 WOS（給 null 就還原），並清掉偵測結果與角色快取 */
    _use: function (fake) { injected = fake || null; ENV.mode = 'unknown'; ENV.offline = false; ENV.provider = ''; ENV.model = ''; detecting = null; castInfo.loaded = false; castInfo.list = []; castInfo.fallback = false; blobs = {}; return API; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGAI = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
