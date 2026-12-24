// 把小應用放進筆記、把筆記做成小應用，真正做事的地方。
import { store } from '../../../core/store.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { newBlockId } from '../../../fmt/blocks.mjs';
import { installApp, specOf } from '../../../genesis/install.mjs';
import { findNote, isPacked, isSealed } from '../../notes/data.mjs';
import { GROUPS, partsOf } from '../embed.mjs';
import { findApp } from './list.mjs';

export async function planPut({ app: ref, note: at, show }) {
  const app = findApp(ref), note = store.peek(at)?.kind === 'note' ? store.peek(at) : findNote(at); if (!note || note.deletedAt || store.veiled(note)) throw new Error('找不到這則筆記'); if (isSealed(note)) throw new Error('這則筆記上了鎖，先打開才能放東西進去。');
  const part = show && partsOf(specOf(app)).find((x) => x.group === show); if (show && !part) throw new Error(`「${app.title}」裡沒有${GROUPS[show][0]}可以單獨放。`);
  return { app, note, block: { id: newBlockId(), type: 'miniapp', indent: 0, to: app.id, name: app.title, page: part?.page || '', part: part?.id || '', label: part?.name || '', h: 0 } };
}
export async function putInNote(a) {
  const p = await planPut(a); if (isPacked(p.note)) await (await import('../../notes/pack.mjs')).wakeUp(p.note.id); await snapshot(p.note.id, '放小應用前');
  store.update(p.note.id, (d) => { const last = d.blocks.at(-1); if (last?.type === 'paragraph' && !String(last.content || '').trim()) d.blocks.splice(-1, 0, p.block); else d.blocks.push(p.block); }, { label: '放小應用進筆記' }); return p;
}
/** 直接做好、放進「我的應用」；和畫面上按「就做這個」是同一份草稿 */
export async function appFromNote({ note: ref, as, say = '' }) {
  const [{ noteDraft, openNote }, { buildDraft }] = await Promise.all([import('../generate/from-note.mjs'), import('../generate/compose.mjs')]), { note, blocks } = await openNote(ref), d = noteDraft(note, blocks, as, say), { spec } = buildDraft({ ...d, samples: true }), app = installApp({ ...spec, version: '1.0.0', author: '' }, { rows: true, by: 'note' });
  store.update(app.id, { made: { said: say, by: 'skeleton', note: note.id, at: new Date().toISOString() } }, { undo: false, keepTime: true }); return { app, spec, from: d.from };
}
