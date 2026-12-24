// 模板工坊的入口：挑一份、先填空、變成筆記；把筆記存成模板；每日筆記的預設。
import { store } from '../../../core/store.mjs';
import { foldText } from '../../../core/find.mjs';
import { settings } from '../../../core/settings.mjs';
import { nowISO, today } from '../../../core/time.mjs';
import { go } from '../../../core/router.mjs';
import { html, useState } from '../../../core/lib.mjs';
import { loadCSS, sheet, toast, Field, Input, Btn, IconField, Options } from '../../../core/ui.mjs';
import { readNote } from '../data.mjs';
import { TEMPLATES, GROUPS } from './list.mjs';
import { fillTemplate, templateFrom, varsFor, isDate } from './fill.mjs';
import { KIND, asTemplate, addTemplate, myTemplates } from './own.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

const DATA = {
  daily: () => import('./data/daily.mjs'), meeting: () => import('./data/meeting.mjs'), study: () => import('./data/study.mjs'), reading: () => import('./data/reading.mjs'),
  project: () => import('./data/project.mjs'), creative: () => import('./data/creative.mjs'), dev: () => import('./data/dev.mjs'), thinking: () => import('./data/thinking.mjs'),
  life: () => import('./data/life.mjs'), journal: () => import('./data/journal.mjs'), career: () => import('./data/career.mjs')
};
export const loadGroup = (id) => DATA[id]().then((m) => m.default);
const clean = (s) => String(s || '').replace(/^note\./, '').trim();
/** 編號或名稱 → 模板（內容也載好）。找不到回 null */
export async function templateOf(ref) {
  const id = clean(ref), own = store.peek(id);
  if (own?.kind === KIND && !own.deletedAt) return asTemplate(own);
  const low = foldText(id), mine = myTemplates().find((t) => foldText(t.title) === low); if (mine) return asTemplate(mine);
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES.find((x) => foldText(x.title) === low) || TEMPLATES.find((x) => x.also.some((a) => foldText(a) === low)) || (low && TEMPLATES.find((x) => foldText(x.title).includes(low)));
  return t ? { ...t, body: (await loadGroup(t.group))[t.id] } : null;
}
export const varsOf = (t) => varsFor(t.body ?? [t.name, ...(t.tags || []), JSON.stringify(t.blocks || [])].join('\n'), t.vars);
export const fillIn = (t, values = {}) => ({ ...fillTemplate(t, values, { now: nowISO() }), icon: t.icon || null, fromTemplate: t.id });
/** 編號與填好的變數 → 可以直接給 createNote 的欄位 */
export async function makeFrom(ref, values) { const t = await templateOf(ref); if (!t) throw new Error('找不到這份模板，可能已經刪掉了。'); return fillIn(t, values); }
export const groupName = (id) => GROUPS.find((g) => g.id === id)?.name || '我的模板';

/** 開一個面板挑模板。回傳 createNote 要的欄位，沒挑就是 null */
export async function pickTemplate({ folderId = null } = {}) {
  const { Browse } = await import('./browse.mjs');
  const got = await sheet(({ close }) => html`<${Browse} onUse=${(fields) => close({ ...fields, folderId })} />`, { title: '從模板開始', size: 'l', cls: 'nttp-sheet' }).done;
  return got || null;
}

// ---------- 每日筆記的預設 ----------
export const dailyId = () => settings.get('notes.tpl.daily', null);
export function setDaily(id, title) { settings.set('notes.tpl.daily', id || null); toast(id ? `每日筆記之後會用「${title}」` : '每日筆記改回空白的', { icon: 'circle-check-big' }); }
export async function dailyBlocks(date) {
  const id = settings.peek('notes.tpl.daily', null); if (!id) return null;
  const t = await templateOf(id); if (!t) return null;                      // 模板刪掉了就照空白的開，不擋人寫
  return fillIn(t, isDate(date) ? { date } : {}).blocks;
}

// ---------- 把筆記存成模板 ----------
/** 一則讀好的筆記 → 放進我的模板。表單和芝芝都走這裡。keep：'all' 整篇照抄、'frame' 只留架構 */
export const keepAsTemplate = ({ note, title, blocks }, { name = '', desc = '', icon = '', keep = 'all' } = {}) => addTemplate({ ...templateFrom({ ...note, title: note.title, blocks }, { clear: keep === 'frame', today: note.daily || today() }), title: name.trim() || title, desc: desc.trim(), icon: icon || note.icon || 'stamp', from: note.id }, '存成模板');
function SaveForm({ note, title, blocks, close }) {
  const [name, setName] = useState(title), [desc, setDesc] = useState(''), [icon, setIcon] = useState(note.icon || 'stamp'), [keep, setKeep] = useState('all');
  const save = () => close(keepAsTemplate({ note, title, blocks }, { name, desc, icon, keep }));
  return html`<div class="nttp-save"><div class="nttp-save-n"><${IconField} value=${icon} onChange=${setIcon} size=${46} /><${Input} value=${name} onInput=${setName} placeholder="模板名稱" aria-label="模板名稱" auto onEnter=${() => name.trim() && save()} /></div>
    <${Field} label="留下什麼"><${Options} cols=${2} row value=${keep} onChange=${setKeep} options=${[{ v: 'all', label: '整篇照抄', icon: 'file-text', sub: '勾過的會清掉' }, { v: 'frame', label: '只留架構', icon: 'list-tree', sub: '標題與表格欄位' }]} /></${Field}>
    <${Field} label="說明"><${Input} value=${desc} onInput=${setDesc} placeholder="什麼時候用這一份" /></${Field}>
    <${Btn} kind="primary" block disabled=${!name.trim()} onClick=${save}>存成模板</${Btn}></div>`;
}
export async function saveAsTemplate(noteId) {
  let got; try { got = await readNote(noteId); } catch (e) { toast(e.message, { tone: 'bad' }); return null; }
  if (!got.blocks.length) { toast('這則筆記還是空的，先寫一點再存成模板。', { tone: 'warn' }); return null; }
  const made = await sheet(({ close }) => html`<${SaveForm} ...${got} close=${close} />`, { title: '存成模板', size: 's' }).done;
  if (made) toast(`「${made.title}」放進我的模板了`, { icon: 'stamp', action: { label: '去看看', run: () => go('#/notes/templates?id=' + made.id) } });
  return made || null;
}
