// 查找、收藏、書籤共用：把伺服器給的「一則訊息的摘要」（warmth_link__lite）畫出來，點了回到原來的地方。
//   { id, room, at, kind, sender, mine, who, text, thread, of, thumb, name, mime, size, dur, rec, app, item, sid, card, n, place }
import { h, icon, pic, btn, name, avatar, time } from './kit.mjs';
import { rpc, gist } from './net.mjs';

/** 停手一下才做（打字搜尋） */
export const wait = (fn, ms) => { let t = 0; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
const isPhoto = (r) => r.kind === 'image' || (r.kind === 'asset' && /^(image|video)\//.test(r.mime || ''));
export const isVideo = (r) => /^video\//.test(r.mime || '');
const isVoice = (r) => r.kind === 'voice' || (r.kind === 'asset' && /^audio\//.test(r.mime || '') && (r.rec || r.name === '語音訊息'));
const ICON = (r) => (isVideo(r) ? 'film' : isPhoto(r) ? 'image' : isVoice(r) ? 'mic' : /^audio\//.test(r.mime || '') ? 'music' : r.kind === 'asset' ? 'file' : r.kind === 'sticker' ? 'smile-plus' : r.kind === 'card' ? 'layers' : 'message-square');
/** 一句話說這則是什麼 */
export const label = (r) => (r.kind === 'image' ? '圖片' : r.kind === 'sticker' ? '表情' : isVoice(r) ? r.text || '語音訊息' : r.kind === 'asset' ? (isVideo(r) ? '影片' : isPhoto(r) ? '圖片' : r.name || '檔案') : gist(r.text) || '訊息');
export const facts = (r) => [r.dur && time.track(r.dur), r.size && !isPhoto(r) && !isVoice(r) && size(r.size)].filter(Boolean).join('・');
export const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
/** 把符合的字標出來 */
export function mark(text, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return text;
  const out = [], low = text.toLowerCase(); let i = 0;
  while (i < text.length) { let at = -1, w = ''; for (const x of words) { const p = low.indexOf(x, i); if (p >= 0 && (at < 0 || p < at || (p === at && x.length > w.length))) { at = p; w = x; } } if (at < 0) break; if (at > i) out.push(text.slice(i, at)); out.push(h('mark', text.slice(at, at + w.length))); i = at + w.length; }
  out.push(text.slice(i)); return out;
}
/** 小圖。沒有縮圖的（很早以前傳的）看得到才去拿原圖 */
export const thumb = (r, o = {}) => pic(r.thumb || (isVideo(r) ? () => Promise.reject(new Error('沒有縮圖')) : () => full(r)), { ...o, class: 'fd-pic' });
/** 原圖或原檔的網址 */
export async function full(r) {
  if (r.kind === 'image') { const x = await rpc('messages', { p_room: r.thread || r.room, p_after: r.id - 1, p_limit: 1 }), m = x.messages[0]; if (m?.id !== r.id || !m.meta?.img) throw new Error('原訊息已收回'); return m.meta.img; }
  const f = await rpc('asset', { p_id: r.id }); return URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data.replace(/\s/g, '')), (c) => c.charCodeAt(0))], { type: f.mime }));
}
/** 回到那一則：在聊天室裡由 jump 處理，其他地方打開那個聊天室 */
export function goTo(r, jump) { if (jump) return jump(r); window.WOS?.go('Link.html#room=' + r.room + '&msg=' + r.id + (r.thread ? '&thread=' + r.thread : '')); }
/** 左邊的一小塊：圖片給縮圖，檔案給圖示，文字不給 */
export const lead = (r) => (isPhoto(r) ? thumb(r, { key: 'p' }) : ['text', 'bot'].includes(r.kind) ? null : h('span.fd-ic', { key: 'i' }, icon(ICON(r))));
/** 看圖：左右滑，下面一顆回到聊天 */
export const look = (stage, rows, i, jump) => stage.viewer(rows.map((r) => ({ src: isVideo(r) ? r.thumb || '' : () => full(r), text: r.who + '・' + time.at(r.at) })), i, { actions: [{ icon: 'message-square', label: '在聊天中查看', run: (_, n, l) => { l.close(); goTo(rows[n], jump); } }] });
/** 捲到底接著載入 */
export function more(fn) {
  const b = btn('載入更多', () => fn(), { key: 'more', block: true }); if (!('IntersectionObserver' in window)) return h('div.fd-more', { key: 'more' }, b);
  const el = h('div.fd-more', { key: 'more' }, h('p.so-wait', '載入中…')), io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: '400px' }); io.observe(el); return el;
}
/** 清單的一列：頭像、名字、時間、內容 */
export const line = (r, { q, person, onclick, place } = {}) => h('button.fd-row', { key: r.id, onclick }, person && avatar(person, 40),
  h('span.tx', h('small', name(r.mine ? '我' : r.who), place && r.place && h('i', r.place), h('time', time.stamp(r.at))), h('span.ct', !['text', 'bot'].includes(r.kind) && icon(ICON(r)), h('b', { 'data-no-hans': '' }, mark(label(r), q)), facts(r) && h('i', facts(r)))));
