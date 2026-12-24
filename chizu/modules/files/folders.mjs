// 自動資料夾的條件、資料夾的改名與刪除。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { Btn, IconBtn, Input, Field, Select, Seg, sheet, menu, prompt, toast } from '../../core/ui.mjs';
import { FIELDS, newRule, matches, sayRule, needsText } from './rules.mjs';
import { allRows, allFileTags, boxes, newBox, withText } from './data.mjs';
import { loadTexts, readAll } from './about.mjs';
import { optionsOf } from './labels.mjs';
import { Thumb } from './thumbs.mjs';

export const kindName = (k) => kindInfo(k).name;
const usedKinds = () => [...new Set(allRows().flatMap((r) => r.owners.map((o) => o.kind)))].map((k) => ({ v: k, label: kindName(k) }));

function One({ x, set, drop, only }) {
  const f = FIELDS[x.f], put = (p) => set({ ...x, ...p });
  const value = f.options ? html`<${Select} label=${f.name} value=${x.v} options=${f.options()} onChange=${(v) => put({ v })} />` : f.label ? html`<${Select} label=${f.name} value=${x.v} options=${optionsOf(f.label).map((v) => ({ v, label: v }))} placeholder=${`選${f.name}`} onChange=${(v) => put({ v })} />` : f.tag ? html`<${Select} label="標籤" value=${x.v} options=${allFileTags().map(([t]) => ({ v: t, label: t }))} placeholder="選標籤" onChange=${(v) => put({ v })} />` : f.from ? html`<${Select} label="哪裡" value=${x.v} options=${usedKinds().length ? usedKinds() : [{ v: 'note', label: '筆記' }]} onChange=${(v) => put({ v })} />` : f.number ? html`<${Input} type="number" min="0" inputmode="decimal" value=${x.v} onInput=${(v) => put({ v: v === '' ? '' : Number(v) })} end=${html`<small>${f.number}</small>`} aria-label=${f.name} />` : f.input ? html`<${Input} value=${x.v} onInput=${(v) => put({ v })} placeholder=${f.input} aria-label=${f.input} />` : null;
  return html`<div class="fx-ru"><${Select} label="看什麼" value=${x.f} options=${Object.entries(FIELDS).map(([v, o]) => ({ v, label: o.name }))} onChange=${(v) => set(newRule(v))} /><${Select} label="怎麼比" value=${x.op} options=${Object.entries(f.ops).map(([v, label]) => ({ v, label }))} onChange=${(op) => put({ op })} />${value || html`<span />`}<${IconBtn} n="x" size="s" label="拿掉這個條件" disabled=${only} onClick=${drop} /></div>`;
}
function RuleSheet({ box, close }) {
  const [title, setTitle] = useState(box?.title || ''), [rule, setRule] = useState(box?.rule || { any: false, items: [newRule('type')] }), text = needsText(rule); if (text) { loadTexts(); readAll(allRows()); }
  const hit = allRows().filter((r) => matches(rule, text ? withText(r) : r)), set = (i, x) => setRule({ ...rule, items: rule.items.map((y, k) => (k === i ? x : y)) });
  const save = () => { const name = title.trim() || sayRule(rule, kindName); if (box) { store.update(box.id, { title: name, rule }, { label: '改自動資料夾' }); toast('改好了', { undo: true }); close(box); } else { const b = newBox(name, { rule, icon: 'folder-search' }); toast(`「${name}」建好了，以後符合的會自己進來`, { undo: true }); close(b); } };
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${title} onInput=${setTitle} placeholder=${sayRule(rule, kindName)} /></${Field}>
    <${Field} label="收哪些檔案"><div class="fx-rus">${rule.items.length > 1 && html`<${Seg} size="s" label="條件怎麼算" value=${rule.any ? 'any' : 'all'} onChange=${(v) => setRule({ ...rule, any: v === 'any' })} options=${[{ v: 'all', label: '全部符合' }, { v: 'any', label: '符合一個就好' }]} />`}${rule.items.map((x, i) => html`<${One} key=${i} x=${x} set=${(y) => set(i, y)} only=${rule.items.length < 2} drop=${() => setRule({ ...rule, items: rule.items.filter((_, k) => k !== i) })} />`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => setRule({ ...rule, items: [...rule.items, newRule('name')] })}>加條件</${Btn}></div></${Field}>
    <div class="fx-hit"><span>現在符合 <b>${hit.length}</b> 個</span><div>${hit.slice(0, 6).map((r) => html`<${Thumb} key=${r.id} r=${r} />`)}</div></div>
    <${Btn} kind="primary" size="l" block disabled=${!rule.items.length} onClick=${save}>${box ? '存起來' : '建立資料夾'}</${Btn}></div>`;
}
export const openRule = (box) => sheet(({ close }) => html`<${RuleSheet} box=${box} close=${close} />`, { title: box ? '自動資料夾' : '新的自動資料夾', size: 'm', center: true }).done;
export async function askNewBox() { const t = await prompt({ title: '新資料夾', placeholder: '例如：合約', ok: '建立' }); if (!t?.trim()) return null; const b = newBox(t); toast(`「${b.title}」建好了`, { undo: true }); return b; }

export function boxMenu(at, box, { after } = {}) {
  const list = boxes(), i = list.findIndex((b) => b.id === box.id), swap = (d) => { const l = list.slice(), [x] = l.splice(i, 1); l.splice(i + d, 0, x); store.tx('排資料夾', () => l.forEach((b, k) => store.update(b.id, { order: k + 1 }))); };
  return menu(at, [box.rule && { label: '改條件', icon: 'sliders-horizontal', run: () => openRule(box) }, { label: '改名', icon: 'pencil-simple', run: async () => { const t = await prompt({ title: '資料夾名稱', value: box.title, ok: '改名' }); if (t?.trim()) store.update(box.id, { title: t.trim() }, { label: '改資料夾名稱' }); } }, i > 0 && { label: '往上移', icon: 'arrow-up', run: () => swap(-1) }, i < list.length - 1 && { label: '往下移', icon: 'arrow-down', run: () => swap(1) }, '-', { label: '刪除資料夾', icon: 'trash', danger: true, run: () => { store.remove(box.id, { label: `刪除資料夾「${box.title}」` }); toast('資料夾刪掉了，裡面的檔案都還在', { undo: true }); after?.(); } }].filter(Boolean), { title: box.title });
}
