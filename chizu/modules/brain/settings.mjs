// 設定頁的「第二大腦」一節。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Field, Stepper, toast, useAsync } from '../../core/ui.mjs';
import { STAGES, WATER } from './think.mjs';
import { dropVectors } from './rag.mjs';

export default function BrainSettings() {
  const water = { ...WATER, ...settings.get('brain.water', {}) }, no = Object.keys(settings.get('brain.nolink', {})).length, [vec] = useAsync(async () => { const p = (await import('../../ai/embed.mjs')).embedder(); return p ? { name: p.name || p.title || '你接的模型' } : null; }, []), [busy, setBusy] = useState(false);
  const clear = async () => { setBusy(true); const n = await dropVectors(); setBusy(false); toast(n ? `清掉 ${n} 則的計算結果，下次問會重算` : '沒有存過的結果'); };
  return html`<div class="cz-form"><${Field} row label="重溫一天幾則"><${Stepper} label="重溫一天幾則" unit="則" min=${1} max=${10} value=${settings.get('brain.recall.n', 3)} onChange=${(v) => { settings.set('brain.recall.n', v); settings.set('brain.today', null); }} /></${Field}>
    <${Field} row label="「最近在想」看多久"><${Stepper} label="看多久" unit="天" min=${7} max=${90} step=${7} value=${settings.get('brain.radar.days', 21)} onChange=${(v) => settings.set('brain.radar.days', v)} /></${Field}>
    ${STAGES.map((s) => html`<${Field} key=${s.id} row label=${`${s.name}多久澆一次水`}><${Stepper} label=${s.name} unit="天" min=${3} max=${365} step=${s.id === 'evergreen' ? 10 : 1} value=${water[s.id]} onChange=${(v) => settings.set('brain.water', (w = {}) => ({ ...w, [s.id]: v }))} /></${Field}>`)}
    <${Field} row label="問答怎麼找" hint=${vec ? `除了關鍵字，也用「${vec.name}」比對意思。算過的存在這台裝置。` : '用關鍵字和詞頻，全部在這台裝置上算。接了有向量功能的模型，就會多比對意思。'}>${vec ? html`<${Btn} size="s" busy=${busy} onClick=${clear}>清掉重算</${Btn}>` : html`<a class="cz-btn is-soft sz-s" href="#/settings/ai">設定模型</a>`}</${Field}>
    ${no > 0 && html`<${Field} row label="按過「不用」的連結" hint=${`有 ${no} 組不再建議`}><${Btn} size="s" onClick=${() => { settings.set('brain.nolink', {}); toast('會重新建議'); }}>全部重來</${Btn}></${Field}>`}</div>`;
}
