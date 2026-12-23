// 生活七樣共用的小零件：做事並回報結果、分享文字、讓螢幕亮著、剩幾天的說法、分頁列、底部一排按鈕。
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { usePane, link } from '../../../core/router.mjs';
import { addDays, diffDays, fmtRelDay, today, toDate } from '../../../core/time.mjs';
import { Btn, Empty, Icon, Page, Seg, Spinner, copyText, cx, loadCSS, toast } from '../../../core/ui.mjs';

loadCSS(new URL('./life.css', import.meta.url).href);

/** 做一件事：成功說一句（可以復原），失敗把白話原因講出來。回傳結果，失敗回 null */
export async function attempt(run, text, opts = {}) {
  try {
    const r = await run(), say = typeof text === 'function' ? text(r) : text;
    if (say) toast(say, { undo: true, ...opts });
    return r ?? true;
  } catch (e) { console.warn(e); toast(e.message || '沒有成功，再試一次', { tone: 'bad' }); return null; }
}

/** 手機叫出分享選單，其他的複製起來 */
export async function shareText(text, title) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  toast(await copyText(text) ? '已複製，貼到聊天室就好' : '複製不了，長按文字自己選取', { icon: 'copy' });
}

/** 在廚房、賣場用的時候螢幕不要自己暗掉。回傳現在有沒有做到 */
export function useAwake(on) {
  const [held, set] = useState(false);
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    let lock = null, live = true;
    const ask = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (!live) { l.release(); return; } lock = l; set(true); l.addEventListener('release', () => set(false)); }, () => set(false)); };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { live = false; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}); };
  }, [on]);
  return held;
}

/** 存起來的顏色：自己挑的是 #色碼，範例用的是色調名稱 */
export const inkOf = (c) => (!c ? undefined : /^(?:#|rgb|hsl|var)/.test(c) ? c : `var(--${c})`);
export const daysTo = (date, from = today()) => (date ? diffDays(from, date) : null);
/** 剩幾天的說法 */
export function leftText(n, { today: now = '今天到期', done = '過了', left = '剩' } = {}) {
  if (n === null || n === undefined) return '';
  return n === 0 ? now : n < 0 ? `${done} ${-n} 天` : n === 1 ? '明天到期' : n < 60 ? `${left} ${n} 天` : n < 730 ? `${left} ${Math.round(n / 30.4)} 個月` : `${left} ${Math.round(n / 365)} 年`;
}
/** 12/30、2027/3/5：清單上的短日期 */
export function shortDate(d) { const x = toDate(d); if (!x) return ''; const y = x.getFullYear() === new Date().getFullYear() ? '' : x.getFullYear() + '/'; return `${y}${x.getMonth() + 1}/${x.getDate()}`; }
export const relDate = (d) => (d ? fmtRelDay(d) : '');
export const inDays = (n, from = today()) => addDays(from, n);
export const chunk = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };
export const uid = () => Math.random().toString(36).slice(2, 10);
export const money = (n, cur = 'NT$') => (n === null || n === undefined || n === '' ? '' : `${cur}${Math.round(n).toLocaleString('en-US')}`);
export const sum = (list, get) => list.reduce((n, x) => n + (Number(get(x)) || 0), 0);
export const groupBy = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

/** 模組上方的分頁：list 是 [[路徑, 名稱, 數量?]]，第一個路徑是空字串代表首頁 */
export function Tabs({ base, value = '', list, label = '分頁' }) {
  const pane = usePane();
  return html`<${Seg} block label=${label} value=${value} onChange=${(v) => pane.go(link(base, v ? [v] : []), { replace: true })} options=${list.map(([v, name, count]) => ({ v, label: name, count: count || undefined }))} />`;
}
/** 面板最下面的一排：左邊次要、右邊一顆主要的 */
export const Foot = ({ ok, busy, disabled, onOk, icon, left, children }) => html`<footer class="lf-foot">${left}${children}${ok && html`<${Btn} kind="primary" size="l" class="lf-ok" icon=${icon} busy=${busy} disabled=${disabled} onClick=${onOk}>${ok}</${Btn}>`}</footer>`;
/** 一行小字，前面一個圖示 */
export const Hint = ({ icon, children, tone, class: c }) => html`<p class=${cx('lf-hint', tone && 't-' + tone, c)}>${icon && html`<${Icon} n=${icon} />`}<span>${children}</span></p>`;
export { cx };

const loaded = new Map();
/** 用到才載入的一頁：load 是固定的函式（寫在元件外），回傳元件 */
export function Lazy({ load, ...props }) {
  const [, tick] = useState(0), [bad, setBad] = useState(null), C = loaded.get(load);
  useEffect(() => { if (loaded.has(load)) return; let live = true; setBad(null); load().then((x) => { loaded.set(load, x); if (live) tick((n) => n + 1); }, (e) => { console.error(e); if (live) setBad(e); }); return () => { live = false; }; }, [load]);
  if (C) return html`<${C} ...${props} />`;
  return bad ? html`<${Page} title="沒有打開" back=${true}><${Empty} icon="cloud-off" title="這一頁沒有載入成功" text="可能是網路斷了，連上之後再試一次。" action=${html`<${Btn} icon="refresh-cw" onClick=${() => location.reload()}>重新整理</${Btn}>`} /></${Page}>` : html`<div class="lf-wait"><${Spinner} /></div>`;
}
/** 找不到這一筆時的整頁 */
export const Gone = ({ what = '這一筆', home }) => html`<${Page} title="找不到" back=${true}><${Empty} icon="search" title=${`找不到${what}`} text="可能已經刪掉了，可以到垃圾桶找找看。" action=${html`<${Btn} href=${home}>回首頁</${Btn}>`} /></${Page}>`;
