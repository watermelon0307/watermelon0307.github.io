// 一盆植物：站在窗邊的樣子、下次什麼時候喝水與為什麼，下面是照顧紀錄和長大的照片。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtShort, today } from '../../core/time.mjs';
import { Btn, Icon, IconBtn, Img, Page, confirm, cx, lightbox, menu, pickFiles } from '../../core/ui.mjs';
import { Gone, attempt, daysTo, relDate, shortDate } from '../home/life/kit.mjs';
import { photoOf, savePhoto } from '../home/life/photo.mjs';
import { togetherText, whyEvery } from './care.mjs';
import { KINDS, care, editLog, furry, photosIn, plants, rhythm, waterAll } from './data.mjs';
import { Plant } from './art.mjs';
import { openCare, openPlant, openSick } from './forms.mjs';
import { TROUBLES, careOf } from './species.mjs';

export function PlantPage({ id }) {
  const p = plants.get(id), pane = usePane(), [all, setAll] = useState(false); if (!p) return html`<${Gone} what="這盆植物" home="#/garden" />`;
  const s = careOf(p), r = rhythm(p), n = daysTo(r.next), done = (p.watered || '') === today(), pics = photosIn(p), log = [...(p.log || [])].reverse(), pals = s.toxic ? furry() : [];
  const shoot = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) attempt(async () => care(id, 'photo', { photo: [await savePhoto(f)] }), '今天的樣子記好了'); };
  const drop = async () => { if (await confirm({ title: `把「${p.title}」拿掉？`, text: '照顧紀錄和照片會一起移到垃圾桶。送人了也可以先封存。', ok: '拿掉', danger: true })) { attempt(() => plants.drop(id, `刪除「${p.title}」`), '拿掉了'); pane.go('#/garden', { replace: true }); } };
  const more = () => [{ label: '修改', icon: 'pencil', run: () => openPlant({ id }) }, { label: '封存', icon: 'archive', run: () => { attempt(() => plants.save(id, { archived: true }, { label: `封存「${p.title}」` }), '收起來了，紀錄都還在'); pane.go('#/garden', { replace: true }); } }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: drop }];
  const acts = [['feed', () => openCare(id, 'feed')], ['repot', () => openCare(id, 'repot')], ['prune', () => openCare(id, 'prune')], ['photo', shoot], ['sick', () => openSick(id)], ['note', () => openCare(id, 'note')]];
  return html`<${Page} title=${p.title} back=${() => pane.go('#/garden')} more=${more}><div class="gd-one"><div class="gd-stage"><${Plant} p=${p} size=${212} /><p>${[p.species, p.place, p.since && togetherText(p.since, today())].filter(Boolean).join('・')}</p></div>
    <div class="gd-info"><section class="gd-next"><h2>${done ? '今天喝過水了' : n <= 0 ? '今天可以喝水了' : `下次喝水：${n === 1 ? '明天' : `${n} 天後`}`}<small>${done || n > 0 ? shortDate(r.next) : p.watered ? `上次是 ${relDate(p.watered)}` : '先摸摸土，乾了再澆'}</small></h2><p>${whyEvery(p, today(), r.south)}。</p>
        <div class="gd-do"><${Btn} kind="primary" size="l" icon="droplet" disabled=${done} onClick=${() => attempt(() => waterAll([id]), `${p.title}喝飽了`)}>${done ? '澆好了' : '澆水'}</${Btn}>${!done && (n <= 0 ? html`<${Btn} size="l" onClick=${() => attempt(() => care(id, 'wet'), (x) => `好，${shortDate(x.hold)} 再看看`)}>土還是濕的</${Btn}>` : html`<${Btn} size="l" onClick=${() => openCare(id, 'water')}>其實是別天澆的</${Btn}>`)}</div></section>
      ${p.sick && html`<section class="gd-sick"><p><b>觀察中</b>從 ${relDate(p.sick)}開始</p><${Btn} size="s" onClick=${() => attempt(() => care(id, 'well'), '太好了')}>好起來了</${Btn}></section>`}
      ${r.also.length > 0 && html`<ul class="gd-also">${r.also.map((a) => html`<li key=${a.kind}><${Icon} n=${KINDS[a.kind][1]} /><span>${a.label}</span><${Btn} size="s" onClick=${() => attempt(() => care(id, a.kind), `${KINDS[a.kind][0]}記好了`)}>做好了</${Btn}></li>`)}</ul>`}
      <div class="gd-acts" role="group" aria-label="記一筆">${acts.map(([k, run]) => html`<button type="button" key=${k} onClick=${run}><${Icon} n=${KINDS[k][1]} /><span>${KINDS[k][0]}</span></button>`)}</div>
      ${pics.length > 0 && html`<${Growth} pics=${pics} />`}
      <section class="gd-how"><h2>怎麼養</h2><p><${Icon} n="sun" />${s.light}</p><p><${Icon} n="lightbulb" />${s.tip}</p>${s.toxic && html`<p class=${cx(pals.length && 'is-warn')}><${Icon} n="paw-print" />${pals.length ? `貓狗吃到會不舒服，放在${pals.join('和')}碰不到的地方` : '貓狗吃到會不舒服，家裡有的話放高一點'}</p>`}${p.note && html`<p><${Icon} n="pencil" />${p.note}</p>`}</section>
      ${log.length > 0 && html`<section class="gd-log"><h2>照顧紀錄</h2><ul>${log.slice(0, all ? 400 : 8).map((x) => html`<${Entry} key=${x.id} id=${id} x=${x} />`)}</ul>${log.length > 8 && !all && html`<${Btn} kind="plain" onClick=${() => setAll(true)}>看全部 ${log.length} 筆</${Btn}>`}</section>`}</div></div></${Page}>`;
}
function Entry({ id, x }) {
  const [name, icon] = KINDS[x.kind] || KINDS.note, what = (x.trouble || []).map((v) => TROUBLES.find((t) => t.v === v)?.label).filter(Boolean).join('、');
  const open = (e) => menu(e.currentTarget, [{ label: '修改', icon: 'pencil', run: () => openCare(id, x.kind, x) }, { label: '刪掉這筆', icon: 'trash-2', danger: true, run: () => attempt(() => editLog(id, x.id, null), '刪掉了') }]);
  return html`<li class=${'is-' + x.kind}><${Icon} n=${icon} /><span><b>${name}${what && `：${what}`}</b>${x.note && html`<small>${x.note}</small>`}</span>${photoOf(x) && html`<button type="button" class="gd-thumb" aria-label="看照片" onClick=${() => lightbox([{ blobId: photoOf(x), caption: fmtShort(x.at) }])}><${Img} id=${photoOf(x)} /></button>`}<time>${shortDate(x.at)}</time><${IconBtn} n="ellipsis" label="這筆紀錄" onClick=${open} /></li>`;
}
/** 長大的樣子：兩張以上可以左右拉著比 */
function Growth({ pics }) {
  const [a, setA] = useState(0), [x, setX] = useState(50), last = pics.at(-1), first = pics[Math.min(a, pics.length - 1)];
  if (pics.length < 2) return html`<section class="gd-grow"><button type="button" aria-label="看大圖" onClick=${() => lightbox([{ blobId: last.blobId, caption: fmtShort(last.at) }])}><${Img} id=${last.blobId} /></button><p>每個月拍一張，之後就能拉著比長大多少。</p></section>`;
  return html`<section class="gd-grow"><h2>長大的樣子</h2><div class="gd-cmp" style=${{ '--x': x + '%' }}><${Img} id=${last.blobId} alt=${`${shortDate(last.at)} 的樣子`} /><${Img} id=${first.blobId} alt=${`${shortDate(first.at)} 的樣子`} /><i></i><small>${shortDate(first.at)}</small><small>${shortDate(last.at)}</small><input type="range" min="0" max="100" value=${x} aria-label="拉動比較前後" onInput=${(e) => setX(+e.target.value)} /></div>
    <div class="gd-pics">${pics.map((c, i) => html`<button type="button" key=${c.blobId} class=${cx(i === a && 'is-on')} aria-label=${`跟 ${shortDate(c.at)} 比`} onClick=${() => (i === pics.length - 1 ? lightbox(pics.map((q) => ({ blobId: q.blobId, caption: fmtShort(q.at) })), i) : setA(i))}><${Img} id=${c.blobId} /></button>`)}</div></section>`;
}
