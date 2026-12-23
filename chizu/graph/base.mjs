// 圖譜與心智圖元件共用的小東西：圖示、樣式檔、比對資料有沒有真的變。
import { html, useEffect, useMemo, useRef, useState, signal } from '../core/lib.mjs';
import { spriteUrl, isIconName } from './pen.mjs';

export const cls = (...a) => a.filter(Boolean).join(' ');
export const Icon = ({ name, size }) => (isIconName(name)
  ? html`<svg class="gx-ic" style=${size ? `--gi:${size}px` : undefined} aria-hidden="true" focusable="false"><use href=${spriteUrl(name)} /></svg>`
  : html`<span class="gx-ic is-emoji" style=${size ? `--gi:${size}px` : undefined} aria-hidden="true">${name}</span>`);

// 樣式檔自己帶：用到元件的頁面不用記得加 <link>。還沒載好之前先不畫工具列，才不會閃一下沒有樣式的按鈕
const styled = signal(false);
export function useStyles() {
  useEffect(() => {
    if (styled.value) return;
    let link = document.querySelector('link[href*="graph/graph.css"]');
    const done = () => { styled.value = true; };
    if (link?.sheet) { done(); return; }
    if (!link) { link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./graph.css', import.meta.url).href }); document.head.appendChild(link); }
    link.addEventListener('load', done); link.addEventListener('error', done);
  }, []);
  return styled.value;
}

// 呼叫端每次重繪都給新的陣列、新的物件時，內容一樣就沿用舊的，不要整張圖重算
export function useSame(value) {
  const last = useRef(value);
  if (!same(last.current, value)) last.current = value;
  return last.current;
}
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => v === b[i]);
  const keys = Object.keys(a); return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
// 選項：預設值 ← 呼叫端給的 ← 使用者在面板改的。呼叫端之後又改了同一項，就聽呼叫端的
export function useOptions(defaults, given, onOptions) {
  const own = useSame(given || {}), seen = useRef(own), [local, setLocal] = useState({});
  useEffect(() => {
    const changed = Object.keys(local).filter((k) => own[k] !== seen.current[k]); seen.current = own;
    if (changed.length) setLocal((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !changed.includes(k))));
  }, [own]);
  const merged = useMemo(() => ({ ...defaults, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)), ...local }), [own, local]);
  return [merged, (patch) => { setLocal((l) => ({ ...l, ...patch })); onOptions?.(patch); }];
}
export function giveHandle(handle, api) {
  if (typeof handle === 'function') { handle(api); return () => handle(null); }
  if (handle) { handle.current = api; return () => { if (handle.current === api) handle.current = null; }; }
  return () => {};
}
