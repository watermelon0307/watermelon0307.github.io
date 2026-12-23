// 選字翻譯的小面板。在哪裡都能叫：openTranslate({ text, apply, anchor })
//   text 要翻的字；apply(新文字) 有給才會出現「取代原文」（會先讓人看差異）；anchor 元素或 {x,y}，不給就從下面滑出來
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { tools } from '../../core/registry.mjs';
import { Btn, IconBtn, popover, sheet, isPhone, copyText, toast, loadCSS } from '../../core/ui.mjs';
import { detect, isRTL } from './langs.mjs';
import { translate } from './engine.mjs';
import { openText, remember, targetOf } from './state.mjs';
import { Closed, LangPick, SpeakBtn, addWord, bySource, isWordy, wordOf } from './parts.mjs';
// 這個面板會出現在別的頁面，先把樣式帶進來再打開；離線拿不到也照樣能用
await Promise.resolve(loadCSS(new URL('./style.css', import.meta.url).href)).catch(() => {});

function Quick({ text, apply, close }) {
  const src = detect(text)?.id || null, [to, setTo] = useState(() => targetOf({ to: '' }, src)), [s, set] = useState({ busy: true }), ctl = useRef(null);
  const run = async () => { ctl.current?.abort(); const mine = (ctl.current = new AbortController()); set({ busy: true }); try { const out = await translate({ text, from: src || 'auto', to, signal: mine.signal, onText: (t) => ctl.current === mine && set({ busy: true, text: t }) }); if (ctl.current !== mine) return; set({ out, text: out.text }); remember(text, out); } catch (e) { if (ctl.current === mine && !mine.signal.aborted) set({ error: e }); } };
  useEffect(() => { run(); return () => ctl.current?.abort(); }, [to]);
  const replace = async () => { const { reviewText } = await import('../../editor/index.mjs'); close(); const next = await reviewText({ title: '換成譯文', before: text, after: s.out.text }); if (next !== null && next !== undefined) { await apply(next); toast('換好了'); } }, pair = s.out && wordOf({ text, result: s.out.text, from: s.out.from, to });
  return html`<div class="tr-quick"><p class="tr-q-src" dir="auto">${text}</p><div class="tr-line"><${LangPick} label="翻成" value=${to} onChange=${setTo} /><span class="sp" />${s.out && html`<small>${bySource(s.out.by)}</small>`}</div>${s.error?.code === 'none' ? html`<${Closed} from=${src} to=${to} />` : s.error ? html`<p class="tr-hint">${s.error.message}　<button type="button" onClick=${run}>再試一次</button></p>` : html`<div class="tr-q-out" lang=${to} dir=${isRTL(to) ? 'rtl' : 'auto'} aria-live="polite" aria-busy=${s.busy}>${s.text || '翻譯中…'}</div>`}
    ${s.out && html`<footer>${apply && html`<${Btn} kind="primary" icon="replace" onClick=${replace}>取代原文</${Btn}>`}<${SpeakBtn} text=${s.out.text} lang=${to} id="tr-q" /><${IconBtn} n="copy" label="複製" onClick=${async () => { if (await copyText(s.out.text)) { toast('複製好了', { ms: 1400 }); close(); } }} />${tools.has('add_word') && isWordy(pair.word) && html`<${IconBtn} n="book-a" label="加進詞庫" onClick=${() => { addWord(pair); close(); }} />`}<span class="sp" /><${IconBtn} n="maximize-2" label="在翻譯頁打開" onClick=${() => { close(); openText({ text, to, out: s.out }); }} /></footer>`}</div>`;
}
export function openTranslate({ text, apply, anchor } = {}) { const t = String(text || '').trim(); if (!t) { openText(); return null; } if (t.length > 6000) { openText({ text: t }); return null; } const view = ({ close }) => html`<${Quick} text=${t} apply=${apply} close=${close} />`; return anchor && !isPhone.peek() ? popover(anchor, view, { width: 380 }) : sheet(view, { title: '翻譯', size: 's' }); }

/** 現在畫面上選了什麼：輸入框、編輯器、一般文字都認得 */
export async function currentSelection() {
  const el = document.activeElement; if (el && /^(TEXTAREA|INPUT)$/.test(el.tagName) && el.type !== 'password' && el.selectionEnd > el.selectionStart) { const a = el.selectionStart, b = el.selectionEnd, old = el.value; return { text: old.slice(a, b), apply: el.readOnly ? undefined : (t) => { if (!el.isConnected || el.value !== old) throw new Error('原本的內容已經變了，這次沒有取代。'); el.focus(); el.setRangeText(t, a, b, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, anchor: el }; }
  const { place } = await import('../../ai/context.mjs'), at = place.peek(); if (at?.text && at.apply) return { text: at.text, apply: at.apply }; const sel = getSelection(), text = String(sel || '').trim(); return text ? { text, anchor: sel.rangeCount ? spot(sel.getRangeAt(0)) : undefined } : at?.text ? { text: at.text } : null;
}
export const spot = (range) => { const list = range.getClientRects(), r = list[list.length - 1] || range.getBoundingClientRect(); return { x: r.right, y: r.bottom + 6 }; };
export async function translateSelection() { const s = await currentSelection(); s ? openTranslate(s) : openText(); }
