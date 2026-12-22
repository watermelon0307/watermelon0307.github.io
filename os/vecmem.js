/* 餘溫・向量記憶（window.YWVecMem）
 *
 * 讓角色聊天時能憑「意思相近」想起很久以前的對話和記憶，不只靠關鍵字。
 * 架在現有的記憶系統上，不另起爐灶：
 *   - 記憶條目還是頁內後端 memories 表那一份（記憶館、事件簿、「餘溫記憶」MCP 用的同一份），這裡只存它們的「向量」。
 *   - 一對一聊天的訊息也建向量，所以很久以前聊過、早就不在最近對話裡的事也找得回來。
 *   - 群聊也建：每位角色只收自己在的群聊裡「你說的」和「TA 自己說的」，群聊回覆時也會想起（只想起自己的那份）。
 *   - 原本的關鍵字想起（yw-mind.js 的 ywMind.rank）照舊；這裡另外補一段「意思相近」的舊事進系統提示。
 *
 * 向量從哪裡來：
 *   1. 你自己填的 AI 是 OpenAI 相容、而且有 /embeddings：用它（金鑰、網址都從 AI 設定讀，這裡不寫死任何東西）。
 *      第一次失敗（404、不支援、模型名稱不對…）就記下來，一陣子內改用本機的，不會每句都去撞。
 *   2. 沒有、或是官方餘溫、或你選了「只用本機」：用本機的算法——字的 1～3 字片段＋常見同義詞歸到同一個「概念」，
 *      雜湊成固定長度的向量，用餘弦相似度比。不用網路、不用金鑰，官方 AI 也能用。
 *   官方餘溫後端沒有 embeddings 端點（這裡也不去加），所以官方 AI 一律走本機。
 *
 * 存在哪：這台裝置的 IndexedDB「warmth-vecmem」（多重身分時 yw-idn.js 會自動分成每個身分一份），
 *   每一筆都標好是哪一位角色的，搜尋、計數、清除都只動那一位。
 *
 * 隱私與刪除：
 *   - 只收「還在」的記憶（封存、刪除、等你同意、被更正掉的舊版都不收）；每次搜尋前先和記憶表對一次，不在了就從索引拿掉。
 *   - 刪記憶（記憶館的封存／永久刪除／清空）、刪訊息、清空對話、刪角色時，索引跟著刪（頁內後端呼叫 forget／clear）。
 *   - 撤回的訊息、系統訊息、看起來有密碼卡號金鑰的訊息不收。這位角色的「長期記憶」關掉時，不建索引、也不在聊天時想起。
 *
 * 給頁內後端（index.app.js）用的只有：attach(app)、note(...)、forget(type, id)、clear(cid)。
 * 記憶館（os/memory-vec.js）用：enabled／setEnabled、count、rebuild、search、clear、cfg／setCfg、source。
 * 在 Node 裡可以 require 這支檔案測本機向量（embedLocal、cos、search 的純計算部分）。
 */
(function (root) {
  'use strict';
  var W = typeof window !== 'undefined' ? window : null;
  // 在 iframe（記憶館）裡：直接用外殼那一份，索引、快取、後端都在那邊
  try {
    if (W && W.top && W.top !== W && W.top.YWVecMem && W.top.YWVecMem.v === 1) { W.YWVecMem = W.top.YWVecMem; return; }
  } catch (e) { /* 跨來源就自己來 */ }

  var D = 512;                 // 本機向量長度
  var TL = 0.16, TA = 0.36;     // 相似度門檻：本機／你的 AI（低於這個就不算「有關」）
  var TS = 0.24, TW = 0.10, TR = 0.4;   // 聊天時塞進提示的（strict）：本機要到 TS，或到 TW 而且真的有共同的詞／概念；最多只留到最高分的 TR 倍
  var DBN = 'warmth-vecmem', ST = 'v';
  var LSK = 'warmth.vec.cfg', ONK = 'warmth.vec.on', BADK = 'warmth.vec.bad';

  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }
  function now() { return Date.now(); }
  function ls(k, v) {
    try {
      if (!W || !W.localStorage) return null;
      if (v === undefined) return JSON.parse(W.localStorage.getItem(k) || 'null');
      W.localStorage.setItem(k, JSON.stringify(v)); return v;
    } catch (e) { return null; }
  }

  /* ================= 本機向量 ================= */
  // 常見的同義說法歸成一個概念：「貓咪」和「喵星人」、「難過」和「心情不好」會被當成同一件事。
  // 每組第一個數字是權重：具體的東西（寵物、考試、生日）重一點，泛泛的情緒、喜好輕一點，免得什麼都扯在一起。
  var SYN = [
    [3, '貓', '貓咪', '喵星人', '小貓', '橘貓', '黑貓', '貓貓', '猫', '猫咪', '喵喵', '主子'],
    [3, '狗', '狗狗', '小狗', '汪星人', '柴犬', '柯基', '狗子', '黃金獵犬', '博美'],
    [2.4, '寵物', '毛孩', '毛小孩', '獸醫', '動物醫院', '飼料', '貓砂', '遛狗', '寵物店', '罐罐', '牠'],
    [2, '天氣', '氣象', '天氣預報', '氣溫'],
    [2, '難過', '傷心', '沮喪', '不開心', '心情不好', '低落', '鬱悶', '想哭', '哭了', '難受', '心碎', '难过', '伤心', 'emo', '好喪', '很喪', '心情很差', '心情差', '心情糟', '心情不太好', '不太開心', '憂鬱', '哭'],
    [1.6, '開心', '高興', '快樂', '愉快', '好爽', '超爽', '高兴', '快乐', '興奮', '雀躍'],
    [2, '生氣', '憤怒', '火大', '氣死', '不爽', '惱火', '生气', '抓狂'],
    [2, '害怕', '恐懼', '好可怕', '恐怖', '嚇到', '嚇死'],
    [2, '累', '疲倦', '疲憊', '好累', '沒力', '精疲力盡', '累死', '睏', '好睏', '沒精神'],
    [2.4, '睡覺', '失眠', '熬夜', '睡不著', '晚睡', '早睡', '入睡', '睡眠', '作息', '睡不好', '睡得', '睡好', '睡飽', '睡'],
    [2.6, '生病', '感冒', '發燒', '不舒服', '咳嗽', '頭痛', '肚子痛', '看醫生', '病了', '住院', '喉嚨痛', '流鼻水'],
    [2.4, '工作', '上班', '公司', '職場', '加班', '老闆', '同事', '主管', '下班', '打工', '開會'],
    [3, '考試', '期末考', '期中考', '測驗', '考卷', '成績', '分數', '模擬考', '學測', '指考', '考研', '國考', '小考'],
    [2.2, '學校', '上課', '老師', '同學', '大學', '高中', '教室', '作業', '報告', '學期', '選課'],
    [2, '吃飯', '用餐', '晚餐', '午餐', '早餐', '宵夜', '餐廳', '好吃', '美食', '料理', '便當', '外食'],
    [3, '咖啡', '拿鐵', '美式', '卡布奇諾', '咖啡廳', '星巴克', '手沖'],
    [2.6, '奶茶', '珍奶', '手搖', '紅茶', '綠茶', '飲料', '珍珠'],
    [2.6, '甜點', '蛋糕', '冰淇淋', '布丁', '巧克力', '甜食', '馬卡龍'],
    [3, '生日', '壽星', '慶生', '生日快樂', '生日禮物', '幾歲了'],
    [2, '禮物', '驚喜', '送你', '送給'],
    [2.6, '媽媽', '母親', '老媽', '我媽', '妈妈', '媽咪'],
    [2.6, '爸爸', '父親', '老爸', '我爸', '爸比'],
    [2, '家人', '家裡', '爸媽', '家庭', '老家', '回家'],
    [2, '朋友', '好友', '閨蜜', '兄弟', '死黨', '麻吉', '朋友們'],
    [2.4, '男朋友', '女朋友', '對象', '另一半', '前任', '交往', '分手', '曖昧', '約會', '告白'],
    [2.6, '旅行', '旅遊', '出國', '出遊', '度假', '行程', '機票', '飯店', '觀光', '去玩'],
    [2.6, '海邊', '沙灘', '海灘', '看海', '大海', '海浪'],
    [2.6, '爬山', '登山', '健行', '山上', '露營'],
    [2.6, '電影', '影片', '看片', '電影院', '戲院', '上映'],
    [2.4, '追劇', '影集', '韓劇', '日劇', '動畫', '動漫', '新番'],
    [2.4, '音樂', '唱歌', '聽歌', '歌曲', '演唱會', '樂團', '歌手', '專輯', '這首歌'],
    [2.4, '遊戲', '打電動', '玩遊戲', '手遊', '電玩', '打game', '開黑', 'switch', 'steam'],
    [2.2, '看書', '讀書', '小說', '閱讀', '書店', '這本書'],
    [2.4, '運動', '健身', '跑步', '游泳', '打球', '籃球', '瑜伽', '重訓', '慢跑'],
    [2.4, '下雨', '雨天', '淋雨', '颱風', '雨傘', '大雨', '暴雨'],
    [2, '好熱', '炎熱', '中暑', '夏天', '熱死'],
    [2, '好冷', '寒流', '冬天', '下雪', '冷死', '降溫'],
    [2.2, '薪水', '存錢', '花錢', '缺錢', '沒錢', '月光', '預算', '省錢', '零用錢', '發薪'],
    [2, '購物', '逛街', '下單', '網購', '剁手', '買了'],
    [2.6, '搬家', '新家', '租屋', '房租', '室友', '房東', '租房'],
    [1.6, '想念', '思念', '想你', '好想', '懷念', '想妳'],
    [1.4, '喜歡', '喜愛', '最愛', '迷上', '愛上', '鍾意', '喜欢', '超愛', '很愛'],
    [1.4, '討厭', '不喜歡', '厭惡', '受不了', '好煩'],
    [2, '壓力', '焦慮', '緊張', '擔心', '不安', '煩惱', '壓力大', '崩潰'],
    [2, '孤單', '寂寞', '一個人', '孤獨', '沒人陪'],
    [2.4, '畫畫', '繪畫', '插畫', '素描', '畫圖', '畫了'],
    [2.4, '拍照', '照片', '相機', '攝影', '自拍'],
    [2.4, '開車', '騎車', '機車', '捷運', '公車', '通勤', '塞車', '火車', '高鐵'],
    [2.4, '醫院', '診所', '醫生', '護士', '吃藥', '掛號'],
    [2, '做夢', '夢到', '惡夢', '夢見', '噩夢'],
    [2.2, '約定', '答應', '說好', '承諾', '保證', '下次一起', '約好'],
    [1.6, '道歉', '對不起', '抱歉', '原諒'],
    [2.4, '煮飯', '做菜', '下廚', '烹飪', '煮了'],
    [2.6, '過年', '春節', '新年', '除夕', '跨年', '年夜飯'],
    [2.6, '聖誕', '聖誕節', '耶誕', '聖誕樹'],
    [2.6, '畢業', '畢業典禮', '口試', '論文'],
    [2.6, '面試', '找工作', '求職', '履歷', '應徵', '錄取']
  ];
  var CONC = [];   // [詞, 組號] 依長度排序（長的先比）
  SYN.forEach(function (g, gi) { for (var i = 1; i < g.length; i++) CONC.push([g[i].toLowerCase(), gi]); });
  CONC.sort(function (a, b) { return b[0].length - a[0].length; });
  // 上一層的概念：說到貓、狗也算說到「寵物」，說到下雨也算說到「天氣」（加輕一點）
  var PAR = {};
  function gOf(w) { for (var i = 0; i < CONC.length; i++) if (CONC[i][0] === w) return CONC[i][1]; return -1; }
  [['貓', '寵物'], ['狗', '寵物'], ['媽媽', '家人'], ['爸爸', '家人'], ['考試', '學校'], ['下雨', '天氣'], ['好熱', '天氣'], ['好冷', '天氣'], ['海邊', '旅行'], ['爬山', '旅行'], ['醫院', '生病'], ['奶茶', '吃飯'], ['甜點', '吃飯'], ['咖啡', '吃飯'], ['男朋友', '朋友']]
    .forEach(function (p) { var a = gOf(p[0]), b = gOf(p[1]); if (a >= 0 && b >= 0) (PAR[a] = PAR[a] || []).push(b); });

  var STOPC = {};
  '的了是我你他她它在也就都和與跟嗎呢吧啊喔哦嗯欸耶啦呀這那有很要會說個一不沒人們來去到把被讓給對著過還又再才而且但所以因為如果然後就是可以'.split('').forEach(function (c) { STOPC[c] = 1; });
  // 很常見、幾乎不帶意思的兩字片段：算輕一點
  var WEAKB = {};
  '怎麼 什麼 最近 今天 現在 還好 好嗎 一下 一直 真的 覺得 知道 不要 不是 沒有 可以 已經 有點 這樣 那樣 那個 這個 時候 東西 怎樣 麼樣 自己 一起 看看 一點 你的 我的 他的 她的 我們 你們 他們 剛剛 剛才 然後 後來 其實 還是 或是 而已 好像 應該 可能 每天 明天 昨天 晚上 早上 下午 你在 我在'.split(' ').forEach(function (w) { WEAKB[w] = 1; });
  function normT(s) {
    return str(s).replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).replace(/\[\[[^\]]*\]\]/g, ' ').toLowerCase();
  }
  // FNV-1a 32 位元
  function h32(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  // 概念（同義詞組）各自佔一格、不和別的特徵撞在一起；其他特徵雜湊到後面的格子
  var NC = 96;
  function mixh(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
  function add(v, f, w) {
    if (f.charAt(0) === '§') { v[(+f.slice(1)) % NC] += w; return; }
    var h = mixh(h32(f)), i = NC + h % (D - NC), sg = (h >>> 31) ? -1 : 1;
    v[i] += sg * w;
  }
  // 把一段文字變成特徵（特徵名 → 權重）
  function feats(text) {
    var t = normT(text), out = {}, m, i, j;
    function put(f, w) { out[f] = (out[f] || 0) + w; }
    // 概念（同義詞）
    // 長的詞先比，比到就遮掉（「不開心」不會又被算成「開心」）
    var seen = {}, rest = t;
    for (i = 0; i < CONC.length; i++) {
      if (rest.indexOf(CONC[i][0]) < 0) continue;
      rest = rest.split(CONC[i][0]).join('　');
      if (!seen[CONC[i][1]]) { seen[CONC[i][1]] = 1; put('§' + CONC[i][1], SYN[CONC[i][1]][0] * 1.8); }
    }
    Object.keys(seen).forEach(function (g) { (PAR[g] || []).forEach(function (pg) { if (!seen[pg]) { seen[pg] = 2; put('§' + pg, SYN[pg][0] * 1.5); } }); });
    // 英數詞＋詞內三字片段（部分重疊也有分）
    m = t.match(/[a-z0-9]+/g) || [];
    for (i = 0; i < m.length; i++) {
      var w = m[i]; if (w.length < 2) continue;
      put('w:' + w, 1);
      if (w.length > 4) for (j = 0; j + 3 <= w.length; j++) put('t:' + w.substr(j, 3), 0.25);
    }
    // 中文：單字（輕）、兩字片段、三字片段
    m = t.match(/[㐀-鿿豈-﫿]+/g) || [];
    for (i = 0; i < m.length; i++) {
      var s = m[i];
      for (j = 0; j < s.length; j++) if (!STOPC[s[j]]) put('u:' + s[j], 0.25);
      for (j = 0; j + 2 <= s.length; j++) { var b = s.substr(j, 2); if (!(STOPC[b[0]] && STOPC[b[1]])) put('b:' + b, WEAKB[b] ? 0.3 : 1); }
      for (j = 0; j + 3 <= s.length; j++) put('c:' + s.substr(j, 3), 0.4);
    }
    return out;
  }
  // 直接出現的概念（同義詞組），不含「上層概念」（綠茶→吃飯 那種），用來判斷兩句是不是真的講同一件東西
  function directConc(text) {
    var rest = normT(text), seen = {};
    for (var i = 0; i < CONC.length; i++) { if (rest.indexOf(CONC[i][0]) < 0) continue; rest = rest.split(CONC[i][0]).join('　'); seen[CONC[i][1]] = 1; }
    return seen;
  }
  // 兩段文字有沒有真的共同的東西：不是常見字的兩字詞、英文字、或同一個概念（貓咪＝喵星人）
  function shares(q, text) {
    var a = feats(q), b = feats(text), k;
    for (k in a) if (b[k] && (k.slice(0, 2) === 'w:' || (k.slice(0, 2) === 'b:' && a[k] >= 1))) return true;
    var da = directConc(q), db = directConc(text);
    for (k in da) if (db[k]) return true;
    return false;
  }
  function unit(v) {
    var n = 0, i; for (i = 0; i < v.length; i++) n += v[i] * v[i];
    n = Math.sqrt(n); if (n > 0) for (i = 0; i < v.length; i++) v[i] /= n;
    return v;
  }
  function embedLocal(text) {
    var f = feats(text), v = new Float32Array(D);
    for (var k in f) add(v, k, Math.sqrt(f[k]));   // 出現很多次不會無限加重
    return unit(v);
  }
  function cos(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }
  // 查詢＝這句話為主，最近幾句當背景（背景佔三成多）
  function mix(main, ctx, w) {
    var a = embedLocal(main);
    if (!ctx) return a;
    var b = embedLocal(ctx), v = new Float32Array(D);
    for (var i = 0; i < D; i++) v[i] = a[i] + (w == null ? 0.35 : w) * b[i];
    return unit(v);
  }

  /* ================= 設定 ================= */
  function cfg() { var c = ls(LSK) || {}; return { mode: c.mode === 'local' ? 'local' : 'auto', model: str(c.model).trim().slice(0, 80) }; }
  function setCfg(o) { var c = cfg(); if (o && o.mode) c.mode = o.mode === 'local' ? 'local' : 'auto'; if (o && o.model !== undefined) c.model = str(o.model).trim().slice(0, 80); ls(LSK, c); return c; }
  // 每位角色的開關（預設開）：warmth.vec.on { off: { 角色 id: 1 } }
  function enabled(cid) { var o = ls(ONK); return !!cid && !(o && o.off && o.off[cid]); }
  function setEnabled(cid, on) { if (!on) { cancelBuild(cid); delete LAST[cid]; delete queue[cid]; } var o = ls(ONK) || {}; o.off = o.off || {}; if (on) delete o.off[cid]; else o.off[cid] = 1; ls(ONK, o); }

  /* ================= 頁內後端 ================= */
  var APP = null, detachApp, pruneTimer;
  // A generation invalidates searches and index writes started before a privacy
  // or ownership change. The application's own IndexedDB namespace stays intact.
  const revisions = new Map();
  const revision = cid => revisions.get(cid) || 0;
  function invalidateSearch(cid) {
    revisions.set(cid,revision(cid)+1);
    for (const task of embeddingJobs) if (task.cid===cid) task.controller.abort();
  }
  function attach(app) {
    if (!app || APP === app) return;
    if (APP) {
      if (typeof detachApp === 'function') detachApp();
      clearTimeout(pruneTimer);
      clearTimeout(qT);
      W.WarmthFluid?.tasks?.cancelOwner(APP);
      for (const job of embeddingJobs) job.controller.abort();
      for (const id of Object.keys(building)) cancelBuild(id);
      queue = Object.create(null);
      CACHE = Object.create(null);
      cachedCharacters.clear();
      pendingQueries.clear();
      revisions.clear();
      LAST = Object.create(null);
      GRP = Object.create(null);
      HOLD = Object.create(null);
      syncing = Object.create(null);
      if (dbp) dbp.then(d=>d.close(),()=>{});
      dbp = null;
    }
    APP = app;
    try { detachApp = app.bus?.subscribe(onBus); } catch { detachApp = null; }
    pruneTimer = setTimeout(function () { if (app===APP) prune().catch(function () {}); }, 8000);
  }
  // 開機後整理一次：角色、訊息、記憶已經不在的（例如清除全部資料、還原備份、在別處刪掉的），索引也拿掉
  // Look up only keys referenced by a bounded IndexedDB page. A failed SQL
  // read is not evidence of a missing source. Abort the page in that case.
  let pruning;
  function prune() {
    const app=APP;
    if (!app) return Promise.resolve(0);
    if (pruning?.app===app) return pruning.job;
    const valid=()=>app===APP && W.YWIdn?.isCurrent?.()!==false;
    const keys=items=>JSON.stringify([...new Set(items)]);
    const owners=rows=>new Map(rows.map(r=>[String(r.id),r]));
    function stale(rows) {
      const chars=owners(app.db.all("SELECT id FROM characters WHERE id IN (SELECT value FROM json_each(?))",keys(rows.map(r=>r.cid))));
      const msgIds=rows.filter(r=>r.type==='msg').map(r=>r.id);
      const memIds=rows.filter(r=>r.type==='mem').map(r=>r.id);
      const messages=msgIds.length ? owners(app.db.all(`SELECT src.id,src.sender,src.conversation_id,c.type,c.members
        FROM messages src JOIN conversations c ON c.id=src.conversation_id LEFT JOIN turns t ON t.id=src.turn_id
        WHERE src.id IN (SELECT value FROM json_each(?)) AND src.deleted_at IS NULL
        AND (src.turn_id IS NULL OR src.variant=t.active_variant)
        AND NOT (${app.db.hiddenSourceMeta||'0'})`,keys(msgIds))) : null;
      const memories=memIds.length ? owners(app.db.all(`SELECT id,character_id,kind FROM memories
        WHERE id IN (SELECT value FROM json_each(?)) AND retracted_at IS NULL AND superseded_by IS NULL
        AND (state IS NULL OR state!='待你同意')${app.db.memorySourceFilter||''}`,keys(memIds))) : null;
      return rows.filter(row=>{
        if (!chars.has(String(row.cid))) return true;
        if (row.type==='mem') {
          const memory=memories.get(String(row.id));
          return !memory || memory.character_id!==row.cid || isDream(memory.kind);
        }
        if (row.type!=='msg') return false;
        const msg=messages.get(String(row.id));
        if (!msg || (msg.sender!=='user' && msg.sender!==row.cid) ||
            (row.conv && msg.conversation_id!==row.conv) || (row.sender && row.sender!==msg.sender)) return true;
        const members=jp(msg.members,[]);
        if (!Array.isArray(members)) return true;
        if (msg.type==='direct') return members.find(id=>id && id!=='user')!==row.cid;
        return msg.type!=='group' || !members.includes(row.cid);
      });
    }
    let cursor,removed=0;
    const size=96;
    async function page(signal) {
      let error,last,more=false,deleted=[];
      try {
        await tx('readwrite',store=>{
          const range=cursor==null ? undefined : W.IDBKeyRange.lowerBound(cursor,true);
          const request=store.getAll(range,size);
          request.onsuccess=()=>{
            try {
              if (!valid() || signal?.aborted) return;
              const rows=request.result;
              if (!rows.length) return;
              last=rows[rows.length-1].k;
              more=rows.length===size;
              deleted=stale(rows);
              for (const row of deleted) store.delete(row.k);
            } catch (err) {
              error=err;
              store.transaction.abort();
            }
          };
        });
      } catch (err) { throw error || err; }
      if (!valid()) return false;
      removed+=deleted.length;
      cursor=last;
      for (const row of deleted) {
        const cached=CACHE[row.cid];
        if (cached) cached.then(map=>{
          if (valid() && cached===CACHE[row.cid] && map.get(row.k)?.h===row.h) map.delete(row.k);
        }).catch(()=>{});
      }
      return more;
    }
    const record={app};
    record.job=(async()=>{
      const tasks=W.WarmthTasks;
      while (valid()) {
        const more=tasks ? await tasks.run(page,{owner:app,key:'vector-prune',priority:5,tag:'memory',disposable:true})
          : await page();
        if (!more) break;
      }
      return removed;
    })().finally(()=>{if (pruning===record) pruning=null;});
    pruning=record;
    return record.job;
  }
  function q1(sql) { var a = [].slice.call(arguments, 1); try { return APP.db.get.apply(APP.db, [sql].concat(a)) || null; } catch (e) { return null; } }
  function qa(sql) { var a = [].slice.call(arguments, 1); try { return APP.db.all.apply(APP.db, [sql].concat(a)) || []; } catch (e) { return []; } }
  function jp(s, d) { try { return typeof s === 'string' ? JSON.parse(s) : (s || d); } catch (e) { return d; } }
  function longTermOn(cid) {
    if (!APP) return true;
    var r = q1('SELECT data FROM characters WHERE id = ?', cid), d = r ? jp(r.data, {}) : {};
    return !(d && d.memoryPrefs && d.memoryPrefs.longTerm === false);
  }
  function allowed(cid) { return enabled(cid) && longTermOn(cid); }
  // 從外殼的 /api 讀（沒有 attach 的時候，例如單獨打開記憶館）
  function api(path) {
    var f = null;
    try { f = W.top && W.top.fetch ? W.top.fetch.bind(W.top) : W.fetch.bind(W); } catch (e) { f = W.fetch.bind(W); }
    return f(path, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function secretOk(t) {
    try {
      var M = (W && W.ywMind) || (typeof root !== 'undefined' && root && root.ywMind);
      if (M && M.pm && M.pm.secrets) { var r = M.pm.secrets(t); return r.hard ? null : r.clean; }
    } catch (e) { /* 略過 */ }
    return t;
  }
  function msgText(m) {
    if (!m) return null;
    var meta = jp(m.meta, {}) || {};
    if (meta.recalled || meta.error || meta.noMem) return null;   // 「不納入記憶」的訊息不建索引
    if (meta.visit) return null;   // 串門（角色之間聊天）的句子不建索引：不是跟你聊的，想起來會搞混是誰說的
    var k = m.kind || 'text';
    if (k !== 'text' && k !== 'voice' && k !== 'action') return null;
    var t = str(m.content).replace(/\[\[[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim();
    // 悄悄話：只有按了「留住」的才跟著這則一起記（沒留住的只影響 TA 那一次的回覆）
    if (meta.whisper && meta.whisper.keep && meta.whisper.t) t += '（悄悄話：' + str(meta.whisper.t).replace(/\s+/g, ' ').trim().slice(0, 200) + '）';
    if (Array.from(t.replace(/[\s\p{P}\p{S}]/gu, '')).length < 4) return null;   // 「嗯」「好喔」這種不收
    t = secretOk(t);
    return t ? t.slice(0, 400) : null;
  }
  function memText(m) {
    var t = str(m.content).trim() + (m.state ? '（現在：' + str(m.state).trim() + '）' : '');
    t = secretOk(t);
    return t ? t.slice(0, 500) : null;
  }
  function isDream(k) { return str(k).trim().toLowerCase() === 'dream'; }
  function activeMems(cid) {
    if (APP) {
      return Promise.resolve(qa("SELECT id, kind, content, state, importance, pinned, created_at FROM memories WHERE character_id = ? AND retracted_at IS NULL AND superseded_by IS NULL AND (state IS NULL OR state != '待你同意')" + (APP.db.memorySourceFilter||''), cid)
        .filter(function (m) { return !isDream(m.kind); })
        .map(function (m) { return { id: String(m.id), kind: m.kind, content: m.content, state: m.state, importance: Number(m.importance) || 3, at: Number(m.created_at) || 0 }; }));
    }
    return api('/api/characters/' + encodeURIComponent(cid) + '/memories?view=recall').then(function (j) {
      return ((j && j.memories) || []).filter(function (m) { return m && !m.retracted && !isDream(m.kind) && m.state !== '待你同意'; })
        .map(function (m) { return { id: String(m.id), kind: m.kind, content: m.content, state: m.state, importance: Number(m.importance) || 3, at: Number(m.createdAt) || 0 }; });
    }).catch(function () { return []; });
  }
  // 這位角色的一對一對話＋TA 在裡面的群聊（群聊只取 TA 參與的那幾個）
  function directConvs(cid) {
    if (APP) return Promise.resolve(qa("SELECT id, members FROM conversations WHERE type IN ('direct','group') AND members LIKE ?", '%"' + cid + '"%').filter(function (c) { return jp(c.members, []).indexOf(cid) >= 0; }).map(function (c) { return String(c.id); }));
    return api('/api/conversations').then(function (l) {
      return (Array.isArray(l) ? l : []).filter(function (c) { return c && (c.type === 'direct' || c.type === 'group') && ((c.members || []).indexOf(cid) >= 0 || c.characterId === cid); }).map(function (c) { return String(c.id); });
    }).catch(function () { return []; });
  }
  function convMsgs(convId) {
    if (APP) {
      return Promise.resolve(qa('SELECT m.id, m.sender, m.kind, m.content, m.meta, m.created_at, m.conversation_id FROM messages m LEFT JOIN turns t ON t.id = m.turn_id WHERE m.conversation_id = ? AND m.deleted_at IS NULL AND (m.turn_id IS NULL OR m.variant = t.active_variant) ORDER BY m.created_at', convId)
        .map(function (m) { return { id: String(m.id), sender: m.sender, kind: m.kind, content: m.content, meta: m.meta, at: Number(m.created_at) || 0, conv: String(m.conversation_id) }; }));
    }
    // 沒有後端物件：一頁一頁往前翻
    var out = [], before = null, guard = 0;
    function page() {
      return api('/api/conversations/' + encodeURIComponent(convId) + '/messages?limit=100' + (before ? '&before=' + before : '')).then(function (l) {
        l = Array.isArray(l) ? l : [];
        l.forEach(function (m) { out.push({ id: String(m.id), sender: m.sender, kind: m.kind, content: m.content, meta: m.meta, at: Number(m.createdAt) || 0, conv: convId }); });
        if (l.length < 100 || ++guard > 200) return out.sort(function (a, b) { return a.at - b.at; });
        before = l[0].createdAt; return page();
      }, function () { return out; });
    }
    return page();
  }
  function allMsgs(cid) {
    return directConvs(cid).then(function (cs) {
      return Promise.all(cs.map(convMsgs)).then(function (ls2) {
        var out = []; ls2.forEach(function (l) { l.forEach(function (m) { if (m.sender === 'user' || m.sender === cid) out.push(m); }); });
        return out;
      });
    });
  }

  /* ================= 你的 AI 的 embeddings ================= */
  function baseOf(u) {
    var a = str(u).trim().replace(/\/+$/, '').replace(/\/(chat\/completions|embeddings)$/, '');
    if (/^https?:\/\/[^/]+$/i.test(a)) a += '/v1';
    return a;
  }
  function official(p) {
    try { return p.preset === 'warmth' || !!(W && W.YWOfficial && W.YWOfficial.is && W.YWOfficial.is(p.baseUrl)); } catch (e) { return p.preset === 'warmth'; }
  }
  // 這位角色現在用的那一組 AI 設定（角色可以自己指定，沒有就用預設的）
  function provider(cid) {
    if (!APP || !APP.llm || !APP.llm.configs) return null;
    var list = [], id = null;
    try { list = APP.llm.configs() || []; id = APP.llm.defaultId(); } catch (e) { return null; }
    if (cid) {
      var r = q1('SELECT data FROM characters WHERE id = ?', cid), d = r ? jp(r.data, {}) : {};
      var pid = d && d.model && d.model.providerId;
      if (pid && list.some(function (p) { return p.id === pid; })) id = pid;
    }
    return list.filter(function (p) { return p.id === id; })[0] || null;
  }
  function apiConf(cid) {
    var c = cfg(), p = provider(cid);
    if (!p) return { off: '還沒有設定 AI' };
    if (official(p)) return { off: '官方餘溫沒有向量服務', name: p.name };
    if (p.kind !== 'openai') return { off: '這組 AI 不是 OpenAI 相容格式', name: p.name };
    if (!p.apiKey) return { off: '這組 AI 沒有金鑰', name: p.name };
    if (c.mode === 'local') return { off: '你選了只用本機', name: p.name };
    var base = baseOf(p.baseUrl || (APP.cfg && APP.cfg.llm && APP.cfg.llm.openaiBaseUrl) || '');
    if (!/^https?:\/\//i.test(base)) return { off: 'AI 的網址不完整', name: p.name };
    var model = c.model || 'text-embedding-3-small', sig = h32(base + '|' + model).toString(36);
    var bad = (ls(BADK) || {})[sig];
    if (bad && now() - bad.at < (bad.hard ? 6 * 36e5 : 10 * 6e4)) return { off: '這組 AI 的向量服務剛才不能用（' + bad.why + '），先用本機的', name: p.name, sig: sig };
    return { ok: true, base: base, key: p.apiKey, model: model, sig: sig, name: p.name };
  }
  function markBad(sig, why, hard) { var b = ls(BADK) || {}; b[sig] = { at: now(), why: str(why).slice(0, 60), hard: !!hard }; ls(BADK, b); }
  const embeddingJobs = new Set();
  function embedApi(conf, texts, ms, cid, signal) {
    var f = (W && W.ywFx) || (W && W.fetch && W.fetch.bind(W));
    if (!f) return Promise.reject(new Error('沒有網路功能'));
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = null;
    if (signal?.aborted) return Promise.reject(signal.reason || new Error('已取消'));
    const job = {cid,controller:ctl};
    const cancel = () => ctl?.abort();
    if (ctl) embeddingJobs.add(job);
    signal?.addEventListener('abort',cancel,{once:true});
    var run = Promise.resolve().then(()=>f(conf.base + '/embeddings', { method: 'POST', signal: ctl ? ctl.signal : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + conf.key }, body: JSON.stringify({ model: conf.model, input: texts }) }))
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
          if (!r.ok || !j || !Array.isArray(j.data)) {
            var why = r.ok ? '回應格式不對' : 'HTTP ' + r.status;
            markBad(conf.sig, why, r.status === 404 || r.status === 400 || r.status === 401 || r.status === 403 || r.status === 405 || r.ok);
            throw new Error(why);
          }
          // Array.prototype.some skips holes. Reject partial, duplicate and
          // inconsistent embeddings instead of attaching one source to another.
          const out = new Array(texts.length).fill(null);
          let dims, invalid = j.data.length!==texts.length;
          for (let i=0;i<j.data.length && !invalid;i++) {
            const d=j.data[i], ix=d?.index ?? i, v=d?.embedding;
            if (!Number.isSafeInteger(ix) || ix<0 || ix>=out.length || out[ix] || !Array.isArray(v) ||
                !v.length || (dims && v.length!==dims) || !v.every(Number.isFinite)) { invalid=true; break; }
            dims=v.length;
            out[ix]=unit(Float32Array.from(v));
          }
          if (invalid || out.some(x=>!x)) { markBad(conf.sig, '向量格式錯誤', true); throw new Error('向量格式錯誤'); }
          return out;
        });
      }, function (e) { if (!(e && e.name === 'AbortError')) markBad(conf.sig, '連不上', false); throw e; });
    if (ms) run = Promise.race([run,new Promise((_,reject)=>{
      tm=setTimeout(()=>{cancel();reject(new Error('逾時'));},ms);
    })]);
    return run.finally(()=>{
      clearTimeout(tm);
      embeddingJobs.delete(job);
      signal?.removeEventListener('abort',cancel);
    });
  }
  function source(cid) {
    var c = apiConf(cid);
    return c.ok ? { kind: 'api', name: c.name, model: c.model } : { kind: 'local', name: c.name || '', why: c.off || '' };
  }

  /* ================= IndexedDB ================= */
  var dbp = null;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, no) {
      if (!W || !W.indexedDB) { no(new Error('這個瀏覽器沒有 IndexedDB')); return; }
      var r = W.indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains(ST)) { var s = d.createObjectStore(ST, { keyPath: 'k' }); s.createIndex('cid', 'cid', { unique: false }); } };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return idb().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction(ST, mode), s = t.objectStore(ST), res;
        res = fn(s);
        t.oncomplete = function () { ok(res && res.result !== undefined ? res.result : res); };
        t.onerror = function () { no(t.error); }; t.onabort = function () { no(t.error); };
      });
    });
  }
  var CACHE = Object.create(null);   // 角色 id → Promise<Map(k → 紀錄)>
  const cachedCharacters = new Set();
  function touch(cid) {
    cachedCharacters.delete(cid);
    cachedCharacters.add(cid);
    // Only secondary indexes are evicted. SQL is authoritative. Never interrupt a build.
    if (cachedCharacters.size <= 6) return;
    for (const old of cachedCharacters) {
      if (old===cid || building[old] || syncing[old] || queue[old]) continue;
      cachedCharacters.delete(old);
      delete CACHE[old];
      if (cachedCharacters.size<=6) break;
    }
  }
  function load(cid) {
    touch(cid);
    if (CACHE[cid]) return CACHE[cid];
    CACHE[cid] = tx('readonly', function (s) { return s.index('cid').getAll(cid); }).then(function (rows) {
      var m = new Map(); (rows || []).forEach(function (r) { m.set(r.k, r); }); return m;
    }, function () { return new Map(); });
    return CACHE[cid];
  }
  function key(cid, type, id) { return cid + '|' + type + '|' + id; }
  function putAll(cid, recs, valid) {
    if (!recs.length) return Promise.resolve();
    return load(cid).then(function (m) {
      if ((valid && !valid()) || HOLD[cid] || !allowed(cid)) return;
      recs.forEach(function (r) { m.set(r.k, r); });
      return tx('readwrite', function (s) { recs.forEach(function (r) { s.put(r); }); }).catch(function () { /* 只留在記憶體裡也能用 */ });
    });
  }
  function delKeys(cid, keys) {
    if (!keys.length) return Promise.resolve();
    return load(cid).then(function (m) {
      keys.forEach(function (k) { m.delete(k); });
      return tx('readwrite', function (s) { keys.forEach(function (k) { s.delete(k); }); }).catch(function () { /* 略過 */ });
    });
  }
  function rec(cid, type, it, text) {
    return { k: key(cid, type, it.id), cid: cid, type: type, id: it.id, conv: it.conv || null, sender: it.sender || null, at: it.at || 0, imp: it.importance || null, text: text, h: h32(text), lv: embedLocal(text), av: null, as: null };
  }
  // 補上你的 AI 的向量（失敗就算了，本機的已經有）
  function fillApi(cid, recs, onStep, valid) {
    var conf = apiConf(cid);
    if (!conf.ok) return Promise.resolve(0);
    var need = recs.filter(function (r) { return r.as !== conf.sig; }), done = 0, B = 64;
    function step(i) {
      if (i >= need.length || (valid && !valid()) || HOLD[cid] || !allowed(cid) || apiConf(cid).sig !== conf.sig) return Promise.resolve(done);
      var part = need.slice(i, i + B);
      const tasks = W.WarmthFluid?.tasks;
      const request = signal => {
        if ((valid && !valid()) || HOLD[cid] || !allowed(cid) || apiConf(cid).sig !== conf.sig)
          throw new Error('索引設定已變更');
        return embedApi(conf,part.map(r=>r.text),30000,cid,signal);
      };
      const embedding = tasks ? tasks.run(request,{owner:APP,tag:'embedding',priority:onStep?2:5,disposable:!onStep,timeout:60000})
        : Promise.resolve().then(()=>request());
      return embedding.then(function (vs) {
        // 等待雲端計算期間可能已編輯、刪除或重建，舊向量不能把過期資料寫回。
        return load(cid).then(function (m) {
          if ((valid && !valid()) || HOLD[cid] || !allowed(cid) || apiConf(cid).sig !== conf.sig) return;
          var current = part.filter(function (r, j) {
            if (m.get(r.k) !== r) return false;
            r.av = vs[j]; r.as = conf.sig; return true;
          });
          done += current.length;
          return putAll(cid, current, valid);
        }).then(function () { onStep && onStep(done, need.length); return step(i + B); });
      }, function () { return done; });
    }
    return step(0);
  }

  /* ================= 記憶條目：和記憶表對齊 ================= */
  // 不在了的一律拿掉；新的只在開著、而且不是剛按過「清除」的時候補進來
  // （按了「清除」之後，記憶館只是看看不會又自己長回來；下一次聊天、搜尋或重建才會再收）
  var syncing = Object.create(null), HOLD = Object.create(null);
  // Invalidate in-flight recall before returning to the editor. A previously
  // cleared index stays cleared. Subsequent searches join only a fresh sync.
  function changed(cid,retired=[]) {
    const session=APP;
    if(!cid||!session)return;
    cancelBuild(cid);
    delete LAST[cid];
    delete syncing[cid];
    if(retired.length){
      const keys=retired.map(id=>key(cid,'mem',id));
      for(const k of keys)if(queue[cid])delete queue[cid][k];
      delKeys(cid,keys).catch(()=>{});
    }
    if(CACHE[cid]&&!HOLD[cid]&&allowed(cid)) {
      const rev=revision(cid);
      const sync=()=>APP===session&&rev===revision(cid)&&syncMem(cid,false);
      const tasks=W?.WarmthTasks;
      (tasks?tasks.run(sync,{owner:session,tag:'memory',key:'mem:'+cid+':'+rev,priority:3,disposable:true}):Promise.resolve().then(sync)).catch(()=>{});
    }
  }
  function syncMem(cid, force) {
    if (force) delete HOLD[cid];
    if (syncing[cid]) return syncing[cid];
    const session=APP, version=revision(cid), pool=syncing;
    const valid=()=>APP===session && revision(cid)===version && !HOLD[cid];
    const pending=syncing[cid] = Promise.all([load(cid), activeMems(cid)]).then(function (r) {
      if (!valid()) return {added:0,dropped:0};
      var m = r[0], mems = r[1], want = {}, add2 = [], drop = [];
      var ok2 = allowed(cid) && !HOLD[cid];
      mems.forEach(function (x) {
        var t = memText(x); if (!t) return;
        var k = key(cid, 'mem', x.id); want[k] = 1;
        if (!ok2) return;
        var old = m.get(k);
        if (!old || old.h !== h32(t)) add2.push(rec(cid, 'mem', x, t));
        else if (old.imp !== x.importance) { old.imp = x.importance; add2.push(old); }
      });
      m.forEach(function (v, k) { if (v.type === 'mem' && !want[k]) drop.push(k); });
      return delKeys(cid, drop).then(function () { return putAll(cid, add2,valid); }).then(function () {
        if (add2.length && valid()) fillApi(cid, add2.filter(function (x) { return !x.av; }),null,valid).catch(function () {});
        return { added: add2.length, dropped: drop.length };
      });
    }).finally(()=>{if(pool[cid]===pending)delete pool[cid]});
    return syncing[cid];
  }

  /* ================= 新訊息自動建索引（頁內後端的事件） ================= */
  var queue = Object.create(null), qT = null;
  function convOwner(convId) {
    var c = q1('SELECT type, members FROM conversations WHERE id = ?', convId);
    if (!c || c.type !== 'direct') return null;
    var mm = jp(c.members, []); return Array.isArray(mm) && mm[0] ? String(mm[0]) : null;
  }
  // 這段對話算在哪幾位角色身上：一對一＝那一位；群聊＝群裡的每一位（每位只收自己和你說的話）
  function convOwners(convId) {
    var c = q1('SELECT type, members FROM conversations WHERE id = ?', convId);
    if (!c || (c.type !== 'direct' && c.type !== 'group')) return [];
    var mm = jp(c.members, []); mm = Array.isArray(mm) ? mm.map(String).filter(function (x) { return x && x !== 'user'; }) : [];
    return c.type === 'direct' ? mm.slice(0, 1) : mm;
  }
  function onBus(ev) {
    if (!ev || !ev.type) return;
    try {
      if (ev.type === 'message' || ev.type === 'message_update') {
        // A stream checkpoint is a recovery copy. Only index the final event.
        if (ev.generation) return;
        var m = ev.message; if (!m || !m.id) return;
        convOwners(m.conversationId).forEach(function (cid) {
          if (m.sender !== 'user' && m.sender !== cid) return;
          var k = key(cid, 'msg', m.id), t = msgText(m);
          if (ev.type === 'message_update') invalidateNote(cid, [m.id]);
          if (queue[cid]) delete queue[cid][k];
          if (ev.type === "message") delete HOLD[cid];
          if (!t || !allowed(cid) || HOLD[cid]) { delKeys(cid, [k]); return; }
          (queue[cid] = queue[cid] || {})[k] = rec(cid, 'msg', { id: String(m.id), conv: String(m.conversationId), sender: m.sender, at: Number(m.createdAt) || now() }, t);
          clearTimeout(qT); qT = setTimeout(flush, 1500);
        });
      } else if (ev.type === 'messages_moved' && Array.isArray(ev.ids)) {
        // 搬到別的話題頻道：索引跟著換到新的對話（舊的那一份在 messages_removed 時已經清掉）；標成不納入記憶的不再收
        convOwners(ev.to).forEach(function (cid) {
          if (!allowed(cid)) return;
          qa('SELECT m.id, m.sender, m.kind, m.content, m.meta, m.created_at FROM messages m LEFT JOIN turns t ON t.id = m.turn_id WHERE m.id IN (SELECT value FROM json_each(?)) AND m.conversation_id = ? AND m.deleted_at IS NULL AND (m.turn_id IS NULL OR m.variant = t.active_variant)', JSON.stringify(ev.ids), ev.to).forEach(function (x) {
            var tx0 = (x.sender === 'user' || x.sender === cid) && msgText(x);
            if (tx0) (queue[cid] = queue[cid] || {})[key(cid, 'msg', x.id)] = rec(cid, 'msg', { id: String(x.id), conv: String(ev.to), sender: x.sender, at: Number(x.created_at) || now() }, tx0);
          });
          clearTimeout(qT); qT = setTimeout(flush, 1500);
        });
      } else if (ev.type === 'messages_removed') {
        if (!Array.isArray(ev.ids) || !ev.ids.length) return;
        convOwners(ev.conversationId).forEach(function (c2) {
          cancelBuild(c2);
          invalidateNote(c2, ev.ids);
          if (queue[c2]) ev.ids.forEach(function (id) { delete queue[c2][key(c2, 'msg', id)]; });
          delKeys(c2, ev.ids.map(function (id) { return key(c2, 'msg', id); }));
        });
      }
    } catch (e) { /* 建索引失敗不影響聊天 */ }
  }
  function flush() {
    var q = queue; queue = Object.create(null);
    Object.keys(q).forEach(function (cid) {
      var recs = Object.keys(q[cid]).map(function (k) { return q[cid][k]; });
      const app=APP, rev=revision(cid), valid=()=>APP===app && revision(cid)===rev;
      putAll(cid, recs,valid).then(function () { return fillApi(cid, recs,null,valid); }).catch(function () {});
    });
  }

  /* ================= 對外：刪、清、數、重建 ================= */
  // 頁內後端刪記憶／封存時呼叫（type 'mem'），也可以刪單一訊息（type 'msg'）
  // Purge an entire version chain and all its source vectors together.
  // Never load a character's full index just to remove a known key. Aliases
  // in a group are explicit, so an invalid link cannot touch another owner.
  async function forgetHistory(session,owner,ids,owners=new Map()) {
    const current=()=>session===APP && W.YWIdn?.isCurrent?.()!==false;
    if(!current())return false;
    const keys=new Set(),caches=[];
    for(const cid of new Set([owner,...owners.keys()])) {
      const related=owners.get(cid);
      const mem=new Set(related?.memories);
      if(cid===owner)for(const id of ids)mem.add(id);
      const msg=related?.messages??[];
      const local=[];
      for(const id of mem)local.push(key(cid,'mem',id));
      for(const id of msg)local.push(key(cid,'msg',id));
      if(!local.length)continue;
      cancelBuild(cid);
      invalidateNote(cid,[...mem,...msg]);
      const pending=queue[cid],cached=CACHE[cid];
      for(const k of local) {
        keys.add(k);
        if(pending)delete pending[k];
      }
      if(cached)caches.push(cached.then(map=>{
        for(const k of local)map.delete(k);
      }));
    }
    if(!keys.size)return true;
    const saved=tx('readwrite',store=>{
      try {
        if(!current())throw new Error('已切換帳號');
        for(const k of keys)store.delete(k);
      } catch(error) {
        try {store.transaction.abort();} catch {}
        throw error;
      }
    });
    await Promise.all([saved,...caches]);
    return current();
  }
  function forgetMemories(cid,ids) {
    return forgetHistory(APP,cid,ids);
  }
  function forget(type, id, onlyCharacter) {
    id = String(id || ''); if (!id) return Promise.resolve(0);
    var cid = null;
    if (type==='msg' && typeof onlyCharacter==='string' && onlyCharacter) {
      cancelBuild(onlyCharacter);
      invalidateNote(onlyCharacter,[id]);
      const k=key(onlyCharacter,type,id);
      if(queue[onlyCharacter]) delete queue[onlyCharacter][k];
      return delKeys(onlyCharacter,[k]).then(()=>1);
    }
    if (APP && type === 'mem') { var r = q1('SELECT character_id FROM memories WHERE id = ?', id); cid = r ? String(r.character_id) : null; }
    var cids0 = null;
    if (APP && type === 'msg') { var r2 = q1('SELECT conversation_id FROM messages WHERE id = ?', id); cids0 = r2 ? convOwners(r2.conversation_id) : null; if (cids0 && cids0.length) cid = cids0[0]; else cids0 = null; }
    var cids = cids0 || (cid ? [cid] : Object.keys(CACHE));
    return Promise.all(cids.map(function (c) {
      if (cid) cancelBuild(c);
      invalidateNote(c, [id]);
      var k = key(c, type, id);
      if (queue[c]) delete queue[c][k];
      return delKeys(c, [k]);
    })).then(function () {
      // 一併刪掉同一串被更正過的舊版（它們早就不在索引裡，這裡只是保險）
      if (!cid) return tx('readwrite', function (s) { var rq = s.openCursor(); rq.onsuccess = function () { var cu = rq.result; if (!cu) return; if (cu.value.type === type && cu.value.id === id) cu.delete(); cu.continue(); }; }).catch(function () {});
    }).then(function () { return 1; });
  }
  function clear(cid) {
    cid = String(cid || ''); if (!cid) return Promise.resolve(0);
    cancelBuild(cid);
    delete LAST[cid]; delete queue[cid]; HOLD[cid] = 1;
    return load(cid).then(function (m) {
      var n = m.size; m.clear();
      return tx('readwrite', function (s) {
        var rq = s.index('cid').openKeyCursor(IDBKeyRange.only(cid));
        rq.onsuccess = function () { var cu = rq.result; if (!cu) return; s.delete(cu.primaryKey); cu.continue(); };
      }).then(function () { return n; });
    });
  }
  function count(cid) {
    return load(cid).then(function (m) {
      var o = { mem: 0, msg: 0, api: 0, total: m.size }, sig = apiConf(cid).sig;
      m.forEach(function (r) { o[r.type] = (o[r.type] || 0) + 1; if (r.av && r.as === sig) o.api++; });
      return o;
    });
  }
  // 還沒建索引的舊訊息有幾則
  function pending(cid) {
    return Promise.all([load(cid), allMsgs(cid)]).then(function (r) {
      var m = r[0], n = 0; r[1].forEach(function (x) { if (!m.has(key(cid, 'msg', x.id)) && msgText(x)) n++; }); return n;
    });
  }
  // 每個角色只保留一個重建要求，跨角色最多同時兩個。取消後立即容許重新排隊。
  var building = Object.create(null), waiting = [], running = 0;
  function cancelBuild(cid) {
    invalidateSearch(cid);
    var job = building[cid];
    if (!job) return;
    delete building[cid];
    var index = waiting.indexOf(job);
    if (index >= 0) waiting.splice(index, 1);
    job.reject(new Error('索引重建已停止'));
  }
  function drainBuilds() {
    while (running < 2 && waiting.length) {
      const job = waiting.shift();
      running++;
      Promise.resolve().then(job.run).finally(function () {
        running--;
        if (building[job.cid] === job) delete building[job.cid];
        drainBuilds();
      }).then(job.resolve,job.reject);
    }
  }
  // 一鍵重建：記憶＋這位角色所有一對一對話。onProgress({ phase, done, total })
  function rebuild(cid, onProgress) {
    cid = String(cid || '');
    if (!cid) return Promise.reject(new Error('沒有指定角色'));
    if (building[cid]) return building[cid].promise;
    var tell = function (phase, done, total) { try { onProgress && onProgress({ phase: phase, done: done, total: total }); } catch (e) { /* 略過 */ } };
    if (!allowed(cid)) return Promise.reject(new Error(enabled(cid) ? '這位角色的長期記憶關著，不建索引' : '向量記憶關著'));
    var job = { cid: cid, app: APP };
    job.promise = new Promise(function (resolve,reject) {
      job.resolve = resolve;
      job.reject = reject;
    });
    function valid() { return building[cid] === job && APP === job.app; }
    function check() {
      if (!valid() || !allowed(cid)) throw new Error('索引重建已停止');
    }
    job.run = function () {
      check();
      delete HOLD[cid];
      tell('read', 0, 0);
      return buildIndex(cid, tell, check, valid);
    };
    building[cid] = job;
    waiting.push(job);
    drainBuilds();
    return job.promise;
  }
  function buildIndex(cid, tell, check, valid) {
    return Promise.all([load(cid), activeMems(cid), allMsgs(cid)]).then(function (r) {
      check();
      var m = r[0], recs = [], want = {};
      r[1].forEach(function (x) { var t = memText(x); if (t) recs.push(['mem', x, t]); });
      r[2].forEach(function (x) { var t = msgText(x); if (t) recs.push(['msg', x, t]); });
      var total = recs.length, out = [], i = 0;
      function chunk() {
        check();
        var part = [];
        for (var n = 0; n < 150 && i < total; n++, i++) {
          var it = recs[i], k = key(cid, it[0], it[1].id), old = m.get(k);
          want[k] = 1;
          if (old && old.h === h32(it[2])) { out.push(old); continue; }   // 沒變的不重算（你的 AI 的向量也留著）
          var nr = rec(cid, it[0], it[1], it[2]); part.push(nr); out.push(nr);
        }
        return putAll(cid, part, valid).then(function () {
          check();
          tell('local', i, total);
          if (i < total) return new Promise(function (ok) { setTimeout(ok, 0); }).then(chunk);
        });
      }
      return chunk().then(function () {
        check();
        var drop = []; m.forEach(function (v, k) { if (!want[k]) drop.push(k); });
        return delKeys(cid, drop);
      }).then(function () {
        check();
        var conf = apiConf(cid);
        if (!conf.ok) return 0;
        var need = out.filter(function (x) { return x.as !== conf.sig; }).length;
        tell('api', 0, need);
        return fillApi(cid, out, function (d, t) { if (valid()) tell('api', d, t); }, valid);
      }).then(function (apiN) { return count(cid).then(function (c) { check(); c.apiNew = apiN || 0; tell('done', total, total); return c; }); });
    });
  }
  function isBuilding(cid) { return !!building[cid]; }

  /* ================= 搜尋 ================= */
  function normDup(s) { return str(s).replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase(); }
  // 純計算：在一堆紀錄裡找和查詢意思相近的（Node 測試也直接用這個）
  // opt: { lq（本機查詢向量）, aq（你的 AI 的查詢向量）, sig, types, exclude, limit, after, before, strict, qtext }
  // strict（聊天時塞進提示用）：門檻高一點、要真的有共同的詞，而且只留跟最相關那條差不多相關的，不相干的不給
  function rankRecs(list, opt) {
    var out = [], types = opt.types || ['mem', 'msg'], ex = opt.exclude || null;
    list.forEach(function (r) {
      if (types.indexOf(r.type) < 0) return;
      if (ex && (ex[r.id] || ex[r.k])) return;
      if (opt.before && r.type === 'msg' && r.at >= opt.before) return;
      if (r.type === 'msg' && ((opt.after && r.at<=opt.after) || (opt.conversation && r.conv!==opt.conversation))) return;
      var s, rel, via;
      if (opt.aq && r.av && r.as === opt.sig && r.av.length === opt.aq.length) { s = cos(opt.aq, r.av); rel = (s - TA) / (1 - TA); via = 'api'; }
      else { s = cos(opt.lq, r.lv); rel = (s - TL) / (1 - TL); via = 'local'; }
      if (!(rel > 0)) return;
      if (opt.strict && via === 'local' && !(s >= TS || (s >= TW && shares(opt.qtext || '', r.text)))) return;
      var boost = r.type === 'mem' ? 1.08 + 0.03 * ((r.imp || 3) - 3) : 1;
      out.push({ r: r, score: Math.round(s * 1000) / 1000, rel: rel * boost, via: via });
    });
    out.sort(function (a, b) { return b.rel - a.rel; });
    if (opt.strict && out.length) { var top = out[0].rel; out = out.filter(function (x) { return x.rel >= top * TR; }); }
    // 去重：同一句話、或幾乎一樣的只留分數高的
    var keep = [], seen = {};
    for (var i = 0; i < out.length && keep.length < (opt.limit || 5); i++) {
      var x = out[i], nd = normDup(x.r.text).slice(0, 80);
      if (seen[nd]) continue;
      if (keep.some(function (y) { return cos(y.r.lv, x.r.lv) > 0.9 || normDup(y.r.text).indexOf(nd.slice(0, 30)) >= 0 && nd.length >= 12; })) continue;
      seen[nd] = 1; keep.push(x);
    }
    return keep;
  }
  // 確認搜到的東西都還在（訊息沒刪、記憶沒封存）；不在的順手從索引拿掉
  function stillThere(cid, hits) {
    if (!APP) return Promise.resolve(hits);
    var gone = [];
    var ok3 = hits.filter(function (h) {
      var r = h.r;
      var row;
      if (r.type === 'msg') {
        row = q1("SELECT sender, content, kind, meta FROM messages WHERE id = ? AND conversation_id = ? AND deleted_at IS NULL AND (turn_id IS NULL OR variant = (SELECT active_variant FROM turns WHERE turns.id = messages.turn_id))", r.id, r.conv);
        if (row && (row.sender !== r.sender || convOwners(r.conv).indexOf(cid) < 0 || msgText(row) !== r.text)) row = null;
      } else {
        row = q1("SELECT kind, content, state FROM memories WHERE id = ? AND character_id = ? AND retracted_at IS NULL AND superseded_by IS NULL AND (state IS NULL OR state != '待你同意')" + (APP.db.memorySourceFilter||''), r.id, cid);
        if (row && (isDream(row.kind) || memText(row) !== r.text)) row = null;
      }
      if (!row) gone.push(r.k);
      return !!row;
    });
    return delKeys(cid, gone).then(function () { return ok3; });
  }
  // Do not retain a plaintext search after it settles or share it across
  // characters. Explicitly cancellable searches own their request.
  const pendingQueries = new Map();
  function queryApi(cid,conf,text,ms,signal) {
    const run=()=>embedApi(conf,[text],ms,cid,signal).then(v=>v[0]);
    if (signal) return run();
    const key=JSON.stringify([cid,revision(cid),conf.sig,text,ms]);
    if (pendingQueries.has(key)) return pendingQueries.get(key);
    const p=run().finally(()=>{if(pendingQueries.get(key)===p)pendingQueries.delete(key)});
    pendingQueries.set(key,p);
    return p;
  }
  // search(cid, '使用者這句', { recent: '最近幾句', limit, types, exclude: { id: 1 }, before: 時間, timeout })
  // → [{ type, id, text, at, conv, sender, score, via }]
  function search(cid, q, opt) {
    opt = opt || {}; cid = String(cid || ''); q = str(q).trim().slice(0, 500);
    const app=APP, rev=revision(cid);
    const active=()=>APP===app && !opt.signal?.aborted && rev===revision(cid) && !HOLD[cid] && allowed(cid);
    if (!cid || !q || !active()) return Promise.resolve([]);
    // Memory Bridge has fetched the authorized records already. Do not start
    // any background sync or send its query to an embedding service.
    const ready = opt.localOnly ? load(cid) :
      syncMem(cid,false).catch(function () {}).then(()=>active()?load(cid):null);
    return ready.then(function (m) {
      if (!m || !active()) return [];
      var list = Array.from(m.values()), conf = opt.localOnly ? { ok: false } : apiConf(cid);
      if (opt.from != null || opt.to != null) list = list.filter(function (r) {
        return (opt.from == null || Number(r.at) >= opt.from) && (opt.to == null || Number(r.at) < opt.to);
      });
      var lq = mix(q, opt.recent ? str(opt.recent).slice(-400) : '');
      var hasApi = conf.ok && list.some(function (r) { return r.as === conf.sig; });
      var aqP = hasApi && secretOk(q) ? queryApi(cid, conf, opt.recent ? q + '\n' + str(opt.recent).slice(-300) : q, opt.timeout || 2500, opt.signal).catch(function () { return null; }) : Promise.resolve(null);
      return aqP.then(function (aq) {
        if (!active()) return [];
        if (aq && apiConf(cid).sig!==conf.sig) aq=null;
        var hits = rankRecs(list, { lq: lq, aq: aq, sig: conf.sig, types: opt.types, exclude: opt.exclude, limit: (opt.limit || 5) + 3, before: opt.before, after:opt.after, conversation:opt.conversation, strict: !!opt.strict, qtext: q });
        return stillThere(cid, hits);
      }).then(function (hits) {
        if (!active()) return [];
        return hits.slice(0, opt.limit || 5).map(function (h) { var r = h.r; return { type: r.type, id: r.id, text: r.text, at: r.at, conv: r.conv, sender: r.sender, score: h.score, via: h.via }; });
      });
    });
  }

  /* ================= 系統提示：聊天時想起的舊事 ================= */
  function when(t) {
    if (!t) return '';
    var d = new Date(t), days = Math.floor((now() - t) / 864e5), md = (d.getMonth() + 1) + '/' + d.getDate();
    if (days < 1) return '今天';
    if (days < 30) return days + ' 天前（' + md + '）';
    if (days < 365) return '約 ' + Math.round(days / 30) + ' 個月前（' + md + '）';
    return d.getFullYear() + '/' + md;
  }
  function cut(s, n) { var a = Array.from(str(s)); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); }
  // 訊息前後那一句（你問的、TA 回的），讓舊對話讀得懂
  function neighbor(h, cid, seal, before) {
    if (!APP || h.type !== 'msg' || !h.conv) return null;
    // A nearby line must be the other half of this exchange. Do not scan
    // past a new question, the prompt window or a branch boundary.
    const forward=h.sender==='user';
    const r=q1(`SELECT id, sender, kind, content, meta FROM messages
      WHERE conversation_id = ? AND created_at > ? AND created_at < ?
      AND deleted_at IS NULL AND kind IN ('text','voice','action')
      AND (turn_id IS NULL OR variant = (SELECT active_variant FROM turns WHERE turns.id = messages.turn_id))
      ORDER BY created_at ${forward?'ASC':'DESC'}, rowid ${forward?'ASC':'DESC'} LIMIT 1`,
      h.conv, forward?h.at:seal||0, forward?before||Number.MAX_SAFE_INTEGER:h.at);
    if (!r || r.sender!==(forward?cid:'user')) return null;
    const t=msgText(r);
    return t ? { id: String(r.id), sender: r.sender, text: t } : null;
  }
  var GRP = Object.create(null);
  function grpConv(id) {
    if (!APP || !id) return false;
    if (!(id in GRP)) { var c = q1('SELECT type FROM conversations WHERE id = ?', id); GRP[id] = !!(c && c.type === 'group'); }
    return GRP[id];
  }
  // used：已經寫進去的訊息 id（一問一答兩句都被找到時，只寫一行）
  function line(h, cid, used, seal, before) {
    if (h.type === 'mem') return '- ' + when(h.at) + ' 記得：' + cut(h.text, 110);
    if (used && used[h.id] || APP?.db?.inactiveSourceFor?.(cid,h.id)) return '';
    var who = function (s) { return s === 'user' ? '對方說' : '你說'; };
    var nb = neighbor(h, cid, seal, before), a = who(h.sender) + '「' + cut(h.text, 70) + '」';
    if (nb && (used?.[nb.id] || APP?.db?.inactiveSourceFor?.(cid,nb.id))) nb=null;
    if (nb) a = h.sender === 'user' ? a + '，你回「' + cut(nb.text, 50) + '」' : '對方說「' + cut(nb.text, 50) + '」，' + a;
    if (used) { used[h.id] = 1; if (nb) used[nb.id] = 1; }
    return '- ' + when(h.at) + (grpConv(h.conv) ? ' 在群聊裡聊過：' : ' 聊過：') + a;
  }
  // 最近一次聊天時想起了什麼（記憶館顯示給你看，只放在記憶體裡）
  var LAST = Object.create(null);
  function invalidateNote(cid, ids) {
    var note = LAST[cid];
    if (note && ids.some(function (id) { return note.sources.indexOf(String(id)) >= 0; })) delete LAST[cid];
  }
  function lastNote(cid) { return LAST[cid] || null; }
  // 頁內後端在組系統提示時呼叫：note(app, 角色, 對話, 最近的訊息)
  // 回傳要接在系統提示後面的一段文字（沒有就回空字串）。整段最多 2.8 秒，超過就算了，不拖慢回覆。
  function note(app, ch, conv, hist, opt) {
    opt = opt || {};
    try {
      attach(app);
      var cid = ch && ch.id ? String(ch.id) : '';
      if (!cid || !conv || conv.type !== 'direct' || !allowed(cid) || HOLD[cid]) return Promise.resolve('');
      const seal=Number(conv.settings?.sealAt)||0, rev=revision(cid);
      const controller=typeof AbortController==='function' ? new AbortController() : null;
      hist = Array.isArray(hist) ? hist : [];
      var last = null;
      for (var i = hist.length - 1; i >= 0; i--) if (hist[i] && hist[i].sender === 'user' && msgText(hist[i])) { last = hist[i]; break; }
      if (!last) return Promise.resolve('');
      var recent = hist.slice(-6).filter(function (m) { return m !== last; }).map(function (m) { return msgText(m) || ''; }).join(' ');
      var ex = {}; hist.forEach(function (m) { if (m && m.id) ex[m.id] = 1; });
      var oldest = hist.reduce(function (a, m) { var t = Number(m && m.createdAt) || 0; return t && (!a || t < a) ? t : a; }, 0);
      var seenTxt = normDup(hist.map(function (m) { return str(m && m.content); }).join(''));
      // 原本的關鍵字想起（ywMind.rank，系統提示裡「記憶」那段）多半已經挑到的，這裡就不重複塞
      var kwP = Promise.resolve();
      var M = W && W.ywMind;
      if (opt.perTurn && M && M.rank) {
        var kq = hist.filter(function (m) { return m && m.sender === 'user' && m.kind !== 'image'; }).slice(-3).map(function (m) { return str(m.content); }).join(' ');
        kwP = activeMems(cid).then(function (mems) {
          try { (M.rank(mems.map(function (x) { return { id: x.id, content: x.content, state: x.state, importance: x.importance, createdAt: x.at, kind: x.kind }; }), kq, { limit: opt.perTurn }) || []).forEach(function (x) { if (x && x.id) ex[x.id] = 1; }); } catch (e) { /* 略過 */ }
        });
      }
      var timer, expired = false;
      var work = kwP.then(function () { return search(cid, msgText(last), { recent: recent, limit: 5, exclude: ex, before: oldest || undefined, after:seal, conversation:conv.id, signal:controller?.signal, timeout: 2200, strict: true }); }).then(function (hits) {
        // 已經在最近對話裡出現過的就不再塞
        hits = hits.filter(function (h) {
          var nd = normDup(h.text).slice(0, 24);
          return !(nd && seenTxt.indexOf(nd) >= 0);
        });
        const evidence=[], budget=opt.chars||460;
        let used=0, done=Object.create(null);
        for (const h of hits) {
          if (evidence.length>=3) break;
          const trial=Object.assign(Object.create(null),done);
          const value=line(h,cid,trial,seal,oldest);
          if (!value || used + value.length > budget) continue;
          done=trial; done[h.id]=1;
          evidence.push({line:value,id:h.id,type:h.type});
          used+=value.length;
        }
        if (APP!==app || revision(cid)!==rev || !allowed(cid) || HOLD[cid] || expired) return '';
        done[last.id] = 1;
        const snapshot = LAST[cid] = {at:now(),query:msgText(last),lines:evidence.map(x=>x.line),sources:Object.keys(done)};
        const valid=()=>APP===app && snapshot===LAST[cid] && revision(cid)===rev &&
          allowed(cid) && !HOLD[cid] && !expired && (Number(conv.settings?.sealAt)||0)===seal;
        // Use the actual keyword picks from this turn, including pinned entries
        // and flashbacks. The UI and model see the very same selected evidence.
        const select=(ids,max=3)=>{
          const picked=valid()?evidence.filter(x=>x.type!=='mem'||!ids?.has(x.id)).slice(0,Math.max(0,max)):[];
          const lines=picked.map(x=>x.line);
          snapshot.lines=lines;
          return {evidence:picked,text:lines.length?
            '\n\n【隱約想起的舊事】舊對話只代表當時說過的內容。以對方最新的更正為準，不把推測當成事實。只在相關時自然提起，無法確認時先詢問。\n'+lines.join('\n'):''};
        };
        opt.onReady?.(valid,select);
        return select().text;
      });
      return Promise.race([work, new Promise(function (ok) {
        timer = setTimeout(function () { expired = true; controller?.abort(); ok(''); }, opt.timeout || 2800);
      })]).catch(function () { return ''; }).finally(function () { clearTimeout(timer); });
    } catch (e) { return Promise.resolve(''); }
  }

  var api2 = {
    v: 1, D: D, TL: TL, TA: TA,
    attach: attach, note: note, changed:changed, forget: forget, forgetMemories: forgetMemories, forgetHistory: forgetHistory, clear: clear,
    enabled: enabled, setEnabled: setEnabled, allowed: allowed, cfg: cfg, setCfg: setCfg, source: source,
    count: count, pending: pending, rebuild: rebuild, cancel: cancelBuild, building: isBuilding, search: search, sync: syncMem, lastNote: lastNote, prune: prune,
    embedLocal: embedLocal, cos: cos, mix: mix, feats: feats, rankRecs: rankRecs, shares: shares,
    _app: function () { return APP; }
  };
  if (typeof module === 'object' && module.exports) module.exports = api2;
  // World Studio workers have no application or storage handle.
  if (!W && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
    self.YWVecMem = Object.freeze({embedLocal,cos,shares});
  if (W) {
    W.YWVecMem = api2;
    // index.app.js 可能比這支早開機：它會把後端物件留在 YWVecMemApp
    try { if (W.YWVecMemApp) attach(W.YWVecMemApp); } catch (e) { /* 略過 */ }
  }
})(typeof window !== 'undefined' ? window : null);
