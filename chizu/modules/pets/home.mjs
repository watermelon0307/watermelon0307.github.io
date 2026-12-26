// 寵物屋（Mofu Home）：小屋、三個數字、今天要做的、快到的。其他的都收進別頁，這裡保持簡單。
import { html } from '../../core/lib.mjs';
import { active } from '../../core/lang.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtShort, diffDays } from '../../core/time.mjs';
import { fmtDate } from './day.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Icon, Img, toast, lightbox, menu, cx } from '../../core/ui.mjs';
import { SPECIES } from '../../pixel/kinds.mjs';
import * as D from './data.mjs';
import { Frame, Stat, TypeIc, wText, leftText, motto } from './ui.mjs';
import { Stage, PetFace, PetBody, did } from './scene.mjs';
import { openRecord, openPlan, quick } from './forms.mjs';

export function Home() {
  const pane = usePane(), pets = D.pets(), p = D.current(), T = today(); if (!p) return html`<${Welcome} />`;
  const room = settings.get('pets.room', null) || p.room || {}, feed = D.feedsOn(p.id), water = D.logs(p.id, { type: 'water', from: T, to: T }), W = D.weights(p.id).at(-1), due = p.passed ? [] : D.dueOn(p.id), soon = p.passed ? [] : D.upcoming(p.id, 90).filter((x) => x.date !== T && x.left > 0), photo = D.photoOfDay(p.id), days = D.daysWith(p), bd = p.birth && !p.passed ? D.nextYearly(p.birth.slice(5)) : null;
  const events = [...soon.map((x) => ({ id: x.plan.id, type: x.plan.type, title: x.plan.title, date: x.date, run: () => openPlan({ id: x.plan.id }) })), ...(bd && bd !== T && diffDays(T, bd) <= 45 ? [{ id: 'bd', type: 'bd', title: `${D.nameOf(p)} ${+bd.slice(0, 4) - +p.birth.slice(0, 4)} 歲生日`, date: bd }] : [])].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const ml = D.sumOf(water), wide = pane.width >= 860;
  const near = events.length > 0 && html`<section class="mf-box"><header><h3>近期提醒</h3><${Btn} size="s" kind="plain" onClick=${() => pane.go('#/pets/plan')}>全部</${Btn}></header><ul class="mf-soon">${events.map((x) => html`<li key=${x.id}><button type="button" disabled=${!x.run} onClick=${x.run}>${x.type === 'bd' ? html`<span class="mf-ic t-strawberry"><${Icon} n="cake" /></span>` : html`<${TypeIc} type=${x.type} />`}<span><b>${x.title}</b><small>${fmtDate(x.date)}</small></span><em>${leftText(x.date)}</em></button></li>`)}</ul></section>`;
  const head = html`<div class="mf-mark"><b>MOFUTOPIA</b><span>毛茸茸的理想鄉</span></div>`;
  return html`<${Frame} top title=${head} pick=${false} class="mf-home" actions=${html`<${IconBtn} n="palette" label="佈置小屋" onClick=${() => pane.go('#/pets/look/' + p.id)} />`} more=${() => [{ label: '佈置小屋', icon: 'palette', run: () => pane.go('#/pets/look/' + p.id) }, { label: `${D.nameOf(p)}的檔案`, icon: 'id-card', run: () => pane.go('#/pets/pet/' + p.id) }, { label: '新增寵物', icon: 'plus', run: () => pane.go('#/pets/new') }, '-', { label: '緊急資訊卡', icon: 'siren', run: () => pane.go('#/pets/family?card=1') }]}>
    <div class="mf-hi"><small>MY LITTLE FAMILY</small><h2>今天也一起好好生活</h2></div>
    <nav class="mf-pets" aria-label="我的寵物">${pets.map((x) => html`<button type="button" key=${x.id} class=${cx(x.id === p.id && 'is-on')} aria-pressed=${x.id === p.id} onClick=${() => D.setCurrent(x.id)}><${PetFace} pet=${x} size=${40} /><span>${D.nameOf(x)}</span></button>`)}<button type="button" class="is-add" onClick=${() => pane.go('#/pets/new')} aria-label="新增寵物"><i><${Icon} n="plus" /></i><span>新增</span></button></nav>
    <div class=${cx('mf-two', wide && 'is-wide')}><div class="mf-col">
      <section class="mf-house"><${Stage} pets=${pets.filter((x) => !x.passed || x.id === p.id)} focus=${p.id} room=${room} label=${`${D.nameOf(p)}的小屋`} onPet=${(id) => id !== p.id && D.setCurrent(id)} />
        <button type="button" class="mf-name" onClick=${() => pane.go('#/pets/pet/' + p.id)}><span><b>${D.nameOf(p)}</b>${p.nick && html`<i>${p.nick}</i>`}</span><small>${D.lineOf(p) || SPECIES[p.species]?.name}</small>${days > 0 && html`<em>相伴第 <b>${days}</b> 天</em>`}</button></section>
      <div class="mf-stats"><${Stat} icon="utensils" tint="caramel" label="今日餵食" value=${feed.length || null} unit="次" note=${feed.length ? `最近 ${feed.at(-1).time || ''}` : ''} onClick=${() => pane.go('#/pets/food')} /><${Stat} icon="droplets" label="今日飲水" value=${water.length ? (ml ? ml : '已記錄') : null} unit=${ml ? 'ml' : ''} note=${water.length ? `最近 ${water.at(-1).time || ''}` : ''} onClick=${() => openRecord({ type: 'water' })} /><${Stat} icon="scale" tint="taro" label="最近體重" value=${W ? wText(p, W.value).split(' ')[0] : null} unit=${W ? wText(p, W.value).split(' ')[1] : ''} note=${W ? (W.date === T ? '今天' : fmtShort(W.date)) : ''} onClick=${() => pane.go('#/pets/care')} /></div>
      ${wide && near}
    </div><div class="mf-col">
      <${Today} pet=${p} due=${due} />
      ${!wide && near}
      ${photo && html`<section class="mf-box mf-daily"><header><h3>每日一張</h3><span class="cz-side">${fmtDate(photo.date)}</span></header><button type="button" onClick=${() => lightbox([{ id: photo.id }], 0)}><${Img} id=${photo.id} alt=${photo.m?.title || `${D.nameOf(p)}的照片`} /></button>${photo.m?.title && html`<p>${photo.m.title}</p>`}</section>`}
      ${p.passed && html`<section class="mf-box mf-rest"><${Icon} n="heart" /><p>${D.nameOf(p)}陪了你 ${days} 天。<br />牠的照片和故事都好好留著。</p><${Btn} size="s" onClick=${() => pane.go('#/pets/diary')}>翻開手帳</${Btn}></section>`}
    </div></div>
    <p class="mf-motto"><i>${motto()[0]}</i><span>${motto()[1]}</span></p>
  </${Frame}>`;
}

/** 今日照護：勾一下就好，漏了也只是「待確認」 */
export function Today({ pet: p, due = D.dueOn(p.id), title = '今日照護' }) {
  const pane = usePane(), n = due.filter((x) => x.state === 'done').length, many = D.people().length > 0;
  return html`<section class="mf-box"><header><h3>${title}</h3>${due.length > 0 && html`<span class="cz-side">${n}/${due.length}</span>`}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => openPlan({ petId: p.id })}>安排</${Btn}></header>
    ${due.length ? html`<ul class="mf-due">${due.map((x) => html`<${Due} key=${x.plan.id + x.date + x.time} x=${x} pet=${p} who=${many} />`)}</ul>` : html`<div class="mf-none"><p>今天沒有排好的照護。</p><div class="cz-chips">${[['feed', '08:00'], ['water', '10:00'], ['litter', '18:00']].filter(([t]) => D.fits(t, p)).map(([type, time]) => html`<button type="button" class="cz-chip" key=${type} onClick=${() => openPlan({ petId: p.id, type, times: [time] })}><${Icon} n=${D.TYPE[type].icon} />${D.TYPE[type].name}</button>`)}</div></div>`}
    <div class="mf-fast" role="group" aria-label="快速記一筆">${['feed', 'water', 'weight', 'toilet'].map((t) => html`<button type="button" key=${t} onClick=${() => (t === 'water' ? quick(p.id, 'water') : openRecord({ petId: p.id, type: t }))}><${TypeIc} type=${t} /><span>${t === 'water' ? '換水' : D.TYPE[t].name}</span></button>`)}<button type="button" onClick=${() => openRecord({ petId: p.id })}><span class="mf-ic"><${Icon} n="dots-three" /></span><span>更多</span></button></div></section>`;
}
export function Due({ x, pet, who }) {
  const { plan: a, state: s, log: l } = x, done = s === 'done', tag = { check: active ? '照護待確認' : '待確認', skip: '這次不做', wait: '' }[s] || '', late = s === 'check' && x.date < today();
  const flip = async () => { if (l) { D.unfinish(x); return; } if (['vaccine', 'wormin', 'wormout', 'visit', 'checkup', 'groom'].includes(a.type)) { const { openFinish } = await import('./forms.mjs'); return openFinish(x); } const r = D.finish(x); if (r.had) toast(`${r.log.by} ${r.log.time || ''} 已經做過了`, { icon: 'check' }); else { did(pet.id, a.type); toast(`${a.title}，記好了`, { undo: true, icon: 'check' }); } };
  return html`<li class=${cx('is-' + s)}><button type="button" role="checkbox" aria-checked=${done} aria-label=${`${a.title}${x.time ? ' ' + x.time : ''}`} class="mf-ck" onClick=${flip}><${Icon} n=${s === 'skip' ? 'minus' : 'check'} /></button><button type="button" class="mf-due-t" onClick=${() => openPlan({ id: a.id })} onContextMenu=${(e) => { e.preventDefault(); act(e, x); }}><b>${a.title}${a.dose && html`<i>${a.dose}</i>`}</b><small>${late ? leftText(x.date) : x.time || '今天'}${done && l?.time && l.time !== x.time ? `・${l.time} 完成` : ''}${done && who && l?.by ? `・${l.by}` : ''}${!done && a.who ? `・交給${a.who}` : ''}</small></button>${tag && html`<em>${tag}</em>`}<${IconBtn} n="dots-three-vertical" size="s" label="更多" onClick=${(e) => act(e, x)} /></li>`;
}
const act = (e, x) => menu(e.currentTarget.closest('li') || e, [x.log ? { label: '取消完成', icon: 'arrow-counter-clockwise', run: () => D.unfinish(x) } : { label: '別的時間做的', icon: 'clock', run: () => import('./forms.mjs').then((m) => m.openFinish(x)) }, !x.log && { label: '這次不做', icon: 'minus', run: () => { D.finish(x, { skip: true, value: null, foodId: null }); toast('這次略過', { undo: true }); } }, { label: '改安排', icon: 'pencil-simple', run: () => openPlan({ id: x.plan.id }) }], { title: x.plan.title });

// ── 第一次來 ──
const FRIENDS = [{ species: 'cat', fur: '#F0C68C', pattern: 'tabby' }, { species: 'dog', fur: '#E3A868', ears: 'flop' }, { species: 'rabbit', fur: '#EFE6DC' }];
function Welcome() {
  const pane = usePane(), had = D.past();
  return html`<${Frame} top title="Mofutopia" class="mf-hello" pick=${false}><div class="mf-w"><p class="mf-logo">MOFUTOPIA</p><small>A LITTLE WORLD FOR LITTLE PAWS</small><div class="mf-w-p">${FRIENDS.map((l, i) => html`<${PetBody} key=${i} look=${l} pose=${['idle', 'happy', 'idle'][i]} scale=${2} />`)}</div><h2>照顧生命，收藏陪伴</h2><p>幫毛孩建一份檔案，<br />牠會在這裡有自己的像素小屋。</p><${Btn} kind="primary" size="l" icon="plus" onClick=${() => pane.go('#/pets/new')}>新增寵物</${Btn}>${had.length > 0 && html`<${Btn} kind="plain" onClick=${() => pane.go('#/pets/manage')}>看封存的檔案</${Btn}>`}</div></${Frame}>`;
}
