// 參加的人：打名字或信箱、從名片夾選一個人，或一次加一整組。名片夾的群組就是記在每個人身上的標籤。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { isOn } from '../../../core/registry.mjs';
import { go } from '../../../core/router.mjs';
import { same } from '../../../core/find.mjs';
import { groupsOf, listOf, people, val } from '../../contacts/data.mjs';
import { Btn, Chip, Input, menu } from '../../../core/ui.mjs';

const asGuest = (p) => ({ name: p.title, personId: p.id, email: val(listOf(p.emails)[0]) || undefined }), inside = (list, p) => list.some((x) => x.personId === p.id || x.name === p.title);
/** 把一整組人加進來，已經在裡面的不重複 → 新的清單 */
export const addGroup = (list, tag) => [...list, ...people().filter((p) => p.title && p.tags?.includes(tag) && !inside(list, p)).map(asGuest)];
/** 用說的：群組的名稱 → 加好的清單。找不到就列出有哪些 */
export function addGroups(list, names) {
  const all = groupsOf(people()).map(([g]) => g); let out = list;
  for (const n of [].concat(names)) { const g = all.find((x) => same(x, n)); if (!g) throw new Error(all.length ? `名片夾沒有「${n}」這個群組。有：${all.slice(0, 12).join('、')}` : '名片夾還沒有群組。先把幾個人放進同一個群組。'); out = addGroup(out, g); }
  return out;
}
function groupMenu(e, value, onChange) {
  const list = groupsOf(people()); if (!list.length) return menu(e.currentTarget, [{ label: '到名片夾分群組', icon: 'address-book', hint: '把幾個人放進同一個群組，這裡就能一次加', run: () => go('#/contacts', { tab: true }) }], { title: '還沒有群組' });
  return menu(e.currentTarget, list.map(([g, n]) => { const next = addGroup(value, g), more = next.length - value.length; return { label: g, icon: 'users-round', hint: more ? `${n} 人` : '都在裡面了', disabled: !more, run: () => onChange(next) }; }), { title: '加哪一組' });
}
export function People({ value, onChange }) {
  const [v, set] = useState(''), q = v.trim(), hits = q ? store.all('person').filter((p) => (p.title + (p.nick || '')).includes(q) && !value.some((x) => x.personId === p.id)).slice(0, 5) : [];
  const add = (t) => { const l = String(t).split(/[、,，\s]+/).map((x) => x.trim()).filter(Boolean).map((x) => (/@/.test(x) ? { name: x.split('@')[0], email: x } : { name: x })).filter((x) => !value.some((p) => p.name === x.name)); if (l.length) onChange([...value, ...l]); set(''); };
  const pick = (p) => (e) => { e.preventDefault(); onChange([...value, asGuest(p)]); set(''); };
  return html`<div class="cm-people">${value.length > 0 && html`<div class="cz-chips">${value.map((p, i) => html`<${Chip} key=${p.name + i} icon="user" onRemove=${() => onChange(value.filter((_, k) => k !== i))}>${p.name}</${Chip}>`)}</div>`}
    <${Input} icon="user-round-check" value=${v} placeholder="名字或電子郵件" onInput=${set} onEnter=${() => add(v)} onBlur=${() => setTimeout(() => v.trim() && add(v), 180)} />
    ${hits.length > 0 && html`<div class="cz-chips">${hits.map((p) => html`<button type="button" key=${p.id} class="cz-chip is-ghost" onMouseDown=${pick(p)}>${p.title}</button>`)}</div>`}
    ${isOn('contacts') && people().length > 0 && html`<div><${Btn} size="s" icon="users-round" onClick=${(e) => groupMenu(e, value, onChange)}>加一組人</${Btn}></div>`}</div>`;
}
