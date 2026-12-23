// 從筆記裡找「名詞 → 解釋」，拿來做知識卡片與出題：A 是 B、A：B、A（B）、表格兩欄、英文 X is a …、日文 X とは …。
// 寧可少抓也不要亂抓：會議的「時間：」「地點：」、分工的「阿凱：借投影機」、敘述句的「今天是星期三」都不算知識。
import { fold } from './hans.mjs';
import { tokens, sentenceSpans } from './seg.mjs';
import { isStop, isNoun, wordClass } from './lexicon.mjs';
import { parseLines, plain } from './lines.mjs';

const set = (s) => new Set(s.trim().split(/\s+/).map(fold));
// 冒號前面是這些字，後面只是欄位內容，不是解釋。
export const LABELS = set(`主旨 時間 日期 地點 地址 住址 出席 出席者 列席 與會 與會者 主席 主持 主持人 記錄 紀錄 記錄人 人數 電話 手機 傳真 網址 連結 網站 信箱 電子郵件 價格 價錢 費用 金額 數量 總價 總計 合計 小計 備註 附註 註 註解 注意 注意事項 提醒 小提醒 材料 食材 調味料 作法 做法 步驟 份量 標題 主題 題目 副標 來源 出處 作者 導演 演員 版本 狀態 進度 優先 負責人 負責 聯絡人 聯絡 對象 目的 目標 結論 決議 結果 原因 理由 成因 問題 優點 缺點 重點 摘要 例 例句 例如 例子 範例 比如 像是 問 答 解 風險 卡住 計畫 下週計畫 待辦 分工 預算 心得 感想 收穫 評分 天氣 心情 早餐 午餐 晚餐 點心 工作 生活 學習 建議 想法 說明 內容 項目 名稱 單字 讀音 意思 用途 常見用途 可能的收入 他說 她說 我說 他 她 我 time date location place attendees note notes todo example action agenda from to cc bcc subject re source author price total tel phone fax email mail website url tip tips warning summary status owner q a ps 主角 配角 反派 結局 開頭 情節 場景 人物 角色 伏筆`);
const PRONOUN = /^(?:这|那|我|你|他|她|它|其|每|有|在|当|如|因|所|就|也|都|还|但|而|且|或|和|与|被|把|将|让|请|如果|因为|所以|但是|今天|明天|昨天|现在|以前|后来|最近|目前|今年|去年|明年)/;
const NAMED = /(?:学说|理论|假说|定律|定理|原理|法则|主义|效应|模型|公理|悖论)$/;
const PERSON = /^(?:[小阿老][^的是]|[^的是]{2,3}(?:先生|小姐|老师|医师|经理))$/;
const NOUN_ENDING = /[型式法性率器机力学品员者量体系区部门权制论派界圈层级症费税券表图线站店厂院馆室物]$/; // 「需求拉動型」：最後一個字單獨看不是名詞，接在後面就是
const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
const unquote = (s) => s.trim().replace(/^[「『"“'《〈【]+|[」』"”'》〉】]+$/g, '').trim();

const NOT_IN_TERM = new Set([...'的了们吗呢是有在把被会就也都']);
// 像不像一個名詞：不能以代名詞、時間、虛詞開頭，結尾要是名詞或沒看過的詞。
function isTerm(raw, { loose = false } = {}) {
  const s = unquote(raw), f = fold(s);
  if (!s || width(s) > 14 || LABELS.has(f) || /[，。、；：！？!?,;]/.test(s) || PRONOUN.test(f) || /^\d/.test(f)) return false;
  if (/^第[一二三四五六七八九十\d]+/.test(f)) return false;
  const list = tokens(s).filter((t) => t.type !== 'punct');
  if (!list.length || list.length > 6) return false;
  if (/^[\u4e00-\u9fff]{3,7}$/.test(f) && list.every((t) => t.text.length === 1 || !t.cls) && list.filter((t) => !t.cls).reduce((n, t) => n + t.text.length, 0) > 1 && !/[的了是在有不]/.test(f)) return true; // 音譯的名字會被切碎：鐵｜達尼｜號
  const last = list[list.length - 1], cls = (t) => t.cls || (t.type === 'latin' && isStop(t.text) ? 's' : null);
  if (last.type === 'num' && !/^[a-z]/.test(f)) return false; // 「控制在兩分鐘」不是名詞，「iPhone 15」是
  if (['s', 't'].includes(cls(last)) || cls(list[0]) === 't' || (cls(list[0]) === 's' && !loose)) return false;
  if (list.every((t) => ['s', 'w', 't'].includes(cls(t)) || t.type === 'num')) return false;
  if (list.some((t) => NOT_IN_TERM.has(fold(t.text)))) return false;
  if (list.length > 1 && /(?:作用|反应|现象|系统|制度|运动|策略|模式|机制|指数|指标|曲线|循环|结构|技术|活动|关系|过程)$/.test(f)) return true; // 「蒸散作用」：最後一個詞單獨看太空泛，合起來是名詞
  return loose || isNoun(cls(last)) || cls(last) === null || cls(last) === 'v' || (cls(last) === '1' && (list.length === 1 || NOUN_ENDING.test(f)));
}

// 解釋常用這些字收尾，它們平常不算有內容的名詞
const DEF_TAIL = set('方式 方法 過程 現象 狀態 能力 行為 東西 部分 結果 關係 條件 程度 單位 性質 作用 工具 概念 文章 作品 故事 規則 原則 時期 階段 事件 活動 制度 組織 語言 物質 技術 系統 情況 情形 時間 數量 比例 總和 差距 反應 力量 動作 地方 地區 國家 人 事 線 面 點 量 值 數 領導人 領袖 創辦人 創始人 發明家 科學家 哲學家 作家 詩人 畫家 導演 作曲家 政治家 將軍 首都 器官 元素 激素');
// 解釋要像解釋：結尾是名詞，或「一種／一個…」開頭。用來分辨「粒線體是細胞的能量工廠」和「重點是三點開始」。
function isDefinition(raw) {
  const first = fold(raw).split(/[，,；;。.]/)[0];
  if (first.length < 4 || /[吗呢?？]$/.test(first) || /^(?:我|你|他|她|不|没|否|在|从|因为|为了|要|很|非常|最好|对的|错的|真的|可以|应该)/.test(first)) return false;
  if (/^(?:一[种个款部项门套本位座场条艘架台辆间家颗只头棵株份张幅首支把栋段道群组对片块所类名]|由|用来|指)/.test(first)) return true;
  const list = tokens(first).filter((t) => t.type !== 'punct'), last = list[list.length - 1];
  return /的/.test(first) && !!last && ((isNoun(last.cls) || last.cls === null) && last.text.length > 1 || DEF_TAIL.has(fold(last.text)));
}

const REPORT = /^(?:[^，,。]{0,24}?(?:认为|指出|表示|主张|提到|强调|说|写道))[，,：:\s]+/;
// 「牛頓第一定律，又叫慣性定律，說的是…」中間插一句別名也認得
const IS_STRONG = /^(.{1,24}?)\s*(?:（[^）]{1,40}）|\([^)]{1,60}\))?\s*(?:[，,]\s*(?:又|也|亦)(?:叫做?|称为?|名)[^，,]{1,14})?[，,]?\s*(说的是|讲的是|是指|指的是|就是指|的意思是|意思是|意指|定义为|的定义是|全名是|全名为|全名叫|全称是|全称为|原名是|又称为|又称|也称为|也叫做|也叫|亦称|俗称|简称为|简称|等于|是一种|是一类|是一套|是一门|是一项)\s*(.{2,})$/;
const IS_PLAIN = /^(.{1,20}?)\s*(?:（[^）]{1,40}）|\([^)]{1,60}\))?\s*是(?!不是|否|非|的|在|从|因|为|要|很)(.{4,})$/;
const LOCATED = /^(.{1,20}?)\s*((?:位于|位在|坐落于|成立于|创立于|诞生于|出生于|出版于|建于|始于)[^，,]{1,20}[，,]\s*(?:也|更)?是.{4,})$/;
const FORMULA = /^([\p{L}\p{N} ]{1,16}?)\s*=\s*(.{3,})$/u; // 「速度＝距離÷時間」
const CALLED = /^(.{4,}?)[，,]?\s*(?:这个过程|这种过程|这个现象|这种现象|这种情况|这种情形|这种状态|这种方法|这个方法|这种关系|这)?(?:就|便)?(?:被)?(?:叫做|叫作|称为|称作|称之为)\s*(.{1,20}?)[。.]?$/;
const EN_IS = /^(?:the |a |an )?([a-z][\w' -]{0,40}?)(?: \([^)]+\))? (is|are|was|means|refers to|stands for)(?: defined as)? ((?:an?|the|when|to|any|one|short for)\b.{6,})$/i;
const EN_APPOSITION = /\b([a-z][a-z-]{3,}), (?:the|an?) ((?:(?!(?:the|an?|that|which|of|for|used|in) )[a-z-]+ ){1,3}(?:that|which|of|for|used|in) [^,.;]{4,})/i;
const JA_TOHA = /^(.{1,20}?)とは[、,]?\s*(.{3,}?)(?:のことです|のことだ|のこと|です|である|だ)?[。.]?$/;

// 「葉綠體只存在於植物，把光能轉換成化學能，這個過程叫做光合作用」：指的是最後那個分句，太短才往前多拿一句。
function lastClause(s) {
  const parts = s.split(/([，,；;])/), n = parts.length;
  return n < 3 ? s : parts[n - 1].trim().length >= 7 ? parts[n - 1].trim() : parts.slice(-3).join('').trim();
}
const trimEnd = (s) => s.replace(/[。．.！!；;，,、\s]+$/, '');

// 一句話 → 0 或 1 條解釋
function fromSentence(text) {
  const head = REPORT.exec(fold(text));
  const cut = head && !NAMED.test(head[0].replace(/(?:认为|指出|表示|主张|提到|强调|说|写道)[，,：:\s]+$/, '')) ? head[0].length : 0;
  const s = text.slice(cut).replace(/^所[謂谓]的?\s*/, '').replace(/^([^，,]{2,16})[，,]\s*(?:就|也就)是(?:指|說|说)?(?=.{4})/, '$1是指'), f = fold(s);
  const slice = (from, len) => s.slice(from, from + len);
  let m;
  if ((m = IS_STRONG.exec(f))) {
    const at = f.length - m[3].length, keep = /^(?:是一|全名|全称|原名|又称|也称|也叫|亦称|俗称|简称|等于)/.test(m[2]) && !/^是一/.test(m[2]);
    const term = slice(0, m[1].length), from = /^是一/.test(m[2]) ? at - m[2].length + 1 : keep ? at - m[2].length : at;
    if (isTerm(term, { loose: true })) return { term, definition: s.slice(from), kind: 'is' };
  }
  if ((m = LOCATED.exec(f)) && (isTerm(slice(0, m[1].length), { loose: true }) || /^\p{Script=Han}{2,6}\s?\d{2,4}$/u.test(m[1]))) /* 台北 101 */ return { term: slice(0, m[1].length), definition: s.slice(f.length - m[2].length), kind: 'is' };
  if ((m = FORMULA.exec(f)) && /[\p{Script=Han}]|[+×÷*/^²]/u.test(m[2]) && !/[;{}]|==|=>|^(?:const|let|var|int|def) /.test(f) && (/\p{Script=Han}/u.test(f) || /^[A-Z][A-Za-z]{0,3}$/.test(slice(0, m[1].length))) && isTerm(slice(0, m[1].length), { loose: true })) return { term: slice(0, m[1].length), definition: s.slice(f.length - m[2].length), kind: 'is' };
  if ((m = CALLED.exec(f)) && isTerm(slice(f.lastIndexOf(m[2]), m[2].length))) return { term: slice(f.lastIndexOf(m[2]), m[2].length), definition: lastClause(slice(0, m[1].length)), kind: 'called' };
  if ((m = /^(.{2,14}?)(?:认为|主张|指出|是说)[，,：:]?(.{6,})$/.exec(f)) && NAMED.test(m[1]) && isTerm(slice(0, m[1].length), { loose: true })) return { term: slice(0, m[1].length), definition: s.slice(f.length - m[2].length), kind: 'theory' };
  if ((m = JA_TOHA.exec(s)) && isTerm(m[1], { loose: true })) return { term: m[1], definition: m[2], kind: 'is' };
  if ((m = IS_PLAIN.exec(f))) {
    const term = slice(0, m[1].length), definition = s.slice(f.length - m[2].length);
    if (isTerm(term) && isDefinition(definition)) return { term, definition, kind: 'is' };
  }
  if ((m = EN_IS.exec(s)) && enTerm(m[1])) return { term: m[1].trim(), definition: m[3], kind: 'is' };
  if ((m = EN_APPOSITION.exec(s)) && enTerm(m[1])) return { term: m[1], definition: s.slice(s.indexOf(m[2], m.index) - 4).replace(/^\W*(?:the|an?)?\s*/i, '').split(/[.;]/)[0], kind: 'is' };
  return null;
}
const enTerm = (t) => { const w = t.trim().split(/\s+/); if (/^[A-Z][A-Z\d]+$/.test(w.join(''))) return true; return w.length <= 4 && !isStop(w[0]) && !isStop(w[w.length - 1]) && !/^(?:this|that|it|there|here|he|she|they|we|i|you|what)\b/i.test(t); };

// 「A：B」：前面短、像名詞，後面有內容；時刻（14:00）與網址不算。
function fromColon(text) {
  const m = /^([^：:]{1,28}?)\s*(：|:(?=\s|[^\d/\s]))\s*(.{2,})$/.exec(text);
  if (!m || /^\/\//.test(m[3])) return null;
  const term = unquote(m[1].replace(/[（(][^）)]*[)）]\s*$/, ''));
  if (PERSON.test(fold(term)) || /^(?:https?|ftp)$/i.test(term)) return null;
  const foreign = /^[〜～~\p{L}\p{M}\s'’·・-]+$/u.test(term) && !/\p{Script=Han}{3,}/u.test(term);
  if (!isTerm(term, { loose: foreign || /^[〜～~]/.test(term) }) && !/^[〜～~]\S/.test(term)) return null;
  if (LABELS.has(fold(term))) return null;
  return { term, definition: m[3], kind: 'colon' };
}

// 「A（B）」：括號裡是外文、縮寫、全名或短解釋。日期、數量、語氣補充不算。
function fromParens(text) {
  const out = [];
  for (const m of text.matchAll(/([^\s，。、；：！？（）()「」『』《》]{1,20}|[A-Za-z][\w .-]{1,30}?)\s*[（(]([^（）()]{2,40})[)）]/g)) {
    const inside = m[2].trim(), f = fold(inside), latin = /^[A-Za-z][A-Za-z0-9 .,'&/-]+$/.test(inside);
    if (/^[\d\s.,:/~-]+$/.test(inside) || /^(?:一|二|三|四|五|六|日|周.|星期.|不含|含|约|共|已|未|要|可|请|上次|下次|这|那|例|如|见|同|注|图|表|第|或|也|和|及|还|就|有|没)/.test(f) || /^(?:e\.?g|i\.?e|see|fig|optional)/i.test(inside)) continue;
    const term = lastNoun(m[1]);
    if (!term || (!latin && !isDefinition(inside) && !isTerm(inside) && !explains(term, f))) continue;
    if (!latin && wordClass(inside) === 'v') continue;
    out.push({ term, definition: inside, kind: 'alias' });
  }
  return out;
}

// 「通貨膨脹（物價持續上漲、錢變薄）」是解釋，「手機（螢幕破了）」「會議（改到下午）」是補充
const explains = (term, f) => ['science', 'money', 'mind', 'society', 'subject', 'body'].includes(wordClass(term)) && f.length >= 5 && !/[了过我你他她吗呢吧\d]|昨|今|明天|上周|下周|改到|记得/.test(f);
// 括號前常黏著前文（「負責看粒線體（…」），只取最後一串名詞。
function lastNoun(s) {
  if (/^[A-Za-z]/.test(s)) return enTerm(s) ? s.trim() : null;
  const list = tokens(s);
  let i = list.length;
  while (i > 0) { const t = list[i - 1]; if (t.type === 'word' && (isNoun(t.cls) || t.cls === null || (t.cls === 'v' && i < list.length)) || t.type === 'latin') i--; else break; }
  const term = i < list.length ? s.slice(list[i].from) : '';
  return term.length > 1 && isTerm(term) ? term : null;
}

const WORD_HEAD = /单字|生词|词汇|词语|片语|文法|句型|单词|word|term|vocab/i;
const DEF_HEAD = /意思|解释|定义|说明|中文|翻译|内容|名称|答案|描述|meaning|definition|description|answer/i;
const READ_HEAD = /读音|发音|拼音|假名|词性|reading|kana|pronunciation/i;

function fromTables(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].kind !== 'table') continue;
    let end = i;
    while (end < lines.length && (lines[end].kind === 'table' || lines[end].kind === 'tablerule')) end++;
    const rows = lines.slice(i, end).filter((l) => l.kind === 'table'), hasHead = lines[i + 1]?.kind === 'tablerule' || looksLikeHead(rows);
    const head = hasHead ? rows[0].cells.map(fold) : [];
    let def = head.findIndex((h, k) => k > 0 && DEF_HEAD.test(h));
    if (def < 0) def = rows[0].cells.length - 1;
    const read = head.findIndex((h, k) => k > 0 && k !== def && READ_HEAD.test(h));
    // 單字表問「是什麼意思」，其他表格（最高峰｜玉山）問「是哪一個」，出題要分得出來
    const kind = read > 0 || WORD_HEAD.test(head[0] || '') || head.some((h) => /意思|解释|中文|翻译|meaning/.test(h)) ? 'vocab' : 'table';
    for (const r of rows.slice(hasHead ? 1 : 0)) {
      const term = plain(r.cells[0]), body = plain(r.cells[def] || ''), note = read > 0 ? plain(r.cells[read] || '') : '';
      if (!term || !body || width(term) > 24 || /^[\d\s.,:/-]+$/.test(term)) continue;
      out.push({ term, definition: note ? `${body}（${note}）` : body, kind, span: [r.from, r.to] });
    }
    i = end - 1;
  }
  return out;
}
const looksLikeHead = (rows) => rows.length > 1 && rows[0].cells.some((c) => DEF_HEAD.test(fold(c)) || READ_HEAD.test(fold(c)) || LABELS.has(fold(c)));

// 單字筆記常寫成「ephemeral - 短暫的」「慣性 → 物體保持原本狀態的性質」；「台北 → 高雄」是路線
function fromArrow(text) {
  const m = /^(.{1,32}?)\s*(?:→|->|=>|——?|–|\s-\s)\s*(.{2,})$/.exec(text);
  if (!m) return null;
  const term = unquote(m[1]), latin = /^[a-zA-ZÀ-ɏ][\w'’ À-ɏ-]*$/.test(term), kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term), def = m[2].trim();
  if (/→|->/.test(def) || /^[\d\s:/.,-]+$/.test(def)) return null;
  if (latin ? /\p{Script=Han}/u.test(def) && enTerm(term) : kana && /\p{Script=Han}/u.test(def)) return { term, definition: def, kind: 'vocab' };
  return isTerm(term) && isDefinition(def) ? { term, definition: def, kind: 'is' } : null;
}

const RANK = { is: 5, called: 5, theory: 5, table: 4, vocab: 4, colon: 3, alias: 2 };

// → [{ term, definition, span:[from,to], kind }]，依原文順序；同一個名詞只留最像定義的那條。
export function extractFacts(text) {
  const src = String(text ?? ''), lines = parseLines(src), found = [...fromTables(lines)];
  const speech = new Set(); // 「分工」「待辦」底下的「名字：事情」是派工，不是解釋
  let duty = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], label = fold(plain(l.content)).replace(/[：:\s]+$/, '');
    if (l.kind === 'heading' || (l.kind === 'text' && width(label) <= 8)) duty = /分工|待办|行动|负责|工作分配|action|todo|计划$/.test(label);
    if (duty) speech.add(i);
  }
  const first = lines.findIndex((l) => l.kind !== 'blank'), hasBody = lines.slice(first + 1).some((l) => l.kind !== 'blank');
  for (const s of sentenceSpans(src, lines)) {
    if (s.kind === 'heading' || speech.has(s.line)) continue;
    if (hasBody && s.kind === 'text' && s.line === first && width(s.text) <= 20 && !/[。.！!？?]$/.test(s.text)) continue; // 「化學：酸與鹼」是整篇的標題
    const body = plain(s.text), span = [s.from, s.to];
    const main = fromSentence(trimEnd(body)) || fromColon(trimEnd(body)) || fromArrow(trimEnd(body));
    if (main) found.push({ ...main, span });
    for (const a of fromParens(body)) if (fold(unquote(main?.term || '')) !== fold(a.term)) found.push({ ...a, span });
  }
  const best = new Map();
  for (const f of found) {
    const term = unquote(f.term), definition = trimEnd(f.definition.trim()), key = fold(term);
    if (!term || definition.length < 1 || fold(definition) === key) continue;
    const old = best.get(key);
    if (!old || RANK[f.kind] > RANK[old.kind]) best.set(key, { term, definition, span: f.span, kind: f.kind });
  }
  return [...best.values()].sort((a, b) => a.span[0] - b.span[0] || a.term.length - b.term.length);
}
