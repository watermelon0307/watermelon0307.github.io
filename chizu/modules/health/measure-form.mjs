// 記一次量測：一個數字、什麼時候。血壓可以順手記心率。
import { html, useState } from '../../core/lib.mjs';
import { atISO, hm, timeOf, today } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Chip, DateField, Field, Input, Options, TimeField, sheet, toast } from '../../core/ui.mjs';
import { addMeasure, drop, lastOf, listOf } from './data.mjs';
import { FACES, MEASURES, shown, read } from './measures.mjs';
import { attempt, say } from './parts.mjs';

export function openMeasure(type, rec) { const m = MEASURES[type]; return sheet(({ close }) => html`<${Form} type=${type} rec=${rec} close=${close} />`, { title: rec ? `改${m.name}` : `記${m.name}`, size: 's' }); }
function Form({ type, rec, close }) {
  const m = MEASURES[type], last = lastOf(type), [a, setA] = useState(rec ? String(rec.value) : m.scale ? 3 : ''), [b, setB] = useState(rec?.value2 != null ? String(rec.value2) : ''), [p, setP] = useState(''), [note, setNote] = useState(rec?.note || ''), [date, setDate] = useState(rec?.date || today()), [time, setTime] = useState(rec?.at ? timeOf(rec.at) : null);
  const save = () => { try { if (date === today() && time && time > hm()) throw new Error('這個時間還沒到'); store.tx(rec ? '改' + m.name : '記下' + m.name, () => { if (rec) store.update(rec.id, { ...read(type, a, b), note: note.trim(), date, at: m.daily ? null : atISO(date, time || '12:00') }); else { addMeasure(type, { value: a, value2: b, date, time: time || undefined, note }); if (p) addMeasure('pulse', { value: p, date, time: time || undefined }); } }); close(true); toast(rec ? '改好了' : '記好了', { undo: true, icon: m.icon }); } catch (e) { say(e); } };
  const kinds = m.what ? [...new Set([...listOf(type)].reverse().map((o) => o.note).filter(Boolean))].slice(0, 6) : [], num = (value, set, label, ph, auto) => html`<${Input} type="number" inputmode=${m.digits ? 'decimal' : 'numeric'} step=${m.digits ? '0.1' : '1'} value=${value} placeholder=${ph} aria-label=${label} auto=${auto} onInput=${set} onEnter=${save} end=${m.unit && html`<span class="hl-u">${m.unit}</span>`} />`;
  return html`<div class="cz-form">${m.scale ? html`<${Options} label="心情" cols=${5} value=${+a} options=${FACES} onChange=${setA} />` : m.two ? html`<div class="cz-form-2"><${Field} label=${m.two[0]}>${num(a, setA, m.two[0], last ? String(last.value) : '120', !rec)}</${Field}><${Field} label=${m.two[1]}>${num(b, setB, m.two[1], last ? String(last.value2) : '80')}</${Field}></div>${!rec && html`<${Field} label="心率（可以不填）"><${Input} type="number" inputmode="numeric" value=${p} onInput=${setP} onEnter=${save} end=${html`<span class="hl-u">${MEASURES.pulse.unit}</span>`} /></${Field}>`}` : html`<${Field} label=${m.name}>${num(a, setA, m.name, last ? `上次 ${shown(type, last)}` : `例如 ${m.start}`, !rec)}</${Field}>`}
    ${m.what && html`<${Field} label="做了什麼"><${Input} value=${note} placeholder="例如：慢跑" onInput=${setNote} />${kinds.length > 0 && html`<div class="hl-chips hl-gap">${kinds.map((k) => html`<${Chip} key=${k} on=${note === k} onClick=${() => setNote(k)}>${k}</${Chip}>`)}</div>`}</${Field}>`}
    <div class="cz-form-2"><${Field} label="哪一天"><${DateField} value=${date} clear=${false} max=${today()} onChange=${setDate} /></${Field}>${!m.daily && html`<${Field} label="幾點"><${TimeField} value=${time} placeholder=${date === today() ? '現在' : '中午'} onChange=${setTime} /></${Field}>`}</div>${!m.what && html`<${Field} label="備註"><${Input} value=${note} placeholder="可以不寫" onInput=${setNote} onEnter=${save} /></${Field}>`}
    <div class="hl-foot">${rec && html`<${Btn} kind="danger" icon="trash-2" onClick=${() => { close(true); attempt(() => drop(rec.id, '刪掉' + m.name), '刪掉了'); }}>刪掉</${Btn}>`}<${Btn} kind="primary" block onClick=${save}>${rec ? '儲存' : '記下來'}</${Btn}></div></div>`;
}
