// 會自己存的輸入欄：停一下手就存，預覽跟著變
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Area, Input } from '../../core/ui.mjs';

export function Text({ value, onSave, area, clean = (x) => x, ...p }) {
  const [v, setV] = useState(value || ''), wait = useRef(null), put = useRef(onSave), seen = useRef(value || ''); put.current = onSave;
  const flush = () => { const w = wait.current; if (!w) return; clearTimeout(w.t); wait.current = null; seen.current = w.v; put.current(w.v); };
  useEffect(() => flush, []);
  useEffect(() => { if (!wait.current && (value || '') !== seen.current) { seen.current = value || ''; setV(seen.current); } }, [value]);   // 復原時欄位也要跟著回去
  const type = (x) => { setV(x); clearTimeout(wait.current?.t); wait.current = { v: clean(x), t: setTimeout(flush, 240) }; };
  return html`<${area ? Area : Input} value=${v} onInput=${type} ...${p} />`;
}
