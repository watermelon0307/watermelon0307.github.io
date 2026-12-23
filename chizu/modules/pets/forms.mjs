// 寵物的表單：護照、照顧紀錄、每天的事、提醒。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { addDays, today } from '../../core/time.mjs';
import { Btn, Field, IconBtn, Input, TimeField, Toggle, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { Foot, attempt, uid } from '../home/life/kit.mjs';
import { KINDS, RECORDS, SEX, namesFor, nextDays } from './facts.mjs';
import { addRecord, family, pets, records, saveRecord } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const BREEDS = { cat: ['米克斯', '英國短毛貓', '美國短毛貓', '布偶貓', '暹羅貓', '波斯貓', '摺耳貓', '橘貓', '三花貓'], dog: ['米克斯', '柴犬', '貴賓', '柯基', '臘腸', '黃金獵犬', '拉布拉多', '馬爾濟斯', '法國鬥牛犬', '雪納瑞'] };
/** 護照。open:'life' 時直接寫照顧說明那一段 */
export const openPet = ({ id, open } = {}) => { const p = id ? pets.peek(id) : null, mate = !p && family()[0]; return openForm({
  title: p ? (open === 'life' ? `照顧${p.title}的時候` : `修改「${p.title}」`) : '加一隻', ok: p ? '儲存' : '做好護照', value: p || { kind: 'cat', sex: '', vet: mate?.vet || '', vetPhone: mate?.vetPhone || '', sos: mate?.sos || '', sosPhone: mate?.sosPhone || '', owner: mate?.owner || '', ownerPhone: mate?.ownerPhone || '' },
  fields: open === 'life' ? CARE.map((f) => ({ ...f, more: false })) : [
    { id: 'photo', label: '大頭照', type: 'photo', ratio: '4/3' }, { id: 'title', label: '名字', required: '牠叫什麼名字？', placeholder: '咪咪', auto: !p }, { id: 'kind', label: '是什麼', type: 'opts', cols: 4, options: KINDS },
    { id: 'breed', label: '品種', half: true, list: (d) => BREEDS[d.kind] || [], placeholder: '米克斯' }, { id: 'sex', label: '性別', type: 'pick', options: SEX, half: true }, { id: 'born', label: '生日', type: 'date', half: true, hint: '不確定就選大概的' }, { id: 'home', label: '來家裡的那天', type: 'date', half: true }, { id: 'fixed', label: '已經結紮', type: 'toggle', when: (d) => ['cat', 'dog', 'rabbit'].includes(d.kind) },
    { id: 'coat', label: '毛色特徵', more: true, placeholder: '橘白，尾巴尖有一點白' }, { id: 'chip', label: '晶片號碼', more: true, inputmode: 'numeric' }, ...CARE],
  save: (d) => { if (p) return pets.save(id, d); const daily = { dog: ['早餐', '散步', '晚餐'], cat: ['早餐', '清貓砂', '晚餐'] }[d.kind] || ['餵食']; return pets.add({ ...d, daily: daily.map((name) => ({ id: uid(), name, at: { 早餐: '08:00', 晚餐: '18:30', 散步: '19:00', 清貓砂: '20:00', 餵食: '08:00' }[name] })), order: family().length }); }
}).then((r) => { if (r?.id && !p) { settings.set('pets.last', r.id); toast(`${r.title}的護照做好了`, { undo: true }); } return r; }); };
const CARE = [{ id: 'food', label: '吃什麼、吃多少', type: 'area', rows: 2, more: true, placeholder: '早晚各一包 60 公克，加一匙水' }, { id: 'allergy', label: '不能吃', more: true, placeholder: '雞肉會起疹子' }, { id: 'likes', label: '喜歡', half: true, more: true, placeholder: '摸下巴、紙箱' }, { id: 'fears', label: '害怕', half: true, more: true, placeholder: '吸塵器、打雷' },
  { id: 'vet', label: '常去的獸醫', half: true, more: true }, { id: 'vetPhone', label: '電話', half: true, more: true, inputmode: 'tel' }, { id: 'sos', label: '24 小時醫院', half: true, more: true }, { id: 'sosPhone', label: '電話', half: true, more: true, inputmode: 'tel' }, { id: 'owner', label: '出事找誰', half: true, more: true }, { id: 'ownerPhone', label: '電話', half: true, more: true, inputmode: 'tel' }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true }];

const TIMES = [{ v: '08:00', label: '早' }, { v: '13:00', label: '中' }, { v: '20:00', label: '晚' }], has = (...k) => (d) => k.includes(d.kind);
/** 照顧紀錄：先選是哪一種，欄位跟著變。下次的日子照常見的間隔先填，獸醫說不一樣就改掉 */
export const openRecord = (petId, { id, value } = {}) => { const p = pets.peek(petId), old = id && records.peek(id), guess = (d) => { const n = nextDays(d.kind, d.title || ''); return { next: n && d.date ? addDays(d.date, n) : null }; }; return openForm({
  title: old ? '修改紀錄' : `${p.title}・記一筆`, ok: old ? '儲存' : '記下來', remove: old && (() => attempt(() => records.drop(id, `刪除「${old.title}」`), '刪掉了')), value: old || { kind: 'vaccine', date: today(), title: '', times: ['08:00', '20:00'], ...guess({ kind: 'vaccine', date: today() }), clinic: p.vet || '', ...value }, fields: [
    !old && { id: 'kind', type: 'opts', cols: 4, options: Object.entries(RECORDS).map(([v, r]) => ({ v, label: r.label, icon: r.icon })), change: (kind, d) => ({ title: '', ...guess({ ...d, kind, title: '' }) }) },
    { id: 'weight', label: '幾公斤', type: 'number', unit: '公斤', when: has('weight'), required: '寫上量到的公斤數', placeholder: '4.2', auto: true },
    { id: 'names', type: 'node', when: (d) => namesFor(d.kind, p.kind).length > 0 && !old, render: ({ d, set }) => html`<div class="cz-chips pt-names">${namesFor(d.kind, p.kind).map((n) => html`<button type="button" key=${n} class=${'cz-chip' + (d.title === n ? ' is-on' : '')} aria-pressed=${d.title === n} onClick=${() => set({ title: n, ...guess({ ...d, title: n }) })}><span>${n}</span></button>`)}</div>` },
    { id: 'title', label: '名稱', when: (d) => d.kind !== 'weight', required: '寫一下是什麼', placeholder: '自己寫也可以' },
    { id: 'dose', label: '一次多少', when: has('med'), placeholder: '半顆', half: true }, { id: 'times', label: '什麼時候吃', type: 'multi', options: TIMES, when: has('med') },
    { id: 'date', label: '哪天', type: 'date', required: true, half: true, change: (date, d) => (d.kind === 'med' || !nextDays(d.kind, d.title || '') ? {} : guess({ ...d, date })) }, { id: 'until', label: '吃到哪天', type: 'date', when: has('med'), half: true }, { id: 'next', label: '下次', type: 'date', half: true, when: has('vaccine', 'deworm', 'visit', 'groom'), placeholder: '不用再做' },
    { id: 'clinic', label: '在哪裡', half: true, when: has('vaccine', 'deworm', 'visit', 'groom') }, { id: 'cost', label: '花費', type: 'money', half: true, when: has('vaccine', 'deworm', 'visit', 'med', 'groom') }, { id: 'book', label: '順便記帳', type: 'toggle', when: (d) => !old && Number(d.cost) > 0 },
    { id: 'note', label: '備註', type: 'area', rows: 2, placeholder: '醫師說的、反應怎麼樣' }, { id: 'files', label: '附件', type: 'files', more: true, placeholder: '加疫苗本、藥袋照片', when: (d) => d.kind !== 'weight' }].filter(Boolean),
  note: '間隔是一般的建議，獸醫說的為準。',
  save: async ({ names, ...d }) => { const r = old ? saveRecord(id, d) : addRecord(petId, d); if (d.book && d.cost > 0) await (await import('../ledger/data.mjs')).record({ title: `${p.title} ${r.title}`, amount: d.cost, category: '寵物', date: d.date, shop: d.clinic || '' }, { label: '記一筆寵物花費' }); return r; }
}).then((r) => { if (r?.id && !old) toast(`${p.title}的${RECORDS[r.kind].label}記好了${r.next ? `，下次 ${r.next.slice(5).replace('-', '/')}` : ''}`, { undo: true }); return r; }); };

/** 每天固定的事：吃飯、散步、清貓砂 */
export const openDaily = (petId) => sheet(({ close }) => html`<${Daily} petId=${petId} close=${close} />`, { title: '每天的事', size: 's' }).done;
function Daily({ petId, close }) {
  const p = pets.get(petId), [list, set] = useState(p.daily || []), put = (i, x) => set(list.map((y, j) => (j === i ? { ...y, ...x } : y)));
  return html`<div class="lf-form"><ul class="lf-full pt-plan">${list.map((x, i) => html`<li key=${x.id}><${Input} value=${x.name} placeholder="早餐" aria-label="做什麼" onInput=${(name) => put(i, { name })} /><${TimeField} value=${x.at || null} label="幾點" onChange=${(at) => put(i, { at })} /><${IconBtn} n="x" label=${`拿掉${x.name}`} onClick=${() => set(list.filter((_, j) => j !== i))} /></li>`)}</ul>
    <div class="lf-full"><${Btn} icon="plus" onClick=${() => set([...list, { id: uid(), name: '', at: null }])}>加一件</${Btn}></div><p class="lf-note">正在吃的藥不用寫在這裡，記「用藥」就會自動出現。</p><${Foot} ok="儲存" onOk=${() => { attempt(() => pets.save(petId, { daily: list.filter((x) => x.name.trim()) }, { label: '調整每天的事' }), '調整好了'); close(); }} /></div>`;
}
export const openReminders = () => sheet(() => html`<${Prefs} />`, { title: '寵物的提醒', size: 's' });
function Prefs() {
  const [, tick] = useState(0), put = (k, v) => { settings.set(k, v); tick((n) => n + 1); }, row = (k, label, hint, def) => html`<div class="lf-full"><${Field} label=${label} hint=${hint} row><${Toggle} on=${settings.get(k, def)} label=${label} onChange=${(v) => put(k, v)} /></${Field}></div>`;
  return html`<div class="lf-form">${row('pets.remind', '疫苗、驅蟲快到的時候', '前一週和當天各說一次', true)}${row('pets.remindMed', '該吃藥的時候', '用藥紀錄上寫的時間', true)}${row('pets.remindStock', '飼料、貓砂快用完的時候', '只說一次，剩幾天說可以在用品裡改', true)}${row('pets.remindDaily', '每天的事', '吃飯、散步，有寫時間的才提醒', false)}<div class="lf-full"><${Field} label="疫苗、驅蟲、用品幾點說"><${TimeField} value=${settings.get('pets.remindAt', '10:25')} label="提醒時間" onChange=${(v) => v && put('pets.remindAt', v)} /></${Field}></div></div>`;
}
