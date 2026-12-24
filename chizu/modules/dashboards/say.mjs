// 「把上個月的支出畫成圓餅圖」→ 哪一種紀錄、哪一段時間、畫成什麼。沒有接模型時用。
import { addDays, addMonths, dateOf, endOfMonth, startOfMonth, startOfWeek, today } from '../../core/time.mjs';
import { chineseNumber } from '../../nl/number.mjs';
import { plain } from '../../canvas/which.mjs';

const CHART = [['donut', '圓餅圖?|圓環圖?|甜甜圈圖|派圖'], ['line', '折線圖?|曲線圖|走勢圖|趨勢圖'], ['bar', '長條圖?|柱狀圖?|直條圖|橫條圖|條形圖'], ['', '統計圖表?|圖表']], ANY = CHART.map(([, w]) => w).join('|');
// 右邊兩個：分項目看用哪一塊、照日子看用哪一塊
const WHAT = [
  [/收支|結餘|存款|存下/, '收支', 'money.left'], [/收入|薪水/, '收入', 'money.where', null, { flow: 'in' }], [/支出|花費|開銷|花的錢|花錢|消費|記帳|帳目/, '支出', 'money.where', 'money.day'],
  [/專注|專心|番茄鐘|時間分配|時間花/, '專注時間', 'focus.where', 'focus.day'], [/習慣|打卡/, '習慣', 'habits.keep'], [/日程|行程|會議/, '行程', 'cal.load', 'cal.load'], [/筆記|日記/, '寫的筆記', 'notes.new', 'notes.new'], [/待辦|任務|做完的事|完成的事/, '做完的事', 'tasks.where', 'tasks.done']
];
const BY_DAY = /每[天日週周月]|逐[日月]|趨勢|走勢|變化|曲線/;
const pad = (n) => String(n).padStart(2, '0'), count = (w) => (/\d/.test(w) ? +w : w === '兩' ? 2 : chineseNumber(w)), md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
/** 說的是現在這一段（這個月、今年）就給會跟著走的範圍；說的是過去就給固定的日期 → { range }｜{ from, to } ＋ name */
export function whenIn(s, now = today()) {
  const y = +now.slice(0, 4), month = (first, name) => ({ from: first, to: endOfMonth(first), name: name || `${first.slice(0, 4) === String(y) ? '' : `${first.slice(0, 4)} 年 `}${+first.slice(5, 7)} 月` }), days = (n) => ({ from: addDays(now, 1 - n), to: now, name: `${md(addDays(now, 1 - n))} – ${md(now)}` }); let m;
  if (/上上個?月/.test(s)) return month(addMonths(startOfMonth(now), -2)); if (/上個?月/.test(s)) return month(addMonths(startOfMonth(now), -1));
  if (/上(?:一)?[週周]|上個?(?:禮拜|星期)/.test(s)) { const a = addDays(startOfWeek(now), -7); return { from: a, to: addDays(a, 6), name: `${md(a)} – ${md(addDays(a, 6))}` }; }
  if (/去年/.test(s) && !/月/.test(s)) return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, name: `${y - 1} 年` };
  if ((m = /(?:最近|過去|近|這)\s*(\d{1,3}|[一二兩三四五六七八九十]+)?\s*個?(半年|天|日|週|周|禮拜|星期|月|年)/.exec(s)) && (m[1] || m[2] === '半年' || !/這/.test(m[0]))) { const n = m[1] ? count(m[1]) : 1; return m[2] === '半年' ? { from: addDays(addMonths(now, -6), 1), to: now, name: '最近半年' } : /月/.test(m[2]) ? { from: addDays(addMonths(now, -n), 1), to: now, name: `最近 ${n} 個月` } : /年/.test(m[2]) ? { from: addDays(addMonths(now, -12 * n), 1), to: now, name: `最近 ${n} 年` } : days(/天|日/.test(m[2]) ? n : n * 7); }
  if ((m = /(?:(去年|今年|\d{4}\s*年)的?\s*)?(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*月份?(?!\s*\d)/.exec(s))) { const n = count(m[2]); if (n >= 1 && n <= 12) { const first = (at) => `${at}-${pad(n)}-01`, at = m[1] === '去年' ? y - 1 : +/\d{4}/.exec(m[1] || '')?.[0] || (first(y) > now ? y - 1 : y); return month(first(at)); } }
  const live = [['today', /今天|今日/, '今天'], ['week', /[這本][週周]|這個?(?:禮拜|星期)/, '這週'], ['quarter', /[這本]一?季/, '這季'], ['year', /今年|這一?年/, '今年'], ['month', /這個?月|本月/, '這個月']].find(([, re]) => re.test(s)); return live ? { range: live[0], name: live[2] } : null;
}
// 「把…畫成圓餅圖」「畫一張…的圓餅圖」「用圓餅圖看…」。試算表也用這幾種說法，只是認得的圖比較多
const draws = (any) => [new RegExp(`^(?:把|將|用)?(.{1,60}?)(?:都|整理|拿來)?(?:畫|做|轉|變|整理|呈現|統計)(?:成|出|為)?(?:一?[張個份])?(${any})(?:給我(?:看)?)?$`), new RegExp(`^(?:畫|做|產生|生成|弄|來|看|給我(?:看)?)(?:一?[張個份])?(.{1,60}?)的?(${any})$`), new RegExp(`^用(${any})(?:來)?(?:看|呈現|畫|畫出|表示|分析)(.{1,60})$`)];
/** 一句話、認得哪些圖（[[代號, 說法]…]）→ { about:要畫的東西, chart:代號 }；不是在說畫圖就是 null */
export function drawing(s, table) { const any = table.map(([, w]) => w).join('|'), list = draws(any), i = list.findIndex((r) => r.test(s)); if (i < 0) return null; const m = list[i].exec(s), [about, word] = i === 2 ? [m[2], m[1]] : [m[1], m[2]]; return { about: about.trim(), chart: table.find(([, w]) => new RegExp(`^(?:${w})$`).test(word))[0] }; }
export function chartOf(t, ctx) {
  const s = plain(t); if (/[：:]|試算表|表格|資料表|資料庫|這些(?:資料|數字)|甘特/.test(s)) return null; const only = new RegExp(`^(?:畫|做|產生|來)(?:一?[張個份])?(${ANY})$`).exec(s);
  if (only) { const [chart] = CHART.find(([, w]) => new RegExp(`^(?:${w})$`).test(only[1])), days = chart === 'line'; return { args: { ...(chart && { chart }), range: 'month' }, score: 0.9, ask: [{ field: 'metric', text: '要畫哪一種紀錄？', options: [['money', '支出'], ['focus', '專注時間'], ['tasks', '做完的事']].map(([k, label]) => ({ value: `${k}.${days ? (k === 'tasks' ? 'done' : 'day') : 'where'}`, label: `這個月的${label}`.replace('的做完', '做完') })) }] }; }
  const asked = drawing(s, CHART), hit = asked && WHAT.find(([re]) => re.test(asked.about)); if (!hit) return null;
  const { about, chart } = asked, [, noun, part, daily, cfg] = hit, metric = daily && (chart === 'line' || (BY_DAY.test(about) && chart !== 'donut')) ? daily : part, when = whenIn(about, ctx?.now ? dateOf(ctx.now) : today()) || { range: 'month', name: '這個月' }, { name, ...span } = when;
  return { args: { metric, ...(chart && { chart }), ...(cfg?.flow && { flow: cfg.flow }), ...span, title: `${name}${metric === daily && /每/.test(about) ? '每天' : ''}${/^[寫做]/.test(noun) ? '' : /\d$/.test(name) ? ' 的' : '的'}${noun}` }, score: 0.94 };
}
