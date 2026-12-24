// 第三批元件共用的小東西：公平的亂數、洗牌、從開始到現在過了幾秒、名字縮成一個字
import { useEffect, useState } from '../../../core/lib.mjs';
export const rand = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
export const shuffle = (l) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = rand(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };
export const lim = (n, a, b) => Math.max(a, Math.min(b, n));
/** since：什麼時候開始的（毫秒），0＝還沒開始。每秒重畫一次 */
export function useSeconds(since, on = true) { const [, tick] = useState(0); useEffect(() => { if (!since || !on) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [since, on]); return since ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : 0; }
/** 沒指定欄位時猜一個：照種類的先後找，名稱那一欄最後才輪到 */
export const guess = (source, types, skip) => { if (!source) return null; const l = source.fields.filter((f) => f.id !== skip?.id); for (const t of types) { const f = l.find((x) => x.type === t && !x.main); if (f) return f; } return l.find((f) => f.main && types.includes('text')) || null; };
/** 頭像上的字：中文名字取最後一個字（小明、小華才分得出來），其他取第一個 */
export const initial = (name) => { const c = [...String(name || '').trim()]; return !c.length ? '？' : c.length < 5 && /[\u3400-\u9fff]/.test(c.at(-1)) ? c.at(-1) : c[0].toUpperCase(); };
/** 縮排的文字 → [{ name, kids }] */
export function readTree(text) {
  const root = { kids: [] }, stack = [[-1, root]];
  for (const line of String(text || '').split('\n')) { const label = line.trim(); if (!label) continue; const deep = line.replace(/\t/g, '  ').search(/\S/), node = { name: label, kids: [] }; while (stack.at(-1)[0] >= deep) stack.pop(); stack.at(-1)[1].kids.push(node); stack.push([deep, node]); }
  return root.kids;
}
