// 垃圾桶：刪掉的東西先放這裡。最常做的一件事是「救回剛刪掉的那一個」，所以新刪的在最上面、放回去只要按一下。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, routeOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, ymd, fmtRelDay } from '../../core/time.mjs';
import { Page, List, Check, Icon, Chip, Search, Select, Btn, IconBtn, Empty, confirm, menu, sheet, toast, useMore, usePress, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Look } from '../history/look.mjs';
import { KEEP, keepDays, leftDays, inTrash, purge, putBack, homeInTrash, nameOf, kindName } from './purge.mjs';
import { has } from '../../core/find.mjs';

const dayOf = (o) => ymd(new Date(o.deletedAt)), left = (n) => (n === null ? '' : n === 0 ? '今天清掉' : `剩 ${n} 天`);
async function drop(list, all) {
  if (!list.length) return false; const one = list.length === 1;
  const yes = await confirm({ title: one ? `永久刪除「${nameOf(list[0])}」？` : all ? '清空垃圾桶？' : `永久刪除這 ${list.length} 筆？`, text: `${one ? '' : all ? `裡面的 ${list.length} 筆都會刪掉。` : ''}沒有別人在用的附件也一起清掉。這個不能復原。`, ok: one ? '永久刪除' : `刪除 ${list.length} 筆`, danger: true, icon: 'trash' });
  if (!yes) return false; try { const r = await purge(list.map((o) => o.id)); toast(r.files ? `刪掉 ${r.n} 筆和 ${r.files} 個附件` : `刪掉 ${r.n} 筆`); return true; } catch (e) { console.error(e); toast('沒有刪成功，再試一次。', { tone: 'bad' }); return false; }
}
function Peek({ o, close, pane }) {
  const back = homeInTrash(o), go = () => { putBack(o.id); close(); toast(`「${nameOf(o)}」放回來了`, { undo: true, action: routeOf(o) ? { label: '打開', run: () => pane.go(routeOf(o)) } : undefined }); };
  return html`<div class="tr-peek"><${Look} o=${o} />${back && html`<p class="cz-dim">它原本在「${nameOf(back)}」裡，那個也在垃圾桶，會一起放回來。</p>`}<footer><${Btn} kind="primary" size="l" block icon="undo-2" onClick=${go}>放回去</${Btn}><${Btn} kind="plain" block onClick=${async () => { if (await drop([o])) close(); }}>永久刪除</${Btn}></footer></div>`;
}
function Item({ o, picking, on, flip, start, pane }) {
  const open = () => (picking ? flip(o.id) : sheet(({ close }) => html`<${Peek} o=${o} close=${close} pane=${pane} />`, { title: nameOf(o), sub: `${kindName(o.kind)}，${fmtRelDay(dayOf(o))}刪掉`, icon: iconOf(o), size: 's' }));
  const back = () => { const n = putBack(o.id).length; toast(n > 1 ? `「${nameOf(o)}」和原本放它的地方都放回來了` : `「${nameOf(o)}」放回來了`, { undo: true }); }, press = usePress((at) => (picking ? null : menu(at, [{ label: '看內容', icon: 'eye', run: open }, { label: '放回去', icon: 'undo-2', run: back }, { label: '選取', icon: 'check', run: () => start(o.id) }, '-', { label: '永久刪除', icon: 'trash', danger: true, run: () => drop([o]) }], { title: nameOf(o) })), open);
  const n = leftDays(o);
  return html`<div class=${cx('cz-row is-tap tr-row', on && 'is-on')} data-id=${o.id}><button type="button" class="cz-row-main" ...${press}>${picking && html`<${Check} on=${on} label=${`選取「${nameOf(o)}」`} onChange=${() => flip(o.id)} />`}<span class="cz-row-ic"><${Icon} n=${iconOf(o)} /></span><span class="cz-row-tx"><b>${nameOf(o)}</b><small>${kindName(o.kind)}</small></span><span class=${cx('cz-row-meta', n !== null && n <= 3 && 'is-soon')}>${left(n)}</span></button>${!picking && html`<div class="cz-row-end"><${IconBtn} n="undo-2" label=${`放回「${nameOf(o)}」`} onClick=${back} /></div>`}</div>`;
}
export default function Trash() {
  const pane = usePane(), all = inTrash(), days = keepDays(), [kind, setKind] = useState(''), [q, setQ] = useState(''), [pick, setPick] = useState(null), k = q.trim().toLowerCase();
  const counts = useMemo(() => { const m = new Map(); for (const o of all) m.set(o.kind, (m.get(o.kind) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }, [all]);
  const list = all.filter((o) => (!kind || o.kind === kind) && (!k || has(nameOf(o), k))), [max, mark] = useMore(list.length, 80), groups = [];
  for (const o of list.slice(0, max)) { const d = dayOf(o); if (groups.at(-1)?.d !== d) groups.push({ d, l: [] }); groups.at(-1).l.push(o); }
  const flip = (id) => setPick((s) => { const n = new Set(s || []); if (n.has(id)) n.delete(id); else n.add(id); return n; }), chosen = pick ? all.filter((o) => pick.has(o.id)) : [];
  const backAll = () => { const n = chosen.length; putBack(chosen.map((o) => o.id)); setPick(null); toast(`放回了 ${n} 筆`, { undo: true }); };
  const actions = all.length ? (pick ? html`<${Btn} size="s" kind="plain" onClick=${() => setPick(new Set(pick.size === list.length ? [] : list.map((o) => o.id)))}>${pick.size === list.length ? '全部不選' : '全選'}</${Btn}><${Btn} size="s" onClick=${() => setPick(null)}>完成</${Btn}>` : html`<${Btn} size="s" kind="plain" onClick=${() => setPick(new Set())}>選取</${Btn}><${Btn} size="s" onClick=${() => drop(all, true)}>清空</${Btn}>`) : null;
  const foot = pick && html`<div class="tr-foot"><span>${pick.size ? `選了 ${pick.size} 筆` : '點一下要處理的'}</span><${Btn} disabled=${!pick.size} icon="undo-2" onClick=${backAll}>放回去</${Btn}><${Btn} kind="danger" disabled=${!pick.size} onClick=${async () => { if (await drop(chosen)) setPick(null); }}>永久刪除</${Btn}></div>`;
  return html`<${Page} title="垃圾桶" note=${all.length ? `${all.length} 筆` : ''} actions=${actions} foot=${foot}>
    <div class="tr-rule"><span>${days ? '多久以後自動清掉' : '不會自動清掉'}</span><${Select} size="s" label="放多久" value=${days} options=${KEEP.map(([v, label]) => ({ v, label }))} onChange=${(v) => settings.set('trash.days', v)} /></div>
    ${all.length > 0 && html`<div class="tr-find">${all.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="在垃圾桶裡找" />`}${counts.length > 1 && html`<div class="cz-chips"><${Chip} on=${!kind} onClick=${() => setKind('')}>全部</${Chip}>${counts.map(([id, n]) => html`<${Chip} key=${id} on=${kind === id} onClick=${() => setKind(kind === id ? '' : id)}>${kindName(id)} ${n}</${Chip}>`)}</div>`}</div>`}
    ${groups.map((g) => html`<section class="tr-day" key=${g.d}><h2>${g.d === today() ? '今天' : fmtRelDay(g.d)}刪掉的</h2><${List}>${g.l.map((o) => html`<${Item} key=${o.id} o=${o} picking=${!!pick} on=${!!pick?.has(o.id)} flip=${flip} start=${(id) => setPick(new Set([id]))} pane=${pane} />`)}</${List}></section>`)}${mark}
    ${!list.length && (all.length ? html`<${Empty} small icon="magnifying-glass" title="沒有找到" text="換個字，或看看別的種類。" />` : html`<${Empty} art=${html`<${Chizu} state="rest" size=${132} label="" />`} title="垃圾桶是空的" text="刪掉的東西會先放在這裡，反悔還來得及。" />`)}
  </${Page}>`;
}
