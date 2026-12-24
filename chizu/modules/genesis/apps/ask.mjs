// 問話變成查詢：「評分最高的三部」「這個月花了多少」「還沒看完的有哪些」→ 條件、排序、要算什麼。
// 純函式：給一張表和一句繁體的話。聊天、專屬助手、現成流程問的都是這一份。
//   readAsk(表, 話) → { where, tests, search, sort, desc, limit, calc, field, group, bucket, said:[用到的條件], lost:[看不懂的字] }
// 讀懂的字會挖掉，最後還剩下有意思的字，就是沒看懂的條件：一定要講出來，不能默默給全部。
import { foldText } from '../../../core/find.mjs';
import { today, addDays, addMonths, dateOf, endOfMonth, nowISO, localTz } from '../../../core/time.mjs';
import { parseWhen, chineseNumber } from '../../../nl/index.mjs';
import { queryRows } from '../../../genesis/scope.mjs';
import { byDefaultToday, isPast, isDue, isYearly } from './days.mjs';

const GONE = '\u0001', list = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]), uniq = (l) => [...new Set(l)];
const NUMERIC = new Set(['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration', 'formula', 'rollup']), LINKS = new Set(['relation', 'person']);
const MEASURE = '(?:部|本|個|則|項|條|張|篇|筆|次|位|人|隻|只|件|首|間|家|堂|題|盆|箱|名|種|樣|枚|款|場|份|盒|張)', NUM = '(\\d[\\d,]*(?:\\.\\d+)?|[零一二兩三四五六七八九十百千萬半]+)', number = (s) => { const n = chineseNumber(String(s).replace(/,/g, '')); return typeof n === 'number' && Number.isFinite(n) ? n : null; };

/** 一句話，讀過的字挖掉。名字照簡繁都通的樣子比，規則照繁體寫 */
function reading(text) {
  const raw = String(text ?? '').normalize('NFKC'), fold = foldText(raw), w = { text: fold.length === raw.length ? raw : fold, fold, whole: fold };
  w.cut = (a, b) => { const gap = GONE.repeat(b - a); w.text = w.text.slice(0, a) + gap + w.text.slice(b); w.fold = w.fold.slice(0, a) + gap + w.fold.slice(b); };
  w.take = (re) => { const m = re.exec(w.text); if (m) w.cut(m.index, m.index + m[0].length); return m; };
  return w;
}

// ---------- 名字：欄位、選項、打勾欄、資料裡真的有的值 ----------
const DOING = /中$|^(?:正在|在)/, SEE = /[看讀追做玩聽學寫用]$/;
const coreOf = (name) => name.replace(/^(?:已經?|正在?|在)/, '').replace(/(?:了|中)$/, ''), verbOf = (name) => coreOf(name).replace(/(?:到|完|好|過|掉|齊)+$/, '');
/** 選項平常會怎麼說：已看完＝看完；觀看中＝在看、正在看 */
function optionWords(name) { const core = coreOf(name), last = core.slice(-1), out = [name]; if (core.length > 1) out.push(core); if (DOING.test(name) && core) out.push('正在' + core, core + '中', ...(SEE.test(core) ? ['正在' + last, '在' + last, last + '到一半'] : [])); return uniq(out); }
const dayStem = (name) => name.replace(/^(?:哪天|哪一天|什麼時候|上次)/, '').replace(/(?:那一?天|那日|日期|的日子|時間|時候|日)$/, '');
function valuesIn(src, f) { const out = new Set(); for (const it of src.items) { for (const v of list(src.get(it, f.id))) { const s = LINKS.has(f.type) ? src.related?.(f)?.item?.(v)?.title || src.nameOf?.(v) : v; if (typeof s === 'string' && s.trim().length > 1 && s.length <= 16) out.add(s.trim()); } if (out.size > 400) break; } return out; }
function namesOf(src) {
  const out = [], put = (word, x) => word && out.push({ ...x, word: foldText(word) });
  for (const f of src.fields) {
    if (f.main) { for (const it of src.items.slice(0, 3000)) if (it.title?.trim().length > 1) put(it.title.trim(), { kind: 'title', f, v: it.title }); continue; }
    if (f.type === 'check') { put(f.name, { kind: 'tick', f }); put(coreOf(f.name).length > 1 && coreOf(f.name), { kind: 'tick', f }); put(verbOf(f.name), { kind: 'tick', f, notYet: true }); continue; }
    put(f.name, { kind: 'field', f }); if (f.type === 'date' && dayStem(f.name).length > 1) put(dayStem(f.name), { kind: 'day', f });
    for (const o of f.options || []) { for (const x of optionWords(o.name)) put(x, { kind: 'option', f, o }); if (o.done) put(verbOf(o.name), { kind: 'option', f, o, notYet: true }); }
    if (f.type === 'tags' || f.type === 'text' || LINKS.has(f.type)) for (const v of valuesIn(src, f)) put(v, { kind: 'value', f, v });
  }
  return out.sort((a, b) => b.word.length - a.word.length || (a.notYet ? 1 : 0) - (b.notYet ? 1 : 0));   // 長的先比，「看完那天」才不會被「看完」吃掉
}
const NOT = /(?:還沒有?|還未|尚未|沒有?|未|不是|不算|除了)$/, NOT_YET = /(?:還沒有?|還未|尚未|沒有?|未)$/;
/** 前面有沒有寫「還沒、不是」；「有沒有想看的」不算 */
function notBefore(w, at, re) { const m = re.exec(w.text.slice(0, at)); return m && !(m[0][0] === '沒' && w.text[m.index - 1] === '有') ? m[0].length : 0; }
/** 只有一個字的選項（胸、火、一）很容易撞到別的字，要貼著欄位名或單獨出現才算 */
function standsAlone(w, at, name) { const f = foldText(name), a = w.whole.slice(0, at), b = w.whole.slice(at + 1); return a.endsWith(f) || /(?:是|为|=|:)$/.test(a) || b.startsWith(f) || (!/[一二三四五六七八九十a-z]/.test(w.whole[at]) && (/^(?:的|系|类|型)/.test(b) || /[练做吃喝玩买打学用]$/.test(a) || !a || !b)); }
/** 英文和數字要整段一樣：「17」不能對到「170」裡面 */
const cutsWord = (w, at, n) => (/[a-z0-9]/.test(w.whole[at]) && /[a-z0-9.]/.test(w.whole[at - 1] || '')) || (/[a-z0-9]/.test(w.whole[at + n - 1]) && /[a-z0-9]/.test(w.whole[at + n] || ''));
function mentions(src, w) {
  const hits = [];
  for (const x of namesOf(src)) for (let at = w.fold.indexOf(x.word); at >= 0; at = w.fold.indexOf(x.word, at + 1)) {
    const no = ['option', 'tick', 'value'].includes(x.kind) ? notBefore(w, at, x.notYet ? NOT_YET : NOT) : 0; if (x.notYet && !no) continue; if (x.word.length === 1 && !x.notYet && x.kind !== 'field' && !standsAlone(w, at, x.f.name)) continue; if ((x.word.length === 1 && x.kind === 'field') || cutsWord(w, at, x.word.length)) continue;
    hits.push({ ...x, no: !!no, at }); w.cut(at - no, at + x.word.length); break;
  }
  return hits.sort((a, b) => a.at - b.at);
}

// ---------- 時間 ----------
const UNIT_DAYS = { 天: 1, 日: 1, 週: 7, 周: 7, 星期: 7, 禮拜: 7 }, YEARS = { 大前年: -3, 前年: -2, 去年: -1, 今年: 0, 明年: 1 };
const back = (n, unit) => (UNIT_DAYS[unit] ? addDays(today(), 1 - n * UNIT_DAYS[unit]) : addDays(addMonths(today(), -n * (unit === '年' ? 12 : 1)), 1));
const monthOf = (y, m) => { const from = `${y}-${String(m).padStart(2, '0')}-01`; return { from, to: endOfMonth(from) }; };
const LATEST = /最近[^，,]*(?:哪一[^些]|是哪|是誰|一次)/;
/** 說的是哪段時間 → { from, to, say, due }。日期套件往未來想，問的多半是過去，差別在這裡補 */
function readWhen(w) {
  const now = today(), year = +now.slice(0, 4); let m;
  if ((m = w.take(/過期|逾期|超過期限/))) return { to: addDays(now, -1), say: '已經過了', due: true };
  if ((m = w.take(new RegExp(`(?:最近|過去|近|這|前)\\s*${NUM}\\s*個?(天|日|週|周|星期|禮拜|月|年)(?:以?內|以?來|之內)?`)))) return { from: back(number(m[1]) || 1, m[2]), to: now, say: `在最近 ${number(m[1]) || 1} ${/[週周]|星期|禮拜/.test(m[2]) ? '週' : m[2] === '月' ? '個月' : m[2] === '年' ? '年' : '天'}` };
  if ((m = w.take(new RegExp(`(大前年|前年|去年|今年|明年|(?:19|20)\\d\\d\\s*年)\\s*的?\\s*(?:${NUM}\\s*月份?|([上下])半年)?`)))) { const y = m[1] in YEARS ? year + YEARS[m[1]] : parseInt(m[1], 10), mo = m[2] && number(m[2]), r = mo >= 1 && mo <= 12 ? monthOf(y, mo) : m[3] ? { from: `${y}-${m[3] === '上' ? '01-01' : '07-01'}`, to: `${y}-${m[3] === '上' ? '06-30' : '12-31'}` } : { from: `${y}-01-01`, to: `${y}-12-31` }; return { ...r, say: '在' + m[0].replace(/\s/g, ''), firm: true }; }
  if ((m = w.take(/這幾天/))) return { from: addDays(now, -6), to: now, say: '在最近 7 天' };
  if (!LATEST.test(w.text) && (m = w.take(/(?:最近|近期|這陣子|這段時間)(?!\s*(?:的|一次|[加新增看讀買記收做完]*的?\s*(?:\d|[一二兩三四五六七八九十]+\s*[部本個筆件張篇])))/))) return { from: addDays(now, -29), to: now, say: '在最近 30 天' };
  const p = parseWhen(w.text.replace(/\u0001/g, '，'), { now: nowISO(), tz: localTz() }); if (!p?.span || !(p.date || p.range)) return null;
  const phrase = w.text.slice(p.span[0], p.span[1]).trim(), bare = /^[\d一二三四五六七八九十]+月/.test(phrase); w.cut(p.span[0], p.span[1]); const r = { ...(p.range || { from: p.date, to: p.date }) };
  const tail = w.text.slice(p.span[1]), cut = (re) => { const t = re.exec(tail); if (t) w.cut(p.span[1], p.span[1] + t[0].length); return t; }, say = '在' + phrase.replace(/(?:到期|截止|以前|之前|前|以?內)+$/, '');
  if (p.deadline && p.date) return { from: now <= r.to ? now : undefined, to: r.to, say: /以前|之前|前$/.test(phrase) ? `在${phrase}` : `${say}${/內/.test(phrase) ? '內' : ''}`, due: /到期|截止|期限|以?內/.test(phrase), before: /以前|之前|前$/.test(phrase), exact: !/內|前/.test(phrase) && r.to };
  if (cut(/^\s*(?:以後|之後|起|開始)/)) return { from: r.from, to: undefined, say: `在${phrase}以後` }; cut(/^\s*(?:到現在|為止)/);
  return { ...r, say, due: !!p.deadline, bare };
}
const SOON = /明天|後天|下[週周個]|要|該|快/;
/** 這段時間看哪一欄：說到的那一欄 → 快到期的 → 記做過的事的 → 第一個日期 → 加進來的時間 */
function dayField(src, hits, when, text) {
  const days = src.fields.filter((f) => f.type === 'date'), named = hits.find((h) => ['field', 'day'].includes(h.kind) && h.f.type === 'date'); if (named) return (SOON.test(text) && days.find((f) => isDue(f) && foldText(f.name).includes(named.word))) || named.f;
  const done = hits.find((h) => h.kind === 'option' && h.o.done && !h.no && coreOf(h.o.name).length > 1), same = done && days.find((f) => foldText(f.name).includes(foldText(coreOf(done.o.name)))); if (same) return same;
  if (when.due || /到期|截止|過期|快到/.test(text) || SOON.test(text)) { const f = days.find(isDue) || days.find((x) => !isPast(x)); if (f || when.due) return f || null; }
  const usual = days.find((f) => byDefaultToday(f) && !isDue(f)); if (/新增|加入|[加收記]了|加的|收進|建立/.test(text) && !usual) return null;
  return usual || days.find(isPast) || days.find((f) => !isYearly(f)) || null;
}
const short = (d) => (d ? `${+d.slice(0, 4) !== new Date().getFullYear() ? d.slice(0, 4) + '/' : ''}${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''), spanText = ({ from, to }) => (from && to ? (from === to ? '' : `（${short(from)}～${short(to)}）`) : from ? `（${short(from)} 起）` : to ? `（到 ${short(to)}）` : '');
const inside = (d, { from, to }) => !!d && (!from || d >= from) && (!to || d <= to);
/** 生日只看幾月幾日，跨年也要對 */
const yearly = (d, { from, to }) => { if (!d) return false; const x = d.slice(5), a = from?.slice(5) || '01-01', b = to?.slice(5) || '12-31'; return a <= b ? x >= a && x <= b : x >= a || x <= b; };
function applyWhen(src, q, hits, when, text) {
  const f = dayField(src, hits, when, text); let r = when; if (when.exact) r = { from: when.exact, to: when.exact };
  if (when.before && f && isPast(f)) r = { to: when.to }; if (when.bare && r.from > today() && !(f && (isDue(f) || isYearly(f)))) r = { from: addMonths(r.from, -12), to: endOfMonth(addMonths(r.from, -12)) };
  if (!f) { q.tests.push((it) => inside(it.createdAt && dateOf(it.createdAt), r)); q.said.push(`${when.say}${spanText(r)}加進來的`); return null; }
  if (isYearly(f)) { q.tests.push((it) => yearly(String(src.get(it, f.id) || '').slice(0, 10), r)); q.said.push(`${f.name}${when.say}`); return f; }
  q.tests.push((it) => { const v = src.get(it, f.id); return inside(v && dateOf(v), r); }); q.said.push(`${f.name}${when.say}${spanText(r)}`); return f;
}

// ---------- 數字 ----------
const OVER = '超過|大於|高於|多於|不低於|不少於|至少|最少|滿', UNDER = '不超過|不到|不滿|低於|小於|少於|最多|頂多', KIND = [[/星|分$/, ['rating', 'vote']], [/元|塊|円/, ['currency']], [/分鐘|小時/, ['duration']], [/%/, ['percent', 'progress']]];
const COMPARE = new RegExp(`(${UNDER}|${OVER}|等於|剛好|是|為|有|=)?\\s*${NUM}\\s*(顆?星|分鐘|小時|分|元|塊錢?|円|頁|集|公斤|公分|kg|cm|歲|%|[a-z]{1,3})?\\s*(以上|以下|以內|之內|起)?`, 'gi');
const opOf = (word, tail) => (/以上|起/.test(tail || '') ? 'gte' : /以下|以內|之內/.test(tail || '') ? 'lte' : /不低於|不少於|至少|最少|滿$/.test(word || '') && !/^不滿/.test(word || '') ? 'gte' : /不超過|最多|頂多/.test(word || '') ? 'lte' : new RegExp(`^(?:${UNDER})$`).test(word || '') ? 'lt' : new RegExp(`^(?:${OVER})$`).test(word || '') ? 'gt' : 'eq');
const SAY = { gte: (n) => `${n} 以上`, lte: (n) => `${n} 以下`, gt: (n) => `超過 ${n}`, lt: (n) => `不到 ${n}`, eq: (n) => `是 ${n}` };
const numbers = (src) => src.fields.filter((f) => NUMERIC.has(f.type));
/** 話裡說的單位是哪一欄的：星 → 評分，元 → 錢，集 → 單位寫「集」的那一欄 */
function byUnit(src, unit) { if (!unit) return null; const l = numbers(src), own = l.find((f) => f.unit === unit || foldText(f.name).endsWith(foldText('幾' + unit))); if (own) return own; const types = KIND.find(([re]) => re.test(unit))?.[1]; return types ? l.find((f) => types.includes(f.type)) || null : null; }
function readNumbers(src, w, hits, q) {
  const between = w.take(new RegExp(`(?:介於)?\\s*${NUM}\\s*(?:到|至|~|-|和|跟)\\s*${NUM}\\s*(顆?星|分|元|塊錢?|頁|集)?\\s*之?間`)); if (between) { const f = near(hits, between.index) || byUnit(src, between[3]) || only(src); if (f) { const v = [number(between[1]), number(between[2])].sort((a, b) => a - b); q.where[f.name] = { between: v }; q.said.push(`${f.name}在 ${v[0]} 到 ${v[1]} 之間`); q.used.add(f.id); } }
  COMPARE.lastIndex = 0; for (const m of [...w.text.matchAll(COMPARE)]) {
    const said = m[1] && !/^[是為有=]$/.test(m[1]), n = number(m[2]), before = near(hits, m.index), unit = byUnit(src, m[3]); if (n === null) continue; const after = w.text.slice(m.index + m[0].length); if (!m[3] && !m[4] && !said && (!before || new RegExp(`^\\s*${MEASURE}`).test(after))) continue; if (!m[3] && new RegExp(`^${MEASURE}`).test(after) && !before) continue;
    const f = unit || before || (said || m[4] ? only(src) : null); if (!f) continue; const op = opOf(m[1], m[4]); q.where[f.name] = { ...q.where[f.name], [op]: n }; q.said.push(`${f.name}${SAY[op](n)}`); q.used.add(f.id); w.cut(m.index, m.index + m[0].length);
  }
}
/** 數字前面緊跟著說到的那一欄 */
const near = (hits, at) => hits.filter((h) => h.kind === 'field' && NUMERIC.has(h.f.type) && h.at < at && at - (h.at + h.word.length) <= 3).at(-1)?.f || null;
const only = (src) => { const l = numbers(src); return l.length === 1 ? l[0] : null; };

// ---------- 排第幾、算什麼 ----------
const TOP = /最(高|低|多|少|大|小|貴|便宜|新|舊|早|晚|近|長|短|久|好|差|愛|喜歡|想要|熱門|重|輕)|上一?次|最後一次/, UP = new Set(['低', '少', '小', '便宜', '舊', '早', '短', '差', '輕']), TIME = new Set(['新', '舊', '早', '晚', '近']);
const first = (src, ...types) => { for (const t of types) { const f = src.fields.find((x) => x.type === t); if (f) return f; } return null; };
function topField(src, hits, how, text) {
  const named = hits.find((h) => ['field', 'day'].includes(h.kind) && (NUMERIC.has(h.f.type) || h.f.type === 'date'))?.f; if (named) return named;
  if (TIME.has(how)) return /加|新增|收進/.test(text) || !src.fields.some((f) => f.type === 'date') ? 'created' : dayField(src, hits, {}, text) || 'created';
  if (/貴|便宜/.test(how)) return first(src, 'currency', 'number'); if (/[長短久]/.test(how)) return first(src, 'duration', 'number'); if (/[多少大小]/.test(how)) return first(src, 'currency', 'number', 'duration', 'rating'); return first(src, 'rating', 'vote', 'number', 'currency', 'progress');
}
const SPENT = /花(?:了|費|掉)?(?:多少|幾)|開銷|支出|花費/, EARNED = /賺(?:了|到)?(?:多少|幾)|進帳/, SUM = /加起來|總和|合計|總額|總計|總共(?:花|多少錢|多少元)|(?:花|賺|存|用)(?:了|掉|到)?(?:多少|幾[元塊])|多少錢|多少元/, HOW_MUCH = /多少|幾(?:分|星|顆星|元|塊|集|頁|分鐘|小時|歲)/;
function readCalc(src, w, hits, q) {
  const text = w.text, num = hits.find((h) => h.kind === 'field' && NUMERIC.has(h.f.type))?.f;
  const rank = w.take(new RegExp(`(?:前|排名前)\\s*${NUM}\\s*(?:名|${MEASURE})?`)), top = w.take(TOP), some = top && !rank && w.take(new RegExp(`${NUM}\\s*${MEASURE}`));
  if (rank || top) {
    const how = top ? top[1] || '近' : '高', f = topField(src, hits, how, text); if (!f) return void q.lost.push(top?.[0] || rank[0]); const n = number((rank || some)?.[1] || '') || 0;
    if (!n && f !== 'created' && f.type !== 'date' && HOW_MUCH.test(text) && !/哪|誰|是什麼|有什麼/.test(text)) return void Object.assign(q, { calc: UP.has(how) ? 'min' : 'max', field: f.name });
    return void Object.assign(q, { sort: f === 'created' ? 'created' : f.name, desc: !UP.has(how), limit: n || 1, top: f === 'created' ? '最近加的' : f.type === 'date' ? `${f.name}最${how === '近' ? '近' : how}的` : `${f.name}最${/[貴多大重少小輕]|便宜/.test(how) ? how : UP.has(how) ? '低' : '高'}的` });
  }
  if (w.take(/平均/)) { const f = num || first(src, 'rating', 'number', 'currency', 'duration', 'vote', 'progress'); return void (f ? Object.assign(q, { calc: 'avg', field: f.name }) : q.lost.push('平均')); }
  const unit = /(?:幾|多少)\s*(頁|集|分鐘|小時|公里|公斤|杯|步|元|塊)/.exec(text), byU = unit && !/第幾/.test(text) && byUnit(src, unit[1]);
  if (/還差|差多少|還剩多少/.test(text)) q.lost.push('還差');
  if (SUM.test(text) || byU || (num && !q.used.has(num.id) && /多少|幾/.test(num.name) && !/哪|誰/.test(text)) || (num && !q.used.has(num.id) && /多少/.test(text) && !new RegExp(`(?:幾|多少)\\s*${MEASURE}`).test(text))) {
    const f = num || byU || first(src, 'currency', 'number', 'duration'); if (!f) return void q.lost.push('加起來');
    const side = SPENT.test(text) ? /支出|花費|開銷/ : EARNED.test(text) ? /收入|進帳/ : null; if (side) for (const x of src.fields) { const o = !q.where[x.name] && x.options?.find((y) => side.test(y.name)); if (o && x.options.length < 5) { q.where[x.name] = [o.name]; q.said.unshift(`${x.name}是「${o.name}」`); } }
    w.take(SUM); return void Object.assign(q, { calc: 'sum', field: f.name });
  }
  if (/哪|誰|列出|列表|清單|有什麼|給我看|看看|有嗎|叫什麼/.test(text)) return; if (/幾|多少|數量|總共|一共|總數|共有/.test(text)) q.calc = 'count';
}
const PER = /(?:每(?:一)?(?:種|個|類|位|間|家)?|各(?:個|種|類)?|依照?|按照?|照(?:著)?)\s*$/, BUCKET = { 月: 'month', 週: 'week', 周: 'week', 星期: 'week', 年: 'year', 天: 'day', 日: 'day' };
function readGroup(src, w, hits, q) {
  const h = hits.find((x) => x.kind === 'field' && !NUMERIC.has(x.f.type) && PER.test(w.text.slice(0, x.at))); if (h) { q.group = h.f.name; w.take(PER); return; }
  const m = w.take(/每個?(月|週|周|星期|年|天|日)|各(月|年)份?/); if (!m) return; const f = src.fields.find((x) => x.type === 'date' && isPast(x)) || src.fields.find((x) => x.type === 'date'); if (f) Object.assign(q, { group: f.name, bucket: BUCKET[m[1] || m[2]] }); else q.lost.push(m[0]);
}

// ---------- 剩下的字 ----------
const FILLER = new RegExp(['請問', '請', '幫我', '幫忙', '麻煩', '芝芝', '告訴我', '我?想知道', '想看看', '看一下', '看看', '查一下', '查查?看?', '列出來?', '列表', '清單', '給我看?', '顯示', '統計', '算一下', '算算?看?', '裡面?', '裏面?', '當中', '之中', '到底', '現在', '目前', '到現在', '為止', '已經', '總共', '一共', '共有?', '全部', '所有', '總數?', '數量', '數目', '資料', '紀?記?錄', '東西', '項目', '內容', '是不是', '有沒有', '沒有', '還沒', '還有', '還剩', '剩下?', '另外', '以外', '之外', '除了', '其他', '以內', '之內', '期間', '時候', '收藏', '蒐集', '收集', '登記', '新增', '加入', '加了', '加的', '收進', '建立', '累積', '分別', '出來', '一下', '排行榜?', '排名', '排序', '哪些', '哪幾', '哪一', '什麼', '多少錢?', '花了?', '花費', '賺了?', '存了?', '加起來', '應用', 'app', '名稱', '名字', '這些', '那些', '而且', '並且', '以及', '可以', '完成', '做完', '到期', '快到', '生日', '大概', '大約', '差不多', '左右', '還差', '截止', '期限', '第幾', '分數'].join('|'), 'gi');
const TINY = /[的了是在有我你它這那嗎呢吧啊呀喔耶哪誰幾多和跟與及或且並又都要想會能各每叫做過還沒中內間到從以被把給讓很最看讀買花吃用記加收算找列出來去個練打跑玩聽寫]+/g;
const COUNTED = new RegExp(`(?:一?共|總共|還?有|還?剩)*(?:幾|多少)\\s*(?:${MEASURE}|樣|盆|句|隻|回|趟|遍)?`, 'g');
const leftover = (w) => w.text.replace(COUNTED, GONE).replace(FILLER, GONE).replace(/[?？!！。，,、；;：:「」『』（）()\s]+/g, GONE).split(GONE).map((x) => x.replace(new RegExp(`^(?:\\d+|[零一二兩三四五六七八九十]+)?${MEASURE}$`), '').replace(/^\d+$/, '')).filter((x) => x.replace(TINY, '').length > 1).map((x) => x.replace(/^[的了是在有]+|[的了是在有]+$/g, ''));

/** 「澆了幾次水」說的是「澆水」幾次；「有几部」拿掉應用的名字之後，看不出是簡體，這裡補換 */
const tidy = (s) => String(s ?? '').replace(/(^|[^茶案])几/g, '$1幾').replace(/([\u4e00-\u9fff])(?:了|過)\s*((?:幾|多少)(?:次|回|趟|遍))([\u4e00-\u9fff]{1,2})(?=$|[?？。])/, '$1$3$2');
/** 主要的入口。t 是 { name, source }；話要先換成繁體（ai/hant.mjs 的 understood） */
export function readAsk(t, said) {
  const src = t.source, w = reading(tidy(said)), q = { where: {}, tests: [], said: [], lost: [], used: new Set() }, table = w.fold.indexOf(foldText(t.name)); if (table >= 0) w.cut(table, table + t.name.length);
  const all = w.text; readGroup(src, w, [], q); const hits = mentions(src, w); if (!q.group) readGroup(src, w, hits, q);
  const when = readWhen(w), dated = when && applyWhen(src, q, hits, when, all); let picked = null;
  const sides = new Map(); for (const h of hits) if (['option', 'value'].includes(h.kind) && !(dated && h.kind === 'option' && h.o.done && !h.no && foldText(dated.name).includes(foldText(coreOf(h.o.name))))) { const s = sides.get(h.f) || { yes: [], no: [] }; s[h.no ? 'no' : 'yes'].push(h.o?.name ?? h.v); sides.set(h.f, s); }
  for (const [f, { yes, no }] of sides) { const names = (l) => l.map((x) => `「${x}」`).join('或'); if (yes.length) { q.where[f.name] = f.type === 'text' && yes.length === 1 ? yes[0] : uniq(yes); q.said.push(`${f.name}是${names(uniq(yes))}`); } else { q.where[f.name] = { nin: uniq(no) }; q.said.push(`${f.name}不是${names(uniq(no))}`); } }
  for (const h of hits) if (h.kind === 'tick') { q.where[h.f.name] = !h.no; q.said.push(`「${h.f.name}」${h.no ? '沒打勾' : '打勾'}`); } else if (h.kind === 'title' && !picked) picked = h.v;
  if (!hits.some((h) => h.o?.done || h.kind === 'tick') && /完成|做完|結束|搞定/.test(w.text)) doneIn(src, w, q);
  readNumbers(src, w, hits, q); readCalc(src, w, hits, q); if (picked && (q.calc === 'count' || (q.calc && src.items.filter((it) => it.title === picked).length > 1))) { q.tests.push((it) => it.title === picked); q.said.push(`叫「${picked}」`); } else if (picked) Object.assign(q, { title: picked, calc: undefined, ask: q.field || hits.find((h) => ['field', 'day'].includes(h.kind))?.f.name });
  for (const word of uniq(leftover(w))) { if (!picked && !q.search && word.length <= 12 && queryRows(src, { search: word }).items.length) { q.search = word; q.said.push(`提到「${word}」`); } else if (!picked) q.lost.push(word); }
  return q;
}
/** 只說「完成的」：有「完成」選項的、或用打勾表示做完的那一欄 */
function doneIn(src, w, q) { const no = /(?:還沒有?|尚未|還未|沒有?|未)(?:完成|做完|結束|搞定)/.test(w.text), f = src.fields.find((x) => x.type !== 'multi' && x.options?.some((o) => o.done)), tick = !f && src.fields.find((x) => x.type === 'check' && /[了完好]$/.test(x.name)); if (f) { const l = f.options.filter((o) => o.done).map((o) => o.name); q.where[f.name] = no ? { nin: l } : l; q.said.push(`${f.name}${no ? '不' : ''}是「${l.join('」或「')}」`); } else if (tick) { q.where[tick.name] = !no; q.said.push(`「${tick.name}」${no ? '沒打勾' : '打勾'}`); } else return; w.take(/(?:還沒有?|尚未|還未|沒有?|未)?(?:完成|做完|結束|搞定)了?/); }

/** 說的是哪一張表：先看表的名字，再看哪張表的欄位和選項被提到最多 */
export function pickTable(tables, said) {
  const f = foldText(said), named = tables.filter((t) => f.includes(foldText(t.name))).sort((a, b) => b.name.length - a.name.length)[0]; if (named || tables.length < 2) return named || tables[0] || null;
  const own = tables.filter((t) => !t.kind), score = (t) => mentions(t.source, reading(tidy(said))).reduce((n, h) => n + (h.kind === 'title' || h.kind === 'value' ? 3 : 1), SOON.test(said) && t.source.fields.some((f) => f.type === 'date' && isDue(f)) ? 3 : 0); let best = own[0] || tables[0], top = 0; for (const t of own.length ? own : tables) { const n = score(t); if (n > top) { best = t; top = n; } } return best;
}

// ---------- 一句話變成一筆資料 ----------
/** 「星空故事，評分 5，觀看中」→ 一筆資料。第一段是名稱，後面照欄位名稱或選項放；「午餐 120」的 120 是錢 */
export function readRecord(t, text) {
  const out = {}, main = t.source.fields.find((f) => f.main), fields = t.source.fields.filter((f) => !f.main), day = fields.find((f) => f.type === 'date' && byDefaultToday(f)) || null; let title = '';
  for (const part of String(text).split(/[，,、；;\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const f = [...fields].sort((a, b) => b.name.length - a.name.length).find((x) => foldText(part).startsWith(foldText(x.name))), v = f && part.slice(f.name.length).replace(/^\s*(?:是|為|[:：=])?\s*/, '').trim();
    if (f && v) { out[f.name] = v; continue; } const o = fields.flatMap((x) => (x.options || []).map((y) => [x, y])).find(([, y]) => foldText(y.name) === foldText(part)); if (o) { out[o[0].name] = o[1].name; continue; }
    const m = /^(.*?)\s*(\d[\d,]*(?:\.\d+)?|[一二兩三四五]+(?=\s*顆?星))\s*(元|塊錢?|円|顆?星|分|頁|集|kg|公斤)?$/i.exec(part), money = m && !m[3] && m[1] && /\s\d/.test(part) ? fields.find((x) => x.type === 'currency') : null, n = m && (m[3] ? byUnit(t.source, m[3]) : money); if (n && number(m[2]) !== null) { out[n.name] = number(m[2]); if (m[1].trim() && !title) title = m[1].trim(); continue; }
    if (title && day && !out[day.name]) { const p = parseWhen(part, { now: nowISO(), tz: localTz() }); if (p?.date && p.span[1] - p.span[0] >= part.length - 1) { out[day.name] = p.date; continue; } }
    if (!title) title = part;
  }
  const lead = day && !out[day.name] && /^(今天|昨天|前天)\s+(.+)$/.exec(title); if (lead) { out[day.name] = addDays(today(), { 今天: 0, 昨天: -1, 前天: -2 }[lead[1]]); title = lead[2]; }
  return title ? { [main?.name || '名稱']: title, ...out } : null;
}
/** 流程和模型給的 when（「這一週」「最近 7 天」）、by（哪一欄，created 是加進來的時間） */
export function readRange(src, when, by) { const w = reading(when), r = readWhen(w); if (!r) return null; const f = by && by !== 'created' ? src.fields.find((x) => x.name === by || x.id === by) : null, q = { tests: [], said: [] }; applyWhen(src, q, f ? [{ kind: 'field', f, word: '', at: 0 }] : [], r, by === 'created' ? '' : String(when)); if (by === 'created') { q.tests = [(it) => inside(it.createdAt && dateOf(it.createdAt), r)]; q.said = [`${r.say}${spanText(r)}加進來的`]; } return q; }
