// 一句話變成一件待辦：「明天下午三點前交報告 #工作 !高 30分鐘」。
// 日期、時間、重複、時長交給 nl/；這裡多認三種記號：#標籤、!重要性、@誰（＋專案 也可以）。
//
// parseLine(文字, { ctx, skip:['3-7'], base }) → { title, data, marks:[{ from, to, field, text }], tags }
//   marks 是原句裡認出來的位置，輸入框用它把字淡淡標出來；skip 放「這幾個字不要當成設定」的位置
// parseMany(整段) → 一行一件（清單符號、核取方塊會拿掉；打勾的當成已完成）
import { parseSchedule } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { fromDraft } from '../../core/agenda.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';

const PRI = { 緊急: 'critical', 重要: 'critical', 最重要: 'critical', 高: 'high', 中: 'normal', 普通: 'normal', 低: 'low', 不急: 'low', 1: 'critical', 2: 'high', 3: 'normal', 4: 'low' };
// 記號前面要是開頭、空白或中文字，避免把網址、信箱、程式碼切開
const TOKENS = [
  [/(^|[\s\u3000-\u9fff，。、；：）」])[#＃]([^\s#＃@＠!！,，。;；、:：()（）「」]{1,24})/g, 'tags'],
  [/(^|[\s\u3000-\u9fff，。、；：）」])[!！](最重要|緊急|重要|普通|不急|高|中|低|[1-4](?!\d))/g, 'priority'],
  [/(^|\s)([!！]{2,3})(?=\s|$)/g, 'priority'],
  [/(^|[\s\u3000-\u9fff，。、；：）」])[@＠]([^\s#＃@＠!！,，。;；、:：()（）「」]{1,16})/g, 'assignee'],
  [/(^|\s)[+＋]([^\s#＃@＠!！]{1,24})/g, 'projectId']
];
const people = () => store.all('person'), projects = () => store.all('project', { archived: false });
const findBy = (list, q) => { const s = q.toLowerCase(), n = (o) => titleOf(o).toLowerCase(); return list.find((o) => n(o) === s || (o.nick || '').toLowerCase() === s) || (s.length > 1 ? list.find((o) => n(o).startsWith(s)) : null); };

function takeTokens(text, skip) {
  let rest = text; const marks = [], data = { tags: [] };
  for (const [re, field] of TOKENS) for (const m of text.matchAll(re)) {
    const from = m.index + m[1].length, to = m.index + m[0].length; if (skip.has(`${from}-${to}`) || marks.some((x) => from < x.to && to > x.from)) continue;
    const v = m[2]; let val = v;
    if (field === 'priority') val = PRI[v] || (v.length > 2 ? 'critical' : 'high');
    else if (field === 'assignee') val = findBy(people(), v)?.id || v;
    else if (field === 'projectId') { val = findBy(projects(), v)?.id; if (!val) continue; }        // 沒有這個專案就是普通的字
    if (field === 'tags') { if (!data.tags.includes(v)) data.tags.push(v); } else data[field] = val;
    marks.push({ from, to, field, text: text.slice(from, to), value: val }); rest = rest.slice(0, from) + ' '.repeat(to - from) + rest.slice(to);
  }
  return { rest, marks, data };
}
// 使用者把膠囊拿掉的字，用不會被認出來的符號墊著，解析完再放回標題
const HOLD = '\uE000';
const FIELD = { date: 'due', start: 'due', end: 'due', recurrence: 'repeat', durationMin: 'estimate', priority: 'priority', reminders: 'reminders' };

export function parseLine(input, { ctx = nlContext(), skip = [] } = {}) {
  const text = String(input || '').replace(/[\r\n]+/g, ' '), no = new Set(skip), { rest, marks, data } = takeTokens(text, no);
  let masked = rest; for (const s of no) { const [a, b] = s.split('-').map(Number); masked = masked.slice(0, a) + HOLD.repeat(b - a) + masked.slice(b); }
  const items = masked.trim() ? parseSchedule(masked, ctx).items : [], first = items.find((d) => d.date || d.due || d.recurrence) || items[0], found = first ? fromDraft({ ...first, kind: first.kind === 'reminder' ? 'reminder' : 'task' }).data : {};
  const dur = items.map((d) => d.durationMin).find(Boolean) || null, sure = (d) => d.kind === 'task' || d.kind === 'reminder' || d.durationMin;
  for (const d of items) for (const s of d.spans || []) { const field = FIELD[s.field]; if (!field || (field === 'estimate' && !sure(d))) continue; if (field === 'due' && d !== first) continue; if (!marks.some((m) => s.from < m.to && s.to > m.from)) marks.push({ from: s.from, to: s.to, field, text: text.slice(s.from, s.to) }); }
  marks.sort((a, b) => a.from - b.from);
  // 一句只算一件；nl 把標題切成兩段時，照原句把設定拿掉、剩下的就是標題
  let title = items.length === 1 ? items[0].title : ''; if (!title) title = cutOut(text, marks);
  if (no.size || /[\uE000]/.test(title)) title = cutOut(text, marks);
  const { title: _, tags: __, ...rest2 } = found, pri = data.priority || (found.priority && found.priority !== 'normal' ? found.priority : null);
  return { title: tidy(title) || text.trim(), marks, data: { ...rest2, estimate: dur || rest2.estimate || null, category: found.category && found.category !== 'other' ? found.category : null, ...(data.assignee && { assignee: data.assignee }), ...(data.projectId && { projectId: data.projectId }), priority: pri || 'normal', tags: data.tags } };
}
const cutOut = (text, marks) => { let out = '', i = 0; for (const m of marks) { out += text.slice(i, m.from) + (m.from ? ' ' : ''); i = Math.max(i, m.to); } return (out + text.slice(i)).replace(/(^|\s)(?:以?前|之前|以內|內)(?=\s*\S)/, '$1'); };
const tidy = (s) => s.replace(/\s+/g, ' ').replace(/^[\s,，、。:：]+|[\s,，、:：]+$/g, '').trim();

const BULLET = /^\s*(?:[-*•·●○◦▪–—]\s+|\d{1,3}[.)、．]\s*|[（(]\d{1,3}[)）]\s*|[□☐☑✓✔✅]\s*)?(?:\[( |x|X)\]\s*)?/;
export const linesOf = (text) => String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
export function parseMany(text, opts = {}) {
  return linesOf(text).map((raw) => { const m = BULLET.exec(raw), body = raw.slice(m[0].length).trim(); if (!body) return null; const p = parseLine(body, opts); if (/[xX]/.test(m[1] || '') || /^\s*[☑✓✔✅]/.test(raw)) p.done = true; return p; }).filter(Boolean);
}
// 正在打的那個記號：「交報告 #工」→ { sign:'#', q:'工', from, to }，用來提示已有的標籤、人、專案
export function tokenAt(text, caret) { const m = /(^|[\s\u3000-\u9fff，。])([#＃@＠+＋!！])([^\s#＃@＠!！+＋]{0,16})$/.exec(text.slice(0, caret)); return m ? { sign: { '＃': '#', '＠': '@', '＋': '+', '！': '!' }[m[2]] || m[2], q: m[3], from: m.index + m[1].length, to: caret } : null; }
