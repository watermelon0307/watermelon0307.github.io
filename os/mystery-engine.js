/* 迷霧劇場 WARMTH MYSTERY THEATRE —— 流程引擎（os/mystery-engine.js）
 *
 * 不碰畫面、不呼叫網路；瀏覽器是 window.MysEngine，node 用 require（tools/mystery-test/run.js）。
 *
 *   劇本格式：norm(script) 把內建或工作室導入的劇本整理成同一個樣子；validate(script) 列出問題；spoilers(script) 防劇透檢查。
 *   流程（狀態機）：入場 intro → 角色分配 cast → 閱讀劇本 read1 → 自我介紹 talk → 第一輪搜證 search1 → 集中討論 discuss1
 *                    → 第二幕 act2 → 自由調查與私聊 search2 → 最終推理與投票 vote → 結局放映 ending → 復盤 review
 *                  劇本只有一幕（沒有 act2 的 flow）時，跳過 act2 與 search2。
 *   線索：每張線索卡只有一張——誰搜到就在誰手上；公開了大家都知道，私聊交換只有兩個人知道。
 *         解鎖條件：act（第幾幕）、needs（要先知道哪些線索）、open（從另一張卡打開，例如拆信封）、code（密碼）、puzzle（拼圖，要還原才看得到內容）。
 *   投票：每個人投一位兇手＋最多三項證據＋個人任務答案；得票最多（唯一）的人被指認，平票＝沒有人被指認。
 *   結局：endings 依序比對 when { vote:'culprit'|'wrong'|'tie', evidence:true|false, found:[線索] }，第一個符合的就是結局。
 *   存檔：localStorage「warmth.mystery.games」（清單）＋「warmth.mystery.game.<id>」（整局）。
 *   書本格式（format:'book'，已授權改編的實體推理遊戲）：norm 交給 mystery-book-engine.js（MysBook），流程不走這裡的狀態機。 */
(function (root) {
  'use strict';

  var ORDER = ['intro', 'cast', 'read1', 'talk', 'search1', 'discuss1', 'act2', 'search2', 'vote', 'ending', 'review'];
  var PH = {
    intro: { zh: '入場', en: 'PROLOGUE' },
    cast: { zh: '角色分配', en: 'CASTING' },
    read1: { zh: '閱讀劇本', en: 'SCRIPT' },
    talk: { zh: '自我介紹', en: 'INTRODUCTION' },
    search1: { zh: '第一輪搜證', en: 'INVESTIGATION I' },
    discuss1: { zh: '集中討論', en: 'DISCUSSION' },
    act2: { zh: '第二幕', en: 'ACT II' },
    search2: { zh: '自由調查與私聊', en: 'INVESTIGATION II' },
    vote: { zh: '最終推理與投票', en: 'THE VERDICT' },
    ending: { zh: '結局放映', en: 'ENDING' },
    review: { zh: '復盤', en: 'REVIEW' },
    // 書本格式（已授權改編的實體推理遊戲，見 mystery-book-engine.js）另外用到的階段名
    quiz: { zh: '解謎與答題', en: 'THE QUESTION' },
    choice: { zh: '抉擇', en: 'THE CHOICE' }
  };
  var KINDS = ['chair', 'script', 'photo', 'phone', 'drawer', 'computer', 'recorder', 'door', 'whiteboard', 'ballot', 'item'];
  var THEMES = ['hospital', 'manor', 'rabbit', 'train', 'neon', 'school', 'snow', 'river'];
  var PERSONAS = ['calm', 'intuition', 'chatty', 'quiet', 'rash', 'evidence'];
  var DEFAULT_SAY = {
    intro: ['歡迎來到迷霧劇場。我是今晚的主持人。', '請先確認內容提醒；覺得不舒服可以隨時退出，進度會自動保存。'],
    cast: ['請選擇你要扮演的角色。'],
    read1: ['請閱讀你的角色本。秘密只有你自己知道。'],
    talk: ['請依序自我介紹。'],
    search1: ['第一輪搜證開始。'],
    discuss1: ['搜證結束，請輪流發言。'],
    act2: ['第二幕開始。新的區域打開了。'],
    search2: ['自由調查開始。也可以找其他人私聊。'],
    vote: ['請做最後陳述，然後投票。'],
    ending: ['結局放映開始。'],
    review: ['我們來復盤今晚的故事。']
  };

  // ───────── 小工具 ─────────
  function clip(s, n) { return Array.from(String(s == null ? '' : s).replace(/\r/g, '')).slice(0, n).join('').trim(); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function uniq(a) { var o = {}, r = []; a.forEach(function (x) { if (!o[x]) { o[x] = 1; r.push(x); } }); return r; }
  function uid(p) { return (p || 'g') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function slug(s, d) { var t = String(s || '').toLowerCase().replace(/[^a-z0-9_-]/g, ''); return t || d; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ═════════════════════ 劇本格式 ═════════════════════
  // 內建與工作室導入的劇本都過一次：只留認得的欄位、截長度、補預設值、id 對得上
  function book() { if (root.MysBook) return root.MysBook; try { return typeof require === 'function' ? require('./mystery-book-engine.js') : null; } catch (e) { return null; } }
  function norm(s0) {
    var s = s0 && typeof s0 === 'object' ? s0 : {};
    if (s.format === 'book' && !s.mine && book()) return book().norm(s);
    var o = {
      id: slug(s.id, 'my' + Date.now().toString(36)), v: 1, code: clip(s.code, 8), room: clip(s.room, 20), theme: THEMES.indexOf(s.theme) >= 0 ? s.theme : 'manor',
      title: clip(s.title, 40) || '未命名的劇本', en: clip(s.en, 60), tagline: clip(s.tagline, 80), intro: clip(s.intro, 600),
      cats: arr(s.cats).filter(function (c) { return /^(mystery|horror|fun|emotion)$/.test(c); }), tags: arr(s.tags).map(function (t) { return clip(t, 12); }).filter(Boolean).slice(0, 8),
      tier: s.tier || 'starter', free: s.free !== false, status: s.status === 'soon' ? 'soon' : 'play', featured: !!s.featured, tutorial: !!s.tutorial,
      players: { min: Math.max(2, Math.min(8, +((s.players || {}).min) || 4)), max: Math.max(2, Math.min(8, +((s.players || {}).max) || 4)) },
      minutes: clip(s.minutes, 12), rating: clip(s.rating, 30) || '全年齡', warnings: arr(s.warnings).map(function (w) { return clip(w, 60); }).filter(Boolean).slice(0, 6),
      bg: (Array.isArray(s.bg) ? s.bg : String(s.bg || '').split(/\n+/)).map(function (x) { return clip(x, 300); }).filter(Boolean).slice(0, 12),
      rules: arr(s.rules).map(function (x) { return clip(x, 160); }).filter(Boolean).slice(0, 10),
      truth: { culprit: '', summary: clip((s.truth || {}).summary, 800), why: clip((s.truth || {}).why, 800), irony: clip((s.truth || {}).irony, 600) },
      timeline: arr(s.timeline).map(function (x) { x = x || {}; return { t: clip(x.t, 20), e: clip(x.e, 300) }; }).filter(function (x) { return x.e; }).slice(0, 40),
      roles: [], areas: [], props: [], clues: [], combos: [], questions: [], topics: [], flow: {}, endings: [], horror: [], dmFaq: [],
      vote: { ask: clip((s.vote || {}).ask, 60) || '誰是兇手？', keys: [], need: Math.max(1, Math.min(3, +((s.vote || {}).need) || 2)) },
      mine: !!s.mine, confirmed: !!s.confirmed, source: clip(s.source, 60)
    };
    if (o.players.max < o.players.min) o.players.max = o.players.min;
    // 角色
    var rid = {};
    o.roles = arr(s.roles).slice(0, 8).map(function (r, i) {
      r = r || {};
      var id = slug(r.id, 'r' + (i + 1)); while (rid[id]) id += 'x'; rid[id] = 1;
      var ln = r.lines || {};
      return {
        id: id, name: clip(r.name, 16) || ('角色' + (i + 1)), age: clip(r.age, 8), title: clip(r.title, 20), color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : ['#E7A3B5', '#B7A2E0', '#8DB4A6', '#D8B46C', '#8FB0C9', '#E0A6A0', '#A7C79A', '#C9B48A'][i % 8],
        core: r.core !== false, persona: PERSONAS.indexOf(r.persona) >= 0 ? r.persona : PERSONAS[i % PERSONAS.length], culprit: !!r.culprit,
        public: clip(r.public, 400), claims: clip(r.claims, 300), secret: clip(r.secret, 2400), memory1: clip(r.memory1, 800), memory2: clip(r.memory2, 800),
        missions: arr(r.missions).slice(0, 4).map(function (m, j) {
          m = m || {}; var c = m.check || {};
          return { id: slug(m.id, 'm' + (j + 1)), text: clip(m.text, 120), check: { type: /^(answer|voteCulprit|notVoted|hideUntil|found|publicOrEvidence|none)$/.test(c.type) ? c.type : 'none', q: clip(c.q, 80), options: arr(c.options).map(function (x) { return clip(x, 30); }).slice(0, 5), answer: +c.answer || 0, clue: clip(c.clue, 12), act: +c.act || 2, any: arr(c.any).map(function (x) { return clip(x, 12); }) } };
        }).filter(function (m) { return m.text; }),
        lines: { intro: clip(ln.intro, 200) || clip(r.claims, 200) || ('我是' + (clip(r.name, 16) || '這個角色') + '。'), d1: arr(ln.d1).map(function (x) { return clip(x, 160); }).filter(Boolean).slice(0, 5), d2: arr(ln.d2).map(function (x) { return clip(x, 160); }).filter(Boolean).slice(0, 5), final: arr(ln.final).map(function (x) { return clip(x, 160); }).filter(Boolean).slice(0, 4) },
        whisper: arr(r.whisper).slice(0, 12).map(function (w) { w = w || {}; return { k: arr(w.k).map(function (x) { return clip(x, 12); }).filter(Boolean).slice(0, 8), a: clip(w.a, 200), act: +w.act || 0, needs: clip(w.needs, 12), give: clip(w.give, 12) }; }).filter(function (w) { return w.k.length && w.a; }),
        whisperDefault: arr(r.whisperDefault).map(function (x) { return clip(x, 100); }).filter(Boolean).slice(0, 4),
        epilogue: { done: clip((r.epilogue || {}).done, 300), fail: clip((r.epilogue || {}).fail, 300) }
      };
    });
    var cul = o.roles.filter(function (r) { return r.culprit; });
    if (cul.length !== 1) { o.roles.forEach(function (r) { r.culprit = false; }); var want = (s.truth || {}).culprit; var hit = o.roles.filter(function (r) { return r.id === want; })[0] || (cul[0]); if (hit) hit.culprit = true; }
    o.truth.culprit = (o.roles.filter(function (r) { return r.culprit; })[0] || {}).id || '';
    // 區域
    var aid = {};
    o.areas = arr(s.areas).slice(0, 10).map(function (a, i) { a = a || {}; var id = slug(a.id, 'a' + (i + 1)); while (aid[id]) id += 'x'; aid[id] = 1; return { id: id, name: clip(a.name, 24) || ('區域' + (i + 1)), act: i === 0 ? 1 : Math.max(1, Math.min(2, +a.act || 1)), desc: clip(a.desc, 200) }; });
    if (!o.areas.length) { o.areas = [{ id: 'main', name: '主包廂', act: 1, desc: '' }]; aid.main = 1; }
    // 線索
    var cid = {};
    o.clues = arr(s.clues).slice(0, 60).map(function (c, i) {
      c = c || {};
      var id = clip(c.id, 12).replace(/[^A-Za-z0-9_-]/g, '') || ('C' + (i < 9 ? '0' : '') + (i + 1)); while (cid[id]) id += 'x'; cid[id] = 1;
      var pts = {}; Object.keys(c.points || {}).forEach(function (k) { if (rid[k]) pts[k] = Math.max(-20, Math.min(20, +c.points[k] || 0)); });
      var out = { id: id, title: clip(c.title, 30) || ('線索 ' + (i + 1)), area: aid[c.area] ? c.area : o.areas[0].id, act: Math.max(1, Math.min(2, +c.act || 1)), vis: c.vis === 'public' ? 'public' : 'private',
        kind: /^(doc|item|photo|audio)$/.test(c.kind) ? c.kind : 'item', text: clip(c.text, 800), time: clip(c.time, 20), event: clip(c.event, 80), key: !!c.key, start: !!c.start, points: pts, hint: clip(c.hint, 12), reveals: clip(c.reveals, 20) };
      if (c.needs) out.needs = arr(c.needs).map(function (x) { return clip(x, 12); });
      if (c.open && c.open.from) out.open = { from: clip(c.open.from, 12), label: clip(c.open.label, 12) || '打開' };
      if (c.code) { out.code = String(c.code).replace(/\D/g, '').slice(0, 6); out.lock = clip(c.lock, 30) || '密碼鎖'; if (!out.code) delete out.code; }
      if (c.puzzle && c.puzzle.kind === 'jigsaw') out.puzzle = { kind: 'jigsaw', n: Math.max(2, Math.min(4, +c.puzzle.n || 3)), art: /^(photo|news)$/.test(c.puzzle.art) ? c.puzzle.art : 'photo' };
      if (c.audio && Array.isArray(c.audio.lines)) out.audio = { bg: clip(c.audio.bg, 60), lines: c.audio.lines.slice(0, 12).map(function (l) { l = l || {}; return { who: clip(l.who, 16), v: l.v === 'f' ? 'f' : 'm', text: clip(l.text, 160) }; }).filter(function (l) { return l.text; }) };
      if (out.audio && !out.audio.lines.length) delete out.audio;
      if (out.kind === 'audio' && !out.audio) out.kind = 'doc';
      return out;
    });
    // 道具
    var pid = {};
    o.props = arr(s.props).slice(0, 60).map(function (p, i) {
      p = p || {};
      var id = slug(p.id, 'p' + (i + 1)); while (pid[id]) id += 'x'; pid[id] = 1;
      return { id: id, area: aid[p.area] ? p.area : o.areas[0].id, kind: KINDS.indexOf(p.kind) >= 0 ? p.kind : 'item', label: clip(p.label, 20) || ('道具' + (i + 1)), clues: arr(p.clues).filter(function (x) { return cid[x]; }) };
    });
    // 沒有放在任何道具上的線索（也不是開場公開、也不是從別張卡打開的）：自動放一個「調查」道具在它的區域
    o.clues.forEach(function (c) {
      if (c.start || c.open) return;
      if (o.props.some(function (p) { return p.clues.indexOf(c.id) >= 0; })) return;
      var p = o.props.filter(function (x) { return x.area === c.area && x.id === 'auto_' + c.area; })[0];
      if (!p) { p = { id: 'auto_' + c.area, area: c.area, kind: 'item', label: '仔細調查', clues: [] }; o.props.push(p); }
      p.clues.push(c.id);
    });
    o.clues.forEach(function (c) { var p = o.props.filter(function (x) { return x.clues.indexOf(c.id) >= 0; })[0]; c.prop = p ? p.id : ''; if (p) c.area = p.area; });
    o.combos = arr(s.combos).slice(0, 20).map(function (x) { x = x || {}; var add = {}; Object.keys(x.add || {}).forEach(function (k) { if (rid[k]) add[k] = Math.max(-20, Math.min(20, +x.add[k] || 0)); }); return { need: arr(x.need).filter(function (k) { return cid[k]; }), add: add, say: clip(x.say, 160) }; }).filter(function (x) { return x.need.length >= 2; });
    o.questions = arr(s.questions).slice(0, 12).map(function (q, i) { q = q || {}; return { id: slug(q.id, 'q' + (i + 1)), q: clip(q.q, 60), by: arr(q.by).filter(function (k) { return cid[k]; }) }; }).filter(function (q) { return q.q; });
    o.topics = arr(s.topics).map(function (t) { return clip(t, 30); }).filter(Boolean).slice(0, 6);
    if (!o.topics.length) o.topics = ['你那段時間在哪裡？', '你有什麼想說的嗎？', '交換情報吧'];
    // 主持詞
    var fl = s.flow || {};
    ORDER.forEach(function (k) {
      var f = fl[k] || {}, say = (Array.isArray(f.say) ? f.say : String(f.say || '').split(/\n+/)).map(function (x) { return clip(x, 300); }).filter(Boolean).slice(0, 12);
      if (k === 'act2' || k === 'search2') { if (!fl.act2 && !o.areas.some(function (a) { return a.act === 2; }) && !o.clues.some(function (c) { return c.act === 2; })) return; }
      var g = { say: say.length ? say : DEFAULT_SAY[k].slice() };
      if (k === 'search1' || k === 'search2') g.points = Math.max(1, Math.min(6, +f.points || 3));
      if (k === 'discuss1') g.rounds = Math.max(1, Math.min(3, +f.rounds || 2));
      if (k === 'act2') { g.unlock = arr(f.unlock).filter(function (a) { return aid[a]; }); if (!g.unlock.length) g.unlock = o.areas.filter(function (a) { return a.act === 2; }).map(function (a) { return a.id; }); g.fx = clip(f.fx, 10) || 'shift'; g.short = !!f.short; }
      o.flow[k] = g;
    });
    var vk = arr((s.vote || {}).keys).filter(function (k) { return cid[k]; });
    o.vote.keys = vk.length ? vk : o.clues.filter(function (c) { return c.key; }).map(function (c) { return c.id; });
    if (!o.vote.keys.length) o.vote.keys = o.clues.filter(function (c) { return o.truth.culprit && (c.points[o.truth.culprit] || 0) > 0; }).map(function (c) { return c.id; });
    o.vote.need = Math.min(o.vote.need, Math.max(1, o.vote.keys.length));
    o.endings = arr(s.endings).slice(0, 8).map(function (e, i) {
      e = e || {}; var w = e.when || {};
      var when = { vote: /^(culprit|wrong|tie|any)$/.test(w.vote) ? w.vote : 'any' };
      if (typeof w.evidence === 'boolean') when.evidence = w.evidence;
      if (Array.isArray(w.found)) when.found = w.found.filter(function (k) { return cid[k]; });
      return { id: slug(e.id, 'e' + (i + 1)), name: clip(e.name, 20) || ('結局 ' + (i + 1)), kind: /^(true|good|gray|bad|draw)$/.test(e.kind) ? e.kind : 'gray', when: when,
        lines: (Array.isArray(e.lines) ? e.lines : String(e.lines || '').split(/\n+/)).map(function (x) { return clip(x, 120); }).filter(Boolean).slice(0, 10), quote: clip(e.quote, 40), after: clip(e.after, 300) };
    });
    // 結局至少要涵蓋：指認正確／指認錯誤／平票
    if (!o.endings.some(function (e) { return e.when.vote === 'culprit' || e.when.vote === 'any'; })) o.endings.push({ id: 'auto_right', name: '真相大白', kind: 'good', when: { vote: 'culprit' }, lines: ['你們指認了真兇。'], quote: '真相大白。', after: '' });
    if (!o.endings.some(function (e) { return e.when.vote === 'wrong' || e.when.vote === 'any'; })) o.endings.push({ id: 'auto_wrong', name: '錯誤的指認', kind: 'bad', when: { vote: 'wrong' }, lines: ['你們指向了錯誤的人。'], quote: '真兇還在人群裡。', after: '' });
    if (!o.endings.some(function (e) { return e.when.vote === 'tie' || e.when.vote === 'any'; })) o.endings.push({ id: 'auto_tie', name: '沒有答案', kind: 'draw', when: { vote: 'tie' }, lines: ['票數打平，沒有人被指認。'], quote: '真相留在霧裡。', after: '' });
    o.horror = arr(s.horror).slice(0, 12).map(function (h) { h = h || {}; return { at: clip(h.at, 30), fx: /^(memory|loop|reveal|shift|meta|ending|jump)$/.test(h.fx) ? h.fx : 'shift', level: Math.max(0, Math.min(3, +h.level || 0)), text: clip(h.text, 120), once: !!h.once, mood: /^(calm|tense|storm|alarm|blackout|dawn|cold|broadcast)$/.test(h.mood) ? h.mood : '' }; }).filter(function (h) { return h.at; });
    o.dmFaq = arr(s.dmFaq).slice(0, 12).map(function (f) { f = f || {}; return { k: arr(f.k).map(function (x) { return clip(x, 10); }).filter(Boolean), a: clip(f.a, 200) }; }).filter(function (f) { return f.k.length && f.a; });
    o.acts = o.flow.act2 ? 2 : 1;
    return o;
  }

  // 工作室確認畫面用：列出問題（err＝不能玩；warn＝可以玩但建議修）
  function validate(s) {
    var P = [];
    function err(m) { P.push({ lv: 'err', m: m }); }
    function warn(m) { P.push({ lv: 'warn', m: m }); }
    if (!s.title || s.title === '未命名的劇本') warn('還沒有劇本名稱');
    if (s.roles.length < 2) err('至少要 2 個角色');
    if (s.roles.filter(function (r) { return r.culprit; }).length !== 1) err('要指定剛好一位真兇');
    if (s.players.max > s.roles.length) warn('人數上限（' + s.players.max + '）比角色數（' + s.roles.length + '）多，會自動改成 ' + s.roles.length);
    s.roles.forEach(function (r) {
      if (!r.public) warn('「' + r.name + '」沒有公開身分');
      if (!r.secret) warn('「' + r.name + '」沒有秘密');
      if (!r.memory1) warn('「' + r.name + '」沒有第一幕記憶');
      if (!r.missions.length) warn('「' + r.name + '」沒有個人任務');
    });
    if (s.clues.length < 4) warn('線索太少（建議至少 8 張）');
    if (!s.clues.some(function (c) { return s.truth.culprit && (c.points[s.truth.culprit] || 0) > 0; })) warn('沒有任何線索指向真兇（AI 玩家會很難推理）');
    if (!s.vote.keys.length) warn('沒有標記關鍵證據');
    if (!s.truth.summary) warn('沒有寫真相（復盤會是空的）');
    s.clues.forEach(function (c) { if (!c.text) warn('線索「' + c.title + '」沒有內容'); if (c.open && !s.clues.some(function (x) { return x.id === c.open.from; })) err('線索「' + c.title + '」要從不存在的線索打開'); });
    return P;
  }

  // 防劇透檢查：每個角色本裡有沒有別人的秘密、或真相的句子
  function frags(t) { return String(t || '').split(/[，。、！？；：「」『』（）\n,.!?;:()\s]+/).map(function (x) { return x.trim(); }).filter(function (x) { return Array.from(x).length >= 8; }); }
  function spoilers(s) {
    var out = [], cul = s.roles.filter(function (r) { return r.culprit; })[0];
    var truthFr = frags([s.truth.summary, s.truth.why, s.truth.irony].join('\n'));
    s.roles.forEach(function (r) {
      var mine = [r.public, r.claims, r.secret, r.memory1, r.memory2, r.lines.intro].concat(r.lines.d1, r.lines.d2, r.lines.final, r.whisper.map(function (w) { return w.a; }), r.missions.map(function (m) { return m.text; })).join('\n');
      var visible = [r.public, r.claims, r.lines.intro].concat(r.lines.d1, r.lines.d2, r.lines.final).join('\n');   // 會說出口的台詞
      s.roles.forEach(function (o) {
        if (o.id === r.id) return;
        frags(o.secret).forEach(function (f) { if (mine.indexOf(f) >= 0) out.push({ role: r.id, kind: 'secret', of: o.id, m: '「' + r.name + '」的角色本裡出現了「' + o.name + '」秘密中的句子：「' + f + '」' }); });
      });
      if (!r.culprit) {
        truthFr.forEach(function (f) { if (mine.indexOf(f) >= 0) out.push({ role: r.id, kind: 'truth', m: '「' + r.name + '」的角色本裡出現了真相的句子：「' + f + '」' }); });
        if (cul && new RegExp('(' + cul.name + ')\\s*(就)?是(真)?兇手|兇手(就)?是\\s*' + cul.name).test(mine)) out.push({ role: r.id, kind: 'truth', m: '「' + r.name + '」的角色本直接寫出了兇手是「' + cul.name + '」' });
        if (/你是(真)?兇手|你就是兇手/.test(r.secret)) out.push({ role: r.id, kind: 'truth', m: '「' + r.name + '」不是真兇，角色本卻寫著「你是兇手」' });
      } else if (/(我|顧)?是兇手|是我(殺|推)/.test(visible)) out.push({ role: r.id, kind: 'self', m: '真兇「' + r.name + '」的公開台詞裡承認了自己是兇手' });
    });
    var seen = {};
    return out.filter(function (x) { var k = x.role + x.m; if (seen[k]) return false; seen[k] = 1; return true; });
  }

  // ═════════════════════ 一局 ═════════════════════
  function phases(sc) { return ORDER.filter(function (k) { return !!sc.flow[k]; }); }
  function roleOf(sc, id) { return sc.roles.filter(function (r) { return r.id === id; })[0] || null; }
  function clueOf(sc, id) { return sc.clues.filter(function (c) { return c.id === id; })[0] || null; }
  function propOf(sc, id) { return sc.props.filter(function (p) { return p.id === id; })[0] || null; }
  function areaOf(sc, id) { return sc.areas.filter(function (a) { return a.id === id; })[0] || null; }
  function culprit(sc) { return (sc.roles.filter(function (r) { return r.culprit; })[0] || {}).id || ''; }

  // 人數 n 時上場的角色：核心角色一定上場，其餘依序補到 n
  function castFor(sc, n) {
    n = Math.max(sc.players.min, Math.min(sc.players.max, sc.roles.length, +n || sc.players.max));
    var core = sc.roles.filter(function (r) { return r.core || r.culprit; }).map(function (r) { return r.id; });
    var rest = sc.roles.filter(function (r) { return core.indexOf(r.id) < 0; }).map(function (r) { return r.id; });
    return core.concat(rest).slice(0, Math.max(n, core.length));
  }

  // opts：{ mode:'solo'|'watch', n, scene:'3d'|'25d'|'text', voice, sfx, whisper, autosave, diff:'easy'|'normal'|'hard'|'expert', horror:{level,jump}, seatsBy:{ roleId:{ id,name,avatar,persona } } }
  function create(sc, opts) {
    opts = Object.assign({ mode: 'solo', scene: '25d', voice: false, sfx: true, whisper: true, autosave: true, diff: 'normal', horror: { level: 1, jump: false }, seatsBy: {} }, opts || {});
    var cast = castFor(sc, opts.n);
    var st = {
      v: 1, id: uid('m'), sid: sc.id, title: sc.title, mine: !!sc.mine, created: Date.now(), updated: Date.now(),
      opts: opts, cast: cast, me: null, phase: 'intro', act: 1, step: 0,
      log: [], found: {}, know: {}, searched: {}, points: {}, notes: {}, memo: '', solved: {}, horrorDone: {},
      board: { nodes: [], links: [], tl: [], sus: {}, hyp: [] },
      ai: {}, talk: null, votes: {}, result: null, calls: 0, demo: true, aiErrs: 0, ended: false, area: sc.areas[0].id, hints: 0
    };
    cast.forEach(function (r) { st.know[r] = []; st.points[r] = 0; });
    sc.clues.forEach(function (c) { if (c.start) { st.found[c.id] = { by: 'dm', at: 0, act: 1, ph: 'intro', pub: true, pubAct: 1 }; cast.forEach(function (r) { st.know[r].push(c.id); }); } });
    log(st, 'sys', '', '包廂開啟：《' + sc.title + '》');
    return st;
  }
  function log(st, k, who, text, extra) { var e = Object.assign({ k: k, who: who || '', text: String(text || ''), ph: st.phase, act: st.act, at: Date.now() }, extra || {}); st.log.push(e); if (st.log.length > 600) st.log.splice(1, st.log.length - 600); return e; }
  function isAI(st, roleId) { return st.cast.indexOf(roleId) >= 0 && (st.opts.mode === 'watch' || roleId !== st.me); }
  function aiSeats(st) { return st.cast.filter(function (r) { return isAI(st, r); }); }

  function setMe(st, sc, roleId) { if (st.opts.mode === 'watch') { st.me = null; return true; } if (st.cast.indexOf(roleId) < 0) return false; st.me = roleId; return true; }

  // 下一個階段；回傳新階段 id（已經是最後就回 null）
  function next(st, sc) {
    var L = phases(sc), i = L.indexOf(st.phase);
    if (i < 0 || i >= L.length - 1) return null;
    if (st.phase === 'cast' && st.opts.mode !== 'watch' && !st.me) return null;
    st.phase = L[i + 1]; st.step = 0; st.talk = null;
    enter(st, sc);
    return st.phase;
  }
  function enter(st, sc) {
    var f = sc.flow[st.phase] || {};
    if (st.phase === 'search1' || st.phase === 'search2') st.cast.forEach(function (r) { st.points[r] = f.points || 3; });
    else st.cast.forEach(function (r) { st.points[r] = 0; });
    if (st.phase === 'act2') st.act = 2;
    if (st.phase === 'ending' && !st.result) judge(st, sc);
    if (st.phase === 'review') st.ended = true;
    log(st, 'phase', '', PH[st.phase].zh);
  }

  // ───────── 區域與道具 ─────────
  function areaOpen(st, sc, areaId) { var a = areaOf(sc, areaId); if (!a) return false; if (a.act <= st.act) return true; return false; }
  function knows(st, roleId, clueId) { return !!(st.know[roleId] && st.know[roleId].indexOf(clueId) >= 0); }
  function isPublic(st, clueId) { return !!(st.found[clueId] && st.found[clueId].pub); }
  function learn(st, roleId, clueId) { if (!st.know[roleId]) st.know[roleId] = []; if (st.know[roleId].indexOf(clueId) < 0) { st.know[roleId].push(clueId); return true; } return false; }
  function needsOk(st, roleId, c) { return !c.needs || c.needs.every(function (k) { return knows(st, roleId, k) || isPublic(st, k); }); }
  // 道具上下一張搜得到的線索；locked＝還有東西但現在拿不到
  function peek(st, sc, roleId, propId) {
    var p = propOf(sc, propId), locked = false, rest = 0;
    if (!p) return { clue: null, locked: false, rest: 0 };
    for (var i = 0; i < p.clues.length; i++) {
      var c = clueOf(sc, p.clues[i]);
      if (!c || c.open || st.found[c.id]) continue;
      if (c.act > st.act || !needsOk(st, roleId, c)) { locked = true; continue; }
      rest++;
      return { clue: c, locked: locked, rest: rest };
    }
    return { clue: null, locked: locked, rest: 0 };
  }
  function propsView(st, sc, roleId) {
    return sc.props.map(function (p) {
      var a = areaOf(sc, p.area), open = a && a.act <= st.act, pk = peek(st, sc, roleId || st.me, p.id);
      var mine = p.clues.some(function (k) { return st.found[k] && (st.found[k].by === (roleId || st.me)); });
      return { id: p.id, kind: p.kind, label: p.label, area: p.area, locked: !open, found: (st.searched[p.id] || 0) > 0 && !pk.clue, mine: mine, searched: st.searched[p.id] || 0, more: !!pk.clue };
    });
  }
  function canSearch(st) { return st.phase === 'search1' || st.phase === 'search2'; }
  // 搜證：成功回 { ok, clue, pub }；密碼鎖回 { code:true, clue }；沒有東西回 { empty, locked }
  function search(st, sc, roleId, propId) {
    if (!canSearch(st)) return { ok: false, msg: '現在不是搜證時間' };
    var p = propOf(sc, propId); if (!p) return { ok: false, msg: '找不到這個東西' };
    if (!areaOpen(st, sc, p.area)) return { ok: false, msg: '這個區域還沒打開' };
    if ((st.points[roleId] || 0) <= 0) return { ok: false, msg: '這一輪的搜證次數用完了', out: true };
    var pk = peek(st, sc, roleId, propId);
    if (!pk.clue) return { ok: false, empty: true, locked: pk.locked, msg: pk.locked ? '這裡好像還有什麼，但現在拿不到。' : '這裡沒有新的發現（不扣次數）。' };
    if (pk.clue.code) return { ok: false, code: true, clue: pk.clue.id, lock: pk.clue.lock };
    return take(st, sc, roleId, pk.clue, propId);
  }
  function take(st, sc, roleId, c, propId) {
    st.points[roleId] = Math.max(0, (st.points[roleId] || 0) - 1);
    if (propId) st.searched[propId] = (st.searched[propId] || 0) + 1;
    var pub = c.vis === 'public';
    st.found[c.id] = { by: roleId, at: Date.now(), act: st.act, ph: st.phase, pub: pub, pubAct: pub ? st.act : 0 };
    learn(st, roleId, c.id);
    if (pub) st.cast.forEach(function (r) { learn(st, r, c.id); });
    if (c.puzzle && isAI(st, roleId)) st.solved[c.id + ':' + roleId] = true;   // AI 拿到的拼圖當作已經拼好
    log(st, 'clue', roleId, c.title, { clue: c.id, pub: pub, priv: !pub });
    return { ok: true, clue: c.id, pub: pub };
  }
  function tryCode(st, sc, roleId, clueId, code) {
    var c = clueOf(sc, clueId); if (!c || !c.code || st.found[clueId]) return { ok: false, msg: '這個鎖已經打開了' };
    if (!canSearch(st)) return { ok: false, msg: '現在不是搜證時間' };
    if ((st.points[roleId] || 0) <= 0) return { ok: false, msg: '這一輪的搜證次數用完了' };
    if (String(code || '').replace(/\D/g, '') !== c.code) return { ok: false, wrong: true, msg: '密碼不對。' };
    return take(st, sc, roleId, c, c.prop);
  }
  // 從另一張卡打開（例：拆開信封）：不花搜證次數
  function openables(st, sc, roleId) {
    return sc.clues.filter(function (c) { return c.open && !st.found[c.id] && c.act <= st.act && knows(st, roleId, c.open.from); });
  }
  function openClue(st, sc, roleId, clueId) {
    var c = clueOf(sc, clueId);
    if (!c || !c.open || st.found[clueId] || c.act > st.act || !knows(st, roleId, c.open.from)) return { ok: false, msg: '現在打不開' };
    st.found[c.id] = { by: roleId, at: Date.now(), act: st.act, ph: st.phase, pub: false, pubAct: 0 };
    learn(st, roleId, c.id);
    log(st, 'clue', roleId, c.title, { clue: c.id, priv: true, opened: true });
    return { ok: true, clue: c.id };
  }
  function share(st, sc, roleId, clueId) {
    if (!knows(st, roleId, clueId)) return false;
    var f = st.found[clueId]; if (!f || f.pub) return false;
    var c = clueOf(sc, clueId); if (c && c.puzzle && !solvedBy(st, clueId, roleId)) return false;
    f.pub = true; f.pubAct = st.act; f.pubBy = roleId;
    st.cast.forEach(function (r) { learn(st, r, clueId); });
    if (c && c.puzzle) st.solved[clueId + ':pub'] = true;
    log(st, 'share', roleId, c ? c.title : clueId, { clue: clueId });
    return true;
  }
  function give(st, sc, from, to, clueId) {
    if (!knows(st, from, clueId) || knows(st, to, clueId)) return false;
    learn(st, to, clueId);
    var c = clueOf(sc, clueId);
    if (c && c.puzzle && solvedBy(st, clueId, from)) st.solved[clueId + ':' + to] = true;
    log(st, 'give', from, c ? c.title : clueId, { clue: clueId, to: to, priv: true });
    return true;
  }
  function solvedBy(st, clueId, roleId) { return !!(st.solved[clueId + ':' + roleId] || st.solved[clueId + ':pub']); }
  function solve(st, clueId, roleId) { st.solved[clueId + ':' + roleId] = true; }

  // 這個人看得到的紀錄（私聊只有兩個人看得到；別人私下找到的線索只顯示「某某找到了一張線索」）
  function visibleLog(st, roleId, all) {
    return st.log.filter(function (e) {
      if (all) return true;
      if (e.k === 'pm') return e.who === roleId || e.to === roleId;
      if (e.k === 'give') return e.who === roleId || e.to === roleId;
      return true;
    });
  }

  // ───────── 投票與結局 ─────────
  function vote(st, roleId, b) {
    b = b || {};
    st.votes[roleId] = { target: String(b.target || ''), evidence: uniq(arr(b.evidence)).slice(0, 3), answers: b.answers || {} };
  }
  function tally(st) {
    var t = {}; Object.keys(st.votes).forEach(function (r) { var v = st.votes[r].target; if (v) t[v] = (t[v] || 0) + 1; });
    var best = 0, who = []; Object.keys(t).forEach(function (k) { if (t[k] > best) { best = t[k]; who = [k]; } else if (t[k] === best) who.push(k); });
    return { counts: t, target: who.length === 1 ? who[0] : '', tie: who.length !== 1 };
  }
  function evidenceOk(st, sc, target) {
    // 投給被指認者的人提出的證據（真人玩家有投給他就只看真人的；觀劇模式看所有 AI）
    var voters = Object.keys(st.votes).filter(function (r) { return st.votes[r].target === target; });
    if (st.me && voters.indexOf(st.me) >= 0) voters = [st.me];
    var got = {}; voters.forEach(function (r) { st.votes[r].evidence.forEach(function (k) { if (sc.vote.keys.indexOf(k) >= 0) got[k] = 1; }); });
    return Object.keys(got).length >= sc.vote.need;
  }
  function judge(st, sc) {
    var T = tally(st), cul = culprit(sc), vr = T.tie ? 'tie' : T.target === cul ? 'culprit' : 'wrong';
    var ev = vr === 'culprit' && evidenceOk(st, sc, T.target);
    var e = sc.endings.filter(function (x) {
      var w = x.when;
      if (w.vote !== 'any' && w.vote !== vr) return false;
      if (typeof w.evidence === 'boolean' && w.evidence !== ev) return false;
      if (w.found && w.found.length && !w.found.every(function (k) { return !!st.found[k]; })) return false;
      return true;
    })[0] || sc.endings[sc.endings.length - 1];
    st.result = { target: T.target, tie: T.tie, counts: T.counts, culprit: cul, vr: vr, evidence: ev, ending: e ? e.id : '', missions: missions(st, sc) };
    st.result.score = st.me ? score(st, sc, st.me) : null;
    return st.result;
  }
  function checkMission(st, sc, roleId, m) {
    var c = m.check || {}, v = st.votes[roleId] || { evidence: [], answers: {} }, R = st.result || tally(st), cul = culprit(sc);
    switch (c.type) {
      case 'answer': return +((v.answers || {})[m.id]) === c.answer && (v.answers || {})[m.id] !== undefined && (v.answers || {})[m.id] !== '';
      case 'voteCulprit': return v.target === cul;
      case 'notVoted': return R.target !== roleId;
      case 'hideUntil': var f = st.found[c.clue]; return !f || !f.pub || (f.pubAct || 1) >= c.act;
      case 'found': return (c.any || []).some(function (k) { return knows(st, roleId, k); });
      case 'publicOrEvidence': return isPublic(st, c.clue) || (v.evidence || []).indexOf(c.clue) >= 0;
      default: return false;
    }
  }
  function missions(st, sc) {
    var o = {};
    st.cast.forEach(function (r) { var R = roleOf(sc, r); o[r] = (R ? R.missions : []).map(function (m) { return { id: m.id, text: m.text, done: checkMission(st, sc, r, m), auto: m.check.type === 'none' }; }); });
    return o;
  }
  function score(st, sc, roleId) {
    var v = st.votes[roleId] || { evidence: [], target: '' }, cul = culprit(sc);
    var who = v.target === cul ? 40 : 0;
    var keys = v.evidence.filter(function (k) { return sc.vote.keys.indexOf(k) >= 0; }).length;
    var ev = v.target === cul ? Math.min(25, Math.round(keys / sc.vote.need * 25)) : Math.min(8, keys * 4);
    var total = sc.clues.filter(function (c) { return !c.start; }).length || 1, got = sc.clues.filter(function (c) { return !c.start && st.found[c.id]; }).length;
    var mine = sc.clues.filter(function (c) { return knows(st, roleId, c.id); }).length;
    var clue = Math.round(Math.min(1, got / total) * 12 + Math.min(1, mine / Math.max(1, total * 0.6)) * 8);
    var ms = ((st.result && st.result.missions) || missions(st, sc))[roleId] || [], md = ms.filter(function (m) { return m.done; }).length;
    var mis = ms.length ? Math.round(md / ms.length * 15) : 15;
    var sum = who + ev + clue + mis;
    return { total: sum, grade: sum >= 90 ? 'S' : sum >= 75 ? 'A' : sum >= 55 ? 'B' : 'C', parts: [['指認兇手', who, 40], ['關鍵證據', ev, 25], ['搜證', clue, 20], ['個人任務', mis, 15]] };
  }
  function endingOf(sc, id) { return sc.endings.filter(function (e) { return e.id === id; })[0] || null; }
  function missed(st, sc) { return sc.clues.filter(function (c) { return !st.found[c.id]; }); }
  function unsolved(st, sc, roleId) {
    return sc.questions.map(function (q) { return { id: q.id, q: q.q, done: q.by.length > 0 && q.by.some(function (k) { return knows(st, roleId, k) || isPublic(st, k); }) }; });
  }
  // 這個人知道的線索拼出來的時間軸
  function timeline(st, sc, roleId) {
    var ev = sc.clues.filter(function (c) { return c.time && c.event && (roleId ? knows(st, roleId, c.id) || isPublic(st, c.id) : true); }).map(function (c) { return { t: c.time, e: c.event, clue: c.id }; });
    (st.board.tl || []).forEach(function (x) { ev.push({ t: x.t, e: x.e, own: true }); });
    function key(t) { var m = /(\d{1,2}):(\d{2})/.exec(t || ''); if (m) return 100000 + (+m[1]) * 60 + (+m[2]); var y = /(\d+)\s*年前/.exec(t || ''); if (y) return 1000 - (+y[1]); return 50000; }
    return ev.sort(function (a, b) { return key(a.t) - key(b.t); });
  }

  // ═════════════════════ 存檔 ═════════════════════
  var IDX = 'warmth.mystery.games', PRE = 'warmth.mystery.game.';
  function makeStore(ls) {
    ls = ls || (typeof localStorage !== 'undefined' ? localStorage : null);
    function get(k, d) { try { var v = ls && ls.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function set(k, v) { try { ls.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    return {
      list: function () { var a = get(IDX, []); return Array.isArray(a) ? a.filter(function (x) { return x && x.id; }) : []; },
      load: function (id) { return get(PRE + id, null); },
      save: function (st) {
        st.updated = Date.now();
        var ok = set(PRE + st.id, st);
        if (!ok) { // 空間不夠：把舊的紀錄裁短再試一次
          st.log = st.log.slice(-200); ok = set(PRE + st.id, st);
        }
        var a = this.list().filter(function (x) { return x.id !== st.id; });
        a.unshift({ id: st.id, sid: st.sid, title: st.title, phase: st.phase, act: st.act, me: st.me, mode: st.opts.mode, updated: st.updated, ended: !!st.ended, ending: st.result ? st.result.ending : '', mine: !!st.mine });
        set(IDX, a.slice(0, 30));
        // 超過 30 局：刪掉最舊的整局資料
        this.list().slice(30).forEach(function (x) { try { ls.removeItem(PRE + x.id); } catch (e) { /* 略過 */ } });
        return ok;
      },
      remove: function (id) { try { ls.removeItem(PRE + id); } catch (e) { /* 略過 */ } set(IDX, this.list().filter(function (x) { return x.id !== id; })); }
    };
  }

  var API = {
    ORDER: ORDER, PH: PH, KINDS: KINDS, THEMES: THEMES, PERSONAS: PERSONAS,
    norm: norm, validate: validate, spoilers: spoilers, clone: clone, clip: clip,
    phases: phases, roleOf: roleOf, clueOf: clueOf, propOf: propOf, areaOf: areaOf, culprit: culprit, castFor: castFor,
    create: create, setMe: setMe, next: next, log: log, isAI: isAI, aiSeats: aiSeats,
    areaOpen: areaOpen, knows: knows, isPublic: isPublic, learn: learn, peek: peek, propsView: propsView, canSearch: canSearch,
    search: search, tryCode: tryCode, openables: openables, openClue: openClue, share: share, give: give, solve: solve, solvedBy: solvedBy, visibleLog: visibleLog,
    vote: vote, tally: tally, judge: judge, missions: missions, score: score, endingOf: endingOf, missed: missed, unsolved: unsolved, timeline: timeline,
    store: makeStore
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.MysEngine = API;
})(typeof window !== 'undefined' ? window : this);
