// 模型的回覆只當資料看：程式、自訂元件、會跑腳本的網址一律拿掉，圖示名稱對過才用。
import { stepOf, STEP_ALIAS } from '../../../genesis/steps.mjs';
import { ALIAS } from '../../../genesis/catalog.mjs';

const CODE_STEP = new Set(['code']), CODE_COMP = new Set(['custom']), RUNS = /^\s*(?:javascript|vbscript|data:text\/html)\s*:?/i, MAX = 6000;
const low = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const isCode = (o) => (typeof o.do === 'string' && (CODE_STEP.has(o.do) || CODE_STEP.has(STEP_ALIAS?.[low(o.do)]) || CODE_STEP.has(stepOf(o.do)?.id))) || (typeof o.type === 'string' && (CODE_COMP.has(o.type) || CODE_COMP.has(ALIAS?.[low(o.type)])));
/** 任何 JSON → { value, dropped:[白話] }。只留純資料，太長的字剪短 */
export function cleanPart(raw) {
  const dropped = []; let cut = 0;
  const go = (v, depth) => {
    if (depth > 60) return null; if (typeof v === 'string') { if (RUNS.test(v)) { cut++; return ''; } return v.length > MAX ? v.slice(0, MAX) : v; } if (!v || typeof v !== 'object') return typeof v === 'function' ? null : v;
    if (Array.isArray(v)) return v.filter((x) => { const bad = x && typeof x === 'object' && isCode(x); if (bad) cut++; return !bad; }).slice(0, 400).map((x) => go(x, depth + 1));
    const out = {}; for (const [k, x] of Object.entries(v)) if (!['__proto__', 'constructor', 'prototype'].includes(k)) out[k] = go(x, depth + 1); return out;
  };
  const value = go(raw, 0); if (cut) dropped.push(`模型寫了 ${cut} 段程式，為了安全沒有收進來`); return { value, dropped };
}
let names = null;
/** 畫得出來的圖示有哪些（第一次用時才載入；載不到就不檢查） */
export async function iconNames() { if (!names) names = fetch(new URL('../../../icons/sprite.svg', import.meta.url)).then((r) => r.text()).then((t) => new Set([...t.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1])), () => null); return names; }
/** 不認得的圖示換成說得通的，畫面上才不會空一格 */
export function fixIcons(o, known, spare = 'shapes') {
  if (!known) return o; const go = (v, k) => (Array.isArray(v) ? v.map((x) => go(x, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([n, x]) => [n, go(x, n)])) : k === 'icon' && typeof v === 'string' && v && !v.includes('{{') && /^[a-z0-9-]+$/.test(v) && !known.has(v) ? nearest(v, known) || spare : v);
  return go(o, '');
}
const nearest = (v, known) => { const parts = v.split('-').filter((x) => x.length > 2); for (const p of parts) if (known.has(p)) return p; return null; };
