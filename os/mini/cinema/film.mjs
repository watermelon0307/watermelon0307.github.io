// 一場放映的片子從哪裡來。大家看的是同一部，畫面各自放：
//   { t:'yt', id, s }        YouTube 嵌入播放器（能跟著一起播、停、跳）
//   { t:'bili', bv|av, p, s } B 站嵌入播放器（只能對時間，不能遙控）
//   { t:'dy', id }           抖音嵌入播放器（同上）
//   { t:'url', u }           可以直接放的影片網址
//   { t:'file', n, size, len, sum } 每個人手上都有的檔案；檔案不會上傳，只比對是不是同一個
//   { t:'chat', id, mime, n } 這個聊天室裡傳過的影片
//   { t:'ext', u }           放不進來的網站：各自打開，用同一個時鐘
// 連結認得的樣子跟「一起看片」（os/watch.js）一樣。
import { rpc } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
const hms = (s) => { const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(s || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const secs = (s) => (/^[\d.]+$/.test(s || '') ? Math.floor(+s) : hms(s));
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const VIDEO = /\.(mp4|webm|ogv|ogg|mov|m4v|m3u8)$/i;

/** 貼上來的字：{ src, title }；看不懂回 null；{ no: 原因 } 是認得但放不進來 */
export function read(text) {
  const raw = String(text || '').replace(/[\u200b-\u200f\ufeff]/g, '').trim(); if (!raw) return null;
  let url = /https?:\/\/[^\s<>"'「」『』【】（），。、；：！？]+/i.exec(raw)?.[0] || '', found = url;
  if (!url) { const m = /(?:^|[\s】」』）:：])((?:[\w-]+\.)*(?:bilibili\.com|youtube\.com|youtu\.be|douyin\.com|iesdouyin\.com)\/[^\s<>"'「」『』【】（）]*)/i.exec(raw); if (m) { found = m[1]; url = 'https://' + found; } }
  const alone = !url && (/(?:^|[^0-9A-Za-z])(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i.exec(raw)?.[1] || /^av(\d{1,12})$/i.exec(raw)?.[0]);
  if (alone) { found = alone; url = 'https://www.bilibili.com/video/' + alone; }
  let u; try { u = new URL(url); } catch { return null; }
  const at = raw.indexOf(found), title = name(raw.slice(0, Math.max(0, at))) || name(raw.slice(at + found.length)), host = u.hostname.toLowerCase(), q = u.searchParams, path = u.pathname; let src = null;
  if (/(^|\.)(youtube(-nocookie)?\.com|youtu\.be)$/.test(host)) {
    const id = host.endsWith('youtu.be') ? path.slice(1, 12) : q.get('v') || /\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(path)?.[1] || '';
    if (/^[\w-]{11}$/.test(id)) src = { t: 'yt', id, s: secs(q.get('t') || q.get('start')) || undefined };
  } else if (/(^|\.)bilibili\.com$/.test(host)) {
    const bv = /\/(?:video\/)?(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i.exec(path)?.[1] || q.get('bvid'), av = /\/video\/av(\d+)/i.exec(path)?.[1] || q.get('aid'), p = Math.max(1, parseInt(q.get('p') || q.get('page'), 10) || 1);
    if (bv || av) src = { t: 'bili', ...(bv ? { bv: 'BV' + bv.slice(2) } : { av }), p: p > 1 ? p : undefined, s: secs(q.get('t')) || undefined };
  } else if (/(^|\.)(b23\.tv|bili2233\.cn)$/.test(host)) return { no: '這是 B 站的短網址。打開之後，複製網址列上 bilibili.com/video/BV… 那一串再貼。', title };
  else if (/(^|\.)(douyin\.com|iesdouyin\.com)$/.test(host)) {
    const id = /\/(?:share\/)?video\/(\d{15,21})/.exec(path)?.[1] || /[?&](?:modal_id|vid|aweme_id|item_id)=(\d{15,21})/.exec(u.search)?.[1]; if (id) src = { t: 'dy', id };
    else if (host === 'v.douyin.com') return { no: '這是抖音的短網址。打開之後，複製 douyin.com/video/… 那一串再貼。', title };
  } else if (VIDEO.test(path)) src = { t: 'url', u: u.href.replace(/^http:/, location.protocol === 'https:' ? 'https:' : 'http:') };
  src ||= { t: 'ext', u: u.href };
  for (const k in src) if (src[k] === undefined) delete src[k];
  return { src, title: title || (src.t === 'url' ? name(decodeURIComponent(path.split('/').pop().replace(VIDEO, '').replace(/%(?![0-9a-f]{2})/gi, '%25')).replace(/[_+]+/g, ' ')) : '') };
}
/** 分享文字裡的片名：去掉括號、站名、後面跟著的一串話 */
function name(s) {
  let t = clip(s, 200).replace(/^【([\s\S]+)】$/, '$1').replace(/^《([^》]+)》.*$/, '$1').replace(/[\s\-_|｜]*(哔哩哔哩|嗶哩嗶哩|bilibili)\s*$/gi, '').replace(/\s*[-|｜]\s*YouTube\s*$/i, '').replace(/^[\s,，。:：]+|[\s,，。:：]+$/g, '').trim();
  return t.length >= 2 && !/^https?:/i.test(t) ? t.slice(0, 60) : '';
}

export const link = (s) => (!s ? '' : s.t === 'yt' ? 'https://www.youtube.com/watch?v=' + s.id : s.t === 'bili' ? 'https://www.bilibili.com/video/' + (s.bv || 'av' + s.av) + (s.p ? '?p=' + s.p : '') : s.t === 'dy' ? 'https://www.douyin.com/video/' + s.id : s.u || '');
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^(www|m)\./, ''); } catch { return '別的網站'; } };
export const site = (s) => ({ yt: 'YouTube', bili: 'B 站', dy: '抖音', file: '各自的檔案', chat: '聊天裡的影片' })[s?.t] || (s ? hostOf(s.u) : '');
/** 能不能跟著一起播、停、跳；不行的只有同一個時鐘 */
export const steer = (s) => ['yt', 'url', 'file', 'chat'].includes(s?.t);
export const embed = (s, at = 0, go = false) => s.t === 'bili' ? 'https://player.bilibili.com/player.html?isOutside=true&' + (s.bv ? 'bvid=' + encodeURIComponent(s.bv) : 'aid=' + encodeURIComponent(s.av)) + '&p=' + (s.p || 1) + '&autoplay=' + (go ? 1 : 0) + '&high_quality=1' + (at > 1 ? '&t=' + Math.floor(at) : '')
  : s.t === 'dy' ? 'https://open.douyin.com/player/video?vid=' + encodeURIComponent(s.id) + '&autoplay=' + (go ? 1 : 0) : 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(s.id) + '?enablejsapi=1&playsinline=1&rel=0&modestbranding=1&origin=' + encodeURIComponent(location.origin) + (at > 1 ? '&start=' + Math.floor(at) : '');

/** YouTube 的片名、作者（公開的 oEmbed，拿不到就讓人自己打） */
export async function about(src) {
  if (src?.t !== 'yt') return null; const c = new AbortController(), t = setTimeout(() => c.abort(), 4000);
  try { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(link(src)), { signal: c.signal }); if (!r.ok) return null; const d = await r.json(); return { title: name(d.title) || clip(d.title, 60), by: clip(d.author_name, 60) }; } catch { return null; } finally { clearTimeout(t); }
}

// ---------- 聊天裡傳過的影片（5 MB 以內的短片） ----------
export async function clips(room, before = null) {
  const r = await rpc('seek', { p_room: room, p_query: '', p_opts: { type: 'video' }, p_before: before });
  return { next: r.next, list: (r.hits || []).filter((x) => /^video\//.test(x.mime || '')).map((x) => ({ id: x.id, title: clip((x.name || '').replace(/\.[^.]+$/, ''), 60) || x.by + '傳的影片', by: x.by, at: Date.parse(x.at), mime: x.mime, size: x.size })) };
}
const bytes = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
/** 拿下來一次就留在這台裝置，下次不用再傳 */
export async function chatClip(s) {
  const key = 'film:chat:' + s.id, old = await vault.get('blob', key); if (old?.b) return old.b;
  const r = await rpc('asset', { p_id: +s.id }); if (!r?.data) throw Object.assign(new Error('聊天裡的那部影片已經不在了。'), { code: 'LINK_GONE' });
  const b = new Blob([bytes(r.data)], { type: s.mime || r.mime || 'video/mp4' }); vault.set('blob', key, { b, at: Date.now() }); return b;
}

// ---------- 每個人手上的檔案 ----------
const BIT = 262144, hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** 指紋：大小，加上頭、中、尾三段的雜湊。幾 GB 的檔案也只讀不到 1 MB */
export async function print(file) {
  const mid = Math.max(0, Math.floor(file.size / 2) - BIT / 2), parts = file.size <= BIT * 3 ? [file] : [file.slice(0, BIT), file.slice(mid, mid + BIT), file.slice(file.size - BIT)], b = await new Blob([String(file.size) + '|', ...parts]).arrayBuffer();
  if (crypto.subtle) return hex(await crypto.subtle.digest('SHA-256', b)).slice(0, 32); let a = 2166136261, c = 5381; for (const x of new Uint8Array(b)) { a = Math.imul(a ^ x, 16777619); c = (Math.imul(c, 33) + x) | 0; } return hex(new Uint32Array([a, c]).buffer);
}
/** 讀片長與比例。讀不出來丟錯 */
export const probe = (file) => new Promise((ok, no) => {
  const v = document.createElement('video'), u = URL.createObjectURL(file), end = (fn, x) => { clearTimeout(t); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); fn(x); }, bad = () => end(no, Object.assign(new Error('這個檔案在這台裝置上放不出來，換成 mp4 再試。'), { code: 'LINK_BAD' })), t = setTimeout(bad, 12000);
  v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.onerror = bad;
  v.onloadedmetadata = () => { const got = () => end(ok, { len: Math.round(v.duration * 1000), ratio: v.videoWidth && v.videoHeight ? Math.round(v.videoWidth / v.videoHeight * 1000) / 1000 : 0 }); if (Number.isFinite(v.duration)) return got(); v.ondurationchange = () => { if (Number.isFinite(v.duration)) got(); }; v.currentTime = 1e7; };
  v.src = u;
});
export async function mine(file) {
  if (file.type && !/^(video|audio)\//.test(file.type) && !/\.(mkv|mp4|m4v|mov|webm|avi)$/i.test(file.name)) throw Object.assign(new Error('這不是影片檔。'), { code: 'LINK_BAD' });
  const [sum, p] = await Promise.all([print(file), probe(file)]); return { t: 'file', n: clip(file.name, 90), size: file.size, len: p.len, sum, ...(p.ratio ? { r: p.ratio } : {}) };
}
/** 我選的跟這一場的是不是同一部：'same' 一模一樣、'near' 長度一樣、'far' 長度差很多 */
export const compare = (a, b) => (!a?.sum || a.sum === b.sum ? 'same' : Math.abs((a.len || 0) - (b.len || 0)) < 2500 ? 'near' : 'far');
/** 這次打開之後選過的檔案：離開放映廳再進來不用重選（檔案本身不會存起來） */
export const picked = new Map();

// ---------- 字幕檔 ----------
const stamp = (s) => { const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(String(s).trim()); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +('0.' + m[4]) : 0) : NaN; };
export function cues(text) {
  const all = String(text || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), out = [], tidy = (s) => s.replace(/\{[^}]*\}/g, '').replace(/<[^>]+>/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ').replace(/[ \t]+/g, ' ').trim(), add = (s, e, t) => { if (Number.isFinite(s) && t) out.push({ s, e: Number.isFinite(e) ? e : s + 3, t: t.slice(0, 200) }); };
  if (/^\s*\[Script Info\]|\nDialogue:/i.test(all)) for (const l of all.split('\n')) { const m = /^Dialogue:\s*[^,]*,([^,]+),([^,]+),(?:[^,]*,){6}(.*)$/.exec(l); if (m) add(stamp(m[1]), stamp(m[2]), tidy(m[3])); }
  else for (const b of all.split(/\n{2,}/)) { const l = b.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue; const [a, z] = l[i].split('-->'); add(stamp(a), stamp((z || '').trim().split(/\s+/)[0]), tidy(l.slice(i + 1).join('\n'))); }
  return out.sort((a, b) => a.s - b.s).slice(0, 6000);
}
/** 字幕檔常是 Big5 或 GB18030：UTF-8 讀不通的時候挑常用字多的那個 */
export async function subtitle(file) {
  if (file.size > 2e6) throw Object.assign(new Error('這個字幕檔太大了。'), { code: 'LINK_BAD' });
  const b = await file.arrayBuffer(), u = new Uint8Array(b), dec = (e, f) => { try { return new TextDecoder(e, { fatal: f }).decode(b); } catch { return null; } };
  let t = u[0] === 255 && u[1] === 254 ? dec('utf-16le') : u[0] === 254 && u[1] === 255 ? dec('utf-16be') : dec('utf-8', true);
  if (t == null) t = ['big5', 'gb18030'].map((e) => dec(e) || '').map((x) => ({ x, n: (x.match(/[的是不我你了這这在有人們们來来個个說说會会嗎吗]/g) || []).length - (x.match(/\ufffd/g) || []).length * 2 })).sort((a, c) => c.n - a.n)[0].x;
  const got = cues(t); if (!got.length) throw Object.assign(new Error('這個檔案裡沒有讀到字幕。可以用 srt、vtt、ass。'), { code: 'LINK_BAD' });
  return got;
}
