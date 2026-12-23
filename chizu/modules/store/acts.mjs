// 裝好之後最自然的下一步：小工具放到今日頁、主題換上、區塊寫一篇試試……
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { toast } from '../../core/ui.mjs';
import { runExt } from '../../ext/run.mjs';

const later = (f) => async () => { try { await f(); } catch (e) { toast(e.message, { tone: 'bad' }); } };
/** 放一個小工具到現在的首頁。已經有的就只是帶過去看 */
export async function putWidget(extId, w, size) {
  const { currentLayout, saveLayout } = await import('../today/board.mjs'), id = `x:${extId}:${w.id}`, lay = currentLayout(); if (lay.items.some((i) => i.id === id)) return go('#/today');
  saveLayout(lay.id, (l) => ({ items: [...l.items, { id, size: size || (w.sizes?.includes('m') ? 'm' : w.sizes?.[0] || 'm') }] })); toast(`放到「${lay.name}」首頁了`, { tone: 'ok', action: { label: '去看看', run: () => go('#/today') } });
}
const onHome = async (extId) => (await import('../today/board.mjs')).currentLayout().items.some((i) => i.id.startsWith(`x:${extId}:`));
async function tryBlock(extId, b) { const { createNote } = await import('../notes/data.mjs'), n = await createNote({ title: b.name, blocks: [{ type: `ext.${extId}.${b.id}`, content: '', data: structuredClone(b.data || {}) }, { type: 'paragraph', content: '' }] }); go('#/notes/' + n.id); }
async function newCanvas(rec, c) { const { cleanDoc } = await import('../../ext/files.mjs'), { createCanvas } = await import('../canvas/list.mjs'), doc = rec.docs?.[c.id] || cleanDoc(await (await runExt(rec.extId)).call('canvas', c.id, [{}])); go('#/canvas/' + createCanvas({ title: c.name, doc: structuredClone(doc) }).id); }
async function connect(p) { const { addServer } = await import('../../ai/mcp.mjs'); try { await addServer({ name: p.name, url: p.url }); toast(`「${p.name}」連上了`, { tone: 'ok' }); } catch (e) { toast(`還沒連上：${e.message}`, { tone: 'bad' }); } go('#/agents/mcp'); }
const mineOf = (rec, kind) => store.all(kind).find((o) => o.from === 'ext:' + rec.extId);
export const langOn = (rec) => String(settings.get('lang.pack') || '').startsWith(rec.extId + '/');
export const wearing = (rec, p) => settings.get('mascot.look', {})?.hat === `x-${rec.extId}-${p.id}`;

/** 裝好的外掛的主要按鈕 → { label, icon, run }。pick 是使用者在預覽裡選的那一個 */
export function mainAct(rec, pick, size) {
  const m = rec.manifest, id = rec.extId, one = (key) => m[key]?.find((p) => p.id === pick) || m[key]?.[0];
  if (m.widgets) return { label: '放到今日頁', icon: 'layout-dashboard', run: later(() => putWidget(id, one('widgets'), size)), check: () => onHome(id), done: { label: '到今日頁看', icon: 'arrow-right', run: () => go('#/today') } };
  if (m.blocks) return { label: '寫一篇試試', icon: 'notebook-pen', run: later(() => tryBlock(id, one('blocks'))) };
  if (m.themes) { const p = one('themes'), tid = `x-${id}-${p.id}`; return settings.get('theme.id') === tid ? { label: `現在用的是「${p.name}」`, icon: 'check', off: true } : { label: `換上「${p.name}」`, icon: 'palette', run: later(async () => (await import('../../core/theme.mjs')).pickTheme(tid)) }; }
  if (m.hats) { const p = one('hats'); return wearing(rec, p) ? { label: '拿下來', icon: 'x', run: () => settings.set('mascot.look', (l) => ({ ...l, hat: 'plain' })) } : { label: `戴上「${p.name}」`, icon: 'cat', run: () => { settings.set('mascot.look', (l) => ({ ...l, hat: `x-${id}-${p.id}` })); toast(`芝芝戴上${p.name}了`); } }; }
  if (m.languages) { const p = one('languages'); return langOn(rec) ? { label: '換回中文', icon: 'undo-2', run: () => settings.set('lang.pack', undefined) } : { label: `換成 ${p.name}`, icon: 'languages', run: () => settings.set('lang.pack', `${id}/${p.id}`) }; }
  if (m.importers) return { label: '選檔案匯入', icon: 'file-up', run: later(async () => (await import('../../ext/files.mjs')).openImporter(id, one('importers'))) };
  if (m.exporters) return { label: '挑一則匯出', icon: 'file-down', run: later(async () => (await import('../../ext/files.mjs')).runExporter(id, one('exporters'))) };
  if (m.canvas) return { label: '開一張來用', icon: 'grid-3x3', run: later(() => newCanvas(rec, one('canvas'))) };
  if (m.templates) return { label: '看這些模板', icon: 'stamp', run: () => go('#/templates?from=' + id) };
  if (m.skills) { const s = mineOf(rec, 'skill'); return s && { label: '看技能', icon: 'graduation-cap', run: () => go('#/agents/skills/' + s.id) }; }
  if (m.flows) { const f = mineOf(rec, 'flowtpl'); return f && { label: '用這條流程', icon: 'workflow', run: () => go('#/flow/market/' + f.id) }; }
  if (m.nodes) return { label: '到自動化使用', icon: 'workflow', run: () => go('#/flow') };
  if (m.mcp) return { label: '連接', icon: 'plug', run: later(() => connect(one('mcp'))) };
  if (m.commands) return { label: '執行', icon: 'play', run: later(async () => (await runExt(id)).call('command', one('commands').id, [])) };
  return m.calendars ? { label: '打開日曆', icon: 'calendar-days', run: () => go('#/calendar') } : null;
}
