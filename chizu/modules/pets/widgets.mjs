// 首頁的寵物小工具：陪伴天數、今日照護、每日一張。勾的就是 Mofutopia 裡的同一筆。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { fmtDate } from './day.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Img, lightbox } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import * as D from './data.mjs';
import { TypeIc, leftText } from './ui.mjs';
import { PetBody, Stage, dressed } from './scene.mjs';
import { Due } from './home.mjs';

const None = () => { const pane = usePane(); return html`<div class="mf-wg-none"><p class="td-quiet">還沒有寵物。</p><${Btn} size="s" icon="plus" onClick=${() => pane.go('#/pets/new')}>新增</${Btn}></div>`; };
export function pal({ size }) {
  const p = D.current(), pane = usePane(); if (!p) return html`<${Box} title="Mofutopia" to="#/pets"><${None} /></${Box}>`; const days = D.daysWith(p), n = !p.passed && D.upcoming(p.id)[0], big = size !== 's';
  return html`<${Box} title=${D.nameOf(p)} to="#/pets" note=${days ? `相伴第 ${days} 天` : ''}><div class="mf mf-wg">${big ? html`<${Stage} pets=${D.pets().filter((x) => !x.passed || x.id === p.id)} focus=${p.id} room=${settings.get('pets.room', null) || {}} height=${size === 'l' ? 210 : 150} label=${`${D.nameOf(p)}的小屋`} />` : html`<div class="mf-wg-p"><${PetBody} look=${dressed(p)} scale=${2} /></div>`}${n && html`<button type="button" class="mf-wg-n" onClick=${() => pane.go('#/pets/plan')}><${TypeIc} type=${n.plan.type} size=${28} /><span>${n.plan.title}</span><b>${leftText(n.date)}</b></button>`}</div></${Box}>`;
}
export function care({ size }) {
  const p = D.current(); if (!p) return html`<${Box} title="今日照護" to="#/pets"><${None} /></${Box}>`; const l = D.dueOn(p.id), n = l.filter((x) => x.state === 'done').length;
  return html`<${Box} title=${`${D.nameOf(p)}的今日照護`} to="#/pets" note=${l.length ? `${n}/${l.length}` : ''}>${l.length ? html`<ul class=${'mf mf-due' + (size === 's' ? ' is-s' : '')}>${l.slice(0, size === 'l' ? 8 : 4).map((x) => html`<${Due} key=${x.plan.id + x.time} x=${x} pet=${p} />`)}</ul>` : html`<p class="td-quiet">今天沒有排好的照護。</p>`}</${Box}>`;
}
export function photo() { const p = D.current(), x = p && D.photoOfDay(p.id); return html`<${Box} title="每日一張" to="#/pets/diary" note=${x ? fmtDate(x.date) : ''}>${x ? html`<button type="button" class="mf mf-wg-ph" onClick=${() => lightbox([{ id: x.id }], 0)}><${Img} id=${x.id} alt=${x.m?.title || '寵物照片'} /></button>` : html`<p class="td-quiet">${p ? '手帳放了照片，這裡每天會翻出一張。' : '還沒有寵物。'}</p>`}</${Box}>`; }
