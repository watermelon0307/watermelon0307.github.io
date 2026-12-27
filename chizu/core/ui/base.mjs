// 基本元件。圖示是 Lucide 線條（名稱見 icons/names.json；沿用舊名稱也認得）；顏色 tone：cheese caramel taro matcha strawberry sea cocoa red gray ai（或 ok warn bad info）
import { Art } from './face.mjs';
import { html, Component, useState, useRef, useLayoutEffect } from '../lib.mjs';
import { cx } from './hooks.mjs';
import { useBlobUrl } from '../blobs.mjs';
import { BRANDS } from '../../icons/brands.mjs';

export const SPRITE = new URL('../../icons/sprite.svg', import.meta.url).pathname, LOGOS = new URL('../../icons/brands.svg', import.meta.url).pathname;
// 只引用目前文件已內嵌的圖形。其他圖示與舊版外殼仍使用完整圖庫。
const startIcons = new Set(Array.from(globalThis.document?.getElementById?.('cz-start-icons')?.children || [], el => el.id));
const isEmoji = (s) => typeof s === 'string' && /[^\x00-\x7F]/.test(s);
// n：圖示名稱，或使用者自己選的表情符號　fill：填滿（評分的星星、收藏的愛心這類「有／沒有」的狀態）
export function Icon({ n, size, class: c, title, style, fill }) {
  if (!n) return null;
  const st = size ? { ...style, '--ic': size + 'px' } : style;
  if (isEmoji(n)) return html`<span class=${cx('ic ic-emoji', c)} style=${st} role=${title ? 'img' : undefined} aria-label=${title} aria-hidden=${title ? undefined : 'true'}>${n}</span>`;
  const id = 'cz-i-' + n;
  return html`<svg class=${cx('ic', fill && 'is-fill', c)} style=${st} role=${title ? 'img' : undefined} aria-label=${title} aria-hidden=${title ? undefined : 'true'}><use href=${startIcons.has(id) ? '#' + id : SPRITE + '#' + n} /></svg>`;
}
// 其他服務的標誌（連接頁用）；沒有收錄的用名字第一個字
export const Brand = ({ id, name = '', size = 22, class: c }) => (BRANDS.has(id) ? html`<svg class=${cx('ic cz-logo', c)} style=${{ '--ic': size + 'px' }} aria-hidden="true"><use href=${LOGOS + '#' + id} /></svg>` : html`<span class=${cx('cz-logo is-text', c)} style=${{ '--ic': size + 'px' }} aria-hidden="true">${[...(name || id || '？')][0].toUpperCase()}</span>`);
export const Spinner = ({ size = 18, label = '處理中' }) => html`<span class="cz-spin" style=${{ '--ic': size + 'px' }} role="status" aria-label=${label}><i /><i /><i /></span>`;

// kind：primary（起司黃，一頁最多一個）soft（細框）plain（純文字）danger glass　size：s m l
export function Btn({ kind = 'soft', size = 'm', icon, iconEnd, busy, disabled, block, class: c, children, type = 'button', ...p }) {
  return html`<button type=${type} class=${cx('cz-btn', 'is-' + kind, 'sz-' + size, block && 'is-block', busy && 'is-busy', !children && 'is-icon', c)} disabled=${disabled || busy} ...${p}>${busy ? html`<${Spinner} size=${16} />` : icon && html`<${Icon} n=${icon} />`}${children && html`<span>${children}</span>`}${iconEnd && html`<${Icon} n=${iconEnd} />`}</button>`;
}
// 圖示按鈕一定要給 label（讀螢幕與滑過提示都用它）
export function IconBtn({ n, label, on, badge, size = 'm', kind = 'plain', class: c, ...p }) {
  return html`<button type="button" class=${cx('cz-ib', 'is-' + kind, 'sz-' + size, on && 'is-on', c)} aria-label=${label} title=${label} aria-pressed=${on === undefined ? undefined : !!on} ...${p}><${Icon} n=${n} />${badge ? html`<b class="cz-badge">${badge === true ? '' : badge}</b>` : null}</button>`;
}
export const Chip = ({ icon, tone, color, on, onClick, onRemove, children, class: c, ...p }) => html`<${onClick ? 'button' : 'span'} type=${onClick ? 'button' : undefined} class=${cx('cz-chip', tone && 't-' + tone, on && 'is-on', c)} style=${color ? { '--tc': color } : undefined} aria-pressed=${onClick && on !== undefined ? !!on : undefined} onClick=${onClick} ...${p}>${icon && html`<${Icon} n=${icon} />`}<span>${children}</span>${onRemove && html`<button type="button" class="cz-chip-x" aria-label="移除" onClick=${(e) => { e.stopPropagation(); onRemove(); }}><${Icon} n="x" /></button>`}</${onClick ? 'button' : 'span'}>`;
export const Dot = ({ color, tone, class: c }) => html`<i class=${cx('cz-dot', tone && 't-' + tone, c)} style=${color ? { background: color } : undefined} />`;
export const Kbd = ({ children }) => html`<kbd class="cz-kbd">${children}</kbd>`;
export const Avatar = ({ name = '', src, size = 32, color }) => { const u = useBlobUrl(src); return html`<span class="cz-ava" style=${{ '--av': size + 'px', background: u ? undefined : color }} aria-hidden="true">${u ? html`<img src=${u} alt="" />` : [...(name.trim() || '？')][0]}</span>`; };
// 圖片：id 可以是 blob id 或網址
export const Img = ({ id, alt = '', class: c, ...p }) => { const u = useBlobUrl(id); return u ? html`<img class=${c} src=${u} alt=${alt} loading="lazy" decoding="async" ...${p} />` : html`<span class=${cx('cz-img-wait', c)} />`; };

export const Card = ({ tone, as = 'section', pad = true, class: c, children, ...p }) => html`<${as} class=${cx('cz-card', tone && 't-' + tone, !pad && 'no-pad', p.onClick && 'is-tap', c)} ...${p}>${children}</${as}>`;
// 清單列：左圖示、標題＋副標、右側資訊。onClick 整列可按；end 放右邊的控制項
export function Row({ icon, lead, title, sub, meta, end, onClick, href, on, tone, class: c, children, ...p }) {
  const T = href ? 'a' : onClick ? 'button' : 'div';
  const main = html`<${T} type=${T === 'button' ? 'button' : undefined} href=${href} class="cz-row-main" onClick=${onClick}>${lead || (icon && html`<span class=${cx('cz-row-ic', tone && 't-' + tone)}><${Icon} n=${icon} /></span>`)}<span class="cz-row-tx"><b>${title}</b>${sub && html`<small>${sub}</small>`}</span>${meta && html`<span class="cz-row-meta">${meta}</span>`}</${T}>`;
  return html`<div class=${cx('cz-row', on && 'is-on', (onClick || href) && 'is-tap', c)} ...${p}>${main}${end && html`<div class="cz-row-end">${end}</div>`}${children}</div>`;
}
export const List = ({ children, class: c, ...p }) => html`<div class=${cx('cz-list', c)} ...${p}>${children}</div>`;
export const Section = ({ title, note, action, children, class: c, ...p }) => html`<section class=${cx('cz-sec', c)} ...${p}>${(title || action) && html`<header><h2>${title}</h2>${note && html`<span class="cz-side">${note}</span>`}<span class="sp" />${action}</header>`}${children}</section>`;
// 空狀態：說明現在是空的、下一步能做什麼。art 可以放 <Chizu> 或小插圖
export const Empty = ({ art, icon, scene, title, text, action, small }) => html`<div class=${cx('cz-empty', small && 'is-small')}>${art || (small && !scene ? icon && html`<span class="cz-empty-ic"><${Icon} n=${icon} size=${24} /></span>` : (icon || scene) && html`<${Art} scene=${scene} icon=${icon} size=${small ? 88 : 120} />`)}<b>${title}</b>${text && html`<p>${text}</p>`}${action && html`<div class="cz-empty-act">${action}</div>`}</div>`;
export const Progress = ({ value = 0, max = 1, tone, label, class: c }) => { const v = Math.max(0, Math.min(1, max ? value / max : 0)); return html`<div class=${cx('cz-prog', tone && 't-' + tone, c)} role="progressbar" aria-valuenow=${Math.round(v * 100)} aria-valuemin="0" aria-valuemax="100" aria-label=${label} style=${{ '--p': v }}><i /></div>`; };
export const Ring = ({ value = 0, max = 1, size = 44, width = 5, tone, children }) => { const v = Math.max(0, Math.min(1, max ? value / max : 0)), r = (size - width) / 2, len = 2 * Math.PI * r; return html`<span class=${cx('cz-ring', tone && 't-' + tone)} style=${{ width: size + 'px', height: size + 'px' }}><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="bg" cx=${size / 2} cy=${size / 2} r=${r} stroke-width=${width} /><circle class="fg" cx=${size / 2} cy=${size / 2} r=${r} stroke-width=${width} stroke-dasharray=${len} stroke-dashoffset=${len * (1 - v)} transform="rotate(-90 ${size / 2} ${size / 2})" /></svg>${children && html`<span>${children}</span>`}</span>`; };
export const Skeleton = ({ lines = 3 }) => html`<div class="cz-skel" aria-hidden="true">${Array.from({ length: lines }, (_, i) => html`<i key=${i} style=${{ width: [92, 78, 85, 60][i % 4] + '%' }} />`)}</div>`;
export const Note = ({ tone = 'info', icon, children, action }) => html`<div class=${cx('cz-note', 't-' + tone)} role=${tone === 'bad' ? 'alert' : 'note'}><${Icon} n=${icon || { info: 'info', warn: 'warning', bad: 'warning-circle', ok: 'check-circle' }[tone] || 'info'} /><div>${children}</div>${action}</div>`;
// 圖示方塊：表單與面板標題左邊的那一塊。main＝起司黃底（一個畫面最多一個）
export const Tile = ({ n, tone, main, size = 44, class: c }) => html`<span class=${cx('cz-tile', main && 'is-main', tone && 't-' + tone, c)} style=${size === 44 ? undefined : { '--sz': size + 'px' }} aria-hidden="true"><${Icon} n=${n} /></span>`;
// 日程分類：小圓點加名稱
export const Cat = ({ id, children }) => html`<span class=${'cz-cat c-' + (id || 'other')}>${children}</span>`;
export const Hand = ({ children, class: c }) => html`<span class=${cx('cz-hand', c)}>${children}</span>`;

// 一塊畫面壞掉不連累其他部分：顯示白話說明和「再試一次」
export class Guard extends Component {
  constructor(p) { super(p); this.state = { e: null }; }
  componentDidCatch(e) { console.error(e); this.setState({ e }); this.props.onError?.(e); }
  render({ children, name }) { const { e } = this.state; return e ? html`<div class="cz-guard"><${Empty} icon="warning-circle" title=${`${name || '這一塊'}暫時打不開`} text=${String(e.message || e).slice(0, 160)} action=${html`<${Btn} icon="arrow-clockwise" onClick=${() => this.setState({ e: null })}>再試一次</${Btn}>`} /></div>` : children; }
}
// 文字太長時收合，可以展開
export function Clamp({ lines = 3, children, class: c }) { const r = useRef(), [open, set] = useState(false), [more, setMore] = useState(false); useLayoutEffect(() => { const el = r.current; if (el && !open) setMore(el.scrollHeight > el.clientHeight + 2); }, [children, open]); return html`<div class=${cx('cz-clamp', c)}><div ref=${r} class=${open ? '' : 'is-cut'} style=${{ '--ln': lines }}>${children}</div>${(more || open) && html`<button type="button" class="cz-more" onClick=${() => set(!open)}>${open ? '收起' : '看全部'}</button>`}</div>`; }
