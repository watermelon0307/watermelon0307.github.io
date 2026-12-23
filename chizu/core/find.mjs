// 找東西時的比對：大小寫、全形半形、繁體簡體都當成一樣（打「会议」找得到「會議」），空格分開的每個詞都要有。
// 對照表有 20 KB，看到搜尋框才載入（Search 元件會先叫一聲）；還沒到之前先只比大小寫，到了畫面會自己再比一次。
import { signal } from './lib.mjs';

const fold = signal(null); let loading = null;
export const warmFind = () => (loading ||= import('../text/hans.mjs').then((m) => { fold.value = m.fold; }, () => { loading = null; }));
export const foldText = (s) => { const t = String(s ?? ''); if (fold.value) return fold.value(t); if (typeof document !== 'undefined') warmFind(); return t.toLowerCase(); };
export const foldReady = () => !!fold.value;                                         // 放進 useMemo 的依賴，對照表到了會重算
export const wordsOf = (q) => foldText(q).split(/\s+/).filter(Boolean);
/** 兩個名字一樣嗎（「会议」＝「會議」）；完全相同才算 */
export const same = (a, b) => foldText(String(a ?? '').trim()) === foldText(String(b ?? '').trim());
export const has = (text, q) => { const w = wordsOf(q); if (!w.length) return true; const t = foldText([].concat(text).filter(Boolean).join('\n')); return w.every((x) => t.includes(x)); };
