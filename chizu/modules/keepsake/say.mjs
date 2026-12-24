// 「我們在一起的日子是 2023/9/5」「在一起幾天了」這類說法
const pad = (n) => String(n).padStart(2, '0'), ymd = (y, m, d) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null);
/** 只認講得很明確的日期；沒說年份時當成最近過去的那一次 */
export function dateIn(text, now = new Date()) {
  let m = /(?:民國\s*)(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日號]?/.exec(text); if (m) return ymd(+m[1] + 1911, m[2], m[3]); if ((m = /((?:19|20)\d\d)\s*[年/.\-]\s*(\d{1,2})\s*[月/.\-]\s*(\d{1,2})\s*[日號]?/.exec(text))) return ymd(m[1], m[2], m[3]);
  if ((m = /(今年|去年|前年)?\s*(\d{1,2})\s*[月/]\s*(\d{1,2})\s*[日號]?/.exec(text))) { const y = now.getFullYear() - ({ 去年: 1, 前年: 2 }[m[1]] || 0), d = ymd(y, m[2], m[3]), t = ymd(now.getFullYear(), now.getMonth() + 1, now.getDate()); return !m[1] && d > t ? ymd(y - 1, m[2], m[3]) : d; } return /今天/.test(text) ? ymd(now.getFullYear(), now.getMonth() + 1, now.getDate()) : null;
}
const KIND = [['love', /在一起|交往/], ['wedding', /結婚|婚/], ['birthday', /生日|出生/], ['pet', /來家裡|到家|領養|來我們家|貓|狗|寵物/], ['home', /搬家|搬進|入住/], ['miss', /忌日|離開|過世/], ['start', /開始|第一天/]];
export function add(text) {
  const t = text.trim(); if (t.length > 60 || !/紀念冊|紀念日|在一起|交往|結婚|來家裡|領養|搬進|忌日/.test(t) || /還有(?:幾|多)|幾天|多久|提醒我|倒數|開會/.test(t)) return null; const date = dateIn(t); if (!date) return null; const type = KIND.find(([, r]) => r.test(t))?.[0] || 'other', name = /[「『《](.+?)[」』》]/.exec(t)?.[1] || t.replace(/\s*(?:民國\s*)?\d+\s*[年/.\-]\s*\d+\s*[月/.\-]\s*\d+\s*[日號]?|(?:今年|去年|前年)?\s*\d+\s*[月/]\s*\d+\s*[日號]?|今天/g, '').replace(/^(?:請|幫我|把|記住|記下|記得|我們?的?)+/, '').replace(/(?:加到|加進|放進|記到)?(?:我的)?紀念冊(?:裡)?/g, '').replace(/(?:的那天|的日子|那天|的日期)?(?:是|在|為)?[，,。\s]*$/, '').replace(/^(?:是|在(?!一起))|(?:是|在)$/g, '').trim();
  return { args: { title: name || { love: '在一起', wedding: '結婚', birthday: '生日' }[type] || '紀念日', date, type, ...(/農曆/.test(t) && { lunar: true }) }, score: /紀念冊/.test(t) ? 0.95 : 0.88 };
}
export function list(text) { const t = text.trim(); if (t.length > 30) return null; if (/(?:在一起|交往|結婚)(?:已經)?(?:幾天|多久|多少天|第幾天)/.test(t)) return { args: { title: /結婚/.test(t) ? '結婚' : '在一起' }, score: 0.93 }; if (/^(?:看|打開|列出)?(?:我的)?(?:紀念日|紀念冊)(?:有哪些|清單|有什麼|\?|？)?$/.test(t)) return { args: {}, score: 0.86 }; return null; }
