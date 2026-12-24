// 助手的純邏輯：不碰畫面、不叫模型。現在幾點、有哪些筆記都由外面給，Node 也能跑。
import { plain, eachBlock, wordsIn } from '../data.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { sentences } from '../../../text/seg.mjs';

export const TEXTY = new Set(['paragraph', 'heading', 'bullet', 'numbered', 'checkbox', 'toggle', 'quote', 'callout']);
/** 攤平：分欄裡的也算，順序和畫面一樣 */
export function flat(blocks) { const out = []; eachBlock(blocks, (b) => { if (!b.cols) out.push(b); }); return out; }
/** 每一塊的字接成一篇，並記住每個字是哪一塊的，之後才跳得回去 */
export function joined(blocks) {
  const map = []; let text = '';
  for (const b of flat(blocks)) { const s = wordsIn(b).map(plain).join(' ').trim(); if (!s) continue; map.push({ id: b.id, from: text.length, to: text.length + s.length, block: b }); text += s + '\n'; }
  return { text: text.trimEnd(), map };
}
export const blockAt = (map, at) => (map.find((m) => at >= m.from && at <= m.to) || map.at(-1))?.block || null;
const squash = (s) => plain(s).replace(/[\s，。、！？：；「」『』（）()【】,.!?:;"'—–\-]/g, '').toLowerCase();
/** 模型說「出自這句話」時，找它在哪一塊 */
export function blockOfQuote(blocks, quote) {
  const q = squash(quote || ''); if (q.length < 2) return null;
  let best = null, score = 0;
  for (const b of flat(blocks)) {
    const s = squash(wordsIn(b).join('')); if (!s) continue;
    if (s.includes(q) || (s.length > 5 && q.includes(s))) return b;
    let n = 0; for (let i = 0; i < q.length - 1; i++) if (s.includes(q.slice(i, i + 2))) n++;
    const v = n / (q.length - 1); if (v > score) { score = v; best = b; }
  }
  return score > .45 ? best : null;
}
/** 用標題與清單的層次排出大綱（心智圖吃這個） */
export function outlineOf(title, blocks, max = 120) {
  const out = [title || '這則筆記']; let depth = 0;
  for (const b of flat(blocks)) {
    const s = plain(b.content || '').split('\n')[0].trim(); if (!s || out.length > max) continue;
    if (b.type === 'heading') { depth = Math.max(1, Math.min(4, b.level || 1)); out.push('  '.repeat(depth) + s); }
    else if (['bullet', 'numbered', 'checkbox', 'toggle'].includes(b.type)) out.push('  '.repeat(depth + 1 + (b.indent || 0)) + s);
    else if (b.type === 'paragraph' && s.length <= 28) out.push('  '.repeat(depth + 1) + s);
  }
  return out.join('\n');
}

// 一句話濃縮成標題：「主城的動線：從港口…」取冒號前面，其他取開頭那一小句，太短就多帶一句
function gist(s, max = 22) {
  const t = s.replace(/[。！？!?…]+$/, '').trim(), head = t.match(/^([^：:，,。]{2,14})[：:]\s*\S/)?.[1]; if (head) return head;
  const parts = t.split(/[，,；;]/); let out = parts[0]; if (out.length < 6 && parts[1] && (out + parts[1]).length < max) out += '，' + parts[1]; return out.length > max ? out.slice(0, max - 1) + '…' : out;
}
const ITEM = new Set(['bullet', 'numbered', 'checkbox', 'toggle']);
/** 排成大綱：[{ text, level 0～2, blockId, made? }]。有小標題照小標題的層次；沒有的，每一段濃縮成一行。只有一小段、裡面好幾件事的，一件一行 */
export function outlineRows(blocks, tasks = []) {
  const list = flat(blocks).filter((b) => plain(b.content || '').trim()), heads = list.filter((b) => b.type === 'heading'), base = Math.min(...heads.map((b) => b.level || 1), 6), out = [];
  if (!heads.length && list.length <= 2 && tasks.length > 1) return tasks.map((t) => ({ text: t.title, level: 0, blockId: t.blockId }));
  let depth = 0; const add = (text, level, b, made) => out.push({ text, level: Math.min(2, level), blockId: b.id, ...(made && { made }) });
  for (const b of list) {
    const s = plain(b.content).trim(), line = s.split('\n')[0];
    if (b.type === 'heading') { depth = (b.level || 1) - base; add(line, depth++, b); } else if (ITEM.has(b.type)) { if ((b.indent || 0) < 2) add(gist(line, 28), depth + (b.indent || 0), b); }
    else if (TEXTY.has(b.type)) { const [first, ...rest] = sentences(s); if (!first) continue; add(gist(first), depth, b, !heads.length && s.length > 40); if (!heads.length) for (const x of rest.slice(0, 2)) if (x.trim().length > 6) add(gist(x), depth + 1, b); }
  }
  return out.slice(0, 60);
}
/** 把大綱裡新取的標題放到它管的那一段前面 */
export function headed(blocks, rows) {
  const at = new Map(rows.filter((r) => r.made && r.blockId && r.text.trim()).map((r) => [r.blockId, r])); let prev = null;
  return blocks.flatMap((b) => { const r = at.get(b.id), had = prev?.type === 'heading'; prev = b; return r && !had && b.type !== 'heading' ? [newBlock('heading', { level: 2 + Math.min(1, r.level), content: r.text.trim() }), b] : [b]; });
}

// ---------- 整理 ----------
const ASK = /[?？]\s*$|^(要不要|會不會|是不是|能不能|怎麼|為什麼|誰)/;
/** 離線整理：收掉空行與重複；一長串沒分段的，把要做的事與還沒確定的各自歸到一起。其他順序不動 */
export function tidyBlocks(blocks, tasks = []) {
  const seen = new Set(), kept = blocks.filter((b, i) => {
    if (b.type === 'paragraph' && !b.content?.trim()) return blocks[i + 1] && blocks[i - 1] && blocks[i - 1].type === 'heading';
    const k = TEXTY.has(b.type) && b.type !== 'heading' && squash(b.content || ''); if (!k || k.length < 6) return true; if (seen.has(k)) return false; seen.add(k); return true;
  });
  if (kept.some((b) => b.type === 'heading') || kept.length < 4 || kept.some((b) => b.cols)) return kept;
  const todo = new Set(tasks), rest = [], doing = [], asking = [];
  for (const b of kept) { if (b.type === 'checkbox' || todo.has(b.id)) doing.push(b.type === 'checkbox' ? b : { ...newBlock('checkbox', { content: b.content }), id: b.id }); else if (TEXTY.has(b.type) && ASK.test(plain(b.content || ''))) asking.push(b); else rest.push(b); }
  if (!doing.length && !asking.length) return kept;
  const head = (content) => newBlock('heading', { level: 2, content });
  return [...rest, ...(doing.length ? [head('要做的'), ...doing] : []), ...(asking.length ? [head('還沒確定的'), ...asking] : [])];
}

// ---------- 找最接近的段落 ----------
const grams = (s) => { const t = squash(s), out = []; for (const w of String(s).toLowerCase().match(/[a-z0-9]{2,}/g) || []) out.push(w); for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
const COMMON = new Set(['什麼', '怎麼', '哪些', '這則', '筆記', '裡面', '有沒', '沒有', '可以', '應該', '是不', '不是', '為什', '麼樣', '請問', '告訴', '訴我', '一下', '的是', '是什']);
/** 哪幾段最像在回答這個問題 → [{ block, score }] */
export function passagesFor(question, blocks, top = 4) {
  const q = [...new Set(grams(question))].filter((g) => !COMMON.has(g)); if (!q.length) return [];
  const list = flat(blocks).map((b) => ({ block: b, text: wordsIn(b).map(plain).join(' ') })).filter((x) => x.text.trim()), n = list.length || 1, df = new Map();
  for (const x of list) { x.set = new Set(grams(x.text)); for (const g of q) if (x.set.has(g)) df.set(g, (df.get(g) || 0) + 1); }
  let head = null;
  for (const x of list) { if (x.block.type === 'heading') head = x; x.score = q.reduce((s, g) => s + (x.set.has(g) ? Math.log(1 + n / df.get(g)) : 0) + (head && head !== x && head.set.has(g) ? .35 : 0), 0) / Math.sqrt(4 + x.text.length / 40); }
  const best = list.filter((x) => x.score > 0 && x.block.type !== 'heading').sort((a, b) => b.score - a.score), cut = (best[0]?.score || 0) * .45;
  return best.filter((x) => x.score >= cut).slice(0, top);
}

// ---------- 體檢 ----------
const LEFT = /(待補|待續|未完|TODO|todo|下次再寫|之後補|補上|XXX|OOO|○○)/;
/** 只看這一則就知道的問題。links＝連結是不是還在；alone＝沒有任何連結與標籤 */
export function checkNote(note, blocks, { broken = [], alone = false, now = '' } = {}) {
  const out = [], list = flat(blocks), text = joined(blocks).text, add = (id, tone, title, extra = {}) => out.push({ id, tone, title, ...extra });
  if (!note.title?.trim()) add('title', 'warn', '還沒有標題');
  for (const l of broken) add('link:' + l.text, 'bad', `「${l.text}」找不到`, { blockId: l.blockId, target: l.text });
  const empty = list.filter((b, i) => b.type === 'heading' && b.content?.trim() && (!list.slice(i + 1).length || (list[i + 1].type === 'heading' && list[i + 1].level <= b.level) || (list[i + 1].type === 'paragraph' && !list[i + 1].content?.trim() && (!list[i + 2] || list[i + 2].type === 'heading'))));
  for (const b of empty.slice(0, 4)) add('empty:' + b.id, 'info', `「${plain(b.content)}」底下還沒寫`, { blockId: b.id });
  for (const b of list.filter((x) => TEXTY.has(x.type) && LEFT.test(x.content || '')).slice(0, 4)) add('left:' + b.id, 'info', `有一段標了「${LEFT.exec(b.content)[1]}」`, { blockId: b.id });
  const seen = new Map(); for (const b of list) { const k = TEXTY.has(b.type) && squash(b.content || ''); if (!k || k.length < 14) continue; if (seen.has(k)) add('same:' + b.id, 'warn', '同一段出現兩次', { blockId: b.id, sub: plain(b.content).slice(0, 40) }); else seen.set(k, b); }
  const heads = list.filter((b) => b.type === 'heading').length;
  if (text.length > 1500 && !heads) add('nohead', 'info', `${text.length} 字，沒有任何小標題`);
  if (text.length > 12000 || list.length > 300) add('long', 'info', `太長了（${text.length} 字），拆開比較好找`);
  if (alone && text.length > 30) add('alone', 'info', '沒有連到任何筆記，也沒有標籤');
  const old = list.filter((b) => b.type === 'checkbox' && !b.checked && b.content?.trim()); if (old.length > 2 && now && note.updatedAt && (Date.parse(now) - Date.parse(note.updatedAt)) / 864e5 > 30) add('stale', 'info', `有 ${old.length} 件超過一個月沒動的待辦`, { blockId: old[0].id });
  return out;
}

// ---------- 未完成箱 ----------
const DONE = /[。！？!?…」』）)~～．.]$/;
/** 這則為什麼像寫到一半 → { why, blockId, score } 或 null。寫不到三天的不算，還在寫 */
export function halfDone(note, now) {
  if (note.archived || note.sealed || note.finished || note.daily) return null;
  const days = (Date.parse(now) - Date.parse(note.updatedAt || now)) / 864e5; if (days < 3) return null;
  const list = flat(note.blocks), text = joined(note.blocks).text;
  const mark = list.find((b) => TEXTY.has(b.type) && LEFT.test(b.content || '')); if (mark) return { why: `有一段標了「${LEFT.exec(mark.content)[1]}」`, blockId: mark.id, score: 5 };
  if (!text) return note.title?.trim() ? { why: '只有標題', blockId: null, score: 4 } : null;
  const empty = checkNote({ ...note, title: 'x' }, note.blocks).filter((x) => x.id.startsWith('empty:')); if (empty.length) return { why: empty.length > 1 ? `${empty.length} 個小標題底下是空的` : empty[0].title, blockId: empty[0].blockId, score: 3 + Math.min(2, empty.length / 3) };
  const box = list.filter((b) => b.type === 'checkbox' && b.content?.trim()), left = box.filter((b) => !b.checked); if (box.length > 2 && left.length && left.length < box.length) return { why: `${box.length} 件做了 ${box.length - left.length} 件`, blockId: left[0].id, score: 2 };
  const last = [...list].reverse().find((b) => b.content?.trim()); if (last?.type === 'paragraph' && plain(last.content).length > 12 && /[，、：,:]$/.test(plain(last.content)) && !DONE.test(plain(last.content))) return { why: '最後一句沒寫完', blockId: last.id, score: 3 };
  if (text.length < 24 && !note.tags?.length && list.length < 3 && !list.some((b) => !TEXTY.has(b.type))) return { why: '只寫了一句', blockId: list[0]?.id, score: 1 };
  return null;
}

// ---------- 靈感碰撞 ----------
/** 挑兩則不相關的：資料夾、標籤、類型越不一樣越好。random 由外面給，才測得到 */
export function pickPair(notes, random) {
  const ok = notes.filter((n) => !n.sealed && !n.archived && !n.daily && (n.title?.trim() || n.excerpt?.length > 12) && (n.excerpt || '').length + (n.title || '').length > 8); if (ok.length < 2) return null;
  const a = ok[Math.floor(random() * ok.length)], far = (n) => (n.folderId !== a.folderId ? 2 : 0) + (n.type !== a.type ? 1 : 0) + ((n.tags || []).some((t) => (a.tags || []).includes(t)) ? -3 : 1) + ((n.links || []).some((l) => l.to === a.id) || (a.links || []).some((l) => l.to === n.id) ? -5 : 0);
  const rest = ok.filter((n) => n !== a).map((n) => ({ n, v: far(n) + random() * 2 })).sort((x, y) => y.v - x.v);
  return [a, rest[0].n];
}
const Q = [
  (a, b, x, y) => `「${x}」如果用${y ? `「${y}」` : `「${b}」`}的方式做，會變成什麼樣子？`,
  (a, b, x, y) => `兩邊都遇過的麻煩是什麼？「${a}」是怎麼解決的，「${b}」能不能照用？`,
  (a, b, x, y) => `只能留一句話，把「${x}」和「${y || b}」講在一起，會怎麼說？`,
  (a, b, x, y) => `如果「${a}」是「${b}」裡的一個角色或工具，它會負責什麼？`,
  (a, b, x, y) => `「${y || b}」最不像「${x}」的地方，反過來用在「${a}」會怎麼樣？`,
  (a, b, x, y) => `誰會同時需要「${a}」和「${b}」？他最想先看到什麼？`
];
export function sparkQuestions([a, b], [wa, wb], random) {
  const pool = [...Q].sort(() => random() - .5).slice(0, 3), short = (s) => ([...s].length > 14 ? [...s].slice(0, 14).join('') + '…' : s);
  return pool.map((f, i) => f(short(a), short(b), wa[i % (wa.length || 1)] || short(a), wb[i % (wb.length || 1)] || ''));
}

// ---------- 記憶碎片 ----------
/** 過去的今天：前幾年同一天、上個月同一天、整一百天前 */
export function pastDays(date) {
  const [y, m, d] = date.split('-').map(Number), pad = (n) => String(n).padStart(2, '0'), ok = (yy, mm) => d <= new Date(Date.UTC(yy, mm, 0)).getUTCDate(), out = [];
  if (ok(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1)) out.push({ date: `${m === 1 ? y - 1 : y}-${pad(m === 1 ? 12 : m - 1)}-${pad(d)}`, label: '上個月的今天' });
  const t = new Date(Date.UTC(y, m - 1, d)); t.setUTCDate(t.getUTCDate() - 100); out.push({ date: t.toISOString().slice(0, 10), label: '一百天前' });
  for (let i = 1; i <= 10; i++) if (ok(y - i, m)) out.push({ date: `${y - i}-${pad(m)}-${pad(d)}`, label: i === 1 ? '一年前的今天' : `${['', '', '兩', '三', '四', '五', '六', '七', '八', '九', '十'][i]}年前的今天` });
  return out;
}
