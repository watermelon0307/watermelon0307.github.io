// 工地：專注的分鐘變成建材，蓋好的房子放到習慣島上；累積時數的禮物也在這裡。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDuration, fmtShort } from '../../core/time.mjs';
import { Btn, Icon, Progress, toast, cx } from '../../core/ui.mjs';
import { DECO, drawSite } from '../../pixel/deco.mjs';
import { Pic, DecoPic, FolkPic, PlantPic } from '../habits/scene.mjs';
import * as W from '../habits/world.mjs';
import { site, stock, PLANS, choose, complete, finished, GIFTS, has, totalMinutes } from './yard.mjs';
import { me } from './stage.mjs';
import { Frame, Box, Leaf } from './ui.mjs';

export function Site() {
  const pane = usePane(), s = site(), have = stock(), total = totalMinutes(), done = finished(), next = GIFTS.find((g) => !has(g)), wide = pane.width >= 860, m = me();
  const finish = () => { const p = complete(s.id); if (p) toast(`「${p.name}」蓋好了，放進佈置箱`, { undo: true, icon: 'house', action: { label: '去擺放', run: () => pane.go('#/habits?build=1') } }); };
  const now = html`<${Box} class="fo-build"><div class="fo-build-p"><${Pic} k=${s.id + Math.round(s.p * 40)} make=${() => drawSite(s.id, s.p, { season: W.season() })} scale=${3} label=${`${s.name}，蓋了 ${Math.round(s.p * 100)}%`} /></div><h2>${s.name}</h2><${Progress} value=${s.have} max=${s.need} label="建材" /><p class="fo-quiet">${s.done ? '建材夠了，可以完工。' : `${s.have} / ${s.need} 份建材，再專注 ${fmtDuration(s.need - s.have)}`}</p>${s.done ? html`<${Btn} kind="primary" size="l" icon="house" onClick=${finish}>完工</${Btn}>` : html`<${Btn} icon="timer" onClick=${() => pane.go('#/focus')}>去專注</${Btn}>`}</${Box}>`;
  return html`<${Frame} wide title="工地" class="fo-siteP" actions=${html`<${Leaf} onClick=${() => pane.go('#/habits/shop')} />`}><div class=${cx('fo-duo', wide && 'is-wide is-even')}><div class="fo-col">${now}
      <${Box} title="累積的禮物" side=${`共專注 ${fmtDuration(total)}`}><ol class="fo-gifts">${GIFTS.map((g) => { const ok = has(g); return html`<li key=${g.h} class=${cx(ok && 'is-on', g === next && 'is-next')}><span>${g.what === 'seed' ? html`<${PlantPic} kind="daisy" stage=${ok ? 5 : 1} color="#F3B2B2" scale=${1} pot=${false} />` : g.what === 'folk' ? html`<${FolkPic} who=${m.who} hat=${g.id} scale=${1} still />` : html`<${DecoPic} id=${g.id} scale=${1} />`}</span><b>${g.name}</b><small>${ok ? html`<${Icon} n="check" />收到了` : `${g.h} 小時`}</small></li>`; })}</ol></${Box}></div>
    <div class="fo-col"><${Box} title="想蓋哪一棟" side=${`有 ${have} 份建材`}><ul class="fo-plans">${PLANS.map((p) => html`<li key=${p.id}><button type="button" class=${cx(p.id === s.id && 'is-on')} aria-pressed=${p.id === s.id} onClick=${() => choose(p.id)}><span><${DecoPic} id=${p.id} scale=${1} /></span><b>${p.name}</b><small>${have >= p.need ? '可以蓋了' : `${p.need} 份`}</small></button></li>`)}</ul></${Box}>
      ${done.length > 0 && html`<${Box} title="蓋好的" side=${`${done.length} 棟`} action=${html`<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/habits?build=1')}>去擺放</${Btn}>`}><ul class="fo-done">${done.map((x) => { const id = x.item.slice(5); return DECO[id] && html`<li key=${x.id}><${DecoPic} id=${id} scale=${1} /><b>${DECO[id].name}</b><small>${fmtShort(x.date)}</small></li>`; })}</ul></${Box}>`}</div></div>
    <p class="fo-quiet fo-foot">專注 1 分鐘是 1 份建材，每 10 分鐘多 1 片葉幣。提早停也照實際的時間算，蓋到一半的不會倒。</p></${Frame}>`;
}
