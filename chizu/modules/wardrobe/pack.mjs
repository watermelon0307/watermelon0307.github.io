// 三個小頁：出門帶什麼、很久沒穿的、洗衣籃。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Field, IconBtn, Page, Seg, Stepper, cx, menu } from '../../core/ui.mjs';
import { attempt, shareText } from '../home/life/kit.mjs';
import { MultiChips } from '../home/life/form.mjs';
import { basket, clothes, inCloset, washed } from './data.mjs';
import { Garment } from './garments.mjs';
import { FEELS, idleDays, outfits, packFor } from './pick.mjs';
import { OCCASIONS } from './kinds.mjs';

const Back = ({ title, children, foot }) => { const pane = usePane(); return html`<${Page} title=${title} back=${() => pane.go('#/wardrobe')} class="wd" foot=${foot}>${children}</${Page}>`; };
export function Pack() {
  const [days, setDays] = useState(3), [feel, setFeel] = useState('nice'), [occ, setOcc] = useState(['休閒']), [off, setOff] = useState([]), all = inCloset(), f = FEELS.find((x) => x.v === feel);
  const list = useMemo(() => packFor(all, { days, low: f.low, high: f.high, occasions: occ.length ? occ : ['休閒'], day: today() }), [all, days, feel, occ.join()]), take = list.filter((g) => !off.includes(g.id)), sets = useMemo(() => outfits(take, { day: today(), low: f.low, high: f.high, occasion: occ[0] || '休閒', guess: true }, 12).length, [take.length, feel]);
  const trips = store.all('record', { archived: false }).filter((r) => r.home === '#/travel' && (r.props?.end || r.props?.start || '') >= today()), into = async (t) => { const m = await import('../travel/data.mjs'); attempt(() => m.packMore(t.id, take.map((g) => ({ title: g.title, group: '衣服' }))), `放進「${t.title}」的行李`); };
  const text = () => `要帶的衣服（${days} 天）\n${take.map((g) => `□ ${g.title}`).join('\n')}`;
  return html`<${Back} title="出門帶什麼" foot=${take.length > 0 && html`<${Btn} size="l" kind="primary" block icon="luggage" onClick=${(e) => (trips.length ? menu(e.currentTarget, [...trips.map((t) => ({ label: t.title, icon: 'plane', run: () => into(t) })), '-', { label: '複製成文字', icon: 'copy', run: () => shareText(text(), '要帶的衣服') }], { title: '放進哪一趟的行李' }) : shareText(text(), '要帶的衣服'))}>${trips.length ? '放進行李' : '分享這份清單'}</${Btn}>`}>
    <div class="lf-form wd-pack-f"><div class="lf-full"><${Field} label="去幾天" row><${Stepper} value=${days} min=${1} max=${30} unit="天" label="去幾天" onChange=${setDays} /></${Field}></div><div class="lf-full"><${Field} label="那邊的天氣"><${Seg} block value=${feel} label="那邊的天氣" onChange=${setFeel} options=${FEELS.map((x) => ({ v: x.v, label: x.label }))} /></${Field}></div><div class="lf-full"><${Field} label="會去"><${MultiChips} value=${occ} options=${OCCASIONS} label="會去" onChange=${setOcc} /></${Field}></div></div>
    ${list.length ? html`<p class="wd-sum">帶 ${take.length} 件${sets > 1 ? `，可以搭出 ${sets >= 12 ? '12 套以上' : sets + ' 套'}` : ''}</p><div class="wd-choose"><div>${list.map((g) => { const on = !off.includes(g.id); return html`<button type="button" key=${g.id} aria-pressed=${on} class=${cx(on && 'is-on')} onClick=${() => setOff(on ? [...off, g.id] : off.filter((x) => x !== g.id))}><${Garment} g=${g} size=${74} /><span>${g.title}</span></button>`; })}</div></div>` : html`<${Empty} small icon="shirt" title="衣櫃裡還沒有衣服" />`}</${Back}>`;
}
export function Idle() {
  const day = today(), list = inCloset().map((g) => ({ g, n: idleDays(g, day) })).filter((x) => x.n >= 60).sort((a, b) => b.n - a.n);
  const more = (g) => (e) => menu(e.currentTarget, [{ label: '送走了', icon: 'hand-heart', hint: '捐、賣、送人', run: () => attempt(() => clothes.save(g.id, { state: 'gone' }), `「${g.title}」不會再出現了`) }, { label: '還要留著', icon: 'check', run: () => attempt(() => clothes.save(g.id, { lastWorn: day }), '好，從今天重新算') }]);
  return html`<${Back} title="很久沒穿的">${list.length ? html`<p class="wd-sum">兩個月以上沒穿的有 ${list.length} 件</p><div class="wd-idle">${list.map(({ g, n }) => html`<article key=${g.id}><a href=${'#/wardrobe/' + g.id}><${Garment} g=${g} size=${84} lazy /><b>${g.title}</b><small>${g.lastWorn ? `${n} 天沒穿` : '還沒穿過'}</small></a><${IconBtn} n="dots-three" size="s" label=${`${g.title}：更多`} onClick=${more(g)} /></article>`)}</div>` : html`<${Empty} icon="shirt" title="每一件都有在穿" text="兩個月以上沒穿的衣服會出現在這裡。" />`}</${Back}>`;
}
export function Wash() {
  const list = basket(), dry = list.filter((g) => g.care === 'dry'), hand = list.filter((g) => g.care === 'hand'), rest = list.filter((g) => !['dry', 'hand'].includes(g.care)), group = (title, l) => l.length > 0 && html`<section class="wd-choose" key=${title}><h3>${title}</h3><div>${l.map((g) => html`<button type="button" key=${g.id} aria-label=${`${g.title}洗好了`} onClick=${() => attempt(() => washed([g.id]), `「${g.title}」掛回衣櫃`)}><${Garment} g=${g} size=${74} /><span>${g.title}</span></button>`)}</div></section>`;
  return html`<${Back} title="洗衣籃" foot=${list.length > 0 && html`<${Btn} size="l" kind="primary" block icon="check" onClick=${() => attempt(() => washed(list.map((g) => g.id)), `${list.length} 件都掛回衣櫃`)}>全部洗好了</${Btn}>`}>${list.length ? html`${group('丟洗衣機', rest)}${group('手洗', hand)}${group('送洗', dry)}<p class="cz-dim">點一件，只把那件掛回去。</p>` : html`<${Empty} icon="washing-machine" title="洗衣籃是空的" text="在衣服那一頁按「丟洗衣籃」，穿搭推薦就會先跳過它。" />`}</${Back}>`;
}
