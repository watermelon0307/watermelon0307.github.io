// 讀 Anki 的牌組檔（.apkg、.colpkg，新版舊版都可以，或直接從 Anki 資料夾拿出來的 collection.anki2）。不碰畫面與儲存。
//   await readAnki(File 或 bytes, { now, off 時區分鐘, onStep(做到第幾則, 共幾則) }) → { decks:[{ key, path:[…], n }], cards:[{ deck, group, 內容…, tags, srs, due, log }], media:{ need:[檔名], missing:[檔名], await get([檔名]) → { 檔名: bytes } }, warnings:[] }
// 排程照搬：下次日期、間隔、忘記次數、暫停、複習紀錄；Anki 原本用 SM-2 的，換算成這裡用的 FSRS。
import { decodeEntities } from '../../fmt/entities.mjs';
import { DEFAULT_W } from '../../text/srs.mjs';
import { openSqlite, SqliteError } from './sqlite.mjs';
import { openPack, proto, key, rest, AnkiError } from './anki-file.mjs';
import { rulesOf, dress } from './anki-css.mjs';
import { cardsOf } from './model.mjs';

export { AnkiError };
const SEP = '\u001f';

export async function readAnki(source, { now, off = 480, limits, onStep } = {}) {
  const pack = await openPack(source, limits);
  let db; try { db = openSqlite(pack.db); } catch (e) { throw new AnkiError(e instanceof SqliteError ? 'Anki 的牌組資料讀不出來：' + e.message : e.message); }
  if (!db.has('notes') || !db.has('cards') || !db.has('col')) throw new AnkiError('這個檔案裡沒有 Anki 的卡片。');
  const col = [...db.rows('col')][0] || {}, decks = decksOf(db, col), models = modelsOf(db, col), notes = new Map(), logs = new Map(), warnings = [], out = [], used = new Map(), need = new Set();
  for (const n of db.rows('notes')) notes.set(n.id, { id: n.id, mid: n.mid, tags: String(n.tags || '').trim().split(/\s+/).filter(Boolean).map((t) => t.replace(/_/g, ' ').replace(/::/g, '/')), flds: String(n.flds ?? '').split(SEP) });
  if (db.has('revlog')) for (const r of db.rows('revlog')) if (r.ease >= 1 && r.ease <= 4) (logs.get(r.cid) || logs.set(r.cid, []).get(r.cid)).push(r);
  const byNote = new Map(); for (const c of db.rows('cards')) (byNote.get(c.nid) || byNote.set(c.nid, []).get(c.nid)).push(c);
  let lost = 0, done = 0, beat = performance.now();
  for (const [nid, list] of byNote) {
    // 幾萬張要算好幾秒：每隔一下讓畫面動一次，才不會看起來像當掉
    if (++done % 50 === 0 && performance.now() - beat > 40) { onStep?.(done, byNote.size); await rest(); beat = performance.now(); }
    const note = notes.get(nid), model = note && models.get(note.mid); if (!note || !model) { lost += list.length; continue; }
    list.sort((a, b) => a.ord - b.ord); const made = contentOf(note, model, list, decks), group = made.length > 1 ? 'anki' + nid : null;
    for (const { c, ...content } of made) {
      const did = c.odid || c.did, deck = decks.get(did) || ['匯入的卡片'], key = deck.join('::'); used.set(key, { key, path: deck, n: (used.get(key)?.n || 0) + 1 });
      for (const v of [content.front, content.back, content.extra, content.text]) for (const m of String(v || '').matchAll(/!\[[^\]]*\]\(<?([^)>]+)>?\)|\[sound:([^\]]+)\]/g)) need.add(m[1] || m[2]); if (content.image) need.add(content.image);
      out.push({ deck: key, group, ...content, tags: note.tags, ...scheduleOf(c, col, logs.get(c.id) || [], { now, off }), order: c.type === 0 ? c.due : 0 });
    }
  }
  if (lost) warnings.push(`有 ${lost} 張卡片找不到內容，沒有放進來。`);
  if (!out.length) throw new AnkiError('這個檔案裡沒有卡片。');
  const media = mediaOf(pack, need); if (media.missing.length) warnings.push(`有 ${media.missing.length} 個圖片或聲音不在檔案裡，會顯示成檔名。`);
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
  const map = new Map(); for (const [id, m] of Object.entries(json(col.models))) map.set(+id, { name: m.name || '', cloze: m.type === 1, rules: rulesOf(m.css), fields: (m.flds || []).slice().sort((a, b) => a.ord - b.ord).map((f) => f.name), tmpls: (m.tmpls || []).slice().sort((a, b) => a.ord - b.ord).map((t) => ({ q: t.qfmt || '', a: t.afmt || '' })) });
  if (map.size || !db.has('notetypes')) return map;
  const text = (b) => (b instanceof Uint8Array ? new TextDecoder().decode(b) : '');      // 新版把設定存成 protobuf：筆記類型的第 1 格是種類、第 3 格是 CSS；範本的第 1、2 格是正面與背面
  for (const t of db.rows('notetypes')) { const p = proto(t.config); map.set(t.id, { name: t.name, cloze: p[1]?.[0] === 1, rules: rulesOf(text(p[3]?.[0])), fields: [], tmpls: [] }); }
  for (const f of db.has('fields') ? db.rows('fields') : []) { const m = map.get(f.ntid); if (m) m.fields[f.ord] = f.name; }
  for (const t of db.has('templates') ? db.rows('templates') : []) { const m = map.get(t.ntid), p = proto(t.config); if (m) m.tmpls[t.ord] = { q: text(p[1]?.[0]), a: text(p[2]?.[0]) }; }
  return map;
}

// ---------- 內容 ----------
function contentOf(note, model, list, decks) {
  const f = {}; model.fields.forEach((name, i) => { f[name] = note.flds[i] ?? ''; }); const tags = note.tags.join(' ');
  if (model.cloze) return clozeCards(note, model, f, list);
  const made = list.map((c) => {
    const t = model.tmpls[c.ord] || model.tmpls[0] || { q: '{{' + model.fields[0] + '}}', a: '{{' + (model.fields[1] || model.fields[0]) + '}}' }, env = { f, tags, deck: (decks.get(c.did) || []).join('::'), type: model.name }, typed = /\{\{type:(?:[a-z]+:)*([^}]+)\}\}/i.exec(t.q);
    const front = fill(t.q.replace(/\{\{type:[^}]+\}\}/gi, ''), env), split = t.a.split(/<hr[^>]*id\s*=\s*["']?answer["']?[^>]*>/i), a = split.length > 1 ? split.slice(1).join('<hr>') : t.a, back = fill(a.replace(/\{\{FrontSide\}\}/gi, ''), env);
    return { c, typed: typed && plain(f[typed[1].trim()] || ''), front, back, md: (h) => htmlToMd(h, model.rules, staysHidden(t)) };
  });
  // 雙向卡：兩面對調就是另一張。範本常把題目和答案做成不同顏色，所以比的時候不看樣式，存的時候兩張用同一份
  const [x, y] = made, bare = (h) => htmlToMd(h, null); if (made.length === 2 && bare(x.front) === bare(y.back) && bare(x.back) === bare(y.front)) { const front = x.md(x.front), back = x.md(x.back); return [{ c: x.c, type: 'both', ord: 0, front, back }, { c: y.c, type: 'both', ord: 1, front: back, back: front }]; }
  return made.map(({ c, typed, md, ...side }) => { const front = md(side.front), back = md(side.back); return typed ? { c, type: 'type', ord: c.ord, front, back: typed, extra: plain(side.back) === typed ? '' : back } : { c, type: 'basic', ord: c.ord, front: front || back, back }; });
}
// 範本裡有按鈕或程式的，藏起來的內容是「按了才看」，不能當成不要的
const staysHidden = (t) => !/<script|\son[a-z]+\s*=/i.test(t.q + t.a);
function clozeCards(note, model, f, list) {
  const t = model.tmpls[0] || { q: '', a: '' }, name = (/\{\{(?:[a-z-]+:)*cloze:(?:[a-z-]+:)*([^}]+)\}\}/i.exec(t.q)?.[1] || model.fields[0] || '').trim(), src = f[name] || '';
  if (/image-occlusion:/.test(src)) return maskCards(f, src, list);
  const text = htmlToMd(src, model.rules), extra = htmlToMd(fill(t.a.replace(/\{\{(?:[a-z-]+:)*cloze:[^}]+\}\}|\{\{FrontSide\}\}/gi, ''), { f, tags: '', deck: '', type: model.name }), model.rules, staysHidden(t)), all = new Map(cardsOf({ type: 'cloze', text, extra }).map((x) => [x.ord, x]));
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
// Anki 欄位的 HTML → 這裡用的 Markdown。只留得下來的：粗斜體、底線、顏色、清單、圖片、聲音、公式、注音假名。rules 給 null 就完全不看樣式
export function htmlToMd(h, rules = [], hides = true) {
  let s = (rules ? dress(h, rules, hides) : String(h || '').replace(/<(style|script|title)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, '')).replace(/\r\n?|\n/g, ' ');
  const keep = [], hold = (x) => `\u0002${keep.push(x) - 1}\u0003`;                 // 公式與圖片先收起來，才不會被下面的規則改到
  s = s.replace(/<anki-mathjax([^>]*)>([\s\S]*?)<\/anki-mathjax>/gi, (_, a, x) => hold(/block/i.test(a) ? `\n$$${plain(x)}$$\n` : `$${plain(x)}$`)).replace(/\\\((.+?)\\\)|\[\$\](.+?)\[\/\$\]|\[latex\](.+?)\[\/latex\]/gi, (_, a, b, c) => hold(`$${plain(a || b || c).replace(/^\$+|\$+$/g, '')}$`)).replace(/\\\[(.+?)\\\]|\[\$\$\](.+?)\[\/\$\$\]/g, (_, a, b) => hold(`\n$$${plain(a || b)}$$\n`));
  s = s.replace(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi, (_, a, b, c) => { let n = decodeEntities(a ?? b ?? c); try { n = decodeURIComponent(n); } catch { /* 檔名本來就有 % */ } return hold(`![](${/[\s()]/.test(n) ? `<${n}>` : n})`); });
  s = s.replace(/<ruby[^>]*>([\s\S]*?)<\/ruby>/gi, (_, x) => { const rt = plain(x.match(/<rt[^>]*>([\s\S]*?)<\/rt>/i)?.[1] || ''), rb = plain(x.replace(/<rt[^>]*>[\s\S]*?<\/rt>|<rp[^>]*>[\s\S]*?<\/rp>/gi, '')); return rt ? `${rb}[${rt}]` : rb; });
  if (s.split('*').length > 2) s = s.replace(/\*(?=\S)/g, '\\*');
  s = marked(marked(marked(s, 'b|strong', bold), 'i|em', italic), 's|strike|del', (x) => `~~${x}~~`).replace(/<font look="([^"]+)">([^<]*)<\/font>/g, '[$2]{$1}');
  s = s.replace(/<a\b[^>]*?href\s*=\s*["']?([^"'>\s]+)["']?[^>]*>([\s\S]*?)<\/a>/gi, (_, u, t) => (/^https?:/i.test(u) ? hold(`[${plain(t) || u}](${u})`) : t)).replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(?:td|th)>\s*<(?:td|th)[^>]*>/gi, '｜').replace(/<hr[^>]*>/gi, '\n\n---\n\n').replace(/<(?:br|\/?(?:div|p|tr|ul|ol|table|h[1-6]|blockquote))\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '');
  s = decodeEntities(s).replace(/\u00a0/g, ' '); for (let i = 0; i < 2; i++) s = s.replace(/\u0002(\d+)\u0003/g, (_, n) => keep[+n]);
  return s.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// 粗體常常跨好幾行：一行一行包，頭尾的空白與換行留在外面。填空跨行時不能拆，拆了空格就對不起來
const BREAK = /(<(?:br|hr|\/?(?:div|p|li|ul|ol|table|tr|td|th|h[1-6]|blockquote))\b[^>]*>)/i, EDGE = /^((?:\s|&nbsp;|<br\s*\/?>)*)([\s\S]*?)((?:\s|&nbsp;|<br\s*\/?>)*)$/i;
const marked = (s, tags, put) => s.replace(new RegExp(`<(?:${tags})(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:${tags})>`, 'gi'), (_, x) => (/\{\{c\d/.test(x) ? [x] : x.split(BREAK)).map((t, i) => { const [, a, body, z] = EDGE.exec(t); return i % 2 || !body.replace(/<[^>]*>/g, '').trim() ? t : a + put(body) + z; }).join(''));
// 粗體緊貼著斜體會變成三個星號，看不出誰包誰；這時粗體改寫成 __
const bold = (x) => (/^\*|\*$|^<(?:i|em)\b|<\/(?:i|em)>$/i.test(x) && !x.includes('_') ? `__${x}__` : `**${x}**`);
const italic = (x) => { const all = /^\*\*([^*_]+)\*\*$/.exec(x); return all ? `__*${all[1]}*__` : /^\*|\*$/.test(x) ? x : `*${x}*`; };

// ---------- 排程 ----------
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), p2 = (n) => String(n).padStart(2, '0');
const iso = (sec, off) => `${new Date((sec + off * 60) * 1000).toISOString().slice(0, 19)}${off < 0 ? '-' : '+'}${p2(Math.floor(Math.abs(off) / 60))}:${p2(Math.abs(off) % 60)}`;
// SM-2 的「間隔＋容易度」換成 FSRS 的「穩定度＋難度」：間隔就是還記得九成的天數，難度由容易度反推
export function fromSm2(days, factor) { const w = DEFAULT_W, s = clamp(days, 0.1, 36500), ease = clamp((factor || 2500) / 1000, 1.3, 5); return { stability: s, difficulty: clamp(11 - (ease - 1) / (Math.exp(w[8]) * s ** -w[9] * (Math.exp(0.1 * w[10]) - 1)), 1, 10) }; }
export function scheduleOf(c, col, logs, { now, off }) {
  logs = logs.slice().sort((a, b) => a.id - b.id); const crt = col.crt || 0, state = ['new', 'learning', 'review', 'relearning'][c.type] || 'new', dueNo = c.odid ? c.odue || c.due : c.due, days = c.ivl > 0 ? c.ivl : 0, last = logs.at(-1);
  const log = logs.map((r) => [Math.round(r.id / 1000), r.ease, r.ivl > 0 ? r.ivl : 0, r.type === 0 ? (r === logs[0] ? 0 : 1) : r.type === 2 ? 3 : 2, Math.min(r.time || 0, 120000)]);
  const paused = c.queue === -1 ? { suspended: true } : {}; if (state === 'new') return { srs: paused.suspended ? paused : null, due: null, log };
  const mem = json(c.data), known = mem.s > 0 && mem.d > 0, lastSec = last ? last.id / 1000 : mem.lrt || c.mod || 0, epochDue = state === 'review' || dueNo < 1e8 ? crt + dueNo * 86400 : dueNo;
  return { srs: { stability: known ? mem.s : fromSm2(days || 1, c.factor).stability, difficulty: known ? clamp(mem.d, 1, 10) : fromSm2(days || 1, c.factor).difficulty, state, reps: c.reps || logs.length, lapses: c.lapses || 0, learningSteps: 0, scheduledDays: days, elapsedDays: 0, lastReview: iso(state === 'review' && !last && !mem.lrt ? epochDue - days * 86400 : lastSec, off), ...paused }, due: iso(epochDue, off), log };
}

// ---------- 圖片與聲音：匯入時才一個一個拿 ----------
function mediaOf(pack, need) {
  const have = [], missing = []; for (const n of need) if (pack.names.has(key(n))) have.push(n); else if (!/^https?:/i.test(n)) missing.push(n);
  return { need: have, missing, async get(list) { const out = {}; for (const n of list) { const b = await pack.media(n); if (b) out[n] = b; } return out; } };
}
