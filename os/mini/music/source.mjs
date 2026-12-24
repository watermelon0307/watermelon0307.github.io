// 一首歌從哪裡來。清單上只記「來源」，每個人的手機自己去拿聲音：
//   { t:'ncm', id }                 網易雲（跟「音樂」用同一個伺服器，os/ncm-client.js）
//   { t:'url', u }                  直接的音檔網址
//   { t:'file', parts:[…], mime }   放進這個聊天室的音檔（一段一段，加起來 10 MB 以內）
//   { t:'chat', id, mime }          這個聊天室裡傳過的音檔或語音
import { rpc, uuid, pid } from '../../social/net.mjs';
import { vault, readData } from '../../social/media.mjs';

export const MOST = 10 * 1024 * 1024;
const PART = 528000, MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', weba: 'audio/webm', webm: 'audio/webm' };
const fail = (code, message) => Object.assign(new Error(message), { code });
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- 網易雲 ----------
const script = (file) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(file, import.meta.url).href; s.onload = ok; s.onerror = () => { s.remove(); no(fail('NET', '音樂來源載入到一半，再試一次')); }; document.head.append(s); });
let loading = null;
/** 網易雲用戶端；第一次用到才載入 */
export function ncm() { if (window.YWNcmClient) return Promise.resolve(window.YWNcmClient); return (loading ||= script('../../ncm-client.js').then(() => window.YWNcmClient, (e) => { loading = null; throw e; })); }
let parsing = null;
const parser = () => (window.WarmthMusicSrc ? Promise.resolve(window.WarmthMusicSrc) : (parsing ||= script('../../music-src.js').then(() => window.WarmthMusicSrc, (e) => { parsing = null; throw e; })));
const cover = (u) => (/^https?:\/\//.test(u || '') ? String(u).replace(/^http:/, 'https:').slice(0, 300) : '');
const song = (x) => ({ title: clip(x.name, 80), artist: clip((x.artists || []).join('、'), 60), album: clip(x.album, 60), ms: Math.round(+x.duration || 0), pic: cover(x.cover), src: { t: 'ncm', id: String(x.id) }, no: !!x.noCopyright });
export async function find(q, signal) { const C = await ncm(), r = await C.search(q, { limit: 30, signal }); return (r.songs || []).map(song); }

/** 輸入框裡的字是什麼：{ kind:'url', … }｜{ kind:'ncm', id, title, artist }｜{ kind:'find', q, title, artist } */
export async function read(text) {
  const raw = String(text || '').trim(), link = /https?:\/\/[^\s<>"「」《》]+/i.exec(raw)?.[0];
  if (!raw) return null;
  if (link) {
    const id = /(?:music\.163\.com|163cn)[^\s]*?[?&/](?:id=|song\/)(\d{3,})/i.exec(link)?.[1], P = (await parser()).parse(raw)[0] || {};
    if (id) return { kind: 'ncm', id, title: P.title || '', artist: P.artist || '' };
    let u; try { u = new URL(link); } catch { u = null; }
    const ext = /\.([a-z0-9]{2,5})$/i.exec(u?.pathname || '')?.[1]?.toLowerCase();
    if (u && MIME[ext]) return { kind: 'url', u: u.href, title: clip(decodeURIComponent((u.pathname.split('/').pop() || '').replace(/\.[a-z0-9]+$/i, '').replace(/%(?![0-9a-f]{2})/gi, '%25')).replace(/[_+]+/g, ' '), 80) || u.hostname };
    if (P.title) return { kind: 'find', q: clip(P.title + ' ' + P.artist, 80), title: P.title, artist: P.artist };
    return { kind: 'no', host: u?.hostname || '' };
  }
  const P = /《|分享|\s[-—–－]\s/.test(raw) ? (await parser()).parse(raw)[0] : null;
  return { kind: 'find', q: clip(P?.title ? P.title + ' ' + P.artist : raw, 80) };
}

// ---------- 檔案 ----------
const typeOf = (f) => { const t = (f.type || '').split(';')[0].toLowerCase(), e = /\.([a-z0-9]+)$/i.exec(f.name || '')?.[1]?.toLowerCase(); return ({ 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/mp3': 'audio/mpeg', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'audio/aacp': 'audio/aac', 'audio/opus': 'audio/ogg', 'video/mp4': 'audio/mp4', 'video/webm': 'audio/webm' })[t] || (Object.values(MIME).includes(t) ? t : MIME[e]) || ''; };
const length = (blob) => new Promise((ok) => {
  const a = new Audio(), u = URL.createObjectURL(blob), done = (n) => { a.removeAttribute('src'); URL.revokeObjectURL(u); ok(n); }, t = setTimeout(() => done(0), 9000);
  a.preload = 'metadata'; a.onerror = () => { clearTimeout(t); done(-1); };
  a.onloadedmetadata = () => { if (Number.isFinite(a.duration)) { clearTimeout(t); done(a.duration); return; } a.ondurationchange = () => { if (Number.isFinite(a.duration)) { clearTimeout(t); done(a.duration); } }; a.currentTime = 1e7; };   // 有些錄音的檔頭沒寫長度，要跳到最後才知道
  a.src = u;
});
/** 檢查一個音檔能不能放：回傳 { title, artist, ms, mime }；不行就丟出看得懂的錯誤 */
export async function check(file) {
  const mime = typeOf(file); if (!mime) throw fail('LINK_BAD', '這種檔案放不出來。用 mp3、m4a、ogg 或 wav。');
  if (file.size > MOST) throw fail('LINK_TOO_BIG', '這個檔案 ' + (file.size / 1048576).toFixed(1) + ' MB。一首最多 10 MB，壓成 mp3 或 m4a 再放。');
  const sec = await length(file); if (sec < 0) throw fail('LINK_BAD', '這個檔案讀不出聲音，可能是有版權保護的格式。');
  const base = String(file.name || '').replace(/\.[^.]+$/, '').replace(/^\d{1,3}[\s._-]+/, '').replace(/_/g, ' '), two = /^(.+?)\s+[-—–]\s+(.+)$/.exec(base);
  return { title: clip(two ? two[2] : base, 80) || '沒有名字的音檔', artist: clip(two ? two[1] : '', 60), ms: Math.round(sec * 1000), mime };
}
/** 分段放進聊天室；onpart(0–1)。中途取消（signal）或失敗會把放到一半的收掉 */
export async function upload(room, file, mime, onpart, signal) {
  const of = Math.max(1, Math.ceil(file.size / PART)), parts = [];
  try {
    for (let i = 0; i < of; i++) {
      if (signal?.aborted) throw fail('CANCEL', '取消了');
      const id = uuid(), data = 'data:' + mime + ';base64,' + (await readData(file.slice(i * PART, (i + 1) * PART))).split(',')[1];
      for (let n = 0; ; n++) { try { await rpc('mini_blob_put', { p_room: room, p_id: id, p_data: data, p_name: clip(file.name, 90) + (of > 1 ? ' ' + (i + 1) + '/' + of : '') }); break; } catch (e) { if (e.code !== 'NET' || n >= 3) throw e; await new Promise((r) => setTimeout(r, 900 * (n + 1))); } }
      parts.push(id); onpart?.((i + 1) / of);
    }
  } catch (e) { for (const id of parts) rpc('mini_blob_drop', { p_id: id }).catch(() => {}); throw e; }
  vault.set('blob', 'song:' + parts[0], { b: file.slice(0, file.size, mime), at: Date.now() });
  return parts;
}
const bytes = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
async function gather(src, onpart) {
  const key = 'song:' + src.parts[0], old = await vault.get('blob', key); if (old?.b) return old.b;
  const out = Array(src.parts.length); let next = 0, got = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < out.length) { const i = next++; for (let n = 0; ; n++) { try { out[i] = bytes((await rpc('mini_blob', { p_id: src.parts[i] })).data.split(',')[1]); break; } catch (e) { if (e.code !== 'NET' || n >= 3) throw e; await new Promise((r) => setTimeout(r, 700 * (n + 1))); } } onpart?.(++got / out.length); } }));
  const b = new Blob(out, { type: src.mime || 'audio/mpeg' }); vault.set('blob', key, { b, at: Date.now() }).then(() => vault.trim('blob', 400)); return b;
}

// ---------- 拿到可以放的網址 ----------
const urls = new Map();   // 來源 → { url, at }；網易雲的網址二十分鐘就過期
const keyOf = (s) => s.t + ':' + (s.id || s.u || s.parts?.[0]);
const LONG = 14 * 60000;
/** 這首歌現在的網址。放不了就丟錯：.code NOPLAY（這個來源放不了這首）或 NET（連不上） */
export async function urlOf(track, { fresh = false, onpart } = {}) {
  const s = track?.data?.src || {}, k = keyOf(s), had = urls.get(k);
  if (had && !fresh && (s.t !== 'ncm' || Date.now() - had.at < LONG)) return had.url;
  let url;
  if (s.t === 'ncm') {
    const C = await ncm(); let r; try { r = await C.playurl(s.id); } catch (e) { throw fail(C.isOffline(e) || e.kind === 'busy' ? 'NET' : 'NOPLAY', C.isOffline(e) ? '音樂來源連不上，等一下會再試' : e.message); }
    if (!r?.url || r.freeTrial) throw fail('NOPLAY', r?.freeTrial ? '這首只能試聽一小段，放不完整' : '網易雲現在不能放這首'); url = location.protocol === 'https:' ? String(r.url).replace(/^http:/, 'https:') : String(r.url);
  } else if (s.t === 'url') url = s.u;
  else if (s.t === 'file') url = URL.createObjectURL(await gather(s, onpart));
  else if (s.t === 'chat') {
    const key = 'song:chat:' + s.id, old = await vault.get('blob', key); let b = old?.b;
    if (!b) { const r = await rpc('asset', { p_id: +s.id }); if (!r?.data) throw fail('NOPLAY', '聊天裡的那個檔案已經不在了'); b = new Blob([bytes(r.data)], { type: s.mime || r.mime || 'audio/mpeg' }); vault.set('blob', key, { b, at: Date.now() }); }
    url = URL.createObjectURL(b);
  } else throw fail('NOPLAY', '這個版本放不了這首，更新之後再試');
  if (had?.url.startsWith('blob:') && had.url !== url) URL.revokeObjectURL(had.url);
  urls.set(k, { url, at: Date.now() }); if (urls.size > 12) { const [ok, o] = urls.entries().next().value; urls.delete(ok); if (o.url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(o.url), 60000); }
  return url;
}

// ---------- 歌詞 ----------
export function lrc(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const times = [...line.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)].map((m) => +m[1] * 60 + +m[2].replace(':', '.')), txt = line.replace(/\[[^\]]*\]/g, '').trim();
    if (txt) for (const t of times) out.push({ t: Math.round(t * 100) / 100, text: txt.slice(0, 200) });
  }
  return out.sort((a, b) => a.t - b.t);
}
const words = new Map();
/** [{ t, text, sub }]；沒有就是 []。拿不到（連不上）也當作沒有，下次再試 */
export async function lyrics(track) {
  if (!track) return []; if (track.body) return lrc(track.body);
  const s = track.data.src || {}; if (s.t !== 'ncm') return [];
  if (words.has(s.id)) return words.get(s.id);
  const kept = await vault.get('kv', 'lrc:' + s.id); if (kept) { words.set(s.id, kept.v); return kept.v; }
  try {
    const r = await (await ncm()).lyric(s.id), main = lrc(r.lrc), sub = new Map(lrc(r.tlyric).map((x) => [x.t, x.text])), v = main.map((x) => (sub.get(x.t) && sub.get(x.t) !== x.text ? { ...x, sub: sub.get(x.t) } : x)).slice(0, 400);
    words.set(s.id, v); vault.set('kv', 'lrc:' + s.id, { v, at: Date.now() }); return v;
  } catch { return []; }
}

// ---------- 這台裝置裡的歌、聊天裡的聲音 ----------
/** 外殼播放器匯入過的歌（只有這台裝置有音檔） */
export function shelf() {
  let A = null; try { A = window.top.__ywAudio; } catch { A = null; }
  try { return (A?.tracks || []).filter((t) => t.blob?.size).map((t) => ({ id: t.id, title: clip(t.name, 80), artist: clip(t.artist === '未知歌手' || t.artist === '本機音樂' ? '' : t.artist, 60), ms: Math.round((+t.duration || 0) * 1000), blob: t.blob, lyrics: t.lyricsText || '' })); } catch { return []; }
}
export async function inChat(room, before = null) {
  const r = await rpc('seek', { p_room: room, p_query: '', p_opts: { type: 'voice' }, p_before: before });
  return { next: r.next, list: (r.hits || []).filter((x) => /^audio\//.test(x.mime || '')).map((x) => ({ id: x.id, title: clip((x.name || '').replace(/\.[^.]+$/, ''), 80) || x.by + '傳的聲音', by: x.by, at: Date.parse(x.at), mime: x.mime, size: x.size })) };
}

// ---------- 我自己的收藏（「音樂」的紅心與歌單） ----------
let shelving = null;
export const mine = () => (window.WarmthShelf ? Promise.resolve(window.WarmthShelf) : (shelving ||= script('../../music-shelf.js').then(() => window.WarmthShelf, (e) => { shelving = null; throw e; })));
/** 收進「音樂」的歌單：只收網易雲的（別人的檔案不會存進你的收藏） */
export async function keepList(name, list) {
  const S = await mine(), ok = list.filter((x) => x.src?.t === 'ncm'); if (!ok.length) throw fail('LINK_BAD', '這裡面沒有網易雲的歌，收不進「音樂」');
  const L = S.addList(name); if (!L.ok) throw fail('LINK_BAD', L.why);
  let n = 0; for (const x of ok) { const r = S.addTo(L.id, { id: +x.src.id, t: x.title, a: x.artist, al: x.album || '', pic: x.pic || '', d: Math.round((x.ms || 0) / 1000) }); if (r?.ok) n++; }
  return n;
}
export const isMine = (x) => x?.author === pid();
