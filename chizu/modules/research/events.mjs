// 研究時間軸的事件：年代怎麼讀、怎麼寫、怎麼排，以及從一段文字裡找出帶年代的句子。純函式，不碰資料與畫面。
// 歷史上的日期常常只知道哪一年、大約什麼時候，或是一段期間，所以照知道的程度存，不硬塞成某一天。
import { sentenceSpans } from '../../text/seg.mjs';
import { toNumber } from '../../text/when.mjs';

// 一個時間點存成 '1979'、'1979-03' 或 '1979-03-05'；西元前加負號，像 '-221'
const POINT = /^(-?\d{1,4})(?:-(\d{2})(?:-(\d{2}))?)?$/, two = (n) => String(n).padStart(2, '0');
const parts = (p) => { const m = POINT.exec(p || ''); return m && { y: +m[1], m: +m[2] || 0, d: +m[3] || 0 }; };
const point = (y, m = 0, d = 0) => (!y || Math.abs(y) > 9999 || m > 12 || d > 31 ? '' : y + (m ? '-' + two(m) : '') + (m && d ? '-' + two(d) : ''));
export const isPoint = (p) => !!parts(p);
/** 排順序用的數字；只有年的排在那一年的最前面 */
export const orderOf = (p) => { const t = parts(p); return t ? t.y * 372 + Math.max(0, t.m - 1) * 31 + Math.max(0, t.d - 1) : Infinity; };
export const sortEvents = (list) => list.map((e, i) => ({ e, i })).sort((a, b) => orderOf(a.e.from) - orderOf(b.e.from) || orderOf(a.e.to || a.e.from) - orderOf(b.e.to || b.e.from) || a.i - b.i).map((x) => x.e);

// ---------- 寫出來 ----------
/** 時間軸左邊那一欄：只寫年 */
export const yearText = (p) => { const t = parts(p); return !t ? '' : t.y < 0 ? `前 ${-t.y}` : String(t.y); };
const era = (y) => (y < 0 ? `西元前 ${-y}` : y < 1000 ? `西元 ${y}` : String(y)), one = (t) => `${era(t.y)} 年${t.m ? ` ${t.m} 月` : ''}${t.d ? ` ${t.d} 日` : ''}`;
function span(a, b) {
  const years = !a.m && !b.m; if (years && b.y - a.y === 9 && a.y > 0 && a.y % 10 === 0) return `${a.y} 年代`;
  if (years && b.y - a.y === 99 && (a.y > 0 ? a.y % 100 === 1 : a.y % 100 === 0)) return a.y > 0 ? `${b.y / 100} 世紀` : `西元前 ${-a.y / 100} 世紀`;
  if (years) return a.y < 0 && b.y < 0 ? `西元前 ${-a.y}–${-b.y} 年` : a.y < 0 ? `${one(a)}到${era(b.y).replace(/^(?=\d)/, ' ')} 年` : `${era(a.y)}–${b.y} 年`;
  if (a.y === b.y && !a.d && !b.d) return `${era(a.y)} 年 ${a.m}–${b.m} 月`;
  if (a.y === b.y && a.m === b.m) return `${era(a.y)} 年 ${a.m} 月 ${a.d}–${b.d} 日`;
  return `${one(a)}到 ${a.y === b.y ? one(b).replace(/^.*?年 /, '') : one(b)}`;
}
/** 完整的說法：1979 年 3 月、約 1200 年、1939–1945 年、西元前 221 年、19 世紀 */
export function whenText({ from, to, about, say } = {}) { const a = parts(from), b = parts(to); if (!a) return ''; return (about ? '約 ' : '') + (say || (b ? span(a, b) : one(a))); }

// ---------- 讀進來 ----------
const DIGIT = '〇一二三四五六七八九', CN = '[〇零一二三四五六七八九十百千]', MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
// 只換成一樣長的字，位置才對得回原文
export const plain = (s) => String(s ?? '').replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[〇零一二三四五六七八九]{4}(?=\s*(?:年|到|至))/g, (w) => [...w].map((c) => DIGIT.indexOf(c === '零' ? '〇' : c)).join(''));
const ERA = { 民國: 1911, 明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988, 令和: 2018 }, num = (s) => (s === '元' ? 1 : toNumber(s || '') || 0);
const Y = '(1\\d{3}|2[01]\\d{2})', MD = `(?:\\s*(\\d{1,2}|${CN}{1,3})\\s*月(?:份)?(?:\\s*(\\d{1,2}|${CN}{1,3})\\s*[日號])?)?`, EN_MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const PART = { 初: [0, 29], 中: [30, 69], 末: [70, 99], 前半: [0, 49], 後半: [50, 99] }, partOf = (s = '') => (/前半|上半/.test(s) ? '前半' : /後半|下半/.test(s) ? '後半' : /初|早|early/i.test(s) ? '初' : /中|mid/i.test(s) ? '中' : /末|晚|後|late/i.test(s) ? '末' : '');
function century(n, bce, word) { if (!n || n > 30) return null; const k = partOf(word), [a, b] = PART[k] || [0, 99], start = bce ? -n * 100 : (n - 1) * 100 + 1; return { from: point(start + a), to: point(start + b), ...(k ? { say: `${bce ? '西元前 ' : ''}${n} 世紀${k}` } : null) }; }
const years = (y, n) => ({ from: point(y), to: point(y + n) }), day = (y, m, d) => { const from = point(y, num(m), num(d)); return from ? { from } : null; };
// [樣子, 怎麼讀]。排前面的先看，同一個位置取最長的
const RULES = [
  [`(西元前|公元前)?\\s*(\\d{1,2}|${CN}{1,3})\\s*世紀(初期?|早期|前半葉?|上半葉?|中葉|中期|後半葉?|下半葉?|末期?|晚期|後期)?`, (m) => century(num(m[2]), !!m[1], m[3])],
  ['(?:(early|mid|late)[-\\s]+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)[-\\s]+centur(?:y|ies)(\\s+b\\.?c\\.?(?:e\\.?)?)?', (m) => century(+m[2], !!m[3], m[1])],
  ['民國\\s*(\\d{1,2}0)\\s*年代', (m) => ({ ...years(+m[1] + 1911, 9), say: `民國 ${m[1]} 年代` })],
  ['(1\\d{2}0|20\\d0)\\s*(?:年代|s(?![a-z]))', (m) => years(+m[1], 9)],
  [`民(?:國)?前\\s*(\\d{1,2}|${CN}{1,3})\\s*年`, (m) => day(1912 - num(m[1]))],
  [`(民國|明治|大正|昭和|平成|令和)\\s*(元|\\d{1,3}|${CN}{1,5})\\s*年${MD}`, (m) => day(ERA[m[1]] + num(m[2]), m[3], m[4])],
  [`(?:西元|公元|紀元)前\\s*(\\d{1,4}|${CN}{1,7})\\s*年?${MD}`, (m) => day(-num(m[1]), m[2], m[3])],
  ['(\\d{3})\\s*年?\\s*(?:-|–|—|~|～|－|至|到)\\s*(\\d{3,4})\\s*年', (m) => (+m[2] > +m[1] ? { from: point(+m[1]), to: point(+m[2]) } : null)],
  ['(\\d{1,4})\\s*(?:bce?(?![a-z])|b\\.\\s?c\\.(?:\\s?e\\.)?)', (m) => day(-m[1])],
  [`(?:(?:西元|公元)\\s*|\\bad\\s+|\\ba\\.d\\.\\s?)(\\d{1,4})\\s*年?${MD}`, (m) => day(+m[1], m[2], m[3])],
  [`${Y}([-/.])(\\d{1,2})(?:\\2(\\d{1,2}))?(?!\\d)`, (m) => (+m[3] >= 1 && +m[3] <= 12 && (!m[4] || (+m[4] >= 1 && +m[4] <= 31)) ? day(+m[1], m[3], m[4]) : null)],
  [`${Y}\\s*年${MD}`, (m) => day(+m[1], m[2], m[3])],
  [`(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?${EN_MON}\\s+(?:(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s+)?${Y}(?!\\d)`, (m) => day(+m[4], String(MON.indexOf(m[2].slice(0, 3).toLowerCase()) + 1), m[1] || m[3])],
  [`${Y}(?![\\d%‰])`, (m) => ({ ...day(+m[1]), bare: true })]
].map(([re, read]) => [new RegExp(re, 'gi'), read]);
const JOIN = /^\s*(?:-|–|—|~|～|－|至|到|迄|to|and)\s*(?:西元|公元)?\s*$/i, ABOUT = /(?:大約|約莫|大概|約|將近|circa|ca\.|c\.|around|about)\s*(?:在|是|為|於)?\s*$/i, AFTER = /^\s*(?:年)?\s*(?:左右|前後|上下)/, LEAD = /(?:從|由|自|between|from)\s*$/i;

/** 一段字裡的年代 → [{ i, j, from, to, about, say, bare }]，i、j 是在原文裡的位置 */
export function whensIn(text) {
  const s = plain(text), found = []; for (const [re, read] of RULES) for (const m of s.matchAll(re)) { if (/\d/.test(m[0][0]) && /\d/.test(s[m.index - 1] || '')) continue; const w = read(m); if (w?.from) found.push({ i: m.index + (m[0].length - m[0].trimStart().length), j: m.index + m[0].trimEnd().length, ...w }); }
  found.sort((a, b) => a.i - b.i || b.j - a.j); const out = []; for (const w of found) if (!out.length || w.i >= out.at(-1).j) out.push(w);
  const list = []; for (let k = 0; k < out.length; k++) {
    const w = { to: '', about: false, say: '', ...out[k] }, next = out[k + 1], rest = s.slice(w.j); let m;
    if (next && !w.to && !next.to && JOIN.test(s.slice(w.j, next.i)) && orderOf(next.from) > orderOf(w.from)) { w.to = next.from; w.j = next.j; w.bare = w.bare && next.bare; w.range = true; k++; }
    else if (!w.to && parts(w.from).y < 0 && (m = /^\s*(?:-|–|~|～|－|至|到)\s*(?:西元|公元)?前?\s*(\d{1,4})\s*年/.exec(rest)) && +m[1] < -parts(w.from).y) { w.to = point(-m[1]); w.j += m[0].length; }
    else if (!w.to && parts(w.from).y < 1000 && (m = /^\s*(?:-|–|~|～|－|至|到)\s*(?:西元|公元)?\s*(\d{3,4})\s*年/.exec(rest)) && +m[1] > parts(w.from).y) { w.to = point(+m[1]); w.j += m[0].length; }
    else if (!w.to && !parts(w.from).m && (m = /^\s*(\d{1,2})\s*(?:-|–|~|～|－|至|到)\s*(\d{1,2})\s*月/.exec(rest))) { w.from = point(parts(w.from).y, +m[1]); w.to = point(parts(w.from).y, +m[2]); w.j += m[0].length; }
    else if (!w.to && parts(w.from).m && !parts(w.from).d && (m = /^\s*(\d{1,2})\s*(?:-|–|~|～|－|至|到)\s*(\d{1,2})\s*[日號]/.exec(rest))) { const t = parts(w.from); w.from = point(t.y, t.m, +m[1]); w.to = point(t.y, t.m, +m[2]); w.j += m[0].length; }
    else if (!w.to && (m = /^\s*(?:-|–|~|～|－|至|到)\s*(\d{1,2})\s*月(?:\s*(\d{1,2})\s*[日號])?/.exec(rest)) && parts(w.from).m) { w.to = point(parts(w.from).y, +m[1], +m[2] || 0); w.j += m[0].length; }
    else if (!w.to && (m = /^\s*(?:-|–|~|～|－|至|到)\s*(\d{1,2})\s*[日號]/.exec(rest)) && parts(w.from).d) { w.to = point(parts(w.from).y, parts(w.from).m, +m[1]); w.j += m[0].length; }
    else if (w.bare && (m = /^\s*[-–]\s*(\d{2})(?!\d)(?:\s*年)?/.exec(rest)) && +m[1] > +w.from % 100) { w.to = point(Math.floor(+w.from / 100) * 100 + +m[1]); w.j += m[0].length; w.range = true; }
    if (orderOf(w.to || w.from) < orderOf(w.from)) w.to = ''; const before = ABOUT.exec(s.slice(0, w.i)), after = AFTER.exec(s.slice(w.j)); if (before) { w.about = true; w.i = before.index; } if (after) { w.about = true; w.j += after[0].length; } const from = LEAD.exec(s.slice(0, w.i)); if (from && w.to) w.i = from.index; list.push(w);
  } return list;
}
const only = ({ from, to, about, say }) => ({ from, to, about, say });
/** 使用者自己打的時間 → { from, to, about, say } 或 null。這一格就是在問時間，所以「前 221」「618」也認 */
export function readWhen(text) {
  const s = plain(text).trim(); if (!s) return null; const w = whensIn(s)[0]; if (w) return only(w);
  const m = /^(約|大約)?\s*(前)?\s*(\d{1,4})\s*年?\s*(左右|前後)?$/.exec(s); return m && +m[3] ? { from: point(m[2] ? -m[3] : +m[3]), to: '', about: !!(m[1] || m[4]), say: '' } : null;
}

// ---------- 從文章裡找 ----------
// 書目、網址、頁尾那種句子裡的年份不是事件
const NOT_EVENT = /ISBN|DOI\b|doi\.org|https?:\/\/|©|copyright|版權所有|all rights reserved|\bpp?\.\s*\d|\bvol\.\s*\d/i, STAMP = /^(?:發[布表]|更新|出版|建立|最後(?:更新|修改)|上傳|張貼|posted|published|updated|last (?:updated|modified))/i, NEEDS = /(?:\b(?:in|since|from|by|until|till|during|around|circa|between|year)|c\.|ca\.)\s*$/i, TAKES = /(?:要|花了?|需要?|經過了?|長達|超過|至少|最多|過了|共|歷時|有|近|達)\s*$/;
/** 真的在說哪一年：「1000 年前」「花了 1200 年」是多久，不是哪一年 */
function solid(s, w) {
  const before = s.slice(0, w.i), after = s.slice(w.j); if (w.bare) return NEEDS.test(before) || (w.range && /[(（]\s*$/.test(before) && /^\s*[)）]/.test(after)); const y = parts(w.from); if (y.y > 0 && y.y < 1000 && !/西元|公元|ad/i.test(s.slice(w.i, w.j))) return /[(（][^()（）]*$/.test(before); if (w.to || y.m || y.y < 0 || /西元|公元|民國|明治|大正|昭和|平成|令和/.test(s.slice(w.i, w.j))) return true;
  return !(TAKES.test(before) || (y.y % 100 === 0 && /^\s*(?:前|後|來|以前|以後|之後|之前|的時間|的歷史|多)/.test(after)));
}
const CLAUSE = /(?:^|[，,；;：:。、\s])\s*(?:在|於|到了?|直到|早在|自|而|並在|並於|in|on|by)?\s*(?:the\s+)?$/i;
/** 事件那一句話：年代在最前面就拿掉，夾在中間的照原文留著才通順 */
function gist(raw, w) { const head = raw.slice(0, w.i).trim(), rest = raw.slice(w.j), t = /^(?:在|於|到了?|早在|直到|自|而|in|on|by)?$/i.test(head) && !/^\s*(?:的(?!時候)|間|底|初|末|中|春|夏|秋|冬|以來|以後|之後|前|後|'s)/.test(rest) ? rest.replace(/^[\s，,、：:]+/, '').replace(/^(?:的時候|時|起|，)[，,、\s]*/, '') : raw; const out = t.replace(/[\s。．.；;，,]+$/, '').trim(); return (out.length > 1 ? out : raw.replace(/[。.]$/, '')).slice(0, 160); }
/** → [{ from, to, about, say, text, quote }]。quote 是一字不差的原文 */
export function datedIn(text) {
  const out = []; for (const { text: raw } of sentenceSpans(text)) {
    if (raw.length < 6 || raw.length > 600 || NOT_EVENT.test(raw) || (STAMP.test(raw) && raw.length < 28)) continue; const hits = whensIn(raw).filter((w) => solid(plain(raw), w)); if (!hits.length) continue;
    // 一句裡好幾個分句各自從年代開始（1979 年…，1989 年…），就是好幾件事
    const starts = hits.filter((w, i) => i === 0 || CLAUSE.test(raw.slice(0, w.i))), cut = starts.length > 1 && CLAUSE.test(raw.slice(0, starts[0].i)) ? starts : starts.slice(0, 1);
    cut.forEach((w, i) => { const a = i ? w.i : 0, b = cut[i + 1]?.i ?? raw.length, piece = raw.slice(a, b), t = gist(piece, { i: w.i - a, j: w.j - a }); if (/[\p{L}\p{N}]{2}/u.test(t)) out.push({ ...only(w), text: t, quote: raw.length > 300 ? piece.trim() : raw }); });
  } return out;
}
