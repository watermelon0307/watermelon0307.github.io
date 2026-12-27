// 島嶼：日期、島主等級、六座島、會動的那座島，和今天的習慣。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { active as foreign, lang } from '../../core/lang.mjs';
import { titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, toDate, WEEK, hm } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Progress, toast, cx } from '../../core/ui.mjs';
import { DECO } from '../../pixel/deco.mjs';
import { running, isDue, doneOn, awayOn, comeBack } from './data.mjs';
import * as W from './world.mjs';
import { Frame, Leaf, Box, Dot, lineOf, isNext, iconOf } from './ui.mjs';
import { IsleScene, MiniPic, DecoPic, PlantPic } from './scene.mjs';
import { create } from './edit.mjs';
import { Landscape,Depth } from './miniature.mjs';

const HELLO = [['慢慢來，今天也在這裡', 5], ['今天也在慢慢發芽', 11], ['海風剛剛好', 14], ['午後的島很安靜', 17], ['夕陽下的小島', 19], ['今天辛苦了，島都亮著燈', 24]];
export const hello = () => HELLO.find(([, h]) => +hm().slice(0, 2) < h)[0];
const day = (T) => { const d = toDate(T); return `${d.getMonth() + 1}月${d.getDate()}日・星期${WEEK[d.getDay()]}`; };

export function Home({ query = {} }) {
  const pane = usePane(), T = today(), all = running(), on = all.filter((h) => isDue(h) || doneOn(h, T)), ok = on.filter((h) => doneOn(h, T)).length, lv = W.levelOf(), wide = pane.width >= 860, away = awayOn(T), fest = W.festNow(), [say, setSay] = useState(null), api = useRef();
  const now = settings.get('isle.at', null), cur = W.ISLE[now] ? now : (on[0] && W.isleOf(on.find((h) => !doneOn(h, T)) || on[0])) || 'dawn', pick = (id) => { settings.set('isle.at', id); setSay(null); };
  const edit = query.build != null, setEdit = (on) => pane.go(on ? '#/habits?build=1' : '#/habits', { replace: !on }), m = W.modelOf(cur), isle = W.ISLE[cur];
  useEffect(() => { for (const f of W.settle()) toast(`${f.title}搬來${W.ISLE[f.isle].name}了`, { icon: 'island' }); }, [W.totalDays()]);
  useEffect(() => { if (query.new != null) { pane.go('#/habits', { replace: true }); create(query.new ? { title: query.new } : {}); } }, [query.new]);
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(null), 4200); return () => clearTimeout(t); }, [say]);
  if (!all.length && !W.folk().some((f) => f.who !== 'sprout') && !W.totalDays()) return html`<${Welcome} />`;
  const list = html`<${Today} on=${on} ok=${ok} go=${pane.go} />`;
  const world = html`<div class="hi-world">
      <nav class="hi-isles" aria-label="六座島">${W.ISLES.map((x) => { const l = on.filter((h) => W.isleOf(h) === x.id), n = l.filter((h) => doneOn(h, T)).length; return html`<button type="button" key=${x.id} class=${cx(x.id === cur && 'is-on')} aria-pressed=${x.id === cur} aria-label=${`${x.name}${l.length ? `，今天 ${n}／${l.length}` : ''}`} onClick=${() => pick(x.id)}><${MiniPic} isle=${x.id} size=${44} /><b>${x.name}</b><small>${l.length ? `${n}/${l.length}` : ' '}</small></button>`; })}</nav>
      <section class="hi-isle"><${Landscape} model=${m} api=${api} height=${wide ? 340 : pane.width < 420 ? 236 : 280} say=${say} label=${`${isle.name}，${isle.desc}`} onFolk=${(f, p) => { const x = W.folk().find((y) => y.who === f.who); if (!x) return; W.petFolk(x); setSay({ ...p, text: W.sayOf(x) }); }} onPlant=${(id) => pane.go('#/habits/' + id)} />
        <footer><div><b>${isle.name}</b><small>${isle.desc}・${W.SKY[W.sky()]}</small></div><${Depth}/><${IconBtn} n="camera" label="拍一張" onClick=${async () => { const frame=api.current?.shot?.(4); if(!frame)return toast('小島還在準備中'); const { snap } = await import('./album.mjs'); await snap(frame, cur); toast('收進相簿了', { icon: 'camera', action: { label: '看相簿', run: () => pane.go('#/habits/album') } }); }} /><${Btn} size="s" icon="hammer" onClick=${() => setEdit(true)}>佈置</${Btn}></footer></section></div>`;
  if (edit) return html`<${Build} isle=${cur} onPick=${pick} close=${() => setEdit(false)} />`;
  return html`<${Frame} top wide class="hi-home" ids=${on.map((h) => h.id)} title=${html`<span class="hi-mark"><b>習慣島</b>${lang !== 'en' && html`<i>HABITOPIA</i>`}</span>`} actions=${html`<${Leaf} onClick=${() => pane.go('#/habits/shop')} />`} more=${() => [{ label: '芝芝管家', icon: 'sparkle', run: () => import('./coach.mjs').then((c) => c.openCoach()) }, { label: '佈置小島', icon: 'hammer', run: () => setEdit(true) }, { label: away ? '結束休息' : '休息模式', icon: 'moon', run: () => (away ? comeBack() : import('./rest.mjs').then((c) => c.openRest())) }, { label: '居民', icon: 'users', run: () => pane.go('#/habits/folk') }, { label: '相簿', icon: 'image', run: () => pane.go('#/habits/album') }]}>
    <div class="hi-hi"><div><small>${day(T)}</small><h2>${hello()}</h2></div><button type="button" class="hi-lv" onClick=${() => pane.go('#/habits/me')} aria-label=${`Lv.${lv.lv} ${lv.title}，再 ${lv.left} 次升級`}><b>Lv.${lv.lv}</b><span>${lv.title}</span><${Progress} value=${lv.at} max=${lv.max} label="離下一級" /></button></div>
    ${away && html`<div class="hi-band"><${Icon} n="moon" /><p><b>休息模式</b><span>${away.why || '好好休息'}${away.to ? `・到 ${+away.to.slice(5, 7)}/${+away.to.slice(8)}` : ''}。這段期間不算中斷。</span></p><${Btn} size="s" onClick=${() => { comeBack(); toast('歡迎回來'); }}>我回來了</${Btn}></div>`}
    ${fest && W.canTake(fest) && html`<div class="hi-band is-fest"><${DecoPic} id=${fest.item} scale=${1} /><p><b>${fest.name}</b><span>${foreign ? '這幾天可以領一個限定佈置' : `領一個「${DECO[fest.item].name}」放在島上`}</span></p><${Btn} size="s" kind="primary" onClick=${() => { W.takeGift(fest); toast(`收到「${DECO[fest.item].name}」`, { icon: 'gift', action: { label: '去擺放', run: () => setEdit(true) } }); }}>領取</${Btn}></div>`}
    <div class=${cx('hi-duo', wide && 'is-wide')}>${world}<div class="hi-col">${list}<${Draw} /></div></div></${Frame}>`;
}

function Today({ on, ok, go }) {
  const T = today(), sort = on.slice().sort((a, b) => doneOn(a, T) - doneOn(b, T) || isNext(b, T) - isNext(a, T));
  return html`<${Box} class="hi-today" title="今日習慣" side=${on.length ? html`<span class="hi-cnt"><b>${ok}</b> / ${on.length} 已完成</span>` : null}>
    ${on.length ? html`<ul class="hi-due">${sort.map((h) => html`<li key=${h.id} class=${cx(doneOn(h, T) && 'is-done')} style=${{ '--c': h.color || 'var(--matcha)' }}><button type="button" class="hi-due-t" onClick=${() => go('#/habits/' + h.id)}><span class="hi-ic"><${Icon} n=${iconOf(h)} /></span><span><b>${titleOf(h)}</b><small>${lineOf(h)}</small></span>${isNext(h, T) && html`<em>接著做</em>`}</button><${Dot} h=${h} go=${go} /></li>`)}</ul>` : html`<p class="hi-quiet">今天沒有排到的習慣。</p>`}
    <${Btn} block kind="plain" icon="plus" class="hi-add" onClick=${() => create()}>新增習慣</${Btn}></${Box}>`;
}
/** 隨機任務：每天抽一個，不想做就換 */
export function Draw() {
  const x = W.draw(); return html`<${Box} class=${cx('hi-draw', x.done && 'is-done')} title="今日小任務" action=${!x.done && html`<${Btn} size="s" kind="plain" icon="shuffle" onClick=${W.redraw}>換一個</${Btn}>`}><div><${MiniPic} isle=${x.isle} size=${40} /><p>${x.title}</p><button type="button" class=${cx('hi-dot', x.done && 'is-on')} style=${{ '--c': 'var(--matcha)', '--p': x.done ? '360deg' : '0deg' }} aria-pressed=${x.done} aria-label=${`做了「${x.title}」`} onClick=${() => { W.didDraw(!x.done); if (!x.done) toast('多了 2 片葉幣', { icon: 'leaf' }); }}><i>${x.done && html`<${Icon} n="check" />`}</i></button></div></${Box}>`;
}
const HELLO_MODEL = () => ({ ...W.modelOf('dawn'), folk: [{ who: 'sprout', name: '小芽' }], plants: [{ i: 'x', kind: 'daisy', stage: 5, color: '#F3B2B2', u: -0.3, v: 0.55 }, { i: 'y', kind: 'mini', stage: 4, color: '#DE8B7B', u: 0.42, v: 0.5 }] });
function Welcome() {
  return html`<${Frame} top wide class="hi-home hi-hello" title=${html`<span class="hi-mark"><b>習慣島</b>${lang !== 'en' && html`<i>HABITOPIA</i>`}</span>`}><div class="hi-first"><section class="hi-isle"><${Landscape} model=${HELLO_MODEL()} height=${260} label="一座還沒有名字的小島" /><${Depth}/></section><p class="hi-slogan">慢慢生活，慢慢成島。</p><h3>先養一個就好</h3><p>每個習慣是一株植物，做到的日子越多長得越高。漏掉一天不會枯掉。</p><${Btn} kind="primary" size="l" onClick=${() => create()}>養第一個習慣</${Btn}><${Btn} kind="plain" onClick=${() => import('./modes.mjs').then((m) => m.openModes())}>看看十種養成方式</${Btn}></div></${Frame}>`;
}

// ── 佈置 ──
export function Build({ isle, onPick, close }) {
  const pane = usePane(), [sel, setSel] = useState(null), m = W.modelOf(isle), bag = W.bag(), seeds = W.seedsLeft().length, x = m.items.find((i) => i.i === sel), p = m.plants.find((i) => i.i === sel);
  useEffect(() => setSel(null), [isle]); const put = (id) => { const i = W.place(isle, id, (Math.random() - 0.5) * 0.5, 0.1); if (i) setSel(i); };
  return html`<${Frame} wide class="hi-home hi-build" title="佈置小島" back=${close} actions=${html`<${Btn} size="s" onClick=${() => pane.go('#/habits/shop')} icon="store">商店</${Btn}><${Btn} size="s" kind="primary" onClick=${close}>完成</${Btn}>`} more=${() => [{ label: '恢復原本的佈置', icon: 'arrow-counter-clockwise', run: () => { W.resetIsle(isle); toast('恢復原本的佈置', { undo: true }); } }]}>
    <nav class="hi-isles" aria-label="六座島">${W.ISLES.map((i) => html`<button type="button" key=${i.id} class=${cx(i.id === isle && 'is-on')} aria-pressed=${i.id === isle} onClick=${() => onPick(i.id)}><${MiniPic} isle=${i.id} size=${44} /><b>${i.name}</b></button>`)}</nav>
    <section class="hi-isle"><${IsleScene} model=${m} height=${pane.width >= 860 ? 400 : 280} edit sel=${sel} onSel=${setSel} onDrop=${(i, u, v) => W.moveItem(isle, i, u, v)} label=${`佈置${W.ISLE[isle].name}`} />
      <footer>${x || p ? html`<div><b>${x ? (x.id === 'seed' ? x.name : DECO[x.id].name) : p.name}</b><small>拖曳或用方向鍵移動</small></div>${x && html`<${IconBtn} n="flip-horizontal-2" label="左右翻轉" onClick=${() => W.flipItem(isle, sel)} />${x.id !== 'seed' && html`<${Btn} size="s" icon="package" onClick=${() => { W.putAway(isle, sel); setSel(null); toast('收起來了', { undo: true }); }}>收起來</${Btn}>`}`}` : html`<div><b>${W.ISLE[isle].name}</b><small>點一樣東西來移動</small></div>`}</footer></section>
    ${seeds > 0 && html`<${Box} title="習慣種子" side=${`${seeds} 顆`}><div class="hi-bag">${W.SEEDS[W.season()].map((s) => html`<button type="button" key=${s[2]} onClick=${() => { const i = W.sow(isle, s); if (i) { setSel(i); toast(`種下「${s[2]}」`, { undo: true, icon: 'sprout' }); } }}><${PlantPic} kind=${s[0]} stage=${5} color=${s[1]} scale=${1.5} /><b>${s[2]}</b></button>`)}</div></${Box}>`}
    <${Box} title="佈置箱" side=${bag.length ? `${bag.reduce((n, b) => n + b.n, 0)} 件` : null}>${bag.length ? html`<div class="hi-bag">${bag.map((b) => html`<button type="button" key=${b.id} onClick=${() => put(b.id)} aria-label=${`擺「${DECO[b.id].name}」`}><${DecoPic} id=${b.id} /><b>${DECO[b.id].name}</b>${b.n > 1 && html`<em>${b.n}</em>`}</button>`)}</div>` : html`<div class="hi-none"><p>都擺出來了。完成習慣會得到葉幣，可以換新的。</p><${Btn} size="s" onClick=${() => pane.go('#/habits/shop')}>去商店</${Btn}></div>`}</${Box}></${Frame}>`;
}
