// 兩邊都改過的：一則一則決定。左右並排，每一欄選一邊；不想選就兩份都留。
import { html, useState, useEffect } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { kindInfo, routeOf, iconOf } from '../../core/registry.mjs';
import { Page, List, Row, Btn, Icon, Empty, toast, cx } from '../../core/ui.mjs';
import { groups, groupOf, settle, keepBoth, hunksOf, sideNow } from '../../sync/index.mjs';
import { when, ago } from './look.mjs';
import { labelOf, textOf, pieceOf } from './values.mjs';

const word = (g) => kindInfo(g.kind)?.name || '內容', Done = ({ pane }) => html`<${Empty} icon="circle-check" title="沒有要決定的" text="兩邊改到同一處時，會出現在這裡，兩份都不會丟。" action=${html`<${Btn} onClick=${() => pane.go('#/sync')}>回同步與備份</${Btn}>`} />`;
function Side({ c, side, on, pick, g, children }) {
  const x = c[side], name = x?.device || g.names[side === 'a' ? 0 : 1];
  return html`<button type="button" role="radio" aria-checked=${on} class=${cx('sy-side', on && 'is-on')} onClick=${pick}><span class="sy-side-h"><i />${name}${x?.at && html`<em>${when(x.at)}</em>`}</span><span class="sy-val">${children}</span></button>`;
}
function Item({ c, g, value, set }) {
  const o = g.o, gone = c.path === 'deletedAt';
  if (gone) { const who = c.a.value ? c.a : c.b; return html`<section class="sy-vs"><h2>要不要留</h2><div class="sy-sides" role="radiogroup" aria-label="要不要留"><${Side} c=${c} g=${g} side=${who === c.a ? 'b' : 'a'} on=${value === 'b'} pick=${() => set('b')}>留著，修改也都在</${Side}><${Side} c=${c} g=${g} side=${who === c.a ? 'a' : 'b'} on=${value === 'a'} pick=${() => set('a')}>移到垃圾桶</${Side}></div></section>`; }
  const label = labelOf(o || c, c.path), parts = hunksOf(c);
  return html`<section class="sy-vs"><h2>${label}</h2>${parts.map((h, i) => html`<div key=${i} class="sy-sides" role=${c.both ? 'group' : 'radiogroup'} aria-label=${label}>${['a', 'b'].map((s) => html`<${Side} key=${s} c=${c} g=${g} side=${s} on=${value === s || value === 'both'} pick=${() => set(s)}>${c.both ? pieceOf(h[s]) : textOf(o || c, c.path, h[s])}</${Side}>`)}</div>`)}${c.both && html`<button type="button" class=${cx('sy-side sy-side-all', value === 'both' && 'is-on')} role="radio" aria-checked=${value === 'both'} onClick=${() => set('both')}><span class="sy-side-h"><i />兩段都留著</span></button>`}</section>`;
}
function One({ id }) {
  const pane = usePane(), g = groupOf(id), rest = groups().filter((x) => x.id !== id), [picks, setPicks] = useState({}); useEffect(() => { setPicks({}); }, [id]);
  if (!g) return html`<${Page} title="兩邊都改過" class="sy" back=${() => pane.go('#/sync')}><${Done} pane=${pane} /></${Page}>`;
  const now = (c) => picks[c.id] || sideNow(c, g.o), next = () => pane.go(rest.length ? '#/sync/conflict/' + rest[0].id : '#/sync', { replace: true }), all = (side) => setPicks(Object.fromEntries(g.items.map((c) => [c.id, side]))), text = g.items.some((c) => c.both), split = g.o && g.items.some((c) => c.path !== 'deletedAt');
  const done = () => { const step = settle(id, Object.fromEntries(g.items.map((c) => [c.id, now(c)]))); toast(rest.length ? `決定好了，還有 ${rest.length} 則` : '都決定好了', { undo: step }); next(); };
  const both = () => { const r = keepBoth(id); toast(`另一份叫「${r.copy.title}」`, { undo: r.undo }); next(); };
  return html`<${Page} title=${g.title} note=${word(g)} class="sy sy-mid" back=${() => pane.go(groups().length > 1 ? '#/sync/conflicts' : '#/sync')} more=${g.o && [{ label: '打開來看', icon: 'arrow-square-out', run: () => pane.go(routeOf(g.o)) }]} foot=${html`<div class="sy-foot">${split && html`<${Btn} size="l" onClick=${both}>兩份都留</${Btn}>`}<${Btn} kind="primary" size="l" onClick=${done}>就這樣</${Btn}></div>`}>
    <div class="sy-vs-top"><p>${g.names[0]}和${g.names[1]}改到同一處。${text ? '撞在一起的那幾段，現在兩段都在內容裡。' : '選要留哪一邊的。'}</p>${g.items.length > 1 && html`<div>${['a', 'b'].map((s, i) => html`<${Btn} key=${s} size="s" onClick=${() => all(s)}>都用${g.names[i]}的</${Btn}>`)}</div>`}</div>
    ${g.items.map((c) => html`<${Item} key=${c.id} c=${c} g=${g} value=${now(c)} set=${(v) => setPicks((x) => ({ ...x, [c.id]: v }))} />`)}</${Page}>`;
}
export default function Conflicts({ path }) {
  const pane = usePane(), list = groups(); if (path[0]) return html`<${One} id=${path[0]} />`;
  return html`<${Page} title="兩邊都改過" class="sy" back=${() => pane.go('#/sync')}>${list.length ? html`<p class="sy-say">兩份都還在，選好之後才會改。</p><${List}>${list.map((g) => html`<${Row} key=${g.id} icon=${g.o ? iconOf(g.o) : kindInfo(g.kind)?.icon} title=${g.title} sub=${[...new Set(g.items.map((c) => (c.path === 'deletedAt' ? '一邊刪掉了' : labelOf(g.o || c, c.path))))].slice(0, 3).join('、')} meta=${ago(g.at)} href=${'#/sync/conflict/' + g.id} end=${html`<${Icon} n="caret-right" class="sy-go" />`} />`)}</${List}>` : html`<${Done} pane=${pane} />`}</${Page}>`;
}
