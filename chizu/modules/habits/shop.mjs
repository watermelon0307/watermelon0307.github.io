// 商店：用葉幣換佈置、居民的打扮、島嶼主題。葉幣只從完成習慣、專注和照護來，不能用錢買，也不會過期。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { entries, leaves, earned } from '../../core/leaf.mjs';
import { Btn, Seg, sheet, toast, cx } from '../../core/ui.mjs';
import { DECO, GROUPS } from '../../pixel/deco.mjs';
import { HATS } from '../../pixel/folk.mjs';
import * as W from './world.mjs';
import { Frame, Leaf } from './ui.mjs';
import { DecoPic, FolkPic, Pic } from './scene.mjs';
import { drawMini } from '../../pixel/isle.mjs';

const TABS = [...GROUPS, { id: 'wear', name: '打扮' }, { id: 'land', name: '主題' }], poor = () => toast('葉幣還不夠，慢慢來', { icon: 'leaf' });
export const openBook = () => sheet(() => { const l = entries().slice(0, 80); return html`<div class="hi-book"><p><b>${leaves()}</b> 片，今天得到 ${earned(today())} 片</p>${l.length ? html`<ul>${l.map((x) => html`<li key=${x.id}><span><b>${x.title}</b><small>${x.date}</small></span><em class=${x.n > 0 ? 'is-in' : ''}>${x.n > 0 ? '+' : '−'}${Math.abs(x.n)}</em></li>`)}</ul>` : html`<p class="hi-quiet">完成習慣、專注、照護寵物都會長出葉幣。</p>`}<p class="hi-quiet">葉幣和虹幣、真實的錢分開計算，不能互換。</p></div>`; }, { title: '葉幣紀錄', size: 's' });
export function Shop({ query = {} }) {
  const pane = usePane(), [tab, setTab] = useState(TABS.some((t) => t.id === query.tab) ? query.tab : 'green'), n = leaves(), fest = W.festNow(), who = W.folk()[0]?.who || 'sprout';
  const Buy = ({ cost, on, label, run }) => html`<${Btn} size="s" kind=${on ? 'primary' : n >= cost ? undefined : 'plain'} icon=${on ? undefined : 'leaf'} aria-label=${label} onClick=${run}>${on ? '使用' : String(cost)}</${Btn}>`;
  const deco = () => Object.entries(DECO).filter(([, d]) => d.group === tab && !d.only).map(([id, d]) => { const have = W.haveOf(id), free = tab === 'fest', now = fest?.item === id && W.canTake(fest); return html`<article key=${id} class=${cx(free && !have && !now && 'is-far')}><${DecoPic} id=${id} /><b>${d.name}</b><small>${have ? `有 ${have} 個` : free ? W.FESTS.find((f) => f.item === id)?.name + '限定' : ' '}</small>${free ? (now ? html`<${Btn} size="s" kind="primary" onClick=${() => { W.takeGift(fest); toast(`收到「${d.name}」`, { icon: 'gift' }); }}>領取</${Btn}>` : null) : html`<${Buy} cost=${d.cost} label=${`換「${d.name}」，${d.cost} 片葉幣`} run=${() => (W.buyDeco(id) ? toast(`換到「${d.name}」`, { undo: true, icon: 'store', action: { label: '去擺放', run: () => pane.go('#/habits?build=1') } }) : poor())} />`}</article>`; });
  const wear = () => Object.entries(HATS).filter(([id, d]) => !d.only || W.hatOwned(id)).map(([id, d]) => { const own = W.hatOwned(id); return html`<article key=${id}><${FolkPic} who=${who} hat=${id} size=${76} still /><b>${d.name}</b><small>${own ? '已收藏' : ' '}</small>${own ? html`<${Btn} size="s" onClick=${() => pane.go('#/habits/folk')}>去換上</${Btn}>` : html`<${Buy} cost=${d.cost} label=${`換「${d.name}」，${d.cost} 片葉幣`} run=${() => (W.buyHat(id) ? toast(`換到「${d.name}」`, { undo: true, icon: 'store' }) : poor())} />`}</article>`; });
  const land = () => Object.entries(W.LAND).map(([id, d]) => { const own = W.landOwned(id), on = W.land() === id; return html`<article key=${id} class=${cx(on && 'is-on')}><${Pic} k=${id + W.season()} make=${() => drawMini('dawn', { theme: id, season: W.season(), size: 1 })} size=${72} /><b>${d.name}</b><small>${on ? '使用中' : ' '}</small>${!on && html`<${Buy} cost=${d.cost} on=${own} label=${own ? `使用「${d.name}」` : `換「${d.name}」，${d.cost} 片葉幣`} run=${() => { if (!own && !W.buyLand(id)) return poor(); settings.set('isle.land', id); toast(`小島換成「${d.name}」`, { icon: 'palette' }); }} />`}</article>`; });
  return html`<${Frame} top wide title="商店" actions=${html`<${Leaf} onClick=${openBook} />`} tabs=${html`<${Seg} label="分類" value=${tab} onChange=${setTab} options=${TABS.map((t) => ({ v: t.id, label: t.name }))} />`}><div class="hi-shop">${tab === 'wear' ? wear() : tab === 'land' ? land() : deco()}</div>${tab === 'fest' && html`<p class="hi-quiet hi-foot-n">節日佈置在當天那幾天可以免費領，錯過了明年還會再來。</p>`}</${Frame}>`;
}
