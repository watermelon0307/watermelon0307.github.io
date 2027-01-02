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
  if (W && W.YWVecMem?.v === 1) return; // A timed-out script may complete during a retry.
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
  // Strict recall accepts a complete Latin/digit token, a significant
  // Chinese bigram or a direct concept. It never consults single characters,
  // trigrams or parent concepts, so don't construct those for each candidate.
  function sharedWith(query) {
    const latin=new Set(), bigrams=[];
    for (const [term,weight] of Object.entries(feats(query))) {
      if (term.startsWith('w:')) latin.add(term.slice(2));
      if (term.startsWith('b:') && weight>=1) bigrams.push(term.slice(2));
    }
    let concepts, hints;
    return text=>{
      const t=normT(text);
      if (latin.size) {
        for (const word of t.match(/[a-z0-9]+/g)||[]) if (latin.has(word)) return true;
      }
      for (const pair of bigrams) if (t.includes(pair)) return true;
      if (!concepts) {
        concepts=directConc(query);
        hints=CONC.filter(([,id])=>concepts[id]);
      }
      // A word may be part of a longer negated phrase. Confirm it with
      // exactly the same longest-first masking used by the stored vectors.
      if (!hints.some(([word])=>t.includes(word))) return false;
      const present=directConc(text);
      for (const group in concepts) if (present[group]) return true;
      return false;
    };
  }
  function shares(q,text) { return sharedWith(q)(text); }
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
  // Missing preferences use the existing defaults. Unreadable or damaged
  // preferences can never grant a permission or be replaced by an empty book.
  const cachePrefs=new Map();
  const prefRecord=o=>!!o && typeof o==='object' && !Array.isArray(o);
  function currentPolicy(){
    try { return !!W && W.YWIdn?.isCurrent?.()!==false && W.WOS?.isCurrentProfile?.()!==false; }
    catch { return false; }
  }
  function preference(key) {
    if (!currentPolicy()) return null;
    try {
      const raw=W.localStorage.getItem(key);
      const cached=cachePrefs.get(key);
      if (cached && cached.raw===raw) return cached;
      const value=raw===null?{}:JSON.parse(raw);
      if (!prefRecord(value)) return null;
      if (key===ONK && value.off!==undefined && !prefRecord(value.off)) return null;
      if (key===LSK && ((value.mode!==undefined && !['local','auto'].includes(value.mode)) ||
          (value.model!==undefined && typeof value.model!=='string'))) return null;
      const entry={raw,value};
      cachePrefs.set(key,entry);
      return entry;
    } catch { return null; }
  }
  function commitPref(key,prior,next) {
    if (!prior || !currentPolicy()) return false;
    try {
      const store=W.localStorage, raw=JSON.stringify(next);
      if (store.getItem(key)!==prior.raw) return false;
      if (raw!==prior.raw) store.setItem(key,raw);
      return store.getItem(key)===raw && currentPolicy();
    } catch { return false; }
  }
  // A pause takes effect even when the device is full. Carry only stricter
  // choices across a reload in this tab. Never infer an opt-in from a storage
  // event or forward a pending edit into another account.
  let pauses;
  function paused() {
    if (pauses) return pauses;
    const key='warmth.local.vec.pause.'+JSON.stringify([W?.YWIdn?.account||'',W?.YWIdn?.scope||'']);
    pauses={key,off:new Set(),local:false,tab:false};
    try {
      const saved=JSON.parse(W.sessionStorage.getItem(key)||'null');
      if (saved && Array.isArray(saved.off)) {
        pauses.off=new Set(saved.off.filter(id=>typeof id==='string'));
        pauses.local=saved.local===true;
        pauses.tab=true;
      }
    } catch { /* A private tab may have only in-memory storage. */ }
    return pauses;
  }
  function carryPause(p) {
    p.tab=false;
    try {
      if (!p.off.size && !p.local) { W.sessionStorage.removeItem(p.key); return; }
      const text=JSON.stringify({off:[...p.off],local:p.local});
      W.sessionStorage.setItem(p.key,text);
      p.tab=W.sessionStorage.getItem(p.key)===text;
    } catch { /* Show the page-only warning. */ }
  }
  function policyStatus(cid) {
    const p=paused();
    return {off:p.off.has(cid),local:p.local,tab:p.tab,rolesBlocked:!preference(ONK),sourceBlocked:!preference(LSK)};
  }
  function cfg() {
    const c=preference(LSK)?.value;
    return {mode:!c || c.mode==='local' || paused().local?'local':'auto',model:str(c?.model).trim().slice(0,80)};
  }
  function setCfg(o) {
    const old=cfg(), c={...old};
    if (!currentPolicy()) return old;
    const p=paused(), before=preference(LSK);
    if (o?.mode==='auto' || o?.mode==='local') c.mode=o.mode;
    if (o?.model!==undefined) c.model=str(o.model).trim().slice(0,80);
    const ok=commitPref(LSK,before,{...before?.value,...c});
    // A failed model change must not silently select a new remote target.
    // A failed opt-in keeps a previous local-only selection in force.
    const local=!ok && (old.mode==='local' || c.mode==='local');
    if (p.local!==local) { p.local=local;carryPause(p); }
    const next=cfg();
    if (old.mode!==next.mode || old.model!==next.model || !ok) resetEmbeddings();
    return next;
  }
  function enabled(cid) {
    if (!cid || paused().off.has(cid)) return false;
    const prefs=preference(ONK);
    if (!prefs) return false;
    const off=prefs.value.off;
    return !off || !Object.hasOwn(off,cid) || !off[cid];
  }
  function pauseRecall(cid) {
    cancelBuild(cid);
    delete LAST[cid];
    delete queue[cid];
  }
  function setEnabled(cid,on) {
    if (typeof cid!=='string' || !cid || typeof on!=='boolean' || !currentPolicy()) return false;
    const p=paused(), prior=preference(ONK);
    if (!on) pauseRecall(cid);
    const off=Object.assign(Object.create(null),prior?.value.off);
    if (on) delete off[cid]; else off[cid]=1;
    const ok=commitPref(ONK,prior,{...prior?.value,off});
    if (!ok) {
      p.off.add(cid);
      if (on) pauseRecall(cid);
      carryPause(p);
    } else if (p.off.delete(cid)) carryPause(p);
    return ok;
  }

  /* ================= 頁內後端 ================= */
  var APP = null, detachApp, pruneTimer;
  // A generation invalidates searches and index writes started before a privacy
  // or ownership change. The application's own IndexedDB namespace stays intact.
  const revisions = new Map();
  const revision = cid => revisions.get(cid) || 0;
  function invalidateSearch(cid) {
    if (standby?.cid===cid) releasePreview(standby);
    revisions.set(cid,revision(cid)+1);
    for (const task of embeddingJobs) if (task.cid===cid) task.controller.abort();
  }
  function attach(app) {
    if (!app || APP === app) return;
    if (APP) {
      if (typeof detachApp === 'function') detachApp();
      clearTimeout(pruneTimer);
      clearTimeout(qT); qT=null;
      W.WarmthFluid?.tasks?.cancelOwner(APP);
      resetEmbeddings();
      for (const id of Object.keys(building)) cancelBuild(id);
      queue = Object.create(null);
      releasePreview(standby);
      CACHE = Object.create(null);
      cachedCharacters.clear();
      activeIndexes.clear();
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
    const r=q1('SELECT data FROM characters WHERE id = ?',cid);
    if (typeof APP.decodeMemoryPolicy==='function') {
      try { return APP.decodeMemoryPolicy(r?.data)?.longTerm===true; }
      catch { return false; }
    }
    // Standalone builds can attach to a previous local adapter.
    const data=r && jp(r.data,null);
    if (!data || typeof data!=='object' || Array.isArray(data)) return false;
    const p=data.memoryPrefs;
    return p===undefined || !!p && typeof p==='object' && !Array.isArray(p) &&
      (p.longTerm===undefined || p.longTerm===true);
  }
  function allowed(cid) { return enabled(cid) && longTermOn(cid); }
  function stableDatabase() {
    const db=APP?.db, raw=db?.raw;
    return raw?.db && typeof raw.db==='object' && !raw.opening && !raw.inTx && !db.txDepth ? raw : null;
  }
  // Use an opaque per-handle token so the LRU never pins a retired database.
  const databases=new WeakMap();
  function identity(raw) {
    let id=databases.get(raw.db);
    if (!id) databases.set(raw.db,id={});
    return id;
  }
  // Every operation must first read its own permission from the character.
  // Reuse only within that operation. Re-check on writes, transaction
  // boundaries, reader replacement, or when using an older adapter.
  function recallPermission(cid) {
    let grant;
    return function canRead() {
      if (!enabled(cid)) return false;
      const raw=stableDatabase(), rev=raw?.roleRevision;
      if (raw && grant && grant.db===identity(raw) && grant.rev===rev &&
          grant.read===APP.db.get && grant.version===revision(cid)) return true;
      grant=null;
      if (!longTermOn(cid)) return false;
      if (Number.isSafeInteger(rev)) grant={db:identity(raw),rev,read:APP.db.get,version:revision(cid)};
      return true;
    };
  }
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
    const meta = m.meta == null ? {} : jp(m.meta,null);
    if (!meta || typeof meta!=='object' || Array.isArray(meta)) return null;
    if (meta.recalled || meta.hidden || meta.rejected || meta.error || meta.noMem || meta.forgot) return null;   // 「不納入記憶」的訊息不建索引
    if (meta.visit != null) return null;   // 串門（角色之間聊天）的句子不建索引：不是跟你聊的，想起來會搞混是誰說的
    var k = m.kind || 'text';
    if (k !== 'text' && k !== 'voice' && k !== 'action') return null;
    const spoken=m.sender==='user' && globalThis.YWHumanSense ? globalThis.YWHumanSense.visible(m.content) : m.content;
    var t = str(spoken).replace(/\[\[[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim();
    // 悄悄話：只有按了「留住」的才跟著這則一起記（沒留住的只影響 TA 那一次的回覆）
    if (meta.whisper && meta.whisper.keep && meta.whisper.t) t += '（悄悄話：' + str(globalThis.YWHumanSense?.visible(meta.whisper.t) ?? meta.whisper.t).replace(/\s+/g, ' ').trim().slice(0, 200) + '）';
    if (Array.from(t.replace(/[\s\p{P}\p{S}]/gu, '')).length < 4) return null;   // 「嗯」「好喔」這種不收
    t = secretOk(t);
    return t ? t.slice(0, 400) : null;
  }
  function memText(m) {
    if (globalThis.YWHumanSense && !globalThis.YWHumanSense.memoryAllowed(m)) return null;
    var t = str(m.content).trim() + (m.state ? '（現在：' + str(m.state).trim() + '）' : '');
    t = secretOk(t);
    return t ? t.slice(0, 500) : null;
  }
  function isDream(k) { return str(k).trim().toLowerCase() === 'dream'; }
  function localMems(cid,bounded=false) {
    const rows=APP.db.all("SELECT id, kind, content, state, importance, pinned, created_at FROM memories WHERE character_id = ? AND retracted_at IS NULL AND superseded_by IS NULL AND (state IS NULL OR state != '待你同意')" + (APP.db.memorySourceFilter||'') + (bounded?' LIMIT 193':''), cid);
    if (bounded && rows.length>192) return null;
    return rows.filter(m=>!isDream(m.kind))
      .map(m=>({id:String(m.id),kind:m.kind,content:m.content,state:m.state,importance:Number(m.importance)||3,at:Number(m.created_at)||0}));
  }
  async function activeMems(cid) {
    if (APP) return localMems(cid);
    return api('/api/characters/' + encodeURIComponent(cid) + '/memories?view=recall').then(function (j) {
      if (!Array.isArray(j?.memories)) throw new Error('讀不到記憶，稍後再試');
      return j.memories.filter(function (m) { return m && !m.retracted && !isDream(m.kind) && m.state !== '待你同意'; })
        .map(function (m) { return { id: String(m.id), kind: m.kind, content: m.content, state: m.state, importance: Number(m.importance) || 3, at: Number(m.createdAt) || 0 }; });
    });
  }
  // 這位角色的一對一對話＋TA 在裡面的群聊（群聊只取 TA 參與的那幾個）
  async function directConvs(cid) {
    if (APP) return Promise.resolve(APP.db.all("SELECT id, members FROM conversations WHERE type IN ('direct','group') AND members LIKE ?", '%"' + cid + '"%').filter(function (c) { return jp(c.members, []).indexOf(cid) >= 0; }).map(function (c) { return String(c.id); }));
    return api('/api/conversations').then(function (l) {
      if (!Array.isArray(l)) throw new Error('讀不到對話，稍後再試');
      return l.filter(function (c) { return c && (c.type === 'direct' || c.type === 'group') && ((c.members || []).indexOf(cid) >= 0 || c.characterId === cid); }).map(function (c) { return String(c.id); });
    });
  }
  const sourcePageSize=128;
  // WebKit clamps chained zero-delay timers. A channel yields to the
  // event loop without adding that delay to every 128-row foreground page.
  let handoff;
  function nextPage() {
    if (!W?.MessageChannel || W.scheduler?.yield || W.document?.hidden) return nextTask();
    if (!handoff) {
      const channel=new W.MessageChannel(), queue=[];
      channel.port1.onmessage=()=>queue.shift()();
      handoff=resolve=>{ queue.push(resolve); channel.port2.postMessage(null); };
    }
    return new Promise(handoff);
  }
  function nextTask() {
    if (W?.scheduler?.yield) return W.scheduler.yield();
    return new Promise(resolve=>setTimeout(resolve,0));
  }
  // Walk exactly the owner's visible conversation rows. An equal-timestamp
  // range followed by the later range lets idx_messages_conv seek in both
  // cases, including imports where thousands of rows share a millisecond.
  function historyPage(db,conv,cid,after,withText) {
    const fields=withText?',m.sender,m.kind,m.content,m.meta':'';
    const page=(condition,values,limit)=>db.all(
      `SELECT m.rowid AS pos,m.created_at AS stamp,m.id${fields}
       FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
       WHERE m.conversation_id=? ${condition} AND m.deleted_at IS NULL
       AND m.sender IN ('user',?) AND m.kind IN ('text','voice','action')
       AND (m.turn_id IS NULL OR m.variant=t.active_variant)
       ORDER BY m.created_at,m.rowid LIMIT ?`,conv,...values,cid,limit);
    if (!after) return page('',[],sourcePageSize);
    const rows=page('AND m.created_at=? AND m.rowid>?',[after.stamp,after.pos],sourcePageSize);
    if (rows.length===sourcePageSize) return rows;
    return rows.concat(page('AND m.created_at>?',[after.stamp],sourcePageSize-rows.length));
  }
  // With an existing message index, pending counts only need message
  // content for the ids still missing. Do not copy long histories or blobs
  // into JavaScript twice. Fetch any misses before yielding to other work.
  function missingRows(db,conv,cid,rows,indexed) {
    const missing=[];
    for (const row of rows) if (!indexed.has(key(cid,'msg',row.id))) missing.push(row.pos);
    if (!missing.length) return [];
    return db.all(`SELECT m.id,m.sender,m.kind,m.content,m.meta,m.created_at AS stamp
        FROM messages m WHERE m.conversation_id=?
        AND m.rowid IN (SELECT value FROM json_each(?))`,conv,JSON.stringify(missing));
  }
  async function walkHistory(cid, check, consume, indexed) {
    const session=APP, conversations=await directConvs(cid);
    for (const conv of conversations) {
      let after=null;
      for (;;) {
        check();
        let rows;
        if (session) {
          if (!convOwners(conv).includes(cid)) throw new Error('對話成員已變更，請重試');
          rows=historyPage(session.db,conv,cid,after,!indexed);
        } else {
          const cursor=after?'&before='+encodeURIComponent(after.stamp)+'&beforeId='+encodeURIComponent(after.id):'';
          rows=await api('/api/conversations/'+encodeURIComponent(conv)+'/messages?limit=100'+cursor);
          if (!Array.isArray(rows)) throw new Error('讀不到對話，稍後再試');
          check();
        }
        if (!rows.length) break;
        const edge=session?rows[rows.length-1]:rows[0];
        if (!edge.id || (after && after.id===edge.id)) throw new Error('無法繼續讀取對話');
        after={stamp:session?edge.stamp:edge.createdAt,pos:edge.pos,id:edge.id};
        const source=session && indexed ? missingRows(session.db,conv,cid,rows,indexed) : rows;
        const batch=[];
        for (const m of source) {
          if (m.sender!=='user' && m.sender!==cid) continue;
          batch.push({id:String(m.id),sender:m.sender,kind:m.kind,content:m.content,meta:m.meta,
            at:Number(session?m.stamp:m.createdAt)||0,conv});
        }
        await consume(batch);
        if (rows.length<(session?sourcePageSize:100)) break;
        await nextPage();
      }
    }
    check();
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
    const c=cfg();
    if (c.mode==='local') return {off:'你選了只用本機'};
    const p=provider(cid);
    if (!p) return { off: '還沒有設定 AI' };
    if (official(p)) return { off: '官方餘溫沒有向量服務', name: p.name };
    if (p.kind !== 'openai') return { off: '這組 AI 不是 OpenAI 相容格式', name: p.name };
    if (!p.apiKey) return { off: '這組 AI 沒有金鑰', name: p.name };
    var base = baseOf(p.baseUrl || (APP.cfg && APP.cfg.llm && APP.cfg.llm.openaiBaseUrl) || '');
    if (!/^https?:\/\//i.test(base)) return { off: 'AI 的網址不完整', name: p.name };
    var model = c.model || 'text-embedding-3-small', sig = h32(base + '|' + model).toString(36);
    var bad = (ls(BADK) || {})[sig];
    if (bad && now() - bad.at < (bad.hard ? 6 * 36e5 : 10 * 6e4)) return { off: '這組 AI 的向量服務剛才不能用（' + bad.why + '），先用本機的', name: p.name, sig: sig };
    return { ok: true, base: base, key: p.apiKey, model: model, sig: sig, name: p.name };
  }
  function markBad(sig, why, hard) { var b = ls(BADK) || {}; b[sig] = { at: now(), why: str(why).slice(0, 60), hard: !!hard }; ls(BADK, b); }
  const embeddingJobs = new Set();
  let embeddingGeneration=0;
  function resetEmbeddings() {
    embeddingGeneration++;
    pendingQueries.clear();
    for (const job of embeddingJobs) job.controller.abort();
  }
  function sameProvider(cid,conf,gen) {
    if (gen!==embeddingGeneration) return false;
    const current=apiConf(cid);
    return current.ok && current.base===conf.base && current.model===conf.model && current.key===conf.key;
  }
  function embedApi(conf, texts, ms, cid, signal) {
    var f = (W && W.ywFx) || (W && W.fetch && W.fetch.bind(W));
    if (!f) return Promise.reject(new Error('沒有網路功能'));
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = null;
    if (signal?.aborted) return Promise.reject(signal.reason || new Error('已取消'));
    const job = {cid,controller:ctl};
    const cancel = () => ctl?.abort();
    if (ctl) embeddingJobs.add(job);
    signal?.addEventListener('abort',cancel,{once:true});
    const gen=embeddingGeneration;
    const cancelled=()=>signal?.aborted || ctl?.signal.aborted || gen!==embeddingGeneration;
    var run = Promise.resolve().then(()=>{
      if (cancelled()) throw new Error('已取消');
      return f(conf.base+'/embeddings',{method:'POST',signal:ctl?.signal,
        headers:{'content-type':'application/json',authorization:'Bearer '+conf.key},
        body:JSON.stringify({model:conf.model,input:texts})});
    })
      .then(function (r) {
        return r.text().then(function (t) {
          if (cancelled()) throw new Error('已取消');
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
      }, function (e) { if (!cancelled() && !(e && e.name === 'AbortError')) markBad(conf.sig, '連不上', false); throw e; });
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
    const opening=dbp;
    dbp.catch(function () { if (opening===dbp) dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return idb().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction(ST, mode), s = t.objectStore(ST), res;
        try { res=fn(s); } catch (error) { t.abort(); no(error); return; }
        t.oncomplete = function () { ok(res && res.result !== undefined ? res.result : res); };
        t.onerror = function () { no(t.error); }; t.onabort = function () { no(t.error); };
      });
    });
  }
  // Only the in-memory secondary index is sparse. Restore the exact 512
  // Float32 values on write so older tabs and offline installs stay compatible.
  const compact = new WeakSet();
  function pack(r) {
    const v=r.lv;
    if (!v || v.length!==D || !(v instanceof Float32Array) || compact.has(r)) return;
    let n=0;
    for (let i=0;i<D;i++) if (v[i]!==0 && ++n>D*3/8) return;
    const pairs=new Float32Array(2*n);
    for (let i=0,j=0;i<D;i++) if (v[i]!==0) {
      pairs[j++]=i; pairs[j++]=v[i];
    }
    r.lv=pairs;
    compact.add(r);
  }
  function dense(r) {
    if (!compact.has(r)) return r.lv;
    const v=new Float32Array(D), pairs=r.lv;
    for (let i=0;i<pairs.length;i+=2) v[pairs[i]]=pairs[i+1];
    return v;
  }
  function similarity(q,r) {
    if (!compact.has(r)) return cos(q,r.lv);
    if (!q || q.length!==D) return 0;
    let score=0;
    const pairs=r.lv;
    for (let i=0;i<pairs.length;i+=2) score+=q[pairs[i]]*pairs[i+1];
    return score;
  }
  function footprint(r) {
    return 192+2*(r.k.length+(r.text?.length||0))+(r.lv?.byteLength||0)+(r.av?.byteLength||0);
  }
  class Vectors extends Map {
    memories=new Set();
    // Per-provider counts are local metadata. Switching a model, seeing
    // the memory panel or searching a local-only index needs no full scan.
    providers=new Map();
    bytes=0;
    track(r,delta) {
      if (!r.av || !r.as) return;
      const n=(this.providers.get(r.as)||0)+delta;
      if (n>0) this.providers.set(r.as,n);
      else this.providers.delete(r.as);
    }
    setEmbedding(r,vector,sig) {
      this.track(r,-1);
      this.bytes+=(vector?.byteLength||0)-(r.av?.byteLength||0);
      r.av=vector;
      r.as=sig;
      this.track(r,1);
    }
    set(k,r) {
      const previous=this.get(k);
      if (previous?.type==='mem' || r.type==='mem') this.checked=null;
      if (previous) {
        this.track(previous,-1);
        this.bytes-=footprint(previous);
        this.memories.delete(k);
      }
      // Keep the old insertion order on replacement (ties and in-flight scans).
      pack(r);
      this.track(r,1);
      this.bytes+=footprint(r);
      if (r.type==='mem') this.memories.add(k);
      return super.set(k,r);
    }
    delete(k) {
      const old=this.get(k);
      if (!old) return false;
      if (old.type==='mem') this.checked=null;
      this.track(old,-1);
      this.bytes-=footprint(old);
      this.memories.delete(k);
      return super.delete(k);
    }
    clear(){super.clear();this.checked=null;this.memories.clear();this.providers.clear();this.bytes=0;}
  }
  var CACHE = Object.create(null);   // 角色 id → Promise<Vectors>
  // Keep the original LRU order. A null value represents a demand read
  // that is still paging in. The map itself tracks its live footprint.
  const cachedCharacters = new Map();
  const activeIndexes = new Map();
  // A single speculative read for a visible, long private thread. Never
  // sync, embed, query an API or open a second database for this preview.
  // A demand read takes ownership of the same promise, even mid-page.
  let standby=null;
  function releasePreview(job,claim=false) {
    if (!job || standby!==job) return;
    standby=null;
    job.signal.removeEventListener('abort',job.stop);
    job.claimed=claim;
    if (!claim && CACHE[job.cid]===job.promise) {
      delete CACHE[job.cid];
      cachedCharacters.delete(job.cid);
    }
  }
  function previewAllowed(signal) {
    return signal && !signal.aborted && !W.document?.hidden &&
      W.WarmthFluid?.policy?.preload===true && !W.WarmthFluid.policy.lowMemory &&
      !W.WarmthFluid.policy.dataSaver && !W.navigator?.connection?.saveData;
  }
  async function prepare(conversation,signal) {
    if (!APP || !W?.indexedDB || typeof conversation!=='string' || !conversation ||
        !sameAccount(APP) || !previewAllowed(signal)) return false;
    const cid=convOwner(conversation);
    if (!cid || CACHE[cid] || HOLD[cid] || !allowed(cid) || building[cid] ||
        !q1('SELECT 1 FROM messages WHERE conversation_id=? LIMIT 1 OFFSET 2047',conversation)) return false;
    releasePreview(standby);
    if (cachedCharacters.size>=indexLimit()) return false;
    let available=memoryBudget();
    for (const m of cachedCharacters.values()) available-=m?.bytes||0;
    if (available<2*1024*1024) return false;
    const job={cid,conversation,signal,available,stop:()=>releasePreview(job)};
    standby=job;
    signal.addEventListener('abort',job.stop,{once:true});
    try {
      job.promise=load(cid,job);
      const map=await job.promise;
      return Boolean(map.size && (job.claimed || standby===job));
    } catch {
      releasePreview(job);
      return false;
    }
  }
  function pausePreview(job,bytes) {
    if (!job || job.claimed) return false;
    if (standby!==job || !previewAllowed(job.signal) || bytes>job.available) {
      releasePreview(job);
      return true;
    }
    return false;
  }
  function indexLimit() { return W?.WarmthFluid?.policy?.lowMemory ? 1 : 6; }
  function memoryBudget() {
    if (W?.WarmthFluid?.policy?.lowMemory) return 12*1024*1024;
    const ram=Number(W?.navigator?.deviceMemory);
    return (ram>0 && ram<=4 ? 24:64)*1024*1024;
  }
  // Searches can yield between pages, and an embedding may arrive much
  // later. Keep their working copy until settlement, including on failure.
  function usingIndex(cid,promise) {
    const pool=CACHE;
    activeIndexes.set(cid,(activeIndexes.get(cid)||0)+1);
    return promise.finally(()=>{
      if (pool!==CACHE) return;
      const remaining=activeIndexes.get(cid)-1;
      if (remaining) activeIndexes.set(cid,remaining);
      else { activeIndexes.delete(cid); trimIndexes(); }
    });
  }
  function touch(cid,map=cachedCharacters.get(cid)??null) {
    cachedCharacters.delete(cid);
    cachedCharacters.set(cid,map);
    trimIndexes();
  }
  function trimIndexes() {
    if (cachedCharacters.size<=1) return;
    const budget=memoryBudget(), limit=indexLimit();
    let total=0, newest;
    for (const [id,m] of cachedCharacters) {
      total+=m?.bytes||0;
      if (id!==standby?.cid) newest=id;
    }
    // Discard only idle, derived indexes. No deletion in SQLite or IndexedDB.
    // The last requested room can exceed the soft budget by itself.
    for (const [old,m] of cachedCharacters) {
      if (cachedCharacters.size<=limit && total<=budget) break;
      if (old===newest || !m || activeIndexes.has(old) || building[old] || syncing[old] || queue[old]) continue;
      total-=m.bytes;
      cachedCharacters.delete(old);
      if (standby?.cid===old) releasePreview(standby);
      delete CACHE[old];
    }
  }
  W?.addEventListener?.('warmth:fluid',()=>{
    if (standby && !previewAllowed(standby.signal)) releasePreview(standby);
    trimIndexes();
  });
  const sameAccount=session=>APP===session && W?.YWIdn?.isCurrent?.()!==false;
  async function readIndex(cid,session,job) {
    const map=new Vectors();
    if (!W?.indexedDB) return map;
    try { await idb(); } catch { return map; } // private browsers may forbid IndexedDB
    // Primary keys are character|type|id. Validate both owner and key on
    // every page, including legacy data. Do not open one giant getAll(cid).
    const prefix=cid+'|', end=cid+'}', size=192;
    if (job && !job.claimed && job.available<32*1024*1024) {
      if (!sameAccount(session) || pausePreview(job,0)) return map;
      const records=await tx('readonly',store=>store.index('cid').count(cid));
      // Skip speculative work that cannot fit a small device. On demand
      // the same reader may always fill the active character's index.
      if (pausePreview(job,records*288)) return map;
    }
    // Amortize the transaction handshake across a short run of pages.
    // Queue the next native read before compacting this page, but bound
    // each transaction so a waiting writer can commit between runs.
    let cursor, more;
    do {
      if (!sameAccount(session)) throw new Error('索引所屬帳號已切換');
      if (pausePreview(job,map.bytes)) break;
      let failure;
      await tx('readonly',store=>{
        const start=now();
        let pages=0;
        function page() {
          const range=W.IDBKeyRange.bound(cursor??prefix,end,cursor!=null,true);
          const request=store.getAll(range,size);
          request.onsuccess=()=>{
            try {
              more=false;
              if (!sameAccount(session)) throw new Error('索引所屬帳號已切換');
              if (pausePreview(job,map.bytes)) return;
              const rows=request.result;
              if (rows.length===size) {
                const last=rows[rows.length-1].k;
                if (cursor!=null && last<=cursor) throw new Error('無法繼續讀取索引');
                cursor=last;
                more=true;
                if (++pages<6 && now()-start<16 && (!job || job.claimed)) page();
              }
              for (const r of rows) {
                if (r.cid===cid && (r.type==='mem'||r.type==='msg') && r.k===key(cid,r.type,r.id)) map.set(r.k,r);
              }
            } catch (e) {
              failure=e;
              store.transaction.abort();
            }
          };
        }
        page();
      }).catch(e=>{throw failure||e||new Error('記憶索引讀取中斷');});
      if (!sameAccount(session)) throw new Error('索引所屬帳號已切換');
    } while (more);
    // An empty, *completed* range read is useful too. Do not promote
    // opening failures, cancellations or a partial preview to a cache hit.
    if (job && standby===job && !map.size)job.emptyUntil=now()+15000;
    return map;
  }
  function load(cid,job) {
    if (!job) {
      if (standby?.cid===cid) {
        const view=standby;
        const fresh=!view.emptyUntil || now()<view.emptyUntil;
        releasePreview(view,fresh && previewAllowed(view.signal) &&
          convOwner(view.conversation)===cid && !HOLD[cid] && allowed(cid));
      }
      touch(cid);
    }
    if (CACHE[cid]) return CACHE[cid];
    const pool=CACHE, session=APP;
    const promise=pool[cid]=readIndex(cid,session,job).then(map=>{
      if (job && !job.claimed && ((!map.size && !job.emptyUntil) || !sameAccount(session) ||
          pausePreview(job,map.bytes) || HOLD[cid] || !allowed(cid) || convOwner(job.conversation)!==cid))releasePreview(job);
      if (pool===CACHE && pool[cid]===promise) {
        // A slow page must not promote itself over a later request.
        cachedCharacters.set(cid,map);
        trimIndexes();
      }
      return map;
    },error=>{
      if (pool===CACHE && pool[cid]===promise) {
        delete pool[cid];
        cachedCharacters.delete(cid);
      }
      throw error;
    });
    return promise;
  }
  function key(cid, type, id) { return cid + '|' + type + '|' + id; }
  function putAll(cid, recs, valid) {
    if (!recs.length) return Promise.resolve();
    const session=APP, pool=load(cid);
    return pool.then(m=>{
      const current=()=>sameAccount(session) && (!valid || valid()) && !HOLD[cid] && allowed(cid);
      if (!current()) return;
      for (const r of recs) m.set(r.k,r);
      if (pool===CACHE[cid]) trimIndexes();
      return tx('readwrite',store=>{
        if (!current()) return;
        for (const r of recs) if (m.get(r.k)===r) {
          store.put(compact.has(r)?{...r,lv:dense(r)}:r);
        }
      }).catch(()=>{ /* 只留在記憶體裡也能用 */ });
    });
  }
  // A deletion must not hydrate a cold index. With an in-flight page read,
  // also discard the old row from that reader's eventual snapshot.
  function delKeys(cid, keys) {
    if (!keys.length) return Promise.resolve();
    const session=APP, cached=CACHE[cid];
    const memory=cached?.then(map=>{
      for (const k of keys) map.delete(k);
    }).catch(()=>{});
    const saved=tx('readwrite',store=>{
      if (!sameAccount(session)) return;
      for (const k of keys) store.delete(k);
    }).catch(()=>{});
    return Promise.all([saved,memory]);
  }
  function rec(cid, type, it, text) {
    return { k: key(cid, type, it.id), cid: cid, type: type, id: it.id, conv: it.conv || null, sender: it.sender || null, at: it.at || 0, imp: it.importance || null, text: text, h: h32(text), lv: embedLocal(text), av: null, as: null };
  }
  // 補上你的 AI 的向量（失敗就算了，本機的已經有）
  function fillApi(cid, recs, onStep, valid) {
    var conf = apiConf(cid);
    if (!conf.ok) return Promise.resolve(0);
    const gen=embeddingGeneration;
    const canEmbed=()=> (!valid || valid()) && !HOLD[cid] && allowed(cid) && sameProvider(cid,conf,gen);
    var need = recs.filter(function (r) { return r.as !== conf.sig; }), done = 0, B = 64;
    function step(i) {
      if (i >= need.length || !canEmbed()) return Promise.resolve(done);
      var part = need.slice(i, i + B);
      const tasks = W.WarmthFluid?.tasks;
      const request = signal => {
        if (!canEmbed())
          throw new Error('索引設定已變更');
        return embedApi(conf,part.map(r=>r.text),30000,cid,signal);
      };
      const embedding = tasks ? tasks.run(request,{owner:APP,tag:'embedding',priority:onStep?2:5,disposable:!onStep,timeout:60000})
        : Promise.resolve().then(()=>request());
      return embedding.then(function (vs) {
        // 等待雲端計算期間可能已編輯、刪除或重建，舊向量不能把過期資料寫回。
        return load(cid).then(function (m) {
          if (!canEmbed()) return;
          var current = part.filter(function (r, j) {
            if (m.get(r.k) !== r) return false;
            m.setEmbedding(r,vs[j],conf.sig);
            return true;
          });
          done += current.length;
          return putAll(cid, current, valid);
        }).then(function () { onStep && onStep(done, need.length); return step(i + B); });
      }, function () { return done; });
    }
    return usingIndex(cid,step(0));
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
  // The memory panel and normal recall must apply exactly the same
  // filtering, retirement, correction and importance rules.
  function memoryChanges(cid,source,records,existing,write) {
    const want=new Set(), put=[], drop=[];
    for (const item of source) {
      const text=memText(item);
      if (!text) continue;
      const k=key(cid,'mem',item.id);
      want.add(k);
      if (!write) continue;
      const old=records.get(k);
      if (!old || old.text!==text || old.h!==h32(text)) put.push(rec(cid,'mem',item,text));
      else if (old.imp!==item.importance) { old.imp=item.importance; put.push(old); }
    }
    for (const k of existing) if (!want.has(k)) drop.push(k);
    return {put,drop,size:want.size};
  }
  // Keep only the revision of a completed, unchanged catalog pass on
  // its existing per-role LRU. The SQLite stamp covers memory and
  // input edits, source messages, turns, rooms, seals and rollbacks.
  // Fall back to the coarse counters on older databases.
  function memoryPass(cid) {
    const raw=stableDatabase();
    if (!raw) return null;
    const stamp=raw.recallStamp?.();
    if (stamp) return {db:identity(raw),revision:revision(cid),list:stamp};
    return Number.isSafeInteger(raw.asrRevision) && Number.isSafeInteger(raw.listRevision)
      ? {db:identity(raw),revision:revision(cid),memory:raw.asrRevision,list:raw.listRevision} : null;
  }
  function samePass(a,b) {
    return !!a && !!b && a.db===b.db && a.revision===b.revision &&
      a.memory===b.memory && a.list===b.list;
  }
  function syncMem(cid,force) { return syncRecords(cid,force); }
  function syncRecords(cid,force,known,canRead=recallPermission(cid)) {
    if (!sameAccount(APP) || !canRead()) return Promise.resolve({added:0,dropped:0});
    if (force) delete HOLD[cid];
    if (syncing[cid]) return syncing[cid];
    const session=APP, version=revision(cid), pool=syncing;
    const pass=!known && !force && !HOLD[cid] && memoryPass(cid);
    if (pass && samePass(cachedCharacters.get(cid)?.checked,pass)) {
      touch(cid);
      return Promise.resolve({added:0,dropped:0});
    }
    const valid=()=>sameAccount(session) && revision(cid)===version && !HOLD[cid];
    const pending=syncing[cid] = Promise.all([load(cid), known || activeMems(cid)]).then(function (r) {
      if (!valid()) return {added:0,dropped:0};
      const {put:add2,drop}=memoryChanges(cid,r[1],r[0],r[0].memories,canRead() && !HOLD[cid]);
      // A pass with writes must first settle in IndexedDB. Verify it on
      // the next read, even if storage or a delayed write failed.
      if (pass && !add2.length && !drop.length && samePass(pass,memoryPass(cid)) &&
          cachedCharacters.get(cid)===r[0] && canRead()) r[0].checked=pass;
      return delKeys(cid, drop).then(function () { return putAll(cid, add2,valid); }).then(function () {
        if (add2.length && valid()) fillApi(cid, add2.filter(function (x) { return !x.av; }),null,valid).catch(function () {});
        return { added: add2.length, dropped: drop.length };
      });
    }).finally(()=>{
      if (pool[cid]===pending) {
        delete pool[cid];
        if (pool===syncing) trimIndexes();
      }
    });
    return syncing[cid];
  }

  /* ================= 新訊息自動建索引（頁內後端的事件） ================= */
  var queue = Object.create(null), qT = null;
  function convOwner(convId) {
    const c=q1('SELECT type,members,settings FROM conversations WHERE id = ?',convId);
    if (!c || c.type!=='direct')return null;
    const settings=jp(c.settings,null),members=jp(c.members,null);
    if (!settings || typeof settings!=='object' || Array.isArray(settings) || settings.noRecall===true)return null;
    return Array.isArray(members) && members.length===1 && typeof members[0]==='string' ? members[0] : null;
  }
  // 這段對話算在哪幾位角色身上：一對一＝那一位；群聊＝群裡的每一位（每位只收自己和你說的話）
  function convOwners(convId) {
    return ownersOf(APP.db.get('SELECT type, members FROM conversations WHERE id = ?', convId));
  }
  function ownersOf(c) {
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
          const k=key(cid,'msg',m.id);
          if (ev.type === 'message_update') { cancelBuild(cid); invalidateNote(cid, [m.id]); }
          if (queue[cid]) delete queue[cid][k];
          if (ev.type === "message") delete HOLD[cid];
          if (!allowed(cid) || HOLD[cid] || !msgText(m)) {
            if (ev.type==='message_update' || CACHE[cid]) delKeys(cid,[k]);
            return;
          }
          queueMessage(cid,m.id,m.conversationId);
        });
      } else if (ev.type === 'messages_moved' && Array.isArray(ev.ids)) {
        // 搬到別的話題頻道：索引跟著換到新的對話（舊的那一份在 messages_removed 時已經清掉）；標成不納入記憶的不再收
        convOwners(ev.to).forEach(function (cid) {
          if (!allowed(cid)) return;
          for (const id of ev.ids) queueMessage(cid,id,ev.to);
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
  // Queue only source IDs. Re-read the committed text, owner and active
  // variant *after* the send handler returns. Private, edited or removed
  // messages must not reach an embedding service from an old event payload.
  function queueMessage(cid,id,conv) {
    const items=queue[cid] ||= Object.create(null);
    items[key(cid,'msg',id)]={id:String(id),conv:String(conv)};
    if (qT==null) qT=setTimeout(flush,1500);
  }
  async function saveMessages(cid,items,session) {
    const entries=Object.values(items);
    for (let i=0;i<entries.length;i+=64) {
      if (i) await nextTask();
      if (!sameAccount(session) || HOLD[cid] || !allowed(cid)) return;
      const version=revision(cid);
      const valid=()=>sameAccount(session) && version===revision(cid) && !HOLD[cid] && allowed(cid);
      const part=entries.slice(i,i+64);
      const current=new Map(session.db.all(`SELECT m.id,m.conversation_id,m.sender,m.kind,m.meta,m.content,m.created_at
        FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
        WHERE m.id IN (SELECT value FROM json_each(?)) AND m.deleted_at IS NULL
          AND (m.turn_id IS NULL OR m.variant=t.active_variant)`,JSON.stringify(part.map(x=>x.id))).map(m=>[String(m.id),m]));
      const owners=new Map(), remove=[], recs=[];
      for (const {id,conv} of part) {
        const row=current.get(id);
        if (!owners.has(conv)) owners.set(conv,convOwners(conv).includes(cid));
        const text=owners.get(conv) && row?.conversation_id===conv &&
          (row.sender==='user' || row.sender===cid) && msgText(row);
        if (!text) remove.push(key(cid,'msg',id));
        else recs.push(rec(cid,'msg',{id,conv,sender:row.sender,at:Number(row.created_at)||0},text));
      }
      if (remove.length) await delKeys(cid,remove);
      if (!recs.length || !valid()) continue;
      const online=apiConf(cid).ok;
      if (W?.indexedDB && !online && !CACHE[cid]) {
        // Start the transaction before any new reader. A single new message
        // should not require loading years of old vectors into RAM.
        try {
          await tx('readwrite',store=>{
            if (valid()) for (const r of recs) store.put(r);
          });
          continue;
        } catch { /* A private browser may require the memory-only cache. */ }
      }
      if (!valid()) continue;
      await putAll(cid,recs,valid);
      if (online && valid()) fillApi(cid,recs,null,valid).catch(()=>{});
    }
  }
  function flush() {
    qT=null;
    const q=queue, session=APP;
    queue=Object.create(null);
    // Serialize rooms so a large group cannot monopolize the UI thread.
    Promise.resolve().then(async()=>{
      for (const cid of Object.keys(q)) {
        if (!sameAccount(session)) return;
        try { await usingIndex(cid,saveMessages(cid,q[cid],session)); } catch { /* SQL is still the source of truth. */ }
        await nextTask();
      }
    }).catch(()=>{});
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
  async function clear(cid) {
    cid=String(cid||'');if(!cid)return 0;
    cancelBuild(cid);
    delete LAST[cid];delete queue[cid];HOLD[cid]=1;
    const session=APP, cached=CACHE[cid];
    let stored=0;
    const empty=cached?.then(map=>{const size=map.size;map.clear();return size;},()=>0);
    const remove=W?.indexedDB ? tx('readwrite',store=>{
      if (!sameAccount(session)) throw new Error('已切換帳號');
      const index=store.index('cid');
      function page() {
        const request=index.getAllKeys(cid,512);
        request.onsuccess=()=>{
          if (!sameAccount(session)) {store.transaction.abort();return;}
          const keys=request.result;
          for (const k of keys) store.delete(k);
          stored+=keys.length;
          if (keys.length===512) page();
        };
      }
      page();
    }):null;
    const [memory]=await Promise.all([empty,remove]);
    return Math.max(stored,memory||0);
  }
  // Keep a local stats visit cold. Work only on the small memory range,
  // then read message keys (never message vectors) if an estimate is needed.
  async function overview(cid,{signal}={}) {
    const app=APP, rev=revision(cid);
    function check() {
      if (!sameAccount(app) || rev!==revision(cid) || signal?.aborted)
        throw new Error('已停止讀取記憶統計');
    }
    function cold() {
      return !CACHE[cid] && !syncing[cid] && !building[cid] && !HOLD[cid] &&
        !queue[cid] && !apiConf(cid).sig;
    }
    function canRead() {
      return cold() && allowed(cid);
    }
    check();
    if (!app || !cid || !W?.indexedDB || !cold()) return null;
    let before, mem, total;
    try {
      const prefix=cid+'|mem';
      const range=W.IDBKeyRange.bound(prefix+'|',prefix+'}',false,true);
      if (!allowed(cid)) {
        // A disabled character can see how much remains to clear. Never
        // open the source history or deserialize old vectors just to count.
        total=await tx('readonly',store=>{
          const count=store.index('cid').count(cid);
          const entries=store.count(range);
          entries.onsuccess=()=>{ mem=entries.result; };
          return count;
        });
        check();
        if (allowed(cid) || !cold() || mem>total) return null;
        return {count:{total,mem,msg:total-mem,api:0}};
      }
      // A single transaction prevents a new demand reader from seeing a
      // half-applied edit. If it got here first, join the normal sync instead.
      total=await tx('readwrite',store=>{
        const count=store.index('cid').count(cid);
        const rows=store.getAll(range,192);
        rows.onsuccess=()=>{
          try {
            check();
            if (!canRead() || rows.result.length>=192 || count.result<rows.result.length) return;
            const records=new Map();
            for (const row of rows.result) {
              if (row.cid!==cid || row.type!=='mem' || row.k!==key(cid,'mem',row.id)) return;
              records.set(row.k,row);
            }
            const source=localMems(cid,true);
            if (!source) return;
            const delta=memoryChanges(cid,source,records,records.keys(),true);
            for (const k of delta.drop) store.delete(k);
            for (const r of delta.put) store.put(r);
            before=records.size;
            mem=delta.size;
          } catch { store.transaction.abort(); }
        };
        return count;
      });
    } catch { check(); return null; }
    check();
    if (mem==null || !canRead()) return null;
    const msg=total-before;
    total=msg+mem;
    return {
      count:{total,mem,msg,api:0},
      async pending() {
        check();
        if (!allowed(cid)) throw new Error('讀取記憶的權限已變更');
        const keys=new Set(), prefix=cid+'|msg', size=512;
        let cursor;
        for (;;) {
          check();
          if (!allowed(cid)) throw new Error('讀取記憶的權限已變更');
          const range=W.IDBKeyRange.bound(cursor??prefix+'|',prefix+'}',cursor!=null,true);
          const batch=await tx('readonly',s=>s.getAllKeys(range,size));
          check();
          for (const k of batch) keys.add(k);
          if (keys.size>msg) throw new Error('記憶索引已變更');
          if (batch.length<size) break;
          const next=batch[batch.length-1];
          if (cursor!=null && next<=cursor) throw new Error('無法繼續讀取索引');
          cursor=next;
        }
        if (keys.size!==msg || !allowed(cid)) throw new Error('記憶索引已變更');
        return countMissing(cid,{signal},keys);
      }
    };
  }
  function count(cid) {
    const session=APP;
    return load(cid).then(m=>{
      if (!sameAccount(session)) throw new Error('已切換帳號');
      const mem=m.memories.size, total=m.size;
      return {mem,msg:total-mem,api:m.providers.get(apiConf(cid).sig)||0,total};
    });
  }
  // 還沒建索引的舊訊息有幾則
  function pending(cid,opt={}) { return usingIndex(cid,countMissing(cid,opt)); }
  async function countMissing(cid,opt,keys) {
    const session=APP, rev=revision(cid);
    const check=()=>{
      if (!sameAccount(session) || rev!==revision(cid) || opt.signal?.aborted || (keys && !allowed(cid)))
        throw new Error('已停止讀取舊訊息');
    };
    check();
    const m=keys || await load(cid);
    check();
    let count=0;
    await walkHistory(cid,check,batch=>{
      for (const x of batch) if (!m.has(key(cid,'msg',x.id)) && msgText(x)) count++;
    }, m.size>(m.memories?.size||0) ? m : null);
    return count;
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
        if (building[job.cid] === job) { delete building[job.cid]; trimIndexes(); }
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
    function valid() { return building[cid] === job && sameAccount(job.app); }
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
  async function buildIndex(cid, tell, check, valid) {
    const [m,mems]=await Promise.all([load(cid),activeMems(cid)]);
    check();
    // Drop stale entries only after *all* source pages succeeded. The object
    // identity check also protects messages received while a rebuild yields.
    const absent=new Map(m);
    let done=0;
    const batch=async (type,items)=>{
      check();
      let part=[], started=now();
      for (const x of items) {
        const text=type==='mem'?memText(x):msgText(x);
        if (text) {
          const k=key(cid,type,x.id), old=m.get(k);
          absent.delete(k);
          done++;
          if (!old || old.text!==text || old.h!==h32(text)) {
            part.push(rec(cid,type,x,text));
          } else if (old.at!==x.at || (old.imp||null)!==(x.importance||null) ||
                     (old.conv||null)!==(x.conv||null) || (old.sender||null)!==(x.sender||null)) {
            part.push({...old,at:x.at,imp:x.importance||null,conv:x.conv||null,sender:x.sender||null,lv:dense(old)});
          }
        }
        if (part.length>=96 || now()-started>=6) {
          await putAll(cid,part,valid);
          check();
          part=[];
          await nextTask();
          check();
          started=now();
        }
      }
      await putAll(cid,part,valid);
      check();
      if (items.length) tell('local',done,0);
    };
    await batch('mem',mems);
    await walkHistory(cid,check,items=>batch('msg',items));
    for (const [k,r] of absent) if (m.get(k)!==r) absent.delete(k);
    await delKeys(cid,Array.from(absent.keys()));
    check();
    tell('local',done,done);
    check();
    const conf=apiConf(cid);
    let apiN=0;
    if (conf.ok) {
      const need=[];
      for (const r of m.values()) if (r.as!==conf.sig) need.push(r);
      tell('api',0,need.length);
      apiN=await fillApi(cid,need,(d,t)=>{if (valid()) tell('api',d,t);},valid);
    }
    const c=await count(cid);
    check();
    c.apiNew=apiN||0;
    tell('done',done,done);
    return c;
  }
  function isBuilding(cid) { return !!building[cid]; }

  /* ================= 搜尋 ================= */
  function normDup(s) { return str(s).replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase(); }
  // 純計算：在一堆紀錄裡找和查詢意思相近的（Node 測試也直接用這個）
  // opt: { lq（本機查詢向量）, aq（你的 AI 的查詢向量）, sig, types, exclude, limit, after, before, strict, qtext }
  // strict（聊天時塞進提示用）：門檻高一點、要真的有共同的詞，而且只留跟最相關那條差不多相關的，不相干的不給
  // The public synchronous ranker and cancellable searches use exactly
  // the same scorer, stable ordering, strict cutoff and duplicate rules.
  // Preflight and ranking must apply exactly the same range, source,
  // conversation and exclusion rules before a query can leave the device.
  function eligible(r,opt) {
    if (opt.types ? !opt.types.includes(r.type) : r.type!=='mem' && r.type!=='msg') return false;
    const ex=opt.exclude;
    if (ex && (ex[r.id]||ex[r.k])) return false;
    if (opt.from!=null && Number(r.at)<opt.from || opt.to!=null && Number(r.at)>=opt.to) return false;
    if (r.type==='msg' && ((opt.before && r.at>=opt.before) || (opt.after && r.at<=opt.after) ||
        (opt.conversation && r.conv!==opt.conversation))) return false;
    return true;
  }
  function scorer(opt) {
    return function consider(r,out) {
      if (!eligible(r,opt)) return;
      let value,rel,via;
      if (opt.aq && r.av && r.as===opt.sig && r.av.length===opt.aq.length) {
        value=cos(opt.aq,r.av); rel=(value-TA)/(1-TA); via='api';
      } else {
        value=similarity(opt.lq,r); rel=(value-TL)/(1-TL); via='local';
      }
      if (!(rel>0)) return;
      const verify=!!opt.strict && via==='local' && value<TS;
      if (verify && value<TW) return;
      const boost=r.type==='mem'?1.08+0.03*((r.imp||3)-3):1;
      out.push({r,score:Math.round(value*1000)/1000,rel:rel*boost,via,verify});
    };
  }
  function byScore(a,b) { return b.rel-a.rel; }
  // Bounded sorted runs; consume only as far as needed for distinct hits.
  // Run order is the original insertion order on equal scores.
  function* distinct(runs,opt) {
    const heap=[];
    function better(a,b) {
      const diff=a.rows[a.i].rel-b.rows[b.i].rel;
      return diff>0 || diff===0 && a.order<b.order;
    }
    function sink(i) {
      for (;;) {
        let j=2*i+1;
        if (j>=heap.length) return;
        if (j+1<heap.length && better(heap[j+1],heap[j])) j++;
        if (!better(heap[j],heap[i])) return;
        [heap[i],heap[j]]=[heap[j],heap[i]];
        i=j;
      }
    }
    for (const rows of runs) if (rows.length) heap.push({rows,i:0,order:heap.length});
    for (let i=(heap.length>>1)-1;i>=0;i--) sink(i);
    let cutoff=0, shared;
    const keep=[],seen=new Set(),texts=[],vectors=[];
    let processed=0;
    while (heap.length && keep.length<(opt.limit||5)) {
      const head=heap[0], x=head.rows[head.i++];
      if (x.rel<cutoff) break;
      if (head.i===head.rows.length) {
        const last=heap.pop();
        if (heap.length) heap[0]=last;
      }
      sink(0);
      // Rank first. Only verify borderline text until the result is full.
      // Set the cutoff from the first qualifying hit, never a rejected one.
      if (++processed%32===0) yield;
      if (x.verify) {
        shared??=sharedWith(opt.qtext||'');
        if (!shared(x.r.text)) continue;
      }
      if (!keep.length && opt.strict) cutoff=x.rel*TR;
      const norm=normDup(x.r.text), nd=norm.slice(0,80);
      if (seen.has(nd)) continue;
      if (keep.some((_,i)=>similarity(vectors[i],x.r)>0.9 ||
          (nd.length>=12 && texts[i].includes(nd.slice(0,30))))) continue;
      seen.add(nd);
      vectors.push(dense(x.r));
      texts.push(norm);
      keep.push({r:x.r,score:x.score,rel:x.rel,via:x.via});
    }
    return keep;
  }
  function rankRecs(list,opt) {
    const score=scorer(opt), rows=[];
    list.forEach(r=>score(r,rows));
    const result=distinct([rows.sort(byScore)],opt);
    for(;;) {const step=result.next();if (step.done) return step.value;}
  }
  async function rankIndex(map,opt,active) {
    const score=scorer(opt), runs=[];
    let count=0,rows=[],started=now();
    const finish=()=>{if (rows.length) runs.push(rows.sort(byScore));rows=[];};
    const size=map.size;
    for (const r of map.values()) {
      if (count>=size) break;
      score(r,rows);
      if (rows.length>=768) finish();
      if (++count%64===0 && now()-started>=5) {
        await nextTask();
        if (!active()) return [];
        started=now();
      }
    }
    finish();
    const merged=distinct(runs,opt);
    for (;;) {
      const step=merged.next();
      if (step.done) return step.value;
      if (now()-started>=5) {
        await nextTask();
        if (!active()) return [];
        started=now();
      }
    }
  }
  // Verify the winning sources against live SQLite rows, not just the
  // cached vectors. A read failure is not evidence that a source is gone.
  // One bounded query per type replaces a message + owner read per result.
  function stillThere(cid,hits) {
    if (!APP || !hits.length) return Promise.resolve(hits);
    const {kept,gone}=checkedRows(cid,hits,false);
    return delKeys(cid,gone).then(() => kept);
  }
  function checkedRows(cid,hits,preview) {
    const matches=(r,text)=>!!text && (preview?cut(text,r.limit):text)===r.text;
    const db=APP.db, gone=[], kept=[];
    const keys=ids=>JSON.stringify(ids);
    const indexed=rows=>new Map(rows.map(row=>[String(row.id),row]));
    for (let at=0;at<hits.length;at+=32) {
      const batch=hits.slice(at,at+32), messages=[], memories=[];
      for (const {r} of batch) (r.type==='msg'?messages:memories).push(r.id);
      const msg=messages.length && indexed(db.all(`SELECT src.id,src.sender,src.content,src.kind,
          src.meta,src.conversation_id,c.type,c.members
        FROM messages src JOIN conversations c ON c.id=src.conversation_id
        LEFT JOIN turns t ON t.id=src.turn_id
        WHERE src.id IN (SELECT value FROM json_each(?)) AND src.deleted_at IS NULL
        AND (src.turn_id IS NULL OR src.variant=t.active_variant)
        AND NOT (${db.hiddenSourceMeta||'0'})`,keys(messages)));
      const mem=memories.length && indexed(db.all(`SELECT id,kind,content,state FROM memories
        WHERE id IN (SELECT value FROM json_each(?)) AND character_id=? AND retracted_at IS NULL
        AND superseded_by IS NULL AND (state IS NULL OR state!='待你同意')${db.memorySourceFilter||''}`,
        keys(memories),cid));
      const ownership=new Map();
      for (const h of batch) {
        const r=h.r, isMessage=r.type==='msg', row=(isMessage?msg:mem).get(String(r.id));
        if (isMessage && row && !ownership.has(row.conversation_id))
          ownership.set(row.conversation_id,ownersOf(row).includes(cid));
        const valid=row && (isMessage ?
          row.conversation_id===r.conv && ownership.get(r.conv) && row.sender===r.sender &&
          (row.sender==='user' || row.sender===cid) && matches(r,msgText(row)) &&
          (!preview || !db.inactiveSourceFor?.(cid,r.id)) :
          !isDream(row.kind) && matches(r,memText(row)));
        if (valid) kept.push(h);
        else gone.push(r.k);
      }
    }
    return {kept,gone};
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
  function search(cid,q,opt) { return find(cid,q,opt); }
  function find(cid,q,opt,known,canRead=recallPermission(cid)) {
    opt = opt || {}; cid = String(cid || ''); q = str(q).trim().slice(0, 500);
    const app=APP, rev=revision(cid), gen=embeddingGeneration;
    const active=()=>sameAccount(app) && !opt.signal?.aborted && rev===revision(cid) && !HOLD[cid] && canRead();
    if (!cid || !q || !active()) return Promise.resolve([]);
    // Memory Bridge has fetched the authorized records already. Do not start
    // any background sync or send its query to an embedding service.
    const ready = opt.localOnly ? load(cid) :
      syncRecords(cid,false,known,canRead).catch(function () {}).then(()=>active()?load(cid):null);
    return usingIndex(cid,ready.then(async function (m) {
      if (!m?.size || !active()) return [];
      const conf=opt.localOnly || gen!==embeddingGeneration ? {ok:false}:apiConf(cid);
      let permitted;
      if (conf.ok && m.providers.has(conf.sig)) {
        const text=secretOk(opt.recent?q+'\n'+str(opt.recent).slice(-300):q);
        if (text) {
          let n=0,started=now(),matched=false;
          const size=m.size;
          for (const r of m.values()) {
            if (n>=size) break;
            if (eligible(r,opt)) {
              matched=true;
              if (r.as===conf.sig && r.av?.length) {permitted=text;break;}
            }
            if (++n%128===0 && now()-started>=5) {
              await nextTask();
              if (!active()) return [];
              started=now();
            }
          }
          if (!matched) return [];
          if (permitted && n>=128 && !sameProvider(cid,conf,gen)) permitted=null;
        }
      }
      const lq=mix(q,opt.recent?str(opt.recent).slice(-400):'');
      const remote=permitted?queryApi(cid,conf,permitted,opt.timeout||2500,opt.signal).catch(()=>null):Promise.resolve(null);
      return remote.then(async aq=>{
        if (!active()) return [];
        if (aq && !sameProvider(cid,conf,gen)) aq=null;
        const hits=await rankIndex(m,{...opt,lq,aq,sig:conf.sig,limit:(opt.limit||5)+3,qtext:q},active);
        if (!active()) return [];
        return stillThere(cid,hits.filter(h=>m.get(h.r.k)===h.r));
      }).then(function (hits) {
        if (!active()) return [];
        return hits.slice(0, opt.limit || 5).map(function (h) { var r = h.r; return { type: r.type, id: r.id, text: r.text, at: r.at, conv: r.conv, sender: r.sender, score: h.score, via: h.via }; });
      });
    }));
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
  function line(h, cid, used, seal, before, related) {
    if (h.type === 'mem') return '- ' + when(h.at) + ' 記得：' + cut(h.text, 110);
    if (used && used[h.id] || APP?.db?.inactiveSourceFor?.(cid,h.id)) return '';
    var who = function (s) { return s === 'user' ? '對方說' : '你說'; };
    var nb = neighbor(h, cid, seal, before), a = who(h.sender) + '「' + cut(h.text, 70) + '」';
    if (nb && (used?.[nb.id] || APP?.db?.inactiveSourceFor?.(cid,nb.id))) nb=null;
    if (nb) a = h.sender === 'user' ? a + '，你回「' + cut(nb.text, 50) + '」' : '對方說「' + cut(nb.text, 50) + '」，' + a;
    if (used) { used[h.id] = 1; if (nb) used[nb.id] = 1; }
    if (nb && related) related.push({r:{id:nb.id,type:'msg',sender:nb.sender,conv:h.conv,text:cut(nb.text,50),limit:50}});
    return '- ' + when(h.at) + (grpConv(h.conv) ? ' 在群聊裡聊過：' : ' 聊過：') + a;
  }
  // 最近一次聊天時想起了什麼（記憶館顯示給你看，只放在記憶體裡）
  var LAST = Object.create(null);
  function invalidateNote(cid, ids) {
    var note = LAST[cid];
    if (note && ids.some(function (id) { return note.sources.indexOf(String(id)) >= 0; })) delete LAST[cid];
  }
  // A preview or queued prompt can outlive the search that produced it.
  // Keep only the excerpts already displayed (at most three pairs), and
  // recheck those rows, never the entire character, after a relevant edit.
  const noteProofs=new WeakMap();
  function proofRevision() {
    const raw=stableDatabase();
    return raw && Number.isSafeInteger(raw.asrRevision) && Number.isSafeInteger(raw.listRevision)
      ? {db:identity(raw),memory:raw.asrRevision,list:raw.listRevision} : null;
  }
  function quoted(cid,note) {
    const proof=noteProofs.get(note);
    if (!proof) return true;
    try {
      const next=proofRevision();
      if (samePass(next,proof.rev)) return true;
      const check=checkedRows(cid,proof.refs,true);
      if (check.gone.length) return false;
      if (proof.room) {
        const room=q1("SELECT type,members,settings FROM conversations WHERE id=?",proof.room);
        if (room?.type!=='direct' || !ownersOf(room).includes(cid) ||
            (Number(jp(room.settings,null)?.sealAt)||0)!==proof.seal) return false;
      }
      proof.rev=next;
      return true;
    } catch { return false; }
  }
  function lastNote(cid) {
    const note=LAST[cid];
    if (!note) return null;
    if (sameAccount(APP) && allowed(cid) && !HOLD[cid] && quoted(cid,note)) return note;
    delete LAST[cid];
    return null;
  }
  // 頁內後端在組系統提示時呼叫：note(app, 角色, 對話, 最近的訊息)
  // 回傳要接在系統提示後面的一段文字（沒有就回空字串）。整段最多 2.8 秒，超過就算了，不拖慢回覆。
  // The local SQL store is authoritative. Before opening a cold vector
  // index, prove that neither allowed source type can have a match. Use
  // the same strict time boundary as eligible(), without narrowing by
  // soft deletes, seals or visibility here. Never cache a negative hit.
  function emptyRecall(cid,conversation,oldest) {
    if (CACHE[cid] || !conversation || !Number.isSafeInteger(oldest) || oldest<=0 || !stableDatabase()) return false;
    return q1(`SELECT NOT EXISTS(SELECT 1 FROM memories WHERE character_id=?)
      AND NOT EXISTS(SELECT 1 FROM messages WHERE conversation_id=? AND created_at<?)
      AS empty_recall`,cid,conversation,oldest)?.empty_recall===1;
  }
  function note(app, ch, conv, hist, opt) {
    opt = opt || {};
    try {
      attach(app);
      var cid = ch && ch.id ? String(ch.id) : '';
      const canRead=recallPermission(cid);
      if (!cid || !conv || conv.type !== 'direct' || !canRead() || HOLD[cid]) return Promise.resolve('');
      const seal=Number(conv.settings?.sealAt)||0, rev=revision(cid);
      const controller=typeof AbortController==='function' ? new AbortController() : null;
      hist = Array.isArray(hist) ? hist : [];
      var last = null;
      for (var i = hist.length - 1; i >= 0; i--) if (hist[i] && hist[i].sender === 'user' && msgText(hist[i])) { last = hist[i]; break; }
      if (!last) return Promise.resolve('');
      var recent = hist.slice(-6).filter(function (m) { return m !== last; }).map(function (m) { return msgText(m) || ''; }).join(' ');
      var ex = Object.create(null); hist.forEach(function (m) { if (m && m.id) ex[m.id] = 1; });
      // 「跟這句無關」只暫停自動想起。先排除這些項目再排名、判斷是否需要向量請求，
      // 不改使用者手動搜尋，也不從索引刪除原始記憶。
      const cool = app.db.getSetting?.('mem:cool:' + cid, null);
      if (cool && typeof cool === 'object' && !Array.isArray(cool)) {
        const at = app.now?.().getTime() ?? now();
        for (const id of Object.keys(cool)) if (cool[id] > at) ex[id] = 1;
      }
      var oldest = hist.reduce(function (a, m) { var t = Number(m && m.createdAt) || 0; return t && (!a || t < a) ? t : a; }, 0);
      var seenTxt = normDup(hist.map(function (m) { return str(m && m.content); }).join(''));
      // 原本的關鍵字想起（ywMind.rank，系統提示裡「記憶」那段）多半已經挑到的，這裡就不重複塞
      const proofStart=proofRevision();
      let known, kwP=Promise.resolve();
      var M = W && W.ywMind;
      if (opt.perTurn && M && M.rank) {
        var kq = hist.filter(function (m) { return m && m.sender === 'user' && m.kind !== 'image'; }).slice(-3).map(function (m) { return str(m.content); }).join(' ');
        kwP=activeMems(cid).then(function (mems) {
          known=mems;
          try { (M.rank(mems.map(function (x) { return { id: x.id, content: x.content, state: x.state, importance: x.importance, createdAt: x.at, kind: x.kind }; }), kq, { limit: opt.perTurn }) || []).forEach(function (x) { if (x && x.id) ex[x.id] = 1; }); } catch (e) { /* 略過 */ }
        });
      }
      var timer, expired = false;
      var work = kwP.then(function () {
        if (!sameAccount(app) || expired || revision(cid)!==rev) return [];
        // Continue through the normal receipt, validation and selection
        // path so a previous answer's evidence never survives a blank turn.
        if (emptyRecall(cid,conv.id,oldest)) return [];
        return find(cid, msgText(last), { recent: recent, limit: 5, exclude: ex, before: oldest || undefined, after:seal, conversation:conv.id, signal:controller?.signal, timeout: 2200, strict: true },known,canRead);
      }).then(function (hits) {
        // 已經在最近對話裡出現過的就不再塞
        hits = hits.filter(function (h) {
          var nd = normDup(h.text).slice(0, 24);
          return !(nd && seenTxt.indexOf(nd) >= 0);
        });
        const evidence=[], refs=[], budget=opt.chars||460;
        let used=0, done=Object.create(null);
        for (const h of hits) {
          if (evidence.length>=3) break;
          const trial=Object.assign(Object.create(null),done);
          const related=[];
          const value=line(h,cid,trial,seal,oldest,related);
          if (!value || used + value.length > budget) continue;
          done=trial; done[h.id]=1;
          evidence.push({line:value,id:h.id,type:h.type});
          const limit=h.type==='mem'?110:70;
          refs.push({r:{id:h.id,type:h.type,conv:h.conv,sender:h.sender,text:cut(h.text,limit),limit}},...related);
          used+=value.length;
        }
        if (!sameAccount(app) || revision(cid)!==rev || !canRead() || HOLD[cid] || expired) return '';
        done[last.id] = 1;
        const snapshot = LAST[cid] = {at:now(),query:msgText(last),lines:evidence.map(x=>x.line),sources:Object.keys(done)};
        if (refs.length) noteProofs.set(snapshot,{refs,rev:proofStart,seal,
          room:refs.some(x=>x.r.type==='msg')?conv.id:null});
        const valid=()=>sameAccount(app) && snapshot===LAST[cid] && revision(cid)===rev &&
          canRead() && !HOLD[cid] && !expired && (Number(conv.settings?.sealAt)||0)===seal && quoted(cid,snapshot);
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
    attach: attach, prepare, note: note, changed:changed, forget: forget, forgetMemories: forgetMemories, forgetHistory: forgetHistory, clear: clear,
    enabled: enabled, setEnabled: setEnabled, allowed: allowed, cfg: cfg, setCfg: setCfg, source: source, policyStatus,
    count: count, overview, pending: pending, rebuild: rebuild, cancel: cancelBuild, building: isBuilding, search: search, sync: syncMem, lastNote: lastNote, prune: prune,
    embedLocal: embedLocal, cos: cos, mix: mix, feats: feats, rankRecs: rankRecs, shares: shares,
    _app: function () { return APP; }
  };
  if (typeof module === 'object' && module.exports) module.exports = api2;
  // World Studio workers have no application or storage handle.
  if (!W && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
    self.YWVecMem = Object.freeze({embedLocal,cos,shares});
  if (W) {
    W.YWVecMem = api2;
    W.addEventListener?.('storage',event=>{
      if (event.key===LSK || event.key===null) resetEmbeddings();
      if (event.key===ONK || event.key===null) {
        const active=new Set([...Object.keys(LAST),...Object.keys(building),...Object.keys(queue),...Object.keys(syncing)]);
        for (const job of embeddingJobs) active.add(job.cid);
        if (standby) active.add(standby.cid);
        for (const cid of active) if (!enabled(cid)) pauseRecall(cid);
      }
    });
    // index.app.js 可能比這支早開機：它會把後端物件留在 YWVecMemApp
    try { if (W.YWVecMemApp) attach(W.YWVecMemApp); } catch (e) { /* 略過 */ }
  }
})(typeof window !== 'undefined' ? window : null);
