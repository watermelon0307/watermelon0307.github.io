// 衣櫃的入口與「今天穿什麼」：像把衣服攤在床上搭一套。第一眼就是一套可以穿的，不喜歡就換，喜歡就按「就穿這套」。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { Btn, Empty, Icon, IconBtn, Page, Seg, Spinner, cx, prompt, sheet } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Gone, Lazy, Tabs, attempt } from '../home/life/kit.mjs';
import { askSpot, homeSpot, isWet, useWeather } from '../home/life/weather.mjs';
import { basket, byType, clothes, inCloset, looks, piecesOf, situation, wear, wearOn } from './data.mjs';
import { Board, arrange } from './board.mjs';
import { Garment } from './garments.mjs';
import { FEELS, outfits } from './pick.mjs';
import { OCCASIONS, typeName } from './kinds.mjs';

const PAGES = { closet: () => import('./closet.mjs').then((m) => m.Closet), diary: () => import('./diary.mjs').then((m) => m.Diary), pack: () => import('./pack.mjs').then((m) => m.Pack), idle: () => import('./pack.mjs').then((m) => m.Idle), wash: () => import('./pack.mjs').then((m) => m.Wash), one: () => import('./closet.mjs').then((m) => m.One) };
export const wardrobeTabs = (value) => html`<${Tabs} base="wardrobe" value=${value} label="衣櫃" list=${[['', '今天穿什麼'], ['closet', '衣櫃'], ['diary', '穿搭日曆']]} />`;
export default function Wardrobe({ path = [], query = {} }) {
  const [a] = path;
  if (a === 'look') return html`<${Lazy} key="look" load=${PAGES.closet} query=${{ looks: 1 }} tabs=${wardrobeTabs('closet')} />`;
  if (PAGES[a] && a !== 'one') return html`<${Lazy} key=${a} load=${PAGES[a]} path=${path.slice(1)} query=${query} tabs=${wardrobeTabs(a)} />`;
  if (a) return clothes.get(a) ? html`<${Lazy} key=${a} load=${PAGES.one} id=${a} />` : html`<${Gone} what="這件衣服" home="#/wardrobe/closet" />`;
  return html`<${Today} />`;
}

function Today() {
  const day = today(), pane = usePane(), all = inCloset(), worn = wearOn(day)[0], sit = situation(day), [occ, setOcc] = useState(null), occasion = occ || sit.occasion;
  const spot = homeSpot(), sky = useWeather(spot, { from: day, to: day }), air = sky.days[0], [feel, setFeel] = useState('nice'), guess = !air, temp = air || FEELS.find((f) => f.v === feel);
  const list = useMemo(() => outfits(all, { ...sit, occasion, because: occasion === sit.occasion ? sit.because : null, low: temp.low, high: temp.high, wet: isWet(air), guess }, 8), [all, occasion, temp.low, temp.high, sit.because, guess]);
  const [n, setN] = useState(0), [mine, setMine] = useState(null), [on, setOn] = useState(null), key = [occasion, temp.low, temp.high, all.length].join(); useEffect(() => { setN(0); setMine(null); setOn(null); }, [key]);
  const look = list.length ? list[n % list.length] : null, pieces = mine || (look ? arrange(look.items) : []), canDress = (byType('top').length && byType('bottom').length) || byType('dress').length;
  const swap = (g) => { setMine(pieces.map((p) => (p.id === on ? { ...arrange([g])[0], x: p.x, y: p.y, s: p.s, z: p.z } : p))); setOn(g.id); };
  const keep = async () => { const title = await prompt({ title: '存成一套', value: pieces.slice(0, 2).map((p) => p.g.title).join('＋'), ok: '存起來' }); if (title) attempt(() => looks.add({ title, fits: [occasion], pieces: pieces.map(({ id, x, y, s, z }) => ({ id, x, y, s, z })) }), '存到衣櫃的「搭好的」'); };
  const more = () => [pieces.length > 0 && { label: '存成一套', icon: 'bookmark', run: keep }, { label: `洗衣籃${basket().length ? `（${basket().length}）` : ''}`, icon: 'washing-machine', run: () => pane.go('#/wardrobe/wash') }, { label: '出門帶什麼', icon: 'luggage', run: () => pane.go('#/wardrobe/pack') }, { label: '很久沒穿的', icon: 'hourglass', run: () => pane.go('#/wardrobe/idle') }, { label: '用表格看', icon: 'table', run: () => pane.go(clothes.table()) }, '-', { label: spot ? `天氣看${spot.name}` : '設定城市', icon: 'map-pin', run: () => askSpot({ value: spot?.name }) }].filter(Boolean);
  const sky1 = html`<header class="wd-sky">${air ? html`<${Icon} n=${air.icon} size=${26} /><p><b>${air.low}–${air.high}°</b><span>${air.text}${air.rain ? `・下雨 ${air.rain}%` : ''}</span></p>` : sky.state === 'loading' ? html`<${Spinner} />` : html`<${Seg} size="s" label="今天外面感覺" value=${feel} onChange=${setFeel} options=${FEELS.map((f) => ({ v: f.v, label: f.label }))} />${!spot || sky.state === 'ask' ? html`<${Btn} size="s" kind="plain" icon="map-pin" onClick=${() => (spot ? sky.allow() : askSpot())}>看天氣</${Btn}>` : html`<${IconBtn} n="refresh-cw" label="再查一次天氣" onClick=${sky.again} />`}`}</header>`;
  if (!all.length) return html`<${Page} title="衣櫃" tabs=${wardrobeTabs('')} class="wd"><${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="先放幾件衣服進來" text="有上衣和下身，就能每天幫你配一套。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => import('./closet.mjs').then((m) => m.addClothes())}>加衣服</${Btn}>`} /></${Page}>`;
  if (worn && !mine) return html`<${Page} title="衣櫃" tabs=${wardrobeTabs('')} more=${more} class="wd"><${Worn} w=${worn} again=${() => { setMine(piecesOf(worn)); }} /></${Page}>`;
  const save = () => attempt(() => wear(pieces, { occasion }), '記下來了，今天就穿這套').then((ok) => ok && setMine(null));
  return html`<${Page} title="衣櫃" tabs=${wardrobeTabs('')} more=${more} class="wd"><div class="wd-today"><div class="wd-stage">${pieces.length ? html`<${Board} pieces=${pieces} pick=${on} onPick=${setOn} onChange=${setMine} />` : html`<${Empty} small icon="shirt" title=${canDress ? '這個天氣配不出來' : '還差一件'} text=${canDress ? '能穿的都在洗衣籃，或換個場合試試。' : '至少要有一件上衣和一件下身，或一件洋裝。'} action=${html`<${Btn} icon="plus" onClick=${() => import('./closet.mjs').then((m) => m.addClothes())}>加衣服</${Btn}>`} />`}</div>
    <div class="wd-side">${sky1}<div class="wd-occ" role="group" aria-label="場合">${OCCASIONS.map((o) => html`<button type="button" key=${o} aria-pressed=${o === occasion} class=${cx(o === occasion && 'is-on')} onClick=${() => setOcc(o)}>${o}</button>`)}</div>
      ${on ? html`<${Swap} id=${on} pieces=${pieces} onSwap=${swap} onDrop=${() => { setMine(pieces.filter((p) => p.id !== on)); setOn(null); }} onUp=${() => setMine(pieces.map((p) => (p.id === on ? { ...p, z: Math.max(...pieces.map((q) => q.z)) + 1 } : p)))} />`
      : look && html`<ul class="wd-why">${(mine ? ['自己搭的', ...look.why.slice(0, 1)] : look.why).map((w) => html`<li key=${w}>${w}</li>`)}</ul>`}
      ${pieces.length > 0 && html`<div class="wd-go"><${Btn} size="l" icon="shuffle" onClick=${() => { setMine(null); setOn(null); setN(n + 1); }} disabled=${list.length < 2 && !mine}>換一套</${Btn}><${Btn} size="l" kind="primary" onClick=${save}>就穿這套</${Btn}></div>`}</div></div></${Page}>`;
}
/** 點到哪一件，就在旁邊列出同類的可以換 */
function Swap({ id, pieces, onSwap, onDrop, onUp }) {
  const now = pieces.find((p) => p.id === id)?.g, r = useRef(); if (!now) return null; const list = byType(now.type).filter((g) => g.state !== 'wash' || g.id === id);
  return html`<section class="wd-swap"><header><b>${now.title}</b><${IconBtn} n="layers" size="s" label="移到最前面" onClick=${onUp} /><${IconBtn} n="x" size="s" label=${`拿掉${now.title}`} onClick=${onDrop} /></header><div ref=${r}>${list.map((g) => html`<button type="button" key=${g.id} class=${cx(g.id === id && 'is-on')} aria-label=${`換成${g.title}`} onClick=${() => g.id !== id && onSwap(g)}><${Garment} g=${g} size=${56} lazy /></button>`)}${list.length < 2 && html`<p class="cz-dim">衣櫃裡只有這一件${typeName(now.type)}</p>`}</div></section>`;
}
function Worn({ w, again }) {
  const pieces = piecesOf(w), pane = usePane();
  return html`<div class="wd-today"><div class="wd-stage"><${Board} pieces=${pieces} onPick=${(id) => id && pane.go('#/wardrobe/' + id)} /></div><div class="wd-side"><p class="wd-done"><${Icon} n="circle-check" size=${22} />今天穿這套</p><ul class="wd-names">${pieces.map((p) => html`<li key=${p.id}><a href=${'#/wardrobe/' + p.id}><${Garment} g=${p.g} size=${36} /><span>${p.g.title}<small>${p.g.worn > 1 ? `穿過 ${p.g.worn} 次` : '第一次穿'}</small></span></a></li>`)}</ul><div class="wd-go"><${Btn} size="l" icon="shuffle" onClick=${again}>重新搭</${Btn}><${Btn} size="l" icon="calendar-days" onClick=${() => pane.go('#/wardrobe/diary')}>看日曆</${Btn}></div></div></div>`;
}
export const openLook = (pieces, title, date) => sheet(() => html`<div class="wd-look"><${Board} pieces=${pieces} /><p class="cz-dim">${date ? fmtDate(date) : ''}</p></div>`, { title, size: 's' });
