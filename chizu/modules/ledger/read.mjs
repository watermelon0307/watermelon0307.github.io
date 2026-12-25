// 一句話 → 一筆收支。只認「已經花了、收到了」的說法；提醒、計畫、問句都不碰，留給待辦和芝芝。
//   read('昨天計程車 230 用信用卡') → { type:'out', title:'計程車', amount:230, category:'move', account, date, sure:0.95 }｜null
import { amounts, cnAmount } from '../../text/numbers.mjs';
import { today, addDays } from '../../core/time.mjs';
import { cats, guessCat, accounts, base, CURRENCIES } from './data.mjs';

const NOT_YET = /[？?]|多少|幾|提醒|記得|記住|別忘|要(?:買|付|繳|去|存|還|交|花)|想(?:買|要|去)|打算|計畫|預算|每(?:個)?(?:月|週|天|年)|後天|下(?:週|個月|星期)|目標|如果|^(?:請|幫我)?(?:加|新增|建立|寫|開)?(?:一?[個則篇筆張])?(?:待辦|日程|行程|筆記|備忘|便利貼|專案|手帳|提醒|任務)/;
const SPENT = /花了?|付了?|繳了?|刷了?|買了|請客|加值|訂了|儲值/, GOT = /^紅包|收到|拿到|入帳|進帳|領到|賺了?|薪水|薪資|獎金|年終|退款|退稅|利息|股利|稿費|收入|賣掉|中獎|零用錢|壓歲錢/, MOVE = /轉(?:帳|了|到|去|給)?|提款|領錢|提領|領了?現金|存(?:到|進|入|了)|還(?:了)?(?:信用卡|卡費)|繳(?:了)?(?:信用卡|卡費)/;
const UNIT = /^\s*(?:分鐘|分|小時|點|時|頁|次|杯|瓶|公斤|公克|kg|g|ml|毫升|cc|公里|km|公尺|m|步|下|個|字|人|歲|%|％|：|:|\/|／|-|年|月|日|號|天|週|集|章|題|組|張|本|件|份|樓|度|折|倍|台|隻|顆|片|集|期|班|桌|位|名|排)/i;
const DRAW = /提款|領錢|提領|領了?現金/, CARD = /(?:還|繳)(?:了)?(?:信用卡|卡費)/;
const DATES = [[/大前天/, -3], [/前天|前晚/, -2], [/昨天|昨日|昨晚/, -1], [/今天|今日|今晚|今早|剛剛|剛才|剛/, 0]], MD = /(?:^|[^\d/])(1[0-2]|0?[1-9])\s*(?:\/|月)\s*(3[01]|[12]\d|0?[1-9])\s*(?:日|號)?(?![\d/])/;

export const dayIn = (t) => { const w = DATES.find(([r]) => r.test(t)); if (w) return addDays(today(), w[1]); const m = MD.exec(t); if (!m) return today(); const T = today(), d = `${T.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; return d > T ? `${+T.slice(0, 4) - 1}${d.slice(4)}` : d; };
// 一句話裡提到的帳戶：先比自己取的名稱，再比「現金、信用卡」這種種類
function accountsIn(t) {
  const L = accounts(), hit = []; for (const a of [...L].sort((x, y) => y.title.length - x.title.length)) { const i = t.indexOf(a.title); if (a.title.length > 1 && i >= 0 && !hit.some((h) => h.i < i + a.title.length && i < h.i + h.w.length)) hit.push({ a, i, w: a.title }); }
  for (const [type, r] of [['cash', /現金/], ['card', /信用卡|刷卡|卡費/], ['bank', /銀行|帳戶|戶頭/], ['epay', /悠遊卡|一卡通|街口|line ?pay|行動支付/i], ['save', /儲蓄|存款|撲滿/]]) { const m = r.exec(t), a = m && L.find((x) => x.type === type); if (a && !hit.some((h) => h.a.id === a.id || (h.i <= m.index && m.index < h.i + h.w.length))) hit.push({ a, i: m.index, w: m[0] }); }
  return hit.sort((x, y) => x.i - y.i);
}
function sum(t) {
  const l = amounts(t).filter((x) => x.value > 0 && !UNIT.test(t.slice(x.span[1]))); if (l.length) { const m = l.at(-1); return { value: m.value, currency: m.currency, span: m.span, sure: !!m.currency }; }
  const m = /(?:^|[^\d.\-/:：])(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d.,/:：-])/g; let x, last = null; while ((x = m.exec(t))) { const a = x.index + x[0].length - x[1].length, b = a + x[1].length; if (!UNIT.test(t.slice(b))) last = { value: +x[1].replace(/,/g, ''), currency: null, span: [a, b], sure: false }; }
  if (!last && SPENT.test(t)) { const c = /[一二兩三四五六七八九]?[十百千萬][一二兩三四五六七八九十百千萬零]*/.exec(t), v = c && cnAmount(c[0]); if (v >= 10 && !UNIT.test(t.slice(c.index + c[0].length))) last = { value: v, currency: null, span: [c.index, c.index + c[0].length], sure: false }; }   // 花了一千二
  const cur = last && CURRENCIES.find((c) => c.id !== 'TWD' && t.includes(c.name)); return last && cur ? { ...last, currency: cur.id, name: cur.name, sure: true } : last;
}
export function read(text) {
  const src = String(text || '').trim(); if (!src || src.length > 60 || /\n/.test(src) || NOT_YET.test(src)) return null;
  const s = sum(src); if (!s || !(s.value > 0) || s.value > 1e9) return null;
  const plus = /^\s*[+＋]/.test(src), acc = accountsIn(src), type = MOVE.test(src) && !SPENT.test(src.replace(/繳(?:了)?(?:信用卡|卡費)/, '')) ? 'move' : plus || GOT.test(src) ? 'in' : 'out';
  let t = src.slice(0, s.span[0]) + ' ' + src.slice(s.span[1]); if (s.name) t = t.replace(s.name, ' '); for (const h of acc) t = t.replace(new RegExp(`(?:用|從|刷|以|付|到|進|去)?${h.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:付|刷|裡|扣)?`), ' ');
  t = t.replace(/大前天|前天|前晚|昨天|昨日|昨晚|今天|今日|今晚|今早|剛剛|剛才|剛/g, ' ').replace(MD, ' ').replace(/總共|一共|共|大概|大約|差不多|用信用卡|刷卡|付現|用現金/g, ' ').replace(/^\s*[+＋]/, '').replace(/(?:我)?(?:花了?|付了?|繳了?|刷了?|買了|收到|領到|入帳|進帳|賺了?)/g, ' ').replace(/[，,。.、；;！!：:$＄]+/g, ' ').replace(/(?:塊錢|塊|元|圓)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:了|的|在|去)\s*/, '');
  const more = { amount: s.value, ...(s.currency && s.currency !== base() && { currency: s.currency }), date: dayIn(src) };
  if (type === 'move') {
    const L = accounts(), of = (k) => L.find((a) => a.type === k), draw = DRAW.test(src), bank = of('bank') || of('save'); if (!acc.length && !draw) return null;
    let from = null, to = null; if (draw) { from = acc.find((h) => h.a.type !== 'cash')?.a || bank; to = of('cash'); } else if (CARD.test(src)) { to = acc.find((h) => h.a.type === 'card')?.a || of('card'); from = acc.find((h) => h.a !== to)?.a || bank; } else { from = /從/.test(src) || !/到|進|存|給/.test(src) || acc.length > 1 ? acc[0].a : null; to = acc.find((h) => h.a !== from)?.a; from ||= bank && bank !== to ? bank : of('cash') || null; }
    return from && to && from !== to ? { type, title: '', ...more, account: from.id, to: to.id, sure: 0.94 } : null;
  }
  const category = guessCat(t || src, type) || (type === 'in' ? guessCat(src, 'in') : null), short = src.length <= 24 && (t.match(/\d+/g) || []).length <= 1, verb = SPENT.test(src) || GOT.test(src) || plus;
  // 沒寫單位的數字很容易是別的意思：要有花錢的動詞，或認得出是哪一類才算
  const sure = s.sure ? (verb || category ? 0.95 : 0.86) : verb && short ? 0.94 : category && short && s.value >= 5 ? 0.94 : 0; if (!sure) return null;
  return { type, title: t.slice(0, 40), ...more, category, account: acc[0]?.a.id || null, sure };
}
/** 問花了多少：「這個月花多少」「上個月餐飲花了多少」 */
export function ask(text) {
  const t = String(text || '').trim(); if (!/花|支出|收入|開銷|賺|餘額|剩多少錢|記帳/.test(t) || !/[？?]|多少|怎麼樣|統計|看|查|列/.test(t) || t.length > 40) return null;
  const range = /上個?月/.test(t) ? 'last' : /今天|今日/.test(t) ? 'today' : /昨天/.test(t) ? 'yesterday' : /(?:這|本)週|這星期/.test(t) ? 'week' : /今年|這一年/.test(t) ? 'year' : 'month', type = /收入|賺/.test(t) ? 'in' : 'out', c = [...cats(type)].sort((a, b) => b.name.length - a.name.length).find((x) => x.id !== 'other' && t.includes(x.name)) || cats(type).find((x) => x.id === guessCat(t, type));
  return { range, type, ...(c && { category: c.id }) };
}
