// 一次很多筆：先列出來，勾要的、改錯的，再一起建立。重複加入的預設不勾。
import { html } from '../../../core/lib.mjs';
import { Check, IconBtn, Btn, Icon, cx } from '../../../core/ui.mjs';
import { asksOf, problems, twinOf } from './draft.mjs';
import { clashOf } from '../plan/check.mjs';
import { sayDay, sayRule } from './words.mjs';
import { Said } from './quick.mjs';

export const whenOf = (f) => (!f.date ? '還沒選日期' : `${sayDay(f.date)} ${f.allDay ? (f.endDate > f.date ? `到 ${sayDay(f.endDate)}` : '整天') : f.start ? `${f.start} – ${f.end}` : '還沒選時間'}${f.recurrence ? `・${sayRule(f)}` : ''}`);
// 這一筆要注意什麼（只說最重要的一件）
export function warnOf(f) { const p = problems(f)[0]; if (p) return { bad: true, text: asksOf(f)[0]?.text || p.text }; const twin = twinOf(f); if (twin) return { twin: true, text: '日曆上已經有一樣的' }; const ask = asksOf(f)[0]; if (ask) return { text: ask.text }; const c = clashOf(f); return c.hits.length ? { text: `和「${c.hits[0].title}」撞到` } : null; }

export function Many({ forms, off, onToggle, onEdit, onAll }) {
  const on = forms.filter((_, i) => !off.has(i)).length;
  return html`<section class="cm-many"><header><b>找到 ${forms.length} 件</b><span class="sp" />${forms.length > 1 && html`<${Btn} kind="plain" size="s" onClick=${() => onAll(on < forms.length)}>${on < forms.length ? '全選' : '全不選'}</${Btn}>`}</header>
    ${forms.map((f, i) => { const w = warnOf(f); return html`<div key=${i} class=${cx('cm-one', off.has(i) && 'is-off')}><${Check} on=${!off.has(i)} label=${`要不要「${f.title || '未命名'}」`} onChange=${() => onToggle(i)} /><button type="button" onClick=${() => onEdit(i)}><b>${f.title || '還沒有名稱'}</b><small>${whenOf(f)}${f.location ? `・${f.location}` : ''}</small><${Said} form=${f} />${w && html`<small class=${cx('cm-warn', w.bad && 'is-bad')}><${Icon} n=${w.twin ? 'copy' : 'triangle-alert'} />${w.text}</small>`}</button><${IconBtn} n="pencil" size="s" label=${`修改「${f.title || '未命名'}」`} onClick=${() => onEdit(i)} /></div>`; })}</section>`;
}
