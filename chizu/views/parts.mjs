// 視圖共用的小零件：分組標題、批次列、缺欄位時的提示、新增時照篩選條件帶值。
import { html, useState } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Empty, menu, toast, confirm, Select } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { iconFor, isReadonly, typeInfo, normalize, isEmpty, toText, convertColumn } from './fields.mjs';
import { today } from '../core/time.mjs';
import { Opt, editValue, usesPicker } from './cell.mjs';
import { saveText } from './edit.mjs';
import { NEEDS } from './registry.mjs';

export const viewState = { undo: false };                                          // 收合、欄寬這類版面設定：不佔復原步驟
export const GroupName = ({ group }) => (group.color ? html`<${Opt} o=${{ name: group.name, color: group.color }} />` : html`<b class="vw-gn">${group.name}</b>`);
export const GroupHead = ({ group, folded, onFold, children }) => html`<div class="vw-gh"><button type="button" class="vw-gh-b" aria-expanded=${!folded} onClick=${onFold}><${Icon} n="caret-down" class=${cx(folded && 'is-shut')} /><${GroupName} group=${group} /><small>${group.items.length}</small></button>${children}</div>`;
export const toggleIn = (list, x) => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list || []), x]);
export const foldGroup = (view, patch, group) => patch({ opts: { ...view.opts, folded: toggleIn(view.opts?.folded, group.id || '-') } }, viewState);

/** 在篩選過的畫面新增時，讓新的那一筆符合條件，不然一加就不見了。 */
export function valuesFromFilter(source, filter) {
  const out = {}; if (!filter || filter.op === 'or') return out;
  for (const r of filter.rules || []) { const f = source.fields.find((x) => x.id === r.field); if (!f || f.main || isReadonly(f) || r.rules) continue; const v = [].concat(r.value ?? [])[0]; if (['eq', 'in', 'has'].includes(r.op) && v !== undefined && !['text', 'longtext'].includes(f.type)) out[f.id] = normalize(f, ['multi', 'tags', 'person', 'relation'].includes(f.type) ? [v] : v); else if (['today', 'next', 'thisWeek', 'gte'].includes(r.op) && f.type === 'date') out[f.id] = today(); else if (f.type === 'check' && r.op === 'eq') out[f.id] = r.value !== false; }
  return out;
}

/** 視圖需要的欄位還沒選或還沒有：選一個，或當場加一個。 */
export function NeedField({ source, info, need, patch }) {
  const n = NEEDS[need], list = source.fields.filter((f) => n.types.includes(f.type)), make = () => { const f = source.addField({ type: n.make, name: { status: '狀態', date: '日期', image: '圖片', location: '地點', number: '數量' }[n.make] }); patch({ [n.set]: f.id }); };
  return html`<${Empty} icon=${info.icon} title=${`${info.name}要靠一個${n.name}`} text=${list.length ? '選一個現有的欄位就會排好。' : source.addField ? '這裡還沒有，加一個就能用。' : '這裡沒有這種欄位，換一種視圖看看。'} action=${html`<div class="vw-need">${list.length > 0 && html`<${Select} placeholder="選欄位" options=${list.map((f) => ({ v: f.id, label: f.name, icon: iconFor(f) }))} onChange=${(v) => patch({ [n.set]: v })} label="選欄位" />`}${source.addField && html`<${Btn} icon="plus" onClick=${make}>加一個${typeInfo(n.make).name}欄位</${Btn}>`}</div>`} />`;
}

// ---------- 批次 ----------
/** 對好幾筆改同一個欄位 */
async function editMany(e, source, ids, field, done) {
  const anchor = { getBoundingClientRect: () => e }; let value;
  if (field.type === 'check') { menu(anchor, [{ label: '勾選', icon: 'square-check', run: () => apply(true) }, { label: '取消勾選', icon: 'square', run: () => apply(false) }], { title: field.name }); return; }
  if (field.type === 'rating') { menu(anchor, [...Array.from({ length: field.max || 5 }, (_, i) => ({ label: '★'.repeat(i + 1), run: () => apply(i + 1) })), { label: '清除', run: () => apply(null) }], { title: field.name }); return; }
  if (usesPicker(field)) { value = await editValue(anchor, { field, value: normalize(field, null), source }); if (value !== undefined) apply(value); return; }
  const { prompt } = await import('../core/ui.mjs'), t = await prompt({ title: `${ids.length} 筆的「${field.name}」都改成`, value: '', ok: '修改' }); if (t === null) return; const why = saveText(source, ids, field, t); if (why) toast(why, { tone: 'warn' }); else done(`已修改 ${ids.length} 筆`);
  function apply(v) { try { source.set(ids, field.id, v); done(`已修改 ${ids.length} 筆`); } catch (err) { toast(err.message, { tone: 'warn' }); } }
}
/** 移到另一個資料庫：同名的欄位帶過去，型別不同就轉換；對不上的欄位會列出來。 */
export async function moveToCollection(source, ids, targetId) {
  const { collectionSource } = await import('./source.mjs'), target = collectionSource(targetId), pairs = source.fields.filter((f) => !f.main).map((f) => [f, target.fields.find((t) => !t.main && t.name === f.name && !isReadonly(t))]), items = ids.map((id) => source.item(id)).filter(Boolean), lost = pairs.filter(([f, t]) => !t && !typeInfo(f.type).computed && items.some((it) => !isEmpty(source.get(it, f.id)))).map(([f]) => f.name);
  if (lost.length && !(await confirm({ title: `移到「${target.name}」`, text: `那裡沒有這些欄位，內容不會帶過去：${lost.join('、')}。`, ok: '還是移過去' }))) return false;
  store.tx(`移動 ${items.length} 筆`, () => { const conv = pairs.filter((p) => p[1]).map(([f, t]) => { const r = convertColumn(f, t, items.map((it) => source.get(it, f.id)), { ...source, nameOf: source.nameOf, idOf: target.idOf }); if (r.field.options?.length > (t.options?.length || 0)) target.updateField(t.id, { options: r.field.options }); return [t, r.values]; }); const at = target.items.at(-1)?.order || 0; items.forEach((it, i) => { store.update(it.id, { collectionId: targetId, props: {}, order: at + 1024 * (i + 1), home: target.collection.home || null }); }); const now = target.again(); now.setMany(items.flatMap((it, i) => conv.map(([t, values]) => ({ id: it.id, field: t.id, value: values[i] })))); });
  toast(`已移到「${target.name}」`, { undo: true }); return true;
}
export function BatchBar({ source, view, groups, ids, clear, readonly }) {
  const [, tick] = useState(0), n = ids.length, fields = source.fields.filter((f) => !f.main && !f.hidden && !isReadonly(f) && !['json', 'longtext'].includes(f.type)), ro = readonly || source.readonly, rect = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }, done = (text) => { toast(text, { undo: true }); tick((x) => x + 1); };
  const edit = (e) => { const r = rect(e); menu(e.currentTarget, fields.map((f) => ({ label: f.name, icon: iconFor(f), run: () => editMany(r, source, ids, f, done) })), { title: `修改 ${n} 筆`, width: 220 }); }, gf = view?.group && source.field(view.group);
  const move = (e) => { const dbs = source.kind === 'record' ? store.all('collection').filter((c) => c.id !== source.id && !c.system) : []; menu(e.currentTarget, [...(gf && !isReadonly(gf) ? groups.filter((g) => !g.fixed && (g.value !== null || g.none)).map((g) => ({ label: g.name, icon: 'arrow-right', run: () => { source.set(ids, gf.id, g.none ? normalize(gf, null) : g.value); done(`已移到「${g.name}」`); } })) : []), '-', ...dbs.map((c) => ({ label: titleOf(c), icon: c.icon || 'database', run: () => moveToCollection(source, ids, c.id).then((ok) => ok && clear()) }))].filter((x, i, l) => !(x === '-' && (!i || i === l.length - 1))), { title: '移到', width: 220 }); };
  const canMove = (gf && !isReadonly(gf)) || (source.kind === 'record' && store.all('collection').some((c) => c.id !== source.id && !c.system)), remove = async () => { if (n > 20 && !(await confirm({ title: `刪除 ${n} 筆？`, text: '會移到垃圾桶，30 天內都能救回來。', ok: '刪除', danger: true }))) return; source.remove(ids); clear(); toast(`已刪除 ${n} 筆`, { undo: true }); };
  return html`<div class="vw-batch" role="toolbar" aria-label="批次修改"><b>已選 ${n} 筆</b><span class="sp" />${!ro && html`<${Btn} kind="plain" size="s" icon="pencil-simple" onClick=${edit}>修改</${Btn}>${canMove && html`<${Btn} kind="plain" size="s" icon="arrow-right" onClick=${move}>移動</${Btn}>`}<${Btn} kind="plain" size="s" icon="copy-simple" onClick=${() => { source.duplicate(ids); done(`已複製 ${n} 筆`); }}>複製</${Btn}><${Btn} kind="plain" size="s" icon="trash" onClick=${remove}>刪除</${Btn}>`}<${IconBtn} n="x" label="取消選取" onClick=${clear} /></div>`;
}
export const plain = (source, item, id) => toText(source.field(id), source.get(item, id), source);
