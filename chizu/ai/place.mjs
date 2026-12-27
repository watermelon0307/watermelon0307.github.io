import { signal, useEffect, useRef } from '../core/lib.mjs';

// 模組告訴芝芝「使用者正在看什麼、選了什麼」：place.value = { title, ids:[…], text, apply(newText) }
// text 是字串＝使用者自己反白的；是函式＝這一頁的內容，那一類開放了才會附上
export const place = signal(null);
// 元件裡用這個就好：離開畫面會自己收掉。apply 每次都拿最新的
export function usePlace(p) { const r = useRef(p); r.current = p; useEffect(() => { if (!p) return; const v = { ...p, apply: p.apply && ((t) => r.current?.apply?.(t)) }; place.value = v; return () => { if (place.peek() === v) place.value = null; }; }, [p?.title, p?.text, (p?.ids || []).join(), !!p?.apply]); }
