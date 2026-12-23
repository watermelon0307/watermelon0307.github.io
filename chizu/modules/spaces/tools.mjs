// 空間與情境的工具：切換空間、把現在的樣子存成空間、開始或結束情境。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { isTime, atISO, today, nowISO, addDays } from '../../core/time.mjs';
import { spaces, spaceOf, findSpace, switchTo, saveHere, newSpace } from './space.mjs';
import { contexts, findContext, now, start, end } from './context.mjs';

const names = (l) => l.map((x) => x.title).join('、');
export const run = {
  async switch_space({ name }) {
    const s = findSpace(name), from = settings.peek('space', null); if (!s) throw new Error(`沒有「${name}」這個空間。現在有：平常、${names(spaces())}。`);
    if ((s.id || null) === from) return { message: `已經在「${s.title}」了。` }; if (!(await switchTo(s.id, { say: false }))) throw new Error('沒有打開這個空間。');
    return { message: s.id ? `到「${s.title}」了。` : '回到平常了。', data: { space: s.title }, undo: () => switchTo(from, { say: false }) };
  },
  async save_space({ name }) {
    const cur = settings.peek('space', null), hit = name ? findSpace(name) : spaceOf(cur); if (name && (!hit || (!hit.id && !/平常|原本/.test(name)))) { const s = newSpace({ title: name.replace(/的?空間$/, '') || name }); await switchTo(s.id, { say: false }); return { message: `把現在的樣子存成「${s.title}」了。`, ids: [s.id], open: '#/spaces/' + s.id, undo: async () => { await switchTo(cur, { say: false }); store.remove(s.id); } }; }
    const id = hit?.id || null, undo = saveHere(id); return { message: `存下「${hit?.title || '平常'}」的樣子了。`, ...(id && { ids: [id] }), undo: () => store.undoStep(undo) };
  },
  async set_context({ name, off, until }) {
    const n = now(); if (off || /^(?:關|結束|無|沒有)$/.test(name || '')) { if (!n) return { message: '現在沒有開著的情境。' }; const c = await end(); return { message: `「${c?.title || '情境'}」結束，恢復原樣了。`, undo: () => start(n.id) }; }
    const c = findContext(name); if (!c) throw new Error(`沒有「${name}」這個情境。現在有：${names(contexts())}。`); const at = isTime(until) ? (atISO(today(), until) > nowISO() ? atISO(today(), until) : atISO(addDays(today(), 1), until)) : null;
    await start(c.id, { until: at }); return { message: `「${c.title}」開始了${at ? `，到 ${until}` : ''}。`, data: { context: c.title }, open: '#/spaces/context/' + c.id, undo: () => end() };
  }
};
/** 開始前先說會動到什麼 */
export async function sayContext({ name, off }) { if (off) return '通知、日夜、今日頁都恢復成開始之前的樣子。'; const c = findContext(name); if (!c) return `沒有「${name || ''}」這個情境。`; const { saySettings } = await import('./view.mjs'); return `${saySettings(c)}。結束後恢復原樣。`; }
