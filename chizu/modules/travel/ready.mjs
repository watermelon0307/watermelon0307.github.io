// 出發前：護照、簽證、時差、插座、緊急電話，和幾件容易忘的事。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Check, Icon, cx } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { homeZone, isoOf, abroad, linkTo, ticketsOf, trips, tzOf } from './data.mjs';
import { COUNTRY, gapText, plugText, timeGap } from './facts.mjs';
import { VISA, todo } from './ready-list.mjs';

const openPassport = () => openForm({ title: '護照', size: 's', value: { until: settings.peek('travel.passport', null) }, fields: [{ id: 'until', label: '哪天到期', type: 'date', required: '選一下到期日', hint: '在有照片那一頁。只存這一天，不用填號碼' }], save: (d) => { settings.set('travel.passport', d.until); return d; } });
const openVisa = (t) => openForm({ title: '簽證', size: 's', value: { visa: t.visa || '', visaNote: t.visaNote || '' }, note: '規定常常在改，去那個國家的官方網站查最準。', fields: [{ id: 'visa', type: 'opts', options: VISA }, { id: 'visaNote', label: '備註', placeholder: '免簽 90 天、效期、申請編號' }], save: (d) => trips.save(t.id, d, { label: '改簽證' }) });
export function Ready({ t }) {
  const pane = usePane(), list = todo(t), iso = isoOf(t), c = COUNTRY[iso], gap = timeGap(tzOf(t), homeZone(), t.start || today()), files = ticketsOf(t.id).filter((k) => k.files?.length).length, [, tick] = useState(0);
  const flip = (x) => trips.save(t.id, { ready: { ...t.ready, [x.id]: !x.ok } }, { label: x.ok ? `「${x.title}」還沒好` : `「${x.title}」弄好了` }), open = (x) => (x.kind === 'passport' ? openPassport().then(() => tick((n) => n + 1)) : x.kind === 'visa' ? openVisa(t) : x.kind === 'pack' ? pane.go(linkTo(t.id, 'pack')) : flip(x));
  return html`<ul class="tv-ready">${list.map((x) => html`<li key=${x.id} class=${cx(x.ok && 'is-ok', x.bad && 'is-bad')}><${Check} on=${x.ok} label=${x.title} onChange=${() => open(x)} /><button type="button" onClick=${() => open(x)}><b>${x.title}</b>${x.note && html`<small>${x.note}</small>`}</button>${x.kind && html`<${Icon} n="chevron-right" />`}</li>`)}</ul>
    ${abroad(t) && html`<section class="tv-there"><h2>到了那邊</h2><dl><div><${Icon} n="clock" /><dt>時差</dt><dd>${gapText(gap)}</dd></div>${c && html`<div><${Icon} n="plug" /><dt>插座</dt><dd>${plugText(iso)}</dd></div><div><${Icon} n="siren" /><dt>緊急電話</dt><dd>${c.police === c.ambulance ? html`報警、救護車都打 <a href=${'tel:' + c.police}>${c.police}</a>` : html`報警 <a href=${'tel:' + c.police}>${c.police}</a>，救護車 <a href=${'tel:' + c.ambulance}>${c.ambulance}</a>`}</dd></div>`}<div><${Icon} n="phone" /><dt>護照掉了</dt><dd>外交部急難救助 <a href="tel:+886800085095">+886 800 085 095</a></dd></div></dl></section>`}
    <p class="lf-hint"><${Icon} n="cloud-off" /><span>行程、行李、地圖${files ? `和 ${files} 張票的檔案` : ''}都存在這台裝置，沒有網路也看得到。</span></p>`;
}
