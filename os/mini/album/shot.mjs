// 相冊、願望、收藏都會用到的：一張照片怎麼顯示，日期怎麼寫，誰可以改。
import { h, css, icon, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { wall } from './photo.mjs';

/** 用到照片的小程式，打開時先等這份樣式 */
export const shotCss = () => css(import.meta.url, './shot.css');
export const tint = (x) => (/^#[0-9a-f]{6}$/.test(x?.data.c) ? x.data.c : 'var(--surface2)');
export const by = (app, pid) => (pid === app.me ? '我' : app.room.nameOf(pid));
/** 私聊已經不是好友：只能看，不能再加、改、標記 */
export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;
export const mayEdit = (app, x) => !frozen(app) && (x.author === app.me || app.lead);
export const ratio = (x) => (x.data.w > 0 && x.data.h > 0 ? x.data.w / x.data.h : 4 / 3);
/** '2026-12-14T15:20' → 毫秒（字面上的時間不變，不換算時區） */
export const takenAt = (x) => time.fromInput(x.data.taken) || x.made || 0;
export const dayOf = (x) => (/^\d{4}-\d\d-\d\d/.test(x.data.taken) ? String(x.data.taken) : wall(x.made || Date.now())).slice(0, 10);
export const inOrder = (a, b) => String(a.data.taken || '').localeCompare(String(b.data.taken || '')) || a.made - b.made || (a.id < b.id ? -1 : 1);
/** 兩個日期鍵 → 12 月 14 日至 16 日、11 月至 12 月、2025 年 8 月至 2026 年 1 月 */
export function daysText(a, b) {
  const [y, m, d] = a.split('-').map(Number), [Y, M, D] = b.split('-').map(Number), yr = y === new Date().getFullYear() ? '' : y + ' 年 ';
  return a === b ? yr + m + ' 月 ' + d + ' 日' : y !== Y ? y + ' 年 ' + m + ' 月至 ' + Y + ' 年 ' + M + ' 月' : m !== M ? yr + m + ' 月至 ' + M + ' 月' : yr + m + ' 月 ' + d + ' 日至 ' + D + ' 日';
}

/** 一張照片：先墊平均色，小圖到了先放上去，big＝大的格子再換成大圖。x 是有 data.blob／thumb／c 的東西 */
export function shot(x, big = false, o = {}) {
  const full = x.data.blob, small = x.data.thumb || full;
  return h('span.album-shot', { key: (big ? 'B' : 's') + full, keep: true, class: o.class, style: { background: tint(x), ...o.style }, ref: (el) => queueMicrotask(() => fill(el, small, big && full !== small ? full : null)) });
}
async function fill(el, small, full, again = 0) {
  if (!el.isConnected || (el.__on && !again)) return; el.__on = true; let top = 0;
  const put = async (id, rank) => { const im = h('img', { alt: '' }); im.src = await blobURL(id); await im.decode().catch(() => {}); if (!el.isConnected || rank < top) return; if (!top) el.replaceChildren(); top = rank; el.append(im); requestAnimationFrame(() => im.classList.add('ok')); };
  const jobs = await Promise.allSettled([put(small, 1), full ? put(full, 2) : Promise.reject(new Error('')) ]);
  // 讀不到（斷線、剛好在換圖）：先放一個記號，過幾秒自己再試，還在畫面上才試
  if (jobs.every((j) => j.status === 'rejected') && el.isConnected) { if (!el.firstChild) el.append(icon('image')); if (again < 5) setTimeout(() => fill(el, small, full, again + 1), 4000 * 2 ** again); }
}
