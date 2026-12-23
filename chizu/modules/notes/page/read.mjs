// 閱讀模式底下的小列（字級、朗讀、離開）與朗讀。
import { html } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { speak, stopSpeak, speaking, canSpeak } from '../../../core/speech.mjs';
import { IconBtn, Btn, toast } from '../../../core/ui.mjs';
import { nameOf, plain, eachBlock } from '../data.mjs';

// 每一塊的字從第幾個字開始，念到哪裡就標哪一塊
function script(note) {
  let text = nameOf(note) + '\n'; const marks = [];
  eachBlock(note.blocks, (b) => { const t = ['code', 'math', 'json', 'terminal'].includes(b.type) ? '' : plain(b.content); if (t) { marks.push([text.length, b.id]); text += t + '\n'; } });
  return { text, marks };
}
const mark = (id) => { for (const el of document.querySelectorAll('.nt-saying')) el.classList.remove('nt-saying'); const el = id && document.querySelector(`.nt-page [data-id="${CSS.escape(id)}"]`); if (el) { el.classList.add('nt-saying'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
export async function readAloud(note) {
  if (speaking.peek()?.id === note.id) { stopSpeak(); return mark(null); }
  if (!canSpeak()) return toast('這個瀏覽器沒有朗讀功能。', { tone: 'warn' });
  const { text, marks } = script(note);
  toast('開始念了', { action: { label: '停止', run: () => { stopSpeak(); mark(null); } } });
  try { await speak(text, { id: note.id, onPart: (p) => mark(marks.filter(([at]) => at <= p.at).at(-1)?.[1]), onEnd: () => mark(null) }); } catch (e) { toast(e.message, { tone: 'warn' }); }
  mark(null);
}
export function ReadBar({ note, box, onExit }) {
  const size = settings.get('notes.read.size', 1), set = (v) => { const n = Math.min(1.6, Math.max(0.85, Math.round(v * 20) / 20)); settings.set('notes.read.size', n); }, on = speaking.value?.id === note.id;
  box.current?.style.setProperty('--rs', size);
  return html`<div class="nt-readbar cz-glass" role="toolbar" aria-label="閱讀模式"><${IconBtn} n="a-arrow-down" label="字小一點" onClick=${() => set(size - 0.1)} /><${IconBtn} n="a-arrow-up" label="字大一點" onClick=${() => set(size + 0.1)} />${canSpeak() && html`<${IconBtn} n=${on ? 'square' : 'volume-2'} label=${on ? '停止朗讀' : '念給我聽'} on=${on} onClick=${() => readAloud(note)} />`}<${Btn} size="s" icon="pencil" onClick=${onExit}>回去編輯</${Btn}></div>`;
}
