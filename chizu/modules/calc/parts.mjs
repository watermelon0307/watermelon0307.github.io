// 計算的共用小件：外框與分頁、只收數字的輸入框、用到才載入的頁。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, Input, Spinner, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TABS = [{ v: '', label: '計算' }, { v: 'note', label: '公式筆記' }, { v: 'convert', label: '換算' }, { v: 'sums', label: '小算式' }];
export function Shell({ tab, children, ...rest }) {
  const pane = usePane();
  return html`<${Page} title="計算" tabs=${html`<${Seg} label="算什麼" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/calc' + (v ? '/' + v : ''))} />`} ...${rest}>${children}</${Page}>`;
}

/** 「1,200」「3萬」「１２０」都讀得懂；空白回 null。 */
export function toNumber(text) {
  const s = String(text ?? '').normalize('NFKC').replace(/[,\s$]/g, ''), m = /^([+-]?(?:\d+\.?\d*|\.\d+))(千|萬|百萬|千萬|億)?$/.exec(s.replace('−', '-'));
  return m ? Number(m[1]) * ({ 千: 1e3, 萬: 1e4, 百萬: 1e6, 千萬: 1e7, 億: 1e8 }[m[2]] || 1) : null;
}
const withCommas = (v) => { const n = toNumber(v); return n === null ? String(v ?? '') : n.toLocaleString('en-US', { maximumFractionDigits: 8 }); };
/** 數字框：離開時才加千分位，打字的時候不會跳來跳去。value 是數字或 ''，onChange 給數字或 ''。 */
export function Num({ value, onChange, label, placeholder = '0', ...rest }) {
  const [typing, setTyping] = useState(null), bad = typing !== null && typing.trim() !== '' && toNumber(typing) === null;
  return html`<${Input} class=${bad ? 'calc-num is-bad' : 'calc-num'} inputmode="decimal" autocomplete="off" aria-label=${label} aria-invalid=${bad} placeholder=${placeholder} value=${typing ?? withCommas(value)}
    onFocus=${(e) => { setTyping(value === null || value === undefined ? '' : String(value)); const el = e.target; setTimeout(() => el.select(), 0); }} onBlur=${() => setTyping(null)}
    onInput=${(t) => { setTyping(t); const n = toNumber(t); if (n !== null) onChange(n); else if (!t.trim()) onChange(''); }} ...${rest} />`;
}

const loaded = new Map();
/** 用到才載入的頁：載過的直接畫，不閃。 */
export function Lazy({ id, load, ...props }) {
  const [, tick] = useState(0), View = loaded.get(id);
  useEffect(() => { let on = true; if (!loaded.has(id)) load().then((m) => { loaded.set(id, m.default); if (on) tick((n) => n + 1); }); return () => { on = false; }; }, [id]);
  return View ? html`<${View} ...${props} />` : html`<div class="calc-wait"><${Spinner} /></div>`;
}
