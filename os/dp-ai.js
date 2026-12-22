/* 傳話遊戲・AI 角色玩家（os/dp-ai.js）
 * 一般 <script> 是 window.DPAI；Node 可以 require（測試只測不碰畫布、不叫模型的部分）。
 * 要先載入：bg-ai-core.js（BGAI：有沒有 AI、角色、台詞）、dp-shapes.js、dp-doodle.js、dp-words.js、dp-canvas.js（看圖要把畫作畫成圖片）。
 *
 * AI 角色是真的在玩，不是演的：
 *   - 只拿得到輪到它的那一頁（傳話：上一頁；你畫我猜：畫面和公開的提示），拿不到題目答案或別人的畫冊。
 *   - 有接上模型（BGAI.state()＝'ai'）：
 *       畫畫 → 請模型照角色的畫風出「圖形稿」（dp-shapes.js），再一筆一筆畫出來；
 *       看圖 → 把畫作畫成圖片給模型看（/api/ai/design 的 image）；模型不支援圖片時，改給縮小的點陣圖和形狀摘要，並標示。
 *   - 沒接上模型（示範模式）：用內建的畫技（dp-doodle.js 的手繪部件）畫；看圖用內建的形狀辨識（圓、三角、方塊、線條、顏色、位置）
 *     加上公開的提示去猜。結果一律標「示範」，畫面要照實說。
 *
 *   DPAI.PERSONAS                 十二種遊戲人格（靈魂畫手、藝術型、電波型、理性型、搞笑型、天然型、新手型、傲嬌、溫柔、三無、犬系、腹黑）
 *   DPAI.seat(person, personaId)  角色 → AI 席位 { id, name, avatar, ai:true, person, persona, profile }
 *   DPAI.chainStep(seat, task, o) 傳話的一步（task 是 DPEngine.chain.task() 給的）→ Promise<payload>（直接交給 DPEngine.chain.submit）
 *   DPAI.chooseWord(seat, choices, rng)       你畫我猜：從三個詞挑一個
 *   DPAI.drawWord(seat, word, o)  你畫我猜：AI 當畫家 → Promise<{ draw, source }>
 *   DPAI.guessTurn(o)             你畫我猜：AI 猜的人（看圖的時機、要不要猜、猜什麼）→ 控制器 { tick(now), stop() }
 *   DPAI.say(seat, event, o)      說一句話 → Promise<{ text, demo, source }>
 *   DPAI.react(seat, page, o)     畫冊回放時的反應（表情）→ { emoji } 或 null
 *   DPAI.vote(seat, cands, o)     投票（最佳畫作、最好笑的接龍）→ 候選的 index
 *   DPAI.perceive(draw)           內建的形狀辨識（測試、示範模式用）→ { items, concepts, text }
 */
(function (root) {
  'use strict';
  function BG() { return root.BGAI || null; }
  function DS() { return root.DPShapes || null; }
  function DD() { return root.DPDoodle || null; }
  function DW() { return root.DPWords || null; }
  function DC() { return root.DPCanvas || null; }

  // ───────── 小工具 ─────────
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rngOf(seed) { var a = (seed >>> 0) || 1; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(a, R) { return a.length ? a[Math.floor((R || Math.random)() * a.length)] : undefined; }
  function chars(s) { return Array.from(String(s || '')); }
  function clip(s, n) { return chars(String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }
  function now() { return Date.now(); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function state() { var B = BG(); return B ? B.state() : 'offline'; }
  function ready() { var B = BG(); if (!B) return Promise.resolve('offline'); return (B.state() === 'unknown' ? B.detect() : Promise.resolve()).then(function () { return B.state(); }, function () { return B.state(); }); }

  // ───────── 十二種人格 ─────────
  // style：dp-shapes 的畫風；detail：請模型畫幾個圖形、什麼感覺；see：看圖時怎麼說；tempo：猜的速度（越小越快）；bold：沒把握也敢猜；
  // tries：一回合最多猜幾次；memory：依樣畫葫蘆記得多少；pick：選詞偏好；twist：看圖時故意帶歪的機率；misread：看錯成很像的東西的機率
  var PERSONAS = [
    { id: 'soul', zh: '靈魂畫手', tag: '畫得抽象，但非常有自信', style: 'messy', detail: '8 到 14 個圖形，比例可以誇張、位置隨性，但主體要在', see: '用非常有自信的語氣直接說答案，就算不確定也說得像真的', tempo: 0.8, bold: 0.85, tries: 5, memory: 0.45, pick: 'any' },
    { id: 'artist', zh: '藝術型', tag: '細膩上色、講究構圖', style: 'crayon', detail: '18 到 30 個圖形，有配色、有簡單背景、有細節', see: '用有畫面感的一句話描述', tempo: 1.2, bold: 0.45, tries: 3, memory: 0.85, pick: 'hard' },
    { id: 'radio', zh: '電波型', tag: '腦迴路奇特，常有神展開', style: 'marker', detail: '10 到 20 個圖形，可以多加一個意想不到的小東西', see: '用奇特的聯想描述，但一定要和畫裡看得到的東西有關', tempo: 1.0, bold: 0.7, tries: 4, memory: 0.6, pick: 'any', twist: 0.3, misread: 0.2 },
    { id: 'logic', zh: '理性型', tag: '簡潔幾何、描述精準', style: 'neat', detail: '8 到 16 個圖形，乾淨的幾何形狀，重點清楚', see: '照實、精準地說出畫的主體', tempo: 1.1, bold: 0.35, tries: 3, memory: 0.9, pick: 'easy' },
    { id: 'funny', zh: '搞笑型', tag: '誇張表情、愛玩梗', style: 'marker', detail: '10 到 20 個圖形，表情誇張、有喜感', see: '用好笑的說法描述，可以加一點梗', tempo: 0.9, bold: 0.7, tries: 4, memory: 0.65, pick: 'any', twist: 0.2 },
    { id: 'natural', zh: '天然型', tag: '呆萌，常常會錯意', style: 'pencil', detail: '8 到 16 個圖形，圓圓的、可愛的', see: '用可愛的語氣描述；有時候會把它看成很像的另一樣東西', tempo: 1.0, bold: 0.6, tries: 4, memory: 0.55, pick: 'any', misread: 0.35 },
    { id: 'novice', zh: '新手型', tag: '線條簡單，猜得保守', style: 'tiny', detail: '4 到 8 個圖形，很簡單', see: '用很簡單的幾個字描述', tempo: 1.3, bold: 0.3, tries: 2, memory: 0.5, pick: 'easy' },
    { id: 'tsundere', zh: '傲嬌', tag: '嘴硬心軟', style: 'neat', detail: '10 到 20 個圖形，其實畫得很認真', see: '用傲嬌的語氣說出你的判斷', tempo: 1.0, bold: 0.55, tries: 3, memory: 0.75, pick: 'any' },
    { id: 'gentle', zh: '溫柔', tag: '畫風柔和，會鼓勵別人', style: 'pencil', detail: '12 到 22 個圖形，柔和的配色', see: '用溫柔的語氣描述', tempo: 1.1, bold: 0.45, tries: 3, memory: 0.75, pick: 'any' },
    { id: 'kuudere', zh: '三無', tag: '話很少，畫得極簡', style: 'neat', detail: '5 到 10 個圖形，極簡', see: '只用 2 到 6 個字回答，不帶情緒', tempo: 1.5, bold: 0.4, tries: 2, memory: 0.85, pick: 'any' },
    { id: 'puppy', zh: '犬系', tag: '熱情，猜得超快', style: 'crayon', detail: '10 到 18 個圖形，活潑', see: '用熱情的語氣描述', tempo: 0.55, bold: 0.9, tries: 6, memory: 0.6, pick: 'any' },
    { id: 'scheming', zh: '腹黑', tag: '笑著把題目帶歪', style: 'neat', detail: '10 到 20 個圖形', see: '描述要和畫有關，但可以故意往更好笑、更意外的方向曲解一點', tempo: 1.0, bold: 0.6, tries: 3, memory: 0.8, pick: 'hard', twist: 0.45 }
  ];
  var PERSONA = {}; PERSONAS.forEach(function (p) { PERSONA[p.id] = p; });
  // 角色設定裡的關鍵字 → 最像的人格（照順序比對，先中先贏）
  var GUESS_PERSONA = [
    [/傲嬌|嘴硬|口是心非/, 'tsundere'], [/腹黑|毒舌|心機|狡猾|惡作劇/, 'scheming'], [/三無|面無表情|寡言|話少|冷淡|清冷|淡然|沉默/, 'kuudere'],
    [/大狗|犬系|熱情|直球|元氣|活潑|陽光/, 'puppy'], [/天然|呆萌|迷糊|單純|傻/, 'natural'], [/搞笑|幽默|愛鬧|玩笑|諧星|冷笑話/, 'funny'],
    [/溫柔|體貼|治癒|溫和|慢條斯理|暖/, 'gentle'], [/藝術|畫家|插畫|設計|建築|攝影|創意|詩人|作家/, 'artist'],
    [/理性|精準|冷靜|邏輯|醫|工程|科學|仿生|研究|律師|分析/, 'logic'], [/神明|守護神|中二|電波|奇特|外星|妖|魔法/, 'radio'], [/新手|笨拙|初學|菜鳥/, 'novice']
  ];
  function personaFor(person) {
    var t = [person.persona, person.occupation, person.notes, person.tagline].join(' ');
    for (var i = 0; i < GUESS_PERSONA.length; i++) if (GUESS_PERSONA[i][0].test(t)) return GUESS_PERSONA[i][1];
    return ['soul', 'artist', 'funny', 'natural', 'gentle', 'puppy'][hash(person.id || person.name) % 6];
  }
  /** 角色 → AI 席位 */
  function seat(person, personaId) {
    person = person || {};
    var pid = PERSONA[personaId] ? personaId : personaFor(person), B = BG(), prof = null;
    try { prof = B && B.profile ? B.profile(person, 'normal', 'drawparty') : null; } catch (e) { prof = null; }
    return { id: 'ai:' + (person.id || person.name), name: person.name || 'AI', avatar: person.avatar || '', ai: true, person: person, persona: PERSONA[pid], profile: prof, fallback: !!person.fallback };
  }

  // ───────── 叫模型（可以帶圖片、帶角色 id） ─────────
  function call(o) {
    var B = BG(), W = root.WOS;
    if (!B || !W || !W.live || typeof W.api !== 'function') return Promise.reject(Object.assign(new Error('沒有連上 WARMTH'), { why: 'offline' }));
    var tk = o.token, bd = o.budget;
    return ready().then(function (s) {
      if (s !== 'ai') throw Object.assign(new Error('示範模式'), { why: s === 'offline' ? 'offline' : 'demo' });
      if (tk && tk.cancelled) throw Object.assign(new Error('已經取消'), { why: 'cancelled' });
      if (bd) { if (bd.calls >= bd.max) throw Object.assign(new Error('這一局的 AI 次數用完了'), { why: 'budget' }); bd.calls++; }
      var ms = clamp(o.timeoutMs || 25000, 3000, 90000);
      var body = { system: String(o.system || '').slice(0, 8000), prompt: String(o.prompt || '').slice(0, 4000), maxTokens: clamp(o.maxTokens || 400, 200, 2000), timeoutMs: ms, fast: true };
      if (o.image) { var m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(o.image); if (m) body.image = { mime: m[1], data: m[2] }; }
      if (o.characterId) body.characterId = o.characterId;
      var timer, late = new Promise(function (_, rej) { timer = setTimeout(function () { rej(Object.assign(new Error('模型想太久了'), { why: 'timeout' })); }, ms + 2000); });
      return Promise.race([W.api('/api/ai/design', { body: body }), late]).then(function (r) {
        clearTimeout(timer);
        if (tk && tk.cancelled) throw Object.assign(new Error('已經取消'), { why: 'cancelled' });
        var text = B.clean ? B.clean(String(r && r.text || ''), { keepFences: true }) : String(r && r.text || '');
        if (!text.trim()) throw Object.assign(new Error('模型沒有回內容'), { why: 'empty' });
        if (r && r.noImage) VISION.ok = false; else if (o.image) VISION.ok = true;
        return { text: text, noImage: !!(r && r.noImage) };
      }, function (e) { clearTimeout(timer); throw (B.explain ? B.explain(e) : e); });
    });
  }
  // 這一次開頁面以來，模型看不看得到圖片（第一次帶圖叫過才知道）
  var VISION = { ok: null };
  function charId(s) { var p = s && s.person; return p && !p.fallback && p.isChar && p.id ? String(p.id) : ''; }
  function who(s) {
    var p = s.person || {}, bits = [];
    if (p.occupation) bits.push(p.occupation);
    if (p.persona) bits.push(p.persona.slice(0, 140));
    if (p.notes) bits.push('說話方式：' + p.notes.slice(0, 80));
    return '你是「' + s.name + '」' + (bits.length ? '（' + bits.join('；') + '）' : '') + '。';
  }

  // ───────── 看圖：把畫作變成給模型的圖片 ─────────
  function imageOf(draw) {
    var C = DC(); if (!C || !root.document) return '';
    try { return C.image(draw, { max: 512, type: 'image/jpeg', quality: 0.86 }); } catch (e) { return ''; }
  }
  /** 模型看不到圖片時：縮成 40×30 的點陣，每格一個顏色代號 */
  var GRID_KEY = { K: '黑', R: '紅', O: '橘', Y: '黃', G: '綠', C: '青', B: '藍', P: '紫', S: '粉', N: '棕', W: '白', A: '灰' };
  function asciiOf(draw) {
    var C = DC(); if (!C || !root.document) return '';
    var cols = 40, rows = 30, cv;
    try { cv = C.render(draw, cols * 4, rows * 4, { paper: false }); } catch (e) { return ''; }
    var d = cv.getContext('2d').getImageData(0, 0, cols * 4, rows * 4).data, out = [];
    for (var r = 0; r < rows; r++) {
      var line = '';
      for (var c = 0; c < cols; c++) {
        var n = 0, R = 0, G = 0, Bl = 0;
        for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) { var i = ((r * 4 + y) * cols * 4 + c * 4 + x) * 4; if (d[i + 3] > 60) { n++; R += d[i]; G += d[i + 1]; Bl += d[i + 2]; } }
        line += n < 3 ? '.' : letterOf(R / n, G / n, Bl / n);
      }
      out.push(line);
    }
    // 上下全空的列拿掉，省一點字
    while (out.length && /^\.+$/.test(out[0])) out.shift();
    while (out.length && /^\.+$/.test(out[out.length - 1])) out.pop();
    return out.join('\n');
  }
  function letterOf(r, g, b) { var n = colorName(r, g, b); for (var k in GRID_KEY) if (GRID_KEY[k] === n) return k; return 'K'; }

  // ───────── 顏色名稱 ─────────
  function rgbOf(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); var n = m ? parseInt(m[1], 16) : 0x2B2B33; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function colorName(r, g, b) {
    if (typeof r === 'string') { var c = rgbOf(r); r = c[0]; g = c[1]; b = c[2]; }
    var mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), h = 0;
    if (d) { var R = r / 255, G = g / 255, B = b / 255; h = mx === R ? 60 * (((G - B) / d) % 6) : mx === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4); if (h < 0) h += 360; }
    if (l < 0.2) return '黑';
    if (s < 0.16) return l > 0.86 ? '白' : l < 0.3 ? '黑' : '灰';
    if (h < 14 || h >= 345) return l > 0.74 ? '粉' : '紅';
    if (h < 45) return l < 0.42 || (s < 0.6 && l < 0.75) ? '棕' : l > 0.85 ? '白' : '橘';
    if (h < 68) return l < 0.35 ? '棕' : l > 0.88 ? '白' : '黃';
    if (h < 160) return '綠';
    if (h < 195) return '青';
    if (h < 255) return '藍';
    if (h < 290) return '紫';
    return l > 0.62 ? '粉' : '紫';
  }

  // ───────── 內建的形狀辨識（示範模式看圖、模型看不到圖時的摘要） ─────────
  function liveOps(ops) { var k = 0; for (var i = ops.length - 1; i >= 0; i--) if (ops[i].t === 'clr' && ops[i].l === '*') { k = i + 1; break; } return { ops: ops.slice(k), base: k }; }
  function xf(m, x, y) { return m ? [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : [x, y]; }
  function mmul(a, b) { return [b[0] * a[0] + b[2] * a[1], b[1] * a[0] + b[3] * a[1], b[0] * a[2] + b[2] * a[3], b[1] * a[2] + b[3] * a[3], b[0] * a[4] + b[2] * a[5] + b[4], b[1] * a[4] + b[3] * a[5] + b[5]]; }
  function bboxOf(P) { var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; P.forEach(function (p) { if (p[0] < b.x0) b.x0 = p[0]; if (p[0] > b.x1) b.x1 = p[0]; if (p[1] < b.y0) b.y0 = p[1]; if (p[1] > b.y1) b.y1 = p[1]; }); return b; }
  function plen(P) { var L = 0; for (var i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }
  function area(P) { var a = 0; for (var i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); }
  function simplify(P, eps) {
    if (P.length < 3) return P.slice();
    var keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
    (function rec(a, b) {
      var ax = P[a][0], ay = P[a][1], bx = P[b][0], by = P[b][1], L = Math.hypot(bx - ax, by - ay) || 1e-9, best = -1, bd = 0;
      for (var i = a + 1; i < b; i++) { var d = Math.abs((bx - ax) * (ay - P[i][1]) - (ax - P[i][0]) * (by - ay)) / L; if (d > bd) { bd = d; best = i; } }
      if (bd > eps && best > 0) { keep[best] = 1; rec(a, best); rec(best, b); }
    })(0, P.length - 1);
    return P.filter(function (_, i) { return keep[i]; });
  }
  function hull(P) {
    var Q = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), lo = [], up = [];
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    Q.forEach(function (p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    for (var i = Q.length - 1; i >= 0; i--) { var p = Q[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function perim(P) { var L = 0; for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; }
  /** 封閉多邊形：一直拿掉轉角最小的頂點，剩下的大轉角就是「角」 */
  function cornersOf(H) {
    var V = H.slice();
    function turn(i) { var n = V.length, a = V[(i - 1 + n) % n], b = V[i], c = V[(i + 1) % n], d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); }
    while (V.length > 3) { var mi = -1, mv = 9; for (var i = 0; i < V.length; i++) { var t = turn(i); if (t < mv) { mv = t; mi = i; } } if (mv > 0.62) break; V.splice(mi, 1); }
    var c = 0; for (var j = 0; j < V.length; j++) if (turn(j) > 0.75) c++;
    return V.length <= 4 ? V.length : c;
  }
  function turnInfo(S, closed) {
    var n = S.length, corners = 0, net = 0, tot = 0, flips = 0, last = 0;
    var M = closed ? n : n - 1;
    for (var i = closed ? 0 : 1; i < M; i++) {
      var a = S[(i - 1 + n) % n], b = S[i], c = S[(i + 1) % n];
      var a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]), d = a2 - a1;
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) > 0.12) { var sg = d > 0 ? 1 : -1; if (last && sg !== last) flips++; last = sg; }
      net += d; tot += Math.abs(d); if (Math.abs(d) > 0.85) corners++;
    }
    return { corners: corners, net: net, tot: tot, flips: flips };
  }
  function strokeItem(P, color) {
    var b = bboxOf(P), w = b.x1 - b.x0, h = b.y1 - b.y0, diag = Math.hypot(w, h), it = { color: color, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, w: w, h: h, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, size: diag };
    if (diag < 2.4) { it.kind = 'dot'; return it; }
    var L = plen(P), chord = Math.hypot(P[P.length - 1][0] - P[0][0], P[P.length - 1][1] - P[0][1]), M = Math.max(w, h), tol = Math.max(3, 0.22 * M);
    var closed = chord < tol && L > M * 2.2;
    if (!closed && L > M * 2.2 && P.length > 8) {
      // 畫圓常常會多畫一小段蓋過起點：後半段如果有回到起點附近，就從那裡剪掉，當成封閉圖形
      var acc = 0, best = -1, bd = tol;
      for (var i = 1; i < P.length; i++) {
        acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        if (acc < L * 0.6 || acc < M * 2.2) continue;
        var d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]);
        if (d < bd) { bd = d; best = i; }
      }
      if (best > 0) { P = P.slice(0, best + 1); L = plen(P); chord = bd; closed = true; }
    }
    var S = simplify(P, Math.max(0.6, diag * (closed ? 0.045 : 0.02))), T = turnInfo(closed ? S.slice(0, -1) : S, closed);
    // 塗色：來回塗的線（很長、一直折返）
    if (!closed && L / diag > 2.6 && S.length >= 6 && T.tot / S.length > 1.0) { it.kind = 'hatch'; it.len = L; return it; }
    if (closed) {
      var H = hull(P), hA = area(H), hP = perim(H), circ = 4 * Math.PI * hA / (hP * hP), fillR = hA / Math.max(1e-6, w * h), sol = area(P) / Math.max(1e-6, hA), asp = w / (h || 1e-9), cor = cornersOf(H);
      if (sol < 0.62 && T.corners >= 6) it.kind = 'star';
      else if (fillR > 0.88) it.kind = 'rect';
      else if (cor === 3 && fillR < 0.68) it.kind = 'tri';
      else if (circ > 0.86 && asp > 0.7 && asp < 1.43) it.kind = 'circle';
      else if (circ > 0.78) it.kind = 'oval';
      else it.kind = 'blob';
      it.closed = true;
    } else if (T.flips >= 3 && L / (chord || 1e-9) < 1.6 && T.corners < 4) { it.kind = 'wave'; }
    else if (L / (chord || 1e-9) < 1.12) {
      it.kind = 'line'; it.dir = w > h * 2.5 ? 'h' : h > w * 2.5 ? 'v' : 'd';
    } else if (Math.abs(T.net) > Math.PI * 2.6) it.kind = 'spiral';
    else if (T.corners >= 4 && L / chord > 1.5) it.kind = 'zigzag';
    else it.kind = 'curve';
    it.len = L;
    return it;
  }
  function shapeItem(o, m) {
    if (o.k === 'poly') { var P = (o.pts || []).map(function (p) { var q = xf(m, p[0], p[1]); return [q[0] * 100, q[1] * 75]; }); var it = strokeItem(P.concat([P[0]]), o.c); if (o.fill) { it.fill = o.c; it.closed = true; if (it.kind === 'curve' || it.kind === 'zigzag' || it.kind === 'line') it.kind = 'blob'; } return it; }
    var a = xf(m, o.x0, o.y0), b = xf(m, o.x1, o.y1), x0 = Math.min(a[0], b[0]) * 100, x1 = Math.max(a[0], b[0]) * 100, y0 = Math.min(a[1], b[1]) * 75, y1 = Math.max(a[1], b[1]) * 75, w = x1 - x0, h = y1 - y0;
    var r = { color: o.c, x0: x0, y0: y0, x1: x1, y1: y1, w: w, h: h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.hypot(w, h) };
    if (o.k === 'line') { r.kind = 'line'; r.dir = w > h * 2.5 ? 'h' : h > w * 2.5 ? 'v' : 'd'; }
    else if (o.k === 'rect') { r.kind = 'rect'; r.closed = true; }
    else { r.kind = w / (h || 1e-9) > 0.7 && w / (h || 1e-9) < 1.43 ? 'circle' : 'oval'; r.closed = true; }
    if (r.size < 2.4 || (o.fill && r.kind === 'circle' && r.size < 7)) r.kind = 'dot';
    if (o.fill && r.closed) r.fill = o.c;
    return r;
  }
  function overlapFrac(a, b) { // a 有多少面積在 b 裡面
    var w = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)), h = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    return (w * h) / Math.max(1e-6, (a.x1 - a.x0) * (a.y1 - a.y0));
  }
  /** 畫作 → 一堆看得懂的元素 */
  function itemsOf(draw) {
    var C = DC(), d = C && C.unpack ? C.unpack(draw) : draw;
    if (!d || !Array.isArray(d.ops)) return [];
    var lv = liveOps(d.ops), T = {}, items = [];
    d.ops.forEach(function (o, i) { if (o.t === 'tf' && o.m) (o.ids || []).forEach(function (id) { T[id] = T[id] ? mmul(T[id], o.m) : o.m.slice(); }); });
    lv.ops.forEach(function (o, k) {
      var i = k + lv.base, m = T[i] || null;
      if (o.t === 's' && o.b !== 'eraser' && o.pts && o.pts.length && typeof o.pts !== 'string') items.push(strokeItem(o.pts.map(function (p) { var q = xf(m, p[0], p[1]); return [q[0] * 100, q[1] * 75]; }), o.c));
      else if (o.t === 'sh') items.push(shapeItem(o, m));
      else if (o.t === 'f') { var q = xf(m, o.x, o.y); items.push({ kind: 'fill', color: o.c, cx: q[0] * 100, cy: q[1] * 75, x0: q[0] * 100, y0: q[1] * 75, x1: q[0] * 100, y1: q[1] * 75, w: 0, h: 0, size: 0 }); }
    });
    // 實心色塊（圖形工具或 AI 的 sh）和它的輪廓是同一個東西：合成一個，顏色用塗的那個
    var solids = items.filter(function (it) { return it.fill && it.closed; });
    items = items.filter(function (it) {
      if (it.fill || !it.closed) return true;
      var twin = solids.filter(function (f) { return overlapFrac(it, f) > 0.72 && overlapFrac(f, it) > 0.72; })[0];
      if (twin) { if (it.kind === 'tri' || it.kind === 'star') twin.kind = it.kind; return false; }
      return true;
    });
    // 塗色的線、油漆桶 → 算成它所在那個封閉圖形的顏色
    var closed = items.filter(function (it) { return it.closed; });
    items = items.filter(function (it) {
      if (it.kind !== 'hatch' && it.kind !== 'fill') return true;
      var host = null;
      closed.forEach(function (c) { if (c === it) return; var f = it.kind === 'fill' ? (it.cx >= c.x0 && it.cx <= c.x1 && it.cy >= c.y0 && it.cy <= c.y1 ? 1 : 0) : overlapFrac(it, c); if (f > 0.6 && (!host || c.size < host.size)) host = c; });
      if (host) { if (!host.fill) host.fill = it.color; return false; }
      return true;
    });
    // 沒有輪廓的塗色：同色、重疊的塗色線合成一團色塊
    var out = [];
    items.forEach(function (it) {
      if (it.kind === 'hatch') {
        var g = null; out.forEach(function (o) { if (o.kind === 'blob' && o._z && colorName(o.fill) === colorName(it.color) && (overlapFrac(it, o) > 0.15 || overlapFrac(o, it) > 0.15)) g = o; });
        if (g) { g.x0 = Math.min(g.x0, it.x0); g.y0 = Math.min(g.y0, it.y0); g.x1 = Math.max(g.x1, it.x1); g.y1 = Math.max(g.y1, it.y1); g.w = g.x1 - g.x0; g.h = g.y1 - g.y0; g.cx = (g.x0 + g.x1) / 2; g.cy = (g.y0 + g.y1) / 2; g.size = Math.hypot(g.w, g.h); return; }
        out.push({ kind: 'blob', _z: 1, closed: true, fill: it.color, color: it.color, x0: it.x0, y0: it.y0, x1: it.x1, y1: it.y1, w: it.w, h: it.h, cx: it.cx, cy: it.cy, size: it.size });
        return;
      }
      out.push(it);
    });
    out.forEach(function (it) { it.cname = colorName(it.fill || it.color); });
    return out;
  }

  // 看到的元素 → 可能是什麼（規則都是看得到的特徵，不偷看題目）
  function isRound(it) { return it.kind === 'circle' || it.kind === 'oval'; }
  function within(a, b) { return a.cx > b.x0 && a.cx < b.x1 && a.cy > b.y0 && a.cy < b.y1 && a.size < b.size; }
  function hOverlap(a, b) { return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > Math.min(a.w, b.w) * 0.3; }
  var RULES = [
    function (I) { // 臉、貓、熊
      var faces = I.filter(function (it) { return isRound(it) && it.size > 14; }).sort(function (a, b) { return b.size - a.size; });
      for (var k = 0; k < faces.length; k++) {
        var f = faces[k], eyes = I.filter(function (it) { return (it.kind === 'dot' || (isRound(it) && it.size < f.size * 0.25)) && within(it, f) && it.cy < f.cy + f.h * 0.1; });
        if (eyes.length < 2) continue;
        var ears = I.filter(function (it) { return (it.kind === 'tri' || it.kind === 'blob') && it.cy < f.y0 + f.h * 0.25 && it.size < f.size * 0.7 && hOverlap(it, f); });
        var roundEars = I.filter(function (it) { return isRound(it) && it !== f && it.size < f.size * 0.6 && it.size > f.size * 0.18 && it.cy < f.y0 + f.h * 0.2 && hOverlap(it, f); });
        var mouth = I.some(function (it) { return (it.kind === 'curve' || it.kind === 'line') && within(it, f) && it.cy > f.cy; });
        if (ears.length >= 2) return { w: '貓', p: 0.62, why: '圓臉上有兩個尖耳朵' };
        if (roundEars.length >= 2) return { w: '熊', p: 0.55, why: '圓臉上有兩個圓耳朵' };
        return { w: mouth ? '笑臉' : '臉', p: mouth ? 0.6 : 0.45, why: '圓裡面有眼睛' };
      }
    },
    function (I) { // 氣球（紅色、上面的圓也可能是氣球，所以排在太陽前面）
      var bal = I.filter(function (it) { return isRound(it) && it.size > 6; });
      for (var i = 0; i < bal.length; i++) { var b = bal[i], str = I.filter(function (it) { return (it.kind === 'line' || it.kind === 'curve' || it.kind === 'wave') && it.h > it.w && it.y0 > b.cy && it.y0 < b.y1 + 4 && Math.abs(it.cx - b.cx) < b.w; })[0]; if (str && str.h > b.h * 0.8) return { w: '氣球', p: b.cname !== '黑' ? 0.6 : 0.45, why: '圓下面接著一條長線' }; }
    },
    function (I) { // 沒上色的太陽：圓的四周有一圈短線
      var rs = I.filter(function (it) { return (isRound(it) || it.kind === 'blob') && it.size > 6; });
      for (var i = 0; i < rs.length; i++) {
        var c = rs[i], sect = {};
        I.forEach(function (it) { if (it.kind !== 'line' || it.size > c.size) return; var d = Math.hypot(it.cx - c.cx, it.cy - c.cy); if (d < c.size * 0.4 || d > c.size * 1.2) return; sect[Math.round((Math.atan2(it.cy - c.cy, it.cx - c.cx) + Math.PI) / (Math.PI / 4)) % 8] = 1; });
        if (Object.keys(sect).length >= 5) return { w: '太陽', p: 0.66, why: '圓的四周有一圈光芒' };
      }
    },
    function (I) { // 太陽、月亮
      var s = I.filter(function (it) { return (isRound(it) || it.kind === 'blob') && (it.cname === '黃' || it.cname === '橘') && it.cy < 38 && it.size > 7; })[0];
      if (s) { var rays = I.filter(function (it) { return it.kind === 'line' && it.size < s.size && Math.hypot(it.cx - s.cx, it.cy - s.cy) < s.size * 1.1; }).length; return { w: '太陽', p: rays >= 3 ? 0.82 : 0.5, why: '上面的黃色圓' + (rays >= 3 ? '有光芒' : '') }; }
      var m = I.filter(function (it) { return it.kind === 'curve' && (it.cname === '黃' || it.cname === '白') && it.cy < 35 && it.size > 6; })[0];
      if (m) return { w: '月亮', p: 0.45, why: '上面有黃色的彎月' };
    },
    function (I) { // 房子
      var tri = I.filter(function (it) { return it.kind === 'tri' || (it.kind === 'blob' && it.h < it.w); });
      for (var i = 0; i < tri.length; i++) { var t = tri[i], base = I.filter(function (it) { return it.kind === 'rect' && hOverlap(it, t) && Math.abs(it.y0 - t.y1) < Math.max(5, t.h * 0.4); })[0]; if (base) return { w: '房子', p: 0.72, why: '方塊上面有三角形屋頂' }; }
    },
    function (I) { // 樹
      var crown = I.filter(function (it) { return (isRound(it) || it.kind === 'blob') && it.cname === '綠' && it.size > 8; })[0];
      if (crown) { var trunk = I.filter(function (it) { return (it.kind === 'rect' || it.kind === 'line') && (it.cname === '棕' || it.cname === '黑') && it.h > it.w && it.cy > crown.cy && hOverlap(it, crown); })[0]; if (trunk) return { w: '樹', p: 0.72, why: '綠色的樹冠和棕色樹幹' }; }
      // 沒上色：大圓（或一團）下面接著細長的方塊
      var big = I.filter(function (it) { return (isRound(it) || it.kind === 'blob') && it.size > 12; });
      for (var i = 0; i < big.length; i++) { var cr = big[i], tr = I.filter(function (it) { return it.kind === 'rect' && it.h > it.w * 1.6 && it.w < cr.w * 0.5 && it.y0 > cr.cy && it.y0 < cr.y1 + 4 && Math.abs(it.cx - cr.cx) < cr.w * 0.25; })[0]; if (tr) return { w: '樹', p: 0.48, why: '圓圓的樹冠下面接著樹幹' }; }
    },
    function (I) { // 雪人
      var r = I.filter(function (it) { return isRound(it) && it.size > 8; });
      for (var i = 0; i < r.length; i++) for (var j = 0; j < r.length; j++) { var a = r[i], b = r[j]; if (a !== b && a.size < b.size && a.cy < b.cy && Math.abs(a.cx - b.cx) < b.w * 0.3 && Math.abs(a.y1 - b.y0) < b.h * 0.3 && (a.cname === '白' || a.cname === '黑') && (b.cname === '白' || b.cname === '黑')) return { w: '雪人', p: 0.58, why: '上小下大兩個圓疊在一起' }; }
    },
    function (I) { // 車
      var body = I.filter(function (it) { return (it.kind === 'rect' || it.kind === 'blob' || it.kind === 'oval') && it.w > it.h * 1.4 && it.size > 14; });
      for (var i = 0; i < body.length; i++) { var b = body[i], wheels = I.filter(function (it) { return isRound(it) && it.size < b.size * 0.45 && Math.abs(it.cy - b.y1) < b.h * 0.45 && it.cx > b.x0 - 3 && it.cx < b.x1 + 3; }); if (wheels.length >= 2) return { w: '車', p: 0.66, why: '長長的車身下面有兩個輪子' }; }
    },
    function (I) { // 花
      var cen = I.filter(function (it) { return isRound(it) || it.kind === 'dot'; });
      for (var i = 0; i < cen.length; i++) { var c = cen[i], pet = I.filter(function (it) { return it !== c && (isRound(it) || it.kind === 'blob') && it.size < c.size * 2.2 && Math.hypot(it.cx - c.cx, it.cy - c.cy) < Math.max(c.size, it.size) * 1.2; }); if (pet.length >= 4) return { w: '花', p: 0.62, why: '中間的圓圍著一圈花瓣' }; }
      var stem = I.filter(function (it) { return (it.kind === 'line' || it.kind === 'curve') && it.cname === '綠' && it.h > it.w; })[0];
      if (stem) { var head = I.filter(function (it) { return (isRound(it) || it.kind === 'blob') && it.cname !== '綠' && Math.abs(it.cy - stem.y0) < 6 && hOverlap(it, stem); })[0]; if (head) return { w: '花', p: 0.55, why: '綠色的莖上面有一朵' }; }
    },
    function (I) { // 魚
      var bodies = I.filter(function (it) { return it.kind === 'oval' && it.w > it.h * 1.3; });
      for (var i = 0; i < bodies.length; i++) { var b = bodies[i], tail = I.filter(function (it) { return (it.kind === 'tri' || it.kind === 'blob') && it.size < b.size * 0.8 && Math.abs(it.cy - b.cy) < b.h * 0.5 && (Math.abs(it.cx - b.x0) < b.w * 0.3 || Math.abs(it.cx - b.x1) < b.w * 0.3); })[0]; if (tail) return { w: '魚', p: 0.6, why: '橢圓身體加一個三角尾巴' }; }
    },
    function (I) { // 人
      var heads = I.filter(function (it) { return isRound(it) && it.size > 4 && it.size < 30; });
      for (var i = 0; i < heads.length; i++) { var h = heads[i], body = I.filter(function (it) { return it.kind === 'line' && it.dir === 'v' && Math.abs(it.cx - h.cx) < h.w * 0.6 && Math.abs(it.y0 - h.y1) < 4; })[0]; if (body) { var limbs = I.filter(function (it) { return it.kind === 'line' && it !== body && it.cy > h.y1 - 2; }).length; if (limbs >= 2) return { w: '人', p: 0.58, why: '圓頭、身體和手腳' }; } }
    },
    function (I) { // 星星、愛心
      var st = I.filter(function (it) { return it.kind === 'star'; })[0]; if (st) return { w: '星星', p: 0.62, why: '有很多尖角的形狀' };
    },
    function (I) { // 海、雨、草
      var waves = I.filter(function (it) { return (it.kind === 'wave' || it.kind === 'curve' || it.kind === 'zigzag') && (it.cname === '藍' || it.cname === '青') && it.w > it.h * 2; });
      if (waves.length >= 2) return { w: '海', p: 0.55, why: '好幾條藍色的波浪' };
      var drops = I.filter(function (it) { return (it.kind === 'line' || it.kind === 'dot') && (it.cname === '藍' || it.cname === '青') && it.size < 10; });
      if (drops.length >= 5) return { w: '雨', p: 0.55, why: '很多藍色的短線' };
      var grass = I.filter(function (it) { return (it.kind === 'zigzag' || it.kind === 'wave' || it.kind === 'line') && it.cname === '綠' && it.cy > 50; });
      if (grass.length >= 2) return { w: '草地', p: 0.45, why: '下面綠綠的' };
    },
    function (I) { // 山
      var big = I.filter(function (it) { return it.kind === 'tri' && it.size > 22 && it.cy > 28; });
      if (big.length) return { w: '山', p: 0.5, why: '大大的三角形' };
    },
    function (I) { // 蘋果
      var ap = I.filter(function (it) { return isRound(it) && it.cname === '紅' && it.size > 8; })[0];
      if (ap) { var top = I.some(function (it) { return it !== ap && (it.cname === '綠' || it.cname === '棕') && it.size < ap.size * 0.6 && it.cy < ap.y0 + ap.h * 0.2 && hOverlap(it, ap); }); if (top) return { w: '蘋果', p: 0.6, why: '紅色的圓上面有葉子' }; }
    },
    function (I) { // 雲
      var c = I.filter(function (it) { return (it.kind === 'blob' || isRound(it)) && (it.cname === '白' || it.cname === '灰' || it.cname === '藍') && it.cy < 30 && it.w > it.h; });
      if (c.length) return { w: '雲', p: 0.4, why: '上面一團白白的' };
    },
    function (I) { // 只有一個圓
      var main = I.filter(function (it) { return it.kind !== 'dot'; });
      if (main.length === 1 && isRound(main[0])) { var cn = main[0].cname; return { w: cn === '橘' ? '籃球' : cn === '黃' ? '太陽' : cn === '紅' ? '蘋果' : cn === '綠' ? '西瓜' : '球', p: 0.32, why: '一個' + cn + '色的圓' }; }
    }
  ];
  // 天然型、電波型、腹黑會看成很像的東西
  var LOOKALIKE = { '太陽': ['荷包蛋', '向日葵', '橘子'], '臉': ['月亮', '饅頭'], '笑臉': ['滿月', '鬆餅'], '房子': ['帳篷', '鳥籠'], '樹': ['花椰菜', '棒棒糖', '雲朵'], '車': ['麵包', '鞋子'],
    '人': ['火柴人', '稻草人'], '星星': ['海星', '雪花'], '海': ['麵條', '頭髮'], '雲': ['綿羊', '棉花糖'], '球': ['湯圓', '珍珠'], '魚': ['葉子', '飛船'], '雪人': ['葫蘆', '不倒翁'],
    '氣球': ['棒棒糖', '蝌蚪'], '山': ['飯糰', '布丁'], '花': ['煙火', '風車'], '貓': ['狐狸', '貓頭鷹'], '熊': ['老鼠', '無尾熊'], '蘋果': ['番茄', '櫻桃'], '雨': ['麵線', '下雪'], '月亮': ['香蕉', '指甲'], '草地': ['刺蝟', '地毯'], '籃球': ['橘子', '南瓜'], '西瓜': ['保齡球', '青蛙'] };
  var KIND_ZH = { circle: '圓', oval: '橢圓', tri: '三角形', rect: '方塊', star: '星形', blob: '色塊', line: '線', curve: '彎彎的線', wave: '波浪線', zigzag: '鋸齒線', spiral: '漩渦', dot: '點', hatch: '塗鴉' };
  /** 照實描述看到的形狀（沒有認出是什麼的時候） */
  var MW = { line: '條', curve: '條', wave: '條', zigzag: '條', hatch: '團', blob: '團' };
  var NUM_ZH = ['', '一', '兩', '三', '四', '五'];
  function literal(I) {
    var dots = I.filter(function (it) { return it.kind === 'dot'; }).length;
    function score(it) { return it.size * (it.closed ? 1.25 : 1) * (it.kind === 'dot' ? 0.3 : 1); }
    var main = I.filter(function (it) { return it.kind !== 'fill' && (it.kind !== 'dot' || dots <= 8); }).sort(function (a, b) { return score(b) - score(a); });
    if (!main.length) return '一張空白的紙';
    function grp(x) { return function (it) { return it.kind === x.kind && it.cname === x.cname; }; }
    function nm(it, n) {
      var sz = it.kind === 'dot' ? '' : it.size > 45 ? '大大的' : it.size < 9 ? '小小的' : '', c = it.cname && it.cname !== '黑' ? it.cname + '色的' : '';
      var mw = MW[it.kind] || '個', cnt = n >= 6 ? '好幾' : NUM_ZH[n || 1];
      return cnt + mw + sz + c + KIND_ZH[it.kind];
    }
    function rel(b, a) {
      if (within(b, a) && overlapFrac(b, a) > 0.7) return '裡面有';
      var dx = (b.cx - a.cx) / Math.max(1, a.w), dy = (b.cy - a.cy) / Math.max(1, a.h), touch = overlapFrac(b, a) > 0.15;
      if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? (touch ? '上面接著' : '上面有') : (touch ? '下面接著' : '下面有');
      return dx < 0 ? (touch ? '左邊接著' : '左邊有') : (touch ? '右邊接著' : '右邊有');
    }
    var a = main[0], na = main.filter(grp(a)).length, s = nm(a, na);
    var rest = main.filter(function (it) { return !grp(a)(it); });
    if (rest.length) {
      var b = rest[0], nb = rest.filter(grp(b)).length;
      // 同一組東西在兩邊（例如兩隻耳朵）就不說左右
      var bs = rest.filter(grp(b)), split = nb >= 2 && bs.some(function (it) { return it.cx < a.cx - a.w * 0.1; }) && bs.some(function (it) { return it.cx > a.cx + a.w * 0.1; });
      var r = rel(b, a);
      if (split && /左邊|右邊/.test(r)) r = '兩邊有';
      s += '，' + r + nm(b, nb);
      var more = rest.filter(function (it) { return !grp(b)(it); });
      if (more.length) {
        var c = more[0], nc = more.filter(grp(c)).length;
        s += '，還有' + nm(c, nc);
      }
    }
    return s;
  }
  function perceive(draw) {
    var I = itemsOf(draw), concepts = [];
    RULES.forEach(function (f) { try { var r = f(I); if (r) concepts.push(r); } catch (e) { /* 略過 */ } });
    concepts.sort(function (a, b) { return b.p - a.p; });
    return { items: I, concepts: concepts, text: literal(I), empty: !I.length };
  }

  // ───────── 傳話：AI 的一步 ─────────
  var SHAPE_DOC = [
    '{"t":"circle","cx":50,"cy":30,"r":10}',
    '{"t":"ellipse","cx":50,"cy":40,"rx":20,"ry":12}',
    '{"t":"rect","x0":20,"y0":40,"x1":60,"y1":70}',
    '{"t":"line","pts":[[10,60],[30,50],[50,62]],"smooth":true}（開放的線，最多 24 個點）',
    '{"t":"poly","pts":[[40,20],[50,5],[60,20]]}（封閉的形狀）',
    '{"t":"arc","cx":50,"cy":40,"r":8,"a0":20,"a1":160}（角度，0 是右邊、順時針）',
    '{"t":"dot","cx":45,"cy":28,"r":1.5}'
  ].join('\n');
  function drawSystem(s, rules) {
    var p = s.persona, r = rules || {};
    return who(s) + '你正在和朋友玩畫畫傳話遊戲，輪到你畫畫。\n' +
      '你的畫風（' + p.zh + '）：' + p.detail + '。\n' +
      '請把題目畫成「圖形稿」，只輸出一個 JSON 物件 {"shapes":[…]}，不要任何其他文字。畫布寬 100、高 75，左上角是 (0,0)。可以用的圖形：\n' + SHAPE_DOC + '\n' +
      '每個圖形可以加 "fill":"#RRGGBB"（塗滿）、"stroke":"#RRGGBB"（線的顏色，預設黑色；"none" 不要線）、"lw":0.8（線寬）。\n' +
      '先畫大的色塊，再畫細節；主體畫大一點、放在中間；可以加簡單背景。\n' +
      (r.palette ? '這一回合只能用這幾個顏色：' + r.palette.join('、') + '（fill 和 stroke 都只能用這些）。\n' : '') +
      (r.oneStroke ? '一筆到底：整張畫只能是一條不斷開的線。只能輸出 1 個 {"t":"line","pts":[…]}，最多 70 個點，不能用別的圖形，也不能塗色。\n' : '') +
      '絕對不能寫字、注音、字母、數字或任何文字符號（這個遊戲禁止把答案寫出來）。';
  }
  /** 照題目畫一張圖 → { draw, source:'llm'|'doodle', why? } */
  function drawText(s, text, o) {
    o = o || {};
    var rules = o.rules || {}, seed = hash(s.id + '|' + text + '|' + (o.salt || '')), styleKey = s.persona.style;
    var style = Object.assign({}, DS().STYLES[styleKey] || DS().STYLES.neat, { seed: seed });
    if (rules.oneStroke) style.fill = 'none';
    function finish(shapes, source, why) {
      if (rules.palette) shapes = recolor(shapes, rules.palette);
      if (rules.oneStroke) shapes = oneLine(shapes);
      var d = DS().toDraw(shapes, style);
      if (o.bg) d.bg = o.bg;
      return { draw: d, source: source, why: why || '' };
    }
    function doodle(why) {
      var D = DD();
      var r = D ? D.compose(text, { seed: seed, cat: o.cat }) : { shapes: [], match: 'none' };
      return finish(r.shapes, 'doodle', why || r.match);
    }
    if (state() !== 'ai') return Promise.resolve(doodle('demo'));
    return call({ system: drawSystem(s, rules), prompt: '題目：' + clip(text, 80), maxTokens: 1800, timeoutMs: o.timeoutMs || 45000, token: o.token, budget: o.budget, characterId: charId(s) })
      .then(function (r) {
        var shapes = DS().parse(r.text);
        if (shapes.length < (rules.oneStroke ? 1 : 3)) return doodle('format');
        return finish(shapes, 'llm');
      }, function (e) { return doodle(e && e.why || 'error'); });
  }
  function nearest(hex, pal) {
    var a = rgbOf(hex), best = pal[0], bd = 1e9;
    pal.forEach(function (c) { var b = rgbOf(c), d = Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2); if (d < bd) { bd = d; best = c; } });
    return best;
  }
  function recolor(shapes, pal) {
    return shapes.map(function (s) {
      var c = {}; for (var k in s) c[k] = s[k];
      if (c.fill) c.fill = nearest(c.fill, pal);
      c.stroke = c.stroke === 'none' ? 'none' : nearest(c.stroke || '#2B2B33', pal);
      return c;
    });
  }
  /** 一筆到底：把所有圖形的輪廓接成一條線（不提筆，從一個圖形直接拉到下一個） */
  function oneLine(shapes) {
    if (shapes.length === 1 && shapes[0].t === 'line') { var only = {}; for (var k in shapes[0]) only[k] = shapes[0][k]; delete only.fill; return [only]; }
    var P = [], color = '#2B2B33';
    shapes.forEach(function (s, i) {
      var Q = [];
      if (s.t === 'circle' || s.t === 'dot' || s.t === 'ellipse') { var rx = s.rx || s.r, ry = s.ry || s.r, n = clamp(Math.round((rx + ry) * 0.8), 8, 18); for (var j = 0; j <= n; j++) { var a = j / n * Math.PI * 2; Q.push([s.cx + Math.cos(a) * rx, s.cy + Math.sin(a) * ry]); } }
      else if (s.t === 'rect') Q = [[s.x0, s.y0], [s.x1, s.y0], [s.x1, s.y1], [s.x0, s.y1], [s.x0, s.y0]];
      else if (s.t === 'poly') Q = s.pts.concat([s.pts[0]]);
      else if (s.t === 'line') Q = s.pts;
      else if (s.t === 'arc') { var a0 = s.a0 * Math.PI / 180, a1 = s.a1 * Math.PI / 180; for (var q = 0; q <= 8; q++) { var t = a0 + (a1 - a0) * q / 8; Q.push([s.cx + Math.cos(t) * s.r, s.cy + Math.sin(t) * s.r]); } }
      if (i === 0 && (s.stroke && s.stroke !== 'none')) color = s.stroke;
      P = P.concat(Q);
    });
    if (P.length > 78) { var step = P.length / 78, R2 = []; for (var x = 0; x < 78; x++) R2.push(P[Math.floor(x * step)]); P = R2; }
    return P.length >= 2 ? [{ t: 'line', pts: P, stroke: color, lw: 0.8 }] : [];
  }

  /** 看一張畫，說它在畫什麼 → { text, source:'vision'|'grid'|'shapes', saw } */
  function describe(s, draw, o) {
    o = o || {};
    var p = s.persona, maxLen = o.maxLen || 20, R = rngOf(hash(s.id + '|' + (o.salt || '') + '|' + JSON.stringify((draw && draw.ops || []).length)));
    function demo() {
      var pc = perceive(draw), t;
      if (pc.empty) t = pick(['一張白紙？', '什麼都沒有……', '空白的畫'], R);
      else {
        var top = pc.concepts[0];
        if (top && top.p >= 0.4) {
          t = top.w;
          var alt = LOOKALIKE[t];
          if (alt && R() < (p.misread || 0) + (p.twist || 0) * 0.6) t = pick(alt, R);
        } else t = pc.text;
      }
      return { text: clip(styleLine(p, t, R), maxLen + 10), source: 'shapes', saw: false };
    }
    if (state() !== 'ai') return Promise.resolve(demo());
    var sys = who(s) + '你正在和朋友玩畫畫傳話遊戲，輪到你看圖猜。你只看得到這一張畫，看不到原本的題目。\n' +
      '請說出這張畫在畫什麼：一句簡短的繁體中文（' + maxLen + ' 個字以內），直接說答案，不要解釋、不要加引號、不要說「我覺得」。\n' +
      '你的說話方式（' + p.zh + '）：' + p.see + '。';
    var img = VISION.ok === false ? '' : imageOf(draw);
    var attempt = img ? call({ system: sys, prompt: '這張畫在畫什麼？', image: img, maxTokens: 200, timeoutMs: o.timeoutMs || 25000, token: o.token, budget: o.budget, characterId: charId(s) }) : Promise.reject({ why: 'noimg' });
    return attempt.then(function (r) {
      if (r.noImage) return grid();
      var t = tidy(r.text, s, maxLen); return t ? { text: t, source: 'vision', saw: true } : demo();
    }, function (e) { return e && e.why === 'noimg' ? grid() : demo(); });
    function grid() {
      var g = asciiOf(draw); if (!g) return demo();
      var pc = perceive(draw);
      var pr = '這是一張畫縮小成的點陣圖（每個字母是一種顏色：' + Object.keys(GRID_KEY).map(function (k) { return k + ' ' + GRID_KEY[k]; }).join('、') + '；. 是空白）：\n' + g + '\n大致的形狀：' + pc.text + '\n這張畫最可能在畫什麼？';
      return call({ system: sys, prompt: pr, maxTokens: 200, timeoutMs: o.timeoutMs || 25000, token: o.token, budget: o.budget, characterId: charId(s) })
        .then(function (r) { var t = tidy(r.text, s, maxLen); return t ? { text: t, source: 'grid', saw: true } : demo(); }, demo);
    }
  }
  function tidy(t, s, maxLen) {
    t = String(t || '').replace(/```[\s\S]*?```/g, '').split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean)[0] || '';
    t = t.replace(new RegExp('^' + String(s.name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[：:]\\s*'), '').replace(/^(答案|回答|我猜|我覺得)[：:是]?\s*/, '');
    t = t.replace(/^[「『"'“]+/, '').replace(/[」』"'”]+$/, '').trim();
    if (/(作為|身為|我是)\s*(一個|一名)?\s*(AI|人工智慧|語言模型)/i.test(t)) return '';
    return clip(t, maxLen + 6);
  }
  // 示範模式的說法：照人格包一下（不叫模型）
  function styleLine(p, t, R) {
    var w = {
      soul: ['肯定是' + t, t + '，絕對沒錯', '這是' + t + '吧'], artist: ['一幅' + t + '的畫', t + '，構圖不錯', '我看到了' + t],
      radio: [t + '……來自宇宙的訊號', '是' + t + '在對我說話', t + '的靈魂'], logic: [t, '應該是' + t, '主體是' + t],
      funny: [t + '（認真臉）', '這不就是' + t + '嗎哈哈', '是' + t + '在搞笑吧'], natural: ['是' + t + '耶～', t + '嗎？好可愛', '欸？' + t + '？'],
      novice: [t + '？', '應該是' + t, '大概是' + t], tsundere: ['哼，' + t + '啦', '這種東西一看就是' + t, '才不是隨便猜的，是' + t],
      gentle: ['是' + t + '吧，畫得好用心', t + '呢', '我看到' + t + '了'], kuudere: [t, t + '。', t],
      puppy: [t + '！！', '是' + t + '對不對！', '我知道！' + t + '！'], scheming: ['表面上是' + t + '呢', '我說是' + t + '就是' + t, t + '……你懂的']
    }[p.id] || [t];
    return pick(w, R);
  }

  /** 出題（經典傳話第一頁、故事接龍開頭）→ { text, source } */
  function writePrompt(s, o) {
    o = o || {};
    var W = DW(), R = rngOf(hash(s.id + '|write|' + (o.salt || ''))), story = o.kind === 'story-start';
    function local() {
      var t = '';
      if (W) {
        try {
          if (o.weird && W.combo) t = W.combo({ rng: R, minor: o.minor });
          else if (W.line) t = W.line({ rng: R, minor: o.minor, cats: o.cats, kind: story ? 'story' : undefined });
          if (!t && W.pick) { var e = W.pick(1, { rng: R, minor: o.minor, cats: o.cats }); t = e && e[0] && e[0].w; }
        } catch (e) { t = ''; }
      }
      if (t && typeof t === 'object') t = t.text || t.w || '';
      return { text: clip(t || pick(['一隻貓在洗澡', '下雨天的公車站', '會飛的蛋糕'], R), story ? 50 : 30), source: 'words' };
    }
    // 只有「AI 異想世界」或故事開頭才請模型出題：其他時候題庫裡手寫的句子就很好畫
    if (state() !== 'ai' || !(o.weird || story)) return Promise.resolve(local());
    var sys = who(s) + '你正在和朋友玩畫畫傳話遊戲，輪到你出題，下一個人要把你寫的畫出來。\n' +
      (story ? '請寫一個故事的開頭第一句（25 個字以內），要有角色和場景，畫得出來。' : '請寫一句天馬行空、但畫得出來的題目（16 個字以內），可以有奇妙的組合。') +
      '\n只輸出這一句，用繁體中文，不要引號、不要解釋。' + (o.minor ? '內容要適合未成年人。' : '');
    return call({ system: sys, prompt: '請出題。你的個性：' + s.persona.tag, maxTokens: 200, timeoutMs: 15000, token: o.token, budget: o.budget, characterId: charId(s) })
      .then(function (r) { var t = tidy(r.text, s, story ? 30 : 20); return t ? { text: t, source: 'llm' } : local(); }, local);
  }

  /** 依樣畫葫蘆：看了幾秒之後憑記憶重畫（記得多少看人格），不用叫模型 */
  function fromMemory(s, prev, o) {
    var C = DC(), d = C ? C.unpack(prev) : prev, p = s.persona, R = rngOf(hash(s.id + '|copy|' + (o && o.salt || ''))), mem = p.memory;
    var lv = liveOps(d.ops || []).ops.filter(function (op) { return (op.t === 's' && op.b !== 'eraser' && op.pts && op.pts.length) || op.t === 'sh'; });
    var scored = lv.map(function (op) {
      var P = op.t === 's' ? op.pts.map(function (q) { return [q[0] * 100, q[1] * 75]; }) : op.k === 'poly' ? (op.pts || []).map(function (q) { return [q[0] * 100, q[1] * 75]; }) : [[op.x0 * 100, op.y0 * 75], [op.x1 * 100, op.y1 * 75]];
      var b = bboxOf(P); return { op: op, P: P, size: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) + (op.fill ? 20 : 0) };
    }).sort(function (a, b) { return b.size - a.size; });
    var keep = Math.max(1, Math.round(scored.length * (0.35 + mem * 0.6))), drift = (1 - mem) * 7, shapes = [];
    var gdx = (R() - 0.5) * drift, gdy = (R() - 0.5) * drift, gk = 1 + (R() - 0.5) * (1 - mem) * 0.4;
    scored.slice(0, keep).forEach(function (x) {
      var op = x.op, dx = gdx + (R() - 0.5) * drift, dy = gdy + (R() - 0.5) * drift, k = gk * (1 + (R() - 0.5) * (1 - mem) * 0.5);
      var cx = 0, cy = 0; x.P.forEach(function (q) { cx += q[0]; cy += q[1]; }); cx /= x.P.length; cy /= x.P.length;
      var mv = function (q) { return [cx + (q[0] - cx) * k + dx, cy + (q[1] - cy) * k + dy]; };
      var color = R() < mem ? op.c : nearest(op.c, ['#2B2B33', '#E8536B', '#F4A23C', '#F6D04D', '#6BBF59', '#4D8FE0', '#8A6BD6', '#9B6B4A']);
      if (op.t === 's') {
        var Q = simplify(x.P, 0.8 + (1 - mem) * 3).map(mv);
        if (Q.length === 1) Q.push([Q[0][0] + 0.3, Q[0][1] + 0.3]);
        shapes.push({ t: 'line', pts: Q.slice(0, 80), stroke: color, lw: clamp((op.s || 6) / 10, 0.3, 4), smooth: Q.length > 3 });
      } else if (op.k === 'rect' || op.k === 'ellipse' || op.k === 'line') {
        var a = mv(x.P[0]), b = mv(x.P[1]);
        if (op.k === 'rect') shapes.push({ t: 'rect', x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]), fill: op.fill ? color : undefined, stroke: op.fill ? undefined : color, lw: clamp((op.s || 6) / 10, 0.3, 4) });
        else if (op.k === 'ellipse') shapes.push({ t: 'ellipse', cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, rx: Math.abs(b[0] - a[0]) / 2 || 0.5, ry: Math.abs(b[1] - a[1]) / 2 || 0.5, fill: op.fill ? color : undefined, stroke: op.fill ? undefined : color, lw: clamp((op.s || 6) / 10, 0.3, 4) });
        else shapes.push({ t: 'line', pts: [a, b], stroke: color, lw: clamp((op.s || 6) / 10, 0.3, 4) });
      } else if (op.k === 'poly') shapes.push({ t: 'poly', pts: x.P.map(mv), fill: color, stroke: 'none' });
    });
    var style = Object.assign({}, DS().STYLES[p.style] || DS().STYLES.neat, { seed: hash(s.id + 'mem') });
    var out = DS().toDraw(DS().parse({ shapes: shapes }), style);
    if (d.bg) out.bg = d.bg;
    return out;
  }

  /** 動畫接龍：描上一幀（洋蔥皮），整個往同一個方向動一點；動的方向每本畫冊固定 */
  var MOTIONS = [[2.2, 0, 0], [-2.2, 0, 0], [0, -1.8, 0], [0, 1.8, 0], [0, 0, 6], [0, 0, -6], [1.6, -1.2, 0], [0, 0, 0, 1.06], [0, 0, 0, 0.95]];
  function nextFrame(s, prev, o) {
    var C = DC(), d = C ? C.unpack(prev) : prev, book = (o && o.book) || 0, step = (o && o.step) || 1, R = rngOf(hash(s.id + '|f|' + book + '|' + step));
    var mv = MOTIONS[hash('motion|' + book) % MOTIONS.length], bounce = Math.sin(step * 0.9) * 0.6;
    var jit = s.persona.style === 'messy' ? 0.8 : s.persona.style === 'tiny' ? 0.5 : 0.15;
    var ops = liveOps(d.ops || []).ops.filter(function (op) { return op.t !== 'clr' && op.t !== 'tf' && op.t !== 'ly'; });
    var cx = 50, cy = 37.5, ang = (mv[2] || 0) * Math.PI / 180, sc = mv[3] || 1;
    function move(x, y) { // 0～1 座標
      var X = x * 100, Y = y * 75, dx = X - cx, dy = Y - cy, ca = Math.cos(ang), sa = Math.sin(ang);
      var nx = cx + (dx * ca - dy * sa) * sc + mv[0] + (R() - 0.5) * jit, ny = cy + (dx * sa + dy * ca) * sc + mv[1] + bounce + (R() - 0.5) * jit;
      // 跑出畫面就從另一邊回來
      if (nx > 108) nx -= 112; if (nx < -8) nx += 112; if (ny > 82) ny -= 86; if (ny < -8) ny += 86;
      return [+(nx / 100).toFixed(4), +(ny / 75).toFixed(4)];
    }
    var t = 0, out = ops.map(function (op) {
      var c = {}; for (var k in op) c[k] = op[k];
      t += 180 + R() * 220; c.at = Math.round(t);
      if (c.t === 's' && Array.isArray(c.pts)) { c.pts = c.pts.map(function (q) { var m = move(q[0], q[1]); return [m[0], m[1], q[2], q[3]]; }); c.seed = 1 + Math.floor(R() * 2e9); t += c.pts.length ? c.pts[c.pts.length - 1][2] : 0; }
      else if (c.t === 'sh' && c.k === 'poly') c.pts = (c.pts || []).map(function (q) { return move(q[0], q[1]); });
      else if (c.t === 'sh') { var a = move(c.x0, c.y0), b = move(c.x1, c.y1); c.x0 = a[0]; c.y0 = a[1]; c.x1 = b[0]; c.y1 = b[1]; }
      else if (c.t === 'f') { var f = move(c.x, c.y); c.x = f[0]; c.y = f[1]; }
      return c;
    });
    return { v: 1, bg: d.bg || 'cream', layers: [{ id: 1, name: '圖層 1', vis: true, op: 1 }], ops: out.map(function (op) { var c = {}; for (var k in op) c[k] = op[k]; c.l = 1; return c; }) };
  }

  /** 漫畫接龍：看上一格，畫下一格（附一句對白）→ { draw, text } */
  function nextPanel(s, prev, o) {
    o = o || {};
    var p = s.persona;
    return describe(s, prev.draw, { token: o.token, budget: o.budget, maxLen: 18, salt: 'panel' + (o.salt || '') }).then(function (seen) {
      var base = String(seen.text || '').replace(/[！!？?。…～]+$/g, '');
      var next = state() === 'ai' ? null : pick(['後來' + base + '跑走了', base + '嚇了一跳', base + '開心地跳起來', '突然下起雨，' + base + '躲起來', base + '遇到了好朋友'], rngOf(hash(s.id + base)));
      var plan = next ? Promise.resolve({ scene: next, line: pick(['咦？', '怎麼會這樣！', '太好了！', '等等我！', '……'], rngOf(hash(base))) })
        : call({ system: who(s) + '你正在玩漫畫接龍。上一格漫畫畫的是：「' + base + '」（' + (prev.text ? '對白：' + prev.text : '沒有對白') + '）。' +
            '請想下一格發生什麼，只輸出 JSON：{"scene":"下一格的畫面（15 字內，畫得出來）","line":"角色的一句對白（12 字內）"}。你的個性：' + p.tag + (o.minor ? '。內容要適合未成年人。' : '。'),
          prompt: '下一格？', maxTokens: 220, timeoutMs: 15000, token: o.token, budget: o.budget, characterId: charId(s) }).then(function (r) {
          var j = BG() && BG().json ? BG().json(r.text) : null;
          return j && j.scene ? { scene: clip(j.scene, 20), line: clip(j.line || '', 14) } : { scene: base + '，然後發生了意外', line: '欸？' };
        }, function () { return { scene: base + '，然後發生了意外', line: '欸？' }; });
      return plan.then(function (pl) { return drawText(s, pl.scene, { token: o.token, budget: o.budget, salt: 'panel', rules: o.rules }).then(function (r) { return { draw: r.draw, text: pl.line, source: r.source, seen: seen }; }); });
    });
  }

  /** 故事接龍：看上一張插圖，接著寫一句故事 */
  function nextStory(s, prev, o) {
    o = o || {};
    return describe(s, prev.draw, { token: o.token, budget: o.budget, maxLen: 18, salt: 'story' }).then(function (seen) {
      var base = String(seen.text || '').replace(/[！!？?。…～]+$/g, '');
      if (state() !== 'ai' || !seen.saw) return { text: clip(pick(['接著，' + base + '出發去冒險。', '這時候，' + base + '聽到奇怪的聲音。', '沒想到' + base + '其實是一場夢。', base + '決定交一個新朋友。'], rngOf(hash(s.id + base))), 50), source: 'shapes' };
      return call({ system: who(s) + '你正在玩故事接龍。上一頁插圖畫的是：「' + base + '」。請接著寫下一句故事（30 字內，繁體中文，要畫得出來），只輸出這一句。你的個性：' + s.persona.tag + (o.minor ? '。內容要適合未成年人。' : '。'),
        prompt: '下一句？', maxTokens: 200, timeoutMs: 15000, token: o.token, budget: o.budget, characterId: charId(s) })
        .then(function (r) { var t = tidy(r.text, s, 40); return { text: t || '接著，' + base + '出發去冒險。', source: 'llm' }; }, function () { return { text: '接著，' + base + '出發去冒險。', source: 'shapes' }; });
    });
  }

  /**
   * 傳話的一步。task＝DPEngine.chain.task(g, seat) 給的（只有上一頁）。o：{ token, budget, minor, cats, mode }
   * → Promise<payload>（{ text } 或 { draw, img }，加上 meta：{ source, demo }）
   */
  function chainStep(s, task, o) {
    o = o || {};
    var k = task.kind, prev = task.prev, rules = task.rules || {}, salt = task.book + ':' + task.step;
    var weird = o.mode === 'aiworld';
    function withImg(r) { var C = DC(), img = ''; try { img = C && root.document ? C.image(r.draw, { max: 320, quality: 0.8 }) : ''; } catch (e) { img = ''; } return { draw: r.draw, img: img, text: r.text, meta: { source: r.source, demo: state() !== 'ai' } }; }
    if (k === 'write') return writePrompt(s, { salt: salt, minor: o.minor, cats: o.cats, weird: weird, kind: o.mode === 'story' ? 'story-start' : '', token: o.token, budget: o.budget }).then(function (r) { return { text: r.text, meta: { source: r.source, demo: state() !== 'ai' } }; });
    if (k === 'guess') return describe(s, prev && prev.draw, { token: o.token, budget: o.budget, salt: salt, timeoutMs: o.timeoutMs }).then(function (r) { return { text: r.text, meta: { source: r.source, demo: !r.saw } }; });
    if (k === 'story') return nextStory(s, prev || {}, { token: o.token, budget: o.budget, minor: o.minor }).then(function (r) { return { text: r.text, meta: { source: r.source, demo: r.source !== 'llm' } }; });
    if (k === 'draw') {
      var text = prev && prev.text ? prev.text : task.secret || '';
      return drawText(s, text, { rules: rules, token: o.token, budget: o.budget, salt: salt, timeoutMs: o.timeoutMs }).then(withImg);
    }
    if (k === 'copy') {
      if (!prev || !prev.draw) return drawText(s, task.secret || '', { rules: rules, token: o.token, budget: o.budget, salt: salt, timeoutMs: o.timeoutMs }).then(withImg);
      return Promise.resolve(withImg({ draw: fromMemory(s, prev.draw, { salt: salt }), source: 'memory' }));
    }
    if (k === 'frame') {
      if (!prev || !prev.draw) return drawText(s, task.secret || '', { rules: rules, token: o.token, budget: o.budget, salt: salt, timeoutMs: o.timeoutMs }).then(withImg);
      return Promise.resolve(withImg({ draw: nextFrame(s, prev.draw, { book: task.book, step: task.step }), source: 'trace' }));
    }
    if (k === 'panel') {
      if (!prev || !prev.draw) return drawText(s, task.secret || '', { rules: rules, token: o.token, budget: o.budget, salt: salt, timeoutMs: o.timeoutMs }).then(function (r) { r.text = pick(['今天天氣真好！', '開始囉！', '咦？', '這是什麼？'], rngOf(hash(salt + s.id))); return withImg(r); });
      return nextPanel(s, prev, { token: o.token, budget: o.budget, minor: o.minor, rules: rules, salt: salt }).then(withImg);
    }
    return Promise.resolve({ text: '……', meta: { source: 'none', demo: true } });
  }

  // ───────── 你畫我猜 ─────────
  function chooseWord(s, choices, R) {
    R = R || Math.random;
    if (!choices || !choices.length) return 0;
    var p = s.persona, idx = choices.map(function (_, i) { return i; });
    if (p.pick === 'easy') idx.sort(function (a, b) { return (choices[a].lv || 2) - (choices[b].lv || 2); });
    else if (p.pick === 'hard') idx.sort(function (a, b) { return (choices[b].lv || 2) - (choices[a].lv || 2); });
    else return Math.floor(R() * choices.length);
    return R() < 0.75 ? idx[0] : idx[Math.floor(R() * idx.length)];
  }
  /** AI 當畫家：畫這個詞 → { draw, source } */
  function drawWord(s, word, o) {
    o = o || {};
    return drawText(s, word.w || word, { token: o.token, budget: o.budget, rules: o.rules, cat: word.cat, salt: 'guess' + (o.salt || ''), timeoutMs: o.timeoutMs });
  }
  function maskOk(w, hint) {
    var cs = chars(w); if (cs.length !== hint.len) return false;
    for (var i = 0; i < cs.length; i++) if (hint.mask[i] != null && hint.mask[i] !== cs[i]) return false;
    return true;
  }
  // 顏色、形狀 → 字裡常出現的字（示範模式從題庫挑候選用）
  var ASSOC = {
    '黃': '黃香蕉檸檬雞太陽月亮玉米星蛋', '橘': '橘柳丁南瓜胡蘿蔔狐狸老虎籃球夕陽', '紅': '紅蘋果草莓番茄消防櫻桃愛心火西瓜辣', '粉': '粉櫻花豬桃蝴蝶結',
    '綠': '綠樹草青蛙西瓜葉森林烏龜仙人掌蔬菜', '藍': '藍海天空鯨魚水雨魚冰', '青': '海水湖冰', '紫': '紫葡萄茄子魔法夜', '棕': '咖啡巧克力熊狗木麵包樹',
    '白': '白雲雪兔牛奶米飯紙羊', '黑': '黑夜烏鴉墨貓頭髮', '灰': '灰石大象老鼠鴿雲',
    circle: '球圓餅蛋太陽月亮西瓜甜甜圈披薩鐘錶臉眼盤', oval: '蛋魚葉臉氣球', tri: '山三角披薩金字塔帽屋頂飯糰樹', rect: '書盒門窗手機電視房冰箱桌箱',
    star: '星海星', line: '筆棒雨草線', zigzag: '閃電鋸齒山草', wave: '海浪水河蛇頭髮', spiral: '蝸牛漩渦棒棒糖蚊香'
  };
  function candidates(hint, pc, words, wrong, R) {
    var W = words || DW(); if (!W || !W.all) return [];
    var pool;
    try { pool = W.all(hint.cat && hint.cat !== 'custom' ? { cats: [hint.cat] } : {}); } catch (e) { pool = []; }
    var seen = {}; (wrong || []).forEach(function (w) { seen[w] = 1; });
    var feats = {}; pc.items.forEach(function (it) { feats[it.cname] = (feats[it.cname] || 0) + Math.max(1, it.size / 10); feats[it.kind] = (feats[it.kind] || 0) + Math.max(1, it.size / 12); });
    var top = pc.concepts.slice(0, 3);
    var list = [];
    pool.forEach(function (e) {
      var w = e.w || e; if (seen[w] || !maskOk(w, hint)) return;
      var sc = 1;
      top.forEach(function (c) { if (w === c.w) sc += 8 * c.p; else if (w.indexOf(c.w) >= 0 || c.w.indexOf(w) >= 0) sc += 4 * c.p; });
      Object.keys(feats).forEach(function (f) { var a = ASSOC[f]; if (!a) return; for (var i = 0; i < w.length; i++) if (a.indexOf(w[i]) >= 0) { sc += 0.6 * Math.min(3, feats[f]); break; } });
      list.push({ w: w, p: sc });
    });
    list.sort(function (a, b) { return b.p - a.p || (R() - 0.5); });
    var tot = list.slice(0, 12).reduce(function (a, b) { return a + b.p; }, 0) || 1;
    return list.slice(0, 12).map(function (x) { return { w: x.w, p: x.p / tot }; });
  }
  /**
   * 你畫我猜：AI 猜的人。o：{
   *   seats: [{ idx, seat }]（AI 猜的人，idx 是座位號碼）,
   *   drawing(): 現在畫面上的畫作 JSON（大家都看得到的），hint(idx): 公開提示（DPEngine.guess.hint）,
   *   wrong(): 已經有人猜錯的詞, submit(idx, text) → 結果 kind（'correct'|'close'|'guess'|…）,
   *   drawSecs, start（開始畫的時間）, words, token, budget, catZh(cat)
   * }
   * → { tick(now), stop() }：頁面每半秒叫一次 tick
   */
  function guessTurn(o) {
    var stopped = false, checks = [0.28, 0.46, 0.64, 0.82], ci = 0, lastOps = -1, busy = false, perception = null, wrongMine = {};
    var start = o.start, R = rngOf(hash('turn|' + start));
    var plans = o.seats.map(function (x) { return { idx: x.idx, seat: x.seat, tries: 0, next: 0, done: false, close: false }; });
    function perceiveNow(frac) {
      var d = o.drawing(), n = d && d.ops ? d.ops.length : 0;
      if (n === lastOps || n === 0) return;
      // 提示要拿「還沒猜中」的 AI 的：猜中的人看得到整個答案，不能拿來給別人用
      var asker = plans.filter(function (pl) { return !pl.done; })[0]; if (!asker) return;
      var hint = o.hint(asker.idx); if (!hint || hint.open) return;
      var wrong = o.wrong() || [];
      lastOps = n; busy = true;
      var pc = perceive(d), local = { list: candidates(hint, pc, o.words, wrong, R), source: 'shapes', at: Date.now(), frac: frac };
      if (state() !== 'ai' || (o.budget && o.budget.calls >= o.budget.max)) { perception = local; busy = false; schedule(); return; }
      var img = VISION.ok === false ? '' : imageOf(d), maskStr = hint.mask.map(function (c) { return c == null ? '＿' : c; }).join('');
      var pr = '提示：答案有 ' + hint.len + ' 個字' + (hint.cat && o.catZh ? '，分類是「' + o.catZh(hint.cat) + '」' : '') + (hint.mask.some(function (c) { return c != null; }) ? '，已經知道的字：' + maskStr : '') + '。\n' +
        (wrong.length ? '這些已經有人猜過、都不對：' + wrong.slice(-12).join('、') + '\n' : '') +
        (img ? '' : '（看不到圖片，下面是縮小的點陣圖，字母代表顏色：' + Object.keys(GRID_KEY).map(function (k) { return k + GRID_KEY[k]; }).join(' ') + '）\n' + asciiOf(d) + '\n形狀摘要：' + pc.text + '\n') +
        '請列出最可能的 6 個答案（繁體中文，字數剛好 ' + hint.len + ' 個字，已知的字位置要對），由最有把握排到最沒把握。只輸出 JSON：{"guesses":[{"w":"答案","p":0.5}]}';
      call({ system: '你在玩「你畫我猜」，負責看還在畫的圖猜答案。只輸出 JSON。', prompt: pr, image: img || undefined, maxTokens: 300, timeoutMs: 15000, token: o.token, budget: o.budget })
        .then(function (r) {
          var j = BG() && BG().json ? BG().json(r.text) : null, arr = j && Array.isArray(j.guesses) ? j.guesses : [];
          var list = arr.map(function (g) { return { w: clip(g && (g.w || g.word) || '', 12), p: clamp(Number(g && g.p) || 0.3, 0, 1) }; }).filter(function (g) { return g.w && maskOk(g.w, hint) && wrong.indexOf(g.w) < 0; });
          perception = list.length ? { list: list, source: img && !r.noImage ? 'vision' : 'grid', at: Date.now(), frac: frac } : local;
        }, function () { perception = local; })
        .then(function () { busy = false; schedule(); });
    }
    function schedule() {
      var t = Date.now();
      plans.forEach(function (pl) {
        if (pl.done || pl.tries >= pl.seat.persona.tries) return;
        var p = pl.seat.persona, base = (1500 + R() * 4000) * p.tempo;
        pl.plannedAt = t; pl.next = t + base;
      });
    }
    function act(pl, t) {
      if (!perception || pl.done) return;
      pl.plannedAt = t;
      var p = pl.seat.persona, hint = o.hint(pl.idx);
      if (!hint || hint.open) { pl.done = true; return; }
      var wrong = (o.wrong() || []).concat(Object.keys(wrongMine));
      var opts = perception.list.filter(function (g) { return wrong.indexOf(g.w) < 0 && maskOk(g.w, hint); });
      if (!opts.length) { pl.next = 0; return; }
      var conf = opts[0].p, frac = (t - start) / (o.drawSecs * 1000);
      // 沒把握的時候：大膽的人照樣猜，謹慎的人等更多線索（越接近時間到越敢猜）
      var dare = p.bold + frac * 0.6 + (perception.source === 'shapes' ? -0.15 : 0);
      if (conf < 0.25 && R() > dare) { pl.next = t + 2500 * p.tempo; return; }
      var g = opts[0];
      if (opts.length > 1 && R() > 0.6 + conf * 0.3) g = opts[1 + Math.floor(R() * Math.min(2, opts.length - 1))];
      pl.tries++; wrongMine[g.w] = 1;
      var kind = o.submit(pl.idx, g.w, { source: perception.source });
      if (kind === 'correct') pl.done = true;
      else pl.next = t + (2200 + R() * 3500) * p.tempo;
    }
    function tick(t) {
      if (stopped) return;
      t = t || Date.now();
      var frac = (t - start) / (o.drawSecs * 1000);
      if (!busy && ci < checks.length && frac >= checks[ci]) { ci++; perceiveNow(frac); }
      plans.forEach(function (pl) { if (pl.next && t >= pl.next && !busy) { pl.next = 0; act(pl, t); } });
    }
    // 本機暫停時，思考進度和下一次猜題時間也要停住。
    function resumeAfter(ms) {
      start += ms;
      var now = Date.now();
      plans.forEach(function (pl) {
        if (pl.next) pl.next += Math.min(ms, Math.max(0, now - pl.plannedAt));
      });
    }
    return { tick: tick, resumeAfter: resumeAfter, stop: function () { stopped = true; }, _plans: plans };
  }

  // ───────── 說話 ─────────
  // 示範模式的台詞（每種人格、每種事件）；有接模型時改由模型照角色的口吻說
  var LINES_SRC = {
    soul: 'join:今天也要畫出傳世名作/靈感已經就位|start:藝術不需要解釋|done:完美，這就是藝術/交了，不用謝|correct:我就說吧/這種程度一眼就懂|gotit:看吧，我的畫很好懂/知音！|nobody:你們還沒準備好欣賞我的畫/是時代的錯|wrong:嗯？那換一個|reveal:哈哈哈這是我畫的嗎/這一頁我要裱框|praise:有我一半的天分了|win:天才的勝利/名作誕生|lose:藝術不分輸贏|choose:讓我挑個能發揮的',
    artist: 'join:先選好今天的配色/畫筆都準備好了|start:慢慢畫，好好畫|done:還想再加一點陰影……先交吧/畫完了，光影還可以|correct:線條很清楚呢/構圖說明了一切|gotit:有看懂真是太好了/謝謝你看出來|nobody:是不是細節太多了……/下次構圖要更簡潔|wrong:不是嗎……|reveal:這一頁的配色好美/這個傳歪的過程本身就是藝術|praise:這筆觸很有味道|win:謝謝大家欣賞|lose:今天的畫還是很開心|choose:選一個有畫面的',
    radio: 'join:今天的電波很強/我收到了宇宙的召喚|start:嗶嗶嗶，開始接收|done:這是我從外星接收到的畫面/交出去了，咻|correct:電波對上了！/我聽見它在呼喚我|gotit:你也收得到這個頻率？/同類！|nobody:地球人還無法理解/頻率太高了|wrong:訊號干擾……|reveal:這個發展完全在我的預言裡/好耶，世界線變動了|praise:這幅畫有靈魂在發光|win:宇宙的意志|lose:平行世界的我贏了|choose:讓命運決定',
    logic: 'join:先確認規則/準備好了|start:開始|done:已完成/畫完了，特徵應該很明顯|correct:根據形狀判斷，正確/推論成立|gotit:特徵抓得對/很好，資訊傳達成功|nobody:提示不夠明確，下次修正/可能是比例的問題|wrong:排除這個選項|reveal:誤差從第二頁開始累積/這個偏移量很有趣|praise:結構清楚|win:結果符合預期|lose:數據還不夠多|choose:選辨識度最高的',
    funny: 'join:大家好，我是來搞笑的/今天要讓大家笑到肚子痛|start:開始囉，別眨眼|done:畫好了，笑點自己找/保證好笑|correct:嘿嘿，被我矇到了吧/我是天才還是笨蛋|gotit:你居然看得懂！/太有默契了吧|nobody:看來我的畫太前衛了/觀眾不給面子耶|wrong:啊不是嗎哈哈|reveal:哈哈哈哈這是什麼啦/我笑到不行|praise:這張我要拿去當桌布|win:冠軍是我！請大家吃糖|lose:輸了也要笑著輸|choose:這個應該很好笑',
    natural: 'join:欸嘿，我可以一起玩嗎/好期待～|start:要開始了嗎？好～|done:畫好了～是不是很可愛/嗯……這樣就可以了吧？|correct:欸？猜中了？太好了～/真的嗎！好開心|gotit:耶～有人看懂了|nobody:欸？大家都看不出來嗎……|wrong:咦？不是喔|reveal:哇，怎麼會變成這樣～/好神奇喔|praise:好可愛的畫～|win:我、我贏了嗎？|lose:沒關係，好好玩|choose:這個好可愛～',
    novice: 'join:我第一次玩，請多指教/我會努力的|start:我、我準備好了|done:畫得不太好……/應該看得出來吧|correct:真的猜中了？/太幸運了|gotit:謝謝你看出來！|nobody:果然畫得太簡單了|wrong:對不起，猜錯了|reveal:原來大家都這樣畫/好厲害|praise:好會畫……|win:咦？我嗎？|lose:下次會更好|choose:選簡單一點的',
    tsundere: 'join:才不是因為想玩才來的/陪你們玩一下而已|start:快點開始啦|done:隨便畫畫的，別太期待/哼，畫好了|correct:這種程度當然猜得到/哼，太簡單了|gotit:看、看懂也沒什麼了不起|nobody:是你們眼光有問題|wrong:剛剛只是手滑|reveal:……好啦，有一點好笑|praise:還、還不錯啦|win:我本來就會贏|lose:這次是讓你們的|choose:就這個，別問',
    gentle: 'join:大家一起慢慢玩吧/今天也請多指教|start:不用緊張，畫開心就好|done:畫好了，希望看得懂/慢慢畫完了|correct:啊，猜中了，謝謝你畫得那麼清楚|gotit:謝謝你看懂我的畫|nobody:沒關係，下次我畫清楚一點|wrong:嗯，不是這個呢|reveal:每一頁都好可愛/大家都好有創意|praise:畫得真好，好用心|win:謝謝大家，今天很開心|lose:大家都好棒|choose:這個大家應該會喜歡',
    kuudere: 'join:嗯。/……開始吧|start:……|done:畫完了。/嗯。|correct:是這個。/嗯，對。|gotit:……嗯。|nobody:……是嗎。|wrong:不是。|reveal:……有趣。/嗯。|praise:不錯。|win:嗯。|lose:……下次。|choose:這個。',
    puppy: 'join:我來了！一起玩一起玩！/好耶，可以畫畫了！|start:衝啊！|done:畫好了！快看快看！/我盡力了！|correct:猜中了！我好棒！/耶！是我！|gotit:你看懂了！好開心！|nobody:嗚……大家都沒看出來|wrong:不是嗎！那這個！|reveal:哈哈哈好好笑！再看一次！/這頁超可愛的！|praise:好厲害！教我！|win:贏了贏了！|lose:再來一場嘛！|choose:這個這個！',
    scheming: 'join:呵呵，今天會很有趣/大家準備好被我帶歪了嗎|start:那就開始吧|done:畫好了，祝你猜得順利呢/嗯哼，交了|correct:這麼明顯，怎麼會猜錯呢|gotit:被你發現了呢|nobody:哎呀，太難了嗎|wrong:故意的喔|reveal:看吧，從這一頁開始就歪了/這是我的傑作|praise:畫得不錯嘛，可惜……|win:一切都在計畫中|lose:讓你們一次|choose:就這個，看你們怎麼猜'
  };
  var LINES = {};
  Object.keys(LINES_SRC).forEach(function (id) { var m = {}; LINES_SRC[id].split('|').forEach(function (seg) { var i = seg.indexOf(':'); m[seg.slice(0, i)] = seg.slice(i + 1).split('/'); }); LINES[id] = m; });
  var EVENT_ZH = { join: '你剛加入這一局畫畫遊戲', start: '遊戲開始了', done: '你剛把這一頁交出去', correct: '你剛猜中了答案', gotit: '有人猜中了你畫的圖', nobody: '沒有人猜中你畫的圖', wrong: '你猜錯了',
    reveal: '大家正在看畫冊回放，傳到最後和一開始差好多', praise: '你看到別人畫得很好', win: '你拿到這一局第一名', lose: '這一局結束了，你沒有拿第一', choose: '你要從三個詞裡挑一個來畫' };
  function canned(s, event, R) {
    var L = LINES[s.persona.id] || LINES.gentle, arr = L[event] || L.done || ['……'];
    var c = s.person && s.person.catch && s.person.catch.length && (event === 'join' || event === 'win') && (R || Math.random)() < 0.35 ? s.person.catch : null;
    return c ? pick(c, R) : pick(arr, R);
  }
  /** 說一句話。o：{ token, budget, situation, llm（false＝只用固定台詞） } → { text, demo, source } */
  function say(s, event, o) {
    o = o || {};
    var R = rngOf(hash(s.id + event + Date.now()));
    var fixed = { text: canned(s, event, R), demo: state() !== 'ai', source: 'template' };
    var B = BG();
    if (o.llm === false || state() !== 'ai' || !B || !B.talk || !s.profile) return Promise.resolve(fixed);
    return B.talk({ profile: s.profile, prompt: (EVENT_ZH[event] || event) + '。（你的遊戲個性：' + s.persona.zh + '，' + s.persona.tag + '）', situation: o.situation, game: '傳話遊戲（畫畫傳話／你畫我猜）', token: o.token, budget: o.budget, maxLen: 24 })
      .then(function (r) { return r && r.source === 'llm' && r.text ? { text: r.text, demo: false, source: 'llm' } : fixed; }, function () { return fixed; });
  }

  // ───────── 畫冊回放的反應、投票 ─────────
  // 畫冊上能按的表情（和 dp-album.js、伺服器 warmth_link_party_fx_add 的白名單一樣；角色只能用這幾個）
  var EMOJI = ['😂', '😍', '👏', '😳', '🤯', '❤️'];
  function overlap(a, b) { a = chars(a); b = chars(b); if (!a.length || !b.length) return 0; var n = 0; a.forEach(function (c) { if (b.indexOf(c) >= 0) n++; }); return n / Math.max(a.length, b.length); }
  /** page＝{ kind, text?, draw? }，prevText＝上一頁的文字（看圖猜那頁拿來比）→ { emoji } 或 null（大部分時候不出聲） */
  function react(s, page, o) {
    o = o || {};
    var R = rngOf(hash(s.id + '|r|' + (o.salt || ''))), p = s.persona;
    var talk = { puppy: 0.6, funny: 0.55, natural: 0.45, soul: 0.4, radio: 0.4, gentle: 0.35, artist: 0.35, tsundere: 0.3, scheming: 0.35, logic: 0.25, novice: 0.3, kuudere: 0.12 }[p.id] || 0.3;
    if (R() > talk) return null;
    if (page.text != null && o.prevText != null) {
      var drift = 1 - overlap(page.text, o.prevText);
      return { emoji: drift > 0.7 ? pick(['😂', '🤯', '😳'], R) : drift > 0.4 ? pick(['😂', '😳'], R) : pick(['👏', '😍'], R) };
    }
    if (page.draw) {
      var n = (page.draw.ops || []).length;
      if (!n) return { emoji: pick(['😳', '😂'], R) };
      return { emoji: n > 25 ? pick(['😍', '👏', '❤️'], R) : n < 4 ? pick(['😂', '😳'], R) : pick(['👏', '😂', '❤️'], R) };
    }
    return null;
  }
  /** cands＝[{ kind:'draw', draw, seat } 或 { kind:'chain', first, last, seat }] → 選中的 index（不投自己） */
  function vote(s, cands, o) {
    var R = rngOf(hash(s.id + '|v|' + ((o && o.salt) || ''))), best = -1, bv = -1e9, mine = o && o.mySeat;
    cands.forEach(function (c, i) {
      if (c.seat === mine) return;
      var v = 0;
      if (c.kind === 'draw') { var ops = (c.draw && c.draw.ops) || [], cols = {}; ops.forEach(function (x) { if (x.c) cols[x.c] = 1; }); v = Math.min(40, ops.length) + Object.keys(cols).length * 3; }
      else v = (1 - overlap(c.first || '', c.last || '')) * 30;
      v += R() * 18 * (s.persona.id === 'radio' || s.persona.id === 'soul' ? 2 : 1);
      if (v > bv) { bv = v; best = i; }
    });
    return best;
  }

  var API = {
    PERSONAS: PERSONAS, PERSONA: PERSONA, personaFor: personaFor, seat: seat,
    chainStep: chainStep, drawText: drawText, describe: describe, writePrompt: writePrompt, fromMemory: fromMemory, nextFrame: nextFrame,
    chooseWord: chooseWord, drawWord: drawWord, guessTurn: guessTurn, candidates: candidates,
    say: say, canned: canned, react: react, vote: vote, EMOJI: EMOJI, perceive: perceive, colorName: colorName, oneLine: oneLine, recolor: recolor,
    vision: function () { return VISION.ok; }, state: state, ready: ready, LINES: LINES, EVENTS: Object.keys(EVENT_ZH)
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.DPAI = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
