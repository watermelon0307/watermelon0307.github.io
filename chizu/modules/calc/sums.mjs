// 小算式：挑要算什麼，下面是之前存的報價單與成本。
import { store } from '../../core/store.mjs';
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn, List, Row, Chip, Section } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { money, costTotals, quoteTotals } from './money.mjs';
import { STATUS, quoteName } from './quote-data.mjs';
import { Shell } from './parts.mjs';

const KINDS = [['quote', '報價單', 'receipt-text', '排成一頁給客戶'], ['cost', '專案成本', 'hand-coins', '人力加費用，算出要開多少'], ['loan', '貸款與分期', 'landmark', '每個月要還多少'], ['bmi', 'BMI', 'heart-pulse', '身高和體重']];
export const QuoteRow = ({ q, go }) => { const s = STATUS.find((x) => x.v === q.status) || STATUS[0]; return html`<${Row} key=${q.id} icon="receipt-text" title=${quoteName(q)} sub=${[q.client?.name !== quoteName(q) && q.client?.name, q.no, fmtAgo(q.updatedAt)].filter(Boolean).join('・')} meta=${money(quoteTotals(q).total, q.currency)} end=${q.tpl ? html`<${Chip} tone="cheese">範本</${Chip}>` : html`<${Chip} tone=${s.tone}>${s.label}</${Chip}>`} onClick=${() => go('#/calc/quote/' + q.id)} />`; };
export const CostRow = ({ o, go }) => html`<${Row} key=${o.id} icon="hand-coins" title=${o.title || '沒有名字的估算'} sub=${`專案成本・${fmtAgo(o.updatedAt)}`} meta=${money(costTotals(o).total, o.currency)} onClick=${() => go('#/calc/cost/' + o.id)} />`;

export default function Sums() {
  const pane = usePane(), [n, setN] = useState(12), saved = [...store.all('quotation'), ...store.all('costing')].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return html`<${Shell} tab="sums" class="calc"><nav class="calc-sums">${KINDS.map(([id, name, icon, sub]) => html`<button type="button" key=${id} onClick=${() => pane.go('#/calc/' + id)}><${Icon} n=${icon} /><span><b>${name}</b><small>${sub}</small></span></button>`)}</nav>
    ${saved.length > 0 && html`<${Section} title="存著的" class="calc-saved"><${List}>${saved.slice(0, n).map((o) => (o.kind === 'quotation' ? QuoteRow({ q: o, go: pane.go }) : CostRow({ o, go: pane.go })))}</${List}>${saved.length > n && html`<${Btn} kind="plain" onClick=${() => setN(n + 30)}>再看多一點</${Btn}>`}</${Section}>`}</${Shell}>`;
}
