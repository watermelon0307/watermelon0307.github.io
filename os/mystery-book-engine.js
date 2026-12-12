/* 迷霧劇場 —— 書本格式劇本引擎（os/mystery-book-engine.js）
 *
 * 給「已授權改編」的實體推理遊戲用：原作是一疊照順序打開的紙本（角色劇本散頁、記憶折頁、階段信封、口供卡、圖片線索、拼圖、結局信封），
 * 不是「搜證點數＋投票」的劇本殺，所以另外有一個小引擎；畫面在 mystery-book-play.js。不碰畫面、不呼叫網路；瀏覽器是 window.MysBook，node 用 require。
 *
 *   劇本（format:'book'）：
 *     roles[]   角色（2 人本各拿一份劇本袋；hide:true＝這個角色有要隱瞞的身分，示範搭檔不會從他的劇本頁和記憶碎片摘句）
 *     docs{}    所有紙本：kind＝page 劇本頁／fold 記憶折頁／memory 記憶碎片／clue 圖片線索（可公開展示）／testimony 口供（npc）／
 *               letter 書信／photo 照片／record 文件／envelope 階段信封內頁／review 真相解析；role＝屬於誰（沒有＝共同）；
 *               img＝os/mystery/assets/<劇本 id>/<img>.webp；puzzle＝要先拼好才看得到；missing＝授權素材缺件
 *     steps[]   原作的閱讀順序：每一步 give{角色:[doc], all:[doc]} 發給誰、task 這一步要討論什麼、partner 示範搭檔的轉述台詞、
 *               if{choice} 只在某個抉擇之後出現；ph 對應迷霧劇場的階段名（入場、角色分配、閱讀、搜證、討論、答題、結局、復盤）
 *     npcs{}    可以「詢問」的人物：只依他已經被問到的口供原文回答
 *     choice    角色抉擇（例如愛德華要不要殺愛麗絲）；quiz 最後答題（例如《忘川》的「再續前緣」拼圖）；endings 依抉擇或答題對錯
 *   模式：duo＝你＋AI 搭檔（AI 只拿到自己那份）；one＝單人（原作單人規則：兩份都由你讀，順序不限）；watch＝觀劇（兩位都是 AI）
 *   AI 隔離：partnerPrompt 只放這個角色已經拿到的紙本＋共同資料＋對話；npcPrompt 只放這位 NPC 已經被問到的口供；
 *            結局、答案、真相解析（kind review）不會進任何提示詞。 */
(function (root) {
  'use strict';

  var MODES = ['duo', 'one', 'watch'];
  var KINDS = ['page', 'fold', 'memory', 'clue', 'testimony', 'letter', 'photo', 'record', 'envelope', 'review', 'puzzle'];
  var PROP = { page: 'script', fold: 'script', memory: 'photo', clue: 'photo', testimony: 'recorder', letter: 'script', photo: 'photo', record: 'drawer', envelope: 'drawer', review: 'script', puzzle: 'whiteboard' };

  function clip(s, n) { return Array.from(String(s == null ? '' : s).replace(/\r/g, '')).slice(0, n).join('').trim(); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return (p || 'b') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(st, k) { return (hash(st.id + ':' + (st.seed || 0) + ':' + k) % 10000) / 10000; }
  // 去掉原作的粗體記號（**字**）給 AI 與比對用
  function plain(t) { return String(t || '').replace(/\*\*/g, ''); }

  // ═════════════════════ 劇本格式 ═════════════════════
  // 內建授權劇本是信任的資料：深拷貝、補預設值，並補上大廳與建立包廂需要的相容欄位（players／acts／clues／flow…）
  function norm(s0) {
    var s = clone(s0 || {});
    var o = {
      format: 'book', id: String(s.id || 'book'), v: 1, code: clip(s.code, 8), room: clip(s.room, 20), theme: s.theme || 'manor',
      title: clip(s.title, 40) || '未命名', en: clip(s.en, 60), tagline: clip(s.tagline, 120), intro: clip(s.intro, 600),
      cats: arr(s.cats), tags: arr(s.tags), tier: s.tier || 'short', free: true, status: 'play', featured: false, tutorial: false,
      hans: !!s.hans, license: clip(s.license, 30) || '原作授權改編', author: clip(s.author, 40), origin: clip(s.origin, 80), credits: arr(s.credits),
      players: { min: Math.max(1, +((s.players || {}).min) || 2), max: Math.max(1, +((s.players || {}).max) || 2) },
      minutes: clip(s.minutes, 12), rating: clip(s.rating, 30) || '全年齡', warnings: arr(s.warnings).slice(0, 6), bg: arr(s.bg), rules: arr(s.rules),
      truth: { culprit: '', summary: '', why: '', irony: '' }, timeline: [], props: [], combos: [], questions: [], topics: [], horror: [], dmFaq: [],
      vote: { ask: '', keys: [], need: 1 }, mine: false, confirmed: true, source: clip(s.source || s.license || '原作授權改編', 60),
      roles: arr(s.roles).map(function (r) { return { id: r.id, name: r.name, title: r.title || '', age: r.age || '', color: r.color || '#C9A15A', public: r.public || '', img: r.img || '', hide: !!r.hide, core: true, persona: r.persona || '' }; }),
      areas: arr(s.areas).map(function (a, i) { return { id: a.id, name: a.name, act: 1, desc: a.desc || '' }; }),
      docs: s.docs || {}, npcs: s.npcs || {}, steps: arr(s.steps), choice: s.choice || null, quiz: s.quiz || null, review: s.review || {}, oneRule: s.oneRule || '',
      endings: arr(s.endings).map(function (e) { return { id: e.id, name: e.name, kind: e.kind || 'gray', when: e.when || {}, lines: arr(e.lines).slice(0, 12), quote: e.quote || '', after: e.after || '', doc: e.doc || '' }; })
    };
    if (o.players.max < o.players.min) o.players.max = o.players.min;
    // 結局放映的字幕：沒有另外寫的，就用結局那一頁的原文（去掉【】裡的流程指示）
    o.endings.forEach(function (e) { var d = e.doc && o.docs[e.doc]; if (!e.lines.length && d) e.lines = plain(d.text).split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l && l.charAt(0) !== '【'; }).slice(0, 12); });
    o.question = s.question || null; o.shareRule = clip(s.shareRule, 120); o.partnerFallback = arr(s.partnerFallback);
    if (!o.areas.length) o.areas = [{ id: 'main', name: o.room || '包廂', act: 1, desc: '' }];
    Object.keys(o.docs).forEach(function (k) { var d = o.docs[k]; d.id = k; if (KINDS.indexOf(d.kind) < 0) d.kind = 'record'; d.title = d.title || k; d.text = d.text || ''; });
    // 相容欄位：大廳的「線索 N 張」數的是共同與各角色拿得到的紙本（不含真相解析）
    o.clues = Object.keys(o.docs).filter(function (k) { return o.docs[k].kind !== 'review'; }).map(function (k) { var d = o.docs[k]; return { id: k, title: d.title, kind: d.kind === 'testimony' ? 'audio' : d.img ? 'photo' : 'doc', text: '', area: o.areas[0].id, act: 1 }; });
    o.acts = o.steps.filter(function (x) { return x.stage; }).length || 1;
    o.flow = {}; o.steps.forEach(function (x) { if (x.ph && !o.flow[x.ph]) o.flow[x.ph] = { say: arr(x.say) }; });
    o.flow.discuss1 = o.flow.discuss1 || { say: [], rounds: 1 }; o.flow.discuss1.rounds = 1;
    return o;
  }
  function validate(sc) {
    var P = [], ids = {}, rid = {};
    sc.roles.forEach(function (r) { rid[r.id] = 1; });
    Object.keys(sc.docs).forEach(function (k) { ids[k] = 1; var d = sc.docs[k]; if (d.role && !rid[d.role]) P.push({ lv: 'err', m: '紙本 ' + k + ' 的角色不存在' }); if (d.npc && !sc.npcs[d.npc]) P.push({ lv: 'err', m: '口供 ' + k + ' 的人物不存在' }); if (!d.text && !d.img && !d.missing) P.push({ lv: 'err', m: '紙本 ' + k + ' 沒有內容' }); });
    sc.steps.forEach(function (x, i) {
      if (!x.id) P.push({ lv: 'err', m: '第 ' + (i + 1) + ' 步沒有 id' });
      Object.keys(x.give || {}).forEach(function (r) { if (r !== 'all' && !rid[r]) P.push({ lv: 'err', m: x.id + '：發給不存在的角色 ' + r }); arr(x.give[r]).forEach(function (k) { if (!ids[k]) P.push({ lv: 'err', m: x.id + '：找不到紙本 ' + k }); }); });
      if (x.area && !sc.areas.some(function (a) { return a.id === x.area; })) P.push({ lv: 'err', m: x.id + '：找不到區域 ' + x.area });
    });
    Object.keys(sc.npcs).forEach(function (n) { arr(sc.npcs[n].docs).forEach(function (k) { if (!ids[k]) P.push({ lv: 'err', m: '人物 ' + n + '：找不到口供 ' + k }); }); });
    if (!sc.endings.length) P.push({ lv: 'err', m: '沒有結局' });
    sc.endings.forEach(function (e) { if (e.doc && !ids[e.doc]) P.push({ lv: 'err', m: '結局 ' + e.id + ' 找不到紙本 ' + e.doc }); });
    return P;
  }

  // ═════════════════════ 一局 ═════════════════════
  function docOf(sc, id) { return sc.docs[id] || null; }
  function roleOf(sc, id) { return sc.roles.filter(function (r) { return r.id === id; })[0] || null; }
  function endingOf(sc, id) { return sc.endings.filter(function (e) { return e.id === id; })[0] || null; }
  function stepsOf(st, sc) { return sc.steps.filter(function (x) { return !x.if || (x.if.choice && x.if.choice === st.choice); }); }
  function step(st, sc) { return stepsOf(st, sc)[st.step] || null; }
  function create(sc, opts) {
    opts = Object.assign({ mode: 'duo', scene: '25d', voice: false, sfx: true, autosave: true, diff: 'normal', seatsBy: {}, horror: { level: 0, jump: false }, whisper: false }, opts || {});
    if (MODES.indexOf(opts.mode) < 0) opts.mode = 'duo';
    if (opts.mode === 'one' && sc.players.min > 1) opts.mode = 'duo';
    var st = {
      v: 1, book: true, id: uid('b'), sid: sc.id, title: sc.title, mine: false, created: Date.now(), updated: Date.now(), seed: +opts.seed || 0,
      opts: opts, cast: sc.roles.map(function (r) { return r.id; }), me: null, phase: 'intro', act: 1, step: 0,
      know: {}, opened: {}, solved: {}, chat: [], npc: {}, said: {}, choice: '', forms: {}, pieces: {}, result: null, calls: 0, demo: true, aiErrs: 0,
      ended: false, area: sc.areas[0].id, log: [], found: {}, talk: null
    };
    st.cast.forEach(function (r) { st.know[r] = []; });
    if (opts.mode === 'watch' || opts.mode === 'one') st.me = null;
    enter(st, sc);
    return st;
  }
  function learn(st, r, k) { if (!st.know[r]) st.know[r] = []; if (st.know[r].indexOf(k) < 0) st.know[r].push(k); }
  function enter(st, sc) {
    var x = step(st, sc); if (!x) return;
    st.phase = x.ph || 'read1'; if (x.area) st.area = x.area; if (x.stage) st.act = x.stage;
    var g = x.give || {};
    st.cast.forEach(function (r) { arr(g[r]).concat(arr(g.all)).forEach(function (k) { learn(st, r, k); }); });
    arr(g.all).forEach(function (k) { st.found[k] = { pub: true }; });
    if (x.ph === 'ending' && !st.result) judge(st, sc);
    if (x.ph === 'review') st.ended = true;
    st.log.push({ k: 'step', id: x.id, at: Date.now() });
  }
  function setMe(st, sc, r) { if (st.opts.mode !== 'duo') { st.me = null; return true; } if (st.cast.indexOf(r) < 0) return false; st.me = r; return true; }
  // 能不能往下一步：角色分配要先選角色；抉擇要先選；答題要先交
  function blocked(st, sc) {
    var x = step(st, sc); if (!x) return '已經是最後一步';
    if (x.ph === 'cast' && st.opts.mode === 'duo' && !st.me) return '先選一個角色';
    if (x.choice && !st.choice) return '還沒有做出抉擇';
    if (x.form === 'pieces' && !st.result) return '還沒有完成答題';
    return '';
  }
  function next(st, sc) {
    if (blocked(st, sc)) return null;
    var L = stepsOf(st, sc); if (st.step >= L.length - 1) return null;
    st.step++; st.talk = null; enter(st, sc);
    return step(st, sc).id;
  }
  // 這一局的「你」看得到哪些紙本：雙人＝自己那份＋共同；單人與觀劇＝全部
  function viewer(st) { return st.opts.mode === 'duo' ? st.me : null; }
  function sees(st, sc, k) {
    var r = viewer(st); if (r) return (st.know[r] || []).indexOf(k) >= 0;
    return st.cast.some(function (c) { return (st.know[c] || []).indexOf(k) >= 0; });
  }
  function visibleDocs(st, sc) { var o = []; st.cast.forEach(function (c) { (st.know[c] || []).forEach(function (k) { if (o.indexOf(k) < 0 && sees(st, sc, k)) o.push(k); }); }); return o; }
  // 這一步發給「你」的紙本（照原作順序）
  function stepDocs(st, sc, x) {
    x = x || step(st, sc); if (!x) return [];
    var g = x.give || {}, r = viewer(st), L = [];
    (r ? [r] : st.cast).forEach(function (c) { arr(g[c]).forEach(function (k) { if (L.indexOf(k) < 0) L.push(k); }); });
    arr(g.all).forEach(function (k) { if (L.indexOf(k) < 0) L.push(k); });
    return L;
  }
  function isAI(st, r) { return st.cast.indexOf(r) >= 0 && (st.opts.mode === 'watch' || (st.opts.mode === 'duo' && r !== st.me)); }
  function aiSeats(st) { return st.cast.filter(function (r) { return isAI(st, r); }); }
  function partnerOf(st) { return st.opts.mode === 'duo' ? st.cast.filter(function (r) { return r !== st.me; })[0] : ''; }
  function solve(st, k) { st.solved[k] = true; }
  function open(st, k) { st.opened[k] = true; }

  // ═════════════════════ 抉擇、答題、結局 ═════════════════════
  function choose(st, sc, opt) { if (!sc.choice || st.choice) return false; if (!sc.choice.options.some(function (o) { return o.id === opt; })) return false; st.choice = opt; st.log.push({ k: 'choice', v: opt, at: Date.now() }); return true; }
  function normName(s) { return String(s || '').replace(/[\s·・,，。.]/g, ''); }
  function nums(s) { return (String(s || '').match(/\d+/g) || []).map(function (n) { return +n; }); }
  function sameDate(a, b) { var x = nums(a), y = nums(b); return x.length >= 3 && y.length >= 3 && x[0] === y[0] && x[1] === y[1] && x[2] === y[2]; }
  function fieldOk(q, f, v) { var a = q.answer[f]; if (a == null) return true; if (q.kinds && q.kinds[f] === 'date') return sameDate(v, a); return normName(v) === normName(a) || arr(q.alias && q.alias[f]).some(function (x) { return normName(v) === normName(x); }); }
  // 答題：pieces＝每個角色一塊（例如姓名、生日）；judge 列出要對的欄位
  function check(st, sc) {
    var Q = sc.quiz; if (!Q) return true;
    return Object.keys(Q.pieces).every(function (r) { var q = Q.pieces[r], a = st.pieces[r] || {}; return arr(Q.judge).every(function (f) { return !(f in q.answer) || fieldOk(q, f, a[f]); }); });
  }
  function judge(st, sc) {
    var ok = check(st, sc), e = sc.endings.filter(function (x) {
      var w = x.when || {};
      if (w.choice && w.choice !== st.choice) return false;
      if (typeof w.correct === 'boolean' && w.correct !== ok) return false;
      return true;
    })[0] || sc.endings[sc.endings.length - 1];
    st.result = { ending: e.id, correct: ok, choice: st.choice, at: Date.now() };
    return st.result;
  }
  function setPiece(st, r, v) { st.pieces[r] = Object.assign({}, st.pieces[r] || {}, v || {}); }

  // ═════════════════════ 示範（沒有 AI）：搭檔、NPC、答題 ═════════════════════
  function sentences(t) { return plain(t).replace(/([。！？!?」])(?![」”])/g, '$1\n').split(/\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return Array.from(x).length >= 6; }); }
  function grams(s) { var a = Array.from(normName(s)), o = {}; for (var i = 0; i < a.length - 1; i++) o[a[i] + a[i + 1]] = 1; return o; }
  function best(list, q, n) {
    var g = grams(q), sc = list.map(function (s, i) { var h = grams(s), k = 0; Object.keys(g).forEach(function (x) { if (h[x]) k++; }); return { s: s, k: k, i: i }; });
    var top = sc.filter(function (x) { return x.k > 0; }).sort(function (a, b) { return b.k - a.k || a.i - b.i; }).slice(0, n || 2);
    return top.sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.s; });
  }
  // 搭檔示範回答時能引用的紙本：要隱瞞身分的角色（hide）不從自己的劇本頁與記憶碎片摘句
  function shareable(st, sc, r) {
    var R = roleOf(sc, r) || {};
    return (st.know[r] || []).filter(function (k) { var d = sc.docs[k]; if (!d || d.kind === 'review') return false; if (R.hide && d.role === r && (d.kind === 'page' || d.kind === 'memory' || d.kind === 'fold')) return false; return true; });
  }
  function demoPartner(st, sc, r, kind, q) {
    var x = step(st, sc) || {}, P = x.partner || {};
    if (kind === 'step') { var L = P[r]; return arr(Array.isArray(L) ? L : L ? [L] : []); }
    if (kind === 'reply') {
      var pool = []; shareable(st, sc, r).forEach(function (k) { pool = pool.concat(sentences(sc.docs[k].text)); });
      var hit = best(pool, q, 2);
      if (hit.length) return [(sc.hans ? '我这边记得的是：' : '我這邊記得的是：') + hit.join('')];
      var fb = arr(sc.partnerFallback);
      return [fb.length ? fb[Math.floor(rnd(st, 'fb' + st.chat.length) * fb.length)] : '……'];
    }
    return [];
  }
  // 觀劇與搭檔的答題：普通以下照劇本答對；進階、專家依種子可能答錯
  function demoPiece(st, sc, r) {
    var q = sc.quiz && sc.quiz.pieces[r]; if (!q) return {};
    var miss = { easy: 0, normal: 0, hard: 0.3, expert: 0.5 }[st.opts.diff] || 0;
    var a = clone(q.answer);
    if (rnd(st, 'piece' + r) < miss && q.wrong) a = Object.assign(a, q.wrong);
    return a;
  }
  function demoChoice(st, sc) { var c = sc.choice; if (!c) return ''; var p = c.demo || {}, ids = c.options.map(function (o) { return o.id; }), x = rnd(st, 'choice'), acc = 0; for (var i = 0; i < ids.length; i++) { acc += p[ids[i]] != null ? p[ids[i]] : 1 / ids.length; if (x < acc) return ids[i]; } return ids[ids.length - 1]; }
  // NPC：只依「這個角色已經問到」的口供
  function npcDocs(st, sc, n, r) {
    var N = sc.npcs[n]; if (!N) return [];
    return arr(N.docs).filter(function (k) { return r ? (st.know[r] || []).indexOf(k) >= 0 : sees(st, sc, k); });
  }
  function demoNpc(st, sc, n, r, q) {
    var ds = npcDocs(st, sc, n, r); if (!ds.length) return '';
    if (!q) return ds.map(function (k) { return plain(sc.docs[k].text); }).join('\n\n');
    var pool = []; ds.forEach(function (k) { pool = pool.concat(sentences(sc.docs[k].text)); });
    var hit = best(pool, q, 2);
    return hit.length ? hit.join('') : plain(sc.docs[ds[ds.length - 1]].text);
  }

  // ═════════════════════ AI 提示（隔離） ═════════════════════
  function zh(sc, t, s) { return sc.hans ? s : t; }
  function docBlock(sc, k, n) { var d = sc.docs[k]; return '【' + d.title + '】\n' + clip(plain(d.text), n || 900); }
  function partnerSystem(st, sc, r, persona) {
    var R = roleOf(sc, r) || {}, H = sc.hans;
    return [
      zh(sc, '你在一場雙人實體推理遊戲的數位版裡，扮演玩家角色「', '你在一场双人实体推理游戏的数字版里，扮演玩家角色“') + R.name + zh(sc, '」', '”') + (R.title ? '（' + R.title + '）' : '') + '。',
      zh(sc, '你只知道下面給你的、你自己這一份資料；不知道對方的資料、不知道答案和結局。不要編造資料裡沒有的事實。', '你只知道下面给你的、你自己这一份资料；不知道对方的资料、不知道答案和结局。不要编造资料里没有的事实。'),
      sc.shareRule ? sc.shareRule : '',
      R.hide ? zh(sc, '你的角色有要隱瞞的事：照你的劇本決定說什麼、不說什麼。', '你的角色有要隐瞒的事：照你的剧本决定说什么、不说什么。') : '',
      persona ? zh(sc, '說話的語氣參考：', '说话的语气参考：') + clip(persona, 120) : '',
      zh(sc, '用第一人稱、口語，一次 1–3 句、80 字以內；只輸出台詞，不要旁白、不要引號、不要說自己是 AI。', '用第一人称、口语，一次 1–3 句、80 字以内；只输出台词，不要旁白、不要引号、不要说自己是 AI。') + (H ? '请用简体中文。' : '')
    ].filter(Boolean).join('\n');
  }
  function partnerPrompt(st, sc, r, kind, q) {
    var x = step(st, sc) || {}, mine = (st.know[r] || []).filter(function (k) { var d = sc.docs[k]; return d && d.kind !== 'review'; });
    var task = x.task ? (typeof x.task === 'string' ? x.task : x.task[r] || '') : '';
    var g = x.give || {}, now = arr(g[r]).concat(arr(g.all));
    var chat = st.chat.filter(function (c) { return c.who === r || c.who === 'me' || c.who === 'dm'; }).slice(-10).map(function (c) { return (c.who === r ? zh(sc, '你', '你') : c.who === 'dm' ? zh(sc, '主持', '主持') : zh(sc, '對方', '对方')) + '：' + c.text; });
    var ask = kind === 'step' ? zh(sc, '現在輪到你向對方轉述你這一步讀到的重點（用自己的話）。', '现在轮到你向对方转述你这一步读到的重点（用自己的话）。') :
      kind === 'choice' ? zh(sc, '你要做出抉擇。只回答選項代號：', '你要做出抉择。只回答选项代号：') + (sc.choice ? sc.choice.options.map(function (o) { return o.id + '＝' + o.label; }).join('；') : '') :
      kind === 'answer' ? zh(sc, '請回答這一題：', '请回答这一题：') + (q || '') : zh(sc, '對方問你：', '对方问你：') + (q || '');
    return [zh(sc, '目前進度：', '目前进度：') + (x.title || ''), task ? zh(sc, '這一步的任務：', '这一步的任务：') + task : '',
      zh(sc, '你手上的資料（這一步拿到的是全文，之前的只留開頭）：', '你手上的资料（这一步拿到的是全文，之前的只留开头）：') + '\n' + mine.map(function (k) { return docBlock(sc, k, now.indexOf(k) >= 0 ? 1800 : 260); }).join('\n\n'),
      chat.length ? zh(sc, '剛才的對話：', '刚才的对话：') + '\n' + chat.join('\n') : '', ask].filter(Boolean).join('\n\n');
  }
  function npcSystem(st, sc, n) {
    var N = sc.npcs[n] || {};
    return [zh(sc, '你扮演推理遊戲裡的人物「', '你扮演推理游戏里的人物“') + N.name + zh(sc, '」', '”') + '。',
      zh(sc, '你只能根據下面的「口供原文」回答：原文有的才說，原文沒有的就說不知道或不肯說；不要補充新事實、不要推理、不要透露原文以外的任何線索。', '你只能根据下面的“口供原文”回答：原文有的才说，原文没有的就说不知道或不肯说；不要补充新事实、不要推理、不要透露原文以外的任何线索。'),
      N.voice ? zh(sc, '語氣：', '语气：') + N.voice : '',
      zh(sc, '一次 1–3 句、100 字以內，保持原文的口吻；只輸出台詞。', '一次 1–3 句、100 字以内，保持原文的口吻；只输出台词。') + (sc.hans ? '请用简体中文。' : '')].filter(Boolean).join('\n');
  }
  function npcPrompt(st, sc, n, r, q, hist) {
    var ds = npcDocs(st, sc, n, r);
    return [zh(sc, '口供原文：', '口供原文：') + '\n' + ds.map(function (k) { return docBlock(sc, k, 1400); }).join('\n\n'),
      arr(hist).slice(-6).map(function (h) { return zh(sc, '問：', '问：') + h.q + '\n' + zh(sc, '答：', '答：') + h.a; }).join('\n'),
      zh(sc, '現在被問：', '现在被问：') + clip(q, 120)].filter(Boolean).join('\n\n');
  }
  // AI 回覆整理：去掉引號、旁白、跳出角色的話
  function clean(t, n) {
    var s = String(t || '').replace(/^[\s「『“"]+|[\s」』”"]+$/g, '').replace(/（[^）]{0,30}）/g, '').replace(/\n{2,}/g, '\n').trim();
    if (!s || /作為(一個)?AI|作为(一个)?AI|語言模型|语言模型|I'm an AI|as an AI/i.test(s)) return '';
    return clip(s, n || 160);
  }
  function parseChoice(sc, t) { var s = String(t || ''); var hit = (sc.choice ? sc.choice.options : []).filter(function (o) { return s.indexOf(o.id) >= 0 || (o.key && s.indexOf(o.key) >= 0); }); return hit.length === 1 ? hit[0].id : ''; }
  function estimate(sc, d) {
    var mode = d.mode === 'watch' ? 'watch' : d.mode === 'one' ? 'one' : 'duo';
    var talk = sc.steps.filter(function (x) { return x.partner; }).length;
    var npc = Object.keys(sc.npcs).length;
    if (mode === 'one') return { base: 0, max: npc * 2, ai: 0 };
    var base = (mode === 'watch' ? 2 : 1) * talk;
    return { base: base, max: base + talk * 2 + npc * 3, ai: mode === 'watch' ? 2 : 1 };
  }

  var API = {
    MODES: MODES, KINDS: KINDS, PROP: PROP,
    norm: norm, validate: validate, docOf: docOf, roleOf: roleOf, endingOf: endingOf, stepsOf: stepsOf, step: step,
    create: create, setMe: setMe, next: next, blocked: blocked, enter: enter, learn: learn, viewer: viewer, sees: sees, visibleDocs: visibleDocs, stepDocs: stepDocs,
    isAI: isAI, aiSeats: aiSeats, partnerOf: partnerOf, solve: solve, open: open,
    choose: choose, check: check, judge: judge, setPiece: setPiece, fieldOk: fieldOk,
    demoPartner: demoPartner, demoPiece: demoPiece, demoChoice: demoChoice, npcDocs: npcDocs, demoNpc: demoNpc, shareable: shareable,
    partnerSystem: partnerSystem, partnerPrompt: partnerPrompt, npcSystem: npcSystem, npcPrompt: npcPrompt, clean: clean, parseChoice: parseChoice, estimate: estimate,
    plain: plain, sentences: sentences
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.MysBook = API;
})(typeof window !== 'undefined' ? window : this);
