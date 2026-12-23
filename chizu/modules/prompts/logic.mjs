// 提示詞庫的資料邏輯：空格、分類、匯入匯出、存檔與版本。
//   prompt = { title, desc, body, cat 分類代號, tags:[], fav, neg 不要出現的（圖像、影片）, params 參數, covers:[圖片], persona 送給哪位助手, from 從哪裡匯入, uses, usedAt }
//   空格寫成 {{主題}}；{{語氣|輕鬆、正式}} 會變成可以選的，{{字數|300}} 會先填 300；{{今天}} 這類由 App 自動換好。
import { foldText, wordsOf } from '../../core/find.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, nowISO } from '../../core/time.mjs';
import { snapshot, versionsOf } from '../../core/versions.mjs';
import { AUTO_VARS } from '../../ai/personas.mjs';

const CATS = [['write', '寫作', 'pencil-line'], ['tidy', '整理', 'list-checks'], ['learn', '學習', 'graduation-cap'], ['code', '程式', 'code-xml'], ['image', '圖像', 'image'], ['video', '影片', 'clapperboard'], ['model', '模型設定', 'brain'], ['other', '其他', 'shapes']].map(([id, name, icon]) => ({ id, name, icon }));
export const cats = () => [...CATS.slice(0, -1), ...settings.get('prompts.cats', []), CATS.at(-1)];
export const catOf = (id) => cats().find((c) => c.id === id) || CATS.at(-1);
export function addCat(name) { const own = settings.peek('prompts.cats', []), old = cats().find((c) => c.name === name); if (old) return old.id; const id = 'c' + Date.now().toString(36); settings.set('prompts.cats', [...own, { id, name: name.slice(0, 12), icon: 'folder' }]); return id; }
/** 畫圖、做影片的提示詞多半要貼到別的地方用，有「不要出現的」和參數 */
export const isMedia = (p) => p.cat === 'image' || p.cat === 'video';

// ---------- 空格 ----------
const HOLE = /\{\{\s*([^{}|]+?)\s*(?:\|\s*([^{}]*?)\s*)?\}\}/g, LONG = /內容|文字|文章|原文|全文|逐字稿|程式碼|資料|筆記|對話|草稿|段落|信件|text|content|code|article/i;
const autoOf = (name) => AUTO_VARS.find((a) => a.name === name);
/** 這份提示詞有哪些空格 → [{ name, options, value 預設, long }]，同名的只列一次 */
export function holes(...texts) {
  const out = new Map(); for (const m of texts.join('\n').matchAll(HOLE)) { const name = m[1].trim(); if (autoOf(name)) continue; const l = m[2] ? m[2].split(/[、,，]/).map((x) => x.trim()).filter(Boolean) : [], old = out.get(name); if (!old || (!old.options.length && !old.value && l.length)) out.set(name, { name, options: l.length > 1 ? l : [], value: l.length === 1 ? l[0] : l[0] || '', long: LONG.test(name) }); }
  return [...out.values()];
}
/** 填好的文字。blank 決定沒填的怎麼寫：預設原樣留著 {{名稱}} */
export const fill = (text, values = {}, blank = (name) => `{{${name}}}`) => String(text || '').replace(HOLE, (all, n) => { const name = n.trim(), auto = autoOf(name), v = values[name]; return auto ? auto.value() : v !== undefined && v !== '' ? v : holes(all)[0]?.value || blank(name); });
/** 給畫面用：切成一段一段，空格另外標出來 */
export function pieces(text, values = {}) {
  const out = []; let at = 0; const defs = Object.fromEntries(holes(text).map((h) => [h.name, h]));
  for (const m of String(text || '').matchAll(HOLE)) { if (m.index > at) out.push({ text: text.slice(at, m.index) }); const name = m[1].trim(), auto = autoOf(name), v = auto ? auto.value() : values[name] || defs[name]?.value; out.push({ name, text: v || name, done: !!v, auto: !!auto }); at = m.index + m[0].length; }
  if (at < (text || '').length) out.push({ text: text.slice(at) }); return out;
}
/** 要送出去的完整文字：圖像類把參數和「不要出現的」一起附上 */
export const finalText = (p, values, blank) => [fill(p.body, values, blank), isMedia(p) && p.neg && `不要出現：${fill(p.neg, values, blank)}`, isMedia(p) && p.params && fill(p.params, values, blank)].filter(Boolean).join('\n\n');

// 別人的提示詞常用 [主題]、{topic}、<name> 留空格，找出來讓人決定要不要換成我們的寫法
const LOOSE = [/\[([^\][\n(){}]{1,24})\](?!\()/g, /(^|[^{])\{([^{}\n:"']{1,24})\}(?!\})/g, /<([A-Za-z\u4e00-\u9fff][^<>\n/="]{0,23})>/g];
export const looseHoles = (text) => [...new Set(LOOSE.flatMap((re, i) => [...String(text).matchAll(re)].map((m) => (i === 1 ? m[2] : m[1]).trim())))].filter((n) => n && !/^[\d\s.x]+$/i.test(n) && !/^(x| |!|br|b|i|p|div|span|html)$/i.test(n)).slice(0, 20);
export const tighten = (text) => { const ok = new Set(looseHoles(text)), put = (n, raw) => (ok.has(n.trim()) ? `{{${n.trim()}}}` : raw); return String(text).replace(LOOSE[0], (m, n) => put(n, m)).replace(LOOSE[1], (m, a, n) => a + put(n, m.slice(a.length))).replace(LOOSE[2], (m, n) => put(n, m)); };

// ---------- 存檔與版本 ----------
export const FIELDS = ['title', 'desc', 'body', 'cat', 'tags', 'neg', 'params', 'persona', 'from'];
const WATCH = ['body', 'neg', 'params'];                                                 // 這幾樣改了才算新的一版
export const titleFrom = (body) => { const l = String(body).split('\n').map((x) => x.replace(/^[#>*\s-]+/, '').trim()).find(Boolean) || ''; return fill(l, {}, (n) => n).slice(0, 24) || '新的提示詞'; };
export function createPrompt(data, label) { const d = Object.fromEntries(FIELDS.filter((k) => data[k] !== undefined).map((k) => [k, data[k]])); return store.create('prompt', { cat: 'other', tags: [], ...d, title: (d.title || '').trim() || titleFrom(d.body) }, { label: label || `新增提示詞「${d.title || titleFrom(d.body)}」` }); }
/** 存一版：第一次改之前先把最初的樣子留下來。note 是這次改了什麼 */
export async function savePrompt(id, patch, note = '') {
  const o = store.peek(id); if (!o) throw new Error('找不到這份提示詞'); const changed = WATCH.some((k) => patch[k] !== undefined && (patch[k] || '') !== (o[k] || ''));
  if (changed && !(await versionsOf(id)).length) await snapshot(id, '一開始', { force: true });
  store.update(id, patch, { label: `修改「${patch.title || o.title}」` }); if (changed) await snapshot(id, '修改', { force: true, label: note.trim() }); return store.peek(id);
}
export const used = (id) => { const o = store.peek(id); if (o) store.update(id, { uses: (o.uses || 0) + 1, usedAt: nowISO() }, { undo: false }); };

// ---------- 找 ----------
export const byRecent = (a, b) => ((b.usedAt || b.updatedAt || '') > (a.usedAt || a.updatedAt || '') ? 1 : -1);
export function search(q, { cat, limit = 50 } = {}) {
  const t = wordsOf(q);
  return store.all('prompt').filter((p) => !cat || (cat === 'fav' ? p.fav : p.cat === cat)).map((p) => { const head = foldText([p.title, catOf(p.cat).name, ...(p.tags || [])].join(' ')), all = head + ' ' + foldText([p.desc, p.body].join(' ')); return { p, n: t.every((w) => all.includes(w)) ? 1 + t.filter((w) => head.includes(w)).length : 0 }; }).filter((x) => x.n).sort((a, b) => b.n - a.n || byRecent(a.p, b.p)).slice(0, limit).map((x) => x.p);
}
export const findPrompt = (key) => { const o = store.peek(key); if (o?.kind === 'prompt' && !o.deletedAt) return o; const t = String(key || '').replace(/[「」『』"]/g, '').trim(), k = foldText(t); return store.all('prompt').find((p) => foldText(p.title) === k) || search(t)[0] || null; };

// ---------- 匯入 ----------
const guess = (text) => (/--ar|--v \d|cinematic|photorealistic|8k|bokeh|構圖|畫面|插畫|海報/i.test(text) ? 'image' : /運鏡|鏡頭|分鏡|shot|camera pan|video/i.test(text) ? 'video' : /```|function|程式|程式碼|bug|SQL|regex/i.test(text) ? 'code' : /^(你是|You are|Act as|扮演)/im.test(text) ? 'model' : 'other');
const one = (d) => { const body = String(d.body ?? d.prompt ?? d.content ?? d.text ?? d.template ?? '').trim(); if (!body) return null; const cat = cats().find((c) => c.id === d.cat || c.name === (d.category || d.cat || d.分類)); return { title: String(d.title ?? d.name ?? d.act ?? d.標題 ?? titleFrom(body)).trim().slice(0, 80), body: body.slice(0, 60000), desc: String(d.desc ?? d.description ?? d.說明 ?? '').slice(0, 300), cat: cat?.id || guess(body), tags: [].concat(d.tags || []).map(String).slice(0, 10), neg: String(d.neg ?? d.negative ?? d.negative_prompt ?? '').slice(0, 4000), params: String(d.params ?? '').slice(0, 1000) }; };
function csv(text) { const rows = [[]]; let cell = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c; } rows.at(-1).push(cell); return rows.filter((r) => r.some((x) => x.trim())); }
const front = (text) => { const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text.trim()); if (!m) return null; const d = { body: m[2] }; for (const l of m[1].split('\n')) { const k = /^([^:：]+)[:：]\s*(.*)$/.exec(l); if (k) d[k[1].trim()] = /^\[.*\]$/.test(k[2]) ? k[2].slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean) : k[2].trim().replace(/^["']|["']$/g, ''); } return d; };
/** 一段文字 → 一份或很多份提示詞。看得懂 JSON、CSV（有標題列）、Markdown（一個標題一份），其餘整段當一份 */
export function parsePrompts(text, name = '') {
  const t = String(text || '').replace(/^\uFEFF/, '').trim(); if (!t) return [];
  if (/^[[{]/.test(t)) { try { const j = JSON.parse(t), list = Array.isArray(j) ? j : j.prompts || j.items || (Object.values(j).every((v) => typeof v === 'string') && !j.prompt && !j.body && !j.content ? Object.entries(j).map(([title, body]) => ({ title, body })) : [j]); const out = list.map((x) => one(typeof x === 'string' ? { body: x } : x || {})).filter(Boolean); if (out.length) return out.slice(0, 2000); } catch { /* 不是 JSON，當成文字 */ } }
  const f = front(t); if (f) { const p = one({ title: name || undefined, ...f }); return p ? [p] : []; }
  if (/\.csv$/i.test(name) || /^"?(act|title|name|標題)"?\s*,/i.test(t)) { const [head, ...rows] = csv(t), keys = head.map((h) => h.trim().toLowerCase()); if (rows.length && keys.some((k) => ['prompt', 'body', 'content', '提示詞', '內容'].includes(k))) return rows.map((r) => one(Object.fromEntries(keys.map((k, i) => [{ 提示詞: 'body', 內容: 'body' }[k] || k, r[i]])))).filter(Boolean).slice(0, 2000); }
  const parts = t.split(/\n(?=#{1,3} \S)/); if (parts.length > 1 && parts.filter((p) => /^#{1,3} /.test(p)).length > 1) return parts.map((p) => { const m = /^#{1,3} (.+)\n([\s\S]*)$/.exec(p.trim()); return m ? one({ title: m[1], body: m[2].replace(/^```\w*\n([\s\S]*?)\n```\s*$/, '$1') }) : null; }).filter(Boolean).slice(0, 2000);
  const p = one({ title: name.replace(/\.[^.]+$/, '') || undefined, body: t }); return p ? [p] : [];
}
export const toMarkdown = (p) => ['---', `title: ${p.title}`, p.desc && `desc: ${p.desc.replace(/\n/g, ' ')}`, `category: ${catOf(p.cat).name}`, p.tags?.length && `tags: [${p.tags.join(', ')}]`, p.neg && `neg: ${p.neg.replace(/\n/g, ' ')}`, p.params && `params: ${p.params.replace(/\n/g, ' ')}`, '---', '', p.body, ''].filter((x) => typeof x === 'string').join('\n');
export const toJSON = (list) => JSON.stringify({ chizu: 'prompts', version: 1, at: today(), prompts: list.map((p) => ({ title: p.title, desc: p.desc || '', category: catOf(p.cat).name, tags: p.tags || [], body: p.body, ...(p.neg ? { neg: p.neg } : {}), ...(p.params ? { params: p.params } : {}) })) }, null, 2);
