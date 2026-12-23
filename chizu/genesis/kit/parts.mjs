// 元件共用的小東西：圖片、自動封面、可以點的區塊、把文字拆成清單。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { Icon, cx } from '../../core/ui.mjs';
import { rowInfo } from '../scope.mjs';

/** 圖片屬性可以是網址、檔案代號、欄位裡的一串檔案，拿第一個 */
export const srcOf = (v) => { const x = Array.isArray(v) ? v[0] : v; return !x ? '' : typeof x === 'string' ? x.trim() : x.blobId || x.url || ''; };
export const splitList = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : typeof v === 'object' ? [v] : String(v).split(/\s*[、,，\n;；|]\s*/)).map((x) => (x && typeof x === 'object' ? x.title ?? x.name ?? x.label ?? '' : String(x).trim())).filter(Boolean);
export const words = (v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map(words).filter(Boolean).join('、') : typeof v === 'object' ? v.title ?? v.name ?? (v.start ? [v.start, v.end].filter(Boolean).join(' ～ ') : '') : typeof v === 'number' ? num(v) : v === true ? '是' : v === false ? '否' : String(v));
export const num = (n) => (typeof n !== 'number' || !Number.isFinite(n) ? (n === null || n === undefined || n === '' ? '—' : String(n)) : n.toLocaleString('zh-TW', { maximumFractionDigits: 2 }));
export const TONE_CYCLE = ['cheese', 'sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa'];
/** 同一個名字永遠是同一個顏色 */
export const toneFor = (text) => { let h = 0; for (const c of String(text || '')) h = (h * 31 + c.codePointAt(0)) >>> 0; return TONE_CYCLE[h % TONE_CYCLE.length]; };
/** 整塊可以點，鍵盤也能用。fn 沒給就什麼都不加 */
export const tap = (fn, label) => (fn ? { role: 'button', tabindex: 0, 'aria-label': label || undefined, onClick: fn, onKeyDown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); fn(e); } } } : {});
export const itemOf = (row) => ({ item: row.item, id: row.raw?.id, value: rowInfo(row.item) ? row.item.title : row.item });

export function Pic({ src, alt = '', ratio, fit = 'cover', title, icon = 'image', class: c, slow }) {
  const id = srcOf(src), u = useBlobUrl(id), [bad, setBad] = useState(false), [wait, setWait] = useState(!!slow); useEffect(() => { setBad(false); if (slow) { setWait(true); const t = setTimeout(() => setWait(false), 2500); return () => clearTimeout(t); } }, [u, slow]);
  const box = ratio ? { aspectRatio: ratio.replace('/', ' / ') } : undefined;
  if (!id || bad) return title !== undefined && !bad ? html`<span class=${cx('gk-auto', 't-' + toneFor(title), c)} style=${box} aria-hidden="true"><b>${[...(String(title).trim() || '？')][0]}</b></span>` : html`<span class=${cx('gk-pic is-none', c)} style=${box} role="img" aria-label=${bad ? '圖片讀不到' : alt || '還沒有圖片'}><${Icon} n=${bad ? 'image-off' : icon} /></span>`;
  return html`<span class=${cx('gk-pic', ratio && 'has-ratio', (!u || wait) && 'is-wait', c)} style=${box}>${u && !wait && html`<img src=${u} alt=${alt} loading="lazy" decoding="async" draggable=${false} style=${{ objectFit: fit }} onError=${() => setBad(true)} />`}</span>`;
}
export const Tag = ({ children, tone, icon, class: c, ...p }) => html`<span class=${cx('gk-tag', 't-' + (tone || 'gray'), c)} ...${p}>${icon && html`<${Icon} n=${icon} />`}${children}</span>`;
/** 選項欄位的標籤用欄位設定的顏色 */
export function badgeTone(source, item, text) { if (!source || !item || !text) return null; for (const f of source.fields) if (['select', 'status'].includes(f.type)) { const o = f.options?.find((x) => x.name === text); if (o) return o.color; } return null; }
export const Stars = ({ value = 0, max = 5, icon = 'star', onChange, label = '評分', size }) => { const v = Number(value) || 0; return html`<span class=${cx('gk-stars', size && 'sz-' + size, onChange && 'is-edit')} role=${onChange ? 'radiogroup' : 'img'} aria-label=${onChange ? label : `${label} ${v} 分，滿分 ${max}`}>${Array.from({ length: Math.min(12, max) }, (_, i) => { const on = i < Math.round(v), ic = html`<${Icon} n=${icon} fill=${on} />`; return onChange ? html`<button type="button" key=${i} role="radio" aria-checked=${Math.round(v) === i + 1} aria-label=${`${i + 1} 分`} class=${on ? 'is-on' : ''} onClick=${(e) => { e.stopPropagation(); onChange(Math.round(v) === i + 1 ? null : i + 1); }}>${ic}</button>` : html`<i key=${i} class=${on ? 'is-on' : ''}>${ic}</i>`; })}</span>`; };
export const Nothing = ({ text, icon = 'inbox', design, hint, error }) => html`<p class="gk-none"><${Icon} n=${error ? 'circle-alert' : icon} /><span>${error || text || '還沒有資料'}</span>${design && hint && html`<small>${hint}</small>`}</p>`;
