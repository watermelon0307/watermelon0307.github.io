/* 語伴學院 WARMTH LANGUAGE ACADEMY（os/Academy.html）
 *
 * 教材：每種語言一份 JSON（os/academy/<語言>.json），用到才下載，不塞進 JS。os/academy-index.js 記每種語言實際的數量（tools/academy/index.py 產生）。
 *   日文、韓文：使用者提供的題庫（tools/academy/convert.py 轉檔）。其他語言：tools/academy/src/<語言>/ 的課程原始檔（tools/academy/build.py 編出來），
 *   入門＋各等級的單字、文法、閱讀、會話；「意思選擇、看中文選字、例句填空」由單字與例句出題。沒有課程檔的語言用 academy-data.js 的試讀單字。
 * 每種語言的進度各自分開（localStorage「warmth.academy.v1」的 L[語言]）：單字掌握與間隔複習、做過的題、錯題本、程度測驗、寫作、遊戲。
 * 間隔複習：1、3、7、14、30、60 天；「不認識」從頭來、「有點印象」退一格、「已掌握」進一格。不強制每天完成。
 * 試讀：每種語言的「入門」和第一個等級免費；其他章節、全部遊戲、AI 老師、寫作批改要買斷（商城 sku academy-full，價格見 academy-data.js 的 PRICE）。
 * AI 老師、寫作批改走 POST /api/ai/design（使用者目前的 AI 與額度，跟聊天一樣算）；發音用這台裝置的語音（speechSynthesis），不是真人錄音。
 */
(function () {
  'use strict';
  var W = window.WOS, AD = window.AcademyData || {}, PRICE = AD.PRICE || { sku: 'academy-full', cny: 58, coins: 29000 };
  var root = document.getElementById('acroot'), view = document.getElementById('acview'), sheetWrap = document.getElementById('acsheet'), toastEl = document.getElementById('actoast');
  if (!root) return;
  var LIVE = !!(W && W.live), KEY = 'warmth.academy.v1', CHAT = 'warmth.academy.chat.v1';
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var DAY = 86400000, INT = [1, 3, 7, 14, 30, 60];

  // ---------- 小工具 ----------
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsJson(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  var toast = window.WOS.ui.notice(toastEl, 2600);
  function api(p, o) { return LIVE && W.api ? W.api(p, o) : Promise.reject(new Error('要在 WARMTH OS 裡打開語伴學院')); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function nf(n) { return Number(n || 0).toLocaleString('en-US'); }
  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', spk: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    card: '<path d="M4 6.5h12v13H4zM8 4h12v13"/>', quiz: '<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.5V14M12 17.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20"/>', gram: '<path d="M4 6h16M4 12h10M4 18h13"/>',
    read: '<path d="M3 5.5c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6.5v13"/>', miss: '<path d="M5 4h14v17l-7-4-7 4z"/>', game: '<path d="M6.5 8h11a3.5 3.5 0 0 1 3.4 4.3l-1 4.2a2 2 0 0 1-3.4.9L14.6 15H9.4l-1.9 2.4a2 2 0 0 1-3.4-.9l-1-4.2A3.5 3.5 0 0 1 6.5 8zM8 10.5v3M6.5 12h3"/>',
    teach: '<path d="M3 9l9-5 9 5-9 5zM7 11.5V16c3 2 7 2 10 0v-4.5M21 9v5"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', chart: '<path d="M5 19V11M10 19V5M15 19v-8M20 19v-4"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>', send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>', star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>', play: '<path d="M8 5.5v13l10.5-6.5z"/>', talk: '<path d="M4 5h12v9H9l-4 3.5V14H4zM8.5 17.5h6.5l4 3v-3h1V9.5h-2"/>',
    grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', bub: '<path d="M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9.5 10.5a3 3 0 0 1 3-2.5"/>'
  };
  function ic(k) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; }

  // ---------- 語言 ----------
  // 有 os/academy/<id>.json 的才是完整課程：os/academy-index.js（tools/academy/index.py 產生）記每種語言實際的數量；其他語言用 academy-data.js 的試讀單字
  var IDX = window.AcademyIndex || {};
  var LANGS = [
    { id: 'ja', n: '日文', en: 'JAPANESE', glyph: 'あ', tts: 'ja-JP', c: ['#CF3F6B', '#E0684F'], theme: '櫻花學園・古都與都市', bits: 'あいうえおかきくけこ' },
    { id: 'ko', n: '韓文', en: 'KOREAN', glyph: '한', tts: 'ko-KR', c: ['#2F7FD6', '#5A5BD8'], theme: '首爾街區・偶像學院', bits: '가나다라마바사아자차' },
    { id: 'en', n: '英文', en: 'ENGLISH', glyph: 'A', tts: 'en-US', c: ['#24408E', '#3F6BD8'], theme: '倫敦學院・世界城市', bits: 'ABCDEFGHIJ' },
    { id: 'zh', n: '國文', en: 'CHINESE CLASSICS', glyph: '文', tts: 'zh-TW', c: ['#B5462E', '#B8771C'], theme: '書院・成語、詩詞、文言文', bits: '山水雲月風花詩書琴畫' },
    { id: 'fr', n: '法文', en: 'FRENCH', glyph: 'é', tts: 'fr-FR', c: ['#5B4BD6', '#A64BC0'], theme: '巴黎咖啡館・藝術街', bits: 'éèàçêôùœîâ' },
    { id: 'de', n: '德文', en: 'GERMAN', glyph: 'ß', tts: 'de-DE', c: ['#1B6B5A', '#4C9A5E'], theme: '萊茵河畔・童話小鎮', bits: 'äöüßÄÖÜEIN' },
    { id: 'es', n: '西班牙文', en: 'SPANISH', glyph: 'ñ', tts: 'es-ES', c: ['#C93434', '#D96F1A'], theme: '陽光廣場・海岸小城', bits: 'ñáéíóú¿¡ül' },
    { id: 'it', n: '義大利文', en: 'ITALIAN', glyph: 'ì', tts: 'it-IT', c: ['#6B7A1E', '#B08A22'], theme: '文藝復興・石板街', bits: 'àèéìòùCIAO' },
    { id: 'pt', n: '葡萄牙文', en: 'PORTUGUESE', glyph: 'ã', tts: 'pt-BR', c: ['#0E8F8A', '#2A78C8'], theme: '海港城市・森巴大道', bits: 'ãõçáâêóôúí' },
    { id: 'ru', n: '俄文', en: 'RUSSIAN', glyph: 'Я', tts: 'ru-RU', c: ['#3D5A80', '#5587B0'], theme: '冬日車站・白樺林', bits: 'ЯБГДЖЗИЛФЩ' },
    { id: 'th', n: '泰文', en: 'THAI', glyph: 'ก', tts: 'th-TH', c: ['#7B3FB5', '#C2488F'], theme: '水上市集・金色寺院', bits: 'กขคงจฉชซญด' },
    { id: 'vi', n: '越南文', en: 'VIETNAMESE', glyph: 'ê', tts: 'vi-VN', c: ['#1F9D6B', '#1C8FA0'], theme: '河內老街・河畔咖啡', bits: 'ăâêôơưđáàả' },
    { id: 'id', n: '印尼文', en: 'INDONESIAN', glyph: 'I', tts: 'id-ID', c: ['#8C3B2A', '#C2622D'], theme: '群島市集・雨林小徑', bits: 'INDONESIAB' },
    { id: 'yue', n: '廣東話', en: 'CANTONESE', glyph: '粵', tts: 'zh-HK', c: ['#D3602A', '#C93D5C'], theme: '港式茶樓・霓虹街', bits: '粵語係唔嘅咗喺啲嘢冇' }
  ];
  LANGS.forEach(function (l) { l.full = !!IDX[l.id]; });
  function lang(id) { return LANGS.filter(function (l) { return l.id === id; })[0] || LANGS[0]; }
  function fullLangs() { return LANGS.filter(function (l) { return l.full; }); }
  // 還沒開放的語言（企劃書的開發順序）。方言、古典語言、較少見的語言要先有可靠來源和母語／專業審校才開放
  var PLAN = [
    ['審校後開放', '廣東話（目前只有試讀單字）、閩南語、客家話、古典日語'],
    ['歐洲語言', '烏克蘭語、荷蘭語、瑞典語、挪威語、丹麥語、芬蘭語、冰島語、波蘭語、捷克語、斯洛伐克語、匈牙利語、羅馬尼亞語、希臘語、愛爾蘭語、威爾斯語、加泰隆尼亞語'],
    ['東南亞', '馬來文、菲律賓語、緬甸語、高棉語、寮語、爪哇語'],
    ['南亞中東', '印地語、孟加拉語、泰米爾語、泰盧固語、烏爾都語、尼泊爾語、僧伽羅語、阿拉伯語、土耳其語、波斯語、希伯來語'],
    ['其他', '斯瓦希里語、祖魯語、南非荷蘭語、毛利語、夏威夷語、蒙古語、藏語、拉丁文、古希臘文、世界語'],
    ['功能', '沉浸式課堂、虛擬城市、真人錄音、口說評分（都還沒做）']
  ];
  var CAT = { kana: '假名與發音', vocab: '詞彙', vocab2: '看中文選字', cloze: '例句填空', grammar: '文法', reading: '閱讀', special: '專門課程', alpha: '字母與發音', phon: '音變規則', batchim: '收音' };
  var SKILL = { vocab: '詞彙', vocab2: '詞彙', cloze: '詞彙', grammar: '文法', reading: '閱讀', kana: '文字與發音', alpha: '文字與發音', phon: '文字與發音', batchim: '文字與發音', special: '會話與專門' };

  // ---------- 教材載入與章節 ----------
  var BANK = Object.create(null), bankLRU=[], courseJob, bankView=0, sleeping=false, bookFrame;
  function normal(value) { return String(value || '').normalize('NFKC').toLowerCase(); }
  function indexBank(B) {
    var words=new Map(), questions=Object.create(null), text=new Map(), ids=new Map();
    B.chs.forEach(function(ch) {
      ch.vocab.forEach(function(v) {
        words.set(v.id,v);
        ids.set(v.id,ch);
        text.set(v,normal([v.w,v.r,v.m].join(' ')));
      });
      ch.q.forEach(function(q){ questions[q.id]=q; });
    });
    B.index={words:words,questions:questions,text:text,chapters:ids};
    BANK[B.id]=B;
    touchBank(B.id);
    return B;
  }
  function touchBank(id) {
    var n=bankLRU.indexOf(id);
    if(n!==-1) bankLRU.splice(n,1);
    bankLRU.push(id);
    while (bankLRU.length>3) delete BANK[bankLRU.shift()];
  }
  function cancelCourse() {
    ++bankView;
    if (courseJob) { courseJob.controller.abort(); clearTimeout(courseJob.timer); courseJob=null; }
  }
  function loadBank(id) {
    if (BANK[id]) { touchBank(id); return Promise.resolve(BANK[id]); }
    if (courseJob && courseJob.id===id) return courseJob.promise;
    if (courseJob) cancelCourse();
    var L=lang(id);
    if (!L.full) return Promise.resolve(indexBank(trialBank(id)));
    var job=courseJob={id:id,controller:new AbortController()};
    job.timer=setTimeout(function(){job.timeout=true;job.controller.abort();},15000);
    job.promise=fetch('academy/'+id+'.json',{cache:'force-cache',signal:job.controller.signal})
      .then(function(r){ if(!r.ok) throw new Error('教材下載失敗（'+r.status+'）'); return r.json(); })
      .then(function(d){
        if (job!==courseJob || job.controller.signal.aborted) throw new Error('教材已切換');
        if (!d || !d.meta || (d.meta.lang && d.meta.lang!==id)) throw new Error('教材格式不正確');
        return indexBank(build(id,d));
      }).catch(function(e){ if (job.timeout) throw new Error('教材下載逾時，請檢查網路後重試'); throw e; })
      .finally(function(){clearTimeout(job.timer);if (courseJob===job) courseJob=null;});
    return job.promise;
  }
  function starterUnits(id) { var l = (AD.LANGS || []).filter(function (x) { return x.id === id; })[0]; return l ? l.units || [] : []; }
  function cardOf(it, lv) { return { id: it.id, lv: lv, w: it.w, r: it.r || '', p: it.p || '', m: it.m || '', ex: it.ex ? it.ex[0] || '' : '', exz: it.ex ? it.ex[1] || '' : '', col: it.col || [], syn: it.syn || [], ant: it.ant || [], note: it.note || '', lines: it.lines || null }; }
  function trialBank(id) {
    var units = starterUnits(id), vocab = [];
    units.forEach(function (u) { (u.items || []).forEach(function (it) { if (!it.lines) vocab.push(cardOf(it, u.id)); }); });
    var chs = units.map(function (u, i) { var v = vocab.filter(function (x) { return x.lv === u.id; }); return { id: u.id, n: u.n, sub: v.length + ' 個試讀單字', free: true, vocab: v, q: autoQ(v, vocab), grammar: [], read: [] }; }).filter(function (c) { return c.vocab.length; });
    return { id: id, meta: { title: '試讀單字', notice: '這是試讀單字（自編），完整課程還在製作中，開放順序見語言列表下方。', counts: { vocab: vocab.length, q: 0, grammar: 0 } }, vocab: vocab, q: [], chs: chs, trial: true };
  }
  // 試讀語言沒有題庫：用單字做「意思選擇」題
  function autoQ(list, all) {
    return list.map(function (v) {
      var r=rng(v.id), wrong=Array.from(new Set(all.filter(function(x){return x.m && x.m!==v.m;}).map(function(x){return x.m;}))), o=[];
      while(wrong.length && o.length<3) o.push(wrong.splice(Math.floor(r()*wrong.length),1)[0]);
      o.splice(Math.floor(r()*(o.length+1)),0,v.m);
      return { id: 'auto:' + v.id, lv: v.lv, c: 'vocab', q: '「' + v.w + '」的意思是？', o: o, a: o.indexOf(v.m), e: v.w + (v.r ? '（' + v.r + '）' : '') + '：' + v.m, v: v.id };
    }).filter(function (q) { return q.o.length >= 2; });
  }
  function build(id, d) {
    if (d.meta && d.meta.kind === 'course') return buildCourse(id, d);
    var vocab = d.vocab || [], q = d.q || [], X = d.extra || {};
    // 日文：起步教材裡同一個字的搭配、近反義、用法補到詞條上
    var rich = {}; starterUnits(id).forEach(function (u) { (u.items || []).forEach(function (it) { if (it.w && !rich[it.w]) rich[it.w] = it; }); });
    vocab.forEach(function (v) { var r = rich[v.w]; if (r) { v.col = r.col || []; v.syn = r.syn || []; v.ant = r.ant || []; v.note = r.note || ''; } });
    var chs = [];
    function ch(o) { o.vocab = o.vocab || []; o.q = o.q || []; o.grammar = o.grammar || []; o.read = o.read || []; chs.push(o); }
    function passages(list) { var m = {}, out = []; list.filter(function (x) { return x.c === 'reading' && x.ps; }).forEach(function (x) { if (!m[x.ps]) { m[x.ps] = { ps: x.ps, pz: x.pz || '', t: x.t || '', q: [] }; out.push(m[x.ps]); } m[x.ps].q.push(x); }); return out; }
    if (id === 'ja') {
      var kana = starterUnits('ja').filter(function (u) { return u.kana; }), kv = [];
      kana.forEach(function (u) { (u.items || []).forEach(function (it) { kv.push(cardOf(it, 'intro')); }); });
      ch({ id: 'intro', n: '入門・假名與發音', sub: '平假名、片假名、濁音、拗音、音拍', free: true, vocab: kv, q: q.filter(function (x) { return x.lv === 'intro'; }) });
      ['N5', 'N4', 'N3', 'N2', 'N1'].forEach(function (lv, i) {
        var ql = q.filter(function (x) { return x.lv === lv; });
        ch({ id: lv, n: lv + ({ N5: '・日常基礎', N4: '・生活會話', N3: '・日常生活', N2: '・社會與職場', N1: '・評論與抽象' })[lv], sub: '', free: i === 0, vocab: vocab.filter(function (v) { return v.lv === lv; }), q: ql,
          grammar: ql.filter(function (x) { return x.c === 'grammar'; }).map(function (x) { return { id: x.id, pat: x.t || '', e: x.e, ex: x.full || '', exz: x.tr || '', q: x }; }), read: passages(ql) });
      });
      ch({ id: 'special', n: '專門課程', sub: '敬語、授受、關西方言、動漫日語、擬聲擬態', vocab: [], q: q.filter(function (x) { return x.lv === 'special'; }) });
    } else if (id === 'ko') {
      var al = (X.alphabet || []).map(function (a) { return { id: a.id, lv: 0, w: a.jamo, r: a.romanization, p: a.kind, m: a.kind + '「' + a.romanization + '」', ex: '', exz: '' }; });
      var ph = (X.phonology || []).map(function (p, i) { return { id: 'KO-P-' + i, lv: 0, w: p.ko, r: '[' + p.pronunciationHangul + ']', p: '音變・' + p.rule, m: p.explanationZh, ex: '', exz: '' }; });
      ch({ id: 'L0', n: '入門・字母與音變', sub: '母音、子音、收音、緊音化等音變規則', free: true, vocab: al.concat(ph), q: q.filter(function (x) { return x.lv === 0; }) });
      var gram = d.grammar || [];
      for (var lv = 1; lv <= 6; lv++) {
        (function (lv) {
          var ql = q.filter(function (x) { return x.lv === lv && x.c !== 'special'; });
          var rd = (X.reading || []).filter(function (r) { return r.level === lv; }).map(function (r) { return { ps: r.passageKo, pz: '', t: r.id, q: ql.filter(function (x) { return x.c === 'reading'; }) }; });
          ch({ id: 'L' + lv, n: lv + ' 級・' + ['', '入門生活', '日常進階', '社會日常', '公共議題', '學術論述', '高階專業'][lv], sub: '', free: lv === 1, vocab: vocab.filter(function (v) { return v.lv === lv; }), q: ql,
            grammar: gram.filter(function (g) { return g.lv === lv; }).map(function (g) { return { id: g.id, pat: g.pat, e: g.e, ex: g.ex, exz: g.exz, q: q.filter(function (x) { return x.g === g.id; })[0] || null }; }), read: rd });
        })(lv);
      }
      var sp = X.specialty || [];
      ch({ id: 'special', n: '專門課程', sub: '敬語、半語、釜山方言、網路用語、韓劇、偶像訪談、正式郵件', vocab: sp.map(function (s) { return { id: s.id, lv: 'special', w: s.context, r: '', p: s.topic, m: '回答：' + s.modelAnswer, ex: s.modelAnswer, exz: s.explanationZh }; }), q: q.filter(function (x) { return x.c === 'special'; }) });
    }
    return { id: id, meta: d.meta || {}, vocab: vocab, q: q, chs: chs, writing: X.writing || null };
  }

  // 課程格式（tools/academy/build.py 編出來的）：入門（字母與發音）＋各等級。
  // 「意思選擇、看中文選字、例句填空」三種題由單字與例句出題；用單字 id 當亂數種子，同一題每次的選項都一樣
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = hash(seed) || 1; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function mcq(id, v, c, qq, right, cand, e, r, hint) {
    var seen = {}, pool = []; seen[right] = 1;
    cand.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; pool.push(x); } });
    if (pool.length < 3) return null;
    var o = []; while (o.length < 3) o.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    o.splice(Math.floor(r() * 4), 0, right);
    var q = { id: id, lv: v.lv, c: c, t: v.t || '', q: qq, o: o, a: o.indexOf(right), e: e, v: v.id };
    if (hint) q.hint = hint;
    return q;
  }
  function courseQ(list, zhOnly) {
    var out = [];
    list.forEach(function (v) {
      var r = rng(v.id), other = list.filter(function (x) { return x.id !== v.id && x.m !== v.m && x.w !== v.w; });
      var near = other.filter(function (x) { return x.p === v.p; }), pool = near.length >= 3 ? near : other;
      var e = v.w + (v.r ? '（' + v.r + '）' : '') + '：' + v.m + (v.ex ? '\n' + v.ex + (v.exz ? '　' + v.exz : '') : '');
      out.push(mcq('m:' + v.id, v, 'vocab', '「' + v.w + '」的意思是？', v.m, pool.map(function (x) { return x.m; }), e, r));
      out.push(mcq('w:' + v.id, v, 'vocab2', '哪一個是「' + v.m + '」？', v.w, pool.map(function (x) { return x.w; }), e, r));
      if (v.cz) out.push(mcq('c:' + v.id, v, 'cloze', v.cx, v.cz, pool.map(function (x) { return x.cz; }), e, r, v.exz && !zhOnly ? v.exz : '提示：' + v.m));
    });
    return out.filter(Boolean);
  }
  function buildCourse(id, d) {
    var vocab = d.vocab || [], q = d.q || [], X = d.extra || {}, M = d.meta || {}, chs = [], allQ = q.slice();
    vocab.forEach(function (v) { var m = /\[([^\[\]]+)\]/.exec(v.ex || ''); if (m) { v.cz = m[1]; v.cx = v.ex.replace(m[0], '＿＿＿'); v.ex = v.ex.replace(m[0], m[1]); } });
    (X.reading || []).forEach(function (r) { q.forEach(function (x) { if (x.rd === r.id) { x.ps = r.ps; x.pz = r.pz; } }); });
    function gramOf(lv) { return (d.grammar || []).filter(function (g) { return g.lv === lv; }).map(function (g) { return { id: g.id, pat: g.pat, e: g.e, ex: g.ex, exz: g.exz, q: q.filter(function (x) { return x.g === g.id; })[0] || null, key: g.id }; }); }
    if (M.intro && (X.alphabet || []).length) {
      chs.push({ id: 'intro', n: M.intro.n, sub: M.intro.sub || '', free: true, vocab: X.alphabet.map(function (a) { return { id: a.id, lv: 'intro', w: a.w, r: a.r, p: '字母與發音', m: a.m, ex: a.ex, exz: a.exz }; }),
        q: q.filter(function (x) { return x.lv === 'intro'; }), grammar: gramOf('intro'), read: [], talk: [] });
    }
    (M.levels || []).forEach(function (lv) {
      var vs = vocab.filter(function (v) { return v.lv === lv.id; }), aq = courseQ(vs, M.zhOnly);
      allQ = allQ.concat(aq);
      chs.push({ id: lv.id, n: lv.n, sub: '', hint: lv.sub || '', free: !!lv.free, vocab: vs, q: aq.concat(q.filter(function (x) { return x.lv === lv.id; })), grammar: gramOf(lv.id),
        read: (X.reading || []).filter(function (r) { return r.lv === lv.id; }).map(function (r) { return { t: r.t, ps: r.ps, pz: r.pz, q: q.filter(function (x) { return x.rd === r.id; }) }; }),
        talk: (X.dialogs || []).filter(function (t) { return t.lv === lv.id; }) });
    });
    return { id: id, meta: M, vocab: vocab, q: allQ, chs: chs, writing: null, course: true };
  }

  // ---------- 進度（每種語言各自一份） ----------
  function identity() {
    try { return JSON.stringify([TOP.YowenID?.session?.()?.id || lsJson('yowen_session',{}).id || '',TOP.YWIdn?.scope || '']); }
    catch (_) { return ''; }
  }
  var whoOpened=identity(), lastState, changed=false, validProgress=true, ST;
  try { lastState=localStorage.getItem(KEY); ST=JSON.parse(lastState || '{}'); }
  catch (_) { validProgress=false; }
  if (!ST || typeof ST!=='object' || Array.isArray(ST) || (ST.L && (typeof ST.L!=='object' || Array.isArray(ST.L)))) {
    validProgress=false; ST={};
  }
  ST.L=ST.L||{};
  function P(id) { var p = ST.L[id || S.lang]; if (!p) p = ST.L[id || S.lang] = { v: {}, q: {}, mis: {}, days: {}, wr: [], gm: {}, place: '' }; ['v', 'q', 'mis', 'days', 'gm'].forEach(function (k) { p[k] = p[k] || {}; }); p.wr = p.wr || []; return p; }
  var sT = 0;
  function flushProgress() {
    clearTimeout(sT);
    if (!changed) return true;
    if (whoOpened!==identity()) return false;
    try {
      if (!validProgress || localStorage.getItem(KEY)!==lastState) {
        toast('本機進度已變更或無法讀取，已保留原檔。請勿關閉分頁'); return false;
      }
      var next=JSON.stringify(ST);
      if (next!==lastState) localStorage.setItem(KEY,next);
      lastState=next; changed=false; return true;
    } catch (_) { toast('這台裝置的空間不夠，學習進度沒存到。請騰出空間再試'); return false; }
  }
  function save() { clearTimeout(sT); changed=true; sT=setTimeout(flushProgress,200); }
  function bump() { var p = P(), d = today(); p.days[d] = (p.days[d] || 0) + 1; var ks = Object.keys(p.days); if (ks.length > 120) delete p.days[ks[0]]; }
  function rateWord(id, k) {
    var p = P(), s = p.v[id] || { b: 0, n: 0 };
    s.n++; s.last = Date.now();
    if (k === 0) { s.b = 0; s.due = Date.now(); }
    else if (k === 1) { s.b = Math.max(0, s.b - 1); s.due = Date.now() + INT[0] * DAY; }
    else { s.due = Date.now() + INT[Math.min(s.b, INT.length - 1)] * DAY; s.b = Math.min(INT.length, s.b + 1); }
    p.v[id] = s; bump(); save();
  }
  function mastered(id) { var s = P().v[id]; return !!(s && s.b >= 2); }
  function due(list) { var now = Date.now(), p=P(); return list.filter(function (v) { var s = p.v[v.id]; return s && s.due <= now; }); }
  function answer(q, ok) {
    var p = P(), s = p.q[q.id] || { n: 0, ok: 0 };
    s.n++; if (ok) s.ok++; s.last = ok ? 1 : 0; p.q[q.id] = s;
    if (!ok) { var m = p.mis[q.id] || { n: 0, c: q.c, lv: q.lv }; m.n++; m.at = Date.now(); m.streak = 0; p.mis[q.id] = m; }
    else if (p.mis[q.id]) { var mm = p.mis[q.id]; mm.streak = (mm.streak || 0) + 1; if (mm.streak >= 2 && !mm.star) delete p.mis[q.id]; }
    bump(); save();
  }
  function chPct(c) {
    var p = P(), tot = c.vocab.length + c.q.length; if (!tot) return 0;
    var d = c.vocab.filter(function (v) { return p.v[v.id] && p.v[v.id].b>=2; }).length + c.q.filter(function (q) { var s = p.q[q.id]; return s && s.ok; }).length;
    return pct(d, tot);
  }

  // ---------- 買斷 ----------
  var OWN = null;
  function ownedCache() { var m = {}; [lsJson('warmth.store.owned', {}), lsJson('warmth.owned', [])].forEach(function (x) { if (Array.isArray(x)) x.forEach(function (k) { m[k] = 1; }); else if (x && typeof x === 'object') Object.keys(x).forEach(function (k) { if (x[k]) m[k] = 1; }); }); return m; }
  function refreshOwned() {
    OWN = !!ownedCache()[PRICE.sku];
    var O = null; try { O = TOP.YWOfficial || null; } catch (e) { O = null; }
    if (!O || !O.signedIn || !O.orders) return Promise.resolve(OWN);
    return O.orders().then(function (r) { var has = (r && r.items || []).some(function (x) { return x && x.sku === PRICE.sku; }); OWN = has || OWN; return OWN; }, function () { return OWN; });
  }
  function canUse(c) { return OWN || !c || c.free; }
  function buySheet(why) {
    var T = totals(), names = fullLangs().map(function (l) { return l.n; }).join('、');
    sheet('<div class="ac-form"><small class="ac-k">WARMTH LANGUAGE ACADEMY</small><h3 class="ac-ft">買斷語伴學院</h3><p class="ac-note">' + esc(why || '這個部分要買斷才能用。') + '</p>' +
      '<div class="ac-price"><b>¥' + PRICE.cny + '</b><span>' + nf(PRICE.coins) + ' 虹幣 · 內測價 · 永久</span></div>' +
      '<ul class="ac-list"><li>' + T.n + ' 種語言的全部章節：' + esc(names) + '</li><li>共 ' + nf(T.v) + ' 個單字、' + nf(T.q) + ' 題練習（含由單字和例句出的題）、文法、閱讀、情境會話</li>' +
      '<li>5 種學習遊戲、錯題本與間隔複習、程度測驗、學習報告</li><li>AI 私人老師與寫作批改（每次對話用你的 AI 額度，跟聊天一樣算）</li><li>之後開放的語言與教材更新包含在內（還在製作，不保證時程）</li></ul>' +
      '<p class="ac-note">教材是自編的練習教材（AI 輔助編寫），結構檢查過、還沒有經過母語教師逐題審校；發音用裝置語音，不是真人錄音。內測價之後會調整（首發 ¥' + ((PRICE.stages || {}).launch || 68) + '、正式 ¥' + ((PRICE.stages || {}).final || 88) + '），已經買的不用補差價。</p></div>',
      '<div class="ac-foot"><button class="ac-btn" data-a="close">先試讀</button><button class="ac-btn pri" data-a="buy">去商城購買</button></div>', '買斷語伴學院');
  }

  // ---------- 畫面狀態 ----------
  var S = { lang: ST.cur || '', ch: '', view: 'home', back: [] };
  function go(v, keep) { if (!keep) S.back.push(S.view); S.view = v; render(true); view.scrollTop = 0; }
  function goBack() { if (S.view==='game') pauseGame(); stopGame(); cancelLesson(); var v = S.back.pop(); if (!v) { if (W && W.back) W.back(); else history.back(); return; } S.view = v; render(true); }

  function render(anim) {
    if (courseJob && (S.view==='home' || courseJob.id!==S.lang)) cancelCourse();
    if (bookFrame) { cancelAnimationFrame(bookFrame); bookFrame=0; }
    stopGame();
    var f = { home: homeView, lang: langView, ch: chView, cards: cardsView, quiz: quizView, book: bookView, gram: gramView, read: readView, talk: talkView, miss: missView, games: gamesView, game: gameView, teach: teachView, write: writeView, report: reportView, place: placeView }[S.view] || homeView;
    view.className = 'ac-view v-' + S.view + (anim ? ' anim' : '');
    f();
  }
  // kind = 'over'：疊在漸層封面上，只有按鈕（標題寫在封面裡）
  function top(title, en, right, kind) {
    return '<header class="ac-top' + (kind ? ' ' + kind : '') + '"><button class="ac-ic" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="t">' + (kind === 'over' ? '' : '<small>' + esc(en || 'LANGUAGE ACADEMY') + '</small><b>' + esc(title) + '</b>') + '</div>' + (right || '<span class="ac-sp"></span>') + '</header>';
  }
  function setTheme(L) { root.style.setProperty('--c1', L.c[0]); root.style.setProperty('--c2', L.c[1]); }
  function prog(i, n) { return '<i class="ac-prog" aria-hidden="true"><i style="width:' + pct(i, n) + '%"></i></i>'; }
  function floats(chars) { return '<div class="ac-float" aria-hidden="true">' + Array.from(chars).slice(0, 11).map(function (g, i) { return '<i style="--i:' + i + ';--y:' + (i * 37 % 78) + ';--z:' + (i * 13 % 24) + '">' + esc(g) + '</i>'; }).join('') + '</div>'; }
  function ring(p, inner, cls) { return '<span class="ring' + (cls ? ' ' + cls : '') + '" style="--p:' + p + '">' + inner + '</span>'; }
  function totals() { var t = { n: 0, v: 0, q: 0 }; fullLangs().forEach(function (l) { var x = IDX[l.id] || {}; t.n++; t.v += x.vocab || 0; t.q += x.q || 0; }); return t; }

  // ---------- 首頁：選語言 ----------
  function homeView() {
    setTheme(lang(S.lang || 'ja'));
    var T = totals(), trial = LANGS.filter(function (l) { return !l.full && starterUnits(l.id).length; });
    var h = top('', '', '', 'over') + '<section class="ac-cover">' + floats('あ한A文éßñЯกêãì') + '<div class="tx"><small class="k">WARMTH LANGUAGE ACADEMY</small><h1>一種語言，<br>一張自己的地圖。</h1><p>' + T.n + ' 種語言・' + nf(T.v) + ' 個單字・' + nf(T.q) + ' 題練習</p></div></section>';
    var cur = ST.cur && ST.L[ST.cur] ? lang(ST.cur) : null;
    if (cur && cur.id === ST.cur) {
      var cp = ST.L[cur.id], lv = Object.keys(cp.v || {}).length, mi = Object.keys(cp.mis || {}).length;
      h += '<button class="ac-resume" data-a="lang" data-v="' + cur.id + '" style="--c1:' + cur.c[0] + ';--c2:' + cur.c[1] + '"><i aria-hidden="true">' + esc(cur.glyph) + '</i><span><small>CONTINUE</small><b>繼續學' + esc(cur.n) + '</b><em>' + (lv ? '學過 ' + lv + ' 個字' : '還沒開始') + (mi ? '・錯題本 ' + mi + ' 題' : '') + '</em></span>' + ic('next') + '</button>';
    }
    h += '<h2 class="ac-h">語言世界<small>入門和第一個等級免費</small></h2><div class="ac-worlds">' + fullLangs().map(worldCard).join('') + '</div>';
    if (trial.length) h += '<h2 class="ac-h">試讀單字<small>完整課程還沒做好</small></h2><div class="ac-chips">' + trial.map(function (l) {
      var n = 0; starterUnits(l.id).forEach(function (u) { n += (u.items || []).filter(function (x) { return !x.lines; }).length; });
      return '<button data-a="lang" data-v="' + l.id + '" style="--c1:' + l.c[0] + ';--c2:' + l.c[1] + '"><i aria-hidden="true">' + esc(l.glyph) + '</i>' + esc(l.n) + '<small>' + n + ' 個字</small></button>';
    }).join('') + '</div>';
    h += '<details class="ac-road"><summary>還沒開放的語言與功能</summary><ol class="ac-plan">' + PLAN.map(function (p) { return '<li><b>' + p[0] + '</b><span>' + esc(p[1]) + '</span></li>'; }).join('') + '</ol></details>';
    h += OWN ? '<p class="ac-own">' + ic('ok') + '已買斷，全部內容都能用</p>' : '<button class="ac-cta" data-a="buysheet">' + ic('lock') + '買斷全部內容 · ¥' + PRICE.cny + '（內測價）</button>';
    h += '<p class="ac-fine">教材是餘溫自編的練習教材（AI 輔助編寫），還沒有經過母語教師逐題審校，不是官方檢定題庫；分級是 App 暫定的難度。發現錯誤請到「設定 → 錯誤回報與建議」告訴我們。</p>';
    view.innerHTML = h;
  }
  function worldCard(l) {
    var x = IDX[l.id] || {}, p = ST.L[l.id], learned = p ? Object.keys(p.v || {}).length : 0;
    return '<button class="ac-world" data-a="lang" data-v="' + l.id + '" style="--c1:' + l.c[0] + ';--c2:' + l.c[1] + '"><span class="cv"><i class="g" aria-hidden="true">' + esc(l.glyph) + '</i><b>' + esc(l.n) + '</b></span>' +
      '<span class="bd"><span class="en">' + esc(l.en) + '</span><small>' + esc(l.theme) + '</small><span class="ct">' + nf(x.vocab) + ' 字・' + nf(x.q) + ' 題</span>' + (learned ? '<i class="bar"><i style="width:' + Math.min(100, pct(learned, x.vocab || 1)) + '%"></i></i>' : '') + '</span></button>';
  }

  // ---------- 語言首頁：學習地圖 ----------
  function withBank(f) {
    var B = BANK[S.lang];
    if (B) { touchBank(S.lang); return f(B); }
    view.innerHTML = top(lang(S.lang).n, lang(S.lang).en) + '<p class="ac-empty">教材下載中…</p>';
    var id=S.lang, page=S.view, loading=loadBank(id), stamp=++bankView;
    function current() { return !sleeping && stamp===bankView && S.lang===id && S.view===page; }
    loading.then(function () { if (current()) render(); }, function (e) { if (!current()) return; view.innerHTML = top(lang(S.lang).n) + '<div class="ac-empty"><p>' + esc(e.message || '教材讀不到') + '</p><button class="ac-btn" data-a="retry">再試一次</button></div>'; });
  }
  function curCh(B) { return B.chs.filter(function (c) { return c.id === S.ch; })[0] || B.chs[0]; }
  function langView() {
    var L = lang(S.lang); setTheme(L);
    withBank(function (B) {
      var p = P(), all = [].concat.apply([], B.chs.filter(canUse).map(function (c) { return c.vocab; })), du = due(all).length, mis = Object.keys(p.mis).length;
      var here = B.chs.filter(function (c) { return c.id === p.place && canUse(c); })[0] || B.chs.filter(function (c) { return canUse(c) && chPct(c) < 100; })[0];
      var h = top('', '', '<button class="ac-ic" data-a="report" aria-label="學習報告">' + ic('chart') + '</button>', 'over');
      h += '<section class="ac-banner">' + floats(L.bits || L.glyph) + '<small class="k">' + esc(L.en) + '</small><h1>' + esc(L.n) + '</h1>' +
        '<div class="ac-stats"><div><b>' + du + '</b><small>今天要複習</small></div><div><b>' + mis + '</b><small>錯題本</small></div><div><b>' + Object.keys(p.v).filter(mastered).length + '</b><small>已掌握</small></div></div></section>';
      h += '<div class="ac-quick">' + (du ? '<button class="ac-btn pri" data-a="review">' + ic('card') + '複習 ' + du + ' 個單字</button>' : here ? '<button class="ac-btn pri" data-a="ch" data-v="' + esc(here.id) + '">' + ic('play') + '<span>' + (Object.keys(p.v).length ? '繼續：' : '開始：') + esc(here.n) + '</span></button>' : '') +
        (B.trial ? '' : '<button class="ac-btn" data-a="place">' + ic('flag') + (p.place ? '重測程度' : '程度測驗') + '</button>') + '</div>';
      if (p.practice) h+='<div class="ac-row2 pad"><button class="ac-btn pri" data-a="resume">繼續 · '+esc(p.practice.title || '上次練習')+'</button><button class="ac-btn" data-a="skipPractice">捨棄這一輪</button></div>';
      h += '<h2 class="ac-h">學習地圖' + (L.theme ? '<small>' + esc(L.theme) + '</small>' : '') + '</h2><ol class="ac-path">' + B.chs.map(function (c, i) {
        var lock = !canUse(c), pc = chPct(c), done = pc >= 100;
        return '<li class="' + (lock ? 'lock' : done ? 'done' : '') + (here && here.id === c.id && !lock ? ' here' : '') + '"><button data-a="ch" data-v="' + esc(c.id) + '">' + ring(lock ? 0 : pc, lock ? ic('lock') : done ? ic('ok') : '<b>' + (i + 1) + '</b>') +
          '<span class="tx"><span><b>' + esc(c.n) + '</b><small>' + esc(c.sub || (c.vocab.length + ' 單字・' + c.q.length + ' 題' + (c.grammar.length ? '・' + c.grammar.length + ' 文法' : ''))) + '</small></span><em>' + (lock ? '買斷' : c.free && !OWN ? '試讀' : pc + '%') + '</em></span></button></li>';
      }).join('') + '</ol>';
      h += '<p class="ac-fine">' + esc((B.meta && B.meta.notice) || '') + '</p><div class="ac-dockgap"></div>';
      h += '<nav class="ac-dock" aria-label="工具">' + [['book', 'book', '圖鑑'], ['miss', 'miss', '錯題本'], ['games', 'game', '遊樂場'], ['teach', 'teach', 'AI 老師'], ['write', 'pen', '寫作']]
        .filter(function (t) { return !(B.trial && t[0] === 'write'); }).map(function (t) { return '<button data-a="' + t[0] + '">' + ic(t[1]) + '<span>' + t[2] + '</span></button>'; }).join('') + '</nav>';
      view.innerHTML = h;
    });
  }

  // ---------- 章節 ----------
  function chView() {
    withBank(function (B) {
      var c = curCh(B);
      if (!canUse(c)) { S.view = 'lang'; render(); buySheet('「' + c.n + '」要買斷才能學。入門和第一個等級可以免費試讀。'); return; }
      var cats = {}; c.q.forEach(function (q) { cats[q.c] = (cats[q.c] || 0) + 1; });
      var dv = due(c.vocab).length, nv = c.vocab.filter(function (v) { return !P().v[v.id]; }).length, pc = chPct(c);
      var h = top(lang(S.lang).n, 'CHAPTER');
      h += '<section class="ac-chhead">' + ring(pc, '<b>' + pc + '<i>%</i></b>', 'lg') + '<div><b class="n">' + esc(c.n) + '</b>' + (c.hint || c.sub ? '<small>' + esc(c.hint || c.sub) + '</small>' : '') + '</div></section>';
      if (c.vocab.length) h += sec('card', c.id === 'intro' || c.id === 'L0' ? '字母與發音' : '單字', '<div class="ac-row2"><button class="ac-btn pri" data-a="cards" data-v="new"' + (nv ? '' : ' disabled') + '>' + ic('card') + '學新的 · ' + nv + '</button><button class="ac-btn" data-a="cards" data-v="due"' + (dv ? '' : ' disabled') + '>複習 · ' + dv + '</button></div><button class="ac-link" data-a="book" data-v="ch">看這一章全部（' + c.vocab.length + '）</button>');
      if (c.q.length) h += sec('quiz', '練習', '<div class="ac-cats">' + Object.keys(cats).map(function (k) { return '<button data-a="quiz" data-v="' + k + '"><b>' + esc(CAT[k] || k) + '</b><small>' + cats[k] + '</small></button>'; }).join('') + '</div><button class="ac-btn wide" data-a="quiz" data-v="test">' + ic('flag') + '章節測驗（隨機 20 題）</button>');
      if (c.grammar.length) h += sec('gram', c.id === 'intro' ? '發音規則' : S.lang === 'zh' ? '觀念與辨析' : '文法教室', '<button class="ac-btn wide" data-a="gram">' + ic('gram') + c.grammar.length + ' 個重點</button>');
      if (c.read.length) h += sec('read', '閱讀殿堂', '<button class="ac-btn wide" data-a="read">' + ic('read') + c.read.length + ' 篇短文</button>');
      if (c.talk && c.talk.length) h += sec('talk', '會話練習', '<button class="ac-btn wide" data-a="talk">' + ic('talk') + c.talk.length + ' 段情境會話</button>');
      view.innerHTML = h;
    });
  }
  function sec(icon, t, b) { return '<section class="ac-sec"><h3>' + ic(icon) + esc(t) + '</h3>' + b + '</section>'; }

  // ---------- 單字卡 ----------
  // Store identifiers and decisions, never copies of the full question bank.
  function rememberPractice(type) {
    var p=P(), round=type==='cards' ? CS:QS;
    if (round.i>=round.list.length) { delete p.practice; save(); return; }
    var info={type:type,ch:S.ch,title:round.title,version:BANK[S.lang].meta?.version || ''};
    if (type==='cards') {
      info.ids=round.list.slice(round.i).map(function(v){return v.id;});
      info.done=round.done; info.flip=round.flip;
    } else {
      info.ids=round.list.map(function(q){return q.id;});
      info.answers=round.answers.slice(); info.i=round.i; info.src=round.src; info.read=round.read;
    }
    p.practice=info; save();
  }
  function restorePractice(B) {
    var p=P(), x=p.practice;
    if (!x || !Array.isArray(x.ids) || !x.ids.length || x.ids.length>10000 || x.version!==(B.meta?.version || '')) {
      toast('這一輪的教材版本已變更，請重新開始'); return;
    }
    var notFound='這一輪的內容已變更或目前無法存取，請重新開始';
    var chapter=B.chs.find(function(c){return c.id===x.ch;});
    if (x.type==='cards') {
      var words=x.ids.map(function(id){return canUse(B.index.chapters.get(id)) && B.index.words.get(id);});
      if (words.some(function(v){return !v;})) { toast(notFound); return; }
      CS={list:words,i:0,done:Number(x.done)||0,flip:!!x.flip,title:x.title};
    } else {
      if (x.type!=='quiz' || !Number.isInteger(x.i) || x.i<0 || x.i>=x.ids.length || !Array.isArray(x.answers) ||
          x.answers.length<x.i || x.answers.length>x.i+1) { toast(notFound);return; }
      var available=new Map(), reading=chapter?.read?.[x.read];
      B.chs.forEach(function(c){
        if (x.src!=='place' && !canUse(c)) return;
        c.q.forEach(function(q){ available.set(q.id,x.src==='place'?Object.assign({},q,{lv:c.id}):q); });
      });
      if (reading && canUse(chapter)) reading.q.forEach(function(q) {
        available.set(q.id,Object.assign({},q,{ps:q.ps||reading.ps,pz:q.pz||reading.pz}));
      });
      var questions=x.ids.map(function(id){return available.get(id);});
      if (questions.some(function(q){return !q;})) { toast(notFound);return; }
      var round={list:questions,i:x.i,answers:x.answers.slice(),pick:-1,ok:0,title:x.title,src:x.src,read:x.read,wrong:[],res:[]};
      for (var i=0;i<x.answers.length;i++) {
        var q=questions[i], selected=q.o.indexOf(x.answers[i]);
        if (selected<0) { toast(notFound); return; }
        var ok=selected===q.a;
        if (i===x.i) round.pick=selected;
        if (ok) round.ok++; else round.wrong.push(q);
        if (x.src==='place') round.res.push({lv:q.lv,ok:ok});
      }
      QS=round;
    }
    S.ch=x.ch; go(x.type);
  }
  var CS = null;   // { list, i, flip }
  function startCards(list, title) { if (!list.length) { toast('沒有要學的單字了'); return; } CS = { list: list, i: 0, flip: false, title: title, done: 0 }; rememberPractice('cards'); go('cards'); }
  function wsize(w) { var n = Array.from(String(w)).length; return n > 22 ? ' sm' : n > 9 ? ' md' : ''; }
  function cardsView() {
    if (!CS) { goBack(); return; }
    var v = CS.list[CS.i];
    if (!v) { view.innerHTML = top(CS.title || '單字卡') + '<div class="ac-done">' + spark() + ring(100, '<b>' + CS.done + '</b>', 'xl') + '<h3>這一輪看完了</h3><p>系統會照你的回答排好下次複習的時間<br>（1、3、7、14、30、60 天）。</p><button class="ac-btn pri" data-a="back">回去</button></div>'; return; }
    var s = P().v[v.id], L = lang(S.lang);
    var h = top(CS.title || '單字卡', (CS.i + 1) + ' / ' + CS.list.length) + prog(CS.i, CS.list.length) + '<div class="ac-stage' + (CS.flip ? ' flip' : '') + '" id="acstage"><button class="ac-card" data-a="flip" aria-label="翻面看答案">' +
      '<span class="fr"><small>' + esc(v.p || '') + (s ? ' · 看過 ' + s.n + ' 次' : ' · 新的') + '</small><b class="w' + wsize(v.w) + '" lang="' + esc(L.tts) + '">' + esc(v.w) + '</b><em>點一下翻面</em></span>' +
      '<span class="bk"><span class="w2" lang="' + esc(L.tts) + '">' + esc(v.w) + '</span>' + (v.r ? '<span class="r">' + esc(v.r) + '</span>' : '') + '<span class="m">' + esc(v.m) + '</span>' + (v.ex ? '<span class="ex"><span lang="' + esc(L.tts) + '">' + esc(v.ex) + '</span>' + (v.exz ? '<i>' + esc(v.exz) + '</i>' : '') + '</span>' : '') +
        (v.col && v.col.length ? '<span class="xt"><b>搭配</b>' + esc(v.col.join('、')) + '</span>' : '') + (v.syn && v.syn.length ? '<span class="xt"><b>近義</b>' + esc(v.syn.join('、')) + '</span>' : '') + (v.ant && v.ant.length ? '<span class="xt"><b>反義</b>' + esc(v.ant.join('、')) + '</span>' : '') + (v.note ? '<span class="xt"><b>用法</b>' + esc(v.note) + '</span>' : '') + '</span>' +
      '</button>' + (ttsOk() ? '<button class="ac-ic spk" data-a="say" data-v="' + esc(v.ex && S.lang !== 'ja' && S.lang !== 'ko' && v.lv === 'intro' ? v.ex : v.w) + '" aria-label="唸出來（裝置語音）">' + ic('spk') + '</button>' : '') + '</div>';
    h += '<div class="ac-rate' + (CS.flip ? ' on' : '') + '" id="acrate"><button class="wide" data-a="flip">看答案</button><button class="r0" data-a="rate" data-v="0">不認識<small>等等再出現</small></button><button class="r1" data-a="rate" data-v="1">有點印象<small>明天複習</small></button><button class="r2" data-a="rate" data-v="2">已掌握<small>拉長間隔</small></button></div>';
    view.innerHTML = h;
  }
  function flipCard() {
    if (!CS) return; CS.flip = !CS.flip; rememberPractice('cards');
    var st = document.getElementById('acstage'), rt = document.getElementById('acrate');
    if (st) st.classList.toggle('flip', CS.flip); if (rt) rt.classList.toggle('on', CS.flip);
  }
  function spark() { var s = ''; for (var i = 0; i < 12; i++) s += '<i style="--i:' + i + '"></i>'; return '<span class="ac-spark" aria-hidden="true">' + s + '</span>'; }
  function rateCard(k) {
    if (!CS?.list[CS.i] || !CS.flip || ![0,1,2].includes(k)) return;
    var v = CS.list[CS.i]; rateWord(v.id, k); CS.done++;
    if (k === 0 && CS.list.length - CS.i > 3) CS.list.splice(CS.i + 3 + Math.floor(Math.random() * 3), 0, v);   // 不認識：這一輪稍後再出現一次
    CS.i++; CS.flip = false; rememberPractice('cards'); cardsView();
  }

  // ---------- 練習題 ----------
  var QS = null;   // { list, i, pick, ok, wrong[], title, src }
  function startQuiz(list, title, src, reading) { if (!list.length) { toast('這裡沒有題目'); return; } QS = { list: list, i: 0, pick: -1, ok: 0, title: title, src: src || '', wrong: [], showZ: false, answers:[], read:reading }; rememberPractice('quiz'); go('quiz'); }
  function quizView() {
    if (!QS) { goBack(); return; }
    var q = QS.list[QS.i];
    if (!q) {
      var n = QS.list.length;
      view.innerHTML = top(QS.title) + '<div class="ac-done">' + (QS.ok === n ? spark() : '') + ring(pct(QS.ok, n), '<b>' + QS.ok + '<i>/' + n + '</i></b>', 'xl') + '<h3>' + (QS.ok === n ? '全對！' : QS.ok >= n * .7 ? '不錯喔' : '再練一下') + '</h3><p>' + (QS.ok === n ? '這一輪沒有錯題。' : '答錯的 ' + (n - QS.ok) + ' 題已經放進錯題本，解析在那裡看得到。') + '</p>' +
        (QS.wrong.length ? '<button class="ac-btn" data-a="redo">' + ic('quiz') + '馬上重做錯的 ' + QS.wrong.length + ' 題</button>' : '') + '<button class="ac-btn pri" data-a="back">回去</button></div>';
      if (QS.src === 'place') placeDone();
      return;
    }
    var done = QS.pick >= 0, L = lang(S.lang);
    var h = top(QS.title, (QS.i + 1) + ' / ' + QS.list.length + ' · ' + (CAT[q.c] || '')) + prog(QS.i + (done ? 1 : 0), QS.list.length) + '<div class="ac-q">';
    if (q.ps) h += '<div class="ac-pass"><p lang="' + esc(L.tts) + '">' + esc(q.ps) + '</p>' + (q.pz ? (QS.showZ ? '<p class="z">' + esc(q.pz) + '</p>' : '<button class="ac-link" data-a="showz">看' + (S.lang === 'zh' ? '白話語譯' : '中文翻譯') + '</button>') : '') + (ttsOk() ? '<button class="ac-link" data-a="say" data-v="' + esc(q.ps) + '">' + ic('spk') + '唸文章</button>' : '') + '</div>';
    h += '<p class="ac-qq">' + esc(q.q) + '</p>' + (q.hint ? '<p class="ac-hint">' + esc(q.hint) + '</p>' : '') + '<div class="ac-opts">' + q.o.map(function (o, i) {
      var cls = done ? (i === q.a ? 'ok' : i === QS.pick ? 'no' : 'dim') : '';
      return '<button class="' + cls + '" data-a="pick" data-v="' + i + '"' + (done ? ' disabled' : '') + '><i>' + 'ABCD'.charAt(i) + '</i><span>' + esc(o) + '</span></button>';
    }).join('') + '</div>';
    if (done) {
      h += '<div class="ac-exp ' + (QS.pick === q.a ? 'ok' : 'no') + '"><b>' + (QS.pick === q.a ? ic('ok') + '答對了' : '正解是 ' + 'ABCD'.charAt(q.a) + '：' + esc(q.o[q.a])) + '</b>' + (q.full ? '<p lang="' + esc(L.tts) + '">' + esc(q.full) + '</p>' : '') + (q.tr ? '<p class="z">' + esc(q.tr) + '</p>' : '') + '<p>' + esc(q.e || '').replace(/\n/g, '<br>') + '</p>' + (q.ej ? '<p class="z">' + esc(q.ej) + '</p>' : '') + '</div>' +
        '<button class="ac-btn pri wide" data-a="next">' + (QS.i + 1 < QS.list.length ? '下一題' : '看結果') + '</button>';
    }
    view.innerHTML = h + '</div>';
  }
  function pick(i) {
    var q=QS?.list[QS.i]; if (!q || QS.pick>=0 || !Number.isInteger(i) || i<0 || i>=q.o.length) return;
    QS.answers.push(q.o[i]);
    QS.pick = i; var ok = i === q.a; if (ok) QS.ok++; else QS.wrong.push(q);
    if (QS.src !== 'place') answer(q, ok); else QS.res = (QS.res || []).concat([{ lv: q.lv, ok: ok }]);
    rememberPractice('quiz'); quizView();
  }

  // ---------- 程度測驗 ----------
  function placeView() {
    withBank(function (B) {
      var chs = B.chs.filter(function (c) { return c.id !== 'special' && c.q.length; });
      var list = [];
      chs.forEach(function (c) { list = list.concat(shuffle(c.q.filter(function (q) { return q.c !== 'reading' || q.ps; })).slice(0, 3).map(function (q) { return Object.assign({}, q, { lv: c.id }); })); });
      S.view = S.back.pop() || 'lang'; startQuiz(list, '程度測驗', 'place');
    });
  }
  function placeDone() {
    var B = BANK[S.lang], res = QS.res || [], best = '';
    B.chs.forEach(function (c) { var r = res.filter(function (x) { return x.lv === c.id; }); if (r.length && r.filter(function (x) { return x.ok; }).length >= Math.ceil(r.length * 2 / 3)) best = c.id; });
    // 建議從「最後一個過關的下一章」開始
    var ids = B.chs.map(function (c) { return c.id; }), at = best ? Math.min(ids.length - 1, ids.indexOf(best) + 1) : 0, rec = B.chs[at];
    P().place = rec.id; save();
    var el = view.querySelector('.ac-done p'); if (el) el.innerHTML = '建議從「<b>' + esc(rec.n) + '</b>」開始。<br>測驗只是建議，地圖上每一章都可以自由選。';
    QS.src = '';
  }

  // ---------- 單字圖鑑 ----------
  var BK = { q: '', ch: '' };
  function bookView() {
    withBank(function (B) {
      view.innerHTML = top('單字圖鑑', BK.ch ? curCh(B).n : lang(S.lang).n) +
        '<label class="ac-search"><input id="acq" type="search" aria-label="搜尋單字、讀音、意思" placeholder="搜尋單字、讀音、意思" value="' + esc(BK.q) + '" autocomplete="off"></label>' +
        '<div id="acresults"></div>';
      bookRows();
    });
  }
  function bookRows() {
    bookFrame=0;
    var host=document.getElementById('acresults'), B=BANK[S.lang];
    if (!B || !host || S.view!=='book') return;
    var q=normal(BK.q.trim()), list=[], p=P(), size=48;
    (BK.ch ? [curCh(B)] : B.chs).filter(canUse).forEach(function(c) {
      c.vocab.forEach(function(v){ if (!q || B.index.text.get(v).includes(q)) list.push(v); });
    });
    var pages=Math.ceil(list.length/size), n=BK.page=Math.max(0,Math.min(pages-1,BK.page || 0));
    var page=list.slice(n*size,(n+1)*size);
    host.innerHTML='<p class="ac-note pad" role="status">' + (list.length ? list.length+' 個 · 已掌握的有 '+ic('ok') : '沒有符合的單字，試試其他拼法或讀音') + '</p>' +
      '<div class="ac-words">'+ page.map(function(v) {
        return '<button data-a="word" data-v="'+esc(v.id)+'"><b>'+esc(v.w)+'</b><small>'+esc(v.r?v.r+' · ':'')+esc(v.m)+'</small>' +
          (p.v[v.id]?.b>=2 ? ic('ok') : '')+'</button>';
      }).join('') + '</div>' +
      (pages>1 ? '<nav class="ac-row2 pad" aria-label="圖鑑分頁"><button class="ac-btn" data-a="wordpage" data-v="-1"'+(n?'':' disabled')+'>上一頁</button><span class="ac-note" aria-live="polite">'+(n+1)+' / '+pages+
       '</span><button class="ac-btn" data-a="wordpage" data-v="1"'+(n+1<pages?'':' disabled')+'>下一頁</button></nav>' : '');
  }
  function wordSheet(id) {
    var B=BANK[S.lang], v=B.index.words.get(id);
    if (!canUse(B.index.chapters.get(id))) return;
    if (!v) return;
    var s = P().v[id];
    sheet('<div class="ac-form"><small class="ac-k">' + esc(v.p || '') + '</small><h3 class="ac-ft ' + (Array.from(String(v.w)).length > 9 ? 'mid' : 'big') + '">' + esc(v.w) + '</h3>' + (v.r ? '<p class="ac-r">' + esc(v.r) + '</p>' : '') + '<p class="ac-m">' + esc(v.m) + '</p>' +
      (v.ex ? '<p class="ac-ex">' + esc(v.ex) + (v.exz ? '<br><i>' + esc(v.exz) + '</i>' : '') + '</p>' : '') + (v.note ? '<p class="ac-note">' + esc(v.note) + '</p>' : '') +
      '<p class="ac-note">' + (s ? '看過 ' + s.n + ' 次 · ' + (s.b >= 2 ? '已掌握' : '學習中') + ' · 下次複習 ' + new Date(s.due).toLocaleDateString() : '還沒學過') + '</p></div>',
      '<div class="ac-foot">' + (ttsOk() ? '<button class="ac-btn" data-a="say" data-v="' + esc(v.w) + '">' + ic('spk') + '唸出來</button>' : '') + '<button class="ac-btn pri" data-a="close">好</button></div>', v.w);
  }

  // ---------- 文法 ----------
  function gramView() {
    withBank(function (B) {
      var c = curCh(B), L = lang(S.lang), intro = c.id === 'intro';
      view.innerHTML = top(intro ? '發音規則' : S.lang === 'zh' ? '觀念與辨析' : '文法教室', c.n) + '<div class="ac-gram">' + c.grammar.map(function (g, i) {
        var n = g.key ? c.q.filter(function (x) { return x.g === g.key; }).length : g.q ? 1 : 0;
        return '<article><h3><i>' + (i + 1) + '</i>' + esc(g.pat || '文法') + '</h3><p>' + esc(g.e) + '</p>' + (g.ex ? '<p class="ex" lang="' + esc(L.tts) + '">' + esc(g.ex) + '</p>' : '') + (g.exz ? '<p class="z">' + esc(g.exz) + '</p>' : '') +
          (n ? '<button class="ac-link" data-a="gq" data-v="' + esc(g.key || g.q.id) + '">' + ic('quiz') + (n > 1 ? '練習這個重點（' + n + ' 題）' : '練習這一題') + '</button>' : '') + '</article>';
      }).join('') + '</div><div class="ac-q"><button class="ac-btn pri wide" data-a="quiz" data-v="' + (intro && B.course ? 'alpha' : 'grammar') + '">' + ic('quiz') + '這一章的全部練一次</button></div>';
    });
  }
  // ---------- 閱讀 ----------
  function readView() {
    withBank(function (B) {
      var c = curCh(B), L = lang(S.lang);
      view.innerHTML = top('閱讀殿堂', c.n) + '<div class="ac-gram">' + c.read.map(function (r, i) {
        return '<article><h3><i>' + (i + 1) + '</i>' + esc(r.t && !/^KO-R/.test(r.t) ? r.t : '短文 ' + (i + 1)) + '</h3><p class="ex" lang="' + esc(L.tts) + '">' + esc(r.ps) + '</p>' + (r.pz ? '<details><summary>' + (S.lang === 'zh' ? '白話語譯' : '中文翻譯') + '</summary><p class="z">' + esc(r.pz) + '</p></details>' : '') +
          '<div class="ac-row2">' + (ttsOk() ? '<button class="ac-btn" data-a="say" data-v="' + esc(r.ps) + '">' + ic('spk') + '唸</button>' : '') + (r.q.length ? '<button class="ac-btn pri" data-a="rq" data-v="' + i + '">做題（' + r.q.length + '）</button>' : '') + '</div></article>';
      }).join('') + '</div>';
    });
  }
  // ---------- 會話 ----------
  function talkView() {
    withBank(function (B) {
      var c = curCh(B), L = lang(S.lang);
      view.innerHTML = top('會話練習', c.n) + '<p class="ac-note pad">先看情境、自己唸一次，再點喇叭聽裝置語音。想實際對話，可以把情境丟給 AI 老師陪你練。</p><div class="ac-talks">' + (c.talk || []).map(function (d, i) {
        var who = {};
        return '<article><h3><i>' + (i + 1) + '</i>' + esc(d.t) + '</h3>' + d.lines.map(function (l) {
          if (who[l[0]] == null) who[l[0]] = Object.keys(who).length;
          return '<div class="ln ' + (who[l[0]] % 2 ? 'b' : 'a') + '"><small>' + esc(l[0]) + '</small><p lang="' + esc(L.tts) + '">' + esc(l[1]) + '</p>' + (l[2] ? '<p class="z">' + esc(l[2]) + '</p>' : '') + (ttsOk() ? '<button class="ac-mini" data-a="say" data-v="' + esc(l[1]) + '" aria-label="唸這一句">' + ic('spk') + '</button>' : '') + '</div>';
        }).join('') + '</article>';
      }).join('') + '</div>';
    });
  }

  // ---------- 錯題本 ----------
  function missView() {
    withBank(function (B) {
      var p = P(), byId = B.index.questions;
      var ids = Object.keys(p.mis).filter(function (id) { return byId[id]; }).sort(function (a, b) { return (p.mis[b].at || 0) - (p.mis[a].at || 0); });
      var groups = {}; ids.forEach(function (id) { var c = p.mis[id].c || byId[id].c; (groups[c] = groups[c] || []).push(id); });
      var h = top('錯題本', lang(S.lang).n + ' · ' + ids.length + ' 題');
      if (!ids.length) { view.innerHTML = h + '<div class="ac-empty"><p>沒有錯題。答錯的題會自動收進來，連續答對兩次就會拿掉（加星號的會留著）。</p></div>'; return; }
      h += '<div class="ac-row2 pad"><button class="ac-btn pri" data-a="mredo" data-v="">' + ic('quiz') + '全部重測</button><button class="ac-btn" data-a="mredo" data-v="rep">反覆出錯的</button></div>';
      Object.keys(groups).forEach(function (c) {
        h += '<h2 class="ac-h">' + esc(CAT[c] || c) + '<small>' + groups[c].length + ' 題 · <button class="ac-link in" data-a="mredo" data-v="c:' + c + '">重測這類</button></small></h2><div class="ac-miss">' + groups[c].slice(0, 60).map(function (id) {
          var q = byId[id], m = p.mis[id];
          return '<div><button class="st' + (m.star ? ' on' : '') + '" data-a="mstar" data-v="' + esc(id) + '" aria-label="收藏" aria-pressed="' + !!m.star + '">' + ic('star') + '</button><span><b>' + esc(q.q) + '</b><small>正解：' + esc(q.o[q.a]) + (m.n >= 2 ? ' · <em>錯了 ' + m.n + ' 次</em>' : '') + '</small><small>' + esc(q.e || '') + '</small></span></div>';
        }).join('') + '</div>';
      });
      view.innerHTML = h;
    });
  }

  // ---------- 遊戲 ----------
  var GAMES = [['flip', '翻牌記憶', '單字和意思配成一對', true], ['match', '單字消消樂', '原文和翻譯配對消除', true], ['bubble', '單字泡泡', '點破寫著正確答案的泡泡'], ['spell', '拼字工坊', '照意思把字排回去'], ['listen', '聽力音樂盒', '聽裝置唸，選出聽到的字']];
  var GM=null, gT=0, spoken=null;
  function stopGame() {
    clearTimeout(gT); gT=0;
    if (spoken) { spoken=null; try { speechSynthesis.cancel(); } catch (_) {} }
  }
  function gameTime() { return GM.elapsed+(GM.started===null ? 0 : Math.max(0,performance.now()-GM.started)); }
  function rememberGame() {
    if (!GM || GM.ended) return;
    var g=GM;
    P().gameSave={id:g.id, ch:S.ch, version:BANK[S.lang].meta?.version || '', score:g.score,
      elapsed:gameTime(),round:g.round, moves:g.moves,got:g.got,sel:g.sel,res:g.res,
      words:g.vs.map(v=>v.id), cards:g.cards?.map(c=>[c.k,c.w]), open:g.open,
      right:g.right?.map(v=>v.id), opts:g.opts?.map(v=>v.id), parts:g.parts?.map(p=>p.i),
      put:g.put?.map(p=>g.parts.indexOf(p))};
    save();
  }
  function pauseGame() {
    if (!GM || GM.ended || GM.started===null) return;
    stopGame();
    GM.elapsed=gameTime(); GM.started=null; rememberGame();
    if (!sleeping) flushProgress();
  }
  function resumeGame(B) {
    var stored=P().gameSave, meta=GAMES.find(x=>x[0]===stored?.id);
    if (!stored || !meta || (!OWN && !meta[3]) || (stored.id==='listen' && !ttsOk())) { toast('目前無法使用這一局的教材或語音');return; }
    try {
      if (stored.version!==(B.meta?.version || '') || !Array.isArray(stored.words) || !stored.words.length || stored.words.length>10000) throw Error();
      function word(id) {
        if (!B.index.words.has(id) || !canUse(B.index.chapters.get(id))) throw Error();
        var v=B.index.words.get(id);
        return stored.id==='spell' ? Object.assign({},v,{sw:spellWord(v.w)}) : v;
      }
      var g={id:stored.id,n:meta[1],vs:stored.words.map(word),score:Math.max(0,Number(stored.score)||0),
        elapsed:Math.max(0,Number(stored.elapsed)||0),round:Math.max(0,Math.floor(stored.round||0)), started:performance.now(),
        moves:Math.max(0,Number(stored.moves)||0),got:stored.got || {},sel:stored.sel,res:stored.res};
      if (g.id==='flip') {
        g.open=stored.open;
        g.cards=stored.cards.map(([id,w])=>({k:id,w:w,t:w ? word(id).w:word(id).m}));
        if (g.cards.length!==g.vs.length*2 || !Array.isArray(g.open) || g.open.length>2 || g.open.some(i=>!g.cards[i])) throw Error();
      } else if (g.id==='match') {
        g.left=g.vs; g.right=stored.right.map(word);
        if (g.left.length!==g.right.length) throw Error();
      } else {
        g.cur=g.vs[(g.round-1)%g.vs.length];
        if (!g.cur) throw Error();
        if (g.id==='spell') {
          var bits=chars(g.cur.sw);
          g.parts=stored.parts.map(i=>({i:i,c:bits[i]})); g.put=stored.put.map(i=>g.parts[i]);
          if (g.put.some(v=>!v) || g.parts.some(v=>!v.c) || bits.length!==g.parts.length) throw Error();
        } else g.opts=stored.opts.map(word);
      }
      GM=g; S.ch=stored.ch; go('game');
    } catch (_) { toast('教材版本或存檔已變動，請重新開局'); }
  }
  function scheduleTurn() {
    if (!GM || GM.ended || GM.started===null || sleeping || gT) return;
    var g=GM;
    if (g.id==='flip' && g.open.length===2) {
      var x=g.cards[g.open[0]], y=g.cards[g.open[1]];
      gT=setTimeout(function() {
        gT=0;
        if (GM!==g || S.view!=='game' || sleeping || g.started===null || g.ended) return;
        if (x.k===y.k && x.w!==y.w && !g.got[x.k]) { g.got[x.k]=1;g.score+=10;rateSeen(x.k); }
        g.open=[]; gameView();
      },x.k===y.k ? 300:800);
    } else if (g.id==='listen' && !g.res && g.lastSpoken!==g.round) {
      var round=g.round;
      gT=setTimeout(function(){
        gT=0;
        if (GM!==g || S.view!=='game' || sleeping || g.started===null || g.ended || g.round!==round || g.res) return;
        g.lastSpoken=round; say(g.cur.w);
      },250);
    }
  }
  function gamesView() {
    withBank(function (B) {
      var c = curCh(B), GI = { flip: 'card', match: 'grid', bubble: 'bub', spell: 'pen', listen: 'spk' };
      var last=P().gameSave, saved=GAMES.find(x=>x[0]===last?.id);
      view.innerHTML = top('語言遊樂場', lang(S.lang).n) +
        (saved ? '<div class="ac-row2 pad"><button class="ac-btn pri" data-a="continueGame">繼續 · '+esc(saved[1])+' · '+esc(last.score)+' 分</button><button class="ac-btn" data-a="dropGame">捨棄這一局</button></div>' : '') + '<p class="ac-note pad">用「' + esc(c.n) + '」的單字玩（在學習地圖換章節就會換字）。不扣體力、不用看廣告。</p><div class="ac-games">' + GAMES.map(function (g) {
        var lock = !OWN && !g[3], off = g[0] === 'listen' && !ttsOk();
        return '<button data-a="game" data-v="' + g[0] + '"' + (off ? ' disabled' : '') + '><span class="gi">' + ic(GI[g[0]]) + '</span><b>' + esc(g[1]) + (lock ? ' ' + ic('lock') : '') + '</b><small>' + esc(off ? '這台裝置沒有語音，玩不了' : g[2]) + '</small><em>' + (lock ? '買斷後開放' : '最高 ' + (P().gm[g[0]] || 0)) + '</em></button>';
      }).join('') + '</div><p class="ac-fine">目前開放 5 種，其他遊戲之後陸續加入。</p>';
    });
  }
  // 拼字：有冠詞的名詞只拼名詞本身；有空白的片語不拿來拼
  function spellWord(w) { var s = String(w).replace(/^(der|die|das|le|la|les|un|une|el|los|las|il|lo|gli|uno|una|o|a|os|as|um|uma|i)\s+/i, '').replace(/^(l'|un')/i, '').replace(/（.*?）$/, ''); return /\s/.test(s) || chars(s).length > 12 || chars(s).length < 2 ? '' : s; }
  function chars(s) { try { return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(String(s)), function (x) { return x.segment; }); } catch (e) { return Array.from(String(s)); } }
  function pool(B) { var c = curCh(B), v = c.vocab.filter(function (x) { return x.w && x.m && Array.from(x.w).length <= 12; }); return v.length >= 6 ? v : [].concat.apply([], B.chs.filter(canUse).map(function (x) { return x.vocab; })).filter(function (x) { return x.w && x.m; }); }
  function startGame(id) {
    var g = GAMES.filter(function (x) { return x[0] === id; })[0];
    if (!g) return;
    if (!OWN && !g[3]) { buySheet('「' + g[1] + '」要買斷才能玩。翻牌記憶和單字消消樂可以免費玩。'); return; }
    var B = BANK[S.lang], vs = shuffle(pool(B));
    if (id === 'spell') { vs = vs.map(function (x) { return Object.assign({}, x, { sw: spellWord(x.w) }); }).filter(function (x) { return x.sw; }); if (vs.length < 3) { toast('這一章沒有適合拼字的單字，換一章試試'); return; } }
    if (vs.length<2) { toast('這個章節的單字不足，請換一章');return; }
    if (id==='flip' || id==='match') vs=vs.slice(0,id==='flip' ? 6 : 5);
    GM = { id:id,n:g[1],vs:vs,score:0,round:0,elapsed:0,started:performance.now() };
    if (id === 'flip') { var six = vs.slice(0, 6); GM.cards = shuffle(six.map(function (v) { return { k: v.id, t: v.w, w: 1 }; }).concat(six.map(function (v) { return { k: v.id, t: v.m, w: 0 }; }))); GM.open = []; GM.got = {}; GM.moves = 0; }
    if (id === 'match') { GM.left = vs.slice(0, 5); GM.sel = null; GM.got = {}; GM.right = shuffle(GM.left.slice()); }
    if (id === 'bubble' || id === 'listen' || id === 'spell') nextRound();
    go('game');
  }
  function nextRound() {
    var vs = GM.vs; GM.round++; var v = vs[(GM.round - 1) % vs.length];
    GM.cur = v; GM.res = null;
    if (GM.id === 'spell') { GM.parts = shuffle(chars(v.sw || v.w).map(function (ch, i) { return { c: ch, i: i }; })); GM.put = []; }
    else { var wrong = shuffle(vs.filter(function (x) { return x.id !== v.id && x.w !== v.w; })).slice(0, GM.id === 'bubble' ? 5 : 3); GM.opts = shuffle(wrong.concat([v])); }
    clearTimeout(gT);gT=0;
  }
  function gameView() {
    if (!GM) { goBack(); return; }
    var paused=GM.started===null && !GM.ended;
    var h=top(GM.n,'分數 '+GM.score, paused || GM.ended ? '' : '<button class="ac-link" data-a="g-pause">暫停</button>'),L=lang(S.lang);
    if (paused) {
      var rule=GAMES.find(x=>x[0]===GM.id);
      view.innerHTML=h+'<section class="ac-done sm"><b>已暫停</b><p>'+esc(rule[2])+' · '+GM.score+' 分</p>'+
        '<button class="ac-btn pri wide" data-a="g-continue">繼續遊戲</button><button class="ac-btn wide" data-a="back">儲存並返回</button></section>';
      return;
    }
    if (GM.ended) { view.innerHTML=h+winHtml(GM.resultText); return; }
    if (GM.id === 'flip') {
      h += '<p class="ac-note pad">翻開兩張：單字和它的意思是一對。步數 ' + GM.moves + '</p><div class="ac-flip">' + GM.cards.map(function (c, i) {
        var on = GM.open.indexOf(i) >= 0 || GM.got[c.k];
        return '<button data-a="g-flip" data-v="' + i + '" class="' + (GM.got[c.k] ? 'got' : on ? 'on' : '') + '"' + (GM.got[c.k] ? ' disabled' : '') + '>' + (on ? '<span' + (c.w ? ' lang="' + esc(L.tts) + '"' : '') + '>' + esc(c.t) + '</span>' : '<i>?</i>') + '</button>';
      }).join('') + '</div>';
      if (Object.keys(GM.got).length === GM.vs.length) h += winHtml('用了 ' + GM.moves + ' 步');
    } else if (GM.id === 'match') {
      h += '<p class="ac-note pad">先點左邊的字，再點右邊的意思。</p><div class="ac-match"><div>' + GM.left.map(function (v) { return '<button data-a="g-ml" data-v="' + esc(v.id) + '" class="' + (GM.got[v.id] ? 'got' : GM.sel === v.id ? 'sel' : '') + '"' + (GM.got[v.id] ? ' disabled' : '') + ' lang="' + esc(L.tts) + '">' + esc(v.w) + '</button>'; }).join('') +
        '</div><div>' + GM.right.map(function (v) { return '<button data-a="g-mr" data-v="' + esc(v.id) + '" class="' + (GM.got[v.id] ? 'got' : '') + '"' + (GM.got[v.id] ? ' disabled' : '') + '>' + esc(v.m) + '</button>'; }).join('') + '</div></div>';
      if (Object.keys(GM.got).length === GM.left.length) h += winHtml('全部配對完成');
    } else if (GM.id === 'bubble' || GM.id === 'listen') {
      var v = GM.cur;
      h += GM.id === 'bubble' ? '<p class="ac-big">' + esc(v.m) + '</p><p class="ac-note pad">點破寫著這個意思的字</p>' : '<div class="ac-center"><button class="ac-btn pri" data-a="say" data-v="' + esc(v.w) + '">' + ic('spk') + '再聽一次</button></div><p class="ac-note pad">選出聽到的字（裝置語音）</p>';
      h += '<div class="' + (GM.id === 'bubble' ? 'ac-bubbles' : 'ac-opts') + '">' + GM.opts.map(function (o, i) {
        var cls = GM.res ? (o.id === v.id ? 'ok' : GM.res === o.id ? 'no' : 'dim') : '';
        return '<button class="' + cls + '" data-a="g-pick" data-v="' + esc(o.id) + '" style="--d:' + (i * 0.4) + 's"' + (GM.res ? ' disabled' : '') + ' lang="' + esc(L.tts) + '"><span>' + esc(o.w) + '</span></button>';
      }).join('') + '</div>' + (GM.res ? '<div class="ac-exp ' + (GM.res === v.id ? 'ok' : 'no') + '"><b>' + esc(v.w) + (v.r ? '（' + esc(v.r) + '）' : '') + '</b><p>' + esc(v.m) + '</p></div><button class="ac-btn pri wide" data-a="g-next">下一個</button>' : '');
    } else if (GM.id === 'spell') {
      var w = GM.cur;
      h += '<p class="ac-big">' + esc(w.m) + '</p>' + (w.r && w.r !== w.w ? '<p class="ac-note pad">讀音：' + esc(w.r) + '</p>' : '') + '<div class="ac-slots" lang="' + esc(L.tts) + '">' + chars(w.sw || w.w).map(function (_, i) { var p = GM.put[i]; return '<span class="' + (GM.res ? (GM.res === 'ok' ? 'ok' : 'no') : '') + '">' + (p ? esc(p.c) : '') + '</span>'; }).join('') + '</div>' +
        '<div class="ac-tiles" lang="' + esc(L.tts) + '">' + GM.parts.map(function (p, i) { var used = GM.put.indexOf(p) >= 0; return '<button data-a="g-tile" data-v="' + i + '"' + (used || GM.res ? ' disabled' : '') + '>' + esc(p.c) + '</button>'; }).join('') + '</div>' +
        (GM.res ? '<div class="ac-exp ' + GM.res + '"><b>' + esc(w.w) + '</b><p>' + esc(w.m) + '</p></div><button class="ac-btn pri wide" data-a="g-next">下一個</button>' : '<div class="ac-row2 pad"><button class="ac-btn" data-a="g-undo">退一格</button></div>');
    }
    if (GM.round && GM.res) h+='<button class="ac-btn wide" data-a="g-end">結算這一輪</button>';
    view.innerHTML=h;
    if (GM.ended) view.querySelector('[data-a="g-pause"]')?.remove();
    rememberGame(); scheduleTurn();
  }
  function winHtml(t) {
    if (!GM.ended) {
      GM.elapsed=gameTime(); GM.started=null; GM.ended=true; GM.resultText=t;
      stopGame(); best(); delete P().gameSave; save(); flushProgress();
    }
    return '<div class="ac-done sm"><b>完成！</b><p>' + esc(t) + ' · ' + Math.round(GM.elapsed/1000) + ' 秒</p><button class="ac-btn pri" data-a="game" data-v="' + GM.id + '">再玩一次</button></div>'; }
  function best() { var p = P(); if (GM.score > (p.gm[GM.id] || 0)) { p.gm[GM.id] = GM.score; save(); } }
  function gameAct(a, v) {
    if (GM.ended || sleeping || S.view!=='game') return;
    if (a==='g-continue' && GM.started===null) { GM.started=performance.now(); gameView(); return; }
    if (GM.started===null) return;
    if (a==='g-pause') { pauseGame(); gameView(); return; }
    if (a==='g-end' && GM.res) { winHtml('完成 '+GM.round+' 題 · '+GM.score+' 分'); gameView(); return; }
    if (a === 'g-flip') {
      var i = +v, c = GM.cards[i]; if (GM.open.length >= 2 || GM.open.indexOf(i) >= 0) return;
      if (!c || GM.got[c.k]) return;
      GM.open.push(i); if (GM.open.length===2) GM.moves++;
      gameView();
    } else if (a === 'g-ml') { GM.sel = v; gameView(); }
    else if (a === 'g-mr') {
      if (!GM.sel) { toast('先點左邊的字'); return; }
      if (GM.sel === v) { GM.got[v] = 1; GM.score += 10; rateSeen(v); } else { GM.score = Math.max(0, GM.score - 2); toast('不是這個，再試一次'); }
      GM.sel = null; gameView();
    } else if (a === 'g-pick') { if (GM.res || !GM.opts.some(o=>o.id===v)) return; GM.res = v; if (v === GM.cur.id) { GM.score += 10; rateSeen(v); } best(); gameView(); }
    else if (a === 'g-next') { if (!GM.res) return; nextRound(); gameView(); }
    else if (a === 'g-tile') {
      if (GM.res || !GM.parts[+v] || GM.put.includes(GM.parts[+v])) return;
      GM.put.push(GM.parts[+v]);
      if (GM.put.length === GM.parts.length) { var ok = GM.put.map(function (p) { return p.c; }).join('') === (GM.cur.sw || GM.cur.w); GM.res = ok ? 'ok' : 'no'; if (ok) { GM.score += 10; rateSeen(GM.cur.id); } best(); }
      gameView();
    } else if (a === 'g-undo') { GM.put.pop(); gameView(); }
  }
  // 遊戲裡配對成功：當作看過一次（不改複習排程）
  function rateSeen(id) { var p = P(), s = p.v[id]; if (s) { s.n++; } bump(); save(); }

  // ---------- 發音（裝置語音） ----------
  function ttsOk() { try { return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'; } catch (e) { return false; } }
  function say(t) {
    if (!ttsOk() || !t) return;
    try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(String(t).slice(0, 400)); u.lang = lang(S.lang).tts; u.rate = (ST.rate || 0.9); spoken=u; u.onend=u.onerror=function(){if (spoken===u) spoken=null;}; speechSynthesis.speak(u); } catch (e) { /* 略過 */ }
  }

  // ---------- AI 私人老師 ----------
  var STYLES = [['gentle', '溫柔型', '零基礎・日常會話・背單字：依你的程度放慢說明，耐心給例句'], ['strict', '嚴謹型', '文法・檢定：詳細指出語序、助詞、時態的錯，給正解和相似題'], ['lively', '活潑型', '口語・遊戲式：用生活情境和有趣的例句教'], ['literary', '文學型', '閱讀・作文：逐句分析文章、修辭和用法']];
  var TC = lsJson(CHAT, {}); if (!TC || typeof TC !== 'object') TC = {};
  function tc() { var t = TC[S.lang]; if (!t) t = TC[S.lang] = { style: 'gentle', mode: 'bi', fix: 'now', cid: '', log: [] }; return t; }
  var CHARS=null, TBUSY=false, lesson, drafts=W.draftStore?.('academy',1500);
  function draftKey(w) { return JSON.stringify([whoOpened,S.lang,w?.p || 'teacher']); }
  function endLesson(job,restore) {
    if (job!==lesson) return;
    lesson=null;
    if (job.chat) {
      TBUSY=false;
      if (restore && job.chat.log.at(-1)===job.pending) {
        job.chat.log.pop();
        if (whoOpened===identity()) lsSet(CHAT,TC);
      }
    } else job.work.busy=false;
  }
  function cancelLesson() {
    if (!lesson) return;
    var job=lesson;
    job.controller.abort(); endLesson(job,true);
  }
  function activeLesson(job) {
    return job===lesson && !job.controller.signal.aborted && S.lang===job.lang && whoOpened===identity();
  }
  function teachView() {
    if (!OWN) { S.view = S.back.pop() || 'lang'; render(); buySheet('AI 私人老師要買斷才能用（每次對話用你的 AI 額度）。'); return; }
    var t = tc(), L = lang(S.lang), st = STYLES.filter(function (s) { return s[0] === t.style; })[0] || STYLES[0];
    if (CHARS === null) { CHARS = []; api('/api/characters').then(function (l) { CHARS = (Array.isArray(l) ? l : []).slice(0, 30); if (S.view === 'teach') teachView(); }, function () { CHARS = []; }); }
    var who = (CHARS || []).filter(function (c) { return c.id === t.cid; })[0], av = '<i class="av" aria-hidden="true">' + esc(who ? Array.from(who.name)[0] : L.glyph) + '</i>';
    var tips = S.lang === 'zh' ? ['出 5 題成語辨析考我', '「差強人意」到底是好還是不好？', '帶我賞析一首唐詩'] : ['教我這個程度最重要的一個文法', '用我錯過的單字出 5 題考我', '陪我練習在餐廳點餐的對話'];
    var h = top((who ? who.name : st[1] + '老師') + '的' + L.n + '課', 'PRIVATE TUTOR', '<button class="ac-ic" data-a="tset" aria-label="老師設定">' + ic('teach') + '</button>');
    h += '<div class="ac-chat" id="acchat">' + (t.log.length ? '' : '<p class="ac-note pad">想學什麼都可以問，老師會記得你的錯題和程度。可以從這幾個開始：</p><div class="ac-tips">' + tips.map(function (x) { return '<button data-a="tip" data-v="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>') + t.log.map(function (m) {
      return '<div class="' + (m.r === 'u' ? 'me' : 'te') + '">' + (m.r === 'u' ? '' : av) + '<p>' + esc(m.t).replace(/\n/g, '<br>') + '</p></div>';
    }).join('') + (TBUSY ? '<div class="te busy">' + av + '<p>老師正在寫…</p></div>' : '') + '</div>' +
      '<div class="ac-in"><label class="sr" for="acin">對老師說</label><textarea id="acin" rows="1" maxlength="600" placeholder="問老師' + (S.lang === 'zh' ? '' : '，或用' + esc(L.n) + '說說看') + '…"' + (TBUSY ? ' disabled' : '') + '></textarea><button class="ac-ic pri" data-a="tsend" aria-label="送出"' + (TBUSY ? ' disabled' : '') + '>' + ic('send') + '</button></div>';
    view.innerHTML = h;
    var ch = document.getElementById('acchat'); if (ch) ch.scrollTop = ch.scrollHeight;
    if (!TBUSY) document.getElementById('acin').value=drafts?.get(draftKey()) || '';
    else ch.insertAdjacentHTML('afterend','<button class="ac-btn" data-a="cancelLesson">停止回覆</button>');
  }
  function teachSet() {
    var t = tc();
    sheet('<div class="ac-form"><h3 class="ac-ft">老師設定</h3><p class="ac-note">個性只影響說話方式；教學內容一律要正確，答錯也不會被嘲笑。</p>' +
      '<h4 class="ac-sub">教學風格</h4><div class="ac-radio">' + STYLES.map(function (s) { return '<label><input type="radio" name="tst" value="' + s[0] + '"' + (t.style === s[0] ? ' checked' : '') + '><span><b>' + s[1] + '</b><small>' + esc(s[2]) + '</small></span></label>'; }).join('') + '</div>' +
      '<h4 class="ac-sub">請誰來當老師</h4><div class="ac-radio"><label><input type="radio" name="tch" value=""' + (!t.cid ? ' checked' : '') + '><span><b>學院老師</b><small>照上面的風格</small></span></label>' + (CHARS || []).map(function (c) { return '<label><input type="radio" name="tch" value="' + esc(c.id) + '"' + (t.cid === c.id ? ' checked' : '') + '><span><b>' + esc(c.name) + '</b><small>用 TA 的個性上課</small></span></label>'; }).join('') + '</div>' +
      '<h4 class="ac-sub">上課方式</h4><div class="ac-radio row"><label><input type="radio" name="tmo" value="bi"' + (t.mode !== 'full' ? ' checked' : '') + '><span>雙語授課</span></label><label><input type="radio" name="tmo" value="full"' + (t.mode === 'full' ? ' checked' : '') + '><span>全外語</span></label></div>' +
      '<div class="ac-radio row"><label><input type="radio" name="tfx" value="now"' + (t.fix !== 'end' ? ' checked' : '') + '><span>即時糾錯</span></label><label><input type="radio" name="tfx" value="end"' + (t.fix === 'end' ? ' checked' : '') + '><span>說完再一起改</span></label></div>' +
      '<label class="ac-fld"><span>發音速度</span><input id="acrate" type="range" min="0.6" max="1.2" step="0.1" value="' + (ST.rate || 0.9) + '"></label></div>',
      '<div class="ac-foot"><button class="ac-btn danger" data-a="tclear">清除這堂課的對話</button><button class="ac-btn pri" data-a="tsave">好</button></div>', '老師設定');
  }
  function profileOf(c) {
    var d = (c && c.data) || {}, out = [];
    [['personality', '個性'], ['speech', '說話方式'], ['tagline', '一句話介紹'], ['occupation', '職業']].forEach(function (k) { var v = d[k[0]]; if (typeof v === 'string' && v.trim()) out.push(k[1] + '：' + v.trim().slice(0, 200)); else if (v && typeof v === 'object') { var s = JSON.stringify(v).slice(0, 200); out.push(k[1] + '：' + s); } });
    return out.join('\n');
  }
  function teachSend(text) {
    text = String(text || '').trim(); if (!text || TBUSY) return;
    var t = tc(), L = lang(S.lang), B = BANK[S.lang], st = STYLES.filter(function (s) { return s[0] === t.style; })[0] || STYLES[0], who = (CHARS || []).filter(function (c) { return c.id === t.cid; })[0];
    var p=P(), byId=B ? B.index.questions : {};
    var weak = Object.keys(p.mis).filter(function (id) { return byId[id]; }).slice(-8).map(function (id) { var q = byId[id]; return q.q + ' → 正解 ' + q.o[q.a]; });
    var lv = p.place ? (B && B.chs.filter(function (c) { return c.id === p.place; })[0] || {}).n : '';
    var sys = (S.lang === 'zh' ? '你是國文老師，教使用者成語、古典詩詞和文言文。用繁體中文上課；引用原文、作者、出處一定要正確，不確定就說不確定' : '你是語言老師，教使用者' + L.n + '。用繁體中文' + (t.mode === 'full' ? '時盡量少，主要用' + L.n + '上課（使用者看不懂時再補中文）' : '和' + L.n + '雙語上課')) + '。\n' +
      (who ? '你是「' + who.name + '」，照這個角色的個性和說話方式上課：\n' + profileOf(who) + '\n上課時以老師身分為主，不談戀愛、不撒嬌。\n' : '教學風格：' + st[1] + '（' + st[2] + '）。\n') +
      '原則（一定要遵守）：\n- 教的內容一定要正確；不確定就說不確定，不要編造規則或用法。\n- 使用者答錯或寫錯時' + (t.fix === 'end' ? '先回應內容，最後再統一列出要改的地方' : '直接指出錯在哪、給正確說法和原因') + '；不嘲笑、不羞辱，就算角色個性毒舌也一樣。\n' +
      '- 一次教一個重點，給 1～3 個例句（原文＋翻譯' + (S.lang === 'ja' ? '＋假名讀音' : S.lang === 'ko' ? '' : '') + '）。可以出小題目讓使用者回答。\n- 回覆 300 字以內。\n' +
      (lv ? '使用者的程度：大約「' + lv + '」。\n' : '') + (weak.length ? '使用者最近答錯的題（可以拿來複習）：\n' + weak.join('\n') + '\n' : '');
    var hist = t.log.slice(-12).map(function (m) { return (m.r === 'u' ? '學生：' : '老師：') + m.t; }).join('\n');
    var job=lesson={controller:new AbortController(),lang:S.lang,chat:t,pending:{r:'u',t:text}};
    drafts?.set(draftKey(),text);
    t.log.push(job.pending); TBUSY=true; teachView();
    api('/api/ai/design', { signal:job.controller.signal, body: { system: sys, prompt: (hist ? '【前面的對話】\n' + hist + '\n\n' : '') + '學生：' + text + '\n\n老師：', maxTokens: 900, len: 'detailed', timeoutMs: 120000 } }).then(function (r) {
      if (!activeLesson(job)) return;
      var out = String((r && r.text) || '').replace(/^\s*老師[:：]/, '').trim(); if (!out) throw new Error('老師沒有回應，再試一次');
      t.log.push({r:'t',t:out}); if (t.log.length>80) t.log=t.log.slice(-80);
      endLesson(job,false);
      if (lsSet(CHAT,TC)) drafts?.set(draftKey(),'');
      else toast('對話未儲存，請先保留回覆');
      if (S.view==='teach') teachView();
    }).catch(function (e) {
      if (!activeLesson(job)) return;
      endLesson(job,true);
      if (S.view === 'teach') { teachView(); var i = document.getElementById('acin'); if (i) i.value = text; } toast((e && e.message) || '老師沒有回應'); });
  }

  // ---------- 寫作工作室 ----------
  var JA_WRITE = [
    { lv: 'N5', p: '自己紹介をしてください。', z: '用 3 句日文自我介紹（名字、身分、喜歡的東西）。' },
    { lv: 'N5', p: '昨日、何をしましたか。', z: '用過去式寫昨天做了哪些事（3～4 句）。' },
    { lv: 'N4', p: '週末の予定を書いてください。', z: '寫週末的計畫，試著用「〜つもりです」「〜たいです」。' },
    { lv: 'N3', p: '好きな季節とその理由', z: '寫你喜歡的季節和理由，用「〜から」「〜ので」連接。' },
    { lv: 'N2', p: 'オンライン授業の長所と短所', z: '寫線上課程的優缺點，至少用一個「〜一方で」。' },
    { lv: 'N1', p: '言葉の変化について、あなたの考え', z: '寫你對語言變化的看法（150 字左右），試著用「〜であれ」「〜に至るまで」。' }
  ];
  // 課程語言共用的寫作題（照等級）；國文另外一組
  var GEN_WRITE = [
    { lv: 'A1', p: '自我介紹', z: '用 3～4 句介紹自己：名字、從哪裡來、做什麼、喜歡什麼。' },
    { lv: 'A1', p: '我的一天', z: '寫你平常一天做的事（起床、吃飯、上班或上課），4～5 句。' },
    { lv: 'A2', p: '上個週末', z: '用過去的說法寫上個週末做了什麼，5～6 句。' },
    { lv: 'A2', p: '約朋友出去', z: '寫一則訊息約朋友：時間、地點、要做什麼。' },
    { lv: 'B1', p: '一次難忘的旅行', z: '寫一次旅行的經過和感想，8 句左右，試著用連接詞。' },
    { lv: 'B1', p: '在家工作好不好', z: '寫優點和缺點，再說你自己的看法。' },
    { lv: 'B2', p: '科技讓生活更好了嗎？', z: '寫一段有論點、有例子的短文（120 字左右）。' },
    { lv: 'BIZ', p: '請假的電子郵件', z: '寫一封給主管的正式郵件：請假日期、原因、工作交接。' }
  ];
  var ZH_WRITE = [
    { lv: '成語', p: '用三個成語寫一段話', z: '題目自訂（例如「考試前一天」），至少用三個成語，注意褒貶和使用對象。' },
    { lv: '成語', p: '改寫成語故事', z: '挑一個成語，用自己的話把它的典故寫成 150 字的小故事。' },
    { lv: '詩詞', p: '賞析一句詩', z: '選一句你喜歡的詩或詞，寫出它的意思、畫面和你喜歡的原因。' },
    { lv: '文言', p: '白話翻成文言', z: '把「我每天早上讀書，從不間斷」這類句子試著寫成文言短句（3～4 句）。' },
    { lv: '作文', p: '那一刻，我長大了', z: '寫一段 200 字左右的短文，試著用一個成語和一句詩詞。' }
  ];
  var WR = null;
  function writeList(B) {
    if (S.lang === 'ko') return (B.writing || []).map(function (w) { return { lv: w.level + ' 級', p: w.promptKo, z: w.instructionZh, model: w.modelAnswerKo, rub: w.rubric }; });
    if (S.lang === 'ja') return JA_WRITE;
    if (S.lang === 'zh') return ZH_WRITE;
    var ids = {}; B.chs.forEach(function (c) { ids[c.id] = 1; });
    return B.course ? GEN_WRITE.filter(function (w) { return ids[w.lv]; }) : [];
  }
  function writeView() {
    if (!OWN) { S.view = S.back.pop() || 'lang'; render(); buySheet('寫作批改要買斷才能用（每次批改用你的 AI 額度）。'); return; }
    withBank(function (B) {
      var list = writeList(B), L = lang(S.lang);
      if (WR == null) {
        view.innerHTML = top('寫作工作室', L.n) + '<p class="ac-note pad">選一個題目' + (S.lang === 'zh' ? '' : '用' + esc(L.n)) + '寫寫看，AI 老師會批改：哪裡錯、怎麼改、為什麼，再給你一個參考寫法。也可以自由寫日記。</p><div class="ac-miss">' +
          list.map(function (w, i) { return '<div><span><b>' + esc(w.p) + '</b><small>' + esc(w.lv) + ' · ' + esc(w.z) + '</small></span><button class="ac-btn" data-a="wpick" data-v="' + i + '">寫</button></div>'; }).join('') +
          '<div><span><b>自由日記</b><small>想寫什麼都可以</small></span><button class="ac-btn" data-a="wpick" data-v="-1">寫</button></div></div>' +
          (P().wr.length ? '<h2 class="ac-h">批改紀錄</h2><div class="ac-miss">' + P().wr.slice(-10).reverse().map(function (r, i) { return '<div><span><b>' + esc(r.p) + '</b><small>' + new Date(r.at).toLocaleDateString() + '</small></span><button class="ac-btn" data-a="wold" data-v="' + i + '">看</button></div>'; }).join('') + '</div>' : '');
        S._wl = list; return;
      }
      var w = WR;
      view.innerHTML = top('寫作工作室', w.lv || L.n) + '<div class="ac-q"><p class="ac-qq">' + esc(w.p) + '</p><p class="ac-note">' + esc(w.z || '') + '</p>' +
        '<label class="sr" for="acwr">你的作文</label><textarea id="acwr" class="ac-ta" rows="8" maxlength="1200" placeholder="' + (S.lang === 'zh' ? '在這裡寫…' : '用' + esc(L.n) + '寫…') + '">' + esc(w.text || '') + '</textarea>' +
        (w.fb ? '<div class="ac-exp ok"><b>老師的批改</b><p>' + esc(w.fb).replace(/\n/g, '<br>') + '</p></div>' : '') +
        '<button class="ac-btn pri wide" data-a="wsend"' + (w.busy ? ' disabled' : '') + '>' + (w.busy ? '批改中…' : w.fb ? '改好了，再批一次' : '請老師批改') + '</button></div>';
      if (w.busy) {
        document.getElementById('acwr').readOnly=true;
        view.insertAdjacentHTML('beforeend','<button class="ac-btn wide" data-a="cancelLesson">停止批改</button>');
      }
    });
  }
  function writeSend() {
    var w = WR, ta = document.getElementById('acwr'); if (!w || !ta || w.busy || lesson) return;
    w.text = ta.value.trim(); if (w.text.length < 2) { toast('先寫一點東西'); return; }
    var job=lesson={controller:new AbortController(),work:w,lang:S.lang};
    drafts?.set(draftKey(w),w.text);
    var L=lang(S.lang); w.busy=true; writeView();
    api('/api/ai/design', { signal:job.controller.signal, body: { system: '你是' + L.n + '寫作老師，用繁體中文批改。內容要正確，不確定就說不確定；不嘲笑學生。\n格式：\n1. 整體評語（1～2 句）\n2. 逐句修改：原句 → 改正後，並說明原因\n3. 參考寫法（完整的一篇）' + (w.rub ? '\n評分重點：' + w.rub.join('、') : ''), prompt: '題目：' + w.p + (w.z ? '（' + w.z + '）' : '') + '\n\n學生寫的：\n' + w.text, maxTokens: 1500, len: 'detailed', timeoutMs: 150000 } }).then(function (r) {
      if (!activeLesson(job) || WR!==w) return;
      endLesson(job,false);
      w.fb=String((r && r.text) || '').trim();
      if (!w.fb) { writeView(); toast('老師沒有回應，原稿已保留');return; }
      var p = P(); p.wr.push({ p: w.p, text: w.text, fb: w.fb, at: Date.now() }); if (p.wr.length > 30) p.wr = p.wr.slice(-30); bump(); save();
      if (flushProgress()) drafts?.set(draftKey(w),'');
      if (S.view === 'write') writeView();
    }, function (e) { if (!activeLesson(job)) return; endLesson(job,true); if (S.view === 'write') writeView(); toast((e && e.message) || '沒有批改成功'); });
  }

  // ---------- 學習報告 ----------
  function reportView() {
    withBank(function (B) {
      var p=P(), byId=B.index.questions;
      var sk = {}; Object.keys(p.q).forEach(function (id) { var q = byId[id]; if (!q) return; var k = SKILL[q.c] || '其他', s = sk[k] = sk[k] || { n: 0, ok: 0 }; s.n += p.q[id].n; s.ok += p.q[id].ok; });
      var all = [].concat.apply([], B.chs.map(function (c) { return c.vocab; })), learned = all.filter(function (v) { return p.v[v.id]; }).length, mast = all.filter(function (v) { return mastered(v.id); }).length;
      var days = Object.keys(p.days).length, wk = [], tot = 0, mx = 0;
      for (var i = 6; i >= 0; i--) { var d = new Date(Date.now() - i * DAY), n = p.days[d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()] || 0; wk.push(['日', '一', '二', '三', '四', '五', '六'][d.getDay()], n); tot += n; mx = Math.max(mx, n); }
      var h = top('學習報告', lang(S.lang).n) + '<section class="ac-today"><div><b>' + learned + '</b><small>學過的單字</small></div><div><b>' + mast + '</b><small>已掌握</small></div><div><b>' + Object.keys(p.mis).length + '</b><small>待複習錯題</small></div></section>';
      h += '<h2 class="ac-h">這 7 天<small>' + tot + ' 次練習・共 ' + days + ' 天有紀錄</small></h2><div class="ac-week">';
      for (var j = 0; j < 14; j += 2) h += '<div><i class="' + (wk[j + 1] ? 'on' : '') + '" style="height:' + (mx ? Math.max(6, Math.round(wk[j + 1] / mx * 100)) : 6) + '%" aria-hidden="true"></i><small>' + wk[j] + '</small></div>';
      h += '</div><p class="ac-fine">不用每天打卡，想學再來。</p>';
      h += '<h2 class="ac-h">能力分析<small>正確率（做過的題）</small></h2><div class="ac-skills">' + ['詞彙', '文法', '閱讀', '文字與發音', '會話與專門'].filter(function (k) { return sk[k] || k !== '會話與專門'; }).map(function (k) {
        var s = sk[k]; return '<div><span>' + k + '</span><i class="bar"><i style="width:' + (s ? pct(s.ok, s.n) : 0) + '%"></i></i><b>' + (s ? pct(s.ok, s.n) + '%' : '—') + '</b></div>';
      }).join('') + '<div><span>寫作</span><i class="bar"><i style="width:0"></i></i><b>' + p.wr.length + ' 篇</b></div><div><span>聽力</span><i class="bar"><i style="width:0"></i></i><b>' + (p.gm.listen ? p.gm.listen + ' 分' : '—') + '</b></div></div>' +
        '<p class="ac-fine">口說、聽力還沒有正式的評分（教材還沒有真人音檔）；寫作看批改紀錄。</p>';
      h += '<h2 class="ac-h">各章進度</h2><div class="ac-skills">' + B.chs.map(function (c) { var x = chPct(c); return '<div><span>' + esc(c.n) + '</span><i class="bar"><i style="width:' + x + '%"></i></i><b>' + x + '%</b></div>'; }).join('') + '</div>';
      view.innerHTML = h;
    });
  }

  // ---------- 面板 ----------
  var drawer = window.WOS.ui.sheet(sheetWrap, {prefix:'ac', focusFirst:true});
  var sheet = drawer.open, closeSheet = drawer.close;

  // ---------- 事件 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b) || b.disabled) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v');
    if (a === 'close') { closeSheet(); return; }
    if (a === 'back') { closeSheet(); goBack(); return; }
    if (a === 'buysheet') { buySheet('買斷之後，全部章節、遊戲、AI 老師和寫作批改都能用。'); return; }
    if (a === 'buy') { closeSheet(); if (W && W.go) W.go('Store.html#item=' + PRICE.sku, b); else location.href = 'Store.html#item=' + PRICE.sku; return; }
    if (a === 'say') { say(v); return; }
    if (a === 'retry') { render(); return; }
    if (a === 'lang') { S.lang = v; S.ch = ''; ST.cur = v; save(); BK = { q: '', ch: '' }; go('lang'); return; }
    var B = BANK[S.lang];
    if (a==='resume') { restorePractice(B); return; }
    if (a==='skipPractice') {
      if (!b.dataset.sure) { b.dataset.sure='1'; b.textContent='確定捨棄？'; return; }
      delete P().practice; save(); langView(); return;
    }
    if (a === 'ch') { var c = B.chs.filter(function (x) { return x.id === v; })[0]; if (!canUse(c)) { buySheet('「' + c.n + '」要買斷才能學。入門和第一個等級可以免費試讀。'); return; } S.ch = v; go('ch'); return; }
    if (a === 'review') { var all = [].concat.apply([], B.chs.filter(canUse).map(function (x) { return x.vocab; })); startCards(shuffle(due(all)).slice(0, 30), '今日複習'); return; }
    if (a === 'cards') { var cc = curCh(B), l = v === 'due' ? due(cc.vocab) : cc.vocab.filter(function (x) { return !P().v[x.id]; }); startCards(v === 'due' ? shuffle(l).slice(0, 30) : l.slice(0, 12), cc.n); return; }
    if (a === 'flip') { flipCard(); return; }
    if (a === 'rate') { rateCard(+v); return; }
    if (a === 'quiz') { var ch = curCh(B), list = v === 'test' ? shuffle(ch.q).slice(0, 20) : shuffle(ch.q.filter(function (q) { return q.c === v; })).slice(0, 15); startQuiz(list, v === 'test' ? ch.n + '・章節測驗' : (CAT[v] || v)); return; }
    if (a === 'pick') { pick(+v); return; }
    if (a === 'next') { if (!QS || QS.pick<0) return; QS.i++; QS.pick = -1; QS.showZ = false; rememberPractice('quiz'); quizView(); view.scrollTop = 0; return; }
    if (a === 'showz') { QS.showZ = true; quizView(); return; }
    if (a === 'redo') { var w = QS.wrong.slice(); QS = null; S.view = S.back.pop() || 'lang'; startQuiz(shuffle(w), '重做錯題'); return; }
    if (a === 'place') { go('place'); return; }
    if (a === 'book') { BK.ch=v==='ch' ? S.ch : ''; BK.page=0; go('book'); return; }
    if (a === 'wordpage') { BK.page=(BK.page||0)+Number(v); bookRows(); view.scrollTop=0; document.getElementById('acq')?.focus({preventScroll:true}); return; }
    if (a === 'word') { wordSheet(v); return; }
    if (a === 'gram') { go('gram'); return; }
    if (a === 'gq') { var gq = curCh(B).q.filter(function (q) { return q.id === v || q.g === v; }); if (gq.length) startQuiz(gq, '重點練習'); return; }
    if (a === 'read') { go('read'); return; }
    if (a === 'rq') { var r = curCh(B).read[+v]; startQuiz(r.q.map(function (q) { return Object.assign({}, q, { ps: q.ps || r.ps, pz: q.pz || r.pz }); }), '閱讀練習','',+v); return; }
    if (a === 'talk') { go('talk'); return; }
    if (a === 'tip') { teachSend(v); return; }
    if (a === 'miss') { go('miss'); return; }
    if (a === 'mstar') { var m = P().mis[v]; if (m) { m.star = !m.star; save(); missView(); } return; }
    if (a === 'mredo') {
      var p=P(), byId=B.index.questions;
      var ids = Object.keys(p.mis).filter(function (id) { return byId[id] && (!v || (v === 'rep' ? p.mis[id].n >= 2 : 'c:' + p.mis[id].c === v)); });
      if (!ids.length) { toast(v === 'rep' ? '沒有反覆出錯的題' : '沒有題目'); return; }
      startQuiz(shuffle(ids.map(function (id) { return byId[id]; })).slice(0, 20), '錯題重測'); return;
    }
    if (a === 'games') { go('games'); return; }
    if (a==='continueGame') { resumeGame(B); return; }
    if (a==='dropGame') {
      if (!b.dataset.sure) { b.dataset.sure='1'; b.textContent='確定捨棄？'; return; }
      delete P().gameSave; save(); gamesView(); return;
    }
    if (a === 'game') {
      if (P().gameSave && !b.dataset.sure && (OWN || GAMES.find(g=>g[0]===v)?.[3])) {
        b.dataset.sure='1'; b.textContent='確定另開新局，取代目前存檔？'; return;
      }
      if (S.view === 'game') S.view = S.back.pop() || 'games'; startGame(v); return; }
    if (/^g-/.test(a) && GM) { gameAct(a, v); return; }
    if (a==='cancelLesson') { cancelLesson(); if(S.view==='teach') teachView(); else if(S.view==='write') writeView(); return; }
    if (a === 'teach') { go('teach'); return; }
    if (a === 'tset') { teachSet(); return; }
    if (a === 'tsave') {
      var t = tc(), g = function (n) { var el = sheetWrap.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ''; };
      t.style = g('tst') || t.style; t.cid = g('tch'); t.mode = g('tmo') || t.mode; t.fix = g('tfx') || t.fix;
      var rr = document.getElementById('acrate'); if (rr) ST.rate = +rr.value; save(); lsSet(CHAT, TC); closeSheet(); teachView(); return;
    }
    if (a === 'tclear') { cancelLesson(); tc().log = []; lsSet(CHAT, TC); closeSheet(); teachView(); return; }
    if (a === 'tsend') { var inp = document.getElementById('acin'); if (inp) teachSend(inp.value); return; }
    if (a === 'write') { WR = null; go('write'); return; }
    if (a === 'wpick') { var wl = S._wl || []; WR = +v >= 0 ? Object.assign({}, wl[+v]) : { lv: '', p: '自由日記', z: '想寫什麼都可以' }; WR.text=drafts?.get(draftKey(WR)) || ''; writeView(); return; }
    if (a === 'wold') { var o = P().wr.slice(-10).reverse()[+v]; if (o) { WR = { p: o.p, text: o.text, fb: o.fb }; writeView(); } return; }
    if (a === 'wsend') { writeSend(); return; }
    if (a === 'report') { go('report'); return; }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id==='acq') { BK.q=t.value; BK.page=0; if (!bookFrame) bookFrame=requestAnimationFrame(bookRows); }
    if (t.id==='acwr' && WR) { WR.text=t.value; drafts?.set(draftKey(WR),WR.text); }
    if (t.id === 'acin') { drafts?.set(draftKey(),t.value); t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }
  });
  root.addEventListener('keydown', function (e) {
    if (e.target.id === 'acin' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); teachSend(e.target.value); }
    if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet();
  });
  function suspend() {
    sleeping=true; cancelCourse(); stopGame();
    if (S.view==='game') pauseGame();
    if (bookFrame) { cancelAnimationFrame(bookFrame);bookFrame=0; }
    flushProgress();drafts?.flush();
  }
  function discard() { suspend(); cancelLesson(); }
  function checkOwner() {
    if (whoOpened===identity()) return true;
    discard(); CHARS=null; TBUSY=false; OWN=false;
    view.textContent='帳號已切換，請重新開啟語伴學院';
    sheetWrap.textContent='';sheetWrap.hidden=true;
    return false;
  }
  function wake() {
    if (!sleeping || document.hidden || !checkOwner()) return;
    sleeping=false;
    var before=OWN;
    if (!changed) try {
      var raw=localStorage.getItem(KEY);
      if (raw!==lastState && raw) {
        var data=JSON.parse(raw);
        if (data?.L && typeof data.L==='object') { ST=data; lastState=raw; validProgress=true; }
      }
    } catch (_) {}
    refreshOwned().then(function() {
      if (sleeping || !checkOwner()) return;
      if (S.view==='home' || S.view==='lang' || S.view==='game' || !BANK[S.lang] || before!==OWN) render();
      else if (S.view==='book') bookRows();
    });
  }
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():wake());
  document.addEventListener('wos:hidden',suspend);
  document.addEventListener('wos:shown',wake);
  window.addEventListener('pagehide',discard);
  window.addEventListener('wos:discard',discard);
  window.addEventListener('pageshow',wake);
  window.addEventListener('storage',function(e){if(!e.key || e.key==='yowen_session')checkOwner();});
  if (W.bindHost) W.bindHost(function(){
    TOP.document.addEventListener('yowen:logout',checkOwner);
    TOP.document.addEventListener('yowen:authenticated',checkOwner);
    return function(){
      TOP.document.removeEventListener('yowen:logout',checkOwner);
      TOP.document.removeEventListener('yowen:authenticated',checkOwner);
    };
  });

  // ---------- 開始 ----------
  var hl = /^#([a-z]{2,3})\b/.exec(location.hash || '');
  if (hl && lang(hl[1]).id === hl[1]) { S.lang = hl[1]; S.view = 'lang'; S.back = ['home']; }
  var ownership=refreshOwned(), initialOwned=OWN;
  render(true);
  ownership.then(function () { if (initialOwned!==OWN && !sleeping && ['home','lang','ch','games'].includes(S.view)) render(); });
  window.WarmthAcademy = { loadBank: loadBank, get state() { return S; }, P: P };
})();
