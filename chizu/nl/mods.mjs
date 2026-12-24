// 附加條件：網址、時區、衝突處理、提醒、優先級、彈性。認到就把那幾個字蓋掉，剩下的才拿去找時間和標題。
import { Y, G, R, at, behind, fold } from './fold.mjs';
import { QTY, num } from './number.mjs';
import { readTime } from './clock.mjs';
import { cover } from './when.mjs';
import { ZONES, SPEAKER } from './lexicon.mjs';
import { enNumber } from './dates.mjs';

const EDGE_L = '(?:^|[\\s,。;、!?:(\\ue001]+)', EDGE_R = '(?=$|[\\s,。;、!?:)\\ue001])';

// ---- 網址 ----
const URL_RE = /(?:https?:\/\/|www\.)[^\s\u3000-\u303f\uff00-\uffef\u4e00-\u9fff<>"']+|(?:[a-z0-9-]+\.)*(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|discord\.gg|line\.me)\/[^\s\u3000-\u303f\uff00-\uffef\u4e00-\u9fff<>"']+/gi;
const URL_LABEL = R`(?:(?:線上)?(?:會議)?(?:連結|網址|鏈接)|(?:meeting )?link|url)\s*(?:是|為|:)?\s*$`, URL_TAIL = /[.,;:!?)\]}]+$/;
const HOSTS = [[/zoom\.us/i, 'Zoom'], [/meet\.google\.com/i, 'Google Meet'], [/teams\.(?:microsoft|live)\.com/i, 'Teams'], [/webex\.com/i, 'Webex'], [/discord\.gg/i, 'Discord'], [/line\.me/i, 'LINE']];
function pullUrls(state) {
  for (const m of state.text.matchAll(URL_RE)) {
    const url = m[0].replace(URL_TAIL, ''), label = URL_LABEL.exec(behind(state.work, m.index, 24)), from = label ? m.index - (label.input.length - label.index) : m.index;
    state.take('url', from, m.index + url.length, { url: /^https?:/i.test(url) ? url : 'https://' + url, place: HOSTS.find(([re]) => re.test(url))?.[1] ?? null, at: [m.index, m.index + url.length] });
  }
}
// 會議代碼、密碼不是標題，收進備註
const CODES = G`(?:會議|zoom |meeting )?(?:id|代碼|號碼)\s?(?:是|為|:)?\s?\d[\d\s-]{6,}\d|(?:會議)?(?:密碼|passcode|password|pwd|pin)\s?(?:是|為|:)?\s?[a-z0-9]{3,}`;
function pullCodes(state) { for (const m of state.work.matchAll(CODES)) state.take('note', m.index, m.index + m[0].length, true); }

// ---- 時區 ----
const ZONE_OF = new Map(ZONES.flatMap(([tz, names]) => [...names].map((n) => [n, tz])));
const ZONE_EN = { tokyo: 'Asia/Tokyo', seoul: 'Asia/Seoul', 'new york': 'America/New_York', nyc: 'America/New_York', eastern: 'America/New_York', pacific: 'America/Los_Angeles', la: 'America/Los_Angeles', london: 'Europe/London', uk: 'Europe/London', paris: 'Europe/Paris', berlin: 'Europe/Berlin', singapore: 'Asia/Singapore', 'hong kong': 'Asia/Hong_Kong', sydney: 'Australia/Sydney', taipei: 'Asia/Taipei', taiwan: 'Asia/Taipei', japan: 'Asia/Tokyo' };
const names = [...ZONE_OF.keys()].sort((a, b) => b.length - a.length), zh = names.filter((n) => !/[a-z]/.test(n)).join('|'), short = names.filter((n) => /[a-z]/.test(n)).join('|');
const ZONE_ZH = new RegExp(`(?:以|用|按)?(${zh})(?:当地)?(?:的)?时间(?:的)?`, 'g'), ZONE_SHORT = new RegExp(`(\\d|[ap]m|点|半)\\s?\\(?(${short})(?:([+-]\\d{1,2})(?::?([0-5]\\d))?)?\\)?(?![a-z0-9])`, 'g'), ZONE_WORD = new RegExp(`\\b(${Object.keys(ZONE_EN).join('|')}) time\\b`, 'g');
function pullZones(state) {
  for (const m of state.work.matchAll(ZONE_ZH)) state.take('zone', m.index, m.index + m[0].length, ZONE_OF.get(m[1]));
  for (const m of state.work.matchAll(ZONE_WORD)) state.take('zone', m.index, m.index + m[0].length, ZONE_EN[m[1]]);
  for (const m of state.work.matchAll(ZONE_SHORT)) {
    const from = m.index + m[1].length, offset = m[3] && `${m[3][0]}${m[3].slice(1).padStart(2, '0')}:${m[4] ?? '00'}`;
    state.take('zone', from, m.index + m[0].length, offset ?? ZONE_OF.get(m[2]));
  }
}

// ---- 國定假日不用（有重複才算，「國定假日不用上班」只是在說一件事） ----
const HOLI = '(?:國定假[日期]|國定節[日慶]|法定假日|例假日|放假日|休假日|放假|連假|假日|節日|紅字)(?:的?時候|時|那[天次]|當[天日]|的?話|期間|通通|全部)*';
const HOLI_OFF = '(?:就|則|都|也|會|要|請|自動|一律)*(?:不(?:用|要|必|需要|去|算|排|安排|上|開|辦|做|跑|練)|免|除外|例外|跳過|略過|排除|扣除|休息|停止|暫停|取消|停|休)(?:了|一次|那[次天]|去|上|課|跑步?|做|練|排|安排|開會?)*';
const HOLI_IN = '(?:不過|但是?|然後|而且)?(?:如果|若是?|要是|假如|只要)?(?:剛好|正好)?(?:遇到|遇上|碰到|碰上|逢|撞到|卡到|適逢)?';
const SKIP_HOLI = [G`${HOLI_IN}${HOLI}${HOLI_OFF}(?=$|[\s,。;、!)\ue001])`, G`(?:除了|扣掉|扣除|排除|跳過|略過|避開|不含|不包含|不包括|不算)(?:遇到)?${HOLI}(?:以外|之外|外)?(?=$|[\s,。;、!)\ue001都每])`];
const REPEATS = R`每|隔[一二兩三四\d]?[天日週周月]|平日|工作日|固定|天天|週週|(?:週|星期|禮拜)[一二三四五六日天](?:[一二三四五六日天]|到|至|、)`, WEEKEND_TOO = R`(?:^|[^定])假日`;
/** 這句話是不是在說「國定假日不用」。 */
export const skipsHolidays = (text) => { const s = fold(text); return SKIP_HOLI.some((re) => { re.lastIndex = 0; return re.test(s); }); };
function pullHolidays(state) {
  if (!REPEATS.test(state.work)) return;
  // 「每天跑步，假日休息」的假日連週末一起算；「國定假日」「放假日」不算
  for (const re of SKIP_HOLI) for (const m of state.work.matchAll(re)) state.take('skipHolidays', m.index, m.index + m[0].length, WEEKEND_TOO.test(m[0].replace(R`放假日|休假日`, '')) ? 'weekend' : 'holiday');
}

// ---- 撞到其他行程怎麼辦 ----
const OTHERS = '(?:其他|別的|其它|另外的|現有|已有|原本|原有)?的?(?:行程|事情|活動|會議|時間|事|安排)?', HIT = `(?:時間)?(?:真的)?(?:有|會|被|跟|和)?${OTHERS}(?:有|會)?(?:撞到|撞期|撞行程|撞時間|撞|衝突|重疊|卡到|衝到|打架|強碰)(?:了|到)?${OTHERS}(?:的?話|時|的時候)?`;
const IF = '(?:如果|假如|若是?|萬一|要是|假設)?', THEN = '[,\\s]*(?:那?就|再|則|請|可以|都|也)*(?:幫我|替我|麻煩|自動|直接)*(?:你)?';
const MOVE = '(?:再|另外?|重新|改|換|挪|移|調)*(?:找|排|改|換|挪|移|調|延)(?:到|去|個|一個|成|開)?(?:最近的?|下一個|合適的?|適合的?|其他|別的|其它|另一個|後面)?的?(?:空閒時間|空閒的時間|空閒的?時段|有空的時間|沒事的時間|空檔|空閒|時間|時段|日子|天|空的時間)?';
// 「如果有其他行程，就幫我找空閒時段」：沒說「撞到」，但有「如果」又說了怎麼辦，意思一樣
const BUSY_THEN = '(?:如果|假如|若是?|萬一|要是)(?:那時候?|當天|那個時段)?(?:已經)?有(?:其他|別的|其它|另外的)的?(?:行程|事情|活動|會議|安排|事)(?:的?話|時|的時候)?';
const FATE = [
  ['keep', '(?:沒有?)?(?:關係|沒差|照排|照舊|照樣排?|保留|無所謂|沒問題|還是(?:要|照)?排|都?可以|ok|不管)'], ['skip', '(?:跳過|略過|算了|不要?排了?|不用排了?|取消|不要?安排了?|放棄)(?:那次|這次|就好)?'], ['ask', '先?(?:問|告訴|通知|提醒|跟)(?:一下)?我(?:說|一聲|一下|決定|看看)?'], ['find_free', MOVE]
].map(([value, tail]) => [value, G`(?:${IF}${HIT}|${BUSY_THEN})${THEN}${tail}`]);
const AVOID = G`(?:不要|別|不能|避免|不可以|不想)(?:跟|和|與)?${OTHERS}(?:重疊|衝突|撞到|撞期|撞在一起|撞|打架|強碰)${OTHERS}|避開${OTHERS}(?:行程|會議|活動)`, ANYWAY = G`(?:不管|不論|無論)(?:有沒有|會不會|是否)?(?:衝突|撞期|重疊|撞到)(?:都|也)?(?:要排|照排|排|沒關係)?`;
function pullConflict(state) {
  for (const [re, value] of [[ANYWAY, 'keep'], [AVOID, 'find_free'], ...FATE.map(([v, r]) => [r, v])]) {
    for (const m of state.work.matchAll(re)) if (startsWithWord(state.work, m.index)) state.take('conflict', m.index, m.index + m[0].length, value);
  }
}
const startsWithWord = (s, i) => !/[a-z]/.test(s[i]) || !/[a-z]/.test(s[i - 1] ?? '');

// ---- 提醒 ----
const UNIT = '(?:天|日|小時|鐘頭|分鐘|週|星期|禮拜|個月|分(?=前|鐘|提|叫))', AMT = `${QTY}\\s?(?:個半|個)?\\s?${UNIT}(?:半)?`, MORE = `\\s*(?:、|,|和|跟|與|及|以及|還有|加上)\\s*(?:提前|提早|前)?`, AMTS = `${AMT}(?:${MORE}${AMT})*`;
const EACH = Y`(${QTY})\s?(個半|個)?\s?(${UNIT})(半)?|[^\d一二兩三四五六七八九十半百]`, UNIT_MIN = [[R`分`, 1], [R`時|鐘頭`, 60], [R`天|日`, 1440], [R`週|星期|禮拜`, 10080], [R`月`, 43200]];
// 找誰提醒：「通知客戶」「提醒同事」是要做的事，不是叫芝芝提醒
const ASK_ME = '(?:(?:提醒|通知|告訴|叫醒|叫|喊|提示|通報)(?:我們?)(?:一?[次下聲])?|跟我說(?:一?聲)?|提醒(?:一?[次下聲])(?!他|她|你)|提醒(?=[\\s,。;、!?)\\ue001]|$))';
const AFTER_WORD = '(?:\\s|都|各|再|先|要|就|請|記得|會|也|的時候)*', BEFORE_WORD = '(?:(?:開始|會議|出發|上課|活動|開會|行程|考試|表演|結束)前|提前|提早|事先|預先|事前|前)';
const EARLY = G`(都|全部|每[件個])?(?:請|記得|並|再|也|然後|要|各)*(?:幫我|麻煩)?(${BEFORE_WORD})?\s*(${AMTS})\s*((?:之|以)?前)?${AFTER_WORD}${ASK_ME}`;
const EARLY_ALONE = G`(?:^|[,。;\n\s])\s*(都|全部)?(提前|提早)\s*(${AMTS})(?=[\s]*(?:[,。;\n]|$))`, LABEL = G`提醒(?:時間)?\s?(?:設(?:定|在|為)?|:|是|在)?\s?(?:提前|提早|前)?\s?(${AMTS})(?:(?:之|以)?前)?${EDGE_R}`;
const DAY_WORD = `(當天|當日|那天|那一天|前一[天日]|前一?[晚夜]|前天晚上?|前(${QTY})天|前一?個?(?:週|禮拜|星期))`, DAY_AT = G`(都)?(?:請|記得|並|再|也|然後|要|在|於)*提?${DAY_WORD}`;
const ON_TIME = G`(?:到時候?|時間到了?|時間一到|準時|當下|開始時|到點)${AFTER_WORD}${ASK_ME}`, NEVER = G`(?:不用|不要|不必|別|無需|免|不需要)(?:再)?(?:設)?(?:提醒|通知)(?:我)?(?:了)?`;
const EN_UNIT = '(minute|min|hour|hr|day|week)s?', EN_AMT = `(?:\\d{1,3}|an?|one|two|three|half an?)\\s*-?\\s*(?:minute|min|hour|hr|day|week)s?`;
const EN_EARLY = new RegExp(`(?:and |please )?(?:remind|alert|notify) me\\s+(?:at )?(${EN_AMT}(?:(?:\\s*,\\s*|\\s+and\\s+)${EN_AMT})*)\\s+(?:before|earlier|ahead|in advance|prior|early)(?:\\s+(?:it|the (?:event|meeting)))?(?:\\s+starts)?|with an?\\s+(${EN_AMT})\\s+reminder|(${EN_AMT})\\s+(?:before )?reminder`, 'g'), EN_EACH = new RegExp(`(\\d{1,3}|an?|one|two|three|half an?)\\s*-?\\s*${EN_UNIT}`, 'g'), EN_MIN = { minute: 1, min: 1, hour: 60, hr: 60, day: 1440, week: 10080 };

export function amounts(s) {
  const out = [];
  for (let i = 0; i < s.length; ) {
    const m = at(EACH, s, i);
    if (m?.[1] && num(m[1]) !== null) out.push(Math.round((num(m[1]) + (m[2]?.length === 2 || m[4] ? 0.5 : 0)) * UNIT_MIN.find(([re]) => re.test(m[3]))[1]));
    i += m ? m[0].length : 1;
  }
  return out;
}
const early = (list) => list.map((min) => ({ offsetMinutes: min }));

function pullEarly(state) {
  EARLY.lastIndex = 0;
  // 「3 月 2 日，前兩週提醒我」會先從「2 日」認起，沒有「前」就往後再找
  for (let m; (m = EARLY.exec(state.work)); ) if (m[2] || m[4]) state.take('remind', m.index, m.index + m[0].length, early(amounts(m[3])), { all: !!m[1] }); else EARLY.lastIndex = m.index + 1;
  for (const m of state.work.matchAll(EN_EARLY)) state.take('remind', m.index, m.index + m[0].length, early([...(m[1] ?? m[2] ?? m[3]).matchAll(EN_EACH)].map((x) => (/^half/.test(x[1]) ? 0.5 : enNumber(x[1])) * EN_MIN[x[2]])));
  for (const m of state.work.matchAll(LABEL)) state.take('remind', m.index, m.index + m[0].length, early(amounts(m[1])));
  for (const m of state.work.matchAll(EARLY_ALONE)) { const lead = /^[\s,。;]*/.exec(m[0])[0].length; state.take('remind', m.index + lead, m.index + m[0].length, early(amounts(m[3])), { all: !!m[1] }); }
}
// 「前一天晚上八點提醒我」「當天早上提醒」：後面可以接時段和時刻，最後一定要有「提醒」
const TO_ASK = Y`${AFTER_WORD}${ASK_ME}`, IS_NIGHT = R`[晚夜]`, IS_WEEK = R`週|禮拜|星期`, SAME_DAY = R`^(?:當|那)`;
function pullDayAt(state, env) {
  for (const m of state.work.matchAll(DAY_AT)) {
    let i = m.index + m[0].length, part = IS_NIGHT.test(m[2]) ? 'evening' : null, clock = null;
    for (let k = 0; k < 3; k++) {
      const gap = /^[\s的]*/.exec(state.work.slice(i))[0].length, tok = readTime(state.work, i + gap, env, true);
      if (tok?.t === 'part') part = tok.part; else if (tok?.t === 'clock') clock = tok; else break;
      i = tok.to;
    }
    const ask = at(TO_ASK, state.work, i);
    if (!ask) continue;
    const days = SAME_DAY.test(m[2]) ? 0 : IS_WEEK.test(m[2]) ? 7 : m[3] ? num(m[3]) : IS_NIGHT.test(m[2]) && /^前天/.test(m[2]) ? 2 : 1;
    if (!clock && !part && !days) continue;
    state.take('remind', m.index, i + ask[0].length, [{ days, clock: clock && { h: clock.h, m: clock.m, exact: clock.exact, part: clock.part ?? part }, part }], { all: !!m[1] });
  }
}
const REMIND_ME = G`(?:請|記得|並|再|也|然後|要|麻煩|到時)*(?:幫我|麻煩你?)?(?:設(?:定|個|一個)?)?(?:提醒|通知|叫醒|叫)(?:我們?|自己)(?:一下|一聲|一次)?(?:要|說|去(?=[繳買拿寄]))?|(?:please )?(?:remind|alert|notify) me(?: to| that| about)?\b|(?:set )?(?:a |an )?(?:reminder|alarm)(?: to| for)?\b`;
// 「媽媽叫我買醬油」是媽媽說的，不是叫芝芝提醒
const ASKED_BY = R`(?:^|[\s,。;、\ue001])${SPEAKER}\s*$`;
function pullReminders(state, env) {
  for (const m of state.work.matchAll(NEVER)) state.take('noRemind', m.index, m.index + m[0].length, true);
  pullDayAt(state, env); pullEarly(state);
  for (const m of state.work.matchAll(ON_TIME)) state.take('remind', m.index, m.index + m[0].length, early([0]));
  for (const m of state.work.matchAll(REMIND_ME)) if (startsWithWord(state.work, m.index) && !ASKED_BY.test(behind(state.work, m.index, 24))) state.take('remindMe', m.index, m.index + m[0].length, true);
}

// ---- 優先級、彈性 ----
const VERY = '(?:真的|非常|超級|超|很|十分|特別|最|蠻|挺|相當)*', THIS = '(?:這件事?|這個|此事|這次|這)?(?:是)?';
const TAGS = [
  ['priority', 'low', G`${THIS}(?:不急|不趕(?:時間)?|不緊急|不用急|慢慢來|no rush|low priority)(?:著?做|的)?${EDGE_R}`], ['priority', 'low', G`${EDGE_L}${THIS}(?:不重要|低優先)(?:的)?${EDGE_R}`], ['priority', 'low', G`(?:等|如果|要是)?(?:我)?(?:有空|有時間|有閒|閒的時候|空的時候)(?:(?:的話|時(?!間)|的時候)(?:再|就)?|再|就)(?:來|去)?|(?:什麼時候|隨時)都?可以`],
  ['priority', 'critical', G`${EDGE_L}${THIS}${VERY}(?:緊急|急|火急|十萬火急|趕)(?:件|的事?)?[!~喔哦]*${EDGE_R}|\basap\b|\burgent(?:ly)?\b|(?:最|超)高優先(?:級)?`],
  ['priority', 'high', G`${EDGE_L}${THIS}${VERY}(?:重要|優先|要緊)(?:的事?)?[!~喔哦]*${EDGE_R}|高優先(?:級|權)?|優先(?:級|處理)[:]?高?|\b(?:very )?important\b(?! \w+ing)|\bhigh priority\b`], ['priority', 'high', G`一定要(?:記得)?|務必(?:要)?|必須要?|千萬要|絕對要|儘快|盡快|盡早|儘早`],
  ['flexibility', 'tentative', G`(?:先)?暫定(?:是|在|為)?|暫時(?:排|訂|定)(?:在)?|(?:有)?可能(?!性|是因)(?:會|要|需要)?|也許(?:會|要)?|或許(?:會|要)?|說不定(?:會|要)?|(?:時間)?(?:還)?(?:不確定|未確定|待確認|待定|未定)|先(?:抓|卡|佔)(?:個)?(?:時間|位|位子)?|\btentative(?:ly)?\b|\bmaybe\b|\btbd\b|\btbc\b`],
  ['flexibility', 'flexible', G`(?:時間|日期)?(?:都|還)?(?:可以|可|能)(?:再)?(?:前後)?(?:調整|彈性|挪動?|改|商量|喬)(?:時間)?|(?:時間)?(?:很|比較)?彈性(?!上班|工時|疲乏|繃帶|放假|襪|布|課程)(?:時間|調整|安排)?|時間(?:都可以|不固定|不拘|隨意|隨便)|不用準時|\bflexible\b`]
];
function pullTags(state) {
  for (const [kind, value, re] of TAGS) for (const m of state.work.matchAll(re)) {
    const lead = /^[\s,。;、!?:(\ue001]*/.exec(m[0])[0], open = lead.lastIndexOf('('), from = m.index + (open >= 0 ? open : lead.length), close = open >= 0 && state.work[m.index + m[0].length] === ')' ? 1 : 0;
    if (/^[a-z]/.test(m[0]) || m[0].length > lead.length) state.take(kind, from, m.index + m[0].length + close, value);
  }
}

/**
 * 認出所有附加條件。回 { work, mods }：work 是蓋掉已認字的文字，mods 依位置排好。
 * mods：{ kind:'url'|'zone'|'conflict'|'remind'|'noRemind'|'remindMe'|'priority'|'flexibility'|'skipHolidays'|'note', from, to, value, all? }
 */
export function pullMods(text, folded, env) {
  const state = {
    text, work: folded, mods: [],
    take(kind, from, to, value, more) {
      if (from >= to || /\ue001/.test(state.work.slice(from, to).replace(/^\ue001+|\ue001+$/g, ''))) return;
      state.mods.push({ kind, from, to, value, ...more });
      state.work = cover(state.work, from, to);
    }
  };
  pullUrls(state); pullCodes(state); pullZones(state); pullHolidays(state); pullConflict(state); pullReminders(state, env); pullTags(state);
  state.mods.sort((a, b) => a.from - b.from);
  return { work: state.work, mods: state.mods };
}
