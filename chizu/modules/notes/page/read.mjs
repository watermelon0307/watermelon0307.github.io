// 閱讀模式底下的小列（字級、朗讀、離開）與朗讀。唸的事交給語音那邊的朗讀器：會記得唸到哪一句、能暫停、鎖定畫面也按得到；這裡只負責標出唸到哪一塊。
import { effect, html, signal } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { canSpeak } from '../../../core/speech.mjs';
import { IconBtn, Btn, toast } from '../../../core/ui.mjs';
import { plain, eachBlock } from '../data.mjs';

/** 現在唸的是哪一則：{ id, on 唸著或暫停 } */
const saying = signal(null);
// 每一塊的字在整篇裡從第幾個字開始
function marksIn(text, note) {
  let from = 0; const out = [];
  eachBlock(note.blocks, (b) => { const t = plain(b.content).trim(), at = t ? text.indexOf(t.slice(0, 40), from) : -1; if (at < 0) return; out.push([at, b.id]); from = at + Math.min(t.length, 40); });
  return out;
}
let shown = null, off = null;
function mark(id) {
  if (id === shown && (!id || document.querySelector('.nt-saying'))) return; shown = id;
  for (const el of document.querySelectorAll('.nt-saying')) el.classList.remove('nt-saying');
  const el = id && document.querySelector(`.nt-page [data-id="${CSS.escape(id)}"]`); if (el) { el.classList.add('nt-saying'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
export async function readAloud(note) {
  if (!canSpeak()) return toast('這個瀏覽器沒有朗讀功能。', { tone: 'warn' });
  try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch { /* 蘋果的瀏覽器要在按下去的當下先出個聲，沒有也能唸 */ }
  const [R, { sourceOf }] = await Promise.all([import('../../voice/reader.mjs'), import('../../voice/source.mjs')]);
  if (R.reading.peek()?.noteId === note.id) return R.toggle();
  try {
    const src = await sourceOf({ noteId: note.id }), marks = marksIn(src.text, note); await R.read(src); off?.();
    off = effect(() => { const r = R.reading.value, mine = r?.noteId === note.id; saying.value = mine ? { id: note.id, on: r.state === 'on' } : null; if (!mine) { mark(null); queueMicrotask(() => { off?.(); off = null; }); return; } const at = r.parts[r.i]?.at ?? 0; mark(r.over ? null : marks.filter(([a]) => a <= at).at(-1)?.[1] ?? null); });
  } catch (e) { toast(e.message, { tone: 'warn' }); }
}
export function ReadBar({ note, box, onExit }) {
  const size = settings.get('notes.read.size', 1), set = (v) => { const n = Math.min(1.6, Math.max(0.85, Math.round(v * 20) / 20)); settings.set('notes.read.size', n); }, now = saying.value?.id === note.id ? saying.value : null;
  box.current?.style.setProperty('--rs', size);
  return html`<div class="nt-readbar cz-glass" role="toolbar" aria-label="閱讀模式"><${IconBtn} n="a-arrow-down" label="字小一點" onClick=${() => set(size - 0.1)} /><${IconBtn} n="a-arrow-up" label="字大一點" onClick=${() => set(size + 0.1)} />${canSpeak() && html`<${IconBtn} n=${now?.on ? 'pause' : 'volume-2'} label=${now ? (now.on ? '暫停朗讀' : '接著唸') : '唸給我聽'} on=${!!now?.on} onClick=${() => readAloud(note)} />`}<${Btn} size="s" icon="pencil" onClick=${onExit}>回去編輯</${Btn}></div>`;
}
