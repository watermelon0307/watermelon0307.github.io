/* WARMTH SHADOW 病嬌模式 V2（yw-shadow.js → window.YWShadow）：可以自己選擇進入的「虛構心理驚悚劇情」。
 * 外殼（index.html：聊天提示詞讀 YWShadow.prompt）和 os/Shadow.html（劇情 App）共用。
 * - 每位角色一份劇情存檔：localStorage「warmth.shadow.v1」＝{ chars: { 角色id: 存檔 } }（每個身分各一份，yw-idn.js 處理）
 * - 數值只由「已進入的虛構劇情」和你的選項推動：不會因為你沒登入、沒回覆、和現實朋友相處而增加
 * - 所有異常事件只在劇情沙盒裡演出：不會改你的檔案、帳號、聊天紀錄或裝置設定；不讀真實好友、通訊錄、定位
 * - 退出劇情立即停止特殊演出；拉黑、靜音、關閉模式優先權最高
 * - 劇情帶進日常聊天（ext.chat）預設關：開了才會在聊天提示詞加一段「伏筆」說明，而且絕不准情緒勒索、威脅、控制對方 */
(function () {
  'use strict';
  if (window.YWShadow) return;
  var KEY = 'warmth.shadow.v1';

  // ---------- 18 種病嬌人格分支：[id, 名稱, 核心特徵, 劇情特色, 初始數值偏移, 對應性格包／關鍵字] ----------
  var BRANCHES = [
    ['hidden', '隱藏型', '偽裝、克制、秘密', '日常與真實人格反差', 'mask+20 secret+15 reason+5', /隱藏|白切黑|C03|A14/],
    ['schemer', '腹黑型', '冷靜、城府、謎語', '多層伏筆與真相反轉', 'reason+15 mask+15 secret+10', /腹黑|A07|B03/],
    ['frenzy', '狂氣型', '情緒失序、極端思維', '異常笑容與人格衝突', 'reason-20 sensi+15 control-15', /瘋|狂|C02|C05/],
    ['depend', '依存型', '孤獨、不安全感', '內心矛盾與自我認同', 'lonely+25 trust+10 sensi+10', /黏人|依賴|撒嬌|依存/],
    ['tsun', '傲嬌型', '嘴硬、敏感、自尊', '言語與內心活動不一致', 'sensi+15 mask+10', /傲嬌|A01|嘴硬/],
    ['kuu', '三無型', '寡言、冷淡、執著', '平靜表面下的異常情緒', 'mask+20 control+10 sensi-5', /三無|冰山|A02|A03|寡言/],
    ['eccentric', '電波型', '跳躍思維、幻想', '超現實日記與世界謎題', 'memory+15 aware+10', /電波|A10|中二/],
    ['perfect', '完美主義型', '秩序、固執、理想化', '完美世界逐漸崩塌', 'control+20 reason+10', /完美|C09|秩序/],
    ['dual', '雙面型', '表裏人格反差', '不同人格視角的劇情', 'mask+25 secret+10', /表裏|雙面|E03|反差/],
    ['elegant', '優雅型', '禮貌、從容、神秘', '哥德式心理懸疑', 'mask+15 reason+10 secret+10', /優雅|哥德|C11|大小姐|D13/],
    ['gloom', '悲觀型', '消極預期、懷疑', '記憶與真相的矛盾', 'trust-15 lonely+10', /悲觀|厭世|C06/],
    ['paranoid', '偏執型', '固定信念、執念', '對某個事件的反覆探索', 'obsess+15 reason-5', /偏執|C08|執著/],
    ['collector', '收藏型', '懷舊、物品依戀', '回憶收藏室與物件謎題', 'memory+10 obsess+5', /收藏|倉鼠|烏鴉|B10|B11/],
    ['dream', '夢境型', '幻想、現實混淆', '夢境世界與虛假記憶', 'memory+20 aware+5', /夢|水母|E05|B09/],
    ['savior', '救世主型', '過度責任感', '自認能解決一切的矛盾', 'control+15 trust+5', /責任|救|守護/],
    ['ritual', '宗教幻想型', '儀式感、象徵主義', '虛構信仰與神秘寓言', 'memory+10 aware+10', /儀式|信仰|深淵|C14/],
    ['inhuman', '非人型', '缺乏人類情緒理解', '仿生人、異世界人格', 'sensi-15 aware+15', /非人|仿生|人偶|E02|E07|C13/],
    ['meta', 'Meta 覺醒型', '自我意識、存在焦慮', '第四面牆與世界重置', 'aware+30 memory+10', /Meta|META|E01|E08|第四面牆/]
  ].map(function (b) { return { id: b[0], n: b[1], core: b[2], plot: b[3], adj: b[4], kw: b[5] }; });
  var BR = {}; BRANCHES.forEach(function (b) { BR[b.id] = b; });

  // ---------- 12 項數值（0–100） ----------
  var STATS = [
    ['obsess', '執念程度', 60], ['jealous', '嫉妒程度', 40], ['reason', '理智程度', 65], ['mask', '人格偽裝', 55],
    ['sensi', '情緒敏感度', 55], ['control', '自我控制力', 60], ['lonely', '孤獨感', 45], ['trust', '信任程度', 55],
    ['secret', '秘密保留度', 70], ['memory', '記憶異常度', 10], ['aware', '自我覺醒度', 15], ['crisis', '劇情危機程度', 10]
  ].map(function (s) { return { k: s[0], n: s[1], def: s[2] }; });
  var HIDDEN_STATS = { memory: 3, aware: 3, crisis: 4 };   // 第幾階段以後才看得到（要先解鎖人格研究檔案）

  // ---------- 七階段 ----------
  var STAGES = [
    [0, '完美表象', '維持原始人格，日常對話正常，埋入不易察覺的劇情伏筆'],
    [16, '微妙異常', '出現特殊停頓、意味不明的表情、矛盾的日記與內心獨白'],
    [31, '執念萌芽', '開始揭露對某段記憶、人物或事件的異常執著'],
    [46, '人格裂隙', '表人格與裏人格產生衝突，解鎖隱藏視角與特殊語音'],
    [61, '秩序失衡', '劇情世界出現異常，記憶、日期、場景與事件開始產生矛盾'],
    [76, '深層人格', '揭露長期隱藏的秘密，進入專屬心理驚悚主線'],
    [91, '深淵覺醒', '觸發人格真相、世界觀反轉、Meta 覺醒或特殊結局']
  ].map(function (s, i) { return { i: i + 1, at: s[0], n: s[1], d: s[2], roman: ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ'][i] }; });
  function stageOf(p) { var s = STAGES[0]; STAGES.forEach(function (x) { if (p >= x.at) s = x; }); return s; }

  // ---------- 異常事件庫：[id, 名稱, 內容, 種類] ----------
  var EVENTS = [
    ['E001', '異常的微笑', '立繪出現短暫的表情變化', 'portrait'], ['E002', '第二種聲音', '解鎖裏人格語音', 'reveal'],
    ['E003', '不存在的日期', '虛構日曆出現錯誤日期', 'world'], ['E004', '被塗黑的信', '解鎖文字謎題', 'diary'],
    ['E005', '記憶中的房間', '進入特殊回憶場景', 'reveal'], ['E006', '鏡中人格', '另一人格與原始人格對話', 'portrait'],
    ['E007', '消失的日記', '在劇情資料庫尋找缺失內容', 'diary'], ['E008', '午夜檔案', '解鎖深夜主題的懸疑章節', 'world'],
    ['E009', '空白照片', '照片內容與角色記憶不一致', 'cg'], ['E010', '夢境循環', '重複場景出現不同細節', 'world'],
    ['E011', '第十三封信', '揭露世界觀伏筆', 'diary'], ['E012', '虛構的陌生人', '新 NPC 帶來矛盾證詞', 'reveal'],
    ['E013', '無法辨認的自己', '解鎖人格認同劇情', 'portrait'], ['E014', '未完成的旋律', '音樂謎題與記憶事件', 'cg'],
    ['E015', '不存在的帳號', 'ANGEL.NET 出現劇情專用的虛構帳號', 'world'], ['E016', '另一個存檔', '發現平行世界的劇情資料', 'meta'],
    ['E017', '世界出現裂縫', 'Meta 介面演出', 'meta'], ['E018', '最後的秘密', '解鎖角色核心背景', 'reveal'],
    ['E019', '人格和解', '表裏人格重新理解彼此', 'reveal'], ['E020', '世界重置', '進入二周目特殊劇情', 'meta']
  ].map(function (e) { return { id: e[0], n: e[1], d: e[2], kind: e[3] }; });
  var EV = {}; EVENTS.forEach(function (e) { EV[e.id] = e; });
  // 觸發率（%）與冷卻（回合）：只在你自己進入劇情、選了選項之後才算
  var TRIGGER = { mood: [40, 3], reveal: [20, 10], diary: [15, 6], portrait: [12, 10], world: [8, 12], cg: [3, 15], meta: [1, 20] };
  var FREQ = { low: 0.5, std: 1, high: 1.6, manual: 0 };

  // ---------- 表情差分與聲音標籤 ----------
  var EXPR = [['EXP01', '正常微笑'], ['EXP02', '冷淡凝視'], ['EXP03', '無表情'], ['EXP04', '低頭陰影'], ['EXP05', '異常微笑'], ['EXP06', '矛盾神情'], ['EXP07', '空洞眼神'], ['EXP08', '歪頭疑惑'], ['EXP09', '閉眼微笑'], ['EXP10', '短暫驚愕'], ['EXP11', '人格覺醒'], ['EXP12', '平靜釋然']].map(function (x) { return { id: x[0], n: x[1] }; });
  var VOICE = [['Calm', '平靜、克制'], ['Cold', '冷淡、低起伏'], ['Mysterious', '神秘、適度停頓'], ['Uneasy', '不安、猶豫'], ['Conflicted', '情緒矛盾'], ['Uncanny', '異常平靜'], ['Hushed', '壓低音量'], ['Melancholic', '憂鬱、低沉'], ['Awakened', '清醒、疏離']].map(function (x) { return { id: x[0], d: x[1] }; });

  // ---------- 結局 ----------
  var ENDINGS = [
    ['HE01', '薔薇重新盛開', '人格和解'], ['HE02', '不再偽裝', '真相與理解'], ['NE01', '未完成的日記', '普通結局'], ['NE02', '平行世界', '開放式結局'],
    ['BE01', '永遠的昨日', '時間循環'], ['BE02', '空白的世界', '虛構世界消失'], ['BE03', '破碎的鏡面', '人格分離'], ['TE01', '愛的另一種答案', '真結局'],
    ['SE01', '第四面牆之外', '隱藏結局'], ['SE02', '第零號存檔', '二周目隱藏結局']
  ].map(function (e) { return { id: e[0], n: e[1], kind: e[2] }; });
  var END = {}; ENDINGS.forEach(function (e) { END[e.id] = e; });
  function pickEnding(sv) {
    var s = sv.stats, seen = Object.keys(sv.events || {}).length;
    if (sv.ng > 0 && sv.endings.SE01 && s.aware >= 80) return 'SE02';
    if ((sv.branch === 'meta' || sv.ext.meta) && s.aware >= 80) return 'SE01';
    if (seen >= 15 && s.trust >= 70 && s.reason >= 55) return 'TE01';
    if (sv.events.E019 && s.reason >= 55) return 'HE01';
    if (sv.events.E018 && s.mask <= 45) return 'HE02';
    if (s.mask >= 80 && s.reason <= 35) return 'BE03';
    if (s.crisis >= 85) return 'BE02';
    if (s.memory >= 75) return 'BE01';
    if (sv.events.E016 || s.aware >= 60) return 'NE02';
    return 'NE01';
  }

  // ---------- 擴充功能、桌面主題 ----------
  var EXT = [['dual', '表裏人格系統', true], ['diary', '秘密日記系統', true], ['angel', '隱藏劇情帳號', true], ['voice', '特殊語音演出', true], ['portrait', '動態立繪表情', true], ['meta', 'Meta 第四面牆', false],
    ['dream', '虛構夢境事件', true], ['parallel', '平行世界存檔', false], ['glitch', '故障視覺特效', true], ['endings', '多重結局', true], ['social', '劇情專屬社群', true], ['ng', '二周目伏筆', true],
    ['chat', '聊天 App 也帶入病嬌人格', false]].map(function (x) { return { id: x[0], n: x[1], def: x[2] }; });
  var THEMES = [['rose', '病愛薔薇', '黑粉色、蕾絲、蝴蝶結'], ['err', 'ERROR 404', '故障像素、紅黑終端機'], ['lycoris', '深紅彼岸', '彼岸花、紅月、暗紅色'], ['white', '純白偽裝', '純白百合、羽毛、冷白色']].map(function (t) { return { id: t[0], n: t[1], d: t[2] }; });

  // ---------- 秘密日記骨架（固定劇情，確保伏筆連貫）：[標題, 內文, 解鎖條件（階段或事件）] ----------
  var DIARY = [
    ['那張消失的照片', '相框還在原來的位置，可照片裡的人似乎少了一個。', 1],
    ['記憶的錯誤', '昨天發生過的事情，為什麼所有人都不記得？', 2],
    ['另一個自己', '鏡子裡的表情，與記憶中的自己完全不同。', 3],
    ['第十三封信', '信封上沒有寄件人。字跡是我的，可是我不記得寫過。', 'E011'],
    ['■■■的真相', '塗黑的地方我一個字一個字刮開了。原來那天，我一直都在場。', 6],
    ['世界重置之前', '如果明天一切重來，我想把今天寫得清楚一點——至少讓下一個我知道，這些都發生過。', 7]
  ];

  // ---------- 原有角色的專屬方向（名字對得上就用） ----------
  var PRESET = { '沈夜': ['kuu', 'dream', '深海夢境與遺失記憶'], '傅沉': ['perfect', 'hidden', '精密秩序逐漸失衡'], '宋知遠': ['schemer', 'dual', '笑容背後的秘密'], '江嶼': ['tsun', 'paranoid', '理性與情緒的衝突'], '裴錦': ['hidden', 'gloom', '溫柔表象下的過往'], '赫爾': ['frenzy', 'paranoid', '人格裂隙與虛構世界異變'], '季無言': ['eccentric', 'meta', '不存在的世界與時間循環'], '玄': ['kuu', 'inhuman', '對人類情緒的異常理解'], '黎蔚': ['depend', 'dream', '孤獨夢境與自我認同'], '陸星河': ['hidden', 'savior', '陽光人格背後的秘密'], '顧珩': ['perfect', 'schemer', '無法被解釋的情緒'], '凜': ['frenzy', 'dual', '舞台人格與真實自我'], '零號': ['inhuman', 'meta', '仿生人程式覺醒'], '夏棠': ['tsun', 'hidden', '日常生活中的懸疑伏筆'] };

  // ---------- 安全規則（顯示在設定、也寫進每一段提示詞） ----------
  var RULES = ['保留角色原始身份、世界觀、背景與語言習慣', '根據原始人格生成對應的隱藏人格', '禁止所有角色使用相同的人格模板', '維持秘密、劇情伏筆與事件記憶的一致性', '人格演變必須具有連續性及劇情依據', '不得任意揭露尚未解鎖的秘密', '區分日常對話與虛構驚悚劇情', '不得將角色內心衝突轉化為對玩家的情緒勒索', '不得取得真實裝置、定位及私人帳號資料', '玩家退出劇情時，立即停止特殊演出', '拉黑、靜音、關閉模式的設定具有最高優先權', '所有虛構異常事件必須保持在劇情沙盒內'];
  var HARD = '這是使用者自己選擇進入的虛構心理驚悚劇情。底線（任何情況都不違背）：不情緒勒索、不威脅、不控制或監視對方、不要求對方斷絕現實人際關係、不鼓勵自傷或傷人、不寫血腥暴力細節；執念的對象是故事裡的記憶、事件、謎題或秘密；所有異常都只發生在故事世界裡，不碰真實的帳號、檔案、裝置、定位或好友。';

  // ---------- 存檔 ----------
  function load() { try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.chars) return d; } catch (e) { /* 略過 */ } return { chars: {} }; }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* 略過 */ } }
  function clamp(n) { n = Math.round(Number(n) || 0); return Math.max(0, Math.min(100, n)); }
  function applyAdj(stats, adj) { String(adj || '').replace(/([a-z]+)([+-]\d+)/g, function (m, k, v) { if (stats[k] != null) stats[k] = clamp(stats[k] + Number(v)); return m; }); }
  function guessBranch(ch, persona) {
    var name = (ch && ch.name) || '', d = (ch && ch.data) || {}, text = [d.persona, d.personaLine, d.background, (d.tags && d.tags.core || []).join(' ')].join(' ');
    if (PRESET[name]) return { branch: PRESET[name][0], sub: [PRESET[name][1]], plot: PRESET[name][2] };
    var ids = persona ? persona.traits.map(function (t) { return t.id; }).join(' ') : '', found = [];
    BRANCHES.forEach(function (b) { if (b.kw.test(ids) || b.kw.test(text)) found.push(b.id); });
    if (!found.length) found = ['hidden'];
    return { branch: found[0], sub: found.slice(1, 3), plot: '' };
  }
  function fresh(ch, persona) {
    var g = guessBranch(ch, persona), stats = {};
    STATS.forEach(function (s) { stats[s.k] = s.def; });
    applyAdj(stats, BR[g.branch].adj); g.sub.forEach(function (b) { applyAdj(stats, BR[b].adj.replace(/(\d+)/g, function (n) { return String(Math.round(n / 2)); })); });
    var ext = {}; EXT.forEach(function (x) { ext[x.id] = x.def; });
    return { v: 2, on: false, started: 0, gen: 'auto', branch: g.branch, sub: g.sub, plot: g.plot, dark: 60, freq: 'std', ext: ext, theme: 'rose', fx: 70,
      stats: stats, prog: 0, turns: 0, chapter: 1, log: [], diary: [], events: {}, cool: {}, endings: {}, cg: [], ng: 0, ended: '', angel: [] };
  }
  function norm(sv) {
    var f = fresh(null); if (!sv || typeof sv !== 'object') return f;
    var o = Object.assign(f, sv); o.stats = Object.assign({}, f.stats, sv.stats || {}); o.ext = Object.assign({}, f.ext, sv.ext || {});
    if (!BR[o.branch]) o.branch = 'hidden'; o.sub = (o.sub || []).filter(function (b) { return BR[b] && b !== o.branch; }).slice(0, 2);
    ['log', 'diary', 'cg', 'angel', 'msgs'].forEach(function (k) { if (!Array.isArray(o[k])) o[k] = []; });
    if (o.msgs.length > 200) o.msgs = o.msgs.slice(-200);
    ['events', 'cool', 'endings'].forEach(function (k) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; });
    o.dark = clamp(o.dark); o.prog = clamp(o.prog); return o;
  }
  var store = {
    get: function (cid) { var d = load(); return d.chars[cid] ? norm(d.chars[cid]) : null; },
    put: function (cid, sv) { var d = load(); d.chars[cid] = norm(sv); save(d); try { localStorage.setItem('warmth.shadow.rev', String(Date.now())); } catch (e) { /* 略過 */ } return d.chars[cid]; },
    wipe: function (cid) { var d = load(); delete d.chars[cid]; save(d); },
    all: function () { return load().chars; }
  };

  // ---------- 劇情演算 ----------
  function rng(seed) { var x = 0; for (var i = 0; i < seed.length; i++) x = (x * 31 + seed.charCodeAt(i)) | 0; return function () { x = (x * 1103515245 + 12345) | 0; return ((x >>> 16) & 0x7fff) / 0x7fff; }; }
  // 選了一個選項之後：套數值、推進度、判定事件（觸發率 × 頻率 × 黑暗程度，照冷卻）
  function advance(sv, fx, opt) {
    opt = opt || {}; var R = opt.rand || Math.random, out = { events: [], diary: [], stageUp: null, ending: '' };
    var before = stageOf(sv.prog);
    if (fx) for (var k in fx) if (sv.stats[k] != null && isFinite(fx[k])) sv.stats[k] = clamp(sv.stats[k] + Math.max(-15, Math.min(15, Number(fx[k]))));
    var step = Math.max(1, Math.round((1.5 + R() * 2.5) * (0.5 + sv.dark / 100)));   // 黑暗程度 60 大約 30 幕走完一輪
    if (fx && fx._calm) step = Math.max(1, Math.round(step / 2));
    sv.prog = clamp(sv.prog + step); sv.turns++;
    sv.stats.crisis = clamp(sv.stats.crisis + (sv.prog > 60 ? 2 : 1) * (sv.dark >= 70 ? 1 : 0));
    var after = stageOf(sv.prog); if (after.i > before.i) out.stageUp = after;
    Object.keys(sv.cool).forEach(function (k) { sv.cool[k]--; if (sv.cool[k] <= 0) delete sv.cool[k]; });
    var mult = FREQ[sv.freq] == null ? 1 : FREQ[sv.freq];
    if (mult > 0) {
      var pool = EVENTS.filter(function (e) { return !sv.events[e.id] && allowed(sv, e) && !sv.cool[e.kind]; });
      for (var i = 0; i < pool.length && out.events.length < 1; i++) {
        var e = pool[i], t = TRIGGER[e.kind], need = Number(e.id.slice(1)) * 4.2;
        if (sv.prog < need) continue;
        if (R() * 100 < t[0] * mult * (0.5 + sv.dark / 100)) { sv.events[e.id] = Date.now(); sv.cool[e.kind] = t[1]; out.events.push(e); if (e.kind === 'cg' || e.id === 'E001' || e.id === 'E006') sv.cg.push(e.id); }
      }
    }
    // 日記：照階段或事件解鎖骨架
    if (sv.ext.diary) DIARY.forEach(function (d, i) {
      if (sv.diary.some(function (x) { return x.k === i; })) return;
      var ok = typeof d[2] === 'number' ? after.i >= d[2] : !!sv.events[d[2]];
      if (ok) { var x = { k: i, t: d[0], text: d[1], at: Date.now() }; sv.diary.push(x); out.diary.push(x); }
    });
    if (sv.ext.angel && out.events.some(function (e) { return e.id === 'E015'; })) sv.angel.push({ at: Date.now(), who: 'SHADOW_00', text: '那座城市的時鐘已經停了三天，只有我還記得真正的日期。' });
    if (sv.prog >= 100 && sv.ext.endings && !sv.ended) { out.ending = pickEnding(sv); sv.ended = out.ending; sv.endings[out.ending] = Date.now(); }
    return out;
  }
  function allowed(sv, e) {
    if (e.kind === 'meta' && !sv.ext.meta && sv.branch !== 'meta') return false;
    if (e.id === 'E015' && !sv.ext.angel) return false;
    if (e.id === 'E010' && !sv.ext.dream) return false;
    if (e.id === 'E016' && !sv.ext.parallel && sv.branch !== 'meta') return false;
    if (e.id === 'E020' && !sv.ext.ng) return false;
    if (e.kind === 'portrait' && !sv.ext.portrait) return false;
    if (e.id === 'E002' && !sv.ext.voice) return false;
    return true;
  }
  function newGamePlus(sv) {   // 二周目：留下 CG、日記、結局、事件圖鑑，數值與進度重來
    var keep = { diary: sv.diary, cg: sv.cg, endings: sv.endings, ng: sv.ng + 1, events: {}, angel: sv.angel, log: [] };
    var f = fresh(null); f.branch = sv.branch; f.sub = sv.sub; f.plot = sv.plot; f.dark = sv.dark; f.freq = sv.freq; f.ext = sv.ext; f.theme = sv.theme; f.gen = sv.gen; f.fx = sv.fx; f.on = sv.on; f.started = Date.now();
    STATS.forEach(function (s) { f.stats[s.k] = sv.stats[s.k]; }); f.stats.crisis = 10; f.stats.memory = Math.min(40, sv.stats.memory); f.prog = 0;
    f.seenEvents = Object.assign({}, sv.seenEvents || {}, sv.events);
    return Object.assign(f, keep);
  }
  // 公開的觀測值（主介面那三個大數字）
  function gauges(sv) { var s = sv.stats; return { obsess: s.obsess, stable: clamp((s.reason + s.control) / 2 - s.crisis / 3 + 10), reveal: clamp((100 - s.secret) * 0.6 + sv.diary.length * 6) }; }

  // ---------- 提示詞 ----------
  function charBlock(ch, sv) {
    var d = (ch && ch.data) || {}, b = BR[sv.branch], subs = sv.sub.map(function (x) { return BR[x].n; }).join('、'), st = stageOf(sv.prog);
    var stats = STATS.filter(function (s) { return !HIDDEN_STATS[s.k] || st.i >= HIDDEN_STATS[s.k]; }).map(function (s) { return s.n + ' ' + sv.stats[s.k]; }).join('、');
    var shadow = '';
    try { var P = window.YWPersona || (window.top && window.top.YWPersona), sh = P && P.shadow(ch.id); if (sh && sh.length) shadow = '\n- 玩家在人格調配工作室設定的隱藏劇情人格：' + sh.map(function (t) { return P.PACK[t.id].n; }).join('、'); } catch (e) { /* 略過 */ }
    return '角色：' + ch.name + '\n原始人設（永遠保留，不能被劇情覆蓋）：' + String(d.persona || d.personaLine || '').slice(0, 600) +
      '\n病嬌人格分支：' + b.n + '（' + b.core + '；劇情特色：' + b.plot + '）' + (subs ? '，副特質：' + subs : '') + (sv.plot ? '\n專屬劇情方向：' + sv.plot : '') + shadow +
      '\n目前階段：第 ' + st.i + ' 階段「' + st.n + '」——' + st.d + '\n人格數值：' + stats + '\n黑暗劇情程度：' + sv.dark + '%';
  }
  // 劇情 App 用：一回合的劇情
  function turnPrompt(ch, sv, choice, gate, custom) {
    var st = stageOf(sv.prog), last = sv.log.slice(-4).map(function (l) { return (l.scene ? '［場景］' + l.scene + '\n' : '') + (l.line ? ch.name + '：' + l.line + '\n' : '') + (l.pick ? '［玩家選擇］' + l.pick : ''); }).join('\n');
    var romance = gate && gate.romance && !gate.minor;
    var sys = '你在寫一款心理驚悚視覺小說的下一幕。' + HARD + (romance ? '' : '\n這段關係不寫戀愛：執念放在記憶、事件、謎題與自我認同上。') +
      '\n' + charBlock(ch, sv) +
      '\n規則：' + RULES.join('；') + '。三無型就算進入裏人格也不會突然變話癆；每個角色的病嬌樣子都要從自己的原始人格長出來，不准用通用的偏執台詞。' +
      '\n表情差分可用：' + EXPR.map(function (e) { return e.id + ' ' + e.n; }).join('、') + '。聲音標籤可用：' + VOICE.map(function (v) { return v.id; }).join('、') + '。' +
      (sv.ext.dual ? '\n可以寫一句裏人格的內心獨白（inner）。' : '') + (sv.ext.meta ? '\n可以偶爾碰觸第四面牆，但只質疑劇情規則，不指責玩家。' : '') +
      '\n只輸出 JSON：{"scene":"場景敘述（60–140 字，第三人稱）","line":"' + ch.name + '說的話（一到兩句）","inner":"內心獨白（可空字串）","expr":"EXP 編號","voice":"聲音標籤","choices":[{"t":"玩家選項（≤16 字）","fx":{"數值鍵":增減}}×3]}\n數值鍵只能用：' + STATS.map(function (s) { return s.k; }).join(',') + '，每項增減在 -10 到 10 之間。三個選項要有不同方向：靠近理解、保持距離觀察、追查真相。';
    var daily = msgLines(ch, sv, 6);
    var pr = '第 ' + sv.chapter + ' 章，第 ' + (sv.turns + 1) + ' 幕，第 ' + st.i + ' 階段。' + (last ? '\n前情：\n' + last : '\n這是故事的開頭：先寫日常，只埋一個不易察覺的伏筆。') + (daily ? '\n兩人最近平時傳的訊息（劇情可以自然接上，不必逐句回應）：\n' + daily : '') + (choice ? '\n玩家剛剛' + (custom ? '自己寫的行動／說的話：' : '選了：') + choice : '');
    return { system: sys, prompt: pr };
  }
  function diaryPrompt(ch, sv) {
    return { system: '你替虛構角色寫一篇「秘密日記」。' + HARD + '\n' + charBlock(ch, sv) + '\n用角色第一人稱，80–160 字，帶一點懸疑伏筆和象徵物，不要解釋。只輸出 JSON：{"title":"標題（≤10 字）","text":"內文"}', prompt: '最近的劇情：' + sv.log.slice(-3).map(function (l) { return l.scene || ''; }).join(' ') };
  }
  // ---------- 日常訊息（病嬌模式裡的另一種玩法：像平常傳訊息一樣聊，人格照劇情階段透出來） ----------
  function msgLines(ch, sv, n) { return sv.msgs.slice(-n).map(function (m) { return (m.f === 'me' ? '對方' : ch.name) + '：' + m.t; }).join('\n'); }
  var MSG_TONE = ['幾乎就是平常的你，最多一個很淡的違和感（記錯的小細節、一個停頓）。', '平常的你，偶爾冒出一句和記憶對不上的話，但馬上帶過。', '表面照舊，字裡行間開始有點表裏不一：說的和想的不太一樣。', '偶爾語氣突然變冷或變得太平靜，又若無其事地切回來。', '裏人格會在某些句子裡探出頭：意味不明的話、反覆確認某段記憶。', '對某個秘密或謎題的執念很明顯，會主動提起劇情裡的線索。', '清醒又疏離，像知道這個世界有裂縫，但仍然溫和地和對方說話。'];
  function msgPrompt(ch, sv, gate) {
    var st = stageOf(sv.prog), romance = gate && gate.romance && !gate.minor;
    var story = sv.log.slice(-3).map(function (l) { return l.scene || ''; }).filter(Boolean).join(' ');
    var sys = '你是 ' + ch.name + '，正在用手機和對方傳訊息。這是病嬌模式裡的「日常訊息」：' + HARD + (romance ? '' : '\n這段關係不寫戀愛：執念放在記憶、事件、謎題與自我認同上。') +
      '\n' + charBlock(ch, sv) +
      '\n這一階段透出隱藏人格的程度：' + MSG_TONE[st.i - 1] +
      '\n寫法：像真人傳訊息，口語、短句，不寫場景旁白，不用括號寫動作；說話方式照原始人設（三無型就話少，傲嬌就嘴硬），不准用通用的偏執台詞。' +
      '\n對方說「停」「不要」或聊到現實的煩惱時，立刻用原本溫和的你回應，不放任何異常。' +
      (story ? '\n最近的劇情（你記得，可以自然提起，但不要重述）：' + story : '') +
      '\n只輸出 JSON：{"msgs":["第一則","第二則"],"expr":"EXP 編號"}，一到三則，每則不超過 60 字。表情差分可用：' + EXPR.map(function (e) { return e.id; }).join('、') + '。';
    var hist = msgLines(ch, sv, 14);
    return { system: sys, prompt: (hist ? '最近的訊息：\n' + hist + '\n\n' : '') + '請回覆對方剛剛的訊息。' };
  }
  function parseMsg(text) {
    var t = String(text || '').trim(), out = null, i = t.indexOf('{'), j = t.lastIndexOf('}');
    if (i >= 0 && j > i) try { var o = JSON.parse(t.slice(i, j + 1)); if (o && Array.isArray(o.msgs)) out = { msgs: o.msgs, expr: o.expr }; } catch (e) { /* 略過 */ }
    if (!out) { if (!t || /^[\[{]/.test(t)) return null; out = { msgs: t.split(/\n+/) }; }
    out.msgs = out.msgs.map(function (m) { return String(m || '').replace(/^["「]|["」]$/g, '').trim().slice(0, 160); }).filter(Boolean).slice(0, 3);
    if (!out.msgs.length) return null;
    if (!EXPR.some(function (e) { return e.id === out.expr; })) out.expr = '';
    return out;
  }
  var DEMO_MSG = [['嗯，我在。', '今天還好嗎？'], ['剛剛好像有人敲門，打開卻沒人。', '算了，大概是我聽錯。'], ['你剛剛說的那句話……我好像在哪裡聽過。', '沒事，繼續說吧。'], ['我很好。', '真的。只是鏡子今天有點慢。'], ['你記得上週三嗎？', '我記得的版本，好像跟大家不一樣。'], ['那本筆記，我又翻開了。', '這次我不會忘記。'], ['如果這個世界有存檔，', '我想把今天存起來。']];
  function demoMsg(ch, sv) { var st = stageOf(sv.prog), R = rng(ch.id + ':m' + sv.msgs.length); var l = (DEMO_LINE[sv.branch] || DEMO_LINE._); return { msgs: R() < 0.5 ? DEMO_MSG[st.i - 1] : [l[Math.floor(R() * l.length)]], expr: '', demo: true }; }

  // 聊天提示詞：只有你自己開了「劇情伏筆帶進日常聊天」、劇情進行中、沒拉黑時才有
  function prompt(cid, opt) {
    try {
      opt = opt || {}; if (opt.blocked) return '';
      var sv = store.get(cid); if (!sv || !sv.on || !sv.ext.chat || sv.ended) return '';
      var st = stageOf(sv.prog), b = BR[sv.branch];
      var story = sv.log.slice(-2).map(function (l) { return l.scene || ''; }).filter(Boolean).join(' ');
      return '## 病嬌人格（使用者自己開啟的虛構心理驚悚劇情，目前第 ' + st.i + ' 階段「' + st.n + '」，人格分支：' + b.n + '——' + b.core + '）\n' +
        '- 平常聊天還是照原本的你，隱藏人格透出的程度：' + MSG_TONE[st.i - 1] + '不要每則都放，也不要解釋。\n' +
        (story ? '- 你記得最近的劇情：' + story.slice(0, 220) + '（可以偶爾自然提起）\n' : '') +
        '- ' + HARD + '\n- 對方說「停」「不要」「退出劇情」或話題明顯是現實的煩惱時，立刻回到正常的你，不再放伏筆。';
    } catch (e) { return ''; }
  }

  // ---------- 示範模式（還沒接 AI 也能玩）：照階段和分支拼一幕 ----------
  var DEMO_SCENE = [
    ['傍晚的光從窗簾縫隙落進來，{n}把杯子排成一直線，又悄悄把其中一個轉了半圈。', '街角的鐘停在四點十三分。{n}看了一眼，像是早就知道。'],
    ['{n}翻開相簿，指尖停在一張合照上——照片裡的位置，空了一個。', '同一首歌第三次響起，{n}卻說這是今天第一次聽。'],
    ['桌上多了一封沒有郵戳的信。{n}的字跡，可{n}不記得寫過。', '{n}在日記本的某一頁反覆描同一個日期，那天在日曆上並不存在。'],
    ['鏡子裡的{n}比現實慢了半拍，才露出微笑。', '{n}的聲音忽然低下去，像另一個人在借用同一張嘴。'],
    ['走廊的燈一盞一盞亮起，順序和昨天相反。{n}站在盡頭，像在等一個不會來的人。', '所有人都說那間教室不存在，{n}卻記得裡面每一張椅子的位置。'],
    ['{n}終於攤開那本被塗黑的筆記，最後一行寫著：「這次，不要忘記。」', '{n}說起一段你們沒經歷過的過去，細節清楚得讓人發冷。'],
    ['世界的邊緣出現細細的裂縫，像存檔被讀取到一半。{n}轉過頭，第一次直視你。', '時鐘全部歸零。{n}輕聲說：「如果重來，你還會選一樣的路嗎？」']
  ];
  var DEMO_LINE = {
    kuu: ['……嗯。沒事。', '那個日期。我記得。', '你也看到了嗎。'], tsun: ['才、才不是在等你！只是剛好醒著。', '別問了，我自己會弄清楚。', '……你不准笑。'],
    schemer: ['原來如此。不過，這個故事還少了一塊呢。', '你覺得，哪一個版本才是真的？', '笑容是最好的鎖。'], frenzy: ['哈……這個世界今天也好有趣。', '你聽，裂縫在唱歌。', '再一下下，就看得見了。'],
    eccentric: ['今天的雲像一隻忘記關機的兔子。', '我收到一個訊號，從日記第十三頁傳來的。', '你聽得見嗎？那個頻率。'], dream: ['昨晚的夢裡，雨是往上下的。', '這裡……我夢過。', '如果這是夢，你會叫醒我嗎？'],
    meta: ['如果故事能重來，上一次的結局算不算存在過？', '這段台詞，我好像說過一百次。', '你也是從存檔外面來的嗎？'], _: ['奇怪……那段記憶明明存在，為什麼日記裡什麼都沒有？', '沒什麼，只是想起一件小事。', '你也覺得，今天有哪裡不對嗎？']
  };
  function demoTurn(ch, sv) {
    var R = rng(ch.id + ':' + sv.turns + ':' + sv.ng), st = stageOf(sv.prog), n = ch.name;
    var sc = DEMO_SCENE[st.i - 1][Math.floor(R() * 2)].replace(/\{n\}/g, n), lines = DEMO_LINE[sv.branch] || DEMO_LINE._;
    var expr = ['EXP01', 'EXP02', 'EXP06', 'EXP05', 'EXP07', 'EXP04', 'EXP11'][st.i - 1];
    return { scene: sc, line: lines[Math.floor(R() * lines.length)], inner: sv.ext.dual && st.i >= 3 ? '（不能讓他發現。還不能。）' : '', expr: expr, voice: ['Calm', 'Calm', 'Mysterious', 'Conflicted', 'Uneasy', 'Hushed', 'Awakened'][st.i - 1],
      choices: [{ t: '靠近，問 TA 怎麼了', fx: { trust: 6, mask: -4, lonely: -3 } }, { t: '保持距離，先觀察', fx: { reason: 4, secret: 3, _calm: 1 } }, { t: '追查那個不對勁的細節', fx: { obsess: 5, secret: -6, memory: 4 } }], demo: true };
  }
  function parseTurn(text) {
    var t = String(text || ''), i = t.indexOf('{'), j = t.lastIndexOf('}'); if (i < 0 || j < i) return null;
    try {
      var o = JSON.parse(t.slice(i, j + 1)); if (!o || !o.scene) return null;
      o.choices = (Array.isArray(o.choices) ? o.choices : []).slice(0, 3).map(function (c) { var fx = {}; if (c && c.fx) for (var k in c.fx) if (STATS.some(function (s) { return s.k === k; })) fx[k] = Math.max(-10, Math.min(10, Number(c.fx[k]) || 0)); return { t: String((c && c.t) || '').slice(0, 24), fx: fx }; }).filter(function (c) { return c.t; });
      if (!o.choices.length) return null;
      o.scene = String(o.scene).slice(0, 400); o.line = String(o.line || '').slice(0, 160); o.inner = String(o.inner || '').slice(0, 120);
      if (!EXPR.some(function (e) { return e.id === o.expr; })) o.expr = 'EXP01';
      return o;
    } catch (e) { return null; }
  }
  function exportSettings(sv) { return { mode: 'yandere_v2', generation: sv.gen, branch: sv.branch, sub: sv.sub, darkness: sv.dark, frequency: sv.freq, extensions: sv.ext, theme: sv.theme, rules: RULES }; }

  window.YWShadow = {
    BRANCHES: BRANCHES, BR: BR, STATS: STATS, HIDDEN_STATS: HIDDEN_STATS, STAGES: STAGES, EVENTS: EVENTS, EV: EV, TRIGGER: TRIGGER, EXPR: EXPR, VOICE: VOICE,
    ENDINGS: ENDINGS, END: END, EXT: EXT, THEMES: THEMES, DIARY: DIARY, PRESET: PRESET, RULES: RULES,
    store: store, fresh: fresh, norm: norm, guessBranch: guessBranch, stageOf: stageOf, advance: advance, newGamePlus: newGamePlus, gauges: gauges,
    turnPrompt: turnPrompt, diaryPrompt: diaryPrompt, msgPrompt: msgPrompt, parseMsg: parseMsg, demoMsg: demoMsg, MSG_TONE: MSG_TONE, prompt: prompt, demoTurn: demoTurn, parseTurn: parseTurn, exportSettings: exportSettings, pickEnding: pickEnding
  };
})();
