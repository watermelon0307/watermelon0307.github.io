// 一句話變成一件待辦：「明天下午三點前交報告 #工作 !高 30分鐘」。
// 日期、時間、重複、時長交給 nl/；這裡多認三種記號：#標籤、!重要性、@誰（＋專案 也可以）。
//
// parseLine(文字, { ctx, skip:[[from,to]] }) → { title, data, marks:[{ from, to, field, text }], split:[{ title, data }]|null }
//   marks 是原句裡認出來的位置，輸入框用它把字淡淡標出來；skip 放「這幾個字不要當成設定」的位置
//   split 是這句話其實講了好幾件事（買牛奶、繳電話費）時，拆開的樣子；apart＝日期不同，應該拆
// parseMany(整段) → 一行一件（清單符號、核取方塊會拿掉；打勾的當成已完成）
import { parseSchedule } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { fromDraft } from '../../core/agenda.mjs';
import { store } from '../../core/store.mjs';
import { foldText } from '../../core/find.mjs';
import { titleOf } from '../../core/registry.mjs';
import { addDays, startOfWeek, endOfMonth, dateOf } from '../../core/time.mjs';

const PRI = { 緊急: 'critical', 重要: 'critical', 最重要: 'critical', 高: 'high', 中: 'normal', 普通: 'normal', 低: 'low', 不急: 'low', 1: 'critical', 2: 'high', 3: 'normal', 4: 'low' };
// 記號前面要是開頭、空白或中文字，避免把網址、信箱、程式碼切開；純數字的 #12 多半是編號，不當標籤
const TOKENS = [
  [/(^|[\s\u3000-\u9fff，。、；：）」])[#＃](?!\d+(?:\s|$))([^\s#＃@＠!！,，。;；、:：()（）「」]{1,24})/g, 'tags'],
  [/(^|[\s\u3000-\u9fff，。、；：）」])[!！](最重要|緊急|重要|普通|不急|高|中|低|[1-4](?!\d))/g, 'priority'],
  [/(^|\s)([!！]{2,3})(?=\s|$)/g, 'priority'],
  [/(^|[\s\u3000-\u9fff，。、；：）」])[@＠]([^\s#＃@＠!！,，。;；、:：()（）「」]{1,16})/g, 'assignee'],
  [/(^|\s)[+＋]([^\s#＃@＠!！]{1,24})/g, 'projectId']
];
// 這些字照原樣留在標題裡，先墊起來不讓解析器碰：信箱、「合約 1.5 小時」的約（會被當成「大約」）
const HOLD = '\uE000', KEEP = [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, /[合租條契公簽續解違邀誓]約(?=\s*[\d一二兩三四五六七八九十半])/g], URL_RE = /https?:\/\/[^\s，。、）)」』]+/g;
const people = () => store.all('person'), projects = () => store.all('project', { archived: false });
const findBy = (list, q) => { const s = foldText(q), n = (o) => foldText(titleOf(o)); return list.find((o) => n(o) === s || foldText(o.nick || '') === s) || (s.length > 1 ? list.find((o) => n(o).startsWith(s)) : null); };
const pad = (s, from, to, ch) => s.slice(0, from) + ch.repeat(to - from) + s.slice(to), hits = (m, list) => list.some((x) => m.from < x.to && m.to > x.from);

function takeTokens(text, skip) {
  let rest = text; const marks = [], data = { tags: [] };
  for (const m of text.matchAll(URL_RE)) { const x = { from: m.index, to: m.index + m[0].length }; if (hits(x, skip)) continue; marks.push({ ...x, field: 'url', text: m[0] }); data.url = (data.url ? data.url + '\n' : '') + m[0]; rest = pad(rest, x.from, x.to, ' '); }
  for (const [re, field] of TOKENS) for (const m of rest.matchAll(re)) {
    const v = m[2], x = { from: m.index + m[1].length, to: m.index + m[0].length }; if (hits(x, skip) || hits(x, marks)) continue; let val = v;
    if (field === 'priority') val = PRI[v] || (v.length > 2 ? 'critical' : 'high');
    else if (field === 'assignee') val = findBy(people(), v)?.id || v;
    else if (field === 'projectId') { val = findBy(projects(), v)?.id; if (!val) continue; }        // 沒有這個專案就是普通的字
    if (field === 'tags') { if (!data.tags.includes(v)) data.tags.push(v); } else data[field] = val;
    marks.push({ ...x, field, text: text.slice(x.from, x.to) }); rest = pad(rest, x.from, x.to, ' ');
  }
  return { rest, marks, data };
}

const FIELD = { date: 'due', start: 'due', end: 'due', recurrence: 'repeat', durationMin: 'estimate', priority: 'priority', reminders: 'reminders' };
// 解析器把「這週內洗車」當成活動、又說不準哪天；對待辦來說就是這週做完
function withinDue(text, T) { const m = /(這|本|下)個?(週|周|禮拜|星期|月)(?:以|之)?內/.exec(text); if (!m) return null; const next = m[1] === '下'; if (m[2] === '月') return endOfMonth(next ? addDays(endOfMonth(T), 1) : T); const w = startOfWeek(next ? addDays(T, 7) : T), fri = addDays(w, 4); return fri >= T ? fri : addDays(w, 6); }
const typed = (d, f) => (d.spans || []).some((s) => s.field === f);
function dataOf(d, text, T) {
  const x = fromDraft({ ...d, kind: d.kind === 'reminder' ? 'reminder' : 'task', durationMin: typed(d, 'durationMin') || typed(d, 'end') ? d.durationMin : null }).data; delete x.title; delete x.tags;
  if (!x.due && !x.start) x.due = withinDue(text, T);
  return { ...x, category: x.category === 'other' ? null : x.category };
}
// 「記得買牛奶」「請幫我買牛奶」：已經在待辦裡了，前面那幾個字不用留。「幫我媽買藥」是在說幫誰，要留著
const LEAD = /^(?:(?:請|麻煩)?提醒我|要?記得|別忘了?|不要忘(?:記|了)|(?:請|麻煩|拜託)?你?(?:幫|替)我(?!媽|爸|哥|弟|姐|姊|妹|兒|女|老|家|朋友|同事|同學|主管|們|阿|的))(?:要)?(?=.{2})/;
export function parseLine(input, { ctx = nlContext(), skip = [] } = {}) {
  const text = String(input || '').replace(/[\r\n]+/g, ' '), no = skip.map(([from, to]) => ({ from, to })), T = dateOf(ctx.now), { rest, marks, data } = takeTokens(text, no);
  let masked = rest; for (const s of no) masked = pad(masked, s.from, s.to, HOLD); for (const re of KEEP) masked = masked.replace(re, (m) => HOLD.repeat(m.length));
  const items = masked.trim() ? parseSchedule(masked, ctx).items : [], first = items.find((d) => d.date || d.due || d.recurrence) || items[0], found = first ? dataOf(first, text, T) : {};
  if (!found.estimate) { const d = items.find((i) => typed(i, 'durationMin')); if (d) found.estimate = d.durationMin; }
  for (const d of items) for (const s of d.spans || []) { const field = FIELD[s.field]; if (!field || (field !== 'estimate' && d !== first) || hits(s, marks)) continue; marks.push({ from: s.from, to: s.to, field, text: text.slice(s.from, s.to) }); }
  marks.sort((a, b) => a.from - b.from);
  // 一句只算一件：nl 切成兩段、或標題裡有墊過的字時，改成照原句把設定拿掉，剩下的就是標題
  const within = withinDue(text, T), known = marks.length || within, left = tidy(cutOut(text, marks)), clean = known && items.length === 1 && !data.url && !/\uE000/.test(items[0].title) ? items[0].title : '';
  // 解析器會拿掉開頭的「要、先、再」。什麼都沒認出來就照原句；「先看冰箱」「再打一次」少了那個字意思就變了，留著
  const kept = clean ? (/^[先再]/.test(left) && left.slice(1).trim() === clean ? left : clean) : known ? left : left.replace(LEAD, '');
  const title = tidy(kept.replace(within ? /^(?:以|之)?內(?=.)/ : /^$/, '')) || (data.url ? hostOf(data.url) : text.trim()), pri = data.priority || found.priority || 'normal';
  const { url, tags, ...tok } = data, own = { ...found, ...tok, priority: pri, tags, ...(url && { note: [found.note, url].filter(Boolean).join('\n') }) };
  const parts = items.length > 1 && !no.length && !url && items.every((d) => d.title && !/\uE000/.test(d.title) && d.title.length > 1) ? items.map((d) => ({ title: tidy(d.title), data: { ...dataOf(d, '', T), ...tok, priority: data.priority || d.priority || 'normal', tags } })) : null;
  return { title, marks, data: own, split: parts, apart: !!parts && new Set(parts.map((p) => p.data.due || p.data.start || '')).size === parts.length };
}
const cutOut = (text, marks) => { let out = '', i = 0; for (const m of marks) { if (m.from < i) continue; out += text.slice(i, m.from) + '\uE001'; i = m.to; } return (out + text.slice(i)).replace(/(^|[\s\uE001])(?:以?前|之前|(?:以|之)?內)(?=\s*\S)/, '$1'); };
// 拿掉設定後的缺口（\uE001）：中文之間直接接起來，其他補一個空白；使用者自己打的空白留著
const tidy = (s) => s.replace(/\s*\uE001[\s\uE001]*/g, '\uE001').replace(/([\u3400-\u9fff])\uE001(?=[\u3400-\u9fff])/g, '$1').replace(/\uE001/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,，、。:：;；]+|[\s,，、:：;；]+$/g, '').trim();
const hostOf = (u) => { try { return new URL(u.split('\n')[0]).hostname.replace(/^www\./, ''); } catch { return u; } };

const BULLET = /^\s*(?:[-*•·●○◦▪–—]\s+|\d{1,3}[.)、．]\s*(?=\D)|[（(]\d{1,3}[)）]\s*|[□☐☑✓✔✅]\s*)?(?:\[( |x|X)\]\s*)?/;
export const linesOf = (text) => String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
export function parseMany(text, opts = {}) {
  return linesOf(text).map((raw) => { const m = BULLET.exec(raw), body = raw.slice(m[0].length).trim(); if (!body) return null; const p = parseLine(body, opts); if (/[xX]/.test(m[1] || '') || /^\s*[☑✓✔✅]/.test(raw)) p.done = true; return p; }).filter(Boolean);
}
// 正在打的那個記號：「交報告 #工」→ { sign:'#', q:'工', from, to }，用來提示已有的標籤、人、專案
export function tokenAt(text, caret) { const m = /(^|[\s\u3000-\u9fff，。])([#＃@＠+＋!！])([^\s#＃@＠!！+＋]{0,16})$/.exec(text.slice(0, caret)); return m ? { sign: { '＃': '#', '＠': '@', '＋': '+', '！': '!' }[m[2]] || m[2], q: m[3], from: m.index + m[1].length, to: caret } : null; }
