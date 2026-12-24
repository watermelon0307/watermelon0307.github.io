// 選好幾則訊息，一起存成筆記。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { aiReady, pickProvider } from '../../ai/providers.mjs';
import { Btn, menu, toast } from '../../core/ui.mjs';

/** 存好以後說一聲：可以打開，也可以復原 */
export async function saveNote(msgs, opts) {
  try { const { saveChat } = await import('./to-note.mjs'), r = await saveChat(msgs, opts); toast(`已存成筆記「${r.title}」`, { undo: r.undo, icon: 'check-circle', action: { label: '打開', run: () => go('#/notes/' + r.id) } }); return true; }
  catch (e) { toast(e.message, { tone: 'bad' }); return false; }
}
/** 照原樣存；接了模型的，還可以請它只留重點（對話會再給它看一次，所以要自己選） */
export const noteChoices = (msgs, opts, what = '') => [{ label: `${what}存成筆記`, icon: 'note-pencil', hint: aiReady('write') ? '照原本的一問一答' : '', run: () => saveNote(msgs(), opts) }, aiReady('write') && { label: `${what}整理成重點`, icon: 'sparkle', hint: `請${pickProvider('write').name}看過，只留重點`, run: () => saveNote(msgs(), { ...opts, summary: true }) }].filter(Boolean);

export function PickBar({ msgs, picks, onPicks, chatId }) {
  const [busy, setBusy] = useState(false), chosen = msgs.filter((m) => picks.has(m.id)), all = msgs.length === picks.size, done = () => onPicks(null);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, []);
  const save = async (summary) => { setBusy(true); const ok = await saveNote(chosen, { chatId, summary }); setBusy(false); if (ok) done(); };
  const press = (e) => (aiReady('write') ? menu(e.currentTarget, [{ label: '照原樣', icon: 'note-pencil', hint: '一問一答，乾淨地排好', run: () => save(false) }, { label: '整理重點', icon: 'sparkle', hint: `請${pickProvider('write').name}看過，只留重點`, run: () => save(true) }], { title: '存成筆記' }) : save(false));
  return html`<footer class="ch-f ch-picks"><b aria-live="polite">選了 ${picks.size} 則</b><${Btn} size="s" kind="plain" onClick=${() => onPicks(all ? new Set() : new Set(msgs.map((m) => m.id)))}>${all ? '全不選' : '全選'}</${Btn}><span class="sp" /><${Btn} kind="plain" onClick=${done}>取消</${Btn}><${Btn} kind="primary" busy=${busy} disabled=${!chosen.length} onClick=${press}>存成筆記</${Btn}></footer>`;
}
