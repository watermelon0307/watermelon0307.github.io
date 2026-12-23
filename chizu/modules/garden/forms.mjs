// 花園的幾張表單：加一盆、記一筆照顧、哪裡不對勁、提醒。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Field, TimeField, Toggle, sheet, toast } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { KINDS, PLACES, care, editLog, plants, sills } from './data.mjs';
import { Plant, PotIcon } from './art.mjs';
import { POTS } from './draw.mjs';
import { SHAPES, SPECIES, TROUBLES, speciesOf } from './species.mjs';

const uniq = (l) => [...new Set(l.filter(Boolean))];
/** 加一盆：打出種類，畫面上就長出那一種的樣子 */
export const openPlant = ({ id, value } = {}) => { const p = id ? plants.peek(id) : value || {}; return openForm({
  title: id ? `修改「${p.title}」` : '加一盆', ok: id ? '儲存' : '放上窗台', value: { pot: 'cup', color: '#d98f5f', place: sills()[0]?.name || '', since: today(), ...p }, fields: [
    { id: 'look', type: 'node', render: ({ d }) => html`<div class="gd-look"><${Plant} p=${{ ...d, id: id || 'new' }} size=${128} /></div>` },
    { id: 'species', label: '是什麼植物', list: SPECIES.map((s) => s.name), placeholder: '龜背芋', auto: !id, hint: (d) => { const s = speciesOf(d.species); return s ? `夏天約 ${s.summer} 天、冬天約 ${s.winter} 天澆一次。${s.light}` : d.species ? '沒收過這一種，先照一般觀葉植物算，選一個像的樣子' : ''; } },
    { id: 'shape', label: '長得像', type: 'pick', options: SHAPES, placeholder: '自動', when: (d) => !!d.species && !speciesOf(d.species) },
    { id: 'title', label: '叫它什麼', placeholder: '小綠，不取也可以', half: true }, { id: 'place', label: '放在哪', list: uniq([...sills().map((s) => s.name), ...PLACES]), placeholder: '客廳窗邊', half: true },
    { id: 'pot', label: '盆子', type: 'opts', cols: 4, options: POTS.map((x) => ({ ...x, node: html`<${PotIcon} pot=${x.v} />` })) }, { id: 'color', label: '盆子顏色', type: 'dots', colors: [['#d98f5f', '陶土'], ['#f3efe6', '米白'], ['#8a8f96', '水泥灰'], ['#7fa3b8', '灰藍'], ['#8fa87c', '灰綠'], ['#e6bd62', '芥末'], ['#5a4a42', '深咖啡']] },
    { id: 'since', label: '哪天來的', type: 'date', half: true, more: true }, { id: 'fixed', label: '固定幾天澆一次', type: 'number', unit: '天', half: true, more: true, placeholder: '自動' }, { id: 'photo', label: '照片', type: 'photo', more: true }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true }],
  save: ({ look, ...d }) => { const s = speciesOf(d.species), name = d.title || d.species; if (!name) throw Object.assign(new Error('寫一下是什麼植物，或幫它取個名字'), { field: 'species' }); const v = { ...d, title: name, species: d.species || '', shape: s ? null : d.shape || null, fixed: d.fixed > 0 ? Math.round(d.fixed) : null }; return id ? plants.save(id, v) : plants.add({ ...v, log: [], order: plants.all().length }); }
}).then((r) => { if (r?.id && !id) toast(`「${r.title}」在${r.place || '窗台'}住下來了`, { undo: true }); return r; }); };

/** 記一筆，也能補記以前的 */
export const openCare = (id, kind, old) => openForm({
  title: `${KINDS[kind][0]}${old ? '' : `：${plants.peek(id).title}`}`, size: 's', ok: '記下來', value: old || { at: today(), note: '' }, fields: [{ id: 'at', label: '哪天', type: 'date', required: true }, { id: 'note', label: kind === 'note' ? '寫什麼' : '備註', type: 'area', rows: 2, required: kind === 'note' && '寫一點再記', placeholder: { water: '澆到水流出來', feed: '液肥稀釋 1000 倍', repot: '換 6 吋盆，加了珍珠石', prune: '剪下來的插水裡' }[kind] || '長出新葉子了' }, { id: 'photo', label: '照片', type: 'photo' }],
  save: ({ at, note, photo }) => (old ? editLog(id, old.id, { at, note, photo }) : care(id, kind, { at, note, photo }))
});
/** 哪裡不對勁：勾選看到的狀況，馬上給一個可以先做的事 */
export const openSick = (id) => openForm({
  title: '哪裡不對勁', size: 's', ok: '記下來觀察', value: { at: today(), trouble: [], note: '' }, fields: [{ id: 'trouble', label: '看到什麼', type: 'multi', options: TROUBLES },
    { id: 'tips', type: 'node', when: (d) => d.trouble?.length > 0, render: ({ d }) => html`<dl class="gd-tips">${TROUBLES.filter((t) => d.trouble.includes(t.v)).map((t) => html`<dt key=${t.v}>${t.label}</dt><dd>${t.why}</dd>`)}</dl>` }, { id: 'photo', label: '拍下來，過幾天好比較', type: 'photo' }, { id: 'note', label: '備註', type: 'area', rows: 1, placeholder: '上週換過位置' }],
  save: ({ at, trouble, note, photo }) => { if (!trouble.length && !note && !photo?.length) throw new Error('勾一個看到的狀況，或寫一句話'); return care(id, 'sick', { at, trouble, note, photo }); }
}).then((r) => { if (r?.id) toast('記下來了，好了再回來按一下', { undo: true }); });

export const openReminders = () => sheet(() => html`<${Prefs} />`, { title: '花園的提醒', size: 's' });
function Prefs() {
  const on = settings.get('garden.remind', true), [, tick] = useState(0);
  return html`<div class="lf-form"><div class="lf-full"><${Field} label="要澆水的那天提醒我" hint="一天只說一次，不會一直催" row><${Toggle} on=${on} label="澆水提醒" onChange=${(v) => { settings.set('garden.remind', v); tick((n) => n + 1); }} /></${Field}></div>${on && html`<div class="lf-full"><${Field} label="什麼時候提醒"><${TimeField} value=${settings.get('garden.remindAt', '08:40')} label="提醒時間" onChange=${(v) => v && settings.set('garden.remindAt', v)} /></${Field}></div>`}</div>`;
}
