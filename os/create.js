/* 角色創建（WARMTH OS）
   - 入口：快速創建（四步、約 1–3 分鐘，AI 幫忙補完）／詳細創建（角色工作室，十四個分節）／匯入已有角色（JSON、角色卡 PNG、文字設定）
     ＋ 我的草稿・角色模板・創建紀錄。從開場進到手機時會先跳出這個入口（可以選「不再自動顯示」）
   - 每一步都有「AI 幫我寫」「隨機」「稍後設定」；AI 給的內容先列出來，勾選了才會填進去，不會蓋掉你自己寫的
   - 填到一半自動存成草稿（localStorage「warmth.create.drafts」），快速和詳細隨時切換，內容都留著
   - 建立：POST /api/characters（名字、頭像、人設、說話方式、作息、身邊的人、養成模式、主動訊息…），
     多出來的細節（MBTI、多維人格、對話範例、世界觀、社交帳號、核心規則…）整理成文字放進 systemExtra，角色聊天時會照著演
   - 建好之後可以直接打開跟 TA 的聊天室 */
(function () {
  'use strict';
  var W = window.WOS || null;
  function $(q, r) { return (r || document).querySelector(q); }
  function $$(q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); }
  var root = $('#crroot'), main = $('#main'), bar = $('#bar'), foot = $('#foot'), sheet = $('#sheet'), toastEl = $('#toast');
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function chars(t) { return Array.from(String(t || '')); }
  function clip(t, n) { var c = chars(t); return c.length > n ? c.slice(0, n).join('') : c.join(''); }
  var REDUCE = false; try { REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { REDUCE = false; }

  // ---------- 圖示 ----------
  var IC = {
    back: 'M15 6l-6 6 6 6', close: 'M6 6l12 12M18 6L6 18', spark: 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
    dice: 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01', next: 'M9 6l6 6-6 6', plus: 'M12 5v14M5 12h14', trash: 'M5 7h14M10 11v6M14 11v6M7 7l1 12h8l1-12M9 7V4h6v3',
    img: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8M17 3v4M15 5h4', quick: 'M13 3L5 13.5h6L10 21l8-10.5h-6z',
    adv: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4', imp: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
    play: 'M8 5.5v13l10-6.5z', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', home: 'M4 11.2 12 4.8l8 6.4V20H4z', file: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12.5h6M9 16h6',
    paste: 'M9 4h6v3H9zM7 5.5H5.5v15h13v-15H17M9 11.5h6M9 15h4',
    bot: 'M9 3.5h6M12 3.5V6.5M5.5 7.5h13v10h-13zM9.5 11.5h.01M14.5 11.5h.01M9.5 14.5h5M3 11v3M21 11v3',
    who: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c.6-3.6 3.2-5.5 6.5-5.5 1.4 0 2.6.3 3.6.9M18 14v6M15 17h6',
    up: 'M12 15V4.5M7.5 9 12 4.5 16.5 9M5 19.5h14',
    book: 'M4 5.5c3-1 5.5-1 8 .8 2.5-1.8 5-1.8 8-.8v13c-3-1-5.5-1-8 .8-2.5-1.8-5-1.8-8-.8zM12 6.3v13.5',
    whale: 'M3.5 13c0-4 3.6-7 8.3-7 3.6 0 6.2 1.7 7.4 4.2l2.3-1.7-.6 3.4 1.6 2.6-2.9-.6C18.6 17 15.6 19 11.6 19 7 19 3.5 16.6 3.5 13zM8.5 11.5h.01'
  };
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  // ---------- 資料表 ----------
  var TAGS = ['溫柔', '清冷', '傲嬌', '活潑', '天然呆', '毒舌', '腹黑', '陰鬱', '神秘', '理性', '內向', '幽默', '慵懶', '認真', '優雅', '叛逆', '天真', '沉穩', '黏人', '直球'];
  var GENDERS = ['未設定', '男', '女', '非二元', '其他'];
  var RELS = [
    { k: 'stranger', n: '初次見面', s: '剛認識，從陌生慢慢變熟', start: 'stranger', text: '剛認識的人' },
    { k: 'friend', n: '普通朋友', s: '已經是朋友，聊天很自在', start: 'acquaintance', text: '普通朋友' },
    { k: 'mate', n: '同學／同事', s: '每天都會碰面的那種熟', start: 'acquaintance', text: '同學／同事' },
    { k: 'partner', n: '冒險搭檔', s: '一起做事、互相信任', start: 'acquaintance', text: '一起冒險的搭檔' },
    { k: 'childhood', n: '青梅竹馬', s: '從小一起長大', start: 'childhood', text: '從小一起長大的青梅竹馬' },
    // start 留空：後端照「關係」那句話判斷起點（死黨、知己算摯友，兄弟姐妹算家人，戀人算交往中）
    { k: 'bestie', n: '死黨', s: '什麼都能聊、互損也互挺', start: '', text: '死黨，什麼都能聊、互損也互挺的摯友' },
    { k: 'soulmate', n: '知己', s: '最懂彼此、不用解釋', start: '', text: '知己，最懂彼此的摯友' },
    { k: 'sibling', n: '兄弟姐妹', s: '家人，一起長大', start: '', text: '兄弟姐妹（家人）' },
    // 親情線：建立時帶 familyLock，引擎從此只走親情（關係階段、提示詞、示範回覆都是家人版），建立之後不能改回戀愛
    { k: 'family', n: '家人／孩子', s: '永遠是親情，不會變成戀愛', start: '', text: '家人：TA 是你的孩子', family: true },
    { k: 'crush', n: '戀人未滿', s: '有點曖昧（角色要滿 18 歲）', start: 'acquaintance', text: '有點曖昧、戀人未滿', romance: true },
    { k: 'lover', n: '戀人', s: '正在交往（角色要滿 18 歲）', start: '', text: '戀人，正在交往', romance: true },
    { k: 'custom', n: '自訂故事關係', s: '自己寫你們是什麼關係', start: 'acquaintance', text: '' }
  ];
  // 依戀類型：TA 怎麼靠近人、怎麼面對不安（寫進角色設定，影響相處方式；只是創作參數，不是心理診斷）
  var ATTACH = [
    { k: 'secure', n: '安全型', s: '情緒比較穩定，能自在地靠近人，也保有自己的空間' },
    { k: 'anxious', n: '焦慮型', s: '容易沒有安全感，渴望被高度關注、一再確認' },
    { k: 'avoidant', n: '逃避型', s: '傾向保持距離、把情緒收起來，比較少依賴別人' },
    { k: 'disorganized', n: '混亂型', s: '既渴望靠近又容易不安，相處起來比較反覆' },
    { k: '', n: '不設定', s: '讓 AI 照角色的性格自己發揮' }
  ];
  var REL = {}; RELS.forEach(function (r) { REL[r.k] = r; });
  var STYLES = ['自然日常', '溫柔細膩', '冷淡簡短', '活潑多話', '毒舌吐槽', '文藝詩意', '古風雅致', '元氣中二', '撒嬌黏人', '沉穩可靠'];
  var VOICES = [
    { k: 'cool', n: '清冷青年音', rate: 0.96, pitch: 0.92 }, { k: 'soft', n: '溫柔低音', rate: 0.9, pitch: 0.8 }, { k: 'bright', n: '元氣少年音', rate: 1.08, pitch: 1.12 },
    { k: 'sweet', n: '甜美少女音', rate: 1.04, pitch: 1.28 }, { k: 'calm', n: '沉穩大叔音', rate: 0.9, pitch: 0.7 }, { k: 'clear', n: '中性清亮', rate: 1, pitch: 1.05 }
  ];
  var THEMES = [
    { k: 'night', n: '深藍夜雨', bg: 'linear-gradient(135deg,#1C2852,#34477F 55%,#5868A6)', ink: '#F4F6FF', bar: 'rgba(255,255,255,.14)' },
    { k: 'cream', n: '奶油手帳', bg: 'linear-gradient(135deg,#EADDC9,#CDB99F 60%,#F4EAD9)', ink: '#2A2218', bar: 'rgba(255,255,255,.4)' },
    { k: 'pink', n: '粉色夢境', bg: 'linear-gradient(135deg,#C79BC8,#E5B6D4 50%,#A190D8)', ink: '#2A1730', bar: 'rgba(255,255,255,.32)' },
    { k: 'rose', n: '薔薇標本', bg: 'linear-gradient(135deg,#371C2B,#693147 60%,#291521)', ink: '#FFE9F0', bar: 'rgba(255,255,255,.12)' },
    { k: 'mint', n: '薄荷日記', bg: 'linear-gradient(135deg,#A5D3C2,#D9EEE5 55%,#8EBEAF)', ink: '#14302A', bar: 'rgba(255,255,255,.4)' },
    { k: 'irid', n: '虹彩玻璃', bg: 'linear-gradient(135deg,#9DB3F0,#D9B5E8 50%,#A5DFE0)', ink: '#1C1F3A', bar: 'rgba(255,255,255,.36)' }
  ];
  var THEME = {}; THEMES.forEach(function (t) { THEME[t.k] = t; });
  var MBTI = ['', 'INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
  var WORLDS = [['modern', '現代都市'], ['campus', '校園'], ['fantasy', '奇幻魔法'], ['xianxia', '東方仙俠'], ['cyber', '賽博朋克'], ['apoc', '末日科幻'], ['alt', '架空歷史'], ['neon', '新霓市（餘溫的城市）'], ['custom', '完全自訂']];
  var SPECIES = ['人類', '精靈', '獸人', '仿生人', '天使', '吸血鬼', '自訂'];
  var DIMS = [['ext', '外向程度', '內向', '外向'], ['emo', '情感表達', '含蓄', '直接'], ['rat', '理性程度', '感性', '理性'], ['stab', '情緒穩定', '敏感', '平穩'], ['soc', '社交主動', '被動', '主動'], ['hum', '幽默程度', '嚴肅', '幽默'], ['ord', '生活秩序', '隨性', '規律'], ['cur', '好奇程度', '保守', '好奇']];
  var MOODS = [['joy', '愉悅', '#8FD9B6'], ['calm', '平靜', '#8FB8FF'], ['curious', '好奇', '#C2B0FF'], ['tired', '疲倦', '#A9B3CC'], ['stress', '壓力', '#E6C29A'], ['sad', '難過', '#8C9FD6'], ['angry', '生氣', '#E8A0A8']];
  // ---------- 多維人格、平常的情緒接進引擎（2026-12-17） ----------
  // 存成角色資料 data.dims（八項 0–100）、data.emotionBase（七格 0–100）；後端 index.app.js 的 ywEmoBaseOf／ywVolOf／ywDimBias 照它們算：
  //   平常的情緒 → 心情平靜下來時回到的那一點；情緒穩定 → 心情起伏多大、多快平復；多維人格 → TA 空閒時比較常做什麼。
  // 草稿的 dimsReal／moodReal＝1：存的時候寫這兩個欄位。新角色一律是 1；改版前建的角色（沒有這兩個欄位）在角色設定裡是 0，
  //   要動過一格或按「照這組數字」才變 1，只改別的不會多寫欄位，TA 的行為一點都不變。
  // 下面的權重和範圍只給預覽用，跟後端的 ywEmoW／ywDimAct 一樣（兩邊要一起改；tools/check/emotion-base.test.mjs 會比對）。
  var EMO_DEF = { joy: 65, calm: 70, curious: 55, tired: 30, stress: 20, sad: 12, angry: 5 };   // ＝表單預設；照預設存＝心情底色跟改版前一樣
  var EMO_W = { v: { joy: 0.5, calm: 0.3, sad: -0.5, stress: -0.3, angry: -0.3 }, a: { curious: 0.5, stress: 0.4, angry: 0.3, joy: 0.2, tired: -0.5, calm: -0.3 }, k: 0.004, vLo: -0.15, vHi: 0.15, aLo: -0.1, aHi: 0.15 };
  var DIM_DEF = { ext: 50, emo: 50, rat: 50, stab: 55, soc: 50, hum: 50, ord: 50, cur: 60 };   // ＝表單預設；照預設存＝空閒時不加權、起伏不變（跟改版前一樣）
  var DIM_ACT = { go_out: { ext: 0.6, soc: 0.6 }, walk: { ext: 0.3, cur: 0.2 }, reflect: { ext: -0.5, stab: -0.4, rat: 0.2 }, browse: { cur: 0.7 }, study: { cur: 0.4, ord: 0.4, rat: 0.3 }, create: { emo: 0.4, rat: -0.4, cur: 0.2 }, chores: { ord: 0.8 }, watch_show: { hum: 0.5, ord: -0.3 }, rest: { ext: -0.3 } };
  var ACT_NAME = { go_out: '出門走走', walk: '散步', reflect: '發呆想事情', browse: '隨手逛逛', study: '看書學東西', create: '做點東西', chores: '整理家裡', watch_show: '看劇', rest: '休息' };   // ＝後端 tuning 的 label
  /** 0–100 的整數；讀不懂回 undefined */
  function num100(v) { var n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && isFinite(n) ? clamp(Math.round(n), 0, 100) : undefined; }
  /** 物件裡認得的格子 → { k: 0–100 }；一格都沒有回 null */
  function pick100(x, keys) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
    var o = {}, n = 0;
    keys.forEach(function (k) { var v = num100(x[k]); if (v !== undefined) { o[k] = v; n++; } });
    return n ? o : null;
  }
  var DIM_KEYS = DIMS.map(function (x) { return x[0]; }), MOOD_KEYS = MOODS.map(function (x) { return x[0]; });
  /** 表單 → 要存的 data.dims／data.emotionBase（每一格都有、都是 0–100 的整數；壞掉的格子用預設） */
  function dimsOf(d) { var b = blank().dims, x = pick100(d && d.dims, DIM_KEYS) || {}; var o = {}; DIM_KEYS.forEach(function (k) { o[k] = x[k] !== undefined ? x[k] : b[k]; }); return o; }
  function moodOf(d) { var x = pick100(d && d.mood, MOOD_KEYS) || {}; var o = {}; MOOD_KEYS.forEach(function (k) { o[k] = x[k] !== undefined ? x[k] : EMO_DEF[k]; }); return o; }
  /** 改版前寫進補充設定的那一行「多維人格（0–100…）：外向程度 30（內向↔外向）、…」→ { ext: 30, … }；讀不到回 null（原文不動） */
  function dimsFromText(text) {
    var m = String(text == null ? '' : text).match(/(?:^|\n)多維人格（[^\n]*/);
    if (!m) return null;
    var o = {}, n = 0;
    DIMS.forEach(function (x) { var q = m[0].match(new RegExp(x[1] + ' (\\d+)（')); if (q) { o[x[0]] = clamp(+q[1], 0, 100); n++; } });
    return n ? o : null;
  }
  /** 同上：「平常的情緒（0–100）：愉悅 65、平靜 70、…」→ { joy: 65, … } */
  function moodFromText(text) {
    var m = String(text == null ? '' : text).match(/(?:^|\n)平常的情緒（[^\n]*/);
    if (!m) return null;
    var o = {}, n = 0;
    MOODS.forEach(function (x) { var q = m[0].match(new RegExp(x[1] + ' (\\d+)')); if (q) { o[x[0]] = clamp(+q[1], 0, 100); n++; } });
    return n ? o : null;
  }
  /** 照這組情緒，平常的心情（v＝愉快度、a＝精神，跟一般比差多少）；raw 是還沒限制範圍的值 */
  function emoShift(mood) {
    var b = moodOf({ mood: mood }), sum = function (w) { return Object.keys(w).reduce(function (s, k) { return s + w[k] * (b[k] - EMO_DEF[k]); }, 0) * EMO_W.k; };
    var rv = sum(EMO_W.v), ra = sum(EMO_W.a);
    return { v: clamp(rv, EMO_W.vLo, EMO_W.vHi), a: clamp(ra, EMO_W.aLo, EMO_W.aHi), rv: rv, ra: ra };
  }
  /** 照這組人格，空閒時每件事加減多少（跟需求同一個單位，±12） */
  function dimBias(dims) {
    var dm = dimsOf({ dims: dims }), o = {};
    Object.keys(DIM_ACT).forEach(function (k) { var w = DIM_ACT[k], s = 0; Object.keys(w).forEach(function (x) { s += w[x] * ((dm[x] - DIM_DEF[x]) / 50); }); o[k] = clamp(s * 10, -12, 12); });
    return o;
  }
  // TA 自己會做的事（2026-12-17 接到真的後端；說明寫的就是後端真的會做／不做的事）。
  // 名字（第二格）會寫進提示詞「自己會做的事：…」，角色設定（create-edit.js）也照名字讀舊資料，不要改名字。
  // 存的欄位（toPayload）：calls → data.proactiveCallOff（跟「誰可以主動找你」的「允許來電」同一個）；share／music／moments／diary／world → data.autoOff.<k>＝true（只存關掉的）；
  //   shopping 後端沒有對應的行為，只寫進提示詞（畫面上獨立一張卡、照實說只影響聊天）。預設值＝新角色不動時後端本來就會做的事（全部開，shopping 關）；只有「主動打電話」新角色預設關（擁有者 2026-12-17 決定：建角時寫 data.proactiveCallOff = true，要打電話就自己打開；舊角色、角色設定讀回都照資料，不變）。
  var AUTO = [['share', '主動分享生活', '主動找你時，會聊今天的小事、正在做什麼、昨晚的夢'], ['music', '推薦音樂', '聊天時會直接傳歌給你'], ['moments', '發布朋友圈', '自己發動態'], ['diary', '寫日記', '每晚寫一篇，在 TA 的手機裡看得到'], ['calls', '主動打電話', '偶爾直接打給你'], ['world', '參與世界事件', '主動找你時，會聊新霓市的新聞'], ['shopping', '模擬購物與外出', '逛街、吃東西、旅行']];
  var AUTO_REAL = ['share', 'music', 'moments', 'diary', 'world'];   // 存在 data.autoOff 的那幾項
  // 提示詞裡「免打擾」那一句；舊版寫的是固定的 22:00 到 08:00（實際一直是跟著你的作息），角色設定兩種都讀得懂
  var DND_TXT = '；對方睡覺的時間不主動打擾', DND_OLD = '；22:00 到 08:00 不主動打擾對方';
  var CP_MAX = 100; // 口頭禪最多幾個（表單、存檔、匯入共用）
  // 欄位上限（表單、存檔、匯入、角色設定共用；後端 index.app.js 的 BS 也照這些數字收）
  var TAG_MAX = 10, DEEP_LEN = 2000, BG_LEN = 3000, TL_LEN = 1000, WORLD_LEN = 3000, SECRET_MAX = 10, SECRET_LEN = 600;
  // 主動訊息：每天超過 4 次（高頻率）是會員功能。等級從官方後端問（YWOfficial.quota）；沒接官方後端、還沒登入或問不到就不擋
  var FREE_PRO_MAX = 4, HIGH_CAP = 8, TIER_RANK = { free: 0, lite: 1, plus: 2, twilight: 3, premium: 4, pro: 5, infinity: 6 };
  var SECS = [['basic', '基本資料', 'IDENTITY'], ['look', '外貌形象', 'APPEARANCE'], ['persona', '人格特質', 'PERSONALITY'], ['life', '人生背景', 'BACKGROUND'], ['speech', '說話風格', 'SPEECH'], ['voice', '語音設定', 'VOICE'], ['rel', '人際關係', 'RELATIONSHIPS'], ['habit', '生活習慣', 'LIFESTYLE'], ['emo', '情緒系統', 'EMOTION'], ['mem', '長期記憶', 'MEMORY'], ['auto', '自主行為', 'AUTONOMY'], ['social', '社交帳號', 'ANGEL.NET'], ['world', '世界觀', 'WORLD'], ['ooc', '防 OOC', 'CORE RULES']];
  var STEPS = [['認識角色', 'STEP 01 · MEET', '頭像、名字、性格，還有你們的關係'], ['角色表現', 'STEP 02 · EXPRESSION', 'TA 是怎樣的人、怎麼說話、什麼聲音'], ['網路身份', 'STEP 03 · SOCIAL', 'TA 在 ANGEL.NET 的帳號與朋友圈'], ['最終預覽', 'STEP 04 · PREVIEW', '看看 TA，確認之後就住進你的手機']];
  var ACC_TYPES = ['日常主帳', '私人小帳', '匿名帳', '創作帳', '攝影帳', '音樂帳', '遊戲帳', '寵物帳', '工作帳', '自訂'];
  // 隨機用的素材
  var R = {
    names: ['朝霧 凜', '白川 夜', '沈硯', '江嶼', '林晚星', '蘇念', '陸知遙', '許清和', '溫言', '季白', '夏棲', '程以安', '葉知秋', '宋聽雪', '秦朗', '黎夏', '顧遲', '唐靜', '周予安', '安瀾'],
    jobs: ['自由插畫師', '咖啡店店長', '大學助教', '獨立音樂人', '夜班護理師', '甜點師', '攝影師', '書店老闆', '遊戲企劃', '花藝師', '獸醫', '調香師', '建築師', '電台 DJ', '古董修復師', '舞台劇演員'],
    intros: ['話不多，但會記得你說過的每一件小事。工作的時候很專注，休息時喜歡一個人散步。', '看起來冷淡，其實很容易心軟；嘴上說「隨便」，最後總是幫你把事情做好。', '笑點很低，會在你難過的時候傳一堆奇怪的貓咪照片給你。', '生活很規律，咖啡一定要喝熱的；有點完美主義，熬夜趕稿時會變得很黏人。', '總是在下雨天出門散步，口袋裡常常有一顆糖，說是給「需要的人」的。'],
    likes: ['雨天', '黑咖啡', '老電影', '貓', '深夜電台', '底片相機', '甜點', '爵士樂', '散步', '畫畫', '遊戲', '植物', '星空', '舊書店', '海邊', '烘焙'],
    phrases: ['嗯……', '真拿你沒辦法', '我在', '欸你聽我說', '好啦好啦', '才不是', '慢慢來', '你吃飯了沒'],
    sigs: ['把日常收藏在無人知曉的地方。', '今天也有好好生活。', '雨停之前，先不要走。', '慢慢來，比較快。', '在想你，不過只有一點點。']
  };
  var NAME_STYLES = [
    ['日系清冷', [['凪。', 'nagi_404'], ['水無瀬。', 'minase.iro'], ['雨音収集室', 'amane.archive'], ['眠川。', 'nemukawa_']]],
    ['地雷系', [['眠れない兎', 'nemu_rabbit'], ['夜更かし症候群', 'yofukashi.exe'], ['ゆめかわ注意報', 'yumekawa.alert']]],
    ['文藝日常', [['未寄出的信', 'unsent.letter'], ['第27格底片', 'frame.027'], ['03:17 AM', 'radio0317']]],
    ['可愛甜美', [['奶油小熊', 'cream_bear'], ['草莓奶油兔', 'berry.bunny'], ['午睡小熊', 'sleepy.bear']]],
    ['賽博科技', [['NULL.exe', 'null_0x00'], ['NULL SIGNAL', 'null.signal'], ['Unit_07', 'unit.07']]],
    ['神秘陰鬱', [['無人觀測中', 'unknown.room'], ['黑薔薇標本', 'noir.rose'], ['無名觀測者', 'observer.null']]],
    ['古風', [['聽雪', 'tingxue'], ['聽雪眠', 'snowletter'], ['青燈夜雨', 'qingdeng.rain']]],
    ['藝術創作者', [['青色標本室', 'blue.archive'], ['青色製作室', 'blueatelier'], ['朝霧插畫工作室', 'asagiri.studio']]],
    ['虛擬偶像', [['LUMINA', 'lumina_official'], ['LUMIEL', 'lumiel_official'], ['Angel Error', 'angel.error']]],
    ['極簡風格', [['Rei', 'rei.00'], ['凪', 'nagi_'], ['mint.wav', 'mint.wav']]]
  ];
  var TEMPLATES = [
    { n: '朝霧 凜', s: '清冷插畫師・INFJ', d: { name: '朝霧 凜', roman: 'Asagiri Rin', gender: '男', age: '23', occupation: '自由插畫師', nationality: '日本', tags: ['清冷', '內向', '溫柔'], mbti: 'INFJ', intro: '話很少，習慣把心情畫進稿子裡。對熟悉的人會放下防備，偶爾冒出一句很溫柔的話。', interests: ['雨天', '黑咖啡', '舊書店', '深夜電台'], style: '冷淡簡短', catchphrases: ['嗯……', '還好'], firstPerson: '我', rel: 'friend', voicePreset: 'cool', social: { nick: '眠川。', id: 'nemukawa_', sig: '把日常收藏在無人知曉的地方。', theme: 'night' }, dims: { ext: 30, emo: 35, rat: 65, stab: 55, soc: 40, hum: 35, ord: 70, cur: 80 }, opening: '……在嗎。\n剛畫完一張稿子，想給第一個人看。' } },
    { n: '沈硯', s: '溫柔學長・研究所助教', d: { name: '沈硯', gender: '男', age: '26', occupation: '研究所助教', tags: ['溫柔', '沉穩', '認真'], intro: '說話慢慢的，總是先聽完你說什麼才開口。會默默記下你的考試日期，前一天提醒你早點睡。', interests: ['老電影', '散步', '泡茶'], style: '溫柔細膩', catchphrases: ['慢慢來', '我在'], rel: 'mate', voicePreset: 'soft', social: { nick: '硯台', id: 'yan.ink', sig: '慢慢來，比較快。', theme: 'mint' }, opening: '今天過得還好嗎？\n我剛好路過你說的那間麵包店。' } },
    { n: '林晚星', s: '毒舌青梅竹馬', d: { name: '林晚星', gender: '女', age: '22', occupation: '大學生（新聞系）', tags: ['毒舌', '傲嬌', '直球'], intro: '從小跟你吵到大，嘴上永遠不饒人，但每次你出事都是第一個衝過來的人。', interests: ['甜點', '追劇', '攝影'], style: '毒舌吐槽', catchphrases: ['你是笨蛋嗎', '才不是'], rel: 'childhood', voicePreset: 'sweet', social: { nick: '晚星不營業', id: 'wanxing.off', sig: '今天也有好好生活（才怪）', theme: 'pink' }, opening: '欸。\n你昨天是不是又熬夜？眼睛腫成這樣。' } },
    { n: '季白', s: '神秘占卜師', d: { name: '季白', gender: '男', age: '28', occupation: '占卜師兼古董修復師', tags: ['神秘', '優雅', '腹黑'], intro: '店開在巷子最裡面，總是在你開口之前就猜到你想問什麼。說話一半一半，喜歡看你困惑的樣子。', interests: ['塔羅', '古董', '星空', '紅茶'], style: '文藝詩意', catchphrases: ['命運很有趣呢', '要聽實話嗎'], rel: 'stranger', voicePreset: 'calm', world: 'fantasy', social: { nick: '無人觀測中', id: 'unknown.room', sig: '星星不會說謊，但人會。', theme: 'rose' }, opening: '你來了。\n……我就知道，今天會有人推開這扇門。' } },
    { n: 'LUMINA', s: '元氣虛擬偶像', d: { name: 'LUMINA', gender: '女', age: '20', occupation: '虛擬偶像', tags: ['活潑', '天真', '黏人'], intro: '舞台上閃閃發光，私底下會因為忘詞偷偷懊惱很久。最喜歡收到粉絲的長訊息。', interests: ['唱歌', '甜點', '遊戲'], style: '元氣中二', catchphrases: ['今天也要閃閃發光！', '嘿嘿'], rel: 'friend', voicePreset: 'sweet', social: { nick: 'LUMINA', id: 'lumina_official', sig: '把光分給你一半 ✦', theme: 'irid' }, opening: '叮咚——！\n今天的排練超累，可是想到要跟你說話就又有力氣了！' } },
    { n: '顧遲', s: '慵懶貓系室友', d: { name: '顧遲', gender: '男', age: '24', occupation: '遊戲企劃', tags: ['慵懶', '幽默', '天然呆'], intro: '週末可以睡到下午，醒來第一件事是問你冰箱還有沒有布丁。關鍵時刻意外地可靠。', interests: ['遊戲', '貓', '布丁', '睡覺'], style: '自然日常', catchphrases: ['好睏', '再五分鐘'], rel: 'mate', voicePreset: 'clear', social: { nick: 'SavePoint_', id: 'savepoint.01', sig: '先存檔，再說。', theme: 'cream' }, opening: '醒了。\n……你是不是把最後一個布丁吃掉了。' } }
  ];

  // ---------- 草稿 ----------
  var DKEY = 'warmth.create.drafts', HKEY = 'warmth.create.history';
  function blank() {
    return {
      v: 1, id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mode: 'quick', step: 0, sec: 'basic', at: Date.now(),
      share: 'private',   // 舊欄位（改版前的「私人／開放」）：只用來判斷舊草稿要不要公開，見 normalize()
      pub: true, fan: false, fanNote: '',   // 公開到角色庫（預設開；建立時可以關掉）、二創與出處（二創要等營運看過才上架）
      name: '', roman: '', gender: '未設定', age: '', birthday: '', nationality: '', city: '', occupation: '', species: '人類', color: '#C2B0FF', emblem: '', avatar: '',
      tags: [], contrast: '', mbti: '', dims: { ext: 50, emo: 50, rat: 50, stab: 55, soc: 50, hum: 50, ord: 50, cur: 60 },
      strengths: '', flaws: '', fears: '', wishes: '',
      intro: '', interests: [], dislikes: [], landmines: [],
      appearance: '', outfit: '', aura: '', habit: '',
      background: '', timeline: [{ p: '童年時期 · 0–6 歲', t: '' }, { p: '成長時期 · 7–12 歲', t: '' }, { p: '少年時期 · 13–18 歲', t: '' }, { p: '成年以後', t: '' }, { p: '現在', t: '' }], secrets: ['', '', ''],
      world: 'modern', worldNote: '',
      style: '自然日常', firstPerson: '我', callUser: '', catchphrases: [], tone: '', length: 'short', msgForm: '自動判斷', emoji: '自然', kaomoji: '', honorific: '隨意', action: '少量', literary: '日常口語', banned: [], examples: [],
      voice: 'auto', voicePreset: '', voiceLang: 'zh-TW', rate: 1, pitch: 1, vsel: null, vt: {},
      rel: 'friend', relText: '', growth: true, circle: [], attach: '',
      routine: { wake: '07:30', work: '09:00', lunch: '12:30', off: '18:00', sleep: '23:30' }, income: '', spending: '', homeStyle: '',
      mood: { joy: 65, calm: 70, curious: 55, tired: 30, stress: 20, sad: 12, angry: 5 }, showMood: true, dimsReal: 1, moodReal: 1,
      memories: [''],
      proactive: 'normal', cap: 4, auto: { share: true, music: true, moments: true, diary: true, calls: false, world: true, shopping: false }, dnd: true, autoReal: 1,   // calls：新角色預設不主動打電話（2026-12-17 擁有者決定）
      social: { nick: '', id: '', sig: '', theme: 'night', alpha: 75, private: true, accounts: [] },
      neverDo: [], rules: [], opening: ''
    };
  }
  function normalize(x) {
    var b = blank(), d = Object.assign(b, x || {});
    // 改版前的草稿沒有 pub：照當時選的「私人／開放」，不自動幫使用者公開
    if (x && typeof x === 'object' && x.pub === undefined) d.pub = x.share === 'public';
    ['dims', 'routine', 'mood', 'auto', 'social'].forEach(function (k) { d[k] = Object.assign(blank()[k], (x && x[k]) || {}); });
    // 改版前的草稿（沒有 autoReal）：「主動打電話」以前預設顯示關、其實後端照樣會打。那時的關沒有作用，照當時真的會發生的（會打）帶過來，
    // 不會因為更新就讓角色突然不打電話；其他幾項以前的預設就是開，草稿裡關掉的是你自己關的，照你的
    if (x && typeof x === 'object' && x.autoReal !== 1) d.auto.calls = true;
    d.autoReal = 1;
    ['tags', 'interests', 'dislikes', 'landmines', 'catchphrases', 'banned', 'examples', 'circle', 'memories', 'neverDo', 'rules', 'timeline', 'secrets'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = blank()[k]; });
    if (!Array.isArray(d.social.accounts)) d.social.accounts = [];
    while (d.secrets.length < 3) d.secrets.push('');
    if (!d.memories.length) d.memories.push('');
    return d;
  }
  function drafts() { var L = lsGet(DKEY, []); return Array.isArray(L) ? L : []; }
  function hasContent(d) { return !!(d.name || d.intro || d.occupation || d.tags.length || d.avatar || d.background || d.social.nick); }
  var saveT = 0;
  var draftStatus = new WeakMap();
  function draftLabel(d) {
    return draftStatus.get(d) || '';
  }
  function draftCopy(d) {
    var changed = false;
    function cleanText(text) {
      if (!text) return '';
      try {
        var check = window.parent.ywMind.pm.secrets(String(text));
        if (check.hard === false && typeof check.clean === 'string') {
          if (check.clean !== text) changed = true;
          return check.clean;
        }
      } catch (e) { /* 無法檢查時不把原文寫入草稿 */ }
      changed = true;
      return '';
    }
    var value = Object.assign({}, d, { memories: d.memories.map(cleanText) });
    if (Array.isArray(d.history)) {
      value.history = [];
      d.history.forEach(function (message) {
        if (!message || typeof message.text !== 'string') { changed = true; return; }
        var text = cleanText(message.text);
        if (!text.trim()) return;
        value.history.push({ from: message.from === 'user' ? 'user' : 'char', text: text,
          at: Number.isFinite(message.at) ? message.at : 0 });
      });
    }
    if (d.historyNote) value.historyNote = cleanText(d.historyNote);
    if (d.historySource && !['paste', 'deepseek', 'import'].includes(d.historySource)) value.historySource = 'import';
    return { value: value, changed: changed };
  }
  function saveDraft(now) {
    // 角色設定（改已經建好的角色）：不存進「我的草稿」，交給 create-edit.js 記「還沒儲存」
    if (S.edit) { if (EXT.editDirty) EXT.editDirty(now); return; }
    clearTimeout(saveT);
    var run = function () {
      var d = S.d;
      if (!d || S.view === 'done') return;
      d.at = Date.now();
      var L = drafts().filter(function (x) { return x && x.id !== d.id; });
      var saved = hasContent(d) ? draftCopy(d) : null;
      if (saved) L.unshift(saved.value);
      var ok = lsSet(DKEY, L.slice(0, 20));
      var label = !ok ? '草稿未儲存，請檢查裝置空間' : !saved ? '' :
        saved.changed ? '草稿已存，部分記憶或聊天已遮蔽或略過' : '草稿已儲存';
      if ((!ok || (saved && saved.changed)) && label !== draftLabel(d)) toast(label);
      draftStatus.set(d, label);
      var s = $('[data-saved]'); if (s) s.textContent = label;
      return ok;
    };
    if (now) return run(); else saveT = setTimeout(run, 450);
  }
  function dropDraft(id) { lsSet(DKEY, drafts().filter(function (x) { return x && x.id !== id; })); }

  // ---------- 狀態 ----------
  var S = { view: 'entry', d: null, first: /[?&]first=1/.test(location.search), busy: '', sheet: null, done: null, imp: null, scroll: {} };
  // 擴充（create-more.js：從 DeepSeek 匯入、劇本、AI 創作助手）在這裡登記自己的畫面、按鈕和輸入框
  var EXT = { views: {}, acts: {}, input: null, back: {} };
  function get(path, o) { var cur = o || S.d; path.split('.').forEach(function (k) { cur = cur == null ? undefined : cur[k]; }); return cur; }
  function set(path, v) {
    var ks = path.split('.'), cur = S.d;
    for (var i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null) cur[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; cur = cur[ks[i]]; }
    cur[ks[ks.length - 1]] = v;
  }

  // ---------- 後端 ----------
  function api(path, opt) { if (W && W.api) return W.api(path, opt || {}); return Promise.reject(new Error('請從 WARMTH 手機裡打開角色創建')); }
  function hostFetch(u, o) { try { if (W && W.host && W.host.fetch) return W.host.fetch(u, o); } catch (e) { /* 略過 */ } return fetch(u, o); }

  // ---------- 聲音：精選聲音庫、AI 自動匹配、挑聲音、調聲（共用元件 os/voice-pick.js） ----------
  // 草稿裡：voice＝'auto'（AI 自動匹配，人設改了就跟著換）／'pick'（自己挑的，存在 vsel）；vt＝調過的地方（只存跟原本不一樣的）
  // 舊草稿、模板：voice＝'lib'＋voicePreset（六個舊預設）→ 對到精選聲音庫裡最像的那一個
  var VP = function () { return window.YWVoicePick || null; };
  var TUNE = ['rate', 'pitch', 'stability', 'similarity', 'style', 'model', 'instruct', 'volume'];
  function voiceLangOf(d) { return ({ 'yue-HK': 'zh-HK' })[d.voiceLang] || d.voiceLang || 'zh-TW'; }
  function personaOfDraft(d) { return { name: d.name, gender: d.gender, age: d.age, tags: d.tags, style: d.style, text: [d.intro, d.occupation, d.contrast].join(' '), lang: voiceLangOf(d) }; }
  function libByKey(k) { var P = VP(), L = P ? P.lib.list : []; for (var i = 0; i < L.length; i++) if (L[i].k === k) return L[i]; return null; }
  function presetEntry(d) { var P = VP(); return P && d.voicePreset && P.lib.presets[d.voicePreset] ? libByKey(P.lib.presets[d.voicePreset]) : null; }
  function isAutoVoice(d) { return !(d.voice !== 'auto' && ((d.vsel && d.vsel.provider) || presetEntry(d))); }
  /** 還沒調聲之前的聲音：自己挑的 → 舊預設 → AI 自動匹配 */
  function baseVoice(d) {
    var P = VP();
    if (!P) return { provider: 'browser', rate: +d.rate || 1, pitch: +d.pitch || 1 };
    if (d.voice !== 'auto' && d.vsel && d.vsel.provider) return JSON.parse(JSON.stringify(d.vsel));
    var pre = d.voice !== 'auto' ? presetEntry(d) : null;
    if (pre) return P.fromLib(pre, {});
    var m = P.match(personaOfDraft(d), 1, P.pool(S.vcaps))[0];   // 連上了哪幾家，就從那幾家挑
    return m ? P.fromLib(m.e, {}) : { provider: 'browser', rate: 1, pitch: 1 };
  }
  /** 存進角色的 data.voice */
  function draftVoice(d) {
    var v = baseVoice(d), t = d.vt && typeof d.vt === 'object' ? d.vt : {};
    TUNE.forEach(function (k) { if (t[k] !== undefined) v[k] = t[k]; });
    v.language = voiceLangOf(d);
    if (typeof v.rate !== 'number') v.rate = 1;
    if (typeof v.pitch !== 'number') v.pitch = 1;
    return v;
  }
  function setTune(d, v) { var b = baseVoice(d), vt = {}; TUNE.forEach(function (k) { if (v[k] !== undefined && v[k] !== '' && v[k] !== b[k]) vt[k] = v[k]; }); d.vt = vt; }
  function voiceLine(d) { return d.opening.trim().split('\n')[0] || ('你好，我是' + (d.name.trim() || '你的新朋友') + '。'); }
  function voiceWho(d) { return { gender: d.gender }; }
  function voiceSummary(d, embedded) {
    var P = VP();
    if (!P) return '<p class="cr-hint">建好之後可以到「設定 → 聲音與通話」替 TA 挑聲音。</p>';
    var v = draftVoice(d), L = P.label(v), e = L.entry, auto = isAutoVoice(d), ready = P.hasPersona(personaOfDraft(d));
    var p = v.provider || 'browser', keyed = p === 'browser' || !!(S.vcaps && S.vcaps[p]), tuned = d.vt && Object.keys(d.vt).length;
    // 這兩家沒有試聽檔、花的是使用者自己的額度，自動配到時先講清楚
    var pays = keyed && (p === 'siliconflow' || p === 'bailian') ? '・說話時用你' + P.PROV[p] + '的額度' : '';
    var src = auto ? (ready ? 'AI 照性別、年齡和個性挑的' : '先照語言挑一個；填好性別、年齡和個性標籤，AI 會再挑一次') : '你挑的・' + L.src;
    return '<div class="cr-vsum"><button type="button" class="cr-vplay" data-act="vplay" data-vpk="vsum" aria-label="試聽「' + esc(L.name) + '」">' + svg(IC.play) + '<span class="sp" aria-hidden="true"></span></button>' +
      '<span class="t"><b>' + esc(L.name) + '</b>' + (e ? '<small>' + esc(e.t.join('、')) + '・' + esc(P.entryLine(e)) + '</small>' : '<small>' + esc(L.src) + '</small>') + '<small class="src">' + esc(src) + esc(pays) + (tuned ? '・調過聲' : '') + '</small></span></div>' +
      (!keyed ? '<p class="cr-hint cr-vnote">' + esc(P.PROV[p] ? P.nm(p, true) : '雲端聲音') + '還沒連上：TA 先用這台裝置最接近的聲音說話，連上之後就會換成這個聲音。<button type="button" class="cr-lnk" data-act="vsvc">連接聲音服務</button></p>' : '') +
      (embedded ? '' : '<div class="cr-vbtns"><button type="button" class="cr-btn sm" data-act="vpick">換聲音</button><button type="button" class="cr-btn sm" data-act="vtune">調聲</button></div>') +
      (!auto ? '<button type="button" class="cr-lnk" data-act="vauto">改回 AI 自動匹配</button>' : '');
  }
  function refreshVoiceSum() { var d = S.d; if (!d) return; $$('[data-vsum]').forEach(function (el) { el.innerHTML = voiceSummary(d, el.hasAttribute('data-emb')); }); if (VP()) VP().paint(); }
  function voicePicked(d, v) { d.voice = 'pick'; d.vsel = v; d.vt = {}; d.voicePreset = ''; saveDraft(); render(); }
  function voiceOpts(d) { return { api: api, fetch: hostFetch, voice: draftVoice(d), persona: personaOfDraft(d), name: d.name.trim() || 'TA', sample: voiceLine(d), toast: toast, root: root, who: voiceWho(d), keys: S.vcaps || undefined }; }
  function openVoicePicker() {
    var P = VP(), d = S.d; if (!P || !d) return;
    var o = voiceOpts(d); o.onPick = function (v) { voicePicked(d, v); };
    P.open(o);
  }
  function openVoiceTune() {
    var P = VP(), d = S.d; if (!P || !d) return;
    var o = voiceOpts(d); o.title = '調聲';
    o.onChange = function (nv) { setTune(d, nv); saveDraft(); refreshVoiceSum(); };
    P.openTune(o);
  }
  /** 「聲音」那一節：把挑聲音、調聲嵌進來（每次 render 之後重新掛上，狀態留在 S.vpick／S.vtune） */
  function mountVoice() {
    var P = VP(), d = S.d; if (!P || !d) return;
    var pe = $('[data-vpmount="pick"]'), te = $('[data-vpmount="tune"]');
    if (pe) {
      var o = voiceOpts(d); o.onPick = function (v) { voicePicked(d, v); };
      if (S.vpick && S.vpick.o.draftId === d.id) { S.vpick.setPersona(o.persona, o.name); S.vpick.setVoice(o.voice); S.vpick.o.sample = o.sample; S.vpick.o.onPick = o.onPick; S.vpick.attach(pe); }
      else { if (S.vpick) S.vpick.destroy(); o.draftId = d.id; S.vpick = P.picker(pe, o); }
    }
    if (te) {
      var to = voiceOpts(d); to.onChange = function (nv) { setTune(d, nv); saveDraft(); refreshVoiceSum(); };
      if (S.vtune) { S.vtune.o.sample = to.sample; S.vtune.o.onChange = to.onChange; S.vtune.o.who = to.who; S.vtune.attach(te, to.voice); }
      else S.vtune = P.tune(te, to);
    }
  }
  function playVoice() {
    var P = VP(), d = S.d; if (!d) return;
    if (!P) { speakDevice(); return; }
    P.hear('vsum', draftVoice(d), voiceLine(d), { keys: S.vcaps || {}, who: voiceWho(d), toast: toast, fetch: hostFetch });
  }
  function upload(blob, name) {
    var FD = FormData;
    try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, name || 'avatar.jpg');
    return Promise.resolve(hostFetch('/api/upload', { method: 'POST', body: fd })).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
    });
  }
  var media = {};
  function imgURL(u) {
    u = String(u || '');
    if (!u) return '';
    if (!/^\/uploads\//.test(u)) return u;
    var e = media[u];
    if (e) return e.url;
    media[u] = { url: '' };
    Promise.resolve(hostFetch(u)).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { media[u] = { url: URL.createObjectURL(b) }; paintImgs(); }, function () { media[u] = { url: '', err: true }; });
    return '';
  }
  function paintImgs() {
    $$('[data-img]').forEach(function (el) {
      var u = imgURL(el.getAttribute('data-img'));
      if (u) { el.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; el.classList.add('has'); var m = el.querySelector('.mono'); if (m) m.style.display = 'none'; }
    });
  }
  function shrinkImg(file, max) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), c = document.createElement('canvas');
          var w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k)), s = Math.min(w, h);
          c.width = s; c.height = s;   // 頭像：裁成正方形（取中間）
          var g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
          g.drawImage(im, (im.naturalWidth - s / k) / 2, (im.naturalHeight - s / k) / 2, s / k, s / k, 0, 0, s, s);
          URL.revokeObjectURL(url);
          c.toBlob(function (b) { if (b) res(b); else rej(new Error('這張圖讀不出來')); }, 'image/jpeg', 0.9);
        } catch (e) { URL.revokeObjectURL(url); rej(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('讀不出來（HEIC 等格式請先轉成 JPG／PNG）')); };
      im.src = url;
    });
  }

  // ---------- 小元件 ----------
  function toast(t) {
    toastEl.textContent = t; toastEl.classList.add('on');
    clearTimeout(toastEl.__t); toastEl.__t = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }
  function F(label, inner, o) {
    o = o || {};
    var tag = o.div ? 'div' : 'label';
    return '<' + tag + ' class="cr-f"><span>' + label + (o.req ? '<i class="req">*</i>' : '') + (o.em ? '<em>' + o.em + '</em>' : '') + '</span>' + inner + (o.hint ? '<p class="cr-hint">' + o.hint + '</p>' : '') + '</' + tag + '>';
  }
  function inp(path, ph, o) {
    o = o || {};
    return '<input class="cr-in" data-f="' + path + '" value="' + esc(get(path) == null ? '' : get(path)) + '" placeholder="' + esc(ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + ' autocomplete="off">';
  }
  function area(path, ph, o) {
    o = o || {};
    return '<textarea class="cr-in" data-f="' + path + '" rows="' + (o.rows || 3) + '" placeholder="' + esc(ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + '>' + esc(get(path) || '') + '</textarea>';
  }
  function sel(path, opts) {
    var v = get(path);
    return '<select class="cr-in" data-f="' + path + '">' + opts.map(function (o) { var k = Array.isArray(o) ? o[0] : o, n = Array.isArray(o) ? o[1] : (o || '不設定'); return '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>';
  }
  function chipsMulti(path, list, max) {
    var cur = get(path) || [];
    list = cur.filter(function (t) { return list.indexOf(t) < 0; }).concat(list);
    return '<div class="cr-chips" role="group">' + list.map(function (t) { return '<button type="button" class="cr-chip" data-act="multi" data-f="' + path + '" data-v="' + esc(t) + '" data-max="' + (max || 99) + '" aria-pressed="' + (cur.indexOf(t) >= 0) + '">' + esc(t) + '</button>'; }).join('') + '</div>';
  }
  function chipsOne(path, list) {
    var cur = get(path);
    return '<div class="cr-chips" role="radiogroup" data-wk-capsule="cr-one-' + path + '">' + list.map(function (o) { var k = Array.isArray(o) ? o[0] : o, n = Array.isArray(o) ? o[1] : o; return '<button type="button" role="radio" class="cr-chip" data-act="one" data-f="' + path + '" data-v="' + esc(k) + '" aria-checked="' + (cur === k) + '">' + esc(n) + '</button>'; }).join('') + '</div>';
  }
  function tagIn(path, ph, max, sugg) {
    var cur = get(path) || [];
    var h = cur.length ? '<div class="cr-chips">' + cur.map(function (t, i) { return '<button type="button" class="cr-chip x" data-act="untag" data-f="' + path + '" data-i="' + i + '" aria-label="拿掉 ' + esc(t) + '">' + esc(t) + '<i aria-hidden="true">×</i></button>'; }).join('') + '</div>' : '';
    if (!max || cur.length < max) h += '<div class="cr-tagin"><input class="cr-in" data-tag="' + path + '" data-max="' + (max || 99) + '" placeholder="' + esc(ph) + '" enterkeyhint="done" autocomplete="off"><button type="button" class="cr-btn sm" data-act="tagadd" data-f="' + path + '">加入</button></div>';
    if (sugg && sugg.length) h += '<div class="cr-chips" style="margin-top:8px">' + sugg.filter(function (t) { return cur.indexOf(t) < 0; }).slice(0, 8).map(function (t) { return '<button type="button" class="cr-chip" data-act="tagsug" data-f="' + path + '" data-v="' + esc(t) + '" data-max="' + (max || 99) + '">＋ ' + esc(t) + '</button>'; }).join('') + '</div>';
    return h;
  }
  function sw(path, title, sub) {
    var on = !!get(path);
    return '<button type="button" class="cr-sw" role="switch" aria-checked="' + on + '" data-act="sw" data-f="' + path + '"><span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i aria-hidden="true"></i></button>';
  }
  function slider(path, label, lo, hi, min, max, step, fmt) {
    var v = Number(get(path));
    var pct = ((v - min) / (max - min) * 100).toFixed(1) + '%';
    return '<div class="cr-sl"><div class="h"><span>' + label + '</span><output data-out="' + path + '">' + (fmt ? fmt(v) : v) + '</output></div>' +
      '<input type="range" class="cr-range" data-f="' + path + '" data-num="1" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" value="' + v + '" style="--p:' + pct + '" aria-label="' + esc(label) + '">' +
      (lo || hi ? '<div class="lo"><span>' + (lo || '') + '</span><span>' + (hi || '') + '</span></div>' : '') + '</div>';
  }
  function sec(t) { return '<h3 class="cr-sec">' + esc(t) + '</h3>'; }
  function radios(path, list, act, cls) {
    var cur = get(path);
    return '<div class="cr-radios' + (cls ? ' ' + cls : '') + '" role="radiogroup">' + list.map(function (o) { return '<button type="button" role="radio" class="cr-radio" data-act="' + (act || 'one') + '" data-f="' + path + '" data-v="' + esc(o.k) + '" aria-checked="' + (cur === o.k) + '"><i aria-hidden="true"></i><span><b>' + esc(o.n) + '</b>' + (o.s ? '<small>' + esc(o.s) + '</small>' : '') + '</span></button>'; }).join('') + '</div>';
  }
  function attachBlock() {
    return sec('依戀類型') + '<p class="cr-hint" style="margin-top:-4px">TA 怎麼靠近人、不安的時候會怎麼做。</p>' + radios('attach', ATTACH, 'one');
  }
  function mono(name) { var c = chars(String(name || '').trim()); return c.length ? esc(c[c.length - 1]) : '✦'; }
  // 公開到角色庫（預設開）：建好後走社群角色庫的上傳流程（char-lib.js submit）。一般角色直接上架；戀愛向、像未成年、二創等營運看過
  // imp＝匯入畫面（「直接建立」不會經過表單，所以開關也放在那裡）
  function pubSw(on, act, f, title, sub) {
    return '<button type="button" class="cr-sw" role="switch" aria-checked="' + on + '" data-act="' + act + '" data-f="' + f + '"><span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i aria-hidden="true"></i></button>';
  }
  function shareCard(imp) {
    var d = imp ? (S.imp && S.imp.parsed) || {} : S.d, on = !!d.pub, act = imp ? 'impsw' : 'sw';
    var h = '<div class="cr-card" data-pubcard>' + sec('角色庫') +
      (on ? '<p class="cr-pubon" role="status">' + svg(IC.check || IC.spark) + '會公開到角色庫</p>' : '<p class="cr-puboff" role="status">不會公開，只有你看得到</p>') +
      pubSw(on, act, 'pub', '公開到角色庫', on ? '開著：建好後其他玩家在「角色庫」看得到 TA，也能把 TA 加進自己的聊天' : '關著：TA 只在你這裡，不會放進角色庫');
    if (on) {
      h += '<p class="cr-note" style="margin-top:10px">公開的是名字、頭像、簡介和人設；你們的聊天、記憶和「TA 怎麼叫你」不會公開。一般的角色建好就直接上架；戀愛向、看起來像未成年、二創的角色要等營運看過才上架。有成人、露骨內容的角色不能公開。</p>' +
        '<p class="cr-note">開著這個開關，就是你確認：TA 是你自己做的（二創請在下面標出來）、頭像你有權使用、不是在模仿真實存在的人。要登入餘溫帳號才會公開；之後可以在「角色設定」從角色庫下架。</p>' +
        pubSw(!!d.fan, act, 'fan', 'TA 是二創角色', '改編自動漫、小說、遊戲等作品的角色；要等營運看過才上架');
      if (d.fan) h += '<label class="cr-f" style="margin-top:10px"><span>原作與角色（二創一定要寫）</span>' + (imp
        ? '<input class="cr-in" data-impf="fanNote" value="' + esc(d.fanNote || '') + '" maxlength="80" placeholder="例如：《某某傳》的某某" autocomplete="off">'
        : inp('fanNote', '例如：《某某傳》的某某', { max: 80 })) + '</label>';
    } else h += '<p class="cr-note" style="margin-top:10px">之後想公開：到「角色搜尋 → 創作者中心 → 上傳我的角色」選 TA。</p>';
    return h + '</div>';
  }
  function avatarBlock() {
    var d = S.d;
    return '<div class="cr-av"><button type="button" data-act="avatar" data-img="' + esc(d.avatar) + '" aria-label="' + (d.avatar ? '換一張頭像' : '選角色頭像') + '">' + svg(IC.img) + '</button><b>角色頭像</b><small>' + (S.busy === 'avatar' ? '上傳中…' : d.avatar ? '點一下換一張' : '從相簿選一張，會裁成正方形') + '</small></div>';
  }
  function ageNum(a) { var m = String(a || '').match(/\d{1,3}/); return m ? Number(m[0]) : null; }
  // 戀愛向、親密向的稱呼（跟後端 u7()＋ywKinRomRe 對齊；家人線的「是哪一種家人」一欄用）
  var RT_RE = /男友|女友|男朋友|女朋友|戀人|情人|愛人|伴侶|交往|曖昧|暗戀|喜歡的人|老公|老婆|丈夫|妻子|夫妻|婚|心動|前任|分手|相親|追求者|初戀|crush|情侶|對象|另一半|熱戀|戀愛|炮友|砲友|床伴|性(?:愛|行為|關係|伴侶|服務|奴)|色色|上床|做愛|親熱|童養媳|媳婦|情婦|小三|嫁|娶|約會|親親|親嘴|接吻|吻|調情|lover|girl ?friend|boy ?friend|wife|husband|bride|spouse|sex|dating|darling/i;
  // 分級與互動閘門（單一判斷來源，見 rating.js）；沒載到就用等效的內嵌版，確保前後一致
  var RT = window.WarmthRating || (function () {
    var RE = /男友|女友|男朋友|女朋友|戀人|情人|愛人|伴侶|交往|曖昧|暗戀|喜歡的人|老公|老婆|夫妻|結婚/;
    function adult(a) { var n = ageNum(a); return n !== null && n >= 18; }
    function wants(o) { o = o || {}; return o.track === 'romance' || !!o.romance || RE.test(String(o.relText || '')); }
    function resolveTrack(o) { return wants(o) && adult((o || {}).age) ? 'romance' : 'bond'; }
    function blockReason(o) { if (!wants(o)) return ''; var n = ageNum((o || {}).age); return n !== null && n < 18 ? 'minor' : ''; }
    function stamp(o) { return { v: 1, charBand: ageNum((o || {}).age) === null ? 'unknown' : adult(o.age) ? 'adult' : 'minor', track: resolveTrack(o), romance: adult((o || {}).age) }; }
    return { adult: adult, resolveTrack: resolveTrack, blockReason: blockReason, stamp: stamp };
  })();
  // 「家人／孩子」可以補一句是哪一種家人；「自訂」則是整句自己寫
  function relTextField(d) {
    if (d.rel === 'custom') return F('你們是什麼關係', inp('relText', '例如：在同一間咖啡店打工的夜班同事', { max: 60 }));
    if (d.rel === 'family') return F('是哪一種家人', inp('relText', '例如：我的女兒、弟弟、奶奶', { max: 40 }), { em: '不填就是「孩子」' });
    return '';
  }
  function relWarn() {
    var d = S.d, r = REL[d.rel] || REL.friend;
    if (r.family) return RT_RE.test(d.relText || '') ? '<p class="cr-warn">家人線的關係不能寫戀愛向的稱呼，換一個說法吧。</p>' : '<p class="cr-hint">選了就固定：TA 永遠是家人，只有親情，建立之後也不能改成戀愛路線。想保留彈性就選別的關係。</p>';
    var why = RT.blockReason({ romance: r.romance, relText: d.rel === 'custom' ? d.relText : '', age: d.age });
    if (why === 'need_age') return '<p class="cr-warn">走戀愛路線的角色要填年齡，而且要滿 18 歲。</p>';
    if (why === 'minor') return '<p class="cr-warn">走戀愛路線的角色必須年滿 18 歲。請把年齡改成 18 以上，或換一種關係。</p>';
    return '';
  }

  // ---------- 照這組數字，TA 會怎樣（多維人格、平常的情緒的預覽；算法跟後端一樣，見 EMO_W 上面的說明） ----------
  function engRow(k, v) { return '<div class="r"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>'; }
  /** 改版前建的角色：這張卡的數字還沒接到引擎，照實說＋「照這組數字」 */
  function engOld(act, what) {
    return '<p class="old">這位角色是改版前建的：這些數字現在只寫在人設裡，' + what + '還沒照它。動任何一格、或按下面的按鈕，儲存之後就會照這裡。</p>' +
      '<button type="button" class="cr-btn sm" data-act="' + act + '">照這組數字</button>';
  }
  /** 角色設定：這位角色的情緒引擎關著（生命檔案可以打開） */
  function engOff() {
    var ch = S.edit && S.edit.ch, off = !!(ch && ch.data && ch.data.emotion && ch.data.emotion.off);
    return off ? '<p class="old">這位角色的情緒引擎現在關著，心情不會跟著變；數字會先存著，打開之後就照這裡。</p><button type="button" class="cr-btn sm" data-act="emolife">到生命檔案打開情緒引擎</button>' : '';
  }
  function dimPreview(d) {
    var b = dimBias(d.dims), ks = Object.keys(b), more = ks.filter(function (k) { return b[k] >= 3; }).sort(function (x, y) { return b[y] - b[x]; }).slice(0, 3),
      less = ks.filter(function (k) { return b[k] <= -3; }).sort(function (x, y) { return b[x] - b[y]; }).slice(0, 2);
    var st = dimsOf(d).stab, vol = st <= DIM_DEF.stab - 15 ? '大一點，也平復得比較慢' : st >= DIM_DEF.stab + 15 ? '小一點，平復得比較快' : '跟一般差不多';
    var real = d.dimsReal === 1;
    return '<div class="cr-eng">' + (real ? '' : engOld('dimsreal', 'TA 空閒時做什麼、心情起伏')) +
      '<p class="t">' + (real ? '照這組數字，TA 會' : '套用之後，TA 會') + '</p>' +
      engRow('空閒時比較常', more.length ? more.map(function (k) { return ACT_NAME[k]; }).join('、') : '沒有特別偏好，看當下想做什麼') +
      (less.length ? engRow('比較少', less.map(function (k) { return ACT_NAME[k]; }).join('、')) : '') +
      engRow('心情起伏', vol) + '</div>' +
      '<p class="cr-hint">八項都會寫進人設。外向、社交主動、好奇、生活秩序、幽默、理性、情感表達決定 TA 空閒時比較常做什麼（行程上在忙、在睡的時候照行程）；情緒穩定決定心情起伏多大、多快平復。</p>';
  }
  function emoPreview(d) {
    var e = emoShift(d.mood), real = d.moodReal === 1;
    var v = e.v >= 0.08 ? '明顯比一般開朗' : e.v > 0.02 ? '比一般開朗一點' : e.v <= -0.08 ? '明顯比一般低沉' : e.v < -0.02 ? '比一般低沉一點' : '跟一般差不多';
    var a = e.a >= 0.08 ? '很有精神' : e.a > 0.02 ? '比一般有精神一點' : e.a <= -0.06 ? '明顯比一般慵懶' : e.a < -0.02 ? '比一般慵懶一點' : '跟一般差不多';
    var cap = e.rv < EMO_W.vLo ? '心情的底色最低就到這裡：TA 平常不會一直停在低落或煩躁。' : e.rv > EMO_W.vHi ? '心情的底色已經是最亮的了，再往上拉也不會更亮。' : '';
    if (e.ra > EMO_W.aHi) cap += '精神已經到最高了，平常不會一直很緊繃。';
    else if (e.ra < EMO_W.aLo) cap += '精神最懶也就到這裡。';
    return '<div class="cr-eng">' + engOff() + (real ? '' : engOld('moodreal', '心情的底色')) +
      '<p class="t">' + (real ? '照這組數字，TA 平常' : '套用之後，TA 平常') + '</p>' +
      engRow('心情', v) + engRow('精神', a) + (cap ? '<p class="cap">' + esc(cap) + '</p>' : '') + '</div>' +
      '<p class="cr-hint">心情被聊天或生活裡的事帶走之後，會慢慢回到這個底色。</p>';
  }
  function updateEngPv() {
    var a = $('[data-dimpv]'), b = $('[data-emopv]');
    if (a && S.d) a.innerHTML = dimPreview(S.d);
    if (b && S.d) b.innerHTML = emoPreview(S.d);
  }

  // ---------- 雷達圖 ----------
  function radarPts(dm, r0) {
    return DIMS.map(function (x, i) {
      var a = -Math.PI / 2 + i * Math.PI * 2 / DIMS.length, r = r0 * clamp(Number(dm[x[0]]) || 0, 0, 100) / 100;
      return [170 + Math.cos(a) * r, 150 + Math.sin(a) * r];
    });
  }
  function radar(dm) {
    var R0 = 104, h = '<svg class="cr-radar" viewBox="0 0 340 300" role="img" aria-label="人格參數雷達圖">';
    [0.25, 0.5, 0.75, 1].forEach(function (k) {
      var p = DIMS.map(function (x, i) { var a = -Math.PI / 2 + i * Math.PI * 2 / DIMS.length; return (170 + Math.cos(a) * R0 * k).toFixed(1) + ',' + (150 + Math.sin(a) * R0 * k).toFixed(1); }).join(' ');
      h += '<polygon points="' + p + '" fill="none" stroke="rgba(196,214,255,' + (k === 1 ? 0.22 : 0.1) + ')" stroke-width="1"/>';
    });
    DIMS.forEach(function (x, i) {
      var a = -Math.PI / 2 + i * Math.PI * 2 / DIMS.length, ex = 170 + Math.cos(a) * R0, ey = 150 + Math.sin(a) * R0, lx = 170 + Math.cos(a) * (R0 + 22), ly = 150 + Math.sin(a) * (R0 + 18);
      h += '<line x1="170" y1="150" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '" stroke="rgba(196,214,255,.1)"/>';
      h += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="' + (Math.abs(Math.cos(a)) < 0.3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end') + '">' + x[1] + '</text>';
    });
    var pts = radarPts(dm, R0);
    h += '<defs><linearGradient id="crRg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8FB8FF" stop-opacity=".55"/><stop offset="1" stop-color="#FF9FCF" stop-opacity=".45"/></linearGradient></defs>';
    h += '<polygon id="cr-radar-poly" points="' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="url(#crRg)" stroke="#C2B0FF" stroke-width="2" stroke-linejoin="round"/>';
    h += pts.map(function (p, i) { return '<circle data-rd="' + i + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="#fff"/>'; }).join('');
    return h + '</svg>';
  }
  function updateRadar() {
    var poly = $('#cr-radar-poly'); if (!poly) return;
    var pts = radarPts(S.d.dims, 104);
    poly.setAttribute('points', pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '));
    pts.forEach(function (p, i) { var c = $('[data-rd="' + i + '"]'); if (c) { c.setAttribute('cx', p[0].toFixed(1)); c.setAttribute('cy', p[1].toFixed(1)); } });
  }

  // ---------- 社交名片、預覽 ----------
  function socialCard(small) {
    var d = S.d, s = d.social, t = THEME[s.theme] || THEMES[0], nick = s.nick || d.name || '角色暱稱', id = s.id || 'your.id';
    var alpha = clamp(Number(s.alpha) || 75, 30, 100) / 100;
    return '<div class="cr-social" style="color:' + t.ink + '"><span class="bg" style="background:' + t.bg + ';opacity:' + alpha.toFixed(2) + '"></span>' +
      '<div class="in"><div style="min-width:0;flex:1"><div class="nm" data-live="social.nick" data-fb="' + esc(d.name || '角色暱稱') + '">' + esc(nick) + '</div><div class="id">@<span data-live="social.id" data-fb="your.id">' + esc(id) + '</span></div>' +
      '<div class="sg" data-live="social.sig" data-fb="寫一句個人簽名">' + esc(s.sig || '寫一句個人簽名') + '</div></div><span class="av" data-img="' + esc(d.avatar) + '"><span class="mono">' + mono(d.name) + '</span></span></div>' +
      (small ? '' : '<div class="tabs" style="background:' + t.bar + '"><span>朋友圈</span><span>相簿</span><span>收藏</span></div>') +
      '<div class="ft">' + (s.private ? '私人帳號 · 僅好友可見' : '公開帳號') + ' · AI 虛擬角色</div></div>';
  }
  function historyPreview(d) {
    if (!Array.isArray(d.history) || !d.history.length) return '';
    try {
      var plan = window.parent.ywHistoryPreview(d.history);
      var summary = '預計匯入 ' + plan.count + ' / ' + d.history.length + ' 則聊天記錄';
      if (!plan.changes.length) return '<p class="cr-note">' + summary + '</p>';
      return '<details class="cr-warn"><summary>' + summary + ' · 查看處理明細</summary>' +
        plan.changes.map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('') + '</details>';
    } catch (e) { return '<p class="cr-warn">目前無法預覽聊天記錄，請先確認匯入內容。</p>'; }
  }
  function charCard() {
    var d = S.d, sub = [d.gender && d.gender !== '未設定' ? d.gender : '', d.age ? d.age + ' 歲' : '', d.occupation].filter(Boolean).join(' · ');
    var tags = d.tags.slice(0, 4).concat(d.mbti ? [d.mbti] : []);
    return '<div class="cr-pc"><span class="av" data-img="' + esc(d.avatar) + '"><span class="mono">' + mono(d.name) + '</span></span><span style="min-width:0;flex:1"><b>' + esc(d.name || '還沒有名字') + '</b><small>' + esc(sub || '身份還沒設定') + '</small>' +
      (tags.length ? '<div class="cr-tags">' + tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '') + '</span></div>' +
      (d.intro ? '<p style="margin:12px 2px 0;font-size:13px;line-height:20px;color:#D5DDF5">' + esc(clip(d.intro, 120)) + '</p>' : '');
  }
  function chatPreview() {
    var d = S.d, op = d.opening.trim() || '（第一句話還沒寫：可以自己寫，或按「AI 寫第一句」）';
    return '<div class="cr-chatpv"><div style="display:flex;align-items:center;gap:8px"><span class="cr-bub" style="margin:0"><span class="a" data-img="' + esc(d.avatar) + '"><span class="mono">' + mono(d.name) + '</span></span></span><b style="font-size:14px">' + esc(d.name || '角色') + '</b><small style="color:#7FE3BD;font-size:11px">在線</small></div>' +
      op.split(/\n+/).slice(0, 4).map(function (l) { return '<div class="cr-bub"><span class="a" style="visibility:hidden"></span><p>' + esc(l) + '</p></div>'; }).join('') +
      '<div class="cr-bub me"><p>' + esc(d.callUser ? '嗨，' + d.name + '！' : '嗨～') + '</p></div></div>';
  }

  // ---------- 畫面 ----------
  function render() {
    var sc = main.scrollTop, key = S.view + ':' + (S.view === 'quick' ? S.d.step : S.view === 'adv' ? S.d.sec : '');
    var keep = S.lastKey === key;
    S.lastKey = key;
    main.classList.toggle('nofoot', !/^(quick|adv|script)$/.test(S.view));
    main.classList.toggle('withnav', S.view === 'adv');
    var oldNav = $('.cr-nav'); if (oldNav) oldNav.remove();
    if (S.view === 'entry') renderEntry();
    else if (S.view === 'quick') renderQuick();
    else if (S.view === 'adv') renderAdv();
    else if (S.view === 'import') renderImport();
    else if (S.view === 'drafts') renderDrafts();
    else if (S.view === 'templates') renderTemplates();
    else if (S.view === 'history') renderHistory();
    else if (S.view === 'done') renderDone();
    else if (EXT.views[S.view]) EXT.views[S.view]();
    paintImgs();
    mountVoice();
    if (keep) main.scrollTop = sc; else { main.scrollTop = 0; var c = main.firstElementChild; if (c && !REDUCE) { c.classList.remove('cr-fade'); void c.offsetWidth; c.classList.add('cr-fade'); } }
  }
  function topBar(left, title, sub, right) {
    // 副標只在有中文時顯示（英文大寫小字不再輸出）
    if (sub && !/[\u4e00-\u9fff]/.test(sub)) sub = '';
    bar.innerHTML = left + '<span class="t"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (right || '<span style="width:42px;flex:none"></span>');
  }
  function backBtn(label) { return '<button type="button" class="cr-ib" data-act="back" aria-label="' + esc(label || '返回') + '">' + svg(IC.back) + '</button>'; }

  function renderEntry() {
    var nd = drafts().length, nh = lsGet(HKEY, []).length, ns = (lsGet('warmth.scripts', []) || []).length;
    topBar(S.first ? '<button type="button" class="cr-ib" data-act="later" aria-label="返回主畫面（先逛逛，之後再建立）">' + svg(IC.close) + '</button>' : backBtn('返回'), '開始創作', 'CREATE', S.first ? '<button type="button" class="cr-pill" data-act="later">先逛逛</button>' : '');
    // 一格：圖示＋標題＋一行說明（兩欄排；很窄的螢幕變一欄）
    var tile = function (act, ic, c1, c2, zh, desc, time) {
      return '<button type="button" class="cr-tile" data-act="' + act + '"><span class="ic" style="background:linear-gradient(140deg,' + c1 + ',' + c2 + ')">' + svg(ic) + '</span>' +
        (time ? '<span class="time">' + time + '</span>' : '') + '<b>' + zh + '</b><small>' + desc + '</small><span class="chev" aria-hidden="true">' + svg(IC.next) + '</span></button>';
    };
    main.innerHTML = '<div><div class="cr-hero"><h1>' + (S.first ? '建立你的角色' : '開始創作') + '</h1><p>' + (S.first ? '進入手機之前，先讓一個人住進來吧。' : '建立角色、寫劇本，或把別的地方的角色帶進來；寫到一半會自動存成草稿。') + '</p></div>' +
      '<button type="button" class="cr-way" data-act="aiwiz"><span class="ic" style="background:linear-gradient(140deg,rgba(143,184,255,.85),rgba(255,159,207,.8))">' + svg(IC.bot) + '</span><span class="tx"><b>AI 創作助手</b><small>從一個靈感出發，生成角色卡或劇本</small></span><span class="chev" aria-hidden="true">' + svg(IC.next) + '</span></button>' +
      '<div class="cr-grid">' +
      tile('quick', IC.quick, 'rgba(143,184,255,.8)', 'rgba(194,176,255,.75)', '快速創建', '填基本資料，AI 幫忙補完', '1–3 分鐘') +
      tile('adv', IC.who, 'rgba(194,176,255,.8)', 'rgba(255,159,207,.75)', '詳細創建', '人設、頭像、開場白與專屬美化') +
      tile('ds', IC.whale, 'rgba(110,150,255,.85)', 'rgba(127,227,214,.7)', '從 DeepSeek 匯入', '匯出包 ZIP／JSON 或貼上聊天') +
      tile('import', IC.up, 'rgba(127,227,214,.75)', 'rgba(143,184,255,.75)', '匯入角色卡', 'PNG／JSON／PDF／Word 都行') +
      tile('scnew', IC.book, 'rgba(255,190,150,.8)', 'rgba(255,159,207,.75)', '新建劇本', '寫乙女設定與互動劇情') +
      tile('scimp', IC.up, 'rgba(255,159,207,.75)', 'rgba(194,176,255,.75)', '匯入劇本', 'JSON／PDF／Word／TXT 都行') +
      '</div>' +
      (EXT.views.cslist ? '<button type="button" class="cr-way" data-act="cslist"><span class="ic" style="background:linear-gradient(140deg,rgba(127,227,214,.8),rgba(143,184,255,.8))">' + svg(IC.adv) + '</span><span class="tx"><b>我的角色・角色設定</b><small>改已經建好的角色：名字、頭像、人設、說話方式</small></span><span class="chev" aria-hidden="true">' + svg(IC.next) + '</span></button>' : '') +
      '<div class="cr-links"><button type="button" data-act="drafts">我的草稿' + (nd ? '<b>' + nd + '</b>' : '') + '</button><i></i><button type="button" data-act="scripts">我的劇本' + (ns ? '<b>' + ns + '</b>' : '') + '</button><i></i><button type="button" data-act="templates">角色模板</button><i></i><button type="button" data-act="history">創建紀錄' + (nh ? '<b>' + nh + '</b>' : '') + '</button></div>' +
      '<p class="cr-note">快速和詳細可以隨時切換，填好的內容都會留著；不需要的部分直接跳過也能建立。</p>' +
      (S.first ? '<button type="button" class="cr-quiet" data-act="noauto">之後打開手機時不要再自動跳出來</button>' : '') + '</div>';
    foot.innerHTML = '';
  }

  // ----- 快速創建 -----
  function renderQuick() {
    var d = S.d, st = d.step, T = STEPS[st];
    topBar(backBtn(st ? '上一步' : '回到入口'), '快速創建', T[1], '<span class="cr-pill saved" data-saved>' + (draftLabel(d)) + '</span>');
    var h = '<div><div class="cr-prog" aria-hidden="true">' + STEPS.map(function (x, i) { return '<i class="' + (i <= st ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      '<div class="cr-step-h"><small>' + (st + 1) + ' / ' + STEPS.length + '</small><h2>' + T[0] + '</h2><p>' + T[2] + '</p></div>';
    if (st === 0) {
      h += '<div class="cr-card">' + avatarBlock() +
        F('角色姓名', inp('name', '輸入角色姓名或暱稱', { max: 40 }), { req: true }) +
        '<div class="cr-2"><div class="cr-f"><span>性別</span>' + sel('gender', GENDERS) + '</div>' + F('年齡', inp('age', '角色年齡', { max: 10, mode: 'numeric' })) + '</div>' +
        F('身份／職業', inp('occupation', '例如：學生、畫家、仿生人', { max: 60 })) +
        F('人格標籤・可複選', chipsMulti('tags', TAGS, TAG_MAX), { div: true, em: '最多 ' + TAG_MAX + ' 個' }) + '</div>' +
        '<div class="cr-card">' + F('初始關係', radios('rel', RELS, 'rel', 'two'), { div: true }) +
        relTextField(d) + '<div data-relwarn>' + relWarn() + '</div>' +
        sw('growth', '養成模式', d.growth ? '開著：親密度慢慢累積，關係一階一階往前走，通話、紅包等功能跟著解鎖' : '關了：通話、視訊、紅包、看手機都不用等親密度解鎖（手機設成要先問過的話，還是要先問 TA）') + '</div>';
    } else if (st === 1) {
      h += '<div class="cr-card">' + F('角色簡介', area('intro', 'TA 是怎樣的人？寫一兩句也可以，按「AI 幫我寫」會幫你補完…', { rows: 4, max: 800 })) +
        F('興趣', tagIn('interests', '輸入後按加入，例如：雨天', 12, shuffle(R.likes)), { div: true }) +
        F('說話風格', sel('style', STYLES)) +
        F('口頭禪', tagIn('catchphrases', '例如：真拿你沒辦法', CP_MAX, R.phrases), { div: true, em: '最多 ' + CP_MAX + ' 個' }) +
        F('TA 怎麼叫你', inp('callUser', '例如：你、小笨蛋、學妹、你的名字', { max: 20 })) + '</div>' +
        '<div class="cr-card">' + attachBlock() + '</div>' +
        '<div class="cr-card">' + F('角色的聲音', '<div data-vsum>' + voiceSummary(d) + '</div>', { div: true }) + '</div>';
    } else if (st === 2) {
      h += socialCard() +
        '<div class="cr-card" style="margin-top:12px">' + F('朋友圈顯示名稱', inp('social.nick', d.name || '例如：眠川。', { max: 24 })) +
        F('帳號 ID', inp('social.id', 'nemukawa_', { max: 24 }), { hint: '英文、數字、點和底線；只是角色在 ANGEL.NET 的名字' }) +
        F('個人簽名', area('social.sig', '把日常收藏在無人知曉的地方。', { rows: 2, max: 60 })) +
        '<button type="button" class="cr-btn ai" style="width:100%;margin-top:12px" data-act="names">' + svg(IC.spark) + 'AI 想 10 組名字和簽名</button></div>' +
        '<div class="cr-card">' + F('朋友圈主題', '<div class="cr-themes" role="radiogroup">' + THEMES.map(function (t) { return '<button type="button" role="radio" class="cr-theme" data-act="theme" data-v="' + t.k + '" aria-checked="' + (d.social.theme === t.k) + '"><span style="background:' + t.bg + '"></span>' + t.n + '</button>'; }).join('') + '</div>', { div: true }) +
        '<div style="margin-top:14px">' + slider('social.alpha', '卡片透明度參數', '', '', 40, 100, 1, function (v) { return v + '%'; }) + '</div>' +
        sw('social.private', '設為私人帳號', '只有好友看得到 TA 的朋友圈') + '</div>';
    } else {
      h += '<div class="cr-card">' + charCard() + '</div>' +
        '<div class="cr-card">' + sec('聊天預覽') + chatPreview() +
        F('TA 傳給你的第一句話', area('opening', '例如：……在嗎。剛畫完一張稿子，想給第一個人看。', { rows: 3, max: 300 }), { hint: '換行就是分開傳的訊息；不寫的話 TA 會等你先開口' }) +
        '<button type="button" class="cr-btn ai sm" style="width:100%;margin-top:10px" data-act="ai" data-scope="opening">' + svg(IC.spark) + 'AI 寫第一句話</button></div>' +
        '<div class="cr-card">' + sec('朋友圈預覽') + socialCard(true) +
        '<div class="cr-post"><b>' + esc(d.social.nick || d.name || '角色') + '</b><div style="margin-top:4px;color:#C9D3EE">' + esc(d.social.sig || '今天也有好好生活。') + '</div><div class="ph" style="background:' + (THEME[d.social.theme] || THEMES[0]).bg + '"></div></div></div>' +
        shareCard() +
        '<p class="cr-note">建好之後還能改：在聊天室點 TA 的頭像 →「角色設定」。想寫更多（人生時間軸、對話範例、自主行為、防 OOC…）可以 <button type="button" class="cr-quiet" style="display:inline;margin:0" data-act="toAdv">切到詳細創建</button>，內容都會帶過去。</p>';
    }
    main.innerHTML = h + '</div>';
    var last = st === STEPS.length - 1, busyAI = S.busy === 'ai';
    foot.innerHTML = '<div class="row">' +
      '<button type="button" class="cr-btn sm ai" data-act="ai" data-scope="step"' + (busyAI ? ' disabled' : '') + '>' + (busyAI ? '<span class="spin"></span>' : svg(IC.spark)) + 'AI 幫我寫</button>' +
      '<button type="button" class="cr-btn sm" data-act="random">' + svg(IC.dice) + '隨機</button>' +
      (last ? '<button type="button" class="cr-btn sm" data-act="toAdv">' + svg(IC.adv) + '詳細創建</button>' : '<button type="button" class="cr-btn sm" data-act="skip">稍後設定</button>') + '</div>' +
      '<div class="row">' + (last
        ? '<button type="button" class="cr-btn p" data-act="create"' + (S.busy === 'create' ? ' disabled' : '') + '>' + (S.busy === 'create' ? '<span class="spin"></span>建立中…' : svg(IC.spark) + '確認創建') + '</button>'
        : '<button type="button" class="cr-btn p" data-act="next">下一步：' + STEPS[st + 1][0] + '</button>') + '</div>';
  }

  // ----- 詳細創建（角色工作室） -----
  function secIndex(k) { for (var i = 0; i < SECS.length; i++) if (SECS[i][0] === k) return i; return 0; }
  function secDone(k) {
    var d = S.d;
    switch (k) {
      case 'basic': return !!d.name.trim();
      case 'look': return !!(d.appearance || d.outfit);
      case 'persona': return d.tags.length > 0 || !!d.mbti || !!d.intro.trim();
      case 'life': return !!d.background.trim() || d.timeline.some(function (x) { return x.t.trim(); });
      case 'speech': return d.catchphrases.length > 0 || !!d.callUser || d.examples.length > 0;
      case 'voice': return !isAutoVoice(d) || !!(d.vt && Object.keys(d.vt).length);
      case 'rel': return d.circle.length > 0;
      case 'habit': return d.interests.length > 0;
      case 'mem': return d.memories.some(function (m) { return m.trim(); });
      case 'social': return !!(d.social.nick || d.social.id);
      case 'world': return !!d.worldNote.trim();
      case 'ooc': return d.neverDo.length > 0 || d.rules.length > 0 || !!d.opening.trim();
      default: return false;
    }
  }
  function renderAdv() {
    var d = S.d, i = secIndex(d.sec), S0 = SECS[i], ED = S.edit && EXT.editChrome ? EXT.editChrome() : null;
    if (ED) topBar(backBtn('回到角色設定'), S0[1], ED.sub, ED.pill);
    else topBar(backBtn('回到入口'), S0[1], 'CHARACTER STUDIO', '<button type="button" class="cr-pill p" data-act="create"' + (S.busy === 'create' ? ' disabled' : '') + '>' + (S.busy === 'create' ? '建立中…' : '建立') + '</button>');
    var nav = document.createElement('nav');
    nav.className = 'cr-nav'; nav.setAttribute('aria-label', '分節');
    nav.innerHTML = SECS.map(function (x) { return '<button type="button" data-act="sec" data-v="' + x[0] + '" aria-current="' + (x[0] === d.sec) + '" class="' + (secDone(x[0]) ? 'done' : '') + '">' + x[1] + '</button>'; }).join('');
    root.insertBefore(nav, main.nextSibling);
    var cur = nav.querySelector('[aria-current="true"]');
    if (cur) { try { nav.scrollLeft = Math.max(0, cur.offsetLeft - 140); } catch (e) { /* 略過 */ } }
    var h = '<div><div class="cr-step-h"><small>' + (i + 1) + ' / ' + SECS.length + '</small><h2>' + S0[1] + '</h2>' + '<p><span data-saved>' + (ED ? ED.state : draftLabel(d)) + '</span></p></div>';
    if (!ED) h += historyPreview(d);
    var pending = pendingBooks.get(d);
    if (!ED && pending) h += '<div class="cr-card"><label><input type="checkbox" data-pending-book' + (pending.enabled ? ' checked' : '') + '> 建立時匯入世界書為停用草稿</label><p class="cr-hint">世界書只保留在本次編輯中，不寫入角色草稿。離開後請重新選取來源卡。</p></div>';
    h += advSection(d.sec);
    if (ED && ED.after) h += ED.after(d.sec);
    if (ED?.backup) h += ED.backup;
    if (i === SECS.length - 1 && !ED) h += shareCard();
    main.innerHTML = h + '</div>';
    var nx = SECS[i + 1], busyAI = S.busy === 'ai';
    if (ED) { foot.innerHTML = ED.foot(i > 0 ? SECS[i - 1] : null, nx || null); return; }
    foot.innerHTML = '<div class="row">' +
      (i > 0 ? '<button type="button" class="cr-btn sm" data-act="sec" data-v="' + SECS[i - 1][0] + '">' + svg(IC.back) + '上一節</button>' : '<button type="button" class="cr-btn sm" data-act="toQuick">' + svg(IC.quick) + '快速創建</button>') +
      '<button type="button" class="cr-btn sm ai" data-act="ai" data-scope="sec"' + (busyAI ? ' disabled' : '') + '>' + (busyAI ? '<span class="spin"></span>' : svg(IC.spark)) + 'AI 補完這一節</button>' +
      '<button type="button" class="cr-btn sm" data-act="preview">' + svg(IC.eye) + '預覽</button></div>' +
      '<div class="row">' + (nx ? '<button type="button" class="cr-btn p" data-act="sec" data-v="' + nx[0] + '">下一步：' + nx[1] + '</button>' : '<button type="button" class="cr-btn p" data-act="create"' + (S.busy === 'create' ? ' disabled' : '') + '>' + svg(IC.spark) + '建立角色</button>') + '</div>';
  }
  function listEd(path, fields, addLabel, max, numbered) {
    var L = get(path) || [];
    var h = '<div class="cr-list">' + L.map(function (row, i) {
      var inner = fields.map(function (f) {
        var p = path + '.' + i + (f[0] ? '.' + f[0] : '');
        var v = f[0] ? (row || {})[f[0]] : row;
        var ml = f[3] ? ' maxlength="' + f[3] + '"' : '';
        if (f[2] === 'area') return '<textarea class="cr-in" data-f="' + p + '" rows="' + (f[3] > 300 ? 4 : 2) + '" placeholder="' + esc(f[1]) + '"' + ml + '>' + esc(v || '') + '</textarea>';
        return '<input class="cr-in" data-f="' + p + '" value="' + esc(v || '') + '" placeholder="' + esc(f[1]) + '"' + ml + ' autocomplete="off">';
      }).join('');
      return '<div class="cr-li">' + (numbered ? '<div class="tl"><i>' + (i + 1) + '</i>' + esc(typeof numbered === 'function' ? numbered(row, i) : '') + '</div>' : '') + inner +
        '<button type="button" class="del" data-act="ldel" data-f="' + path + '" data-i="' + i + '" aria-label="刪掉這一條">' + svg(IC.close) + '</button></div>';
    }).join('') + '</div>';
    if (!max || L.length < max) h += '<button type="button" class="cr-add" data-act="ladd" data-f="' + path + '">＋ ' + addLabel + '</button>';
    return h;
  }
  // 秘密：前三個由淺到深（關係越好越願意說）；之後是自己加的，最多 SECRET_MAX 個、每個 SECRET_LEN 字。TA 會照順序一個一個找機會說出來
  function secretsEd(d) {
    var L = d.secrets, PH = ['淺：例如偷偷收藏你的照片', '中：例如以前放棄過一個夢想', '深：例如一個從沒告訴別人的過去'], NM = ['淺', '中', '深'];
    var h = '<p class="cr-hint" style="margin-top:-4px">由淺到深三個，也可以自己再加（最多 ' + SECRET_MAX + ' 個、每個 ' + SECRET_LEN + ' 字）：關係越好，TA 越願意照順序說出來。</p><div class="cr-list">';
    h += L.map(function (t, i) {
      return '<div class="cr-li"><div class="tl"><i>' + (i + 1) + '</i>' + (i < 3 ? NM[i] : '自訂秘密') + '</div>' +
        '<textarea class="cr-in" data-f="secrets.' + i + '" rows="2" maxlength="' + SECRET_LEN + '" placeholder="' + esc(i < 3 ? PH[i] : '例如：其實一直在偷偷學你喜歡的樂器') + '">' + esc(t || '') + '</textarea>' +
        (i >= 3 ? '<button type="button" class="del" data-act="ldel" data-f="secrets" data-i="' + i + '" aria-label="刪掉這個秘密">' + svg(IC.close) + '</button>' : '') + '</div>';
    }).join('') + '</div>';
    if (L.length < SECRET_MAX) h += '<button type="button" class="cr-add" data-act="ladd" data-f="secrets">＋ 新增自訂秘密</button>';
    return h;
  }
  function advSection(k) {
    var d = S.d, h = '';
    if (S.edit && EXT.editSec) { var eh = EXT.editSec(k); if (typeof eh === 'string') return eh; }
    if (k === 'basic') {
      h += '<div class="cr-card">' + avatarBlock() + F('姓名', inp('name', '本名、假名都可以', { max: 40 }), { req: true }) +
        '<div class="cr-2">' + F('羅馬拼音／外文名', inp('roman', 'Asagiri Rin', { max: 40 })) + F('年齡', inp('age', '23', { max: 10, mode: 'numeric' })) + '</div>' +
        '<div class="cr-2"><div class="cr-f"><span>性別</span>' + sel('gender', GENDERS) + '</div>' + F('生日', inp('birthday', '11-17', { max: 10 }), { hint: '月-日' }) + '</div>' +
        '<div class="cr-2">' + F('國籍', inp('nationality', '日本、韓國、虛構國家…', { max: 30 })) + F('住在哪', inp('city', '城市、區域', { max: 40 })) + '</div>' +
        F('職業／身份', inp('occupation', '自由插畫師', { max: 60 })) +
        '<div class="cr-2"><div class="cr-f"><span>種族</span>' + sel('species', SPECIES) + '</div>' + F('代表色', '<input class="cr-in" type="color" data-f="color" value="' + esc(d.color || '#C2B0FF') + '" style="padding:6px 10px">') + '</div>' +
        F('代表物', inp('emblem', '花、動物、寶石、物品', { max: 30 })) + '</div>';
    } else if (k === 'look') {
      h += '<div class="cr-card">' + F('外貌', area('appearance', '髮色、瞳色、身高、五官特徵、痣或胎記…', { rows: 4, max: 400 })) +
        F('穿搭', area('outfit', '日常服、工作服、睡衣、節日服裝', { rows: 2, max: 200 })) +
        F('氣質', inp('aura', '清冷、可愛、文雅、神秘…', { max: 40 })) +
        F('慣性動作', inp('habit', '撥弄頭髮、托腮、轉筆…', { max: 60 })) + '</div>';
    } else if (k === 'persona') {
      h += '<div class="cr-card">' + F('角色簡介', area('intro', 'TA 是怎樣的人？個性、習慣、在意的事…（這一段就是 TA 的人設）', { rows: 4, max: 800 })) + '</div>' +
        '<div class="cr-card">' + F('人格標籤', chipsMulti('tags', TAGS, TAG_MAX), { div: true, em: '最多 ' + TAG_MAX + ' 個' }) +
        '<div class="cr-2">' + '<div class="cr-f"><span>MBTI</span>' + sel('mbti', MBTI) + '</div>' + F('反差', inp('contrast', '例：看起來冷，其實很怕寂寞', { max: 40 })) + '</div></div>' +
        '<div class="cr-card">' + sec('多維人格') + radar(d.dims) + DIMS.map(function (x) { return slider('dims.' + x[0], x[1], x[2], x[3], 0, 100, 1); }).join('') + '<div data-dimpv>' + dimPreview(d) + '</div></div>' +
        '<div class="cr-card">' + sec('深層人格') + F('優點', area('strengths', '擅長的事、正面特質', { rows: 3, max: DEEP_LEN }), { em: '最多 ' + DEEP_LEN + ' 字' }) + F('缺點', area('flaws', '固執、健忘、容易緊張…', { rows: 3, max: DEEP_LEN }), { em: '最多 ' + DEEP_LEN + ' 字' }) +
        F('恐懼', area('fears', '孤獨、失敗、失去重要的人…', { rows: 3, max: DEEP_LEN }), { em: '最多 ' + DEEP_LEN + ' 字' }) + F('願望', area('wishes', '短期目標和長期夢想', { rows: 3, max: DEEP_LEN }), { em: '最多 ' + DEEP_LEN + ' 字' }) + '</div>' +
        '<div class="cr-card">' + attachBlock() +
        '<p class="cr-hint">這些人格分類只是虛構角色的創作參數，不是心理診斷。</p></div>';
    } else if (k === 'life') {
      h += '<div class="cr-card">' + F('背景故事', area('background', '在哪裡長大、做過什麼、現在的處境…', { rows: 6, max: BG_LEN }), { em: '最多 ' + BG_LEN + ' 字' }) + '</div>' +
        '<div class="cr-card">' + sec('人生時間軸') + '<p class="cr-hint" style="margin-top:-4px">每個節點最多 ' + TL_LEN + ' 字。</p>' + listEd('timeline', [['p', '時期（例如：大學・19–22 歲）', '', 40], ['t', '這段時間發生的事、對 TA 的影響', 'area', TL_LEN]], '新增人生事件節點', 10, true) + '</div>' +
        '<div class="cr-card">' + sec('秘密') + secretsEd(d) + '</div>';
    } else if (k === 'speech') {
      h += '<div class="cr-card">' + F('說話風格', sel('style', STYLES)) +
        '<div class="cr-2">' + F('第一人稱', inp('firstPerson', '我、僕、私、俺', { max: 8 })) + F('怎麼叫你', inp('callUser', '你、學妹…', { max: 20 })) + '</div>' +
        F('口頭禪', tagIn('catchphrases', '例如：嗯……', CP_MAX, R.phrases), { div: true, em: '最多 ' + CP_MAX + ' 個' }) +
        F('語氣', chipsOne('tone', [['', '不指定'], ['冷淡', '冷淡'], ['柔和', '柔和'], ['俏皮', '俏皮'], ['正式', '正式']]), { div: true }) +
        F('句子長度', chipsOne('length', [['short', '短句'], ['medium', '一般'], ['long', '長篇']]), { div: true }) +
        F('訊息形式', chipsOne('msgForm', ['單則', '連續多則', '自動判斷']), { div: true }) +
        F('Emoji', chipsOne('emoji', ['禁用', '少量', '自然', '大量']), { div: true }) +
        F('顏文字', inp('kaomoji', '常用的顏文字，例如 (｡•ㅅ•｡)', { max: 40 })) +
        F('敬語', chipsOne('honorific', ['隨意', '禮貌', '正式']), { div: true }) +
        F('動作描寫', chipsOne('action', ['關閉', '少量', '敘事']), { div: true, hint: '像（揉了揉眼睛）這種括號裡的動作' }) +
        F('文學程度', chipsOne('literary', ['日常口語', '帶點文藝', '小說式敘述']), { div: true }) +
        F('不會用的詞', tagIn('banned', '不符合人設的用詞', 12), { div: true }) + '</div>' +
        '<div class="cr-card">' + sec('對話範例') + '<p class="cr-hint" style="margin-top:-4px">寫幾組「你說什麼、TA 會怎麼回」：好的示範 TA 會照著學，錯誤示範 TA 會避開。</p>' + exampleEd() + '</div>';
    } else if (k === 'voice') {
      h += '<div class="cr-card">' + F('主要語言', sel('voiceLang', [['zh-TW', '中文（台灣）'], ['zh-CN', '中文（中國）'], ['ja-JP', '日本語'], ['en-US', 'English'], ['ko-KR', '한국어'], ['yue-HK', '粵語']])) +
        F('現在的聲音', '<div data-vsum data-emb>' + voiceSummary(d, true) + '</div>', { div: true }) + '</div>' +
        (VP() ? '<div class="cr-card">' + sec('挑聲音') + '<div data-vpmount="pick"></div></div>' +
          '<div class="cr-card">' + sec('調聲') + '<div data-vpmount="tune"></div></div>' : '');
    } else if (k === 'rel') {
      h += '<div class="cr-card">' + F('你們的關係', radios('rel', RELS, 'rel', 'two'), { div: true }) +
        relTextField(d) + '<div data-relwarn>' + relWarn() + '</div>' +
        sw('growth', '養成模式', d.growth ? '開著：親密度慢慢累積，關係一階一階往前走，通話、紅包等功能跟著解鎖' : '關了：通話、視訊、紅包、看手機都不用等親密度解鎖（手機設成要先問過的話，還是要先問 TA）') + '</div>' +
        '<div class="cr-card">' + sec('身邊的人') + listEd('circle', [['name', '名字'], ['role', '和 TA 的關係（媽媽、好友、同事…）'], ['line', '一句話：這個人怎樣、怎麼相處']], '新增一個人', 6) + '</div>';
    } else if (k === 'habit') {
      h += '<div class="cr-card">' + sec('每天的作息') + '<div class="cr-times">' + [['wake', '起床'], ['work', '開始工作'], ['lunch', '午餐'], ['off', '下班'], ['sleep', '睡覺']].map(function (x) { return '<label>' + x[1] + '<input type="time" data-f="routine.' + x[0] + '" value="' + esc(d.routine[x[0]] || '') + '"></label>'; }).join('') + '</div></div>' +
        '<div class="cr-card">' + F('喜歡', tagIn('interests', '喜歡的東西', 12, R.likes), { div: true }) + F('不喜歡', tagIn('dislikes', '不喜歡的東西', 12), { div: true }) + F('雷點', tagIn('landmines', '一碰就不開心的事', 6), { div: true }) + '</div>' +
        '<div class="cr-card"><div class="cr-2">' + F('收入', inp('income', '小康、拮据、富有…', { max: 20 })) + F('花錢習慣', inp('spending', '省、愛買書…', { max: 40 })) + '</div>' +
        F('家的風格', chipsOne('homeStyle', [['', '不指定'], ['cream', '奶油'], ['japanese', '日式'], ['industrial', '工業'], ['cyber', '賽博霓虹']]), { div: true }) + '</div>';
    } else if (k === 'emo') {
      h += '<div class="cr-card">' + sw('showMood', '在聊天室顯示 TA 的心情', '') + '</div>' +
        '<div class="cr-card">' + sec('平常的情緒') + MOODS.map(function (x) { return slider('mood.' + x[0], x[1], '', '', 0, 100, 1); }).join('') +
        '<div data-emopv>' + emoPreview(d) + '</div>' +
        '<p class="cr-hint">情緒會隨生活事件、休息和聊天慢慢變化，影響 TA 的語氣和想做的事；但不會用負面情緒逼你回覆、花錢或一直在線。</p></div>';
    } else if (k === 'mem') {
      h += '<div class="cr-card">' + sec('核心記憶') + '<p class="cr-hint" style="margin-top:-4px">TA 一開始就記得的事：你們的過去、重要的約定、TA 自己的經歷。建立後會寫進 TA 的長期記憶，聊再久都不會忘。</p>' +
        listEd('memories', [['', '例如：去年冬天我們在車站一起等過末班車', 'area']], '新增一條記憶', 12) + '</div>';
    } else if (k === 'auto') {
      var lockHi = !isMember();
      h += '<div class="cr-card">' + F('主動傳訊息', radios('proactive', [{ k: 'off', n: '關閉主動訊息' }, { k: 'low', n: '低頻率 · 偶爾分享' }, { k: 'normal', n: '一般 · 每天少量訊息' }, { k: 'high', n: '高頻率 · 每天常常找你', s: '每天最多 ' + HIGH_CAP + ' 次 · 會員' + (lockHi ? '才能用' : '') }, { k: 'custom', n: '自訂每天上限', s: lockHi ? '超過 ' + FREE_PRO_MAX + ' 次是會員功能' : '' }]), { div: true }) +
        (d.proactive === 'custom' ? '<div style="margin-top:12px">' + slider('cap', '每天最多主動找你幾次', '', '', 1, lockHi ? FREE_PRO_MAX : 12, 1, function (v) { return v + ' 次'; }) + '</div>' : '') +
        (lockHi && proCap(d) > FREE_PRO_MAX ? '<p class="cr-hint">高頻率（每天超過 ' + FREE_PRO_MAX + ' 次）是會員功能：你現在是' + esc(S.tierName || '初見') + '，TA 實際每天最多主動找你 ' + FREE_PRO_MAX + ' 次；開通會員就照這裡的設定。</p>' : '') + '</div>' +
        '<div class="cr-card">' + sec('TA 自己會做的事') + AUTO.filter(function (x) { return x[0] !== 'shopping'; }).map(function (x) { return sw('auto.' + x[0], x[1], x[2]); }).join('') +
        '<p class="cr-hint">這些只管 TA 自己。「誰可以主動找你」不讓 TA 主動、或暫停所有自主活動的時候，這裡開著的也一樣會停。</p></div>' +
        '<div class="cr-card">' + sw('dnd', '免打擾時段', sleepText()) + '</div>' +
        '<div class="cr-card">' + sec('聊天時的樣子') + sw('auto.shopping', '聊到購物與外出', '只寫進 TA 的人設：聊天時會說自己去逛街、吃東西、旅行。背景不會真的去做。') + '</div>';
      loadSleep();
    } else if (k === 'social') {
      h += socialCard() + '<div class="cr-card" style="margin-top:12px">' + F('朋友圈顯示名稱', inp('social.nick', d.name || '眠川。', { max: 24 })) +
        F('帳號 ID', inp('social.id', 'nemukawa_', { max: 24 })) + F('個人簽名', area('social.sig', '把日常收藏在無人知曉的地方。', { rows: 2, max: 60 })) +
        '<button type="button" class="cr-btn ai" style="width:100%;margin-top:12px" data-act="names">' + svg(IC.spark) + 'AI 帳號命名生成器（一次 10 組）</button></div>' +
        '<div class="cr-card">' + F('朋友圈主題', '<div class="cr-themes">' + THEMES.map(function (t) { return '<button type="button" role="radio" class="cr-theme" data-act="theme" data-v="' + t.k + '" aria-checked="' + (d.social.theme === t.k) + '"><span style="background:' + t.bg + '"></span>' + t.n + '</button>'; }).join('') + '</div>', { div: true }) +
        '<div style="margin-top:14px">' + slider('social.alpha', '卡片透明度參數', '', '', 40, 100, 1, function (v) { return v + '%'; }) + '</div>' + sw('social.private', '設為私人帳號', '只有好友看得到') + '</div>' +
        '<div class="cr-card">' + sec('其他帳號') + '<p class="cr-hint" style="margin-top:-4px">小帳、創作帳、音樂帳…名稱不必跟本名一樣，TA 在不同帳號會有不同的樣子。</p>' + accEd() + '</div>';
    } else if (k === 'world') {
      h += '<div class="cr-card">' + F('世界觀', sel('world', WORLDS)) + F('世界設定', area('worldNote', d.world === 'neon' ? '例如：住在新霓市白塔科技區，在維修工作室打工' : '時代、地點、規則、重要的組織或事件…', { rows: 6, max: WORLD_LEN }), { em: '最多 ' + WORLD_LEN + ' 字' }) +
        '<p class="cr-hint">也可以把角色放進餘溫的大型世界，例如新霓市。</p></div>';
    } else if (k === 'ooc') {
      h += '<div class="cr-card">' + sec('絕不會做的事') + listEd('neverDo', [['', '例如：絕不會對你說謊']], '新增一條', 3) + '</div>' +
        '<div class="cr-card">' + sec('核心規則') + '<p class="cr-hint" style="margin-top:-4px">最高優先、不能違背的人設規則，避免角色聊久了變成另一個人。</p>' + listEd('rules', [['', '例如：不管多累，回訊息都不會超過三句']], '新增一條規則', 10) + '</div>' +
        '<div class="cr-card">' + F('TA 傳給你的第一句話', area('opening', '換行就是分開傳的訊息', { rows: 3, max: 300 }), S.edit ? { hint: '建立時的第一句話已經傳出去了，那一則不會變。這裡改的，會用在把 TA 上傳到角色庫、或複製成新角色的時候。' } : undefined) + '</div>';
    }
    return h;
  }
  function exampleEd() {
    var L = S.d.examples;
    var h = '<div class="cr-list">' + L.map(function (x, i) {
      return '<div class="cr-li"><div class="tl"><i>' + (i + 1) + '</i>範例</div>' +
        '<input class="cr-in" data-f="examples.' + i + '.ctx" value="' + esc(x.ctx || '') + '" placeholder="情境（例如：你問 TA 今天做了什麼）" autocomplete="off">' +
        '<input class="cr-in" data-f="examples.' + i + '.q" value="' + esc(x.q || '') + '" placeholder="你說：今天過得怎麼樣？" autocomplete="off">' +
        '<textarea class="cr-in" data-f="examples.' + i + '.a" rows="2" placeholder="TA 回：嗯……畫了一整個下午的稿子。">' + esc(x.a || '') + '</textarea>' +
        '<div class="cr-ex"><button type="button" class="ok" data-act="exok" data-i="' + i + '" data-v="0" aria-pressed="' + !x.bad + '">好的示範</button><button type="button" class="bad" data-act="exok" data-i="' + i + '" data-v="1" aria-pressed="' + !!x.bad + '">錯誤示範</button></div>' +
        '<button type="button" class="del" data-act="ldel" data-f="examples" data-i="' + i + '" aria-label="刪掉這組範例">' + svg(IC.close) + '</button></div>';
    }).join('') + '</div>';
    if (L.length < 8) h += '<button type="button" class="cr-add" data-act="ladd" data-f="examples">＋ 新增一組對話範例</button>';
    return h;
  }
  function accEd() {
    var L = S.d.social.accounts;
    var h = '<div class="cr-list">' + L.map(function (a, i) {
      return '<div class="cr-li"><select class="cr-in" data-f="social.accounts.' + i + '.type">' + ACC_TYPES.map(function (t) { return '<option' + (t === a.type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
        '<input class="cr-in" data-f="social.accounts.' + i + '.nick" value="' + esc(a.nick || '') + '" placeholder="暱稱（例如：失眠標本室）" autocomplete="off">' +
        '<input class="cr-in" data-f="social.accounts.' + i + '.id" value="' + esc(a.id || '') + '" placeholder="帳號 ID（例如：nocturne.archive）" autocomplete="off">' +
        '<input class="cr-in" data-f="social.accounts.' + i + '.use" value="' + esc(a.use || '') + '" placeholder="用途（日記、深夜隨筆…）" autocomplete="off">' +
        '<button type="button" class="del" data-act="ldel" data-f="social.accounts" data-i="' + i + '" aria-label="刪掉這個帳號">' + svg(IC.close) + '</button></div>';
    }).join('') + '</div>';
    if (L.length < 4) h += '<button type="button" class="cr-add" data-act="ladd" data-f="social.accounts">＋ 新增一個帳號</button>';
    return h;
  }

  // ----- 匯入 -----
  function renderImport() {
    var I = S.imp || (S.imp = { text: '', parsed: null, note: '' });
    topBar(backBtn('回到入口'), '匯入已有角色', 'IMPORT', '');
    var h = '<div><div data-batch-panel>' + batchPanel() + '</div><div class="cr-step-h"><h2>把角色帶進來</h2><p>支援角色卡 PNG、JSON（SillyTavern、餘溫匯出）、PDF、Word，或直接貼上文字設定、OC 人設。</p></div>' +
      '<button type="button" class="cr-drop" data-act="impfile" style="width:100%"' + (S.busy === 'impread' ? ' disabled' : '') + '>' + (S.busy === 'impread' ? '<span class="spin"></span><b>' + esc(S.readNote || '讀取中…') + '</b>' : svg(IC.file) + '<b>選擇檔案</b><small>.png 角色卡 · .json · .pdf · .docx · .txt · .md</small>') + '</button>' +
      '<div class="cr-card" style="margin-top:12px">' + '<label class="cr-f"><span>或貼上文字設定</span><textarea class="cr-in" data-imp rows="7" placeholder="姓名：朝霧 凜\n年齡：23\n職業：自由插畫師\n性格：清冷、溫柔……\n（也可以直接貼一整段 OC 人設）">' + esc(I.text) + '</textarea></label>' +
      '<button type="button" class="cr-btn ai" style="width:100%;margin-top:10px" data-act="imptext"' + (S.busy === 'imp' ? ' disabled' : '') + '>' + (S.busy === 'imp' ? '<span class="spin"></span>整理中…' : svg(IC.spark) + '整理成角色設定') + '</button>' +
      '<p class="cr-hint">有設定 AI 模型的話會讓 AI 幫忙整理成欄位；沒有的話照「姓名：」「性格：」這種格式讀。</p></div>';
    if (I.parsed) {
      var p = I.parsed;
      h += '<div class="cr-card">' + sec('讀到的角色') + '<div class="cr-pc"><span class="av" data-img="' + esc(p.avatar) + '"><span class="mono">' + mono(p.name) + '</span></span><span style="flex:1;min-width:0"><b>' + esc(p.name || '（沒有名字）') + '</b><small>' + esc(I.note || '') + '</small></span></div>' +
        cardMapping(p) + (p.intro ? '<p data-card-intro style="margin:10px 2px 0;font-size:13px;line-height:20px;color:#D5DDF5">' + esc(clip(p.intro, 160)) + '</p>' : '') +
        '<div class="row" style="display:flex;gap:8px;margin-top:12px"><button type="button" class="cr-btn" data-act="impedit">用詳細創建檢查</button><button type="button" class="cr-btn p" data-act="impgo">直接建立</button></div></div>' + shareCard(true);
    }
    main.innerHTML = h + '</div>';
    if (I.parsed) checkCardName(I.parsed);
    foot.innerHTML = '';
  }

  // ----- 草稿、模板、紀錄 -----
  function ago(t) {
    var s = Math.max(0, (Date.now() - (t || 0)) / 1000);
    if (s < 60) return '剛剛'; if (s < 3600) return Math.floor(s / 60) + ' 分鐘前'; if (s < 86400) return Math.floor(s / 3600) + ' 小時前';
    var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }
  function renderDrafts() {
    var L = drafts();
    topBar(backBtn('回到入口'), '我的草稿', 'DRAFTS', '');
    main.innerHTML = '<div>' + (L.length ? L.map(function (d) {
      var prog = d.mode === 'adv' ? '詳細創建 · ' + ((SECS[secIndex(d.sec)] || SECS[0])[1]) : '快速創建 · 第 ' + ((d.step || 0) + 1) + ' 步';
      return '<div class="cr-row"><span class="av" data-img="' + esc(d.avatar) + '"><span class="mono">' + mono(d.name) + '</span></span><button type="button" class="tx" data-act="resume" data-id="' + esc(d.id) + '" style="text-align:left"><b>' + esc(d.name || '還沒取名的角色') + '</b><small>' + prog + ' · ' + ago(d.at) + '</small></button>' +
        '<button type="button" class="go del" data-act="ddel" data-id="' + esc(d.id) + '" aria-label="刪掉這份草稿">' + svg(IC.trash) + '</button><button type="button" class="go" data-act="resume" data-id="' + esc(d.id) + '" aria-label="繼續編輯">' + svg(IC.next) + '</button></div>';
    }).join('') : '<p class="cr-empty">還沒有草稿。<br>開始創建之後，寫到一半離開也會自動存在這裡。</p>') + '</div>';
    foot.innerHTML = '';
  }
  // 角色模板：基本模板＋官方角色庫（女性角色庫／男性角色庫，資料在 os/roster*.js）
  function tr(k, fb) { try { return window.WarmthI18n ? WarmthI18n.t(k, fb) : fb; } catch (e) { return fb; } }
  function renderTemplates() {
    var RS = window.WarmthRoster, tab = S.tplTab || 'basic';
    if (!RS && tab !== 'basic') tab = 'basic';
    topBar(backBtn('回到入口'), tr('roster.title', '角色模板'), 'TEMPLATES', '');
    var tabs = RS ? '<div class="cr-chips cr-rtabs" role="tablist" style="margin:0 6px 12px">' + [['basic', tr('roster.tab.basic', '基本模板')], ['women', tr('roster.tab.women', '女性角色庫')], ['men', tr('roster.tab.men', '男性角色庫')]].map(function (x) {
      var n = x[0] === 'basic' ? TEMPLATES.length : RS.list(x[0]).length;
      return '<button type="button" class="cr-chip" role="tab" data-act="tpltab" data-t="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '" aria-selected="' + (tab === x[0]) + '">' + esc(x[1]) + ' <small style="opacity:.6">' + n + '</small></button>';
    }).join('') + '</div>' : '';
    var body;
    if (tab === 'basic') {
      body = '<p class="cr-note" style="margin:0 6px 12px;text-align:left">' + esc(tr('roster.note.basic', '挑一個當起點，所有內容都可以再改。')) + '</p>' + TEMPLATES.map(function (t, i) {
        var th = THEME[(t.d.social || {}).theme] || THEMES[0];
        return '<div class="cr-row"><span class="av" style="background:' + th.bg + ';color:' + th.ink + '">' + mono(t.n) + '</span><button type="button" class="tx" data-act="tpl" data-i="' + i + '" style="text-align:left"><b>' + esc(t.n) + '</b><small>' + esc(t.s) + '</small></button>' +
          '<button type="button" class="go" data-act="tpl" data-i="' + i + '" aria-label="用這個模板">' + svg(IC.next) + '</button></div>';
      }).join('');
    } else {
      body = '<p class="cr-note" style="margin:0 6px 12px;text-align:left">' + esc(tr('roster.note.lib', '官方角色：每位都有自己的人格核心、外貌、聲線、生活作息、家人朋友與故事線。挑一位之後，所有內容都還能再改。')) + '</p>' + RS.list(tab).map(function (e) {
        return '<div class="cr-row"><span class="av" style="background:none;border-radius:50%;overflow:hidden">' + RS.avatar(e, 50) + '</span><button type="button" class="tx" data-act="rtpl" data-id="' + esc(e.id) + '" style="text-align:left"><b>' + esc(e.n) + ' <small style="display:inline;opacity:.6;font-weight:600">' + esc(String(e.age)) + '</small></b><small>' + esc(e.s) + '</small></button>' +
          '<button type="button" class="go" data-act="rtpl" data-id="' + esc(e.id) + '" aria-label="' + esc(tr('roster.use', '用這位角色')) + '：' + esc(e.n) + '">' + svg(IC.next) + '</button></div>';
      }).join('');
    }
    main.innerHTML = '<div>' + tabs + body + '</div>';
    foot.innerHTML = '';
  }
  function renderHistory() {
    var L = lsGet(HKEY, []);
    topBar(backBtn('回到入口'), '創建紀錄', 'HISTORY', '');
    main.innerHTML = '<div>' + (L.length ? L.map(function (x) {
      return '<div class="cr-row"><span class="av" data-img="' + esc(x.avatar || '') + '"><span class="mono">' + mono(x.name) + '</span></span><span class="tx"><b>' + esc(x.name) + '</b><small>' + esc((x.how || '建立') + ' · ' + ago(x.at)) + '</small></span>' +
        (x.id && EXT.acts.cset ? '<button type="button" class="go" data-act="cset" data-id="' + esc(x.id) + '" aria-label="' + esc(x.name) + ' 的角色設定">' + svg(IC.adv) + '</button>' : '') +
        (x.conv ? '<button type="button" class="go" data-act="chat" data-conv="' + esc(x.conv) + '" aria-label="跟 ' + esc(x.name) + ' 聊天">' + svg(IC.chat) + '</button>' : '') + '</div>';
    }).join('') : '<p class="cr-empty">還沒有用這裡建立過角色。</p>') + '</div>';
    foot.innerHTML = '';
  }
  function renderDone() {
    var x = S.done || {};
    topBar('<span style="width:42px;flex:none"></span>', '建立完成', 'WELCOME', '');
    main.innerHTML = '<div class="cr-done"><div class="av" data-img="' + esc(x.avatar || '') + '"><span class="mono">' + mono(x.name) + '</span></div><h2>' + esc(x.name) + ' 住進來了</h2>' +
      '<p>' + (x.opening ? 'TA 已經傳了第一句話給你。' : '去打個招呼吧。') + (x.growth === false ? '養成模式關著：通話、視訊都可以直接用。' : '關係會跟著你們的相處慢慢往前走。') + '</p>' +
      (x.id && EXT.acts.cset ? '<p class="cr-note">之後想改名字、頭像、人設，按下面的「角色設定」；在聊天室點 TA 的頭像也找得到。</p>' : '') +
      (x.bookCount ? '<p class="cr-note">已匯入世界書草稿 ' + x.bookCount + ' 條，確認後可到世界書啟用。</p>' : '') +
      (x.failedMemories ? '<p class="cr-warn" role="alert">角色已建立，有 ' + x.failedMemories + ' 則初始記憶未確認寫入。請到記憶館核對後補上，不必重新建立角色。</p>' : '') +
      (x.truncated ? '<p class="cr-warn">聊天記錄截短 ' + x.truncated + ' 則。</p>' : '') +
      (x.skipped || x.redacted ? '<p class="cr-warn">聊天記錄略過 ' + (x.skipped || 0) + ' 則，遮蔽敏感內容 ' + (x.redacted || 0) + ' 則。</p>' : '') +
      (x.hist ? '<p class="cr-note">已經把 ' + x.hist + ' 則聊天記錄帶進你們的對話，TA 會接著聊下去。</p>' : x.histErr ? '<p class="cr-warn">' + esc(x.histErr) + '（角色已經建好）</p>' : '') +
      (x.share === 'wait' ? '<p class="cr-note" data-pubst="wait">正在公開到角色庫…</p>'
        : x.share === 'ok' ? '<p class="cr-note" data-pubst="ok">已經公開到角色庫：其他玩家在「角色庫」看得到 TA。想下架，到「角色設定」。</p>'
        : x.share === 'review' ? '<p class="cr-note" data-pubst="review">已經送到角色庫：TA 是戀愛向、看起來像未成年或二創，要等營運看過才會上架。想收回，到「角色設定」。</p>'
        : x.share === 'login' ? '<p class="cr-note" data-pubst="login">' + esc(x.shareMsg) + '</p>'
        : x.share === 'fail' ? '<p class="cr-warn" data-pubst="fail">' + esc(x.shareMsg) + '</p>' : '') +
      '<div style="display:flex;flex-direction:column;gap:10px;margin:30px 10px 0"><button type="button" class="cr-btn p" data-act="chat" data-conv="' + esc(x.conv || '') + '">' + svg(IC.chat) + '開始聊天</button>' +
      (x.id && EXT.acts.cset ? '<button type="button" class="cr-btn" data-act="cset" data-id="' + esc(x.id) + '">' + svg(IC.adv) + '角色設定</button>' : '') +
      '<button type="button" class="cr-btn" data-act="again">' + svg(IC.plus) + '再建立一個角色</button><button type="button" class="cr-btn" data-act="home">' + svg(IC.home) + '回主畫面</button></div></div>';
    foot.innerHTML = '';
  }

  // ---------- 底部面板 ----------
  function openSheet(html, focusSel) {
    sheet.innerHTML = '<div class="card"><div class="grab" aria-hidden="true"></div>' + html + '</div>';
    sheet.hidden = false; sheet.classList.add('in'); void sheet.offsetWidth; sheet.classList.remove('in');
    paintImgs();
    var f = focusSel ? sheet.querySelector(focusSel) : sheet.querySelector('button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.classList.add('in');
    setTimeout(function () { sheet.hidden = true; sheet.classList.remove('in'); sheet.innerHTML = ''; S.sheet = null; }, REDUCE ? 0 : 240);
  }
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });

  // ---------- AI：補完（先列出來，勾選的才填） ----------
  var SCOPES = {
    q0: ['name', 'gender', 'age', 'occupation', 'tags'],
    q1: ['intro', 'interests', 'catchphrases', 'callUser', 'style'],
    q2: ['social'],
    q3: ['opening', 'appearance', 'background', 'contrast', 'secrets', 'routine', 'circle', 'dislikes', 'landmines', 'neverDo'],
    basic: ['name', 'gender', 'age', 'occupation', 'birthday', 'city'],
    look: ['appearance'], persona: ['tags', 'contrast', 'dims'], life: ['background', 'secrets'], speech: ['catchphrases', 'callUser', 'style'],
    voice: [], rel: ['circle'], habit: ['routine', 'interests', 'dislikes', 'landmines', 'income', 'spending'], emo: [], mem: [], auto: [],
    social: ['social'], world: [], ooc: ['neverDo', 'opening'],
    opening: ['opening']
  };
  var LABEL = { name: '名字', gender: '性別', age: '年齡', occupation: '職業／身份', tags: '人格標籤', contrast: '反差', intro: '角色簡介', interests: '興趣', catchphrases: '口頭禪', callUser: '怎麼叫你', style: '說話風格', appearance: '外貌', background: '背景故事', secrets: '秘密', routine: '作息', circle: '身邊的人', dislikes: '不喜歡', landmines: '雷點', neverDo: '絕不會做的事', opening: '第一句話', birthday: '生日', city: '住在哪', dims: '人格參數', income: '收入', spending: '花錢習慣' };
  function fromGen(r) {
    var x = {}, dt = (r && r.data) || {};
    if (r && r.name) x.name = String(r.name);
    if (dt.gender) x.gender = /女/.test(dt.gender) ? '女' : /男/.test(dt.gender) ? '男' : '其他';
    if (dt.age) x.age = String(dt.age);
    if (dt.occupation) x.occupation = dt.occupation;
    if (dt.tags && dt.tags.core && dt.tags.core.length) x.tags = dt.tags.core.slice(0, TAG_MAX);
    if (dt.tags && dt.tags.contrast) x.contrast = dt.tags.contrast;
    if (dt.persona) x.intro = dt.persona;
    if (dt.likes && dt.likes.length) x.interests = dt.likes.slice(0, 12);
    if (dt.dislikes && dt.dislikes.length) x.dislikes = dt.dislikes.slice(0, 12);
    if (dt.landmines && dt.landmines.length) x.landmines = dt.landmines.slice(0, 6);
    if (dt.speech) { if (dt.speech.catchphrases && dt.speech.catchphrases.length) x.catchphrases = dt.speech.catchphrases.slice(0, CP_MAX); if (dt.speech.callUser) x.callUser = dt.speech.callUser; }
    if (dt.appearance) x.appearance = dt.appearance;
    if (dt.background) x.background = dt.background;
    if (dt.secrets && dt.secrets.length) x.secrets = dt.secrets.map(function (s) { return clip(typeof s === 'string' ? s : s.text, SECRET_LEN); }).filter(Boolean).slice(0, SECRET_MAX);
    if (dt.routine && dt.routine.wake) x.routine = dt.routine;
    if (dt.circle && dt.circle.length) x.circle = dt.circle.map(function (c) { return { name: c.name || '', role: c.role || '', line: c.personaLine || '' }; });
    if (dt.opening) x.opening = dt.opening;
    if (dt.birthday) x.birthday = dt.birthday;
    if (dt.district) x.city = dt.district;
    if (dt.neverDo && dt.neverDo.length) x.neverDo = dt.neverDo.slice(0, 3);
    if (dt.economy) { if (dt.economy.incomeTier) x.income = dt.economy.incomeTier; if (dt.economy.spending) x.spending = dt.economy.spending; }
    if (dt.personality) { var p = dt.personality; x.dims = Object.assign({}, S.d.dims, { rat: p.rational, hum: p.humor, emo: p.candor, soc: p.clingy, stab: clamp(Math.round(40 + (p.empathy || 50) * 0.3), 0, 100) }); }
    // 存成數字的多維人格、平常的情緒（2026-12-17）優先：有就照它
    var dn = pick100(dt.dims, DIM_KEYS), mn = pick100(dt.emotionBase, MOOD_KEYS);
    if (dn) x.dims = Object.assign({}, x.dims || S.d.dims, dn);
    if (mn) x.mood = Object.assign({}, S.d.mood, mn);
    return x;
  }
  function isEmpty(k) {
    var v = S.d[k];
    if (k === 'gender') return !v || v === '未設定';
    if (k === 'style') return v === '自然日常';
    if (k === 'routine' || k === 'dims') return JSON.stringify(v) === JSON.stringify(blank()[k]);
    if (k === 'secrets') return !v.some(function (s) { return s.trim(); });
    if (Array.isArray(v)) return !v.length;
    return !String(v || '').trim();
  }
  function showVal(k, v) {
    if (k === 'routine') return '起床 ' + v.wake + '、工作 ' + v.work + '、午餐 ' + v.lunch + '、下班 ' + v.off + '、睡覺 ' + v.sleep;
    if (k === 'circle') return v.map(function (c) { return c.name + (c.role ? '（' + c.role + '）' : '') + (c.line ? '：' + c.line : ''); }).join('\n');
    if (k === 'dims') return DIMS.map(function (x) { return x[1].replace('程度', '') + ' ' + v[x[0]]; }).join('、');
    if (Array.isArray(v)) return v.join('、');
    return String(v);
  }
  function aiFill(scopeKey) {
    var d = S.d, keys = SCOPES[scopeKey] || [];
    if (keys.indexOf('social') >= 0) { names(); return; }
    if (!keys.length) { toast('這一節沒有需要 AI 幫忙的欄位，照自己的想法填就好'); return; }
    if (S.busy) return;
    var p = toPayload(d);
    var want = keys.map(function (k) { return LABEL[k]; }).filter(Boolean).join('、');
    var prompt = (d.name ? '角色叫「' + d.name + '」。' : '') + '請補完：' + want + '。' + (d.intro ? '角色的感覺：' + clip(d.intro, 120) : (d.tags.length ? '性格：' + d.tags.join('、') : ''));
    S.busy = 'ai'; render();
    api('/api/characters/generate', { body: { prompt: prompt, base: { name: d.name, data: p.data } } }).then(function (r) {
      var x = fromGen(r), rows = keys.filter(function (k) { return x[k] != null && showVal(k, x[k]).trim(); }).map(function (k) {
        return { k: k, v: x[k], on: isEmpty(k), old: isEmpty(k) ? '' : showVal(k, d[k]) };
      });
      S.busy = ''; render();
      if (!rows.length) { toast('AI 沒有給出新的內容，再試一次看看'); return; }
      S.sheet = { type: 'ai', rows: rows, scope: scopeKey };
      sugSheet();
    }, function (e) {
      S.busy = ''; render();
      // 服務商的原話（API 錯誤 401…）換成看得懂的原因（外殼的 YWErr；分不出來就照原本的字）
      var say = ''; try { var E = window.top && window.top.YWErr; say = E && E.say ? E.say(e) : ''; } catch (er) { say = ''; }
      toast(say || (e && e.message ? e.message : 'AI 沒有回應'));
    });
  }
  function sugSheet() {
    var sh = S.sheet;
    openSheet('<h3 id="sh-title">AI 的建議</h3><p class="sub">勾選的才會填進去；已經填好的欄位預設不換。</p>' +
      sh.rows.map(function (r, i) {
        return '<button type="button" class="cr-sug" role="checkbox" aria-checked="' + r.on + '" data-act="sug" data-i="' + i + '"><i aria-hidden="true"></i><span><b>' + esc(LABEL[r.k] || r.k) + (r.old ? '（會取代原本的）' : '') + '</b><p>' + esc(clip(showVal(r.k, r.v), 260)) + (r.old ? '\n<s>' + esc(clip(r.old, 80)) + '</s>' : '') + '</p></span></button>';
      }).join('') +
      '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" class="cr-btn" data-act="sugagain">' + svg(IC.dice) + '重新生成</button><button type="button" class="cr-btn p" data-act="sugapply">套用勾選的</button></div>');
  }

  // ---------- AI 帳號命名生成器 ----------
  function namePrompt(style, lang) {
    var d = S.d;
    return '角色資料：名字「' + (d.name || '未定') + '」' + (d.nationality ? '，國籍 ' + d.nationality : '') + (d.occupation ? '，職業 ' + d.occupation : '') + (d.tags.length ? '，性格 ' + d.tags.join('、') : '') + (d.interests.length ? '，喜歡 ' + d.interests.slice(0, 5).join('、') : '') + '。\n' +
      '風格：' + style + '；暱稱語言：' + lang + '。\n請設計 10 組社群帳號：暱稱要有美感、像真人會取的，不要只是名字加數字；帳號 ID 只能用小寫英文、數字、點、底線（3–20 字）；簽名一句、20 字內。\n每組一行，格式：暱稱｜帳號ID｜簽名。只輸出這 10 行。';
  }
  function localNames(style) {
    var d = S.d, base = (NAME_STYLES.find(function (x) { return x[0] === style; }) || NAME_STYLES[0])[1], out = [];
    var rom = String(d.roman || '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
    base.forEach(function (b) { out.push([b[0], b[1], pick(R.sigs)]); });
    if (d.name) {
      var nm = chars(d.name.replace(/\s+/g, ''));
      out.push([nm[nm.length - 1] + '。', (rom || 'char') + '_', pick(R.sigs)]);
      out.push(['今天的' + nm[nm.length - 1], (rom ? rom.split('.')[0] : 'today') + '.daily', pick(R.sigs)]);
    }
    while (out.length < 10) { var b = pick(base); out.push([b[0] + pick(['', '。', '_', '·']), b[1].replace(/\d+$/, '') + (10 + Math.floor(Math.random() * 89)), pick(R.sigs)]); }
    return out.slice(0, 10);
  }
  function takenIds() {
    var t = {};
    lsGet(HKEY, []).forEach(function (x) { if (x.sid) t[String(x.sid).toLowerCase()] = 1; });
    drafts().forEach(function (x) { if (x.id !== S.d.id && x.social && x.social.id) t[String(x.social.id).toLowerCase()] = 1; });
    return t;
  }
  function names() {
    var st = (S.sheet && S.sheet.type === 'names' && S.sheet.style) || NAME_STYLES[0][0];
    S.sheet = { type: 'names', style: st, lang: (S.sheet && S.sheet.lang) || '中文', rows: (S.sheet && S.sheet.type === 'names' && S.sheet.rows) || null };
    nameSheet();
  }
  function nameSheet() {
    var sh = S.sheet, taken = takenIds();
    openSheet('<h3 id="sh-title">AI 帳號命名生成器</h3><p class="sub">照角色的名字、國籍、性格、職業和興趣，一次想 10 組暱稱、帳號 ID 和簽名。</p>' +
      '<div class="cr-chips">' + NAME_STYLES.map(function (x) { return '<button type="button" role="radio" class="cr-chip" data-act="nstyle" data-v="' + x[0] + '" aria-checked="' + (sh.style === x[0]) + '">' + x[0] + '</button>'; }).join('') + '</div>' +
      '<div class="cr-chips" style="margin-top:10px">' + ['中文', '日文', '英文', '韓文'].map(function (x) { return '<button type="button" role="radio" class="cr-chip" data-act="nlang" data-v="' + x + '" aria-checked="' + (sh.lang === x) + '">' + x + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="cr-btn ai" style="width:100%;margin-top:12px" data-act="ngen"' + (S.busy === 'names' ? ' disabled' : '') + '>' + (S.busy === 'names' ? '<span class="spin"></span>想名字中…' : svg(IC.spark) + (sh.rows ? '再想 10 組' : '生成 10 組')) + '</button>' +
      (sh.rows ? '<div class="cr-names" style="margin-top:12px">' + sh.rows.map(function (r, i) {
        var tk = !!taken[String(r[1]).toLowerCase()];
        return '<button type="button" class="cr-name' + (tk ? ' taken' : '') + '" data-act="nuse" data-i="' + i + '"' + (tk ? ' aria-disabled="true"' : '') + '><b>' + esc(r[0]) + '</b><small>@' + esc(r[1]) + (r[2] ? ' · ' + esc(r[2]) : '') + '</small><em>' + (tk ? '已被用' : '用這個') + '</em></button>';
      }).join('') + '</div>' + (sh.local ? '<p class="cr-hint">還沒有設定 AI 模型，先從命名素材庫挑；在「設定 → AI 服務」設定好就能照角色量身訂做。</p>' : '') : ''));
  }
  function genNames() {
    var sh = S.sheet;
    if (S.busy) return;
    S.busy = 'names'; nameSheet();
    api('/api/ai/design', { body: { system: '你是社群帳號命名設計師，替虛構角色設計有審美、符合人設的社群暱稱、帳號 ID 和簽名。只用繁體中文說明（暱稱照指定語言）。', prompt: namePrompt(sh.style, sh.lang), maxTokens: 700 } }).then(function (r) {
      var rows = String(r && r.text || '').split(/\n+/).map(function (l) {
        var p = l.replace(/^\s*[\d０-９]+[.、)）]\s*/, '').split(/[｜|]/).map(function (x) { return x.trim(); });
        if (p.length < 2 || !p[0]) return null;
        var id = String(p[1]).replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20);
        return id.length >= 3 ? [clip(p[0], 20), id, clip(p[2] || '', 24)] : null;
      }).filter(Boolean).slice(0, 10);
      if (rows.length < 3) throw new Error('AI 給的格式不太對');
      sh.rows = rows; sh.local = false;
    }).catch(function () {
      sh.rows = localNames(sh.style); sh.local = true;
    }).then(function () { S.busy = ''; if (S.sheet === sh) nameSheet(); });
  }

  // ---------- 隨機 ----------
  function randomFill() {
    var d = S.d, n = 0, fill = function (k, v) { if (isEmpty(k) || (k === 'style' && d.style === '自然日常')) { d[k] = v; n++; } };
    if (S.view === 'quick' && d.step === 0 || S.view === 'adv' && d.sec === 'basic') {
      fill('name', pick(R.names)); fill('gender', pick(['男', '女'])); fill('age', String(20 + Math.floor(Math.random() * 9))); fill('occupation', pick(R.jobs));
      if (!d.tags.length) { d.tags = shuffle(TAGS).slice(0, 3); n++; }
    } else if (S.view === 'quick' && d.step === 1 || S.view === 'adv' && d.sec === 'speech') {
      fill('intro', pick(R.intros)); if (!d.interests.length) { d.interests = shuffle(R.likes).slice(0, 4); n++; }
      if (!d.catchphrases.length) { d.catchphrases = shuffle(R.phrases).slice(0, 2); n++; }
      fill('style', pick(STYLES));
    } else if (S.view === 'quick' && d.step === 2 || S.view === 'adv' && d.sec === 'social') {
      var nm = pick(pick(NAME_STYLES)[1]);
      if (!d.social.nick) { d.social.nick = nm[0]; n++; } if (!d.social.id) { d.social.id = nm[1]; n++; } if (!d.social.sig) { d.social.sig = pick(R.sigs); n++; }
      d.social.theme = pick(THEMES).k; n++;
    } else if (S.view === 'adv' && d.sec === 'persona') {
      DIMS.forEach(function (x) { d.dims[x[0]] = 15 + Math.floor(Math.random() * 70); }); n++;
      if (!d.mbti) { d.mbti = pick(MBTI.slice(1)); n++; }
    } else if (S.view === 'adv' && d.sec === 'habit') {
      if (!d.interests.length) { d.interests = shuffle(R.likes).slice(0, 5); n++; }
    } else {
      fill('opening', pick(['在嗎？\n剛剛想到你，就傳了。', '欸，你今天有好好吃飯嗎？', '……我是不是打擾到你了。']));
    }
    saveDraft(); render();
    toast(n ? '隨機填好了，不喜歡可以直接改' : '這一頁都填好了，隨機不會蓋掉你寫的');
  }

  // ---------- 送出去的資料 ----------
  function mmdd(b) {
    var m = String(b || '').match(/(\d{1,2})\s*[-/月.]\s*(\d{1,2})/);
    if (!m) return undefined;
    var mo = +m[1], da = +m[2];
    return mo >= 1 && mo <= 12 && da >= 1 && da <= 31 ? String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0') : undefined;
  }
  var EXTRA_HEAD = '【角色詳細設定（創建時填寫）】';
  function extra(d) { var L = extraList(d); return L.length ? EXTRA_HEAD + '\n' + L.join('\n') : ''; }
  /** 一項一段（角色設定要比對「哪幾段改過」用） */
  function extraList(d) {
    var L = [], add = function (t) { if (t) L.push(t); };
    add(d.roman && '外文名：' + d.roman);
    add([d.nationality && '國籍：' + d.nationality, d.species && d.species !== '人類' && '種族：' + d.species, d.emblem && '代表物：' + d.emblem].filter(Boolean).join('；'));
    add(d.mbti && 'MBTI：' + d.mbti);
    add('多維人格（0–100，越高越偏右）：' + DIMS.map(function (x) { return x[1] + ' ' + d.dims[x[0]] + '（' + x[2] + '↔' + x[3] + '）'; }).join('、'));
    add([d.strengths && '優點：' + d.strengths, d.flaws && '缺點：' + d.flaws, d.fears && '恐懼：' + d.fears, d.wishes && '願望：' + d.wishes].filter(Boolean).join('；'));
    var sp = ['說話風格：' + d.style, d.firstPerson && d.firstPerson !== '我' && '自稱「' + d.firstPerson + '」', d.tone && '語氣' + d.tone, '訊息形式：' + d.msgForm, 'emoji：' + d.emoji, d.kaomoji && '常用顏文字 ' + d.kaomoji, '敬語：' + d.honorific, '動作描寫：' + d.action, '文字：' + d.literary].filter(Boolean);
    add('說話方式：' + sp.join('；'));
    add(d.banned.length && '不會用的詞：' + d.banned.join('、'));
    var ex = d.examples.filter(function (x) { return (x.q || '').trim() && (x.a || '').trim(); });
    if (ex.length) add('對話範例：\n' + ex.map(function (x) { return (x.bad ? '（錯誤示範，不要這樣說）' : '（照這個感覺說）') + (x.ctx ? '［' + x.ctx + '］' : '') + '對方：' + x.q.trim() + ' → 你：' + x.a.trim(); }).join('\n'));
    var wn = (WORLDS.find(function (w) { return w[0] === d.world; }) || WORLDS[0])[1];
    add('世界觀：' + wn + (d.worldNote.trim() ? '。' + d.worldNote.trim() : ''));
    add('平常的情緒（0–100）：' + MOODS.map(function (x) { return x[1] + ' ' + d.mood[x[0]]; }).join('、') + '。情緒會隨生活和聊天慢慢變，但絕不用負面情緒逼對方回覆、花錢或一直在線。');
    var au = AUTO.filter(function (x) { return d.auto[x[0]]; }).map(function (x) { return x[1]; });
    add(au.length && '自己會做的事：' + au.join('、') + (d.dnd ? DND_TXT : ''));
    var s = d.social, acc = [s.nick || s.id ? 'ANGEL.NET 主帳「' + (s.nick || d.name) + '」' + (s.id ? '@' + s.id : '') + (s.sig ? '（簽名：' + s.sig + '）' : '') + (s.private ? '，私人帳號' : '') : ''].concat(s.accounts.filter(function (a) { return a.nick || a.id; }).map(function (a) { return (a.type || '小帳') + '「' + (a.nick || '') + '」' + (a.id ? '@' + a.id : '') + (a.use ? '（' + a.use + '）' : ''); })).filter(Boolean);
    add(acc.length && '社交帳號：' + acc.join('；'));
    var ru = d.rules.map(function (r) { return String(r || '').trim(); }).filter(Boolean);
    add(ru.length && '核心規則（最高優先，不能違背）：\n' + ru.map(function (r, i) { return (i + 1) + '. ' + r; }).join('\n'));
    return L;
  }
  function memberSheet() {
    openSheet('<h3 id="sh-title">高頻率主動訊息是會員功能</h3><p class="sub">每天主動找你超過 ' + FREE_PRO_MAX + ' 次，要開通會員（晨曦以上）才能用' + (S.tierName ? '；你現在是「' + esc(S.tierName) + '」' : '') + '。沒開通的話，可以選「一般」或自訂每天 1–' + FREE_PRO_MAX + ' 次。</p>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" class="cr-btn" style="flex:1" data-act="shclose">先不要</button><button type="button" class="cr-btn p" style="flex:1" data-act="tomember">看會員方案</button></div>', '#sh-title');
  }
  /** data.autoOff：只放關掉的那幾項；全部開著＝undefined（不寫這個欄位） */
  function autoOffOf(d) {
    var o = {}, n = 0;
    AUTO_REAL.forEach(function (k) { if (d.auto && d.auto[k] === false) { o[k] = true; n++; } });
    return n ? o : undefined;
  }
  /** 角色資料 → 表單的「TA 自己會做的事」「免打擾」（角色設定讀回用；shopping 只在提示詞裡，不動） */
  function autoFromData(d, dt) {
    dt = dt || {};
    AUTO.forEach(function (x) {
      if (x[0] === 'calls') d.auto.calls = dt.proactiveCallOff !== true;
      else if (AUTO_REAL.indexOf(x[0]) >= 0) d.auto[x[0]] = !(dt.autoOff && dt.autoOff[x[0]] === true);
    });
    d.dnd = dt.quietOff !== true;
    d.autoReal = 1;
    return d;
  }
  // 免打擾：真的安靜時段＝你的作息（GET /api/proactive 的 sleep：從你聊天的時間學到的，或「我的資料」裡的睡覺時間）
  function sleepText() {
    var z = S.sleep, tail = '這段時間 TA 不主動傳訊息、不打電話。關掉的話，你睡覺的時候 TA 也可能找你。';
    if (!z || !z.start || !z.end) return '跟著你的作息' + (S.sleepErr ? '（現在讀不到時間）' : '') + '：' + tail;
    var span = z.start + '–' + (z.start > z.end ? '隔天 ' : '') + z.end;
    return '跟著你的作息（目前 ' + span + (z.source === 'learned' ? '，從你聊天的時間學到的' : '，照你設定的睡覺時間') + '）：' + tail;
  }
  function loadSleep() {
    if (S.sleepAsk && Date.now() - S.sleepAsk < 60000) return;
    S.sleepAsk = Date.now();
    api('/api/proactive').then(function (r) {
      S.sleep = r && r.sleep && r.sleep.start ? r.sleep : null; S.sleepErr = !S.sleep;
      var el = main.querySelector('[data-f="dnd"] small');
      if (el) el.textContent = sleepText();
    }, function () { S.sleepErr = true; var el = main.querySelector('[data-f="dnd"] small'); if (el) el.textContent = sleepText(); });
  }
  function proCap(d) { return d.proactive === 'off' ? 0 : d.proactive === 'low' ? 2 : d.proactive === 'high' ? HIGH_CAP : d.proactive === 'custom' ? clamp(Math.round(+d.cap || 3), 1, 12) : 4; }
  function isMember() { return S.tier == null || (TIER_RANK[S.tier] || 0) >= 1; }
  // ---------- 人生時間軸（2026-12-17，角色生命檔案） ----------
  // 存成 data.timeline（最多 10 段；時期最多 40 字、內容最多 TL_LEN 字），聊天的提示詞只讀 background，所以同一份仍接在背景故事最後面：
  // 「人生時間軸：」一行，接著每段一行「時期：內容」。接之前先把背景故事裡原本那段拿掉，不會越存越多段。
  // 讀法和後端 index.app.js 的 ywTLSplit／ywTLStrip 一樣（兩邊要一起改）。
  var TL_HEAD = '人生時間軸：';
  /** 表單的節點 → 要存的節點（沒寫內容的不算） */
  function tlNodes(list) {
    return (Array.isArray(list) ? list : []).filter(function (x) { return x && typeof x === 'object' && typeof x.t === 'string' && x.t.trim(); }).slice(0, 10)
      .map(function (x) { return { p: clip(String(x.p == null ? '' : x.p).trim(), 40), t: clip(x.t.trim(), TL_LEN) }; });
  }
  function tlText(nodes) { return nodes.map(function (x) { return x.p + '：' + x.t; }).join('\n'); }
  /** 找背景故事最後那段「人生時間軸：」（要在一行的開頭）；整段都讀得懂（每段「時期：內容」、1–10 段、內容不空也不超過字數）才算 clean */
  function tlSplit(text) {
    var s = String(text == null ? '' : text), h = TL_HEAD + '\n', at = s.lastIndexOf(h);
    while (at > 0 && s.charAt(at - 1) !== '\n') at = s.lastIndexOf(h, at - 1);
    if (at < 0) return { at: -1, body: s, nodes: [], clean: false };
    var nodes = [], ok = true;
    s.slice(at + h.length).split('\n').forEach(function (ln) {
      var i = ln.indexOf('：');
      if (i >= 0 && chars(ln.slice(0, i)).length <= 40) nodes.push({ p: ln.slice(0, i), t: ln.slice(i + 1) });
      else if (nodes.length) nodes[nodes.length - 1].t += '\n' + ln;
      else ok = false;
    });
    var clean = ok && nodes.length > 0 && nodes.length <= 10 && nodes.every(function (x) { return x.t.trim() && chars(x.t.trim()).length <= TL_LEN; });
    return { at: at, body: s.slice(0, at).replace(/\n$/, ''), nodes: clean ? nodes.map(function (x) { return { p: x.p.trim(), t: x.t.trim() }; }) : [], clean: clean };
  }
  /** 背景故事最後那段剛好就是這份節點 → 拿掉那段之後的本文；不是就回 null */
  function tlStrip(bg, nodes) {
    if (!nodes || !nodes.length) return null;
    var s = String(bg == null ? '' : bg), t = TL_HEAD + '\n' + tlText(nodes), n = s.length - t.length;
    if (s === t) return '';
    if (n > 0 && s.slice(n - 1) === '\n' + t) return s.slice(0, n - 1);
    var cut = tlSplit(s);
    return cut.clean && tlText(cut.nodes) === tlText(nodes) ? cut.body : null;
  }
  /** 要存的背景故事：本文＋這次的時間軸。本文裡原本那段是同一份就整段拿掉；不是同一份（讀不懂或內容不同）只拿掉「人生時間軸：」那一行、內容照留（不會少字，也不會出現兩段） */
  function tlBackground(background, nodes) {
    var bg = String(background == null ? '' : background).trim();
    if (nodes.length) {
      var body = tlStrip(bg, nodes);
      if (body != null) bg = body.trim();
      else { var cut = tlSplit(bg); if (cut.at >= 0) bg = (bg.slice(0, cut.at) + bg.slice(cut.at + TL_HEAD.length + 1)).trim(); }
    }
    return [bg, nodes.length ? TL_HEAD + '\n' + tlText(nodes) : ''].filter(Boolean).join('\n');
  }
  function toPayload(d) {
    var rel = REL[d.rel] || REL.friend, tags = d.tags.slice(0, TAG_MAX), dm = d.dims;
    var persona = [d.intro.trim(), tags.length ? '性格：' + tags.join('、') + '。' : '', d.contrast ? '反差：' + d.contrast + '。' : ''].filter(Boolean).join('\n');
    var appearance = [d.appearance.trim(), d.outfit && '穿搭：' + d.outfit, d.aura && '氣質：' + d.aura, d.habit && '小動作：' + d.habit].filter(Boolean).join('；');
    var tln = tlNodes(d.timeline), background = tlBackground(d.background, tln);
    var notes = [d.style !== '自然日常' && d.style, d.tone && '語氣' + d.tone, d.emoji === '禁用' ? '不用 emoji' : d.emoji === '大量' ? '很常用 emoji' : '', d.msgForm === '連續多則' ? '習慣一次連發好幾則' : d.msgForm === '單則' ? '一次只傳一則' : '', d.kaomoji && '常用 ' + d.kaomoji, d.action === '關閉' ? '不寫括號動作' : ''].filter(Boolean).join('，');
    var cap = proCap(d);
    var data = {
      relation: rel.k === 'custom' ? (d.relText.trim() || '一段自己的故事關係') : rel.family && d.relText.trim() ? '家人：' + d.relText.trim() : rel.text,
      familyLock: rel.family ? true : undefined,
      gender: d.gender && d.gender !== '未設定' ? d.gender : '',
      age: String(d.age || '').trim() || undefined,
      occupation: d.occupation.trim() || undefined,
      appearance: appearance, persona: persona, background: background, timeline: tln.length ? tln : undefined,
      personality: { rational: dm.rat, humor: dm.hum, candor: dm.emo, clingy: clamp(Math.round(dm.soc * 0.75 + (d.tags.includes('黏人') ? 25 : 0) + (d.attach === 'anxious' ? 20 : d.attach === 'avoidant' ? -20 : 0)), 0, 100), empathy: clamp(Math.round(55 + (d.tags.includes('溫柔') ? 15 : 0) - (d.tags.includes('毒舌') ? 10 : 0) + (dm.stab - 50) * 0.3), 5, 95) },
      speech: { catchphrases: d.catchphrases.slice(0, CP_MAX), emojis: [], length: d.length, callUser: d.callUser.trim(), notes: clip(notes, 200), post: typeof d.post === 'string' && d.post.trim() ? clip(d.post.trim(), 300) : undefined },
      voice: draftVoice(d),
      opening: d.opening.trim(),
      proactiveOff: d.proactive === 'off', proactiveDailyCap: cap,
      // TA 自己會做的事（後端真的照這些做，見 AUTO 上面的說明）；全部照預設時一個欄位都不寫，跟改版前建的角色一模一樣
      proactiveCallOff: d.auto.calls === false ? true : undefined, autoOff: autoOffOf(d), quietOff: d.dnd === false ? true : undefined,
      activeness: d.proactive === 'off' ? 0 : d.proactive === 'low' ? 30 : d.proactive === 'custom' || d.proactive === 'high' ? 65 : 55,
      growth: { enabled: !!d.growth, startRelation: rel.start || undefined, track: rel.family ? 'bond' : RT.resolveTrack({ romance: rel.romance, relText: rel.k === 'custom' ? d.relText : '', age: d.age }) },
      rating: RT.stamp({ romance: rel.romance, relText: rel.k === 'custom' ? d.relText : '', age: d.age }),
      neverDo: d.neverDo.map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 3),
      birthday: mmdd(d.birthday), district: d.city.trim() || undefined,
      tags: tags.length ? { core: tags, contrast: clip(d.contrast.trim(), 40) } : undefined,
      likes: d.interests.slice(0, 12), dislikes: d.dislikes.slice(0, 12), landmines: d.landmines.slice(0, 6),
      secrets: d.secrets.map(function (x) { return clip(String(x || '').trim(), SECRET_LEN); }).filter(Boolean).slice(0, SECRET_MAX).map(function (t) { return { text: t, revealed: false }; }),
      routine: d.routine && d.routine.wake && d.routine.work && d.routine.lunch && d.routine.off && d.routine.sleep ? d.routine : undefined,
      economy: d.income || d.spending ? { incomeTier: d.income, spending: d.spending } : undefined,
      circle: d.circle.filter(function (c) { return c && (c.name || '').trim(); }).slice(0, 6).map(function (c) { return { name: c.name.trim(), role: (c.role || '').trim(), personaLine: (c.line || '').trim() }; }),
      homeStyle: d.homeStyle || undefined,
      tagline: d.social.sig.trim() || undefined,
      emotion: { showMood: !!d.showMood },
      // 多維人格、平常的情緒的數字（引擎在用，見 EMO_W 上面的說明）；改版前的角色沒動過這兩張卡＝不寫，TA 照舊
      dims: d.dimsReal === 1 ? dimsOf(d) : undefined, emotionBase: d.moodReal === 1 ? moodOf(d) : undefined,
      attachment: d.attach || undefined,
      distilled: typeof d.distilled === 'string' && d.distilled.trim() ? d.distilled.trim().slice(0, 8000) : undefined,
      systemExtra: extra(d) || undefined
    };
    Object.keys(data).forEach(function (k) { if (data[k] === undefined) delete data[k]; });
    return { name: d.name.trim(), kind: 'custom', avatar: d.avatar || null, data: data };
  }
  function validate(d) {
    if (!d.name.trim()) return '先幫角色取個名字（第一步或「基本資料」）';
    var rel = REL[d.rel] || REL.friend;
    if (rel.family && RT_RE.test(d.relText || '')) return '家人線的關係不能寫戀愛向的稱呼：請改掉「是哪一種家人」那一欄';
    var why = RT.blockReason({ romance: rel.romance, relText: rel.k === 'custom' ? d.relText : '', age: d.age });
    if (why) return '走戀愛路線的角色要滿 18 歲：請填 18 以上的年齡，或換一種關係';
    if (d.pub && d.fan && chars(String(d.fanNote || '').trim()).length < 2) return '二創角色要寫原作與角色（「公開到角色庫」那一欄）；不想公開也可以把開關關掉';
    return '';
  }

  function reviewCharacter(data) {
    var review;
    try { review = window.parent.ywReviewCharacter; } catch (err) {}
    return typeof review !== 'function' || review(data);
  }

  // ---------- 建立 ----------
  async function create() {
    if (S.edit) { if (EXT.editSave) EXT.editSave(); return; }   // 角色設定：這顆鍵是「儲存修改」
    if (S.busy) { if (S.busy === 'avatar') toast('頭像還在上傳，等一下下'); return; }
    var d = S.d, err = validate(d);
    if (err) { toast(err); if (!d.name.trim()) { if (S.view === 'quick') d.step = 0; else d.sec = 'basic'; render(); } return; }
    var p = toPayload(d);
    if (!reviewCharacter(p.data)) return;
    var source = S.view === 'import' && cardSources.get(S.imp.parsed);
    var pending = pendingBooks.get(d);
    if (pending && pending.enabled) p.cardBook = pending.book;
    if (source && main.querySelector('[data-import-books]:checked')) {
      var book = embeddedBook(source.cards[source.index]);
      if (book) p.cardBook = book;
    }
    if (d.imported) {
      var view = S.view, count, original = S.imp && S.imp.parsed;
      S.busy = 'checking';
      try { count = await duplicateCount(p.name); }
      catch (err) { count = null; }
      finally { S.busy = ''; }
      if (S.d !== d || S.view !== view || (view === 'import' && S.imp.parsed !== original)) return;
      if (d.name.trim() !== p.name) return toast('角色名稱已變更，請重新建立');
      if (count !== 0 && !confirm((count === null ? '無法核對同名角色。' : '已有 ' + count + ' 位名為「' + p.name + '」的角色。') +
        '要另外建立一位嗎？原角色不會被覆蓋。')) return;
    }
    if (EXT.beforeImportCreate && !EXT.beforeImportCreate(d)) return;
    var failedMemories = 0, bookCount = 0;
    S.busy = 'create'; render();
    api('/api/characters', { body: p }).then(function (r) {
      bookCount = r && r.bookCount;
      var ch = r && r.character, conv = r && r.conversationId;
      if (!ch || !ch.id) throw new Error('沒有建立成功');
      var mems = d.memories.map(function (m) { return String(m || '').trim(); }).filter(Boolean).slice(0, 12);
      var jobs = mems.map(function (m) { return api('/api/characters/' + encodeURIComponent(ch.id) + '/memories', { body: { content: m, importance: 4 } }).catch(function () { return null; }); });
      return Promise.all(jobs).then(function (results) {
        failedMemories = results.filter(function (m) { return !m || !m.id || m.id === 'mem_off'; }).length;
        // 從 DeepSeek 等匯入的聊天記錄：放進新對話（記錄 → 分隔線 → 開場白）
        var hs = Array.isArray(d.history) ? d.history : [];
        if (!hs.length || !conv) return { ch: ch, conv: conv };
        return api('/api/conversations/' + encodeURIComponent(conv) + '/history', { body: { messages: hs, source: d.historySource || 'import', note: d.historyNote || '' } })
          .then(function (r) { return { ch: ch, conv: conv, hist: (r && r.count) || 0, skipped: r.skipped, truncated: r.truncated, redacted: r.redacted }; }, function (e) { return { ch: ch, conv: conv, histErr: (e && e.message) || '聊天記錄沒有帶進去' }; });
      });
    }).then(function (x) {
      // 角色卡帶了玩家原本的介面設定（救回遺失資料用）：問過再套用，只收介面類的鍵；聊天室外觀裡舊角色的那一格換成新角色
      var P = d.prefs && typeof d.prefs === 'object' ? d.prefs : null;
      var OK_PREF = /^warmth\.(profile|player|closet2|wallpaper|chat\.wallimg\.all|chat\.look|wxtheme|roomstyle|scene|home\.layout|home\.widgets|home\.duo|home\.duo\.cfg|widgets|icons|ncm\.theme|dream\.skin|kb|wx\.star|wx\.tone)$/;
      if (P && P.keys && typeof window.confirm === 'function' && window.confirm('這張角色卡也帶了原本的設定（自己的頭像和名字、桌布、聊天介面、主題、主畫面排版）。要一起還原嗎？\n會換掉這台現在的這些設定。')) {
        var nsc = 'c' + String(x.ch.id).replace(/[^\w]/g, '').slice(-12), osc = String(P.scope || '');
        Object.keys(P.keys).forEach(function (k) {
          var v = P.keys[k]; if (!OK_PREF.test(k) || typeof v !== 'string') return;
          if (osc && k === 'warmth.chat.look') v = v.split('"' + osc + '"').join('"' + nsc + '"');
          try { localStorage.setItem(k, v); } catch (e) { /* 空間不夠：略過這一項 */ }
        });
      }
      // 角色卡帶了聊天背景（餘溫完整角色卡）：設成這個角色聊天室的背景（和聊天室「自己的背景」同一種存法）
      if (typeof d.chatWall === 'string' && /^data:image\//.test(d.chatWall)) {
        try {
          var sc = 'c' + String(x.ch.id).replace(/[^\w]/g, '').slice(-12);
          localStorage.setItem('warmth.chat.wallimg.' + sc, d.chatWall);
          var L = lsGet('warmth.chat.look', {}); if (!L || typeof L !== 'object') L = {};
          L.wall = L.wall && typeof L.wall === 'object' ? L.wall : {}; if (!L.wall[sc] || L.wall[sc].k !== 'custom') L.wall[sc] = { k: 'custom', blur: 0, dim: 20 };
          lsSet('warmth.chat.look', L);
        } catch (e) { /* 空間不夠：略過背景，角色照樣建好 */ }
      }
      var H = lsGet(HKEY, []);
      H.unshift({ id: x.ch.id, name: d.name.trim(), avatar: d.avatar || '', conv: x.conv || '', at: Date.now(), how: d.mode === 'adv' ? '詳細創建' : d.imported ? '匯入' : '快速創建', sid: d.social.id || '' });
      lsSet(HKEY, H.slice(0, 50));
      dropDraft(d.id);
      if (EXT.afterImportCreate) EXT.afterImportCreate(d, x, failedMemories);
      try { localStorage.setItem('warmth.create.done', '1'); } catch (e) { /* 略過 */ }
      if (EXT.created) { try { EXT.created(x.ch, d); } catch (e) { /* 略過：沒記到建立時的內容，角色設定會從角色資料讀回來 */ } }
      S.done = { bookCount: bookCount, failedMemories: failedMemories, id: x.ch.id, name: d.name.trim(), avatar: d.avatar, conv: x.conv, opening: !!d.opening.trim(), growth: !!d.growth, share: d.pub ? 'wait' : '', hist: x.hist || 0, skipped: x.skipped, truncated: x.truncated, redacted: x.redacted, histErr: x.histErr || '' };
      S.busy = ''; S.view = 'done'; render();
      if (d.pub) publishLib(d, x.ch, S.done);
    }).catch(function (e) {
      S.busy = ''; render();
      toast(e && e.message ? e.message : '沒有建立成功');
    });
  }
  // 建好之後公開到角色庫：跟「角色庫 → 上傳我的角色」同一套檢查（WarmthCard：能不能上傳、分級、公開版白名單、字詞、頭像壓縮）
  // 三項聲明＝建立畫面上「公開到角色庫」開關旁邊那段確認；後端照舊再檢查一次（20261215／20261224 遷移）
  function publishLib(d, ch, done) {
    var L = window.WarmthCharLib, K = window.WarmthCard, rel = REL[d.rel] || REL.friend;
    var fin = function (st, msg) { done.share = st; done.shareMsg = msg || ''; if (S.done === done && S.view === 'done') render(); };
    var later = '角色已經建好，只是還沒公開；之後可以到「角色搜尋 → 創作者中心 → 上傳我的角色」再試';
    if (!L || !K) { fin('fail', '角色庫沒有載入。' + later); return; }
    var el = K.eligible(ch);
    if (!el.ok) { fin('fail', el.msg + '。角色已經建好，留在你這裡'); return; }
    var tr = RT.resolveTrack({ romance: rel.romance, relText: rel.k === 'custom' ? d.relText : '', age: d.age }) === 'romance' ? 'romance' : 'bond';
    var rt = K.rate(ch, tr);
    if (!rt.ok) { fin('fail', rt.msg + '（角色已經建好，留在你這裡當私人角色）'); return; }
    var owner = L.account()?.id;
    L.signedIn().then(function (on) {
      if (!on) { fin('login', '還沒登入，所以這次沒有公開。登入之後到「角色搜尋 → 創作者中心 → 上傳我的角色」選 TA 就能公開。'); return; }
      var acc = L.account() || {}, nick = K.clip(String(acc.nick || acc.login || ''), 20).replace(/@.*$/, '');
      return api('/api/home/summary?view=names').then(function (bt) {
        if (!owner || owner!==acc.id || !bt || !bt.user || W?.isCurrentProfile?.()===false) throw Error('無法核對要隱去的個人姓名');
        var u = (bt && bt.user) || {}, names = [u.name, u.nickname, nick, d.callUser && d.callUser.trim()].filter(Boolean);
        var pc = K.publicCard(ch, { userNames: names }), dd = pc.card.data || {};
        var intro = K.clip(dd.tagline || String(dd.persona || '').split(/\n/)[0] || ((dd.occupation ? dd.occupation + '・' : '') + pc.card.name), 200);
        var seen = {}, tags = [].concat((dd.tags && dd.tags.core) || [], (dd.likes || []).slice(0, 2)).map(function (t) { return K.clip(t, 12); }).filter(function (t) { if (!t || seen[t]) return false; seen[t] = 1; return true; }).slice(0, 5);
        var fanNote = d.fan ? K.clip(String(d.fanNote || '').trim(), 80) : '';
        var hits = K.checkText(pc.card, { intro: intro, tags: tags, fanNote: fanNote, credit: nick });
        if (hits.length) { fin('fail', '「' + hits[0].label + '」' + hits[0].why + '，所以沒有公開。' + later); return; }
        var src = ch.avatar || d.avatar || '';
        var avP = src ? K.shrinkAvatar(src, function (x) { return /^\/uploads\//.test(x) ? hostFetch(x) : fetch(/^\//.test(x) ? '..' + x : x); }).catch(function () { return ''; }) : Promise.resolve('');
        return avP.then(function (av) {
          var row = {
            author_name: nick, name: pc.card.name, age: rt.age, gender: K.clip(dd.gender || '', 20), occupation: K.clip(dd.occupation || '', 60),
            tags: tags, intro: intro, avatar: av || '', romance: rt.track === 'romance', card: pc.card, category: K.guessCategory(ch),
            fan: !!d.fan, fan_note: fanNote, creator_note: '',
            rating: { v: 1, track: rt.track, band: rt.band, minorLike: !!rt.minorLike, family: !!rt.family }, family: !!rt.family,
            decl_own: true, decl_avatar: true, decl_real: true, source_id: ch.id
          };
          if (owner!==L.account()?.id || W?.isCurrentProfile?.()===false) throw Error('帳號已切換，請重新檢查後再公開');
          return L.submit(row, null).then(function (res) { fin(res && res.status === 'approved' ? 'ok' : 'review'); });
        });
      });
    }).catch(function (e) { fin('fail', (e && e.message ? e.message : '沒有公開成功') + '。' + later); });
  }
  function openChat(conv) {
    if (!conv) { toast('找不到這段聊天'); return; }
    window.WOS.conversationIntent.send(conv);
    if (W && W.go) W.go('Main'); else location.href = 'Main.dc.html';
  }
  function leave() {
    if (W && W.back && W.host && W.host.depth > 0) W.back();
    else if (W && W.home) W.home();
    else history.back();
  }

  // ---------- 匯入 ----------
  function str(x) { return typeof x === 'string' ? x.trim() : ''; }
  function cardName(card) {
    if (!card) return '';
    var raw = card.app === 'warmth' && card.draft || ((card.spec || card.spec_version) && card.data) || card;
    return str(raw.name || raw.char_name || raw.characterName);
  }
  function nameKey(name) {
    return str(name).normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
  }
  async function duplicateCount(name) {
    var list = await api('/api/characters');
    if (!Array.isArray(list)) throw Error();
    return list.filter(function (ch) { return nameKey(ch.name) === nameKey(name); }).length;
  }
  function checkCardName(p) {
    var node = main.querySelector('[data-card-duplicate]');
    if (!node || !nameKey(p.name)) return;
    var name = p.name;
    duplicateCount(name).then(function (count) {
      if (!node.isConnected || p.name !== name) return;
      node.textContent = count ? '已有 ' + count + ' 位同名角色。建立會新增一位，原角色不變。' : '';
    }, function () { node.textContent = '目前無法核對既有角色名稱'; });
  }
  var cardSources = new WeakMap(), pendingBooks = new WeakMap();
  main.addEventListener('change', function (ev) {
    if (ev.target.matches('[data-pending-book]') && pendingBooks.has(S.d)) pendingBooks.get(S.d).enabled = ev.target.checked;
  });
  function readCards(input, image, selected) {
    var cards = Array.isArray(input) ? input : [input], index = selected || 0;
    if (selected === undefined && Array.isArray(input)) {
      var first = cards.findIndex(function (item) { return item && typeof item === 'object' && !Array.isArray(item) && cardName(item); });
      if (first >= 0) index = first;
    }
    var card = cards[index];
    if (!card || typeof card !== 'object' || Array.isArray(card)) throw Error('角色卡格式有誤');
    var draft = fromCard(card, image);
    draft.pub = false;
    draft.share = 'private';
    cardSources.set(draft, { input: input, cards: cards, index: index, image: image });
    return draft;
  }
  function embeddedBook(card) {
    return card && ((card.data && card.data.character_book) || card.character_book);
  }
  // 復原只記摘要、進度和選項。重新讀原始 JSON 後核對，絕不因開頁就送出請求。
  var batchStore = W && W.draftStore && W.draftStore('card-import', 2048);
  function batchCheck(text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16);
  }
  async function batchDigest(input) {
    var text = JSON.stringify(input);
    if (!window.crypto || !crypto.subtle) return 'local-' + text.length + '-' + batchCheck(text);
    var bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function readBatch(raw) {
    if (!raw) return null;
    try {
      var record = JSON.parse(raw), j = record.job;
      if (record.check === batchCheck(JSON.stringify(j)) && j.v === 1 &&
          typeof j.digest === 'string' && /^(?:[a-f0-9]{64}|local-\d+-[a-f0-9]{1,8})$/.test(j.digest) &&
          Number.isSafeInteger(j.total) && j.total > 1 && Number.isSafeInteger(j.next) && j.next >= 0 && j.next < j.total &&
          typeof j.pending === 'boolean' && typeof j.books === 'boolean' && Number.isFinite(j.time)) return j;
    } catch (_) { /* 保留損壞的記錄供使用者選擇清除 */ }
    return { damaged: true };
  }
  function batchPanel() {
    var j = batchStore && readBatch(batchStore.get('current'));
    if (!j) return '';
    return '<div class="cr-card" data-batch-restore>' + sec('未完成的批次匯入') +
      (j.damaged ? '<p class="cr-warn">進度校驗失敗。請先核對已建立的角色，這份記錄無法接續。</p>' :
        '<p>已處理 ' + j.next + ' / ' + j.total + ' 張 · ' + (j.books ? '附帶停用的世界書草稿' : '不匯入世界書') + ' · ' + esc(ago(j.time)) + '</p>' +
        (j.pending ? '<p class="cr-warn">第 ' + (j.next + 1) + ' 張尚未確認。接續時會先核對同名角色，不會自動重送。</p>' : '') +
        '<p class="cr-hint">請重新選取或貼上相同的角色卡檔案，再按「接續批次」。只保留進度與檔案摘要，未保存原文。</p>') +
      '<button class="cr-btn" type="button" data-act="impforget">清除進度，保留角色</button></div>';
  }
  function batchLabel() {
    var j = batchStore && readBatch(batchStore.get('current'));
    if (!j) return '批次私人建立 · 略過同名';
    if (j.damaged) return '進度校驗失敗，請先核對角色';
    return '接續批次 · 第 ' + (j.next + 1) + ' 張起 · ' + (j.books ? '含世界書草稿' : '不含世界書');
  }
  function forgetBatch() {
    if (S.busy || !batchStore) return;
    var raw = batchStore.get('current');
    if (!raw || !confirm('清除未完成的匯入進度？已建立的角色與世界書會保留。')) return;
    if (batchStore.get('current') !== raw || !batchStore.saveNow('current', '')) return toast('進度有變化或無法清除，請重開匯入頁核對');
    render();
  }
  async function importCardBatch() {
    var state = S.imp, source = state && cardSources.get(state.parsed);
    if (S.busy || !source || source.cards.length < 2) return;
    if (!batchStore || !batchStore.saveNow) return toast('尚未載入進度儲存功能，請重開此頁');
    var owner = W.draftOwner(), raw = batchStore.get('current'), job = readBatch(raw);
    if (job && job.damaged) return toast('進度校驗失敗，請先核對已建立的角色');
    var withBooks = job ? job.books : !!main.querySelector('[data-import-books]:checked');
    var results = main.querySelector('[data-batch-results]'), paused = false;
    var controls = Array.from(main.querySelectorAll('button,select,input,textarea')).filter(function (el) { return !el.disabled; });
    function pause() { paused = true; }
    function active() {
      return !paused && state === S.imp && S.view === 'import' && results.isConnected && owner === W.draftOwner();
    }
    function notice(text) {
      var message = document.createElement('p');
      message.textContent = text;
      results.appendChild(message);
    }
    function save(next, pending) {
      if (owner !== W.draftOwner() || batchStore.get('current') !== raw) {
        notice('帳號或其他分頁的進度已變更。已停止，請核對角色清單。');
        return false;
      }
      var j = Object.assign({}, job, { next: next, pending: pending, time: Date.now() });
      var value = next === j.total ? '' : JSON.stringify({ job: j, check: batchCheck(JSON.stringify(j)) });
      if (!batchStore.saveNow('current', value)) {
        notice('無法儲存進度，已停止。請保留此頁並核對已建立的角色。');
        return false;
      }
      raw = value;
      job = j;
      return true;
    }
    async function run(lock) {
      if (!lock) return notice('另一個分頁正在匯入，請稍後再試。');
      var digest = await batchDigest(source.input);
      if (!active() || batchStore.get('current') !== raw) return notice('匯入狀態已變更，請重新核對。');
      if (job && (job.digest !== digest || job.total !== source.cards.length)) {
        return notice('檔案內容或順序和未完成的批次不同。請重新選取原檔，或先清除舊進度。');
      }
      var title = job ? '從第 ' + (job.next + 1) + ' 張接續私人建立。' : '將逐張私人建立 ' + source.cards.length + ' 張卡中的新角色。';
      if (!confirm(title + '同名、格式錯誤與需單獨匯入的卡會略過。' + (withBooks ? '一併匯入各卡的世界書為停用草稿。' : '不匯入世界書。') +
          '不套用個人設定。' + (W.localDrafts() ? '進度保留在此瀏覽器。' : '進度只留在本分頁，關閉分頁後會清除。'))) return;
      job = job || { v: 1, digest: digest, books: withBooks, total: source.cards.length, next: 0, pending: false };
      if (!save(job.next, job.pending)) return;
      results.textContent = '核對既有角色…';
      var existing = await api('/api/characters');
      var seen = new Set(existing.map(function (ch) { return nameKey(ch.name); }));
      results.textContent = '';
      var start = job.next;
      for (var i = start; i < source.cards.length; i++) {
        if (!active()) return notice('批次已暫停，可重新接續。');
        var row = document.createElement('p'), card = source.cards[i];
        results.appendChild(row);
        row.textContent = (i + 1) + ' · ' + (cardName(card) || '未命名') + ' · ';
        var sent = false;
        try {
          if (!cardName(card)) { row.textContent += '略過，缺少名稱'; continue; }
          var draft = readCards(card, source.image), key = nameKey(draft.name);
          if (seen.has(key)) { row.textContent += '略過，同名角色'; continue; }
          if (draft.memories.some(Boolean) || (draft.history && draft.history.length) || draft.prefs || draft.chatWall) {
            row.textContent += '略過，請單張匯入以保留附加資料'; continue;
          }
          var err = validate(draft);
          if (err) { row.textContent += '略過，' + err; continue; }
          if (i === start && job.pending && !confirm('上次送出「' + draft.name + '」後未能確認結果，清單中查無同名角色。請先確認沒有建立或改名。確定要重新送出這一張嗎？取消會保留進度。')) {
            row.textContent += '已暫停，未重新送出'; return;
          }
          var payload = toPayload(draft);
          if (withBooks && embeddedBook(card)) payload.cardBook = embeddedBook(card);
          if (!reviewCharacter(payload.data)) { row.textContent += '略過，已取消'; continue; }
          if (!active() || !save(i, true)) return;
          sent = true;
          seen.add(key);
          var response = await api('/api/characters', { method: 'POST', body: payload });
          if (!response || !response.character || !response.character.id) throw Error();
          row.textContent += '已建立' + (response.bookCount ? '，世界書草稿 ' + response.bookCount + ' 條' : '');
          if (EXT.created && owner === W.draftOwner()) {
            try { EXT.created(response.character, draft); } catch (ignore) { row.textContent += '，表單副本未儲存'; }
          }
          if (!save(i + 1, false)) return;
        } catch (err) {
          if (sent) { row.textContent += '未確認建立，請核對角色清單後接續'; return; }
          row.textContent += '略過，格式有誤';
        }
      }
      if (raw && !save(job.total, false)) return;
      notice('批次處理完畢，請查看各張結果。');
    }
    S.busy = 'card-batch';
    controls.forEach(function (el) { el.disabled = true; });
    document.addEventListener('wos:hidden', pause);
    window.addEventListener('pagehide', pause);
    results.textContent = '';
    try {
      if (navigator.locks) await navigator.locks.request('yw.card-import', { ifAvailable: true }, run);
      else await run(true);
    } catch (err) {
      notice('無法核對進度或角色清單，已停止匯入。');
    } finally {
      document.removeEventListener('wos:hidden', pause);
      window.removeEventListener('pagehide', pause);
      controls.forEach(function (el) { el.disabled = false; });
      S.busy = '';
      if (state === S.imp && S.view === 'import' && results.isConnected && owner === W.draftOwner()) {
        var resume = main.querySelector('[data-batch-panel]');
        if (resume) resume.innerHTML = batchPanel();
        var button = main.querySelector('[data-act="impbatch"]');
        if (button) button.textContent = batchLabel();
        checkCardName(state.parsed);
      }
    }
  }
  function cardMapping(p) {
    var source = cardSources.get(p);
    if (!source) return '';
    var j = source.cards[source.index], data = j.data && (j.spec || j.spec_version) ? j.data : j;
    var rows = [['名稱', p.name], ['人格', p.intro], ['背景與場景', p.background], ['開場白', p.opening],
      ['示例', (p.examples || []).length + ' 組'], ['作者', data.creator], ['版本', data.character_version || j.spec_version]];
    var selection = source.cards.length > 1 ? '<label>選擇要建立的角色<select data-card-index>' + source.cards.map(function (card, i) {
      var label = cardName(card);
      return '<option value="' + i + '"' + (i === source.index ? ' selected' : '') + '>' + (i + 1) + ' · ' + esc(label || '未命名') + '</option>';
    }).join('') + '</select></label>' : '';
    var options = cardGreetings(data, p.name);
    selection += '<label class="cr-f">自訂名字<input class="cr-in" data-card-name maxlength="40" value="' + esc(p.name) + '"></label>';
    if (options.length > 1) selection += '<label class="cr-f">選擇開場白<select class="cr-in" data-card-greeting>' +
      options.map(function (text, i) {
        return '<option value="' + i + '"' + (text === p.opening ? ' selected' : '') + '>' +
          esc(clip(text || '不使用開場白', 80)) + '</option>';
      }).join('') + '</select></label>';
    if (source.cards.length > 1) selection += '<p class="cr-hint">改名和開場白只套用於單張建立，批次建立使用原檔。</p>';
    var inactive = ['system_prompt', 'post_history_instructions', 'character_book', 'extensions'].filter(function (key) { return data[key]; });
    var same = source.cards.reduce(function (matches, card, i) {
      if (i !== source.index && nameKey(p.name) && nameKey(cardName(card)) === nameKey(p.name)) matches.push(i + 1);
      return matches;
    }, []);
    if (source.cards.some(embeddedBook)) selection += '<p><label><input type="checkbox" data-import-books> 建立時匯入對應世界書為停用草稿</label></p><p class="cr-hint">只取名稱、內容、關鍵詞與常駐標記。請到世界書檢查後再啟用書本與詞條。</p>';
    if (source.cards.length > 1) selection += '<button type="button" class="cr-btn" data-act="impbatch">' + batchLabel() + '</button><div role="status" data-batch-results></div>';
    return selection + '<p role="status" class="cr-warn" data-card-duplicate></p>' +
      (same.length ? '<p class="cr-warn">同一檔案的第 ' + same.join('、') + ' 張卡也使用這個名稱。</p>' : '') + '<details><summary>欄位對照與來源</summary>' + rows.map(function (row,i) {
      return '<p>' + row[0] + ' · <span data-card-field="' + i + '">' + esc(clip(String(row[1] || '未提供'), 180)) + '</span></p>';
    }).join('') + '</details>' + (inactive.length ? '<p class="cr-warn">未自動套用 ' + inactive.join('、') + '</p>' : '') +
      '<p class="cr-hint">未對應或超長欄位僅保留於原檔。離開前可下載完整來源，可能包含私人資料。</p><button type="button" class="cr-btn" data-act="impsource">下載原始 JSON</button>';
  }
  main.addEventListener('change', function (ev) {
    if (ev.target.matches('[data-card-greeting],[data-card-name]')) {
      var parsed=S.imp.parsed, src=cardSources.get(parsed);
      if (!src) return;
      var card=src.cards[src.index], data=card.data && (card.spec || card.spec_version) ? card.data : card;
      var custom=main.querySelector('[data-card-name]').value.trim() || cardName(card);
      var greeting=Number(main.querySelector('[data-card-greeting]')?.value || 0);
      // 從原檔重建變數，避免對使用者的普通文字進行全域取代。
      if (!(card.app === 'warmth' && card.draft)) {
        var updated=fromCard(card,src.image,custom);
        for (var key of ['intro','background','opening','examples','worldNote']) parsed[key]=updated[key];
      }
      parsed.name=custom;
      var choices=cardGreetings(data,custom);
      if (greeting) parsed.opening=choices[greeting] || '';
      main.querySelectorAll('[data-card-greeting] option').forEach(function (option,i) {
        option.textContent=clip(choices[i] || '不使用開場白',80);
      });
      var preview=main.querySelector('.cr-pc');
      preview.querySelector('b').textContent=custom || '（沒有名字）';
      preview.querySelector('.mono').innerHTML=mono(custom);
      var desc=main.querySelector('[data-card-intro]');
      if (desc) desc.textContent=clip(parsed.intro,160);
      [custom,parsed.intro,parsed.background,parsed.opening,(parsed.examples || []).length+' 組'].forEach(function (value,i) {
        main.querySelector('[data-card-field="'+i+'"]').textContent=clip(String(value || '未提供'),180);
      });
      main.querySelector('[data-card-duplicate]').textContent='';
      checkCardName(parsed);
      return;
    }
    if (!ev.target.matches('[data-card-index]')) return;
    var source = cardSources.get(S.imp.parsed);
    try { S.imp.parsed = readCards(source.input, source.image, Number(ev.target.value)); }
    catch (err) { toast('這一筆格式有誤，請選擇其他角色'); }
    render();
  });
  function expandCardText(text, name) {
    return str(text).replace(/\{\{\s*user\s*\}\}|<USER>/gi, '你').replace(/\{\{\s*char\s*\}\}|<BOT>/gi, () => name || 'TA');
  }
  function cardGreetings(data, name) {
    var extra=Array.isArray(data.alternate_greetings) ? data.alternate_greetings.filter(str).slice(0, 50) : [];
    return [data.first_mes || data.char_greeting || data.opening, ...extra].map(function (text) {
      return expandCardText(text,name).replace(/\*([^*\n]{1,80})\*/g, '（$1）').slice(0,300);
    });
  }
  function fromCard(j, img, customName) {
    var d = blank(); d.mode = 'adv'; d.imported = true;
    if (j && j.app === 'warmth' && j.draft) { d = normalize(Object.assign({}, j.draft, { id: blank().id })); d.imported = true; if (img) d.avatar = img; return d; }   // 角色卡 PNG：圖片當頭像
    var c = j && j.data && (j.spec || j.spec_version) ? j.data : j || {};
    var nm = customName || str(c.name || c.char_name || c.characterName);
    var swap = function (t) { return expandCardText(t,nm); };
    d.name = nm;
    if (c.data && typeof c.data === 'object' && (c.data.persona || c.data.background)) {   // 餘溫後端的格式
      var x = fromGen({ name: nm, data: c.data }); Object.keys(x).forEach(function (k) { d[k] = x[k]; });
    }
    d.intro = d.intro || swap(str(c.personality || c.char_persona || c.persona)).slice(0, 800);
    var desc = swap(str(c.description || c.background));
    d.background = d.background || [desc, str(c.scenario) && '情境：' + swap(c.scenario)].filter(Boolean).join('\n').slice(0, 1200);
    // 開場白裡的 *動作* 換成全形括號（聊天裡不顯示星號）
    d.opening = d.opening || cardGreetings(c,nm)[0];
    var mex = swap(str(c.mes_example || c.example_dialogue));
    if (mex) {
      mex.split(/<START>/i).map(function (b) { return b.trim(); }).filter(Boolean).slice(0, 4).forEach(function (b) {
        var q = (b.match(/(?:^|\n)\s*你\s*[:：]\s*(.+)/) || [])[1], a = (b.match(new RegExp('(?:^|\\n)\\s*' + (nm || 'TA').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:：]\\s*(.+)')) || [])[1];
        if (q && a) d.examples.push({ ctx: '', q: q.trim().slice(0, 120), a: a.trim().slice(0, 240), bad: false });
      });
    }
    // 第三方指令只留在來源檔，不自動升為角色規則或回覆提醒。
    // 標籤：中文的當性格標籤；英文分類標籤（fantasy、elf、female…）不是性格，放進世界設定當參考
    var tg = Array.isArray(c.tags) ? c.tags.map(function (t) { return String(t || '').trim(); }).filter(Boolean) : [];
    if (tg.length) {
      d.tags = tg.filter(function (t) { return /[\u3400-\u9fff]/.test(t); }).map(function (t) { return clip(t, 8); }).slice(0, TAG_MAX);
      var en = tg.filter(function (t) { return !/[\u3400-\u9fff]/.test(t); }).slice(0, 8);
      if (en.length) d.cardTags = en.join(', ');
    }
    if (str(c.creator_notes)) d.worldNote = clip(swap(c.creator_notes), 600);
    if (d.cardTags) d.worldNote = clip([d.worldNote, '角色卡標籤：' + d.cardTags].filter(Boolean).join('\n'), 700);
    if (img) d.avatar = img;
    if (!d.intro && desc) d.intro = clip(desc, 300);
    return d;
  }
  function fromLines(t) {
    var d = blank(); d.mode = 'adv'; d.imported = true;
    var rest = [];
    String(t || '').split(/\n+/).forEach(function (line) {
      var m = line.match(/^\s*[【\[]?([^：:】\]]{1,8})[】\]]?\s*[：:]\s*(.+)$/);
      if (!m) { if (line.trim()) rest.push(line.trim()); return; }
      var k = m[1].trim(), v = m[2].trim();
      if (/姓名|名字|名稱|角色名/.test(k)) d.name = clip(v, 40);
      else if (/年齡|歲數/.test(k)) d.age = clip(v, 10);
      else if (/性別/.test(k)) d.gender = /女/.test(v) ? '女' : /男/.test(v) ? '男' : '其他';
      else if (/職業|身份|身分|工作/.test(k)) d.occupation = clip(v, 60);
      else if (/生日/.test(k)) d.birthday = clip(v, 10);
      else if (/性格|個性|人格/.test(k)) { d.intro = clip((d.intro ? d.intro + '\n' : '') + v, 800); TAGS.forEach(function (tg) { if (v.indexOf(tg) >= 0 && d.tags.length < TAG_MAX && d.tags.indexOf(tg) < 0) d.tags.push(tg); }); }
      else if (/外貌|長相|外表/.test(k)) d.appearance = clip(v, 400);
      else if (/背景|經歷|過去/.test(k)) d.background = clip((d.background ? d.background + '\n' : '') + v, 1200);
      else if (/口頭禪/.test(k)) d.catchphrases = v.split(/[、，,／/]/).map(function (x) { return clip(x.trim(), 20); }).filter(Boolean).slice(0, CP_MAX);
      else if (/喜歡|興趣|愛好/.test(k)) d.interests = v.split(/[、，,／/]/).map(function (x) { return clip(x.trim(), 20); }).filter(Boolean).slice(0, 12);
      else if (/討厭|不喜歡/.test(k)) d.dislikes = v.split(/[、，,／/]/).map(function (x) { return clip(x.trim(), 20); }).filter(Boolean).slice(0, 12);
      else if (/MBTI/i.test(k)) d.mbti = (v.toUpperCase().match(/[EI][NS][TF][JP]/) || [''])[0];
      else if (/國籍/.test(k)) d.nationality = clip(v, 30);
      else if (/依戀|依附/.test(k)) { var at = /安全/.test(v) ? 'secure' : /焦慮|焦虑/.test(v) ? 'anxious' : /逃避|迴避|回避/.test(v) ? 'avoidant' : /混亂|混乱|紊亂/.test(v) ? 'disorganized' : ''; if (at) d.attach = at; }
      else if (/關係/.test(k)) { d.rel = 'custom'; d.relText = clip(v, 60); }
      else if (/開場|第一句/.test(k)) d.opening = clip(v, 300);
      else rest.push(k + '：' + v);
    });
    if (rest.length) d.background = clip([d.background].concat(rest).filter(Boolean).join('\n'), 1200);
    return d;
  }
  function pngText(buf) {
    var b = new Uint8Array(buf), out = {};
    if (b.length < 8 || b[0] !== 0x89 || b[1] !== 0x50) return out;
    var p = 8, dv = new DataView(buf);
    var latin = function (a, s, e) { var t = ''; for (var i = s; i < e; i++) t += String.fromCharCode(a[i]); return t; };
    while (p + 8 <= b.length) {
      var len = dv.getUint32(p), type = latin(b, p + 4, p + 8), s = p + 8, e = s + len;
      if (e > b.length) break;
      if (type === 'tEXt' || type === 'iTXt') {
        var z = s; while (z < e && b[z] !== 0) z++;
        var key = latin(b, s, z), val = '';
        if (type === 'tEXt') val = latin(b, z + 1, e);
        else {
          var q = z + 3; while (q < e && b[q] !== 0) q++; q++; while (q < e && b[q] !== 0) q++; q++;
          if (b[z + 1] === 0) val = new TextDecoder('utf-8').decode(b.subarray(q, e));
        }
        out[key] = val;
      }
      if (type === 'IEND') break;
      p = e + 4;
    }
    return out;
  }
  function b64json(t) {
    try { var bin = atob(String(t).trim()), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return JSON.parse(new TextDecoder('utf-8').decode(u)); } catch (e) { /* 不是 base64 */ }
    try { return JSON.parse(t); } catch (e) { return null; }
  }
  function importFile(f) {
    var I = S.imp || (S.imp = { text: '', parsed: null, note: '' });
    var name = String(f.name || '').toLowerCase();
    // 還原包（zip）：裡面的餘溫角色卡 PNG 就是全部資料，拿出來照角色卡 PNG 匯入
    if (/\.zip$/.test(name) || /zip/.test(f.type || '')) {
      var Z = window.YWDocRead;
      if (!Z || !Z.unzip) { toast('這個版本讀不了 zip，請改選裡面的角色卡圖片'); return; }
      Z.unzip(f, function (n) { return /\.png$/i.test(n) && !/(^|\/)__MACOSX\//.test(n); }).then(function (z) {
        var ks = Object.keys(z || {}).sort(function (a, b) { return (/角色卡/.test(b) ? 1 : 0) - (/角色卡/.test(a) ? 1 : 0); });
        var hit = null;
        ks.some(function (k) { var t = pngText(z[k].buffer.slice(z[k].byteOffset, z[k].byteOffset + z[k].byteLength)); if (t.chara || t.ccv3) { hit = k; return true; } return false; });
        if (!hit) { toast('這個 zip 裡沒有角色卡'); return; }
        importFile(new File([z[hit]], hit.split('/').pop(), { type: 'image/png' }));
      }).catch(function (e) { toast(e && e.message ? e.message : '讀不出這個 zip'); });
      return;
    }
    if (/\.png$/.test(name) || f.type === 'image/png') {
      f.arrayBuffer().then(function (buf) {
        var tx = pngText(buf), j = b64json(tx.ccv3 || tx.chara || '');
        if (!j) { toast('這張圖裡沒有角色卡資料（不是角色卡 PNG）'); return; }
        S.busy = 'imp'; render();
        return shrinkImg(f, 640).then(function (blob) { return upload(blob, 'avatar.jpg'); }).catch(function () { return ''; }).then(function (url) {
          I.parsed = readCards(j, url); I.note = '角色卡 PNG' + (j.spec ? ' · ' + j.spec : '') + (url ? ' · 圖片當頭像' : '');
        });
      }).catch(function (e) { toast(e && e.message ? e.message : '讀不出這個檔案'); }).then(function () { S.busy = ''; render(); });
      return;
    }
    var D = window.YWDocRead;
    if (D && /^(pdf|docx|old)$/.test(D.kindOf(f))) {
      S.busy = 'impread'; S.readNote = '讀取中…'; render();
      D.text(f, { onPage: function (i, n) { S.readNote = '讀取第 ' + i + ' / ' + n + ' 頁'; var b = $('[data-act="impfile"] b'); if (b) b.textContent = S.readNote; } }).then(function (r) {
        S.busy = '';
        I.text = r.text.slice(0, 20000); I.from = r.kind === 'pdf' ? 'PDF' : 'Word';
        importText();
      }, function (e) { S.busy = ''; render(); toast(e && e.message ? e.message : '讀不出這個檔案'); });
      return;
    }
    (D ? D.text(f).then(function (r) { return r.text; }) : f.text()).then(function (t) {
      var j = null; if (/^\s*[{[]/.test(t)) { try { j = JSON.parse(t); } catch (e) { j = null; } }
      if (!j && (/\.json$/i.test(f.name) || /^\s*(?:\{|\[\s*(?:[\{\]"\[\d-]|(?:null|false|true)\b))/.test(t))) { toast('JSON 格式有誤，請檢查括號與引號'); return; }
      if (j && typeof j === 'object') { I.parsed = readCards(j); I.note = 'JSON' + (j.spec ? ' · ' + j.spec : j.app === 'warmth' ? ' · 餘溫角色' : ''); render(); return; }
      I.text = t.slice(0, 20000); I.from = ''; render(); toast('讀到文字設定了，按「整理成角色設定」');
    }).catch(function () { toast('讀不出這個檔案'); });
  }
  function importText() {
    var I = S.imp, t = String(I.text || '').trim();
    if (!t) { toast('先貼上角色設定的文字'); return; }
    if (/^\s*(?:\{|\[\s*(?:[\{\]"\[\d-]|(?:null|false|true)\b))/.test(t)) {
      try { I.parsed = readCards(JSON.parse(t)); I.note = 'JSON'; }
      catch (err) { I.parsed = null; toast('JSON 或角色卡格式有誤，請檢查後重試'); }
      render(); return;
    }
    S.busy = 'imp'; render();
    var sys = '你是角色設定整理師。把使用者貼的角色設定（可能很亂、可能是別的 App 的格式）整理成 JSON，只用原文裡有的內容，沒寫的欄位留空字串或空陣列。只輸出 JSON：' +
      '{"name":"","gender":"男|女|其他|","age":"","occupation":"","persona":"性格與為人","background":"背景","appearance":"外貌","tags":{"core":[],"contrast":""},"likes":[],"dislikes":[],"speech":{"catchphrases":[],"callUser":""},"opening":"第一句話","relation":"和使用者的關係"}';
    api('/api/ai/design', { body: { system: sys, prompt: t.slice(0, 20000), maxTokens: 2400, long: true, timeoutMs: 150000 } }).then(function (r) {
      var txt = String(r && r.text || ''), m = txt.match(/\{[\s\S]*\}/), j = m ? JSON.parse(m[0]) : null;
      if (!j || !j.name) throw new Error('x');
      var d = blank(); d.mode = 'adv'; d.imported = true;
      var x = fromGen({ name: j.name, data: { gender: j.gender, age: j.age, occupation: j.occupation, persona: j.persona, background: j.background, appearance: j.appearance, tags: j.tags, likes: j.likes, dislikes: j.dislikes, speech: j.speech, opening: j.opening } });
      Object.keys(x).forEach(function (k) { if (k !== 'dims') d[k] = x[k]; });
      if (j.relation) { d.rel = 'custom'; d.relText = clip(j.relation, 60); }
      // 原文裡明寫的（姓名：、年齡：…）以原文為準，AI 只補沒寫到的
      var h = fromLines(t);
      ['name', 'age', 'occupation', 'birthday', 'nationality', 'appearance', 'mbti', 'opening'].forEach(function (k) { if (String(h[k] || '').trim()) d[k] = h[k]; });
      if (h.gender && h.gender !== '未設定') d.gender = h.gender;
      ['catchphrases', 'interests', 'dislikes'].forEach(function (k) { if (h[k] && h[k].length) d[k] = h[k]; });
      if (h.tags.length) d.tags = h.tags;
      if (h.rel === 'custom') { d.rel = 'custom'; d.relText = h.relText; }
      I.parsed = d; I.note = (I.from ? I.from + ' · ' : '文字設定 · ') + 'AI 整理';
    }).catch(function () {
      I.parsed = fromLines(t); I.note = I.from || '文字設定';
    }).then(function () { S.busy = ''; render(); });
  }

  // ---------- 聲音試聽 ----------
  function speakDevice() {
    var d = S.d, S2 = window.speechSynthesis;
    if (!S2) { toast('這個瀏覽器不能朗讀'); return; }
    try {
      S2.cancel();
      var u = new SpeechSynthesisUtterance(d.opening.trim().split('\n')[0] || ('你好，我是' + (d.name || '你的新朋友') + '。'));
      u.lang = d.voiceLang || 'zh-TW'; u.rate = +d.rate || 1; u.pitch = +d.pitch || 1;
      var N = null; try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit) N.fit(u, { who: { gender: d.gender }, voices: S2.getVoices ? S2.getVoices() : [] });   // 跟聊天時一樣挑聲音，試聽到的就是之後聽到的
      S2.speak(u);
    } catch (e) { toast('沒辦法試聽'); }
  }

  // ---------- 開始／切換 ----------
  function start(mode, from) {
    var d = normalize(from || blank());
    if (!from) d.id = blank().id;
    d.mode = mode;
    S.d = d; S.view = mode;
    render(); saveDraft();
  }
  function goBack() {
    if (VP() && VP().isOpen()) { VP().close(); return; }
    if (!sheet.hidden) { closeSheet(); return; }
    if (S.edit && S.view === 'adv' && EXT.editBack) { EXT.editBack(); return; }
    if (S.view === 'quick' && S.d.step > 0) { S.d.step--; saveDraft(); render(); return; }
    if (S.view === 'quick' || S.view === 'adv') { if (saveDraft(true) === false) return; S.view = 'entry'; render(); return; }
    if (S.view === 'entry' || S.view === 'done') { leave(); return; }
    if (EXT.back[S.view] && EXT.back[S.view]() !== false) return;
    S.view = 'entry'; render();
  }

  // ---------- 事件 ----------
  function addTag(path, val) {
    var v = String(val || '').trim().replace(/[，,、]+$/, '');
    if (!v) return false;
    var L = get(path) || [], inpEl = $('[data-tag="' + path + '"]'), max = inpEl ? +inpEl.getAttribute('data-max') || 99 : 99;
    v.split(/[，,、]/).map(function (x) { return clip(x.trim(), 24); }).filter(Boolean).forEach(function (x) { if (L.indexOf(x) < 0 && L.length < max) L.push(x); });
    set(path, L); saveDraft(); render();
    var again = $('[data-tag="' + path + '"]'); if (again) try { again.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    return true;
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    var a = b.getAttribute('data-act'), f = b.getAttribute('data-f'), v = b.getAttribute('data-v'), d = S.d;
    if (S.edit && EXT.editClick && EXT.editClick(a, b) === true) return;   // 角色設定裡不一樣的按鈕（家人線不能改、切到快速創建…）
    switch (a) {
      case 'back': goBack(); break;
      case 'later': try { sessionStorage.setItem('warmth.create.session', '1'); } catch (er) { /* 略過 */ } leave(); break;
      case 'noauto': try { localStorage.setItem('warmth.create.auto', 'off'); } catch (er) { /* 略過 */ } toast('好，之後不會自動跳出來；想建角色可以從聊天的「新增角色」進來'); setTimeout(leave, 900); break;
      case 'quick': start('quick'); break;
      case 'adv': start('adv'); break;
      case 'import': S.imp = { text: '', parsed: null, note: '' }; S.view = 'import'; render(); break;
      case 'drafts': S.view = 'drafts'; render(); break;
      case 'templates': S.view = 'templates'; render(); break;
      case 'history': S.view = 'history'; render(); break;
      case 'home': if (W && W.home) W.home(); else leave(); break;
      case 'again': S.d = null; S.done = null; S.view = 'entry'; render(); break;
      case 'chat': openChat(b.getAttribute('data-conv')); break;
      case 'resume': { var id = b.getAttribute('data-id'), x = drafts().find(function (q) { return q.id === id; }); if (x) { S.d = normalize(x); S.view = S.d.mode === 'adv' ? 'adv' : 'quick'; render(); } break; }
      case 'ddel': dropDraft(b.getAttribute('data-id')); render(); toast('刪掉了'); break;
      case 'tpltab': S.tplTab = b.getAttribute('data-t') || 'basic'; render(); try { main.scrollTop = 0; } catch (e) { /* 略過 */ } break;
      case 'rtpl': { var RS = window.WarmthRoster, re = RS && RS.get(b.getAttribute('data-id')); if (!re) break; start('adv', normalize(Object.assign(blank(), JSON.parse(JSON.stringify(RS.toDraft(re)))))); toast(tr('roster.loaded', '已帶入角色設定，可以再改，最後按建立')); break; }
      case 'tpl': { var t = TEMPLATES[+b.getAttribute('data-i')]; if (!t) break; var nd = normalize(Object.assign(blank(), JSON.parse(JSON.stringify(t.d)))); if (t.d.social) nd.social = Object.assign(blank().social, t.d.social); if (t.d.dims) nd.dims = Object.assign(blank().dims, t.d.dims); if (t.d.voicePreset) { var vp = VOICES.find(function (q) { return q.k === t.d.voicePreset; }); if (vp) { nd.voice = 'lib'; nd.rate = vp.rate; nd.pitch = vp.pitch; } } start('quick', nd); break; }
      case 'next': if (d.step === 0 && !d.name.trim()) { toast('幫角色取個名字吧（也可以按「稍後設定」）'); var ni = $('[data-f="name"]'); if (ni) ni.focus(); break; } d.step = Math.min(STEPS.length - 1, d.step + 1); saveDraft(); render(); break;
      case 'skip': d.step = Math.min(STEPS.length - 1, d.step + 1); saveDraft(); render(); break;
      case 'toAdv': d.mode = 'adv'; d.sec = d.step === 2 ? 'social' : d.step === 1 ? 'speech' : 'basic'; S.view = 'adv'; saveDraft(); render(); break;
      case 'toQuick': d.mode = 'quick'; S.view = 'quick'; saveDraft(); render(); break;
      case 'sec': d.sec = v; saveDraft(); render(); break;
      case 'multi': { var L = (get(f) || []).slice(), i = L.indexOf(v), mx = +b.getAttribute('data-max') || 99; if (i >= 0) L.splice(i, 1); else if (L.length < mx) L.push(v); else { toast('最多選 ' + mx + ' 個'); break; } set(f, L); saveDraft(); render(); break; }
      case 'one':
        if (f === 'proactive' && v === 'high' && !isMember()) { memberSheet(); break; }
        set(f, v); saveDraft(); render(); break;
      case 'shclose': closeSheet(); break;
      case 'tomember': closeSheet(); if (W && W.go) W.go('Store.html'); break;
      case 'rel': if ((v === 'family') !== (d.rel === 'family')) d.relText = ''; d.rel = v; saveDraft(); render(); break;   // 「家人」那一欄跟「自訂」的整句不是同一種東西，切換時清掉
      case 'vplay': playVoice(); break;
      case 'vpick': openVoicePicker(); break;
      case 'vtune': openVoiceTune(); break;
      case 'vauto': d.voice = 'auto'; d.vsel = null; d.vt = {}; d.voicePreset = ''; saveDraft(); render(); toast('改回 AI 自動匹配了'); break;
      case 'vsvc': saveDraft(true); if (W && W.go) W.go('Voice.html#services', b); break;
      case 'sw': set(f, !get(f)); saveDraft(); render(); break;
      case 'dimsreal': d.dimsReal = 1; saveDraft(); updateEngPv(); toast('好了，儲存之後 TA 就照這組多維人格'); break;
      case 'moodreal': d.moodReal = 1; saveDraft(); updateEngPv(); toast('好了，儲存之後 TA 的心情就回到這個底色'); break;
      case 'emolife': { var lc = S.edit && S.edit.ch; if (!lc) break; try { sessionStorage.setItem('warmth.life.char', lc.id); } catch (er) { /* 略過 */ } if (W && W.go) W.go('LifeFile.html'); else toast('請從 WARMTH 手機裡打開'); break; }
      case 'impsw': if (S.imp && S.imp.parsed) { S.imp.parsed[f] = !S.imp.parsed[f]; render(); } break;
      case 'theme': d.social.theme = v; saveDraft(); render(); break;
      case 'untag': { var L2 = (get(f) || []).slice(); L2.splice(+b.getAttribute('data-i'), 1); set(f, L2); saveDraft(); render(); break; }
      case 'tagadd': { var ti = $('[data-tag="' + f + '"]'); if (ti && !addTag(f, ti.value)) ti.focus(); break; }
      case 'tagsug': { var L3 = (get(f) || []).slice(), mx2 = +b.getAttribute('data-max') || 99; if (L3.length >= mx2) { toast('最多 ' + mx2 + ' 個'); break; } if (L3.indexOf(v) < 0) L3.push(v); set(f, L3); saveDraft(); render(); break; }
      case 'ladd': { var L4 = (get(f) || []).slice(); L4.push(f === 'timeline' ? { p: '', t: '' } : f === 'circle' ? { name: '', role: '', line: '' } : f === 'examples' ? { ctx: '', q: '', a: '', bad: false } : f === 'social.accounts' ? { type: '私人小帳', nick: '', id: '', use: '' } : ''); set(f, L4); saveDraft(); render(); var last = $$('.cr-li'); last = last[last.length - 1]; if (last) { var fi = last.querySelector('input,textarea'); if (fi) try { fi.focus({ preventScroll: false }); } catch (er) { /* 略過 */ } } break; }
      case 'ldel': { var L5 = (get(f) || []).slice(); L5.splice(+b.getAttribute('data-i'), 1); set(f, L5); saveDraft(); render(); break; }
      case 'exok': { var ex = d.examples[+b.getAttribute('data-i')]; if (ex) { ex.bad = v === '1'; saveDraft(); render(); } break; }
      case 'avatar': pickAvatar(); break;
      case 'random': randomFill(); break;
      case 'ai': { var sc = b.getAttribute('data-scope'); aiFill(sc === 'opening' ? 'opening' : S.view === 'quick' ? 'q' + d.step : d.sec); break; }
      case 'names': names(); break;
      case 'nstyle': S.sheet.style = v; S.sheet.rows = null; nameSheet(); break;
      case 'nlang': S.sheet.lang = v; S.sheet.rows = null; nameSheet(); break;
      case 'ngen': genNames(); break;
      case 'nuse': { var r = S.sheet.rows[+b.getAttribute('data-i')]; if (r) { d.social.nick = r[0]; d.social.id = r[1]; if (r[2] && !d.social.sig) d.social.sig = r[2]; saveDraft(); closeSheet(); render(); toast('用了「' + r[0] + '」'); } break; }
      case 'sug': { var row = S.sheet.rows[+b.getAttribute('data-i')]; row.on = !row.on; b.setAttribute('aria-checked', String(row.on)); break; }
      case 'sugagain': { var scope = S.sheet.scope; closeSheet(); setTimeout(function () { aiFill(scope); }, 260); break; }
      case 'sugapply': { var n = 0; S.sheet.rows.forEach(function (rw) { if (!rw.on) return; n++; if (rw.k === 'secrets') { var s3 = rw.v.slice(0, 3); while (s3.length < 3) s3.push(''); d.secrets = s3.concat(d.secrets.slice(3)); } else d[rw.k] = JSON.parse(JSON.stringify(rw.v)); }); saveDraft(); closeSheet(); render(); toast(n ? '填好了 ' + n + ' 項，還是可以自己改' : '沒有勾選任何一項'); break; }
      case 'preview': openSheet('<h3 id="sh-title">角色預覽</h3><p class="sub">建立前看看 TA 的樣子。</p><div class="cr-card">' + charCard() + '</div><div class="cr-card">' + chatPreview() + '</div><div style="margin-top:12px">' + socialCard() + '</div><div style="margin-top:12px">' + shareCard() + '</div><button type="button" class="cr-btn p" style="width:100%;margin-top:14px" data-act="create">' + svg(IC.spark) + '建立角色</button>'); break;
      case 'create': if (!sheet.hidden) closeSheet(); create(); break;
      case 'impforget': forgetBatch(); break;
      case 'impbatch': importCardBatch(); break;
      case 'impsource': {
        var source = cardSources.get(S.imp.parsed);
        if (!source) return;
        var link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(source.input, null, 2)], { type: 'application/json' }));
        link.download = 'character-source.json'; link.click();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
        break;
      }
      case 'impfile': pickImport(); break;
      case 'imptext': importText(); break;
      case 'impedit': if (S.imp && S.imp.parsed) { var pd = normalize(S.imp.parsed);
        var originalCard = cardSources.get(S.imp.parsed);
        var includedBook = originalCard && embeddedBook(originalCard.cards[originalCard.index]);
        if (includedBook) pendingBooks.set(pd, { book: includedBook, enabled: !!main.querySelector('[data-import-books]:checked') });
        pd.mode = 'adv'; pd.sec = 'basic'; S.d = pd; S.view = 'adv'; saveDraft(); render(); } break;
      case 'impgo': if (S.imp && S.imp.parsed) { S.d = normalize(S.imp.parsed); S.d.mode = 'adv'; create(); } break;
      default: if (EXT.acts[a]) EXT.acts[a](b, e); break;
    }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-imp')) { if (S.imp) S.imp.text = t.value; return; }
    if (t.hasAttribute('data-impf')) { if (S.imp && S.imp.parsed) S.imp.parsed[t.getAttribute('data-impf')] = t.value; return; }
    if (t.hasAttribute('data-x')) { if (EXT.input) EXT.input(t, e); return; }
    var f = t.getAttribute('data-f');
    if (!f || !S.d) return;
    var v = t.getAttribute('data-num') ? Number(t.value) : t.value;
    set(f, v);
    if (t.type === 'range') {
      var mn = +t.min, mx = +t.max; t.style.setProperty('--p', ((v - mn) / (mx - mn) * 100).toFixed(1) + '%');
      var o = $('[data-out="' + f + '"]'); if (o) o.textContent = /rate/.test(f) ? Number(v).toFixed(2) + 'x' : /pitch/.test(f) ? Number(v).toFixed(2) : /alpha/.test(f) ? v + '%' : f === 'cap' ? v + ' 次' : v;
      if (/^dims\./.test(f)) { updateRadar(); S.d.dimsReal = 1; }
      if (/^mood\./.test(f)) S.d.moodReal = 1;
      if (/^(dims|mood)\./.test(f)) updateEngPv();
      if (f === 'social.alpha') { var bg = $('.cr-social .bg'); if (bg) bg.style.opacity = (v / 100).toFixed(2); }
    }
    $$('[data-live="' + f + '"]').forEach(function (el) { el.textContent = String(v || '').trim() || el.getAttribute('data-fb') || ''; });
    if (f === 'age' || f === 'relText') { var w = $('[data-relwarn]'); if (w) w.innerHTML = relWarn(); }
    if (f === 'opening' || f === 'callUser' || f === 'name') { var pv = $('.cr-chatpv'); if (pv) { pv.outerHTML = chatPreview(); paintImgs(); } }
    saveDraft();
  });
  root.addEventListener('change', function (e) {
    var t = e.target, f = t.getAttribute('data-f');
    if (t.tagName === 'SELECT' && f && S.d) { set(f, t.value); saveDraft(); if (f === 'world' || f === 'gender' || f === 'voiceLang' || f === 'style') render(); }
  });
  root.addEventListener('keydown', function (e) {
    var t = e.target, p = t.getAttribute && t.getAttribute('data-tag');
    if (p && (e.key === 'Enter' || e.key === ',' || e.key === '，') && !e.isComposing) { e.preventDefault(); addTag(p, t.value); }
    if (e.key === 'Escape' && !sheet.hidden) closeSheet();
  });
  root.addEventListener('focusout', function (e) {
    var t = e.target, p = t.getAttribute && t.getAttribute('data-tag');
    if (p && t.value.trim()) setTimeout(function () { if (document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-act') === 'tagadd') return; addTag(p, t.value); }, 120);
  });
  function filePick(accept, cb) {
    var inp2 = document.createElement('input');
    inp2.type = 'file'; inp2.accept = accept; inp2.style.display = 'none';
    inp2.addEventListener('change', function () { var f = inp2.files && inp2.files[0]; inp2.remove(); if (f) cb(f); });
    document.body.appendChild(inp2); inp2.click();
  }
  function pickAvatar() {
    filePick('image/*', function (f) {
      if (!/^image\//.test(f.type || 'image/')) { toast('請選一張圖片'); return; }
      var local = URL.createObjectURL(f), d = S.d;
      d.avatar = local; S.busy = 'avatar'; render();
      shrinkImg(f, 640).then(function (b) { return upload(b, 'avatar.jpg'); }).then(function (url) {
        if (S.d === d) { d.avatar = url; media[url] = { url: local }; saveDraft(); }
      }).catch(function (e) { if (S.d === d) d.avatar = ''; toast(e && e.message ? e.message : '頭像沒有上傳成功'); }).then(function () { S.busy = ''; render(); });
    });
  }
  // Android（小米、華為這些）只要 accept 裡有圖片類型，就只給「相冊／拍照」，選不到檔案；從相冊挑的 PNG 還可能被壓縮掉角色卡資料。
  // 所以 Android 不限類型、直接開檔案管理，選完再檢查副檔名
  var IMP_EXT = /\.(png|zip|json|txt|md|markdown|pdf|docx)$/i;
  function pickImport() {
    var android = /Android/i.test(navigator.userAgent || '');
    filePick(android ? '' : '.png,.zip,.json,.txt,.md,.pdf,.docx,image/png,application/zip,application/json,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document', function (f) {
      if (!IMP_EXT.test(String(f.name || '')) && !/^(image\/png|application\/(json|zip|pdf)|text\/plain)$/.test(f.type || '')) { toast('這種檔案讀不了，請選角色卡 PNG、JSON、PDF、Word、TXT 或 zip'); return; }
      importFile(f);
    });
  }

  // ---------- 給 create-more.js 用 ----------
  window.YWCreate = {
    S: S, EXT: EXT, render: render, start: start, blank: blank, normalize: normalize, fromGen: fromGen, fromLines: fromLines, fromCard: fromCard,
    batchCheck: batchCheck, batchDigest: batchDigest,
    api: api, toast: toast, esc: esc, svg: svg, IC: IC, topBar: topBar, backBtn: backBtn, filePick: filePick, upload: upload, shrinkImg: shrinkImg,
    openChat: openChat, create: create, saveDraft: saveDraft, openSheet: openSheet, closeSheet: closeSheet, clip: clip, mono: mono, F: F, sec: sec,
    main: main, foot: foot, RT: RT, REL: REL, RELS: RELS, TAGS: TAGS, WORLDS: WORLDS, lsGet: lsGet, lsSet: lsSet, paintImgs: paintImgs, imgURL: imgURL, HKEY: HKEY,
    // 角色設定（create-edit.js）用
    historyPreview: historyPreview, reviewCharacter: reviewCharacter, toPayload: toPayload, validate: validate, extraList: extraList, EXTRA_HEAD: EXTRA_HEAD, SECS: SECS, DIMS: DIMS, MOODS: MOODS, AUTO: AUTO, GENDERS: GENDERS, STYLES: STYLES,
    autoFromData: autoFromData, DND_TXT: DND_TXT, DND_OLD: DND_OLD,
    dimsOf: dimsOf, moodOf: moodOf, dimsFromText: dimsFromText, moodFromText: moodFromText, pick100: pick100, DIM_KEYS: DIM_KEYS, MOOD_KEYS: MOOD_KEYS, emoShift: emoShift, dimBias: dimBias,
    TL_HEAD: TL_HEAD, tlNodes: tlNodes, tlText: tlText, tlSplit: tlSplit, tlStrip: tlStrip, tlBackground: tlBackground,
    publishLib: publishLib, goBack: goBack, leave: leave, chars: chars, ageNum: ageNum, voicePick: VP, hostFetch: hostFetch,
    TAG_MAX: TAG_MAX, SECRET_MAX: SECRET_MAX, SECRET_LEN: SECRET_LEN, HIGH_CAP: HIGH_CAP, FREE_PRO_MAX: FREE_PRO_MAX, isMember: isMember
  };

  // ---------- 開始 ----------
  document.addEventListener('wos:hidden', function () { saveDraft(true); try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ } });
  window.addEventListener('pagehide', function () { saveDraft(true); });
  if (S.first) { try { sessionStorage.setItem('warmth.create.session', '1'); } catch (e) { /* 略過 */ } }
  if (W) { var origBack = W.handleBack; try { W.handleBack = function () { var P = VP(); if (P && P.isOpen()) { P.close(); return true; } return origBack ? origBack.apply(this, arguments) : false; }; } catch (e) { /* 略過 */ } }
  // 會員等級（主動訊息的高頻率要會員）：登入了官方帳號才問；問不到就不擋
  (function () {
    var OF = null; try { OF = window.top.YWOfficial; } catch (e) { OF = null; }
    if (!OF || !OF.base || !OF.quota || !OF.signedIn) return;
    OF.quota().then(function (q) {
      if (!q || !q.tier) return;
      S.tier = q.tier; S.tierName = q.name || '';
      if (S.view === 'adv' && S.d && S.d.sec === 'auto') render();
    }, function (e) { console.warn('[角色創建] 查不到會員等級，主動訊息先不擋', e && e.message); });
  })();
  if (VP() && W && W.api) VP().caps(api).then(function (c) { S.vcaps = (c && c.keys) || {}; if (S.d && ((S.view === 'quick' && S.d.step === 1) || (S.view === 'adv' && S.d.sec === 'voice'))) refreshVoiceSum(); });
  render();
})();
