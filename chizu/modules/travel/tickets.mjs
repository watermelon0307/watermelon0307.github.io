// 票券：照時間排。點開是給櫃台、司機看的大字版，螢幕不會自己暗掉，附的檔案沒有網路也打得開。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { diffDays, fmtDate, today } from '../../core/time.mjs';
import { Btn, Empty, Icon, Img, Page, copyText, cx, lightbox, toast } from '../../core/ui.mjs';
import { Gone, useAwake } from '../home/life/kit.mjs';
import { openFile } from '../home/life/photo.mjs';
import { linkTo, portName, ticketsOf, tickets, typeOf } from './data.mjs';
import { mapURL, portOf } from './facts.mjs';
import { openTicket } from './forms.mjs';

const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`, isPic = (f) => /^image\//.test(f.mime || '');
export function Tickets({ t }) {
  const list = ticketsOf(t.id), past = (k) => (k.toDate || k.date || '9') < today(), rows = [...list.filter((k) => !past(k)), ...list.filter(past)];
  return !list.length ? html`<${Empty} icon="ticket" title="票都放這裡" text="把訂位信整封貼進來，航班、時間、訂位代號會自己填好。" action=${html`<${Btn} icon="clipboard-paste" onClick=${() => openTicket({ tripId: t.id })}>貼上訂位信</${Btn}>`} />` : html`<div class="tv-tickets">${rows.map((k) => html`<${Card} key=${k.id} t=${t} k=${k} old=${past(k)} />`)}</div>`;
}
const End = ({ x, at, date }) => html`<span><b>${portOf(x)?.code || x || '—'}</b>${portOf(x) && html`<small>${portName(x)}</small>`}<em>${at || ''}</em>${date && html`<small>${date}</small>`}</span>`;
function Card({ t, k, old }) {
  const kind = typeOf(k.type), way = k.from || k.to, nights = k.type === 'stay' && k.date && k.toDate ? diffDays(k.date, k.toDate) : 0;
  return html`<a class=${cx('tv-ticket is-' + k.type, old && 'is-old')} href=${linkTo(t.id, 'tickets', k.id)}><header><${Icon} n=${kind.icon} /><b>${k.title}</b><time>${k.date ? fmtDate(k.date) : '還沒填日期'}</time></header>
    ${way ? html`<div class="tv-way"><${End} x=${k.from} at=${k.at} /><i><${Icon} n=${kind.icon} /></i><${End} x=${k.to} at=${k.toAt} date=${k.toDate && k.toDate !== k.date ? md(k.toDate) : ''} /></div>` : k.type === 'stay' ? html`<div class="tv-nights"><span><small>入住</small><b>${k.date ? md(k.date) : '—'}</b><em>${k.at || ''}</em></span><i>${nights > 0 && `${nights} 晚`}</i><span><small>退房</small><b>${k.toDate ? md(k.toDate) : '—'}</b><em>${k.toAt || ''}</em></span></div>` : k.at && html`<div class="tv-nights"><span><b>${k.at}</b></span></div>`}
    ${(k.code || k.seat || k.files?.length > 0) && html`<footer>${k.code && html`<span><small>代號</small>${k.code}</span>`}${k.seat && html`<span><small>${k.type === 'stay' ? '房型' : '座位'}</small>${k.seat}</span>`}${k.files?.length > 0 && html`<span><small>檔案</small>${k.files.length} 個</span>`}</footer>`}</a>`;
}
/** 拿給別人看的大字版 */
export function Show({ t, id }) {
  const pane = usePane(), k = tickets.get(id), held = useAwake(true), [copied, setCopied] = useState(false); if (!k || k.tripId !== t.id) return html`<${Gone} what="這張票" home=${linkTo(t.id, 'tickets')} />`;
  const kind = typeOf(k.type), pics = (k.files || []).filter(isPic), docs = (k.files || []).filter((f) => !isPic(f)), copy = async () => { const ok = await copyText(k.code); setCopied(ok); toast(ok ? '複製了' : '複製不了，長按選取', { icon: 'copy' }); };
  const facts = [['座位', k.type !== 'stay' && k.seat], ['房型', k.type === 'stay' && k.seat], ['日期', k.date && fmtDate(k.date)], [k.type === 'stay' ? '入住' : '時間', k.at], [k.type === 'stay' ? '退房' : '到達', [k.toDate && k.toDate !== k.date && fmtDate(k.toDate), k.toAt].filter(Boolean).join(' ')], ['備註', k.note]].filter(([, v]) => v);
  return html`<${Page} title=${k.title} note=${kind.label} back=${() => pane.go(linkTo(t.id, 'tickets'))} actions=${html`<${Btn} size="s" icon="pencil" onClick=${() => openTicket({ id, tripId: t.id })}>修改</${Btn}>`}><div class="tv-show">
    ${k.code && html`<button type="button" class="tv-code" onClick=${copy}><small>訂位代號${copied ? '，複製了' : '，點一下複製'}</small><b>${k.code}</b></button>`}${(k.from || k.to) && html`<div class="tv-way"><${End} x=${k.from} at=${k.at} /><i><${Icon} n=${kind.icon} /></i><${End} x=${k.to} at=${k.toAt} /></div>`}
    ${k.address && html`<section class="tv-addr"><small>給司機看</small><p>${k.address}</p><a href=${mapURL(null, k.address)} target="_blank" rel="noopener noreferrer">在 Google 地圖打開</a></section>`}${k.phone && html`<a class="tv-tel" href=${'tel:' + k.phone.replace(/[^\d+#*]/g, '')}><${Icon} n="phone" />${k.phone}</a>`}
    <dl class="lf-kv">${facts.map(([a, b]) => html`<dt key=${a}>${a}</dt><dd>${b}</dd>`)}</dl>${pics.map((f, i) => html`<button type="button" class="tv-pic" key=${f.blobId} aria-label=${`放大 ${f.name}`} onClick=${() => lightbox(pics.map((p) => p.blobId), i)}><${Img} id=${f.blobId} alt=${f.name} /></button>`)}${docs.map((f) => html`<${Btn} key=${f.blobId} size="l" icon="file-text" onClick=${() => openFile(f)}>${f.name}</${Btn}>`)}
    ${held && html`<p class="lf-note">螢幕會一直亮著</p>`}</div></${Page}>`;
}
