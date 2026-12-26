// 足跡：熱力圖、週報月報、每個習慣的完成率、那天的一頁（心情、照片、做到的事）、相簿。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf, isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, toDate, fmtDate, fmtShort, WEEK, fmtDuration, addDays } from '../../core/time.mjs';
import { minutesOn } from '../../core/agenda.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Icon, Seg, Img, Empty, lightbox, cx } from '../../core/ui.mjs';
import { alive, doneOn, rateOf, valOn, goalOf } from './data.mjs';
import * as S from './stats.mjs';
import * as W from './world.mjs';
import { Frame, Box } from './ui.mjs';
import { MiniPic, PlantPic } from './scene.mjs';
import { plantOf, stageOf } from './data.mjs';
import { shots } from './album.mjs';

export function Trail() {
  const pane = usePane(), l = alive(), [type, setType] = useState('week'), [at, setAt] = useState(today()), [pick, setPick] = useState(today()), T = today(), [a, b] = S.spanOf(type, at), r = S.report(a, b, l), was = S.report(...S.spanOf(type, S.shift(type, at, -1)), l), n = Math.max(10, Math.min(34, Math.floor(((pane.width >= 860 ? pane.width / 2 : pane.width) - 90) / 19))), map = S.heat(n, l), wide = pane.width >= 860, pics = shots().slice(0, 4);
  if (!l.length) return html`<${Frame} top title="足跡"><${Empty} icon="footprints" title="還沒有足跡" text="養一個習慣，走過的日子會留在這裡。" action=${html`<${Btn} kind="primary" onClick=${() => pane.go('#/habits?new=')}>養第一個習慣</${Btn}>`} /></${Frame}>`;
  const dif = r && was?.ok ? r.ok - was.ok : null, now = b >= T;
  const left = html`<${Box} title="走過的日子" side=${`${W.totalDays()} 次`}><${Heat} map=${map} pick=${pick} onPick=${setPick} /></${Box}><${OneDay} d=${pick} l=${l} go=${pane.go} /><${Box} title="相簿" action=${html`<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/habits/album')}>全部</${Btn}>`}>${pics.length ? html`<div class="hi-pics">${pics.map((p, i) => html`<button type="button" key=${p.id} aria-label=${titleOf(p)} onClick=${() => lightbox(pics.map((x) => ({ id: x.blob, name: titleOf(x) })), i)}><${Img} id=${p.blob} /></button>`)}</div>` : html`<p class="hi-quiet">在島嶼那頁按相機，可以替小島拍照。</p>`}</${Box}>`;
  const right = html`<${Box} class="hi-rep" title=${html`<${Seg} size="s" label="回顧" value=${type} onChange=${(t) => { setType(t); setAt(today()); }} options=${[{ v: 'week', label: '週報' }, { v: 'month', label: '月報' }]} />`} action=${html`<span class="hi-nav"><${IconBtn} n="caret-left" size="s" label="往前" onClick=${() => setAt(S.shift(type, at, -1))} /><b>${type === 'month' ? `${+a.slice(5, 7)} 月` : `${fmtShort(a)}–${fmtShort(b)}`}</b><${IconBtn} n="caret-right" size="s" label="往後" disabled=${now} onClick=${() => setAt(S.shift(type, at, 1))} /></span>`}>
      ${r && r.ok ? html`<dl class="hi-nums"><div><dt>完成率</dt><dd>${r.pct == null ? '—' : html`<b>${r.pct}</b>%`}</dd></div><div><dt>完成次數</dt><dd><b>${r.ok}</b>次${dif ? html`<i>${dif > 0 ? '+' : '−'}${Math.abs(dif)}</i>` : ''}</dd></div><div><dt>葉幣</dt><dd><b>${r.leaf}</b></dd></div></dl>
        ${type === 'week' ? html`<div class="hi-week">${r.days.concat(Array.from({ length: 7 - r.days.length }, () => null)).map((x, i) => html`<span key=${i} class=${cx(x?.d === T && 'is-now', x?.away && !x.ok && 'is-away')} title=${x ? `${x.ok}/${x.due}` : undefined}><i style=${{ height: x?.due ? Math.max(6, (x.ok / x.due) * 100) + '%' : '3px' }} class=${x?.ok ? '' : 'is-0'} /><small>${WEEK[toDate(addDays(a, i)).getDay()]}</small></span>`)}</div>` : html`<${ByDay} by=${r.by} />`}
        <p class="hi-said">${said(r, type)}</p>
        ${r.isles.length > 0 && html`<ul class="hi-isl-n">${r.isles.map((x) => html`<li key=${x.id}><${MiniPic} isle=${x.id} size=${36} /><b>${x.name}</b><span>${x.n} 次</span></li>`)}</ul>`}` : html`<p class="hi-quiet">${r?.away ? '這段時間在休息。' : '這段時間沒有紀錄。'}</p>`}</${Box}>
    <${Box} title="最近 30 天" side="完成率"><ul class="hi-rates">${l.filter((h) => !h.paused).map((h) => { const x = rateOf(h); return html`<li key=${h.id} style=${{ '--c': h.color || 'var(--matcha)' }}><button type="button" onClick=${() => pane.go('#/habits/' + h.id)}><${PlantPic} kind=${plantOf(h)} stage=${stageOf(h).i} color=${h.color} size=${34} pot=${false} /><span><b>${titleOf(h)}</b><i><i style=${{ width: x.pct + '%' }} /></i></span><em>${x.pct}%</em></button></li>`; })}</ul></${Box}>`;
  return html`<${Frame} top wide title="足跡" ids=${l.map((h) => h.id)} place="習慣島足跡" actions=${html`<${Btn} size="s" icon="sparkle" onClick=${() => import('./coach.mjs').then((c) => c.openCoach('review'))}>寫回顧</${Btn}>`}><div class=${cx('hi-duo', wide && 'is-wide is-even')}><div class="hi-col">${left}</div><div class="hi-col">${right}</div></div></${Frame}>`;
}
/** 一句話的回顧，只講有的 */
export function said(r, type = 'week') { const top = r.per[0], w = type === 'month' ? '這個月' : '這週'; if (r.away && !r.ok) return `${w}在休息。`; return `${w}有 ${r.on} 天留下足跡${top ? `，最常做的是「${titleOf(top.h)}」` : ''}。${r.small ? `其中 ${r.small} 次只做了一小步，一樣算數。` : r.full ? `有 ${r.full} 天全部做到。` : ''}`; }
function Heat({ map, pick, onPick }) {
  const m = (w) => { const d = w[0]?.d; return d && +d.slice(8) <= 7 ? `${+d.slice(5, 7)}月` : ''; }, first = settings.get('week.first', 1);
  return html`<div class="hi-heat"><div class="hi-heat-m" aria-hidden="true"><span></span>${map.map((w, i) => html`<span key=${i}>${m(w)}</span>`)}</div><div class="hi-heat-g">
    <div class="hi-heat-w" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((i) => html`<span key=${i}>${i % 2 ? '' : WEEK[(i + first) % 7]}</span>`)}</div>${map.map((w, i) => html`<div key=${i}>${w.map((x, j) => (x ? html`<button type="button" key=${x.d} class=${cx('l' + S.levelOf(x), x.away && !x.ok && 'is-away', x.d === pick && 'is-on')} aria-label=${`${fmtDate(x.d)}，做到 ${x.ok}／${x.due}`} onClick=${() => onPick(x.d)} />` : html`<i key=${j} />`))}</div>`)}</div>
    <p class="hi-heat-k" aria-hidden="true"><span>少</span>${[0, 1, 2, 3, 4].map((x) => html`<i key=${x} class=${'l' + x} />`)}<span>多</span></p></div>`;
}
const ByDay = ({ by }) => html`<div class="hi-week">${by.map((x) => html`<span key=${x.w}><i class=${x.pct ? '' : 'is-0'} style=${{ height: x.pct ? Math.max(6, x.pct * 100) + '%' : '3px' }} /><small>${WEEK[x.w % 7]}</small></span>`)}</div>`;
/** 那天的一頁：做到什麼、心情、專注、照片。寫字和貼照片在手帳裡 */
function OneDay({ d, l, go }) {
  const T = today(), did = l.filter((h) => doneOn(h, d)), part = l.filter((h) => valOn(h, d) > 0 && !doneOn(h, d)), j = store.where('journal', (x) => x.date === d && !x.archived)[0], mood = j?.mood && { happy: '開心', love: '很幸福', idle: '平平的', think: '有心事', sleep: '累了', sad: '難過', wow: '嚇一跳', oops: '煩' }[j.mood], pics = (j?.elements || []).filter((e) => e.type === 'photo' && e.blob).slice(0, 3), text = (j?.elements || []).filter((e) => e.type === 'text' && e.text).map((e) => e.text).join(' ').slice(0, 90), min = minutesOn(d);
  return html`<${Box} title=${d === T ? '今天' : fmtDate(d)} action=${isOn('journal') && html`<${Btn} size="s" kind="plain" icon="notebook-pen" onClick=${() => go('#/journal/' + d)}>${j ? '打開手帳' : '寫手帳'}</${Btn}>`}>
    ${did.length || part.length ? html`<div class="hi-tags">${did.map((h) => html`<span key=${h.id} style=${{ '--c': h.color || 'var(--matcha)' }}><${Icon} n=${iconOf(h)} />${titleOf(h)}</span>`)}${part.map((h) => html`<span key=${h.id} class="is-part"><${Icon} n=${iconOf(h)} />${titleOf(h)}<em>${valOn(h, d)}/${goalOf(h)}</em></span>`)}</div>` : html`<p class="hi-quiet">${d === T ? '今天還沒有紀錄，慢慢來。' : '這天沒有紀錄。'}</p>`}
    ${(mood || min > 0) && html`<p class="hi-meta-l">${mood && html`<span><${Icon} n="smile" />${mood}</span>`}${min > 0 && html`<span><${Icon} n="timer" />專注 ${fmtDuration(min)}</span>`}</p>`}${text && html`<p class="hi-quote">${text}</p>`}${pics.length > 0 && html`<div class="hi-pics">${pics.map((p) => html`<${Img} key=${p.id} id=${p.blob} />`)}</div>`}</${Box}>`;
}
