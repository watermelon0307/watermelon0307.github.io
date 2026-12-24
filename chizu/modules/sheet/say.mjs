// 一句話 → 試算表的哪個動作（沒有接模型時用）。說的欄名、內容要真的在那張表裡才接，不然可能是在說別的東西；做事的在 tools.mjs。
import { warmFind, foldText } from '../../core/find.mjs';
import { route } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { chineseNumber } from '../../nl/number.mjs';
import { SHEET, allOf, nameIn, named, openOne, pieces, plain } from '../../canvas/which.mjs';
import { drawing } from '../dashboards/say.mjs';
import { HERE, columnIn, columnWith, firstTable, headsOf, tableAt } from './columns.mjs';

// ---------- 說的是哪一本、哪一欄 ----------
const TABLE = '(?:.{0,24}?(?:這|那|整|目前|現在)(?:一)?[張本份個]?(?:試算表|表格|工作表|表)|.{0,24}?(?:試算表|表格|工作表)|.{1,16}?表(?=的|裡|中|上|照|依|按|用|先|只|[，,\\s]|$))';
/** 「這張表的金額」→ { table:'這張表', rest:'金額' }；沒說表就整段都是 rest */
const cut = (s) => { const m = new RegExp(`^(${TABLE})(?:裡面|裡|中|上)?(?:的)?[，,\\s]*(.*)$`).exec(s); return m ? { table: m[1], rest: m[2] } : { table: '', rest: s }; };
// 沒打開試算表時，只有在這幾頁說的「只看…」才猜是表；在待辦、地點那幾頁說的是那一頁
const FREE = ['', 'today', 'chat', 'sheet'], RECENT = 6, free = () => FREE.includes(route.peek()?.id || '');
/** → { list:要找的試算表, sure:確定就是這一本 }；指了名卻沒有這一本：{ list:[], miss:那個名字 } */
async function books(table) {
  await warmFind(); const name = nameIn(table, SHEET), open = openOne(SHEET); if (name) { const o = named(SHEET, name); return o ? { list: [o], sure: true } : { list: [], miss: name }; }
  const l = allOf(SHEET); return open ? { list: [open], sure: true } : table ? { list: l.slice(0, 1), sure: true } : { list: l.slice(0, RECENT), sure: false };
}
/** 一本一本打開來找；find 拿到的是工作表和眼前那一格 */
async function look(list, find) {
  const [{ using }, { seek }] = await Promise.all([import('./tools.mjs'), import('./table-tools.mjs')]);
  for (const o of list) { const got = await using(o, (d) => { d.book.recalc(); return seek(d, '', find); }); if (got) return { o, got }; } return null;
}
const heads = async (o) => (await look([o], (x, here) => { const t = here ? tableAt(x, here) : firstTable(x); return t && { names: headsOf(x, t).map((h) => h.name) }; }))?.got.names || [];
/** 指了名卻沒有這一本：問是哪一本 */
const askBook = (miss, verb) => { const l = allOf(SHEET).slice(0, 5); return l.length ? [{ field: 'sheet', text: `找不到「${miss}」，要${verb}哪一本試算表？`, options: l.map((x) => ({ value: x.id, label: titleOf(x) })) }] : null; };
const here = (o) => (openOne(SHEET)?.id === o.id ? {} : { sheet: o.id });
/** 有這本試算表、但沒有這一欄：問是哪一欄 */
async function askColumn(o, said, verb, apply) { const names = await heads(o); return names.length ? [{ field: 'column', text: said && !HERE.test(said) ? `「${titleOf(o)}」沒有「${said}」這一欄，要${verb}哪一欄？` : `要${verb}「${titleOf(o)}」的哪一欄？`, options: names.slice(0, 8), ...(apply && { apply }) }] : null; }

// ---------- 數字與條件 ----------
const N = '(-?\\d[\\d,]*(?:\\.\\d+)?\\s*[萬千%％]?|[一二兩三四五六七八九十百千萬]+)\\s*(?:元|塊錢?|分|個|歲|公斤|小時|天|名|筆|次)?';
export function number(text) { const s = String(text).replace(/[,\s]/g, ''), m = /^(-?[\d.]+)([萬千%％])?$/.exec(s); if (!m) return chineseNumber(s); return /[%％]/.test(m[2] || '') ? `${m[1]}%` : +m[1] * ({ 萬: 1e4, 千: 1e3 }[m[2]] || 1); }
const COMPARE = [['>=', `(?:大於(?:或)?等於|不低於|不少於|至少|最少|>=|≥)\\s*${N}`], ['<=', `(?:小於(?:或)?等於|不超過|不高於|不多於|最多|至多|<=|≤)\\s*${N}`], ['>', `(?:大於|超過|多於|高於|>)\\s*${N}`], ['<', `(?:小於|低於|少於|不到|不滿|未滿|<)\\s*${N}`], ['between', `(?:介於|在)?\\s*${N}\\s*(?:到|至|~|～|–|-|和|跟)\\s*${N}(?:之間|中間)?`], ['>=', `${N}\\s*(?:以上|起)`], ['<=', `${N}\\s*(?:以下|以內)`]].map(([op, w]) => [op, new RegExp(`^(?:是|要|為)?\\s*${w}(?:的)?$`)]);
const PERIOD = [['today', '今天'], ['yesterday', '昨天'], ['tomorrow', '明天'], ['last7', '(?:最近|過去)(?:一週|一周|七天|7\\s*天)'], ['next7', '(?:接下來|未來)(?:一週|一周|七天|7\\s*天)'], ['lastWeek', '上(?:一|個)?(?:週|周|禮拜|星期)'], ['thisWeek', '(?:這|本)(?:一|個)?(?:週|周|禮拜|星期)'], ['nextWeek', '下(?:一|個)?(?:週|周|禮拜|星期)'], ['lastMonth', '上個?月'], ['thisMonth', '(?:這個?|本)月'], ['nextMonth', '下個?月'], ['lastYear', '去年'], ['thisYear', '今年'], ['nextYear', '明年']].map(([id, w]) => [id, new RegExp(`^(?:是|在)?\\s*${w}$`)]);
/** 「大於 500」「80 分以上」「這個月」「不是台北」→ { op, value, value2 } 或 { values } */
export function condition(text) {
  const s = String(text).trim().replace(/的$/, ''); let m; for (const [op, re] of COMPARE) if ((m = re.exec(s))) { const [a, b] = [number(m[1]), m[2] && number(m[2])]; return { op, value: a, ...(b !== undefined && { value2: b }) }; }
  const period = PERIOD.find(([, re]) => re.test(s)); if (period) return { op: 'date', value: period[0] };
  if (/^(?:是)?(?:空白|空的|還?沒有?(?:填|寫)(?:的|東西)?)$/.test(s)) return { op: 'blank' }; if (/^(?:不是空白|不是空的|有(?:填|寫)(?:的|東西)?|填了|寫了)$/.test(s)) return { op: 'notBlank' };
  if ((m = /^(?:不是|不等於|≠|<>)\s*(.+)$/.exec(s))) return { op: '<>', value: m[1].trim() }; if ((m = /^(?:不包含|不含|沒有)\s*(.+)$/.exec(s))) return { op: 'notContains', value: m[1].trim() };
  if ((m = /^(?:包含|含有?|裡?有)\s*(.+)$/.exec(s))) return { op: 'contains', value: m[1].trim() }; return (m = /^(?:是|為|等於|[=＝:：]|選)\s*(.+)$/.exec(s)) ? { values: several(m[1]) } : null;
}
const several = (t) => pieces(String(t).replace(/(?:或是|或者|或|和|跟|與|以及)/g, '、'));

// ---------- 排序 ----------
const DOWN = '(?:由|從)?(?:高|大|多|新|晚|貴|重|長)(?:到|至|往)(?:低|小|少|舊|早|便宜|輕|短)|降冪|遞減|倒序|倒過來', UP = '(?:由|從)?(?:低|小|少|舊|早|便宜|輕|短)(?:到|至|往)(?:高|大|多|新|晚|貴|重|長)|升冪|遞增';
const FIRST_DOWN = '(?:最)?(?:高|大|多|新|晚|貴)的?(?:先|(?:排|放)?在?(?:最)?(?:前|上)面?)', FIRST_UP = '(?:最)?(?:低|小|少|舊|早|便宜)的?(?:先|(?:排|放)?在?(?:最)?(?:前|上)面?)', WAY = `${DOWN}|${UP}|${FIRST_DOWN}|${FIRST_UP}`, isDown = (s) => new RegExp(`${DOWN}|${FIRST_DOWN}|高低|大小|多少|名次|排名`).test(s);
const BY = '(?:依照|依據|根據|按照|照|依|按|用|以)', ORDER = '(?:來)?(?:排序|排列|排名|重新排|排)(?:好|整齊|一下|下來|起來)*', SORT_BY = new RegExp(`^(?:把|將)?(.{0,30}?)先?${BY}(.{1,24}?)(${WAY})?${ORDER}(?:[，,\\s]*(${WAY}))?$`), SORT_WAY = new RegExp(`^(?:把|將)?(.{1,24}?)(${WAY})(?:${ORDER})?$`);
const colSaid = (s) => s.trim().replace(/^[「『"]|[」』"]$/g, '').replace(/(?:的)?(?:高低|大小|多少|先後|名次|順序)$/, '').replace(/(?:來|的)$/, '').trim();
// 沒有一本有這一欄時，看起來像欄名的才問，「把書由高到低排」可能真的是書
const LIKELY = /(?:成績|分數|總分|金額|價[格錢]|數量|銷[量售]額?|業績|年齡|身高|體重|花費|支出|收入|總[額計]|評分|比例|人數|次數|欄)$/;
export async function sort(t) {
  const s = plain(t), by = SORT_BY.exec(s), way = !by && SORT_WAY.exec(s); if (!by && !way) return null; const said = by ? cut(by[1]) : cut(way[1]); if (by && said.rest && (said.table || (await books(said.rest)).miss)) return null;                              // 「把便利貼照顏色排」：排的不是表
  const raw = by ? by[2] : said.rest, last = by ? by[4] || by[3] : way[2]; if (!raw) return null; const keys = raw.split(/[，,、\s]*(?:再|然後|接著)(?:依照|按照|照|依|按|用)?|、/).filter(Boolean).map((k, i, l) => { const m = new RegExp(`^(.+?)(${WAY})$`).exec(k), end = i === l.length - 1; return { column: colSaid(m ? m[1] : k), desc: isDown(m ? m[2] : (end && last) || k + (/排名/.test(s) ? '排名' : '')) }; });
  const where = await books(said.table || (by ? said.rest : '')); if (where.miss) { const ask = askBook(where.miss, '排'); return ask && { args: { by: keys }, ask, score: 0.85 }; } const hit = await look(where.list, (x, at) => { const cols = keys.map((k) => columnIn(x, k.column, at)); return cols.every(Boolean) && { names: cols.map((c) => c.name) }; });
  if (hit) return { args: { ...here(hit.o), by: keys.map((k, i) => ({ column: hit.got.names[i], ...(k.desc && { desc: true }) })) }, score: where.sure ? 0.95 : 0.9 }; const [o] = where.list, set = (a, v) => { a.by = [{ column: v, desc: keys[0].desc }]; };
  if (where.sure && o) { const ask = await askColumn(o, keys[0].column, '照', set); return ask && { args: here(o), ask: [{ ...ask[0], field: 'by' }], score: 0.9 }; }
  return LIKELY.test(raw) && o && free() ? { args: { by: keys }, score: 0.76, ask: [{ field: 'sheet', text: `沒有一本試算表有「${keys[0].column}」這一欄。要排哪一本？`, options: where.list.map((x) => ({ value: x.id, label: titleOf(x) })) }] } : null;
}

// ---------- 篩選 ----------
const CLEAR = new RegExp(`^(?:把|將)?(?:(${TABLE})(?:的)?)?(?:(?:取消|清除|清掉|拿掉|移除|關掉|不要|別)(?:再)?(?:目前的|現在的)?篩選?了?|篩選(?:取消|清掉|拿掉|關掉|移除)|(?:顯示|看|叫出|恢復)(?:回)?(?:全部|所有)的?(?:列|資料|內容))$`), ROWS = '(?:的)?(?:那幾|那些|幾)?(?:資料|列|筆|紀錄|項目|部分)?';
const ONLY = [new RegExp(`^(?:把|將)?(?:(${TABLE})(?:裡面|裡|中|上)?(?:的)?[，,\\s]*)?(?:只|單)(?:要)?(?:看|顯示|留下?|列出|秀)(?:出)?\\s*(.{1,40}?)${ROWS}(?:就好)?$`), new RegExp(`^(?:把|將)?(?:(${TABLE})(?:裡面|裡|中|上)?(?:的)?[，,\\s]*)?(?:篩選?|過濾)(?:出來?|成|到)?\\s*(.{1,40}?)${ROWS}$`), new RegExp(`^(?:把|將)(?:(${TABLE})(?:裡面|裡|中|上)?(?:的)?[，,\\s]*)?(.{1,40}?)${ROWS}(?:篩|過濾|挑)(?:選)?出來$`)];
const TOP = new RegExp(`^(.{0,12}?)(?:的)?(?:前\\s*${N}|最(?:高|大|多|貴|新)的?(?:前)?\\s*${N})(?:名|個|筆|列|項|大|高)?$`), BOTTOM = new RegExp(`^(.{0,12}?)(?:的)?(?:倒數\\s*${N}|最(?:低|小|少|便宜|舊)的?\\s*${N})(?:名|個|筆|列|項)?$`);
const isNumber = (x, c, t) => { for (let r = t.box.r1 + (t.header ? 1 : 0); r <= t.box.r2; r++) if (typeof x.peek(r, c)?.value === 'number') return true; return false; }, isDay = (x, c, t) => { for (let r = t.box.r1 + (t.header ? 1 : 0); r <= t.box.r2; r++) { const v = x.peek(r, c)?.value; if (v && typeof v === 'object' && v.kind) return true; } return false; };
/** 沒說是哪一欄：數字的條件找數字欄，日期的條件找日期欄；選到的那一欄優先 */
const guess = (x, at, test) => { const t = at ? tableAt(x, at) : firstTable(x); if (!t) return null; const l = headsOf(x, t), mine = at && l.find((h) => h.col === at.col && test(x, h.col, t)); return (mine || l.filter((h) => test(x, h.col, t)).at(test === isDay ? 0 : -1))?.name || null; };
/** 「金額大於 500」「台北和高雄」在這張工作表裡是什麼意思。sure 是確定在說這張表：沒說哪一欄的「只看這個月的」才能猜 */
function sense(x, said, at, sure) {
  const t = at ? tableAt(x, at) : firstTable(x); if (!t) return null; let m;
  for (const [op, re] of [['bottom', BOTTOM], ['top', TOP]]) if ((m = re.exec(said))) { const c = m[1].trim() ? columnIn(x, m[1], at)?.name : sure && guess(x, at, isNumber); if (c) return { column: c, op, value: number(m[2] || m[3]) }; }
  const names = headsOf(x, t).map((h) => h.name).filter((n) => foldText(said).startsWith(foldText(n))).sort((a, b) => b.length - a.length); m = /^(這一?欄|[A-Za-z]{1,2}\s*欄)(.+)$/.exec(said);
  const pre = names[0] ? [names[0], said.slice(names[0].length)] : m && [m[1], m[2]]; if (pre) { const c = condition(pre[1].replace(/^\s*(?:這一?欄|欄)?(?:的)?(?:值|內容)?\s*/, '')), col = c && columnIn(x, pre[0], at); if (col) return { column: col.name, ...c }; }
  const alone = sure && condition(said); if (alone && (alone.op === 'date' || typeof alone.value === 'number')) { const c = guess(x, at, alone.op === 'date' ? isDay : isNumber); if (c) return { column: c, ...alone }; }
  const list = several(said), first = columnWith(x, list[0], at); return first && list.every((v) => { const c = v === list[0] ? first : columnWith(x, v, { row: first.box.r1 + 1, col: first.col }); return c?.col === first.col; }) ? { column: first.name, values: list } : null;
}
export async function filter(t) {
  const s = plain(t), off = CLEAR.exec(s); if (off) { const where = await books(off[1] || ''), hit = await look(where.list, (x) => x.filtering && { on: true }); return hit ? { args: { ...here(hit.o), clear: true }, score: 0.95 } : openOne(SHEET) ? { args: { clear: true }, score: 0.9 } : null; }
  const m = ONLY.map((r) => r.exec(s)).find(Boolean); if (!m) return null; const where = await books(m[1] || ''), said = m[2].trim().replace(/^[「『"]|[」』"]$/g, ''); if (!where.miss && !where.sure && !free()) return null;
  if (where.miss) { const ask = askBook(where.miss, '看'), c = condition(said); return ask && { args: c || { values: several(said) }, ask, score: 0.85 }; }
  const hit = await look(where.list, (x, at) => sense(x, said, at, where.sure)); if (hit) return { args: { ...here(hit.o), ...hit.got }, score: where.sure ? 0.95 : 0.88 };
  return where.sure && where.list[0] ? { args: { ...here(where.list[0]), values: several(said) }, score: 0.85 } : null;                          // 表裡沒有：工具會說出有哪些
}

// ---------- 只能填什麼 ----------
const MUST = '(?:不(?:能|可以|可|准)(?=重[複覆])|只能夠?|只可以|只准|只許|限定(?:只能)?|限制(?:成|為|只能|只可以)?|規定(?:只能|要)?|必須(?:要)?|一定要)', FILL = '(?:是|填寫?|輸入|選擇?|寫|放|打|用|為|從)*', LIMIT = new RegExp(`^(?:把|將|讓|設定)?(.{1,30}?)(?:的(?:內容|格子|資料))?${MUST}${FILL}\\s*[：:]?\\s*(.{1,80})$`), FREELY = [new RegExp(`^(?:取消|拿掉|清除|移除|解除)(.{1,30}?)(?:的)?(?:輸入)?(?:限制|驗證|資料驗證|下拉選單|下拉清單)$`), new RegExp(`^(?:把|將|讓)?(.{1,30}?)(?:什麼都(?:可以|能)(?:填|輸入)|不用限制|不限制了?)$`)], TURN = new RegExp(`^(?:把|將|讓)?(.{1,30}?)(?:改成|變成|做成|換成|設成|加上?)(打勾|勾選|核取方塊|下拉(?:式)?(?:選單|清單))(?:的)?(?:\\s*[：:]\\s*(.{1,120}))?$`);
/** 「日期」「0 到 100 的整數」「已完成、進行中其中一個」→ { type, op, value, options… } */
export function limit(text) {
  const s = text.trim().replace(/(?:就好|而已|喔|唷|的)$/, '').trim(), len = new RegExp(`^(最多|至多|不超過|至少|最少|不少於)?\\s*${N}\\s*(?:個)?(?:字元?|字母)(以內|以下|內|以上)?$`).exec(s); if (len) return { type: 'length', op: /至少|最少|不少/.test(len[1] || '') || len[3] === '以上' ? '>=' : '<=', value: number(len[2]) };
  if (/^(?:打勾|勾選|勾|核取方塊)/.test(s)) return { type: 'checkbox' }; if (/^(?:不(?:能|可以|可)?)?重[複覆]|^(?:不一樣|唯一)/.test(s)) return { type: 'unique' };
  if (/日期|日子|^今天/.test(s)) return { type: 'date', ...(/今天(?:以後|之後|起|開始)|未來|還沒到/.test(s) ? { op: '>=', value: '=TODAY()' } : /今天(?:以前|之前)|過去/.test(s) ? { op: '<=', value: '=TODAY()' } : {}) }; if (/^(?:時間|幾點)$/.test(s)) return { type: 'time' };
  const kind = /整數/.test(s) ? 'integer' : /數[字值]?$|金額$|分數$/.test(s) ? 'number' : '', body = s.replace(/(?:的)?(?:正|負)?(?:整數|數字|數值|數|金額|分數)$/, '').trim(), c = body && condition(body), sign = /正(?:整數|數)/.test(s) ? { op: '>', value: 0 } : /負(?:整數|數)/.test(s) ? { op: '<', value: 0 } : {};
  if (kind && !body) return { type: kind, ...sign }; if (c && typeof c.value === 'number') return { type: kind || 'number', op: c.op, value: c.value, ...(c.value2 !== undefined && { value2: c.value2 }) };
  const list = several(s.replace(/^(?:其中|以下|下面|這幾[個種樣項]|這些)*[：:\s]*/, '').replace(/(?:這?[一二兩三四五六七八九十幾\d]*[個種樣項]?(?:裡面?|之中|其中|當中)(?:的)?(?:一[個種樣項])?(?:選|挑)?|[這那][一二兩三四五六七八九十幾\d]+[個種樣項](?:選項)?)$/, '').replace(/選$/, '')); return list.length > 1 ? { type: 'list', options: list } : null;
}
const PLACE = /^\$?([A-Za-z]{1,2}\d{1,6})(?:\s*(?:到|至|[:：~～-])\s*\$?([A-Za-z]{1,2}\d{1,6}))?$/;
/** 限制的是哪裡：B2 到 B10 是範圍，其他是欄名 → { args, score, ask }；不是在說表就是 null */
async function target(raw, verb) {
  const { table, rest } = cut(raw.trim()), said = colSaid(rest), at = PLACE.exec(said), where = await books(table); if (!said || where.miss) return null; const [o] = where.list, column = { field: 'column' };
  if (at) return where.sure && o ? { args: { ...here(o), range: `${at[1]}${at[2] ? `:${at[2]}` : ''}`.toUpperCase() }, score: 0.95 } : null;
  const hit = await look(where.list, (x, spot) => { const c = columnIn(x, said, spot); return c && { name: c.name }; }); if (hit) return { args: { ...here(hit.o), column: hit.got.name }, score: where.sure ? 0.95 : 0.9 };
  if (!o || !(where.sure || HERE.test(said) || /欄/.test(raw))) return !o && /欄/.test(raw) ? { args: { column: said }, score: 0.8 } : null; const ask = await askColumn(o, said, verb); return ask && { args: here(o), ask: [{ ...ask[0], ...column }], score: 0.9 };
}
export async function rule(t) {
  const s = plain(t), off = FREELY.map((r) => r.exec(s)).find(Boolean); if (off) { const at = await target(off[1], '取消限制'); return at && /欄|限制|驗證|下拉|什麼都/.test(s) ? { ...at, args: { ...at.args, clear: true } } : null; }
  const turn = TURN.exec(s); if (turn) { const at = await target(turn[1], '改'), box = !/下拉/.test(turn[2]), options = turn[3] ? several(turn[3]) : []; return at && { ...at, args: { ...at.args, type: box ? 'checkbox' : 'list', ...(options.length && { options }) }, ask: [...(at.ask || []), ...(box || options.length ? [] : [{ field: 'options', text: '要有哪些選項？用頓號分開', type: 'text', apply: (a, v) => { a.options = several(v); } }])] }; }
  const m = LIMIT.exec(s), what = m && limit(m[2]); if (!what) return null; const at = await target(m[1], '限制'); if (!at) return null;
  return { ...at, args: { ...at.args, ...what } };
}

// ---------- 畫圖 ----------
export const CHARTS = [['hbar', '橫條圖'], ['area', '面積圖'], ['stacked', '堆疊(?:長條|直條)?圖'], ['scatter', '散[布佈]圖|散點圖'], ['radar', '雷達圖'], ['funnel', '漏斗圖'], ['donut', '圓餅圖?|圓環圖?|甜甜圈圖|派圖'], ['line', '折線圖?|曲線圖|走勢圖|趨勢圖'], ['bar', '長條圖?|柱狀圖?|直條圖|條形圖'], ['auto', '統計圖表?|圖表']], ANY = CHARTS.map(([, w]) => w).join('|');
const DATA = `(${ANY})(?:給我(?:看)?)?\\s*[：:，,\\s]\\s*([\\s\\S]{3,2000})$`, WITH_DATA = [new RegExp(`^(?:把|將|用)?(.{0,30}?)(?:整理)?(?:畫|做|轉|變|整理)(?:成|出)(?:一?[張個份])?${DATA}`), new RegExp(`^(?:畫|做|產生|來|給我)?(?:一?[張個份])?(.{0,24}?)的?${DATA}`)], FILLER = /^(?:這些|以下|下面|底下|這幾[個筆項])?的?(?:資料|數字|數據|東西|內容)?$/;
/** 「一月 120、二月 90」→ 一項一列；有一項讀不出名稱和數字就不算 */
export function pairs(text) {
  const parts = String(text).trim().split(/[、；;\n]|[，,](?=\s*[^\d\s])/).map((x) => x.trim().replace(/^(?:和|跟|還有)\s*/, '')).filter(Boolean), rows = parts.map((x) => /^(.{1,24}?)\s*(?:[:：=＝]|是|有)?\s*(-?\d[\d,]*(?:\.\d+)?)\s*([萬千%％])?\s*([^\d\s]{0,3})$/.exec(x)); if (rows.length < 2 || !rows.every((m) => m && /[^\d\s.,-]/.test(m[1]) | /^\d{4}$/.test(m?.[1] || ''))) return null;
  const units = new Set(rows.map((m) => m[4])); return { rows: rows.map((m) => [m[1].trim(), number(m[2] + (m[3] || ''))]), unit: units.size === 1 ? rows[0][4] : '' };
}
const LABELS = [['月份', /^(?:\d{1,2}|十[一二]?|[一二三四五六七八九])月份?$/], ['星期', /^(?:週|周|星期|禮拜)[一二三四五六日天]$/], ['年份', /^\d{4}年?$/], ['日期', /^\d{1,2}[/月]\d{1,2}[日號]?$/]];
/** 話裡就有數字：開一本新的，把數字填進去、圖畫好 */
function fromWords(s) {
  const m = WITH_DATA.map((r) => r.exec(s)).find(Boolean), inside = !m && drawing(s, CHARTS), data = pairs(m ? m[3] : inside?.about || ''); if (!data) return null;
  const topic = m && !FILLER.test(m[1]) ? m[1].trim() : '', chart = m ? CHARTS.find(([, w]) => new RegExp(`^(?:${w})$`).test(m[2]))[0] : inside.chart, first = LABELS.find(([, re]) => data.rows.every(([k]) => re.test(k)))?.[0] || '項目';
  return { args: { title: topic || m?.[2] || '圖表', rows: [[first, topic || (data.unit ? `數字（${data.unit}）` : '數字')], ...data.rows], chart }, score: 0.95 };
}
export async function draw(t) {
  const s = plain(t), asked = drawing(s, CHARTS); if (!asked || pairs(asked.about)) return null; const { table, rest } = cut(asked.about.replace(/^(?:一?[張個份])/, '')), type = asked.chart === 'auto' ? {} : { type: asked.chart }, where = await books(table); if (where.miss) { const ask = askBook(where.miss, '用'); return ask && { args: type, ask, score: 0.85 }; }
  if (!rest || FILLER.test(rest)) return where.sure && where.list[0] ? { args: { ...here(where.list[0]), ...type }, score: 0.95 } : null; const words = several(rest);
  const hit = await look(where.list, (x, at) => { const cols = words.map((w) => columnIn(x, colSaid(w.replace(/^每(?:個人|一?[天月週項個])的/, '')), at)); return cols.every(Boolean) && { names: cols.map((c) => c.name) }; }); if (hit) return { args: { ...here(hit.o), columns: hit.got.names, ...type }, score: where.sure ? 0.96 : 0.9 };
  const o = !table && named(SHEET, rest); return o ? { args: { sheet: o.id, ...type }, score: 0.9 } : null;                                        // 說的是一本試算表的名字
}

// ---------- 開一本、改幾格、寫算式 ----------
const KINDS = [['ledger', /記帳|帳本|收支/], ['compare', /比價/], ['trip', /旅費|分帳|分攤/], ['quote', /報價/], ['cost', /成本/], ['grades', /成績|分數/], ['shifts', /^班$|班表|排班/], ['progress', /進度/]], VERB = '(?:開|新增|建立?|做|弄|來)';
const NEW = [new RegExp(`^${VERB}(?:一|1)?[個本張份]*(?:新的)?(?:空白的?)?(?:試算表|表格)(?:(?:叫做?|名字是|名稱是)?[「『:：\\s]*([^」』]*)[」』]?)?$`), new RegExp(`^${VERB}(?:一|1)?[個本張份](?:新的)?(.{1,20}?)的?(?:試算表|表格)$`), new RegExp(`^${VERB}(?:一|1)?[個本張份](?:新的)?((?:記帳|比價|成績|排班|班|進度|成本|分帳|旅費分攤)表|報價單|成績單)$`)];
// 「做一份簡報附表格」「做一份問卷裡面放表格」要做的是簡報、問卷，表格是裡面的東西；「問卷統計表格」「簡報進度的表格」才是表格的名字
const INSIDE = /^(?:簡報|投影片|問卷|表單|筆記|文章|報告|海報|文件)(?!(?:的|回覆|回應|回饋|填答|報名|結果|答案|統計|分數|成績|素材|資料|題目|名單|清單|進度|管理|紀錄|記錄|追蹤){0,3}$)/;
export function create(t) {
  const s = plain(t), data = fromWords(s); if (data) return data; const m = NEW.map((r) => r.exec(s)).find(Boolean); if (!m || /^(?:把|用|從|依)/.test(m[1] || '') || INSIDE.test((m[1] || '').trim())) return null; const title = (m[1] || '').trim(), start = title && KINDS.find(([, re]) => re.test(title))?.[0]; return { args: { title, ...(start && { start }) }, score: 0.94 };
}
const REF = '([A-Za-z]{1,2}\\d{1,5})', WRITE = [new RegExp(`^(?:把|將)?\\s*(?:(${TABLE})(?:裡面|裡|中|上)?(?:的)?\\s*)?${REF}\\s*(?:這一?格)?(?:改成|改為|換成|填上?|寫上?|輸入|設成|=)\\s*(.{1,200})$`), new RegExp(`^(?:在|到)?\\s*(?:(${TABLE})(?:裡面|裡|中|上)?(?:的)?\\s*)?${REF}\\s*(?:這一?格)?(?:裡)?(?:填上?|寫上?|輸入|打上?|放)\\s*(.{1,200})$`)], SUMS = [['SUM', '加總|加起來|合計|總和'], ['AVERAGE', '平均|算平均'], ['MAX', '最大值|最高'], ['MIN', '最小值|最低'], ['COUNT', '個數|數幾個']], SUM_ANY = SUMS.map(([, w]) => w).join('|');
const TOTAL = [new RegExp(`^在?\\s*${REF}\\s*(?:這一?格)?(?:裡)?(?:算出?|寫|放)?\\s*(${SUM_ANY})\\s*${REF}\\s*(?:到|至|[:：~～-])\\s*${REF}$`), new RegExp(`^(?:把|將)?\\s*${REF}\\s*(?:到|至|[:：~～-])\\s*${REF}\\s*(?:的)?(${SUM_ANY})\\s*(?:放|寫|填|算)(?:在|到)\\s*${REF}$`)];
/** 哪一格、哪一本。B3 這種說法只有打開著、或說了是哪張表才算 */
async function cellAt(table) { if (!table && !openOne(SHEET)) return null; const [o] = (await books(table || '')).list; return o ? here(o) : null; }
export async function write(t) { const m = WRITE.map((r) => r.exec(plain(t))).find(Boolean); if (!m || /^\s*(?:算式|公式)?\s*[=＝]/.test(m[3])) return null; const at = await cellAt(m[1]), raw = m[3].trim().replace(/^[「『"]|[」』"]$/g, ''); return at && { args: { ...at, cells: [{ ref: m[2].toUpperCase(), value: /^(?:空白|空的)$/.test(raw) ? '' : /^-?\d[\d,]*(?:\.\d+)?$/.test(raw) ? number(raw) : raw }] }, score: 0.95 }; }
export async function formula(t) {
  const s = plain(t), sums = TOTAL.map((r) => r.exec(s)); if (sums[0] || sums[1]) { const at = await cellAt(''), [cell, word, a, b] = sums[0] ? sums[0].slice(1) : [sums[1][4], sums[1][3], sums[1][1], sums[1][2]]; return at && { args: { ...at, cell: cell.toUpperCase(), formula: `=${SUMS.find(([, w]) => new RegExp(`^(?:${w})$`).test(word))[0]}(${a}:${b})`.toUpperCase() }, score: 0.95 }; }
  const m = WRITE.map((r) => r.exec(s)).find(Boolean), code = m && /^\s*(?:算式|公式)?\s*[=＝]\s*(.+)$/.exec(m[3]); if (!code) return null; const at = await cellAt(m[1]); return at && { args: { ...at, cell: m[2].toUpperCase(), formula: '=' + code[1].trim() }, score: 0.95 };
}
