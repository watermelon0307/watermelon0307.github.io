// 造物各頁共用的小東西：手機預覽、風格縮圖、三種做法。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { isDark } from '../../../core/theme.mjs';
import { cx, useSize, loadCSS } from '../../../core/ui.mjs';
import { Mini } from '../../../core/ui/look.mjs';
import { AppRunner } from '../../../genesis/index.mjs';
import { fakeRows } from '../../../genesis/tables.mjs';
import { screenOf } from '../generate/device.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
export { AppIcon } from './icon.mjs';

// 預覽用範例資料；沒有範例的表就排幾筆假的，才看得出版面
const seen = new WeakMap();
export function rowsFor(spec) {
  let r = seen.get(spec); if (r) return r; r = {}; let fake = null;
  for (const t of spec.tables) if (!t.kind) r[t.id] = t.rows?.length ? t.rows.map((x, i) => ({ ...x, id: `${t.id}_${i}` })) : (fake ||= fakeRows(spec, 5))[t.id]; seen.set(spec, r); return r;
}
/** 正在跑的那幾秒，每秒更新一次；停下來是 0 */
export function useSeconds(on, from) { const [, tick] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [on]); return on && from ? Math.max(0, Date.now() - from) : 0; }
/** 一支真的能按的手機（規格說了給平板、電腦用，就換成那個大小）：用真的寬度排版再縮到放得下。app 給物件時看的是真的資料；rows 可以自己給 */
export function Phone({ spec, app, page, params, rows: given, label = '預覽', still, class: c }) {
  const box = useRef(), dim = useSize(box), on = screenOf(spec || app?.spec), k = dim?.w ? Math.min(1, dim.w / on.w) : 0, rows = useMemo(() => given || (spec && !app ? rowsFor(spec) : undefined), [spec, app, given]), at = page && (spec || app?.spec)?.pages.find((p) => p.id === page), first = at?.of && !params ? { id: rows?.[at.of]?.[0]?.id } : params;
  return html`<div class=${cx('ge-phone', on.v !== 'phone' && 'd-' + on.v, c)} ref=${box} role="group" aria-label=${label} style=${{ '--k': k, '--w0': on.w + 'px', '--w0n': on.w, '--h0': on.h }} data-own-undo>${k > 0 && html`<div class="ge-phone-in" inert=${still ? true : undefined}><${AppRunner} app=${app || spec} page=${page} params=${first} rows=${rows} memory=${!app} still /></div>`}</div>`;
}

// 規格寫的六種風格，對到芝芝的主題
export const LOOKS = [['origin', '原味'], ['berry', '草莓'], ['taro', '芋泥'], ['matcha', '抹茶'], ['plain', '瑞士極簡'], ['star', '星空']];
export const lookName = (id) => LOOKS.find(([k]) => k === id)?.[1] || '';
/** 六張縮圖，選到的框黃色；再按一次就取消（照內容配） */
export function LookPick({ value, onChange }) {
  const mode = isDark.value ? 'dark' : 'light';
  return html`<div class="ge-looks" role="group" aria-label="風格">${LOOKS.map(([id, name]) => html`<button type="button" key=${id} aria-pressed=${value === id} class=${value === id ? 'is-on' : ''} onClick=${() => onChange(value === id ? null : id)}><${Mini} id=${id} mode=${id === 'star' ? 'dark' : mode} /><span>${name}</span></button>`)}</div>`;
}
export const MODES = [{ v: 'quick', label: '快速', icon: 'zap', sub: '用現成骨架拼，馬上就能用' }, { v: 'smart', label: '智能', icon: 'sparkles', sub: '照你的話設計頁面、資料和統計' }, { v: 'pro', label: '專業', icon: 'wrench', sub: '加上自動化與測試，做好就打開編輯器' }];
