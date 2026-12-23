// 參加的人：打名字加進來，認得的會連到名片
import { html, useId, useState } from '../../core/lib.mjs';
import { Chip, Input, Btn, menu, prompt } from '../../core/ui.mjs';
import { titleOf } from '../../core/registry.mjs';
import { people as contacts } from '../contacts/data.mjs';
import { contactOf, personOf } from './data.mjs';
import { peopleOf } from './logic.mjs';

export function PeopleInput({ value = [], onChange, onAdd }) {
  const [t, set] = useState(''), id = useId(), known = contacts().map(titleOf).filter((n) => !value.some((p) => p.name === n)).slice(0, 60);
  const add = () => { const fresh = [...new Set(t.split(/[、，,;；\n]+/).map((s) => s.trim()).filter(Boolean))].filter((n) => !value.some((p) => p.name === n)).map((n) => personOf(contactOf(n) || n)); set(''); if (!fresh.length) return; if (onAdd) onAdd(fresh); else onChange([...value, ...fresh]); };
  return html`<div class="mt-people">${value.length > 0 && html`<div class="cz-chips">${value.map((p) => html`<${Chip} key=${p.id} icon="user" onRemove=${() => onChange(value.filter((x) => x.id !== p.id))}>${p.name}</${Chip}>`)}</div>`}
    <${Input} value=${t} onInput=${set} onEnter=${add} list=${id} placeholder="加名字，好幾個用頓號分開" aria-label="加參加的人" enterkeyhint="done" end=${t.trim() && html`<${Btn} size="s" kind="plain" onClick=${add}>加入</${Btn}>`} /><datalist id=${id}>${known.map((n) => html`<option key=${n} value=${n} />`)}</datalist></div>`;
}
/** 選負責的人：我、在場的人、或打一個名字 */
export function whoMenu(anchor, m, value, pick) {
  const list = ['我', ...peopleOf(m).map((p) => p.name).filter((n) => n && n !== '我')], other = value && !list.includes(value) ? [value] : [];
  return menu(anchor, [...[...list, ...other].map((n) => ({ label: n, icon: 'user', checked: value === n, run: () => pick(n) })), { label: '其他人', icon: 'pencil', run: async () => { const n = await prompt({ title: '交給誰', placeholder: '名字' }); if (n?.trim()) pick(n.trim()); } }, value && '-', value && { label: '先不指定', icon: 'x', run: () => pick('') }], { title: '交給誰' });
}
