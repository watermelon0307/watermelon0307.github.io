// 模板的寫法與填空。純函式，Node 也能跑；時間從 ctx.now 進來。
//
// 模板是一份 Markdown，第一行 # 是筆記標題，另外認得：
//   :: meeting #會議 #專案          開頭一行：筆記類型（不寫＝普通）與標籤
//   %% cue｜%% main｜%% sum         課堂筆記的重點欄、內容、總結（之後的內容都放那一格）
//   {{topic}}　{{topic||還沒取名}}    變數；沒填時用後面那段字
//   {{date|long}}                   日期的樣子：long 2026年12月24日・星期四、short 12/24、weekday 星期四、week 第 52 週、month 2026年12月、year 2026
//   {{date+1}} {{date-7|short}}     往後、往前幾天；時間可以加 {{start+90m}} {{start+2h}}
//   {{#days}} … {{/days}}           各佔一行：數字＝重複幾次，清單＝一項一次。裡面有 {{n}} 第幾個、{{item}} 這一項、{{day}} 從日期往後數的那天
//   {{#week}} … {{/week}}           從那一週的星期一到星期日各一次
//   {{?level=困難}} … {{/?}}         選到那個選項才放
// 變數的定義見 vars.mjs
import { mdToBlocks } from '../../../fmt/md.mjs';
import { newBlock, newBlockId } from '../../../fmt/blocks.mjs';
import { parseVars, listOf, ALIAS, known } from './vars.mjs';
export * from './vars.mjs';

const pad = (n) => String(n).padStart(2, '0');
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const utc = (d) => new Date(d + 'T00:00:00Z');
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
export const shiftDay = (d, n) => { const t = utc(d); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const mondayOf = (d) => shiftDay(d, -((utc(d).getUTCDay() + 6) % 7));
function weekNo(d) { const t = utc(d); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); const y = t.getUTCFullYear(); return [y, Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7)]; }
export function sayDate(d, how) {
  if (!isDate(d)) return d || '';
  const [y, m, day] = d.split('-').map(Number), wd = WEEK[utc(d).getUTCDay()];
  return { long: `${y}年${m}月${day}日・星期${wd}`, short: `${m}/${day}`, weekday: `星期${wd}`, week: `${weekNo(d)[0]} 第 ${weekNo(d)[1]} 週`, month: `${y}年${m}月`, year: String(y) }[how] || d;
}
function shiftTime(t, step) { const [h, m] = t.split(':').map(Number), g = /^(?:(\d+)h)?(?:(\d+)m)?$/.exec(step) || [], all = (((h * 60 + (m || 0) + (+g[1] || 0) * 60 + (+g[2] || 0)) % 1440) + 1440) % 1440; return `${pad(Math.floor(all / 60))}:${pad(all % 60)}`; }

// 沒填的用預設值；日期預設今天
export function withDefaults(vars, values = {}, { now = '' } = {}) {
  const out = { ...values };
  for (const v of vars) if (out[v.id] === undefined || out[v.id] === '') out[v.id] = v.type === 'date' ? v.default || now.slice(0, 10) : v.default ?? (v.type === 'list' ? [] : '');
  if (!isDate(out.date)) out.date = now.slice(0, 10);
  return out;
}
// 模板裡用到、但沒有定義的變數（自訂模板直接寫 {{客戶}} 就會變成一個欄位）
const BUILT = new Set(['n', 'item', 'day', 'monday', 'sunday', 'week']);
export function usedVars(body) {
  const out = []; for (const m of String(body).matchAll(/\{\{[#?]?([\w\u4e00-\u9fff]+)[^{}]*\}\}/g)) { const id = ALIAS[m[1]] || m[1]; if (!BUILT.has(id) && !out.includes(id)) out.push(id); } return out;
}
export const varsFor = (body, defined = []) => { const own = parseVars(defined), have = new Set(own.map((v) => v.id)); return [...own, ...usedVars(body).filter((id) => !have.has(id)).map((id) => ({ id, ...(known(id) || { label: id, type: 'text' }) }))]; };

// ---------- 填 ----------
function value(expr, v) {
  const [main, fallback] = expr.split('||'), m = /^\s*([\w\u4e00-\u9fff]+)\s*([+-][\dhm]+)?\s*(?:\|\s*(\w+))?\s*$/.exec(main);
  if (!m) return '{{' + expr + '}}';
  const [, word, step, how] = m, id = ALIAS[word] || word; let x = id === 'monday' ? mondayOf(v.date) : id === 'sunday' ? shiftDay(mondayOf(v.date), 6) : v[id];
  if (Array.isArray(x)) x = x.join('、');
  if (step && isDate(x)) x = shiftDay(x, parseInt(step, 10)); else if (step && /^\d{1,2}:\d{2}$/.test(x)) x = shiftTime(x, step.slice(1)); else if (step && x !== '' && !isNaN(x)) x = +x + +step;
  if (isDate(x)) x = sayDate(x, how);
  return x === undefined || x === null || String(x).trim() === '' ? (fallback || '').trim() : String(x);
}
const put = (line, v) => line.replace(/\{\{([^{}#/?][^{}]*)\}\}/g, (_, e) => value(e, v));
const expand = (lines, v) => loops(lines, (l) => l, v, (l, ctx) => [put(l, ctx)]);
const ZONES = new Set(['cue', 'main', 'sum']);
// 標題裡因為沒填而剩下的「：」「《》」拿掉；內文的留著，那是要人接著寫的地方
export const cleanTitle = (t) => String(t || '').replace(/\s+/g, ' ').replace(/[\s：:・｜|－\-–—,，、]+$/, '').replace(/^[\s：:・｜|－\-–—,，、]+/, '').replace(/《》|「」|（）|\(\)/g, '').trim();
export function readHead(body) {
  const m = /^\s*::[ \t]*([^\n]*)\n?/.exec(body), words = m ? m[1].split(/\s+/).filter(Boolean) : [];
  return { type: words.find((w) => !w.startsWith('#')) || 'block_document', tags: words.filter((w) => w.startsWith('#')).map((w) => w.slice(1)), rest: m ? body.slice(m[0].length) : body };
}
// → { title, type, tags, blocks, info }，可以直接交給 createNote。內建的給 body（Markdown），使用者自己的給 blocks
export function fillTemplate(tpl, values = {}, { now }) {
  const text = tpl.body ?? sourceText(tpl), v = withDefaults(varsFor(text, tpl.vars), values, { now });
  const made = tpl.body != null ? fromBody(tpl.body, v) : { title: cleanTitle(put(tpl.name || '', v)), type: tpl.type || 'block_document', tags: tpl.tags || [], blocks: fillBlocks(tpl.blocks || [], v) };
  return { ...made, title: made.title || [tpl.title, v.date].filter(Boolean).join(' '), tags: made.tags.map((t) => put(t, v)).filter(Boolean), blocks: roomy(made.blocks), info: infoFrom(v) };
}
function fromBody(body, v) {
  const { type, tags, rest } = readHead(body), parts = [{ zone: null, lines: [] }];
  for (const line of expand(rest.split('\n'), v)) { const z = /^%%\s*(\w+)\s*$/.exec(line); if (z && ZONES.has(z[1])) parts.push({ zone: z[1] === 'main' ? null : z[1], lines: [] }); else parts.at(-1).lines.push(line); }
  let title = ''; const blocks = [];
  parts.forEach((p, i) => { const r = mdToBlocks(apart(p.lines).join('\n'), { keepTitle: i > 0 }); if (!i) title = cleanTitle(r.title); blocks.push(...r.blocks.map((b) => (p.zone ? { ...b, zone: p.zone } : b))); });
  return { title, type, tags, blocks };
}
// 空的「1.」「-」接在文字後面會被當成同一段（或變成標題），前面補一行空的
const LIST = /^\s*(?:\d+[.)]|[-*+])(?:\s|$)/, BARE = /^\s*(?:\d+[.)]|[-*+])(?:\s+\[ \])?\s*$/;
const apart = (lines) => lines.flatMap((l, i) => (i && BARE.test(l) && lines[i - 1].trim() && !LIST.test(lines[i - 1]) ? ['', l] : [l]));
// 標題底下什麼都沒有時補一段空的，才有地方可以寫
const roomy = (list) => list.flatMap((b, i) => { const n = list[i + 1]; return b.type === 'heading' && (!n || (n.type === 'heading' && n.level <= b.level) || (n.zone || null) !== (b.zone || null)) ? [b, newBlock('paragraph', b.zone ? { zone: b.zone } : {})] : [b]; });

// ---------- 使用者自己的模板：直接在區塊上填 ----------
const OPEN = /^\s*\{\{([#?])([\w\u4e00-\u9fff]+)(?:=(.*?))?\}\}\s*$/;
const deepText = (x) => (typeof x === 'string' ? x : Array.isArray(x) ? x.map(deepText).join('\n') : x && typeof x === 'object' ? Object.values(x).map(deepText).join('\n') : '');
const sourceText = (tpl) => [tpl.name, ...(tpl.tags || []), deepText(tpl.blocks || [])].join('\n');
const deepPut = (x, v) => (typeof x === 'string' ? put(x, v) : Array.isArray(x) ? x.map((y) => deepPut(y, v)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, k === 'id' || k === 'blobId' || k === 'type' ? y : deepPut(y, v)])) : x);
// 共用的重複與條件：list 裡 textOf(一個) 剛好是 {{#days}} 就把到 {{/days}} 為止的重複放
function loops(list, textOf, v, fill) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const m = OPEN.exec(textOf(list[i])); if (!m) { out.push(...fill(list[i], v)); continue; }
    const close = m[1] === '?' ? '{{/?}}' : `{{/${m[2]}}}`, end = list.findIndex((x, k) => k > i && textOf(x).trim() === close); if (end < 0) continue;
    const inner = list.slice(i + 1, end); i = end;
    for (const ctx of rounds(m[1], m[2], m[3], v)) out.push(...loops(inner, textOf, ctx, fill));
  }
  return out;
}
function rounds(kind, id, want, v) {
  if (kind === '?') return (want === undefined ? String(v[id] ?? '').trim() : String(v[id]) === want) ? [v] : [];
  const items = id === 'week' ? Array.from({ length: 7 }, (_, k) => ({ item: '', day: shiftDay(mondayOf(v.date), k) })) : /^\d+$/.test(v[id]) ? Array.from({ length: Math.min(60, +v[id]) }, () => ({ item: '' })) : listOf(v[id]).map((item) => ({ item }));
  return (items.length ? items : [{ item: '' }]).slice(0, 60).map((x, k) => ({ ...v, n: k + 1, day: x.day || shiftDay(v.date, k), item: x.item }));
}
export const fillBlocks = (blocks, v) => loops(blocks, (b) => (['paragraph', 'bullet', 'checkbox'].includes(b.type) ? b.content || '' : ''), v, (b, ctx) => {
  const rows = b.type === 'table' ? loops(b.rows || [], (r) => (r.slice(1).every((c) => !c) ? r[0] || '' : ''), ctx, (r, c) => [r.map((x) => put(x, c))]) : null;
  return [{ ...deepPut(b, ctx), id: newBlockId(), ...(rows && { rows }) }];
});
// 有專屬欄位的類型（會議的時間與人、課程、書）直接帶進去，不用再填一次
function infoFrom(v) {
  const out = {}; for (const k of ['date', 'start', 'place', 'course', 'teacher', 'book', 'author']) if (v[k]) out[k] = v[k];
  const people = listOf(v.people); if (people.length) out.people = people; return out;
}
// 把一則筆記變成模板：日期換成 {{date}}，勾過的清掉、和待辦的連結拿掉。clear：只留標題與架構，內容清空
export function templateFrom(note, { clear = false, today = '' } = {}) {
  const swap = (s) => (today ? s.split(today).join('{{date}}').split(sayDate(today, 'long')).join('{{date|long}}') : s);
  const BODY = new Set(['paragraph', 'bullet', 'numbered', 'checkbox', 'quote', 'toggle']);
  const tidy = (list = []) => list.map((b) => { const { taskId, eventId, due, ...x } = b; return { ...x, ...(b.type === 'checkbox' && { checked: false }), ...(typeof b.content === 'string' && { content: clear && BODY.has(b.type) ? '' : swap(b.content) }), ...(b.rows && { rows: b.rows.map((r, i) => r.map((c, k) => (clear && i && k ? '' : swap(c)))) }), ...(b.cols && { cols: b.cols.map((c) => ({ ...c, blocks: tidy(c.blocks) })) }) }; });
  // 清空之後連著好幾個一樣的空白，留一個就好
  const thin = (list) => list.filter((b, i) => !(clear && BODY.has(b.type) && !b.content && list[i - 1]?.type === b.type && !list[i - 1].content && list[i - 2]?.type === b.type && !list[i - 2].content));
  return { name: swap(note.title || ''), type: note.type || 'block_document', tags: [...(note.tags || [])], blocks: thin(tidy(note.blocks || [])) };
}
