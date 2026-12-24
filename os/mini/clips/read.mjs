// 貼上的東西是什麼：連結、句子、地點、食譜，還是一段文字；是不是已經剪過；連結的標題從哪裡來。
// 除了最後的 peek，都不碰畫面和網路，tools/link-test/m6.test.mjs 直接測。

/** 種類：[名字, 目錄裡用的一個字] */
export const KINDS = { link: ['連結', '連'], quote: ['句子', '句'], photo: ['照片', '圖'], text: ['文字', '文'], place: ['地點', '地'], recipe: ['食譜', '食'] };
export const kindOf = (x) => (Object.hasOwn(KINDS, x?.data?.t) ? x.data.t : 'text');
export const tagsIn = (x) => (Array.isArray(x?.data?.tags) ? x.data.tags.filter((t) => typeof t === 'string') : []);
const str = (v) => (typeof v === 'string' ? v : '');
/** 這些欄位是別人的裝置寫進來的，伺服器不管型別。不是字的當作沒寫：畫面不會壞，物件也不會被 h() 當成屬性 */
export const neat = (x) => x && { ...x, data: { ...x.data, t: kindOf(x), url: str(x.data.url), by: str(x.data.by), why: str(x.data.why), tags: tagsIn(x) } };

// ---------- 網址 ----------
const URLS = /https?:\/\/[^\s<>"'「」『』（）\u3000-\u303f\uff00-\uffef]+/gi, WRAPPED = new RegExp('[（【「『]' + URLS.source + '[）】」』]|' + URLS.source + '[。，、]?', 'gi');   // 拿掉網址的時候，包著它的括號、跟在後面的句號一起拿掉
const JUNK = /^(utm_.+|fbclid|gclid|gbraid|wbraid|dclid|igshid?|igsh|mibextid|mc_[ce]id|_ga|yclid|msclkid|spm|share_(id|source|from|token)|ref_(src|url))$/i, SONG = /(^|\.)(youtube\.com|youtu\.be|spotify\.com)$/;
const MAPS = (u) => /(^|\.)maps\.app\.goo\.gl$/.test(u.hostname) || (/(^|\.)goo\.gl$/.test(u.hostname) && u.pathname.startsWith('/maps')) || (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && (u.hostname.startsWith('maps.') || u.pathname.startsWith('/maps')));
const parse = (raw) => { try { const u = new URL(raw); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username && !u.password ? u : null; } catch { return null; } };
/** 去掉追蹤用的尾巴和多黏到的標點。看不懂就回空字串 */
export function tidy(raw) {
  let s = String(raw || '').trim().replace(/[.,;:!?'"\]}>…]+$/, ''); while (s.endsWith(')') && (s.match(/\(/g) || []).length < (s.match(/\)/g) || []).length) s = s.slice(0, -1);
  if (s && !/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[\w-]+(\.[\w-]+)+(\/|$|\?)/.test(s)) s = 'https://' + s;
  const u = parse(s); if (!u) return '';
  for (const k of [...new Set(u.searchParams.keys())]) if (JUNK.test(k) || (SONG.test(u.hostname) && /^(si|feature|pp)$/.test(k))) u.searchParams.delete(k);
  if (u.hash.startsWith('#:~:')) u.hash = ''; return u.href.replace(/\?$/, '');
}
export const hostOf = (url) => parse(url)?.hostname.replace(/^www\./, '') || '';
/** 同一頁的不同寫法變成同一個字串：www、手機版、結尾的斜線、參數順序、youtu.be */
export function urlKey(url) {
  const u = parse(url); if (!u) return ''; let h = u.hostname.replace(/^(www|m|mobile|amp)\./, ''), p = u.pathname.replace(/\/(index\.\w+)?$/, ''), q = [...u.searchParams].filter(([k]) => !JUNK.test(k)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const id = h === 'youtu.be' ? p.slice(1) : h === 'youtube.com' ? /^\/(?:shorts|live|embed)\/([\w-]+)/.exec(p)?.[1] || (p === '/watch' ? u.searchParams.get('v') : '') : ''; if (id) return 'youtube:' + id;
  try { p = decodeURIComponent(p); } catch { /* 網址裡有怪字，照原樣比 */ } return h + p + (q.length ? '?' + q.map((x) => x.join('=')).join('&') : '');
}

// ---------- 認出是什麼 ----------
const OPEN = '「『“"〝', SHUT = '」』”"〞', MATS = /^[【\[（(#＃*●■▍\s]*(材料|食材|用料|準備材料)/, STEPS = /^[【\[（(#＃*●■▍\s]*(做法|作法|步驟|步\u9aa4|製作)/;
const ADDR = /^(?:\d{3,6}\s*)?(?:台灣|臺灣)?\s*[\u4e00-\u9fa5]{2}[縣市](?=[\u4e00-\u9fa5\d]*(?:[區鄉鎮市村里路街巷段道號]))[\u4e00-\u9fa5\d\s\-~～之、,，.F樓室()（）]{3,80}$/, ROAD = /(路|街|大道|巷|弄|段|號|村|里)/;
const first = (t) => t.split('\n').map((l) => l.trim()).find(Boolean) || '', trim = (t) => t.replace(/^[\s|｜/／:：\-–—─~～•・]+|[\s|｜/／:：\-–—─~～•・]+$/g, '').trim();
const NUM = /^\s*(?:\d{1,2}\s*[.、)）:：]|[（(]\d{1,2}[)）]|[\u2460-\u2473]|(?:步驟|step)\s*\d{0,2}\s*[:：.]?)\s*/i;

/** 一段貼上的字 → { t, title, body, url, by } */
export function sniff(raw) {
  const all = String(raw || '').replace(/\r\n?/g, '\n').replace(/[\u200b\ufeff]/g, '').trim(), out = { t: 'text', title: '', body: '', url: '', by: '', why: '' }; if (!all) return out;
  const lines = all.split('\n').map((l) => l.trim()), links = [...all.matchAll(URLS)].map((m) => tidy(m[0])).filter(Boolean), url = links[0] || (!/\s/.test(all) && /^[\w-]+(\.[\w-]+)+\/\S/.test(all) ? tidy(all) : ''), rest = links.length ? all.replace(WRAPPED, ' ').replace(/[ \t]+/g, ' ').trim() : url ? '' : all;
  if (lines.some((l) => MATS.test(l)) && lines.some((l) => STEPS.test(l))) { const r = unpack(rest); return { ...out, t: 'recipe', title: r.title.slice(0, 60), body: pack(r), url }; }
  const at = lines.findIndex((l) => ADDR.test(l) && ROAD.test(l));
  if (at >= 0 && rest.length <= 160) { const more = lines.filter((l, i) => i !== at && l && !/^https?:\/\/\S+$/.test(l)).map((l) => trim(l.replace(WRAPPED, ''))); return { ...out, t: 'place', title: (more[0] || '').slice(0, 60), body: lines[at], url, why: more.slice(1).join('，').slice(0, 120) }; }
  if (url && MAPS(new URL(url))) return { ...out, t: 'place', title: trim(first(rest)).slice(0, 60), body: '', url };
  if (url && rest.length <= 300) { const t = trim(first(rest)); return { ...out, t: 'link', title: (t.length > 1 ? unwrap(t) : '').slice(0, 120), body: rest.includes('\n') ? trim(rest.slice(rest.indexOf('\n'))) : '', url }; }
  const q = quote(all); if (q) return { ...out, t: 'quote', ...q, url };
  if (!all.includes('\n') && all.length <= 60 && /[。！？!?…～]$/.test(all)) return { ...out, t: 'quote', body: all, url };
  if (lines.length > 1 && lines[0].length <= 24 && !/[。，！？；]$/.test(lines[0])) return { ...out, title: trim(lines[0]), body: all.slice(all.indexOf('\n')).trim(), url };
  return { ...out, body: all, url };
}
const unwrap = (t) => (OPEN.includes(t[0]) && SHUT.indexOf(t.at(-1)) === OPEN.indexOf(t[0]) && t.length > 2 ? t.slice(1, -1).trim() : t);
/** 「……」後面可能寫著是誰說的；或最後一行是 —— 某某 */
function quote(t) {
  const i = OPEN.indexOf(t[0]);
  if (i >= 0) { const end = t.lastIndexOf(SHUT[i]); if (end > 2) { const by = t.slice(end + 1).replace(/^[\s\-–—─~～/／,，]+/, '').trim(); if (by.length <= 60) return { body: t.slice(1, end).trim(), by: by.replace(/\n+/g, ' ') }; } }
  const m = /^([\s\S]{4,600}?)\n+\s*(?:[-–—─~～]{1,3}|／)\s*([^\n]{1,60})$/.exec(t) || /^([^\n]{6,300}?)\s*(?:——|──|--)\s*([^\n]{1,40})$/.exec(t); return m ? { body: unwrap(m[1].trim()), by: m[2].trim() } : null;
}

// ---------- 食譜：存成看得懂的一段字，複製出去也能用 ----------
export function unpack(body) {
  const r = { title: '', mats: [], steps: [] }; let part = '';
  for (const raw of String(body || '').split('\n')) { const l = raw.trim(); if (!l) continue; const m = MATS.test(l) ? 'mats' : STEPS.test(l) ? 'steps' : ''; if (m) { part = m; const more = l.replace(m === 'mats' ? MATS : STEPS, '').replace(/^[】\]）)\s:：]+/, '').trim(); if (more && !/^[（(].*[)）]$/.test(more)) r[part].push(...(m === 'mats' ? more.split(/[、,，]/) : [more]).map((s) => s.trim()).filter(Boolean)); continue; } if (!part) r.title ||= trim(l.replace(/^[【\[]|[】\]]$/g, '')); else r[part].push(part === 'steps' ? l.replace(NUM, '') : l.replace(/^[•・*\-－]\s*/, '')); }
  return r;
}
export const pack = ({ mats, steps }) => [mats.length ? '材料\n' + mats.join('\n') : '', steps.length ? '做法\n' + steps.map((s, i) => i + 1 + '. ' + s).join('\n') : ''].filter(Boolean).join('\n\n');
export const rows = (t) => String(t || '').split('\n').map((l) => l.replace(NUM, '').trim()).filter(Boolean);

// ---------- 是不是同一則 ----------
const plain = (t) => String(t || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
/** 這一則的指紋。有一個一樣就算重複 */
export function keysOf(x) {
  const d = x.data || {}, out = [], b = plain(x.body), t = plain(x.title); if (d.url) out.push('u:' + urlKey(d.url)); if (d.hash) out.push('i:' + d.hash);
  if (d.t === 'place' && b.length > 5) out.push('p:' + b.replace(/^\d+/, '').replace(/臺/g, '台')); if ((d.t === 'quote' || d.t === 'text') && b.length > 5) out.push('t:' + b.slice(0, 400)); if (d.t === 'recipe' && b.length > 11) out.push('t:' + b.slice(0, 400)); if (!out.length && t.length > 3) out.push('n:' + d.t + t); return out;
}
/** 一樣的湊成一組，每組照剪下來的先後排 */
export function twins(list) {
  const root = new Map(list.map((x) => [x.id, x.id])), seen = new Map(), top = (id) => { while (root.get(id) !== id) id = root.get(id); return id; };
  for (const x of list) for (const k of keysOf(x)) { const o = seen.get(k); if (o) root.set(top(x.id), top(o)); else seen.set(k, x.id); }
  const g = new Map(); for (const x of list) { const k = top(x.id); if (!g.has(k)) g.set(k, []); g.get(k).push(x); } return [...g.values()].filter((l) => l.length > 1).map((l) => l.sort((a, b) => a.made - b.made));
}
export const sameAs = (list, x) => { const k = new Set(keysOf(x)); return k.size ? list.filter((o) => o.id !== x.id && keysOf(o).some((y) => k.has(y))).sort((a, b) => a.made - b.made)[0] || null : null; };

// ---------- 連結的標題和開頭 ----------
/** 網頁轉成的 Markdown → 前幾句讀得懂的話 */
export function lead(md, title = '') {
  const t = plain(title), ok = String(md || '').replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').split(/\n{2,}/).map((p) => p.replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '').replace(/[*_`~|]+/g, '').replace(/\s+/g, ' ').trim()).filter((p) => p.length >= 20 && plain(p) !== t && !/^(cookie|copyright|©)/i.test(p));
  let s = ''; for (const p of ok) { if (s && s.length + p.length > 320) break; s += (s ? '\n' : '') + p; if (s.length > 160) break; } return s.length > 320 ? s.slice(0, 319).replace(/\S*$/, (w) => (w.length > 20 ? w : '')) + '…' : s;
}
/** 請餘溫自己的網頁閱讀服務（supabase/functions/readers）看一眼標題。沒有這個服務、讀不到、不公開的網頁都回 null，改由人自己寫 */
export async function peek(url, signal) {
  try {
    const W = window.top, C = W.YOWEN_AUTH_CONFIG || window.YOWEN_AUTH_CONFIG || {}, base = String(C.supabaseUrl || '').replace(/\/+$/, ''); if (!base || !/^https:/.test(url)) return null;
    const token = await W.YowenID?.accessToken?.(); if (!token) return null;
    const r = await fetch(base + '/functions/v1/readers/fetcher', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', apikey: C.supabasePublishableKey || '', Authorization: 'Bearer ' + token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'fetch_url', arguments: { url, maxLength: 3000, extractContent: true } } }) });
    if (!r.ok) return null; const j = (await r.json())?.result, p = j && !j.isError ? j.structuredContent : null; if (!p) return null; const title = String(p.title || '').replace(/\s+/g, ' ').trim().slice(0, 120); return { title, text: lead(p.content, title) };
  } catch { return null; }
}
