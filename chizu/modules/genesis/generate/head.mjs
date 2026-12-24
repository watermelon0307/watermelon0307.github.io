// 一句話到底在講什麼：「可以幫我做一個記帳的 App 嗎」→「記帳」。取名字、挑骨架都用這一份，才不會一邊聽懂、一邊聽錯。
const HELLO = /^(?:嗨+|哈囉|哈嘍|hi|hello|你好|您好|欸+|誒+|喂|那個|請問(?:一下)?|不好意思|芝芝|小芝)[\s,，、~～!！]*/i;
// 說「要做東西」的話。後面接「一個」的時候，前面這些都不是名字
const ASK = '可不可以|能不能|可以|能夠|能|是否|有沒有辦法|有沒有|有辦法|想請|請|拜託|麻煩|幫忙|幫我們|幫我|幫|替我|給我|為我|芝芝|我們|我|你|妳|您|想要|想|需要|希望|打算|準備|最近|現在|順便|直接|先|再|來|要|做出|做成|做|建立|建置|建|製作|生成|產生|設計|打造|開發|寫出|寫|架設|架|搭建|搭|新增|創建|創造|變出|生出|弄出|弄|搞|有|出|開';
// 開頭像「要做東西」，其實是名字的一部分
const KEEP = /^(?:做菜|做飯|做夢|做法|寫作|寫生|寫字|寫日記|寫信|設計(?:師|圖|稿|靈感|作品|素材|報價|案)|建築|建材|有氧|有聲|有機|來賓|來電|出版|出國|出遊|出貨|出差|出勤|開會|開銷|開支|開發(?!一|個)|想法|想買|想看|想讀|想玩|需求|要點|能力|能量|先生|再生|架空|產生器|請款|請假|請求|請客|來源|來信|支出|支線|有趣|我的)/;
const NOT_PERSON = '(?!人(?!物|生|際|設|脈|員|力|類|氣))';
const COUNT = new RegExp(`^(?:(?:(?:${ASK})\\s*)*(?:一\\s*(?:個|款|套|份|本|座|間|隻|支)|個)|(?:(?:${ASK})\\s*)+(?:款|套|份|本))${NOT_PERSON}\\s*(?=\\S)`), ONE_ASK = new RegExp(`^(?:${ASK})\\s*`);
const TAIL = /[\s，,。.！!？?~～]*(?:給我(?:用|們)?|出來|好嗎|好不好|可以嗎|可不可以|行嗎|行不行|嗎|呢|吧|啊|喔|哦|唷|耶|啦|嘛|謝謝(?:你|妳|您)?|感謝|感恩|拜託)?[\s，,。.！!？?~～]*$/;
const NICE = '簡單|可愛|漂亮|好看|好用|方便|實用|小小|美美|乾淨|清爽|有趣|特別|輕巧|免費|基本|簡易|迷你|全新|新|專屬|酷';
const PLAIN = new RegExp(`^(?:(?:只)?(?:屬於)?(?:我們|我|自己|個人|大家)(?:自己)?(?:專屬|專用|在?用|家裡?)?的|(?:給|讓)(?:我們|我|自己|家人|朋友|大家|全家)(?:自己)?(?:一起)?(?:用|看|玩)的|(?:很|超|超級|非常|比較|最|更)?(?:${NICE})(?:又(?:很)?(?:${NICE}))?的|家裡的?|平常的?|每(?:一)?[天日](?:都)?(?:要|會)?(?:的)?|專門)\\s*`);
const APP = /\s*(?:用?的)?\s*(?:小)?(?:應用程式|應用|手機程式|程式|軟體|App)$/i;
// 裝東西的容器：拿掉之後剩下的才是主題。只剩容器時就留著（「網站」「清單」）
const SHELL = /\s*的?\s*(?:應用程式|應用|App|軟體|程式|小?工具(?:箱|組)?|小?系統|網站|網頁|平台|器)$/i;
const BOX = /\s*的?\s*(?:應用程式|應用|App|軟體|程式|小?工具(?:箱|組)?|小?系統|網站|網頁|平台|頁面|管理系統|管理工具|管理器|管理表|管理|紀錄本|紀錄表|紀錄簿|紀錄器|紀錄|記錄本|記錄表|記錄簿|記錄器|記錄|追蹤器|追蹤表|追蹤|提醒|清單|表格|小?助手|小幫手|助理|本子|手帳|筆記本|筆記|簿|本|表|小遊戲|遊戲|模擬器|產生器|生成器|資料庫|收藏館|收藏|圖鑑|整理|學習|練習|規劃|館|站|誌|牆|器|地方|東西)$/i;
const VERB = /^(?:可以|能夠?|用來|拿來|方便)?\s*(?:幫(?:我|忙)|讓我|用來)?\s*(?:記錄|紀錄|記下|記住|記(?!帳|事|憶)|管理|整理|收藏|收集|蒐集|追蹤|盤點|規劃|安排|統計|學習|學|背|練習|練|查詢|查|看|存|放)(?=[\u4e00-\u9fffA-Za-z\d\s])\s*/;

const clauses = (said) => String(said || '').split(/[，,。；;！!？?\n]/).map((s) => s.trim()).filter(Boolean);
const greet = (s) => { let t = s; while (HELLO.test(t)) t = t.replace(HELLO, ''); return t.trim(); };
/** 拿掉前面「幫我做一個」、後面「好嗎」：剩下要做的東西。沒有就是空字串 */
function phraseOf(clause) {
  let s = greet(clause); for (let was = ''; s !== was;) { was = s; s = s.replace(TAIL, '') || s; } if (COUNT.test(s)) return s.replace(COUNT, '').trim();
  while (ONE_ASK.test(s) && !KEEP.test(s) && s.replace(ONE_ASK, '')) s = s.replace(ONE_ASK, ''); return s.trim();
}
/** 整句話裡講「要做什麼」的那一段。有「做一個…」的優先，沒有就是第一段有內容的 */
export function headOf(said) {
  const all = clauses(said).map(greet).filter(Boolean), at = all.find((c) => COUNT.test(c) && phraseOf(c)); if (at) return phraseOf(at);
  for (const c of all) { const p = phraseOf(c); if (p) return p; } return '';
}
/** 「設計系統」的設計、「製作管理」的製作，是主題不是動詞：原本那一段也留著比 */
export const wholeHead = (said) => clauses(said).map(greet).filter(Boolean)[0] || '';
/** 主題的幾種切法，前面的比較完整：[{ text, w }]。「我的日文學習 App」→ 我的日文學習 App、日文學習、日文 */
export function coresOf(phrase) {
  const out = new Map(), go = (text, w) => {
    const s = text.trim(); if (!s || (out.get(s) || 0) >= w) return; out.set(s, w);
    const cut = (re, k) => { const t = s.replace(re, '').trim(); if (t && t !== s) go(t, w * k); }; cut(PLAIN, 0.99); cut(BOX, 0.98); cut(SHELL, 0.98); cut(VERB, s.replace(VERB, '').replace(SHELL, '') ? 0.98 : 0.8); if (/[\u4e00-\u9fff]{2}用$/.test(s)) go(s.slice(0, -1), w * 0.99); const of = s.lastIndexOf('的'); if (of > 0 && of < s.length - 1) go(s.slice(of + 1), w * 0.9);
  }; go(phrase, 1); return [...out].map(([text, w]) => ({ text, w }));
}
/** 叫什麼名字。說得太長、像在說功能的就留白 */
export function nameOf(phrase) {
  let s = phrase.replace(/^(?:給|讓)[^的]{1,8}的(?=.{2})/, ''); while (PLAIN.test(s) && s.replace(PLAIN, '')) s = s.replace(PLAIN, ''); s = s.replace(APP, '').trim();
  if (s.includes('的') && [...s].length > 9) return ''; const n = [...s].length; return n >= 2 && n <= 12 && !/^(?:可以|能夠?|用來|幫我|讓我|拿來|記錄|記下|記(?!帳|事|憶)|管理|整理|提醒|每)/.test(s) ? s : '';
}
/** 這句話是在說「記錄、收藏東西」，不是要玩的、要看的 */
export const keeps = (said) => /記錄|紀錄|記下|收藏|收集|蒐集|追蹤|盤點|清單|圖鑑/.test(said);
