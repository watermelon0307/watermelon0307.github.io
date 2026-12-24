// 桌寵：芝芝的房間、衣櫃、動作，和要不要讓牠出來陪你。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Seg, Section, List, Field, Toggle, Slider, cx, menu, toast, loadCSS } from '../../core/ui.mjs';
import { Chizu, ChizuFace, POSES, HATS, NECKS, EYEWEAR, COATS, look, setLook } from '../../mascot/index.mjs';
import { ROOMS, Room } from '../spaces/art.mjs';
import { play } from '../../core/sound.mjs';
import { mood as moodNow, say, PETS, together } from './life.mjs';
loadCSS(new URL('../spaces/style.css', import.meta.url).href);

const ARTS = { study: ['書房', 'sea'], create: ['畫室', 'strawberry'], life: ['客廳', 'matcha'], work: ['工作室', 'cheese'], rest: ['臥室', 'taro'], blank: ['空房間', 'cheese'] }, FACE = { cheer: 'happy', sleep: 'sleep', write: 'work', read: 'idle', carry: 'happy', wave: 'happy', walk: 'happy', peek: 'wow', sit: 'idle' };
const ACT = POSES.filter((p) => !['walk', 'peek'].includes(p.id));
export default function Pet() {
  const pane = usePane(), art = settings.get('pet.room', 'life'), k = ROOMS[art] ? art : 'life', [act, setAct] = useState(null), [line, setLine] = useState(''), n = useRef(0), t = useRef(0), [tab, setTab] = useState('wear'), base = moodNow(), said = say(), now = act || base, up = now.pose === 'sleep' ? (k === 'rest' ? 30 : -4) : 0, at = k === 'rest' ? 150 : ROOMS[k].at;
  useEffect(() => () => clearTimeout(t.current), []); const show = (a, s = '', ms = 4200) => { clearTimeout(t.current); setAct(a); setLine(s); t.current = setTimeout(() => { setAct(null); setLine(''); }, ms); };
  const pat = () => { show({ pose: now.pose === 'sleep' ? 'sleep' : 'sit', mood: 'love' }, now.pose === 'sleep' && !act ? '（翻了個身，繼續睡）' : PETS[n.current++ % PETS.length], 2600); };
  return html`<${Page} title="芝芝的小屋" class="mt"><div class="mt-room"><${Room} art=${k} color=${ARTS[k][1]} wide label=${`${ARTS[k][0]}裡的芝芝`}><button type="button" class="mt-cat" aria-label="摸摸芝芝" onClick=${pat} style=${{ left: (at - 38) / 3.2 + '%', top: (76 - up) / 1.72 + '%' }}><${Chizu} pose=${now.pose} mood=${now.mood} size=${76} /></button></${Room}><p class="mt-say" role="status">${line || said.text}${!line && html`<button type="button" onClick=${() => pane.go(said.go)}>去看看</button>`}</p><${Btn} size="s" class="mt-move" icon="door-open" onClick=${(e) => menu(e.currentTarget, Object.entries(ARTS).map(([id, [label]]) => ({ label, checked: id === k, run: () => settings.set('pet.room', id) })), { title: '換一間' })}>${ARTS[k][0]}</${Btn}></div>
    <${Seg} label="做什麼" value=${tab} onChange=${setTab} options=${[{ v: 'wear', label: '衣櫃' }, { v: 'act', label: '動作' }, { v: 'with', label: '陪你' }]} />
    ${tab === 'wear' ? html`<${Closet} />` : tab === 'act' ? html`<div class="mt-acts">${ACT.map((p) => html`<button type="button" key=${p.id} onClick=${() => { show({ pose: p.id, mood: FACE[p.id] || 'happy' }, '', 6000); play('tap'); }}><${Chizu} pose=${p.id} mood=${FACE[p.id] || 'idle'} size=${72} still /><span>${p.name}</span></button>`)}</div>` : html`<${With} />`}</${Page}>`;
}
let shut = null;
function Closet() {
  const m = look(), hat = m.hat || 'cheese', eyes = m.eyes || 'none', neck = m.neck || 'none', coat = m.coat || 'cream', plain = !m.hat && !m.eyes && !m.neck && !m.coat, set = (p) => { const old = look(); setLook(p); play('tap'); shut?.(); shut = toast('換好了', { ms: 1800, action: { label: '復原', run: () => settings.set('mascot.look', old) } }); };
  const row = (title, list, cur, key, draw) => html`<section class="mt-row"><h2>${title}</h2><div role="radiogroup" aria-label=${title}>${list.map(([id, name]) => html`<button type="button" role="radio" aria-checked=${cur === id} class=${cx(cur === id && 'is-on')} key=${id} onClick=${() => cur !== id && set({ [key]: id })}>${draw(id)}<span>${name}</span></button>`)}</div></section>`, names = (o) => Object.entries(o).map(([id, x]) => [id, x.name || x]);
  return html`<div class="mt-closet">${row('頭上', names(HATS), hat, 'hat', (id) => html`<${ChizuFace} size=${52} still wear=${{ hat: id, eyes }} coat=${coat} />`)}${row('眼睛', names(EYEWEAR), eyes, 'eyes', (id) => html`<${ChizuFace} size=${52} still wear=${{ hat, eyes: id }} coat=${coat} />`)}${row('脖子', names(NECKS), neck, 'neck', (id) => html`<${Chizu} size=${58} still wear=${{ hat, eyes, neck: id }} coat=${coat} />`)}${row('毛色', names(COATS), coat, 'coat', (id) => html`<${ChizuFace} size=${52} still wear=${{ hat, eyes }} coat=${id} />`)}${!plain && html`<${Btn} kind="plain" icon="arrow-counter-clockwise" onClick=${() => { const old = look(); settings.set('mascot.look', undefined); toast('換回原本的樣子', { action: { label: '復原', run: () => settings.set('mascot.look', old) } }); }}>換回原本的樣子</${Btn}>`}</div>`;
}
// 設定頁也用這一組
export function PetFields() {
  const on = settings.get('pet.on', false), set = (k, d) => (v) => settings.set(k, v === d ? undefined : v);
  return html`<${Field} row label="吉祥物動畫" hint="完成、開始專注、備份時的小動作"><${Toggle} on=${settings.get('pet.scenes', true)} label="吉祥物動畫" onChange=${set('pet.scenes', true)} /></${Field}><${Field} row label="桌面陪伴" hint="在畫面下方走動，可拖曳、可點擊"><${Toggle} on=${on} label="桌面陪伴" onChange=${set('pet.on', false)} /></${Field}>${on && html`<${Field} row label="待在原地"><${Toggle} on=${settings.get('pet.stay', false)} label="待在原地" onChange=${set('pet.stay', false)} /></${Field}><${Field} label="大小"><${Slider} value=${settings.get('pet.size', 72)} min=${48} max=${128} step=${4} label="大小" format=${(v) => `${Math.round(v / 0.72)}%`} onChange=${(v) => settings.set('pet.size', v)} /></${Field}>`}`;
}
function With() {
  return html`<div class="mt-with"><dl>${together().map(([v, u, label]) => html`<div key=${label}><dt>${label}</dt><dd><b>${v.toLocaleString()}</b> ${u}</dd></div>`)}</dl><${Section} title="陪伴"><${List}><${PetFields} /></${List}></${Section}></div>`;
}
