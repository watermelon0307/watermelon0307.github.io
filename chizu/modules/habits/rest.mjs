// 休息模式：全部習慣先放著，這段日子不算中斷。
import { html, useState } from '../../core/lib.mjs';
import { today, addDays, diffDays } from '../../core/time.mjs';
import { sheet, Btn, Options, DateField, Field, Input, toast } from '../../core/ui.mjs';
import { goAway } from './data.mjs';

const WHY = [{ v: '身體不舒服', label: '生病', icon: 'thermometer' }, { v: '旅行中', label: '旅行', icon: 'luggage' }, { v: '準備考試', label: '考試', icon: 'graduation-cap' }, { v: '想休息一下', label: '休息', icon: 'moon' }];
export const openRest = () => sheet(({ close }) => html`<${Rest} close=${close} />`, { title: '休息模式', size: 's', center: true });
function Rest({ close }) {
  const T = today(), [why, setWhy] = useState(WHY[3].v), [from, setFrom] = useState(T), [to, setTo] = useState(null), n = to ? diffDays(from, to) + 1 : 0, known = WHY.some((x) => x.v === why);
  const ok = () => { goAway({ from, to, why: why.trim() || WHY[3].v }); close(); toast('好好休息，島會等你', { icon: 'moon' }); };
  return html`<div class="hi-form"><${Options} label="原因" cols=${4} value=${known ? why : ''} options=${WHY} onChange=${setWhy} /><${Input} value=${known ? '' : why} onInput=${(v) => setWhy(v || WHY[3].v)} placeholder="或自己寫" aria-label="原因" />
    <div class="hi-form-r"><span>從</span><${DateField} value=${from} clear=${false} onChange=${(d) => { if (d) { setFrom(d); if (to && to < d) setTo(null); } }} label="從哪天" /></div><div class="hi-form-r"><span>到</span><${DateField} value=${to} min=${from} placeholder="還不知道" onChange=${setTo} label="到哪天" /></div>
    <div class="cz-chips">${[3, 7, 14].map((d) => html`<button type="button" class="cz-chip" key=${d} onClick=${() => setTo(addDays(from, d - 1))}>${d} 天</button>`)}</div><p class="hi-quiet">${n ? `這 ${n} 天` : '這段期間'}不提醒，也不算中斷。想做的還是可以打勾。</p>
    <footer class="hi-foot"><${Btn} kind="primary" onClick=${ok}>開始休息</${Btn}></footer></div>`;
}
