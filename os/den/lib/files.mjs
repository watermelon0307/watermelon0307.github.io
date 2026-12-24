// 各家匯出的檔案 → 跟 parse() 一樣的一列一列。在這台裝置上讀，不上傳。
// 認得：MyAnimeList（XML）、AniList、Bangumi、Trakt（JSON）、Netflix、豆瓣、Letterboxd、Goodreads、IMDb、StoryGraph（CSV），和任何有欄名的表格；都不是就當成一般文字。
import { parse } from './parse.mjs';
import { header, guess, tableRows, grid } from './fields.mjs';
import { stateOf, kindOf, dayOf, rateOf, clean, flat, rx, toNum } from './words.mjs';
import { unitOf } from './base.mjs';

/** CSV／TSV：引號裡可以有逗號、換行、兩個引號 */
export function csv(text) {
  const s = clean(text).replace(/\r\n?/g, '\n'), first = s.slice(0, s.indexOf('\n') + 1 || s.length), count = (c) => first.split(c).length - 1, sep = [',', '\t', ';'].sort((a, b) => count(b) - count(a))[0];
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); if (row.some((x) => x.trim())) out.push(row); row = []; cell = ''; } else cell += c; }
  row.push(cell); if (row.some((x) => x.trim())) out.push(row); return out;
}
const un = (s) => String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();
const line = (s, n) => [...clean(s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
/** 零件 → 一列；看完的補滿進度 */
function row(o) {
  const w = { why: [], sure: 0.97, kind: '', state: '' }; for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length)) w[k] = v; if (!w.title) return null;
  w.title = line(w.title, 120); if (w.alt) w.alt = line(w.alt, 240); if (!w.alt || w.alt === w.title) delete w.alt; if (w.say) w.say = line(w.say, 300); if (w.creator) w.creator = line(w.creator, 80); if (w.tags) w.tags = [...new Set(w.tags.map((t) => line(t, 16)).filter(Boolean))].slice(0, 12);
  if (w.state === 'done' && w.total && !w.progress) w.progress = w.total; if (w.finished && w.state !== 'done') delete w.finished; if (!w.state) w.state = w.progress > 0 ? 'doing' : w.rating ? 'done' : ''; w.unit ||= unitOf(w.kind); w.raw = o.raw || [w.title, w.alt].filter(Boolean).join(' / '); return w;
}

/* ---------- MyAnimeList ---------- */
function mal(text) {
  const out = []; for (const m of text.matchAll(/<(anime|manga)>([\s\S]*?)<\/\1>/g)) {
    const f = (k) => un(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`).exec(m[2])?.[1]), a = m[1] === 'anime', type = f('series_type') || f('manga_type'), vol = +f('my_read_volumes'), ch = +f('my_read_chapters');
    out.push(row({ title: f(a ? 'series_title' : 'manga_title'), kind: a ? (/music/i.test(type) ? 'music' : 'anime') : /novel/i.test(type) ? 'novel' : 'manga', state: stateOf(f('my_status')), progress: a ? +f('my_watched_episodes') : ch || vol, total: a ? +f('series_episodes') : ch || !vol ? +f('manga_chapters') : +f('manga_volumes'), unit: a ? 'ep' : ch || !vol ? 'ch' : 'vol',
      rating: rateOf(f('my_score'), 10), started: dayOf(f('my_start_date')), finished: dayOf(f('my_finish_date')), again: +f(a ? 'my_times_watched' : 'my_times_read'), say: f('my_comments'), tags: f('my_tags').split(/[,，]/).filter(Boolean) }));
  } return out;
}

/* ---------- JSON：一層一層找「長得像一部作品」的東西 ---------- */
const pickName = (o) => { if (!o) return ['', '']; if (typeof o === 'string') return [o, '']; const cn = o.chinese || o.name_cn || o.title_cn || o.zh, main = cn || o.userPreferred || o.native || o.romaji || o.english || o.name || o.title; return [typeof main === 'string' ? main : '', [o.native, o.romaji, o.english, o.name].filter((x) => typeof x === 'string' && x && x !== main).slice(0, 3).join(' / ')]; };
const ymd = (d) => (d && typeof d === 'object' ? (d.year ? [d.year, d.month, d.day].filter(Boolean).map((x, i) => (i ? String(x).padStart(2, '0') : x)).join('-') : '') : dayOf(d));
function entry(e, up) {
  const m = e.media || e.subject || e.movie || e.show || e.anime || e.manga || e.book || e.node || (e.title || e.name || e.name_cn ? e : null); if (!m) return null;
  const [title, alt] = pickName(m.title && typeof m.title === 'object' ? m.title : m.name_cn || m.name ? m : m.title), bgm = e.subject_type || m.type;
  if (!title || (!e.status && !e.type && e.score === undefined && e.rate === undefined && e.rating === undefined && !e.progress && !e.watched_at && !e.last_watched_at && !e.listed_at && !up.list && !e.state)) return null;
  const isBgm = !!(e.subject || e.subject_id), kind = isBgm ? { 1: /小说|novel/i.test(m.platform || '') ? 'novel' : 'manga', 2: 'anime', 3: 'music', 4: 'game', 6: 'series' }[bgm] : e.movie || e.type === 'movie' ? 'film' : e.show || /show|season|episode/.test(e.type || '') ? 'series' : /MANGA/.test(m.type || '') ? (/NOVEL/.test(m.format || '') ? 'novel' : 'manga') : /ANIME/.test(m.type || '') || m.episodes ? 'anime' : m.chapters ? 'manga' : kindOf(m.type || m.format || e.kind || '');
  const score = isBgm ? rateOf(e.rate, 10) : rateOf(e.score ?? e.rating ?? '', up.scale), books = kind === 'manga' || kind === 'novel';
  return row({ title, alt: alt || (typeof m.name === 'string' && m.name_cn ? m.name : ''), kind, state: stateOf(e.status || (isBgm ? e.type : '') || e.state || up.list || '') || (e.watched_at || e.last_watched_at || e.plays ? (kind === 'film' ? 'done' : 'doing') : e.listed_at ? 'want' : ''), rating: score, progress: +(e.progress ?? e.ep_status ?? e.watched_episodes ?? 0) || +(e.vol_status || e.progressVolumes) || 0, total: +(m.episodes || m.eps || m.chapters || m.total_episodes || e.total || 0), unit: books ? 'ch' : '', year: +(m.year || String(m.startDate?.year || m.date || m.air_date || m.release_date || '').slice(0, 4)) || 0,
    started: ymd(e.startedAt || e.started_at || e.started), finished: ymd(e.completedAt || e.completed_at || e.finished_at || e.finished || (isBgm || e.last_watched_at || e.watched_at ? e.updated_at || e.updatedAt || e.last_watched_at || e.watched_at : '')), again: +(e.repeat || e.rewatches || 0) || (e.plays > 1 && kind === 'film' ? e.plays - 1 : 0), say: e.notes || e.comment || e.review || '', tags: (Array.isArray(e.tags) ? e.tags : []).map((t) => (typeof t === 'string' ? t : t?.name || '')) });
}
function json(data) {
  if (Array.isArray(data?.works) && data.warmth === 'library') return data.works.map((w) => row({ ...w, raw: w.title }));   // 自己匯出的，欄位一模一樣
  const out = [], shows = new Map(); let scale = 0; const scan = (o, d = 0) => { if (d > 8 || !o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach((x) => scan(x, d + 1)); const v = o.score ?? o.rating; if (typeof v === 'number' && (o.media || o.status || o.movie || o.show)) scale = Math.max(scale, v); Object.values(o).forEach((x) => scan(x, d + 1)); }; scan(data); scale = scale > 10 ? 100 : 10;
  const walk = (o, up, d = 0) => {
    if (d > 9 || !o || typeof o !== 'object') return; if (Array.isArray(o)) { for (const x of o) walk(x, up, d + 1); return; }
    if (o.episode && o.show) { const k = o.show.title, s = shows.get(k) || shows.set(k, { eps: new Set(), last: '', y: o.show.year }).get(k); s.eps.add(o.episode.season + 'x' + o.episode.number); const at = dayOf(o.watched_at); if (at > s.last) s.last = at; return; }   // Trakt 的每一集一列
    if (o.show && Array.isArray(o.seasons)) { const w = entry(o, up); if (w) { w.progress = o.seasons.reduce((n, s) => n + (s.episodes?.length || 0), 0); w.state = 'doing'; delete w.finished; out.push(w); } return; }
    const w = entry(o, up); if (w) { out.push(w); return; } for (const [k, v] of Object.entries(o)) walk(v, { ...up, list: typeof o.name === 'string' && Array.isArray(o.entries) ? o.name : stateOf(k) ? k : up.list }, d + 1);
  }; walk(data, { list: '', scale }); for (const [k, s] of shows) out.push(row({ title: k, kind: 'series', state: 'doing', progress: s.eps.size, year: s.y })); return out;
}

/* ---------- Netflix：一集一列，併回一部一部 ---------- */
const PART = rx('^\\s*(?:season|part|volume|vol|book|chapter|episode|limited series|mini-?series|第\\s*[\\d一二三四五六七八九十]+\\s*(?:季|部|輯|集|話|章)|限定劇集|迷你影集|迷你劇集|影集特輯|シーズン|パート|시즌|collection)', '');
function netflix(rows, at) {
  const by = new Map(), us = !rows.some((r) => +/^(\d{1,2})[/.-]\d/.exec(clean(r[at.finished] || ''))?.[1] > 12);
  for (const r of rows) {
    const full = clean(r[at.title] || '').trim(); if (!full) continue; const day = dayOf(r[at.finished], us), cut = full.split(/\s*[:：]\s+|：/); let i = cut.findIndex((x, k) => k > 0 && PART.test(flat(x))); if (i < 0 && cut.length > 2) i = cut.length - 1;
    const name = i > 0 ? cut.slice(0, i).join('：').trim() : full, sn = i > 0 ? /(?:season|part|第|シーズン|시즌)\s*([\d一二三四五六七八九十]+)/.exec(flat(cut[i])) : null, no = i > 0 && sn ? toNum(sn[1]) : 0, key = name; const g = by.get(key) || by.set(key, { name, one: i <= 0, eps: new Set(), first: day, last: day, no: 0 }).get(key);
    g.eps.add(full); if (i > 0) g.one = false; if (day && (!g.first || day < g.first)) g.first = day; if (day > g.last) g.last = day; g.no = Math.max(g.no, no || 0);
  }
  return [...by.values()].map((g) => row(g.one ? { title: g.name, kind: 'film', state: 'done', finished: g.last, again: g.eps.size - 1 } : { title: g.name, kind: 'series', state: 'doing', progress: g.eps.size, unit: 'ep', started: g.first, sure: 0.8 }));
}

const has = (head, ...k) => k.every((x) => head.includes(x));
/** 一個檔案的內容 → { source, rows }；認不得就當成貼上的文字 */
export function readFile(filename, text) {
  const s = clean(text).trim(), nm = String(filename || '').toLowerCase(), done = (source, rows, more = []) => { const out = rows.filter(Boolean); return { source, rows: Object.assign(out, { left: more }) }; };
  if (/<myanimelist>|<series_title>|<manga_title>/.test(s)) return done('MyAnimeList', mal(s));
  if (/^[[{]/.test(s)) { let data; try { data = JSON.parse(s); } catch { throw new Error('這個檔案不完整，重新匯出一次再試'); } const rows = json(data); return done(/"subject_id"|"name_cn"/.test(s) ? 'Bangumi' : /"trakt"/.test(s) ? 'Trakt' : /"mediaId"|"MediaList|"romaji"/.test(s) ? 'AniList' : data?.warmth === 'library' ? '坑單備份' : 'JSON', rows); }
  if (/^\s*(?:"?[^\n"]+"?\s*[,;\t]){1,}/.test(s.slice(0, 2000)) && /\.(?:csv|tsv|txt)$|^$/.test(nm.replace(/^[^.]*$/, '')) || /\.(?:csv|tsv)$/.test(nm)) {
    const cells = csv(s), head = (cells[0] || []).map((c) => flat(clean(c)).trim()), at = header(cells[0] || []), rows = cells.slice(1);
    if (at && head.length === 2 && at.finished !== undefined && /title|标题|タイトル|제목/.test(head[at.title])) return done('Netflix', netflix(rows, at));
    if (has(head, 'letterboxd uri')) return done('Letterboxd', tableRows({ at, rows }, { kind: 'film', scale: 5, state: /watchlist/.test(nm) ? 'want' : 'done', us: false }));
    if (has(head, 'book id', 'title', 'exclusive shelf')) return done('Goodreads', tableRows({ at: { ...at, tags: undefined, title: head.indexOf('title') }, rows }, { kind: 'novel', scale: 5, us: false }));
    if (has(head, 'const', 'your rating')) return done('IMDb', tableRows({ at: { ...at, rating: head.indexOf('your rating'), title: head.indexOf('title'), kind: head.indexOf('title type') }, rows }, { scale: 10, state: 'done' }));
    if (has(head, 'read status', 'star rating')) return done('StoryGraph', tableRows({ at, rows }, { kind: 'novel', scale: 5 }));
    if (has(head, 'tv_show_name') || has(head, 'tv show name')) { const by = new Map(); for (const r of rows) { const k = r[at.title]; if (k) by.set(k, (by.get(k) || 0) + 1); } return done('TV Time', [...by].map(([title, n]) => row({ title, kind: 'series', state: 'doing', progress: n }))); }
    if (at) { const douban = /豆瓣/.test(cells[0].join('') + nm), st = douban || /看过|读过|听过|玩过|想看|在看|想读|在读/.test(flat(nm)) ? stateOf(nm.replace(/\.\w+$/, '')) : ''; return done(douban ? '豆瓣' : '表格', tableRows({ at, rows }, { state: st, scale: douban ? 5 : undefined, kind: kindOf(flat(nm.replace(/\.\w+$/, '')).replace(/[_\-.\d]+/g, ' ').replace(rx('動畫|漫畫|小說|電影|影集|電視劇|日劇|韓劇|遊戲|廣播劇|音樂|書單'), ' $& ')) })); }
    const g = cells.length > 2 && cells[0].length > 1 ? guess(cells) : null; if (g) return done('表格', tableRows({ at: g, rows: cells }));
  }
  const rows = parse(s); return { source: grid(s.split('\n')) ? '表格' : '文字', rows };
}
