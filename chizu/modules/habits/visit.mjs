// 島嶼參觀：把自己的島變成一段代碼傳給朋友，朋友貼上就能看。只有佈置和居民，不含習慣名稱和紀錄。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { copyText } from '../../core/ui/hooks.mjs';
import { Btn, Icon, Input, Area, Field, Seg, sheet, confirm, toast, cx } from '../../core/ui.mjs';
import { DECO, PLANTS } from '../../pixel/deco.mjs';
import { FOLK, HATS } from '../../pixel/folk.mjs';
import * as W from './world.mjs';
import { toCode, fromCode, num, str, hex } from './code.mjs';
import { Frame, Box } from './ui.mjs';
import { IsleScene, MiniPic } from './scene.mjs';

// 外面來的代碼：名字要真的在清單裡，不能是物件自帶的屬性
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), r2 = (n) => Math.round(n * 100) / 100;
/** 只帶畫面要的：不放習慣的名字 */
export const packIsles = (ids, by) => ({ v: 1, by, lv: W.levelOf().lv, on: today(), isles: ids.map((id) => { const m = W.modelOf(id); return { isle: id, size: m.size, theme: m.theme, items: m.items.map((x) => (x.id === 'seed' ? { id: 'seed', p: x.plant, c: x.color, s: x.stage, u: r2(x.u), v: r2(x.v) } : { id: x.id, u: r2(x.u), v: r2(x.v), ...(x.f && { f: 1 }) })), plants: m.plants.map((x) => ({ p: x.kind, c: x.color, s: x.stage, u: r2(x.u), v: r2(x.v) })), folk: m.folk.map((x) => ({ who: x.who, ...(x.hat && { hat: x.hat }) })) }; }) });
export function readIsles(o) {
  const plant = (x, i) => ({ i: 'p' + i, kind: own(PLANTS, x.p) ? x.p : 'daisy', color: hex(x.c), stage: Math.round(num(x.s, 0, 5)), u: num(x.u, -1, 1), v: num(x.v, -1, 1) });
  const isles = (Array.isArray(o.isles) ? o.isles : []).slice(0, 6).filter((x) => own(W.ISLE, x?.isle)).map((x) => ({ isle: x.isle, size: Math.round(num(x.size, 0, 2)), theme: own(W.LAND, x.theme) ? x.theme : 'milk', items: (x.items || []).slice(0, 80).filter((y) => y?.id === 'seed' || own(DECO, y?.id)).map((y, i) => (y.id === 'seed' ? { ...plant(y, i), i: 's' + i, id: 'seed', plant: own(PLANTS, y.p) ? y.p : 'daisy' } : { i: 'd' + i, id: y.id, u: num(y.u, -1, 1), v: num(y.v, -1, 1), f: y.f ? 1 : 0 })), plants: (x.plants || []).slice(0, 40).map(plant), folk: (x.folk || []).slice(0, 4).filter((y) => own(FOLK, y?.who)).map((y) => ({ who: y.who, hat: own(HATS, y.hat) ? y.hat : '' })) }));
  if (!isles.length) throw new Error('代碼裡沒有島'); return { by: str(o.by, 12) || '朋友', lv: Math.round(num(o.lv, 1, 999, 1)), on: /^\d{4}-\d\d-\d\d$/.test(o.on) ? o.on : today(), isles };
}
export const friends = () => store.all('islefriend').slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

const openShare = () => sheet(({ close }) => {
  const [by, setBy] = useState(settings.get('habits.me', '')), have = W.ISLES.filter((x) => W.isleDays(x.id) > 0 || W.folkOn(x.id).length), [ids, setIds] = useState(() => have.map((x) => x.id));
  const go = async () => { const name = by.trim(); settings.set('habits.me', name || undefined); const t = toCode('ISLE', packIsles(ids, name || '島主')); if (navigator.share) { try { await navigator.share({ text: t }); return close(); } catch (e) { if (e.name === 'AbortError') return; } } if (await copyText(t)) { toast('代碼複製好了，傳給朋友', { icon: 'copy' }); close(); } };
  return html`<div class="hi-form"><${Field} label="島主名字"><${Input} value=${by} maxlength="12" placeholder="朋友會看到的名字" onInput=${setBy} /></${Field}><${Field} label="分享哪幾座"><div class="hi-pick">${have.map((x) => html`<button type="button" key=${x.id} aria-pressed=${ids.includes(x.id)} class=${cx(ids.includes(x.id) && 'is-on')} onClick=${() => setIds(ids.includes(x.id) ? ids.filter((y) => y !== x.id) : [...ids, x.id])}><${MiniPic} isle=${x.id} size=${36} /><b>${x.name}</b></button>`)}</div></${Field}><p class="hi-quiet">代碼只有佈置、植物和居民，不含習慣名稱與紀錄。之後的變化不會自動更新。</p><footer class="hi-foot"><${Btn} kind="primary" icon="send" disabled=${!ids.length} onClick=${go}>分享代碼</${Btn}></footer></div>`;
}, { title: '邀朋友參觀', size: 's', center: true });
const openVisit = (go) => sheet(({ close }) => {
  const [t, setT] = useState(''), [err, setErr] = useState(''); const ok = () => { try { const o = readIsles(fromCode(t, 'ISLE')), old = friends().find((f) => f.title === o.by), f = old ? store.update(old.id, { data: o }, { label: `更新${o.by}的島` }) : store.create('islefriend', { title: o.by, data: o }, { label: `${o.by}的島` }); close(); go('#/habits/visit?id=' + f.id); } catch (e) { setErr(e.message); } };
  return html`<div class="hi-form"><${Area} value=${t} rows=${4} placeholder="貼上朋友傳來的代碼" aria-label="代碼" onInput=${(v) => { setT(v); setErr(''); }} />${err && html`<p class="hi-err" role="alert">${err}</p>`}<footer class="hi-foot"><${Btn} kind="primary" disabled=${!t.trim()} onClick=${ok}>去參觀</${Btn}></footer></div>`;
}, { title: '參觀朋友的島', size: 's', center: true });

export function Visit({ query = {} }) {
  const pane = usePane(), l = friends(), f = query.id && store.get(query.id), [at, setAt] = useState(0);
  if (f && !f.deletedAt && f.data?.isles?.length) {
    const o = f.data, m = o.isles[Math.min(at, o.isles.length - 1)], x = W.ISLE[m.isle];
    return html`<${Frame} title=${`${titleOf(f)}的島`} sub=${`Lv.${o.lv}・${fmtDate(o.on)} 的樣子`} wide back=${() => pane.go('#/habits/visit', { replace: true })} more=${() => [{ label: '不再顯示', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `移除${titleOf(f)}的島？`, ok: '移除' })) { pane.go('#/habits/visit', { replace: true }); store.remove([f.id], { label: '移除朋友的島' }); } } }]}>
      ${o.isles.length > 1 && html`<div class="hi-filter"><${Seg} size="s" label="哪座島" value=${at} onChange=${setAt} options=${o.isles.map((y, i) => ({ v: i, label: W.ISLE[y.isle].name }))} /></div>`}<section class="hi-isle"><${IsleScene} key=${m.isle} model=${m} height=${pane.width >= 860 ? 400 : 280} label=${`${titleOf(f)}的${x.name}`} /><footer><div><b>${x.name}</b><small>${m.folk.map((y) => FOLK[y.who].name).join('、') || x.desc}</small></div></footer></section></${Frame}>`;
  }
  return html`<${Frame} title="島嶼參觀"><div class="hi-col"><${Box} title="我的島"><p class="hi-quiet">把現在的樣子變成一段代碼，朋友貼上就能看。</p><${Btn} icon="send" onClick=${openShare}>分享代碼</${Btn}></${Box}>
    <${Box} title="朋友的島" action=${html`<${Btn} size="s" icon="plus" onClick=${() => openVisit(pane.go)}>貼上代碼</${Btn}>`}>${l.length ? html`<ul class="hi-list">${l.map((x) => html`<li key=${x.id}><button type="button" onClick=${() => pane.go('#/habits/visit?id=' + x.id)}><${MiniPic} isle=${x.data.isles[0].isle} size=${40} /><span><b>${titleOf(x)}</b><small>Lv.${x.data.lv}・${fmtDate(x.data.on)}</small></span><${Icon} n="caret-right" /></button></li>`)}</ul>` : html`<p class="hi-quiet">還沒有朋友的島。</p>`}</${Box}></div></${Frame}>`;
}
