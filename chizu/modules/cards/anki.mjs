// 讀 Anki 的牌組檔（.apkg、.colpkg，或直接從 Anki 資料夾拿出來的 collection.anki2）。純函式：不碰畫面與儲存。
//   readAnki(bytes) → { decks:[{ key, path:[…], n }], cards:[{ deck, group, 內容…, tags, srs, due, log }], media:{ need:[檔名], missing:[檔名], get([檔名]) → { 檔名: bytes } }, warnings:[] }
// 排程照搬：下次日期、間隔、忘記次數、暫停、複習紀錄；Anki 原本用 SM-2 的，換算成這裡用的 FSRS。
import { unzip, listZip, ZipError } from '../../fmt/zip.mjs';
import { decodeEntities } from '../../fmt/entities.mjs';
import { DEFAULT_W } from '../../text/srs.mjs';
import { openSqlite, isSqlite, SqliteError } from './sqlite.mjs';
import { cardsOf } from './model.mjs';

export class AnkiError extends Error { constructor(m) { super(m); this.name = 'AnkiError'; } }
const NEWER = '這是新版 Anki 的壓縮格式，這裡讀不了。請在 Anki 匯出時勾選「支援舊版 Anki（較慢／檔案較大）」，再把新的檔案拿來。';
const SEP = '\u001f';

export function readAnki(bytes, { now, off = 480 } = {}) {
  let files = null, raw = bytes;
  if (!isSqlite(bytes)) {
    try { files = listZip(bytes).map((e) => e.name); } catch (e) { throw new AnkiError(e instanceof ZipError ? '這個檔案打不開：不是 Anki 匯出的 .apkg 或 .colpkg，或是下載到一半。' : e.message); }
    const main = files.includes('collection.anki21') ? 'collection.anki21' : !files.includes('collection.anki21b') && files.includes('collection.anki2') ? 'collection.anki2' : null;
    if (!main) throw new AnkiError(files.includes('collection.anki21b') ? NEWER : '檔案裡找不到 Anki 的牌組資料。');
    raw = unzip(bytes, { filter: (n) => n.name === main })[main];
  }
  let db; try { db = openSqlite(raw); } catch (e) { throw new AnkiError(e instanceof SqliteError ? 'Anki 的牌組資料讀不出來：' + e.message : e.message); }
  if (!db.has('notes') || !db.has('cards') || !db.has('col')) throw new AnkiError('這個檔案裡沒有 Anki 的卡片。');
  const col = [...db.rows('col')][0] || {}, decks = decksOf(db, col), models = modelsOf(db, col), notes = new Map(), logs = new Map(), warnings = [], out = [], used = new Map(), need = new Set();
  for (const n of db.rows('notes')) notes.set(n.id, { id: n.id, mid: n.mid, tags: String(n.tags || '').trim().split(/\s+/).filter(Boolean).map((t) => t.replace(/_/g, ' ').replace(/::/g, '/')), flds: String(n.flds ?? '').split(SEP) });
  if (db.has('revlog')) for (const r of db.rows('revlog')) if (r.ease >= 1 && r.ease <= 4) (logs.get(r.cid) || logs.set(r.cid, []).get(r.cid)).push(r);
  const byNote = new Map(); for (const c of db.rows('cards')) (byNote.get(c.nid) || byNote.set(c.nid, []).get(c.nid)).push(c);
  let lost = 0;
  for (const [nid, list] of byNote) {
    const note = notes.get(nid), model = note && models.get(note.mid); if (!note || !model) { lost += list.length; continue; }
    list.sort((a, b) => a.ord - b.ord); const made = contentOf(note, model, list, decks), group = made.length > 1 ? 'anki' + nid : null;
    for (const { c, ...content } of made) {
      const did = c.odid || c.did, deck = decks.get(did) || ['匯入的卡片'], key = deck.join('::'); used.set(key, { key, path: deck, n: (used.get(key)?.n || 0) + 1 });
      for (const v of [content.front, content.back, content.extra, content.text]) for (const m of String(v || '').matchAll(/!\[[^\]]*\]\(<?([^)>]+)>?\)|\[sound:([^\]]+)\]/g)) need.add(m[1] || m[2]); if (content.image) need.add(content.image);
      out.push({ deck: key, group, ...content, tags: note.tags, ...scheduleOf(c, col, logs.get(c.id) || [], { now, off }), order: c.type === 0 ? c.due : 0 });
    }
  }
  if (lost) warnings.push(`有 ${lost} 張卡片找不到內容，沒有放進來。`);
  if (!out.length) throw new AnkiError(notes.size === 1 && [...notes.values()][0].flds.join('').includes('Anki') && files ? NEWER : '這個檔案裡沒有卡片。');
  const media = mediaOf(bytes, files, need); if (media.missing.length) warnings.push(`有 ${media.missing.length} 個圖片或聲音不在檔案裡，會顯示成檔名。`);
  return { decks: [...used.values()].sort((a, b) => a.key.localeCompare(b.key, 'zh-Hant', { numeric: true })), cards: out, media, warnings };
}

// ---------- 牌組與卡片格式：舊版寫在 col 的 JSON，新版拆成好幾張表 ----------
const json = (s) => { try { const v = JSON.parse(s || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const path = (name) => String(name).split(/::|\u001f/).map((x) => x.trim()).filter(Boolean);
function decksOf(db, col) {
  const map = new Map(); for (const [id, d] of Object.entries(json(col.decks))) map.set(+id, path(d.name)); if (!map.size && db.has('decks')) for (const d of db.rows('decks')) map.set(d.id, path(d.name));
  for (const [id, p] of map) if (/^(?:Default|預設|默认|系統預設)$/.test(p[0]) && p.length === 1) map.set(id, ['匯入的卡片']); return map;
}
function modelsOf(db, col) {
  const map = new Map(); for (const [id, m] of Object.entries(json(col.models))) map.set(+id, { name: m.name || '', cloze: m.type === 1, fields: (m.flds || []).slice().sort((a, b) => a.ord - b.ord).map((f) => f.name), tmpls: (m.tmpls || []).slice().sort((a, b) => a.ord - b.ord).map((t) => ({ q: t.qfmt || '', a: t.afmt || '' })) });
  if (map.size || !db.has('notetypes')) return map;
  for (const t of db.rows('notetypes')) map.set(t.id, { name: t.name, cloze: proto(t.config)[1]?.[0] === 1, fields: [], tmpls: [] });
  for (const f of db.has('fields') ? db.rows('fields') : []) { const m = map.get(f.ntid); if (m) m.fields[f.ord] = f.name; }
  for (const t of db.has('templates') ? db.rows('templates') : []) { const m = map.get(t.ntid), p = proto(t.config), s = (b) => (b instanceof Uint8Array ? new TextDecoder().decode(b) : ''); if (m) m.tmpls[t.ord] = { q: s(p[1]?.[0]), a: s(p[2]?.[0]) }; }
  return map;
}
// 新版把設定存成 protobuf；只需要拿出第幾格是什麼
export function proto(b) { const out = {}; if (!(b instanceof Uint8Array)) return out; let i = 0; const n = () => { let v = 0, k = 1; for (;;) { const x = b[i++]; if (x === undefined) return v; v += (x & 127) * k; if (x < 128) return v; k *= 128; } }; while (i < b.length) { const tag = n(), f = Math.floor(tag / 8), w = tag % 8; let v; if (w === 0) v = n(); else if (w === 2) { const len = n(); v = b.subarray(i, i += len); } else if (w === 5) { v = b.subarray(i, i += 4); } else if (w === 1) { v = b.subarray(i, i += 8); } else return out; (out[f] ||= []).push(v); } return out; }

// ---------- 內容 ----------
function contentOf(note, model, list, decks) {
  const f = {}; model.fields.forEach((name, i) => { f[name] = note.flds[i] ?? ''; }); const tags = note.tags.join(' ');
  if (model.cloze) return clozeCards(note, model, f, list);
  const made = list.map((c) => { const t = model.tmpls[c.ord] || model.tmpls[0] || { q: '{{' + model.fields[0] + '}}', a: '{{' + (model.fields[1] || model.fields[0]) + '}}' }, env = { f, tags, deck: (decks.get(c.did) || []).join('::'), type: model.name }, typed = /\{\{type:(?:[a-z]+:)*([^}]+)\}\}/i.exec(t.q); const front = fill(t.q.replace(/\{\{type:[^}]+\}\}/gi, ''), env), split = t.a.split(/<hr[^>]*id\s*=\s*["']?answer["']?[^>]*>/i), a = split.length > 1 ? split.slice(1).join('<hr>') : t.a, back = fill(a.replace(/\{\{FrontSide\}\}/gi, ''), env); return { c, typed: typed && plain(f[typed[1].trim()] || ''), front: htmlToMd(front), back: htmlToMd(back) }; });
  if (made.length === 2 && made[0].front === made[1].back && made[0].back === made[1].front) return made.map(({ c, front, back }, i) => ({ c, type: 'both', ord: i, front, back }));
  return made.map(({ c, typed, front, back }) => (typed ? { c, type: 'type', ord: c.ord, front, back: typed, extra: back === typed ? '' : back } : { c, type: 'basic', ord: c.ord, front: front || back, back }));
}
function clozeCards(note, model, f, list) {
  const t = model.tmpls[0] || { q: '', a: '' }, name = (/\{\{(?:[a-z-]+:)*cloze:(?:[a-z-]+:)*([^}]+)\}\}/i.exec(t.q)?.[1] || model.fields[0] || '').trim(), src = f[name] || '';
  if (/image-occlusion:/.test(src)) return maskCards(f, src, list);
  const text = htmlToMd(src), extra = htmlToMd(fill(t.a.replace(/\{\{(?:[a-z-]+:)*cloze:[^}]+\}\}|\{\{FrontSide\}\}/gi, ''), { f, tags: '', deck: '', type: model.name })), all = new Map(cardsOf({ type: 'cloze', text, extra }).map((x) => [x.ord, x]));
  return list.map((c) => ({ c, ...(all.get(c.ord + 1) || { type: 'basic', ord: c.ord + 1, front: text, back: extra }) }));
}
// Anki 內建的圖片遮罩：{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1}}
function maskCards(f, src, list) {
  const image = /<img[^>]+src\s*=\s*["']?([^"'>\s]+)/i.exec(Object.values(f).join(' '))?.[1], masks = [];
  for (const m of src.matchAll(/\{\{c(\d+)::image-occlusion:(\w+):([^}]*)\}\}/g)) {
    const p = Object.fromEntries(m[3].split(':').map((x) => x.split('=')).filter((x) => x.length === 2)), num = (k) => Math.max(0, Math.min(1, +p[k] || 0)); let box = { x: num('left'), y: num('top'), w: num('width'), h: num('height') };
    if (m[2] === 'ellipse') box = { x: num('left'), y: num('top'), w: Math.min(1, 2 * num('rx')), h: Math.min(1, 2 * num('ry')) };
    if (m[2] === 'polygon' && p.points) { const l = p.points.trim().split(/\s+/).map((x) => x.split(',').map(Number)), xs = l.map((x) => x[0]), ys = l.map((x) => x[1]); box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; }
    if (box.w > 0 && box.h > 0) masks.push({ id: 'm' + m[1] + (masks.some((k) => k.id === 'm' + m[1]) ? '_' + masks.length : ''), n: +m[1], label: '', ...box });
  }
  const front = htmlToMd(f.Header || f['標題'] || ''), extra = htmlToMd(f['Back Extra'] || ''); if (!image || !masks.length) return list.map((c) => ({ c, type: 'basic', ord: c.ord, front: front || '圖片', back: extra || '（這張圖片的遮罩讀不出來）' }));
  const all = cardsOf({ type: 'mask', image: decodeURIComponent(image), masks, front, extra, hideAll: true }); return list.map((c) => ({ c, ...(all.find((x) => masks.find((m) => m.id === x.ord)?.n === c.ord + 1) || all[0]) }));
}
// 卡片範本：{{欄位}}、{{#欄位}}有填才顯示{{/欄位}}、{{^欄位}}沒填才顯示{{/欄位}}
export function fill(tpl, { f, tags = '', deck = '', type = '' }) {
  const has = (k) => !!plain(f[k.trim()] ?? '') || /<img|\[sound:/i.test(f[k.trim()] ?? ''); let s = String(tpl || ''), old;
  do { old = s; s = s.replace(/\{\{([#^])([^{}]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/g, (_, k, name, body) => ((k === '#') === has(name) ? body : '')); } while (s !== old);
  return s.replace(/\{\{([^{}]+)\}\}/g, (_, key) => { const parts = key.trim().split(':'), name = parts.pop().trim(), kinds = parts.map((x) => x.trim().toLowerCase()); if (!kinds.length) { if (/^FrontSide$/i.test(name)) return ''; if (name === 'Tags') return tags; if (name === 'Deck') return deck; if (name === 'Subdeck') return deck.split('::').pop(); if (name === 'Type') return type; if (name === 'Card' || name === 'CardFlag') return ''; } const v = f[name] ?? ''; if (kinds.includes('text')) return plain(v); if (kinds.includes('kanji')) return v.replace(/ ?([^ >]+?)\[[^\]]+\]/g, '$1'); if (kinds.includes('kana')) return v.replace(/ ?([^ >]+?)\[([^\]]+)\]/g, '$2'); if (kinds.some((k) => k === 'tts' || k.startsWith('tts '))) return ''; return v; });
}
export const plain = (h) => decodeEntities(String(h || '').replace(/<(?:br|\/div|\/p|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
// Anki 欄位的 HTML → 這裡用的 Markdown。只留得下來的：粗斜體、清單、圖片、聲音、公式、注音假名
export function htmlToMd(h) {
  let s = String(h || '').replace(/<(style|script|title)[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n?|\n/g, ' ');
  const keep = [], hold = (x) => `\u0002${keep.push(x) - 1}\u0003`;                 // 公式與圖片先收起來，才不會被下面的規則改到
  s = s.replace(/<anki-mathjax([^>]*)>([\s\S]*?)<\/anki-mathjax>/gi, (_, a, x) => hold(/block/i.test(a) ? `\n$$${plain(x)}$$\n` : `$${plain(x)}$`)).replace(/\\\((.+?)\\\)|\[\$\](.+?)\[\/\$\]|\[latex\](.+?)\[\/latex\]/gi, (_, a, b, c) => hold(`$${plain(a || b || c).replace(/^\$+|\$+$/g, '')}$`)).replace(/\\\[(.+?)\\\]|\[\$\$\](.+?)\[\/\$\$\]/g, (_, a, b) => hold(`\n$$${plain(a || b)}$$\n`));
  s = s.replace(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi, (_, a, b, c) => { let n = decodeEntities(a ?? b ?? c); try { n = decodeURIComponent(n); } catch { /* 檔名本來就有 % */ } return hold(`![](${/[\s()]/.test(n) ? `<${n}>` : n})`); });
  s = s.replace(/<ruby[^>]*>([\s\S]*?)<\/ruby>/gi, (_, x) => { const rt = plain(x.match(/<rt[^>]*>([\s\S]*?)<\/rt>/i)?.[1] || ''), rb = plain(x.replace(/<rt[^>]*>[\s\S]*?<\/rt>|<rp[^>]*>[\s\S]*?<\/rp>/gi, '')); return rt ? `${rb}[${rt}]` : rb; });
  const wrap = (re, a, b = a) => { s = s.replace(re, (_, x) => { const t = x.replace(/^(\s|<br\s*\/?>|&nbsp;)+|(\s|<br\s*\/?>|&nbsp;)+$/gi, ''); return t ? a + t + b : x; }); };
  s = s.replace(/\*(?=\S)/g, (x, i, all) => (all.split('*').length > 2 ? '\\*' : x)); wrap(/<(?:b|strong)(?:\s[^>]*)?>([\s\S]*?)<\/(?:b|strong)>/gi, '**'); wrap(/<(?:i|em)(?:\s[^>]*)?>([\s\S]*?)<\/(?:i|em)>/gi, '*'); wrap(/<u(?:\s[^>]*)?>([\s\S]*?)<\/u>/gi, '[', ']{u}');
  s = s.replace(/<a\b[^>]*?href\s*=\s*["']?([^"'>\s]+)["']?[^>]*>([\s\S]*?)<\/a>/gi, (_, u, t) => (/^https?:/i.test(u) ? hold(`[${plain(t) || u}](${u})`) : t)).replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(?:td|th)>\s*<(?:td|th)[^>]*>/gi, '｜').replace(/<hr[^>]*>/gi, '\n\n---\n\n').replace(/<(?:br|\/?(?:div|p|tr|ul|ol|table|h[1-6]|blockquote))\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '');
  s = decodeEntities(s).replace(/\u00a0/g, ' '); for (let i = 0; i < 2; i++) s = s.replace(/\u0002(\d+)\u0003/g, (_, n) => keep[+n]);
  return s.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- 排程 ----------
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), p2 = (n) => String(n).padStart(2, '0');
const iso = (sec, off) => `${new Date((sec + off * 60) * 1000).toISOString().slice(0, 19)}${off < 0 ? '-' : '+'}${p2(Math.floor(Math.abs(off) / 60))}:${p2(Math.abs(off) % 60)}`;
// SM-2 的「間隔＋容易度」換成 FSRS 的「穩定度＋難度」：間隔就是還記得九成的天數，難度由容易度反推
export function fromSm2(days, factor) { const w = DEFAULT_W, s = clamp(days, 0.1, 36500), ease = clamp((factor || 2500) / 1000, 1.3, 5); return { stability: s, difficulty: clamp(11 - (ease - 1) / (Math.exp(w[8]) * s ** -w[9] * (Math.exp(0.1 * w[10]) - 1)), 1, 10) }; }
export function scheduleOf(c, col, logs, { now, off }) {
  logs = logs.slice().sort((a, b) => a.id - b.id); const crt = col.crt || 0, state = ['new', 'learning', 'review', 'relearning'][c.type] || 'new', dueNo = c.odid ? c.odue || c.due : c.due, days = c.ivl > 0 ? c.ivl : 0, last = logs.at(-1);
  const log = logs.map((r) => [Math.round(r.id / 1000), r.ease, r.ivl > 0 ? r.ivl : 0, r.type === 0 ? (r === logs[0] ? 0 : 1) : r.type === 2 ? 3 : 2, Math.min(r.time || 0, 120000)]);
  const paused = c.queue === -1 ? { suspended: true } : {}; if (state === 'new') return { srs: paused.suspended ? paused : null, due: null, log };
  const mem = json(c.data), known = mem.s > 0 && mem.d > 0, lastSec = last ? last.id / 1000 : c.mod || 0, epochDue = state === 'review' || dueNo < 1e8 ? crt + dueNo * 86400 : dueNo;
  return { srs: { stability: known ? mem.s : fromSm2(days || 1, c.factor).stability, difficulty: known ? clamp(mem.d, 1, 10) : fromSm2(days || 1, c.factor).difficulty, state, reps: c.reps || logs.length, lapses: c.lapses || 0, learningSteps: 0, scheduledDays: days, elapsedDays: 0, lastReview: iso(state === 'review' && !last ? epochDue - days * 86400 : lastSec, off), ...paused }, due: iso(epochDue, off), log };
}

// ---------- 圖片與聲音：匯入時才一個一個拿 ----------
function mediaOf(bytes, files, need) {
  let names = new Map(); if (files?.includes('media')) { try { const m = JSON.parse(new TextDecoder().decode(unzip(bytes, { filter: (n) => n.name === 'media' }).media)); names = new Map(Object.entries(m).map(([k, v]) => [String(v).normalize('NFC'), k])); } catch { /* 沒有對照表就沒有圖片 */ } }
  const key = (n) => names.get(String(n).normalize('NFC')), have = [...need].filter((n) => key(n) && files.includes(key(n))), web = (n) => /^https?:/i.test(n);
  // 一次拿一批：整包一起解開會吃掉太多記憶體，一個一個拿又太慢
  return { need: have, missing: [...need].filter((n) => !have.includes(n) && !web(n)), get: (list) => { const want = new Map(list.map((n) => [key(n), n])), got = unzip(bytes, { filter: (e) => want.has(e.name), onError: () => {} }); return Object.fromEntries(Object.entries(got).map(([k, v]) => [want.get(k), v])); } };
}
