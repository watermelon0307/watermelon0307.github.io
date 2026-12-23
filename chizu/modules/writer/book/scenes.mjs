// 劇本的場景表與台詞：拍攝前要知道「哪一場、在哪裡、誰要來、多長」，演員要拿到自己的詞。
import { html, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Btn, Seg, Empty, sheet, toast, copyText, download } from '../../../core/ui.mjs';
import { chaptersOf, partName, unitOf, urlOf, bookName } from '../data.mjs';
import { scenesOf, castOf, speechOf } from '../script/format.mjs';
import { fmtSec, sayLength } from '../script/time.mjs';
import { fileName } from '../out/sections.mjs';

const all = (book, parts) => { const rows = chaptersOf(book.id); return rows.flatMap(({ part }) => scenesOf(part.blocks, book.style).map((s) => ({ ...s, part, ep: rows.length > 1 ? partName(book, part, parts) : '' }))); };
const csv = (rows) => '\ufeff' + rows.map((r) => r.map((x) => (/[",\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(',')).join('\r\n');
export function Scenes({ book, parts }) {
  const pane = usePane(), [by, setBy] = useState('no'), comic = book.style === 'comic', list = all(book, parts), many = list.some((s) => s.ep), time = list.reduce((n, s) => n + s.sec, 0), film = !comic && list.some((s) => s.place);
  if (!list.length) return html`<${Empty} small icon="clapperboard" title=${comic ? '還沒有頁' : '還沒有場景'} text=${comic ? '在劇本裡加一頁，這裡就會列出來。' : '在劇本裡打一行場景，例如「內景　便利商店　夜」。'} action=${html`<${Btn} kind="primary" onClick=${() => pane.go(urlOf(book.id))}>回去寫</${Btn}>`} />`;
  const groups = by === 'place' ? [...list.reduce((m, s) => m.set(s.place || '沒有寫地點', [...(m.get(s.place || '沒有寫地點') || []), s]), new Map())].sort((a, b) => b[1].length - a[1].length) : many ? [...list.reduce((m, s) => m.set(s.ep, [...(m.get(s.ep) || []), s]), new Map())] : [['', list]];
  const save = () => download(csv([[many && unitOf(book), comic ? '頁' : '場', '內外', '地點', '時間', '人物', comic ? '格數' : '長度（秒）'].filter(Boolean), ...list.map((s) => [many && s.ep, s.no, s.where, s.place || s.title, s.time, s.cast.join('、'), comic ? s.panels : Math.round(s.sec)].filter((x) => x !== false))]), fileName(bookName(book) + ' 場景表') + '.csv', 'text/csv;charset=utf-8');
  return html`<div class="wr-sn"><div class="wr-tl-h">${film ? html`<${Seg} size="s" label="怎麼排" value=${by} onChange=${setBy} options=${[{ v: 'no', label: '照順序' }, { v: 'place', label: '同一個地方放一起' }]} />` : html`<span />`}<p>${list.length} ${comic ? '頁' : '場'}${!comic && time ? `，${sayLength(time)}` : ''}</p></div>
    ${groups.map(([name, rows]) => html`<section key=${name}>${name && html`<h2>${name}<small>${rows.length} 場${by === 'place' ? `，${sayLength(rows.reduce((n, s) => n + s.sec, 0))}` : ''}</small></h2>`}<ul>${rows.map((s) => html`<li key=${s.part.id + s.no}><button type="button" onClick=${() => pane.go(urlOf(book.id, s.part.id, s.id ? { at: s.id } : null))}><i>${s.no}</i><span><b>${s.place || s.title || (comic ? `第 ${s.no} 頁` : '沒有寫地點')}</b><small>${[s.where, s.time, by === 'place' && s.ep, s.cast.join('、')].filter(Boolean).join('・') || (comic ? '' : '沒有人物')}</small></span><em>${comic ? `${s.panels} 格` : fmtSec(s.sec)}</em></button></li>`)}</ul></section>`)}
    <div class="wr-sd-a"><${Btn} kind="plain" icon="sheet" onClick=${save}>存成試算表</${Btn}></div></div>`;
}
const linesOf = (book, parts, who) => chaptersOf(book.id).flatMap(({ part }) => speechOf(part.blocks).filter((l) => l.who === who && l.kind === 'line').map((l) => ({ ...l, part, ep: partName(book, part, parts) })));
export function Lines({ book, parts }) {
  const pane = usePane(), list = castOf(chaptersOf(book.id).flatMap((r) => r.part.blocks), book.style), top = list[0]?.chars || 1; if (!list.length) return html`<${Empty} small icon="message-square-quote" title="還沒有台詞" text="寫了角色和對白，這裡會算出每個人說了多少。" />`;
  const open = (c) => sheet(({ close }) => { const rows = linesOf(book, parts, c.name); return html`<div class="wr-my"><ol>${rows.map((l, i) => html`<li key=${i}><button type="button" onClick=${() => { close(); pane.go(urlOf(book.id, l.part.id, { at: l.id })); }}>${l.note && html`<small>（${l.note}）</small>`}${l.text}</button></li>`)}</ol><${Btn} size="l" block icon="copy" onClick=${async () => { await copyText(rows.map((l) => `${l.note ? `（${l.note}）` : ''}${l.text}`).join('\n')); toast('複製好了'); }}>複製這些台詞</${Btn}></div>`; }, { title: c.name, sub: `${c.lines} 句`, size: 'm' });
  return html`<ul class="wr-ln">${list.map((c) => html`<li key=${c.name}><button type="button" onClick=${() => open(c)}><b>${c.name}</b><span class="wr-hb"><i style=${{ width: `${Math.max(1, c.chars / top * 100)}%` }} /></span><em>${Math.round(c.share * 100)}%</em><small>${c.lines} 句・${c.chars.toLocaleString('en-US')} 字・${c.scenes} ${book.style === 'comic' ? '頁' : '場'}</small></button></li>`)}</ul>`;
}
