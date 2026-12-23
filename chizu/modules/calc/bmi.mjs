// BMI：只看身高體重這一個數字，不做健康評分。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Page, Field } from '../../core/ui.mjs';
import { Num } from './parts.mjs';
import { bmiOf, BMI_LEVELS } from './money.mjs';

const LOW = 15, HIGH = 35, at = (v) => Math.max(0, Math.min(100, ((v - LOW) / (HIGH - LOW)) * 100)) + '%';
export default function Bmi() {
  const [v, set] = settings.use('calc.bmi', { cm: '', kg: '' }), r = bmiOf(v.cm, v.kg), marks = BMI_LEVELS.slice(0, -1).map((l) => l.to);
  return html`<${Page} class="calc" back title="BMI"><div class="calc-two"><div class="cz-form"><${Field} label="身高"><${Num} label="身高" value=${v.cm} onChange=${(cm) => set({ ...v, cm })} end="公分" placeholder="165" /></${Field}><${Field} label="體重"><${Num} label="體重" value=${v.kg} onChange=${(kg) => set({ ...v, kg })} end="公斤" placeholder="55" /></${Field}></div>
    <div>${r ? html`<div class="calc-big"><small>${r.level}</small><strong>${r.bmi}</strong></div><div class="calc-scale" aria-hidden="true"><i style=${{ left: at(18.5), right: `calc(100% - ${at(24)})` }} /><b style=${{ left: at(r.bmi) }} />${marks.map((m) => html`<span key=${m} style=${{ left: at(m) }}>${m}</span>`)}</div><p class="calc-hint">身高 ${v.cm} 公分，一般範圍大約是 ${r.from} 到 ${r.to} 公斤。</p>` : html`<p class="calc-hint">填身高和體重。</p>`}<p class="calc-by">這是衛福部給成人的分法，看不出肌肉和脂肪；未成年、懷孕或常重訓的人不適用。數字存在這台裝置。</p></div></div></${Page}>`;
}
