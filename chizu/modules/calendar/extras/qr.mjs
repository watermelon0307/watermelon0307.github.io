// 日程變成 QR：手機相機一掃就能加進行事曆，或用芝芝打開。只放名稱、時間、地點。
import { html, useState, useRef } from '../../../core/lib.mjs';
import { forOthers, isHidden } from '../../../cal/share.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { addDays } from '../../../core/time.mjs';
import { toRRule } from '../../../cal/rule.mjs';
import { sheet, Seg, Btn, copyText, download, toast } from '../../../core/ui.mjs';
import { Qr } from '../../flow/qr.mjs';
import { sayWhen } from '../create/words.mjs';
import { linkTo, packEvent } from './link.mjs';
import { liveOf, HiddenNote } from './who.mjs';

const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'), utc = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, ''), day = (d) => d.replace(/-/g, '');
// 格子越少越好掃，所以只留相機認得的那幾行，時間用世界時間
export function qrText(x) { const o = forOthers(x), e = o.event; return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `SUMMARY:${esc(titleOf(e).slice(0, 120))}`, ...(o.allDay ? [`DTSTART;VALUE=DATE:${day(o.startAt)}`, `DTEND;VALUE=DATE:${day(addDays(o.endAt, 1))}`] : [`DTSTART:${utc(o.startAt)}`, `DTEND:${utc(o.endAt)}`]), ...(e.location ? [`LOCATION:${esc(e.location.slice(0, 160))}`] : []), ...(e.recurrence ? [`RRULE:${toRRule(e.recurrence)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'); }
export const qr = ({ event }) => sheet(() => html`<${Code} o=${event} />`, { title: 'QR 圖', sub: isHidden(event) ? undefined : titleOf(event.event), size: 's' }).done;
// 掃的人也看得到這個畫面，所以標題跟著「誰看得到」走
function Code({ o: first }) {
  const mine = liveOf(first), o = forOthers(mine), [way, setWay] = useState('cal'), box = useRef(), link = linkTo('add', packEvent(o)), text = way === 'cal' ? qrText(o) : link;
  const save = async () => { const svg = box.current?.querySelector('svg'); if (!svg) return; const img = new Image(), c = document.createElement('canvas'); c.width = c.height = 1024; const s = svg.cloneNode(true); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', 1024); s.setAttribute('height', 1024); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.outerHTML); await img.decode(); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 1024, 1024); c.toBlob((b) => download(b, `${titleOf(o.event)} QR.png`)); };
  return html`<div class="cm-panel"><${Seg} block label="掃了之後" value=${way} onChange=${setWay} options=${[{ v: 'cal', label: '加進行事曆' }, { v: 'link', label: '用芝芝打開' }]} /><div class="cm-qr" ref=${box}><${Qr} text=${text} label=${`「${titleOf(o.event)}」的 QR`} /></div><p class="cm-qr-t"><b>${titleOf(o.event)}</b><small>${sayWhen(o)}</small></p><${HiddenNote} o=${mine} />
    <p class="cm-tip">${way === 'cal' ? '用手機相機掃，會問要不要加進行事曆。' : '對方掃了會打開芝芝，看過再加入。'}備註、提醒、參加的人都不會放進去。</p><footer class="cm-foot"><${Btn} block onClick=${async () => { if (await copyText(link)) toast('連結已複製'); }}>複製連結</${Btn}><${Btn} block icon="image-down" onClick=${save}>存成圖片</${Btn}></footer></div>`;
}
