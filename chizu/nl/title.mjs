// 標題：把「幫我、請、安排、記得」這些話拿掉，留下真正的內容；以及依內容猜種類與分類。
import { R } from './fold.mjs';
import { ACTION, VERBS, startsAction, EVENT_WORD, TASK_WORD, SOFT_TASK_WORD, ALL_DAY_WORD, CATEGORIES, SPEAKER } from './lexicon.mjs';

// ---- 頭尾的客套話 ----
const FAMILY = '媽|爸|哥|弟|姐|妹|兒|女|老|家(?!訪|教|庭)|朋友|同事|同學|主管|們|阿|孫|先生|太太|室友|的';
// 「請老師簽名」「麻煩房東修水管」是自己要去找人，「請」要留著；「請買牛奶」的才是客氣話
const SOMEONE = `(?:${SPEAKER}|大家|各位|他們?|她們?|對方|別人|助理|會計|師傅|管理員|警衛|店家|店員)(?!的|說|是)`;
export const ASK_SOMEONE = R`^(?:請|麻煩|拜託)(?:${SOMEONE}.|(?:小(?!心|聲|時|孩)|阿|老(?!實))[\u4e00-\u9fff](?:${VERBS}|幫)|[\u4e00-\u9fff]{2,3}(?:幫忙|協助))`;
const NOUN = '(?:行程|日程|活動|事件|待辦(?:事項)?|代辦(?:事項)?|任務|提醒|行事曆|事情)', ONE = '(?:一下|一?[個場件筆則次項])?(?:新的?)?';
const PREFIXES = [
  R`^[\s,。、;:!?~…·•*+()/|-]+`, R`^(?:嗨|嘿|哈囉|哈嘍|你好|hi|hello|hey|ok|okay)[\s,!~]+`, R`^(?:芝芝|(?:起司|chizu|cheese)(?=[\s,!:]))[\s,!~]*`,
  R`^(?:可以|能不能|可不可以|是否可以|能否|可否|能)(?=請?幫)`, R`^(?:請(?:問|[你妳您]們?)?|麻煩你?們?|拜託你?)(?!假|客|教|款|領|願|示|帖|柬|安|辭|人|的|特休|年休|補休|病|事假|喪|產|育嬰|公假|生理假|半天|一天|長假|神|吃|喝|益|託|命|罪|纓|[^,，。幫把]{1,6}(?:吃|喝|看電影)|${SOMEONE}.|(?:[小阿老][\u4e00-\u9fff]|[a-z]+\s?)(?:${VERBS}|過來|協助|代|處理|支援)|[\u4e00-\u9fff]{2,3}(?:幫忙|幫我|協助))`, R`^(?:再)?(?:幫|替|給)我(?!${FAMILY})`, R`^幫忙(?=安排|新增|記|加|排|設|把|提醒)`,
  // 「老闆說週五要交季報」：誰說的不是標題
  R`^${SPEAKER}(?:又|也|剛剛|剛)?(?:說(?!故事|話|明|書|唱|相聲|謝)|叫我們?|要我們?|交代(?:我們?)?|規定(?:我們?)?|要求(?:我們?)?|提醒我們?|通知我們?)`, R`^(?:之間|間(?=會|有|要|都|可以|想))`, R`^(?:的|之)(?!後|前)`, R`^(?:您|你)(?:已經?)?(?:預約|預訂|預定|報名|訂購|登記)(?:了|成功)?`, R`^即?將(?:會|於)?(?=舉辦|舉行|進行|召開|有|開始|於)`, R`^都?在(?=開會|上[課班]|忙|考試|比賽|受訓|訓練|實習|打工|出差|加班)`, R`^(?:補記|補登|那個|這個|就是|嗯+|呃+|啊+|對了|另外|還有|然後|接著|接下來|再來|順便|以後|之後|最後|首先|其實|應該(?:會|要)?|預計|固定|定期|統一|都|各|就)(?!是|的|業)`, R`^先(?!生|發|進|天|知|例|前|鋒)`, R`^再(?!見|生|度|版|婚|造|訪)`,
  R`^(?:還|也)(?=要|得|需要|想|必須)`, R`^(?:我|我們)?(?:要|需要|想要?|打算|得|必須|該)(?!點|求|塞|緊|不|件|害|約|道|獎|到|分|標|意|知|罪|法|像|念|素|文|幾)`, R`^(?:我|我們)(?=去|有|得|會)(?!有氧)`, R`^是(?!非|否|不)`, R`^有一?[個場次堂件]`, R`^有(?!\d+點|氧|機|線(?!上)|聲|趣|關|效|限|錢|空|人|點|些|名|夠|意|心|害|毒|一)`, R`^會(?=去|來|有|跟|和)`, /^(?:to|that)\s+(?=[a-z])/
];
// 後面被拿掉的是時間，或前面說過「幫我」，「安排／新增」才是在叫人做事；「新增功能測試」是內容
const COMMANDS = [R`^(?:安排|新增|加入|增加|加上|加|建立|記錄|記下|記|登記|排入|排|設定|設|寫下|(?:訂|預定|約定)(?=${ONE}(?:${NOUN}|[\s:"「『\ue001]|[^,。]{0,6}(?:會議?(?![室員])|課|面試|面談|討論|見面|吃飯)$)))(?!班|油|強|薪|計|帳|得|者|憶|隊|練|程|骨|毒|位|房|餐|票|書|做)${ONE}(?:${NOUN}(?=[\s:「『"\ue001]|.))?(?:到|在|進)?(?:行事曆|日曆|日程表?)?(?:裡|中|上)?`];
const COMMAND_NOUN = R`^(?:安排|新增|加入|增加|建立|記錄|登記|設定|設)${ONE}${NOUN}(?=[\s:「『"\ue001]|[^\s])[\s:]*`, HAS_REQUEST = R`(?:幫|替|給)我(?!${FAMILY})|麻煩|請`;
const REMEMBER = R`^(?:千萬|一定|務必)?(?:要|得|請)?(?:記得|別忘(?:了|記)?|不要忘(?:了|記)?|不能忘(?:了|記)?)(?:要|得)?(?!那|當|以前|小時|第一|曾|我們|你|他|她)`;
// 句尾多出來的「了」（開會了、交報告了）
const DONE_END = R`[^為除忘到算罷極壞破斷沒完好錯漏爛掉死丟滿舊髒停走光空通瘋醒醉老濕乾冷熱痛懂累餓渴病傷裂鬆鈍糊焦酸臭黃黑瘦胖高低多少贏輸亂卡當過]了$`;
const SUFFIXES = [
  /[\s,。、;:!?~…·•*+(/|-]+$/, R`(?:謝謝你?們?|感謝你?|感恩|拜託了?|麻煩了?|辛苦了|多謝|thanks?|thank you|thx|please)$`, R`[喔哦唷囉啦吧嘍耶]$|(?:好)?[嗎呢]$`, DONE_END, R`(?:好不好|可以嗎|行嗎)$`
];
const LEFTOVER_END = R`(?:(?:已|將|預計|暫)*(?:訂|定|排|辦|改|安排|舉行|舉辦)於|(?:的)?(?:時間|日期)?(?:就)?(?:是|在|於|為|定在|訂在|排在|改在|約在|設在|選在|安排在|開始於)|從|最晚|最遲|會|要|就|每)$`, KEEP_END = R`(?:現在|存在|不在|還在|機會|開會|聚會|約會|茶會|晚會|[週月例年晨早]會|書會|樂會|唱會|宴會|[^\s]會|需要|重要|成就|認為|行為)$`;
const PUT_ON = R`^(?:把|將)(.+?)(?:安排|排|放|加|記|訂|約|設|寫|塞|卡|改)(?:在|到|進|入|去|上)?(?:行事曆|日曆|日程)?(?:裡|中|上)?$`;
const PAIRS = [['「', '」'], ['『', '』'], ['"', '"'], ['“', '”'], ["'", "'"], ['【', '】'], ['(', ')'], ['（', '）']];

// 「請幫我…」「芝芝，可以幫我…嗎」是在叫人做事：先整個拿掉，後面就和直接說事情一樣
const POLITE = R`^[\s,。!~]*(?:(?:嗨|嘿|哈囉|哈嘍|你好|hi|hello|hey|芝芝|chizu|cheese)[\s,!~。:]*)*(?:可以|能不能|可不可以|是否可以|能否|可否|能)?(?:請|麻煩|拜託)?你?(?:幫|替)我(?!${FAMILY})[\s,:]*`;
export const politeLength = (key) => { const m = POLITE.exec(key); return m && /[^\s,。!?~]/.test(key.slice(m[0].length)) ? m[0].length : 0; };

/** 一段文字：raw 是原文，key 是折好的同長度文字，pos 是每個字在原句的位置（補上的空白是 -1）；三個一起裁。 */
export const piece = (text, key, from, to) => ({ raw: text.slice(from, to), key: key.slice(from, to), pos: Array.from({ length: to - from }, (_, k) => from + k), next: key[to] });
const slice = (t, a, b = t.raw.length) => ({ raw: t.raw.slice(a, b), key: t.key.slice(a, b), pos: t.pos.slice(a, b), next: b >= t.raw.length ? t.next : undefined });
const trim = (t) => { const a = t.raw.length - t.raw.trimStart().length, b = t.raw.trimEnd().length; return slice(t, a, Math.max(a, b)); };
function stripHead(t, asked) {
  let hit = false;
  const cut = (re) => { const m = re.exec(t.key); if (m && m[0].length && m[0].length < t.key.length) { t = slice(t, m[0].length); hit = true; return true; } return false; };
  for (let n = 0; n < 12; n++) {
    hit = false;
    for (const re of PREFIXES) cut(re);
    cut(REMEMBER); cut(COMMAND_NOUN);
    if (asked.on) for (const re of COMMANDS) cut(re);
    if (!hit) return t;
  }
  return t;
}
function stripTail(t, kept) {
  for (let n = 0, hit = true; hit && n < 8; n++) {
    hit = false;
    for (const re of SUFFIXES) {
      const m = re.exec(t.key), len = m && (/^[^喔哦唷囉啦吧嘍耶\s]了$/.test(m[0]) ? 1 : m[0].length);
      // 「跟老闆說我不去了」：要講給別人聽的話，句尾的「了」是話的一部分，一個字都不能少
      if (m && re === DONE_END && kept?.(t.pos[t.pos.length - 1])) continue;
      if (m && len < t.key.length) { t = slice(t, 0, t.key.length - len); hit = true; }
    }
  }
  return t;
}
const unquote = (t) => { for (const [a, b] of PAIRS) if (t.raw.length > 2 && t.raw.startsWith(a) && t.raw.endsWith(b) && !t.raw.slice(1, -1).includes(a)) return slice(t, 1, t.raw.length - 1); return t; };

const SET_FOR = R`(?:已|將|預計|預定|暫)*(?:訂|定|排|辦|改|安排|將|預計)$`, WHOLE = R`[決規確設約檢鑑固穩協法制校修擬]$`, HELD_ONLY = R`^\s*(?:舉行|舉辦|召開|進行)\s*$`, SET_HELD = R`(?:已經?|將|預計|預定|暫)*(?:決|確|議|敲|暫)定$`;
/** 接在時間前後的虛字：「會議時間是（明天）」「（明天）的會議」 */
function trimJoint(t, i, all) {
  // 「會議決定（於週五三點）舉行」：後面只剩舉行，決定的就是時間
  const held = t.next === '于' && (!all[i + 1] || HELD_ONLY.test(all[i + 1].key)) && SET_HELD.exec(t.key); if (held?.index) return slice(t, 0, held.index);
  // 「講座訂（於 1/8）」「說明會將（於下週三）舉行」：後面拿掉的時間是「於」開頭才算，「日文檢定 1/12」不動
  const set = t.next === '于' && SET_FOR.exec(t.key), m = (set && !WHOLE.test(t.key.slice(0, set.index)) && set) || (KEEP_END.test(t.key) ? null : LEFTOVER_END.exec(t.key));
  return m && m[0].length ? slice(t, 0, m.index) : t;
}
// 「報告（最晚下週一）交」→ 交報告
const LONE_VERB = R`^(?:要)?(交|繳|付|還|寄出?|送出|提交|完成|繳交|繳納|做完|寫完|弄完|給)$`;
function swapVerb(parts) {
  if (parts.length !== 2) return parts;
  const m = LONE_VERB.exec(parts[1].key.trim());
  ACTION.lastIndex = 0;
  if (!m || !parts[0].key.trim() || ACTION.test(parts[0].key.trim())) return parts;
  const k = parts[1].key.indexOf(m[1]);
  return [slice(parts[1], k, k + m[1].length), trim(parts[0])];
}
const isHan = (c) => /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/.test(c ?? '');
/** 把拿掉時間後剩下的幾段接起來；中文之間不留空白，英文之間留一格。 */
function joinParts(parts) {
  let out = { raw: '', key: '', pos: [] }, open = false;
  for (const p of parts) {
    const a = trim(out), b = trim(p), l = a.raw[a.raw.length - 1], r = b.raw[0];
    const spaced = open || /^\s/.test(p.raw), gap = l && r && !(isHan(l) && isHan(r)) && (spaced || !(isHan(l) || isHan(r))) ? ' ' : '';
    open = /\s$/.test(p.raw);
    out = { raw: a.raw + gap + b.raw, key: a.key + gap + b.key, pos: [...a.pos, ...(gap ? [-1] : []), ...b.pos] };
  }
  return out;
}
// 「每三個月換一次濾心」：次數已經寫進重複規則
const ONCE_IN = R`^([^\s一]{1,3})一次(?=[^\s])`, ONCE_END = R`^(.{2,}?)一次$`;
function dropOnce(t) {
  const end = ONCE_END.exec(t.key), m = end ? null : ONCE_IN.exec(t.key);
  return end ? slice(t, 0, end[1].length) : m ? joinParts([slice(t, 0, m[1].length), slice(t, m[0].length)]) : t;
}
// 「跟陳醫師約（1/5 下午三點）回診」：約好的時間拿走後，「約」就多出來了
const ARRANGE = R`^(?:跟|和|與|同)[^約]{0,13}?[^約預邀合條紐大節隱租簽契解赴失違相]約\s*(?!談|會|診|定|訪|束|好|了|見|時間|妥|滿|略|出|砲)`;
// 「跟小明說好（明天下午三點）打球」：講好的就是時間，名稱是「跟小明打球」
const AGREED = R`^(?:(?:我們?|咱們)?((?:跟|和|與|同)[^\s,。]{1,12}?)(?:都|已經?)?(?:說|講|約|談|喬|敲)(?:好|定)|(?:我們|大家|咱們)?(?:都|已經?)?(?:說|講)好)了?(?:要|會|在|於)?\s*(?=[^\s,。])`;
// 「會議確定（改在週五三點）」：確定的是時間
const SETTLED = R`(?:時間|日期)?(?:都|已經?|終於|最後)*(?:確定|決定|敲定|喬好|喬定|排定|訂好|說定)了?$`, END_EVENT = new RegExp(`(?:${EVENT_WORD.source})$`);
function dropArrange(t) {
  const ok = AGREED.exec(t.key); if (ok) { const at = ok[1] ? t.key.indexOf(ok[1]) : 0; return joinParts([ok[1] ? slice(t, at, at + ok[1].length) : slice(t, 0, 0), slice(t, ok[0].length)]); }
  const set = SETTLED.exec(t.key); if (set?.index && END_EVENT.test(t.key.slice(0, set.index))) return slice(t, 0, set.index);
  const m = ARRANGE.exec(t.key);
  return m && startsAction(t.key, m[0].length) ? joinParts([slice(t, 0, m[0].lastIndexOf('约')), slice(t, m[0].length)]) : t;
}
// kept(位置)：這個字是不是在一段要講給別人聽的話裡（句尾的字不能當成語氣詞拿掉）
export function cleanTitle(parts, { timed = false, repeated = false, asked: told = false, kept } = {}) {
  const asked = { on: told || parts.some((p) => HAS_REQUEST.test(p.key)) || (timed && parts.length > 1 && R_COMMAND_ONLY.test(parts[0].key)) || (timed && R_COMMAND_ONLY.test(parts[0]?.key ?? '')) };
  const said = parts.length > 1 ? parts.filter((p) => !GREETING.test(p.key.trim())) : parts;
  let t = joinParts(swapVerb((said.length ? said : parts).map(trimJoint).filter((p, _, all) => p.key.trim() && !(all.length > 1 && HELD_ONLY.test(p.key)))));
  t = unquote(stripTail(stripHead(t, asked), kept));
  const put = PUT_ON.exec(t.key);
  if (put) t = stripTail(stripHead(slice(t, 1, 1 + put[1].length), asked), kept);
  t = unquote(stripTail(stripHead(t, asked), kept));
  if (repeated) t = dropOnce(t);
  if (timed) t = dropArrange(t);
  // 「約在中山站見」拿掉地點只剩「約見」
  return MEET_ONLY.test(t.key) ? { ...t, raw: '見面', key: '见面' } : t;
}
// 轉貼的通知開頭常有「親愛的家長您好」
const GREETING = R`^(?:親愛的|敬愛的|尊敬的|各位)?[^,。]{0,10}(?:您好|你好|大家好|早安|午安|晚安|平安)$`;
// 拿掉時間、地點、人之後只剩這些字，等於沒說要做什麼
const FILLER_ONLY = R`^(?:補記|補登|記錄|記一?下|備忘(?:一下)?|(?:請|麻煩)?[幫替給]我(?:記一?下|安排|新增|加入|增加|建立|記錄|記下|登記|設定|設|排|訂|預定)?|麻煩|安排|新增|加入|增加|建立|記錄|記下|登記|設定|設|排|訂|預定|幫忙|我想|我要|你|我|妳|好|嗯|喔|ok|行|可以|的|了|事|事情|時間|日期|地點|是|有|要|請|也|還|個|一個|這|那|這件事|那個|這個|芝芝|謝謝|感謝|再|就|都|會|去|來|和|跟|與|約|a|the|to|and|with|please|for|at|on|in|of|是在|就是|吧|呢|啊|之後|以後|往後|都要?|都會|都有|都是|也要|一樣|各|一次|分別|每一?[次場堂節回]|第[一二三四五六七八九十\d]+節課?|(?:下一?次|這次|第一次|首次)(?:是|在|為)?|(?:至少|最少|最多|大概|大約|差不多|預計|預估|估計)+|(?:至少|最少|最多|大概|大約|差不多|預計|預估|估計)*(?:要|需要|得|會)*(?:花|用|抓|留|耗時|需時|費時))?$`;
export const isFiller = (key) => FILLER_ONLY.test(key) || GREETING.test(key);
const R_COMMAND_ONLY = R`^\s*(?:請|麻煩)?(?:安排|新增|加入|增加|建立|記錄|記一?下|登記|設定|設|排)\s*$`, MEET_ONLY = R`^約?(?:見|見面|碰面)$`;

// ---- 種類與分類 ----
const DUE_WORD = /\bdeadline\b/;
/** 沒有明說時，靠時間的樣子與字詞分日程、待辦。 */
export function guessKind(key, w) {
  if (w.deadline || (w.date && DUE_WORD.test(key))) return 'task';
  if (w.clock || w.moment || w.endClock || w.endBy || w.days || w.endDate || w.date?.endDate) return 'event';
  // 「寄生日禮物」「訂旅遊行程」：開頭是要做的事，後面的生日、旅遊只是在說明
  if (TASK_WORD.test(key) || ASK_SOMEONE.test(key)) return 'task';
  if (ALL_DAY_WORD.test(key) || EVENT_WORD.test(key)) return 'event';
  if (SOFT_TASK_WORD.test(key)) return 'task';
  return w.date || w.part || w.repeat || w.span || w.weekdays || w.length ? 'event' : 'task';
}
// 「跟同事吃飯、和主管打球」是交際，不是工作
const SOCIAL = R`(?:同事|同仁|主管|老闆|老師|教授)[^,。]{0,6}(?:吃(?!藥)|喝|聚餐|聚會|唱歌|看電影|看展|打[球牌麻]|爬山|出遊|逛|玩|小酌)`;
export const guessCategory = (key) => (SOCIAL.test(key) ? 'fun' : CATEGORIES.find(([, re]) => re.test(key))?.[0] ?? 'other');
