// 首頁的日程小工具：空檔、下一件事、每天多滿。「下一件事」可以浮在電腦桌面上（瀏覽器支援的話）。
import { html, render, useState } from '../../../core/lib.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { occurrences, loadOn } from '../../../core/agenda.mjs';
import { today, addDays, diffMinutes, fmtDuration, nowISO } from '../../../core/time.mjs';
import { Btn, IconBtn, Icon, useNow, cx } from '../../../core/ui.mjs';
import { go } from '../../../core/router.mjs';
import { openCreate, openEvent, openPlan } from '../open.mjs';
import { LoadRows } from '../plan/capacity.mjs';
import { Radar } from '../plan/free.mjs';
import { busyList } from '../plan/check.mjs';
import { sayDay, saySpan } from '../create/words.mjs';

const Head = ({ title, onClick, children }) => html`<header class="cm-w-h"><h3><button type="button" onClick=${onClick}>${title}<${Icon} n="caret-right" /></button></h3>${children}</header>`;
export function radar({ size, title = '空檔' }) { const n = size === 's' ? 2 : size === 'm' ? 4 : 7, a = today(), b = addDays(a, n - 1); return html`<section class="cm-w"><${Head} title=${title} onClick=${() => openPlan('free')} /><${Radar} from=${a} to=${b} min=${30} list=${busyList(a, b)} onPick=${(p) => openCreate(p)} /></section>`; }
export function load({ size, title = '每天多滿' }) { const l = loadOn(today(), addDays(today(), size === 'l' ? 13 : 6)); return html`<section class="cm-w"><${Head} title=${title} onClick=${() => openPlan('capacity')} /><${LoadRows} small days=${l} onDay=${(d) => go('#/calendar/' + d.date)} /></section>`; }

const upNext = () => occurrences(today(), addDays(today(), 7)).filter((o) => !o.allDay && !['done', 'cancelled'].includes(o.event.status) && Date.parse(o.endAt) > Date.now());
function Next({ float }) {
  useNow(30000); const [o, then] = upNext(); if (!o) return html`<div class="cm-next"><p class="cm-tip">接下來七天沒有排事情。</p>${!float && html`<${Btn} size="s" icon="plus" onClick=${() => openCreate()}>加日程</${Btn}>`}</div>`;
  const left = diffMinutes(nowISO(), o.startAt), on = left <= 0, prep = (o.event.checklist || []).filter((c) => !c.completed);
  return html`<div class="cm-next"><button type="button" onClick=${(e) => !float && openEvent(o, e.currentTarget)}><small class=${cx(left <= 15 && 'is-near')}>${on ? `還有 ${fmtDuration(Math.max(1, diffMinutes(nowISO(), o.endAt)))}結束` : left < 1440 ? `${fmtDuration(left)}後` : sayDay(o.date)}</small><b>${titleOf(o.event)}</b><span>${saySpan(o.startAt, o.endAt)}${o.event.location ? `・${o.event.location}` : ''}</span></button>${prep.length > 0 && html`<p class="cm-line"><${Icon} n="backpack" />${prep.slice(0, 4).map((c) => c.title).join('、')}${prep.length > 4 ? `等 ${prep.length} 樣` : ''}</p>`}${then && html`<p class="cm-tip">再來是${then.date !== o.date ? sayDay(then.date) : ''} ${saySpan(then.startAt, then.endAt).split(' – ')[0]} ${titleOf(then.event)}</p>`}</div>`;
}
const canFloat = () => 'documentPictureInPicture' in window;
async function float() { const w = await documentPictureInPicture.requestWindow({ width: 320, height: 200 }); for (const s of document.styleSheets) { const n = w.document.createElement(s.href ? 'link' : 'style'); if (s.href) { n.rel = 'stylesheet'; n.href = s.href; } else { try { n.textContent = [...s.cssRules].map((r) => r.cssText).join('\n'); } catch { continue; } } w.document.head.append(n); } for (const a of document.documentElement.attributes) w.document.documentElement.setAttribute(a.name, a.value); w.document.title = '下一件事'; w.document.body.className = 'cm-float'; render(html`<${Next} float />`, w.document.body); w.addEventListener('pagehide', () => render(null, w.document.body)); }
export function next({ title = '下一件事' }) { const [bad, setBad] = useState(false); return html`<section class="cm-w"><${Head} title=${title} onClick=${() => go('#/calendar')}>${canFloat() && !bad && html`<${IconBtn} n="picture-in-picture-2" size="s" label="浮在桌面最上層" onClick=${() => float().catch(() => setBad(true))} />`}</${Head}><${Next} /></section>`; }
