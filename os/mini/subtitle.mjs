// 字幕與逐字稿：讀 srt、vtt、ass、lrc 和一般文字，併成好讀的段落，挑出重點句。只有計算（node 直接測），不連任何 AI。
//   read(text) → [{ s 開始秒 或 null, e, t }]    paragraphs(cues) → [{ s, t }]    pick(cues, n) → [{ s, t }]
//   toNote({ cues, tail }) → Markdown；時間寫成 [03:15](#t=195)，畫面上會變成點了就跳的時間鈕
const sec = (h, m, s) => (+h || 0) * 3600 + +m * 60 + +String(s).replace(',', '.');
const TAG = /<[^>\n]*>|\{\\[^}\n]*\}/g;
const ENT = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', '#39': "'", lrm: '', rlm: '' };
const clean = (s) => s.replace(TAG, '').replace(/&(amp|lt|gt|nbsp|quot|#39|lrm|rlm);/g, (_, k) => ENT[k]).replace(/\\[Nnh]/g, ' ').replace(/[\u200b\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const ARROW = /(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)/;
/** 開頭的時間：[03:15]、03:15、1:02:03、(03:15) */
const LEAD = /^\s*[[(（【]?\s*(?:(\d{1,2}):)?(\d{1,3}):(\d{2}(?:[.,]\d+)?)\s*[\])）】]?[\s\-–—:：]*(.*)$/;
export function read(text) {
  const src = String(text || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), L = src.split('\n'), out = [];
  if (L.some((x) => ARROW.test(x))) {
    for (let i = 0; i < L.length; i++) { const m = ARROW.exec(L[i]); if (!m) continue; const t = []; while (i + 1 < L.length && L[i + 1].trim() && !ARROW.test(L[i + 1])) t.push(L[++i]); if (ARROW.test(L[i + 1] || '') && /^\d+$/.test(t.at(-1)?.trim() || '')) t.pop(); const s = clean(t.join(' ')); if (s) out.push({ s: sec(m[1], m[2], m[3]), e: sec(m[4], m[5], m[6]), t: s }); }
  } else if (/^Dialogue:/m.test(src)) {
    for (const x of L) { const m = /^Dialogue:\s*[^,]*,(\d+):(\d+):([\d.]+),(\d+):(\d+):([\d.]+),(?:[^,]*,){6}(.*)$/.exec(x), t = m && clean(m[7]); if (t) out.push({ s: sec(m[1], m[2], m[3]), e: sec(m[4], m[5], m[6]), t }); }
  } else {
    const body = L.filter((x) => x.trim()), timed = body.filter((x) => LEAD.test(x)).length;
    if (timed >= 2 && timed * 4 >= body.length) { for (const x of body) { const m = LEAD.exec(x); if (m) out.push({ s: sec(m[1], m[2], m[3]), t: clean(m[4]) }); else if (out.length) out.at(-1).t = (out.at(-1).t + ' ' + clean(x)).trim(); } }
    else return body.map((x) => ({ s: null, t: clean(x) })).filter((x) => x.t);
  }
  const kept = []; for (const c of out.filter((x) => x.t).sort((a, b) => a.s - b.s)) { const p = kept.at(-1); if (p && p.t === c.t) { p.e = c.e; continue; } if (p && c.t.startsWith(p.t + ' ') && c.s - p.s < 8) { p.t = c.t; p.e = c.e; continue; } kept.push({ ...c }); }   // 自動字幕會一行一行滾，同樣的字出現兩次
  return kept;
}
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/, END = /[。！？!?.…」』]$/;
const glue = (a, b) => (!a ? b : /[，。！？、；：…」』]$/.test(a) ? a + b : CJK.test(a.at(-1)) && CJK.test(b[0]) ? a + '，' + b : a + ' ' + b);
/** 併成段落：停頓超過兩秒半、句子講完又夠長、或太長了就換段 */
export function paragraphs(cues) {
  const out = []; let now = null, last = null;
  for (const c of cues) { if (c.s == null) { out.push({ s: null, t: c.t }); continue; } const gap = last ? c.s - (last.e ?? last.s + 3) : 0; if (now && (gap > 2.5 || (now.t.length > 110 && END.test(now.t)) || now.t.length > 200)) { out.push(now); now = null; } if (now) now.t = glue(now.t, c.t); else now = { s: c.s, t: c.t }; last = c; }
  if (now) out.push(now); return out;
}
const words = (t) => { const out = []; for (const m of t.toLowerCase().matchAll(/[a-z][a-z'-]{2,}|[\u3400-\u9fff\u3040-\u30ff]+/g)) { if (/[a-z]/.test(m[0])) out.push(m[0]); else for (let i = 0; i + 1 < m[0].length; i++) out.push(m[0].slice(i, i + 2)); } return out; };
const DULL = new Set('the and for that this with you your are was were have has can will just not but they them from what when how our its about like really going there here 我們 你們 他們 這個 那個 就是 然後 因為 所以 可以 一個 什麼 沒有 可能 其實 這樣 那麼 如果 但是 還是 不是 就會 的時 時候 大家 這些 那些 我们 你们 他们 这个 那个 就是 然后 因为 没有 这样 时候 这些'.split(' '));
/** 挑重點句：常出現的詞多、長度適中、有「重點、記得、第一」這類提示的優先；整部影片平均分配，照時間排 */
export function pick(cues, n) {
  const all = paragraphs(cues).flatMap((p) => { const bits = p.t.match(/[^。！？!?]+[。！？!?]*/g) || [p.t]; return bits.map((t, i) => ({ s: i ? null : p.s, at: p, t: t.trim() })); }).filter((x) => x.t.length >= 8);
  if (cues.some((c) => c.s != null)) for (const x of all) { if (x.s != null) continue; const key = x.t.replace(/[，。！？!?\s]/g, '').slice(0, 6), hit = cues.find((c) => c.s >= x.at.s && c.t.replace(/[，。！？!?\s]/g, '').includes(key)); x.s = (hit || x.at).s; }
  n ||= Math.max(3, Math.min(10, Math.round(all.length / 6))); if (all.length <= 3) return [];
  const freq = new Map(); for (const x of all) for (const w of new Set(words(x.t))) if (!DULL.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  all.forEach((x, i) => { const w = [...new Set(words(x.t))].filter((k) => freq.get(k) > 1), len = x.t.length; x.i = i; x.n = w.reduce((a, k) => a + Math.log(freq.get(k)), 0) / Math.sqrt(8 + len) * (len > 90 ? .6 : len < 12 ? .7 : 1) + (/重點|关键|關鍵|記得|记得|注意|最重要|總之|总之|結論|结论|第[一二三四五]|首先|最後|最后|important|remember|key|first|finally/i.test(x.t) ? .5 : 0); });
  const part = Math.ceil(all.length / Math.ceil(n / 2)), got = new Set(); for (let i = 0; i < all.length; i += part) all.slice(i, i + part).sort((a, b) => b.n - a.n).slice(0, 2).forEach((x) => got.add(x));
  return [...got].sort((a, b) => b.n - a.n).slice(0, n).sort((a, b) => a.i - b.i).map((x) => ({ s: x.s, t: x.t.replace(/[，,；;]$/, '') }));
}
export const clock = (t) => { const s = Math.max(0, Math.floor(t)), p = (n) => String(n).padStart(2, '0'); return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
const stamp = (s) => (s == null ? '' : '[' + clock(s) + '](#t=' + Math.floor(s) + ') ');
/** 字幕是別人寫的字，不讓它變成標題、連結、清單或公式 */
const quiet = (t) => t.replace(/[\\`*_~\]<>$#|=]/g, '\\$&').replace(/^(\d+)([.)])/, '$1\\$2').replace(/^([-+])(?=\s)/, '\\$1');
export function toNote({ cues, words: w = { key: '重點', all: '逐字稿' }, most = 58000 }) {
  const top = pick(cues), head = top.length ? '## ' + w.key + '\n\n' + top.map((x) => '- ' + stamp(x.s) + quiet(x.t)).join('\n') + '\n\n' : ''; let body = '## ' + w.all, cut = null;
  for (const p of paragraphs(cues)) { const t = '\n\n' + stamp(p.s) + quiet(p.t); if (head.length + body.length + t.length > most) { cut = p.s ?? -1; break; } body += t; } return { body: head + body, cut };
}
/** 影片連結 → { url, site, vid, p, at } */
export function site(url) {
  let u; try { u = new URL(url); } catch { return null; } if (u.protocol !== 'https:') return null;
  const h = u.hostname.replace(/^(www|m|music)\./, ''), at = +/^(\d+)s?$/.exec(u.searchParams.get('t') || u.searchParams.get('start') || '')?.[1] || 0, more = at ? { at } : {}, id = /^[\w-]{11}$/;
  if (h === 'youtu.be' || h === 'youtube.com' || h === 'youtube-nocookie.com') { const seg = u.pathname.split('/').filter(Boolean), vid = h === 'youtu.be' ? seg[0] : /^(embed|shorts|live)$/.test(seg[0]) ? seg[1] : u.searchParams.get('v'); if (id.test(vid || '')) return { url, site: 'youtube', vid, ...more }; }
  if (h === 'b23.tv' || h === 'bili2233.cn') return { url, site: 'bili' };
  if (h === 'bilibili.com') { const m = /\/(BV[a-zA-Z0-9]{10}|av\d+)/i.exec(u.pathname); if (m) return { url, site: 'bili', vid: m[1], p: Math.max(1, +u.searchParams.get('p') || 1), ...more }; }
  return { url, site: '' };
}
