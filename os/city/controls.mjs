import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {point,near,areas} from './grid.mjs';
import {location,light} from './engine.mjs';
import {jobs,nextPlace} from './jobs.mjs';

const lines={
  photo:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  map:'m3 6 6-2.5L15 6l6-2.5V18l-6 2.5L9 18l-6 2.5ZM9 4v14m6-12v14',
  rail:'M5 14V6c0-4 14-4 14 0v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3ZM5 10h14M8 17l-3 4m11-4 3 4M8 20h8M9 13.5h.1m5.9 0h.1',
  work:'M7 7V5c0-1 .5-2 2-2h6c1.5 0 2 1 2 2v2M4 7h16a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1Zm-1 4 9 3 9-3m-9 1v3',
  person:'M4 20a8 7 0 0 1 16 0M16.35 7A4.35 4.35 0 1 1 7.65 7 4.35 4.35 0 1 1 16.35 7Z',
  log:'M5 19V6a3 3 0 0 1 3-3h11v14H7a2 2 0 0 0 0 4h12M9 3v14m3-9h4',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
  pin:'M12 21s7-8 7-12a7 7 0 0 0-14 0c0 4 7 12 7 12ZM14.5 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  drop:'M12 3c-1 3-6.5 8-6.5 11a6.5 6.5 0 0 0 13 0C18.5 11 13 6 12 3Zm-3 11a3.5 3.5 0 0 0 3 3',
  lamp:'M9 17v-1c0-2-4-3-4-7a7 7 0 1 1 14 0c0 4-4 5-4 7v1Zm1 4h4m-2-4v-6m-2-2 2 2 2-2',
  mail:'M3 6h18v13H3zM3 6l9 7 9-7',
  tree:'M12 21v-9M9 16C0 13 3 7 3 7s7-1 9 4C12 4 20 3 20 3c2 11-4 12-8 13',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',back:'m10 5-7 7 7 7M3 12h18',
  close:'M5 5l14 14M5 19 19 5',next:'m9 5 7 7-7 7',done:'M4 12l5 5L20 6',
  skip:'m5 5 11 7-11 7ZM19 5v14',walk:'M3 12h17m-7-7 7 7-7 7',
  compass:'M12 2 6 20l6-4 6 4ZM12 9v7',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 1 1 4.3 2.7C12 12.4 12 13 12 14m0 3v.05',
  pad:'M4 9h5V4h6v5h5v6h-5v5H9v-5H4ZM12 12h.1',
  view:'M3 9V5h4M3 15v4h4m10-14h4v4m-4 10h4v-4M7 15l3-4 2 2 2-3 3 5',
  turn:'M4 10c2-4 15-4 17 1 1 4-9 7-15 4m2 4-4-4 4-4',
  seal:'M3 19h18M5 16v-2c0-3 5-2 5-4 0-1-1-3-1-4a3 3 0 0 1 6 0c0 1-1 3-1 4 0 2 5 1 5 4v2Z',
  field:'M4 17q8-5 16 0M4 12q8-5 16 0M4 7q8-5 16 0'
};
export const mark=name=>h`<svg class="ct-icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor"
  stroke-width="1.82" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${lines[name]}"></path></svg>`;
export const chip=(action,label,id='',kind='',icon='',disabled=false)=>h`<button type="button"
  class="ct-chip ${kind}" data-city="${action}" data-key="${id}" ${disabled?h`disabled`:''}>${icon&&mark(icon)}${t(label)}</button>`;
export const tool=(action,label,icon,id='')=>h`<button type="button" class="ct-tool" data-city="${action}"
  data-key="${id}" title="${t(label)}" aria-label="${t(label)}">${mark(icon)}</button>`;
export const delivery=['mail','tree','lamp'];
export const stop=pin=>h`<span class="ct-stop" style="--code:${pin.hue||areas[pin.area].hue}">${pin.code}</span>`;
export const name=pin=>h`<span class="ct-name">${stop(pin)} ${t(pin.name)}</span>`;
export const stampCode=i=>'city-'+areas[i].key;
export const collected=(trip,i)=>trip.state.album.some(c=>c.code===stampCode(i));
export const placeName=at=>t(near(at)?.name||areas[location(at)].name);
export const steps=n=>n+' '+t('步');
const commands=[['index','地圖','map'],['rail','電車','rail'],['jobs','委託','work'],['face','旅人','person'],['log','足跡','log']];
const islands=[['index','地圖','map'],['rail','渡船','rail'],['jobs','修復','work'],['face','旅人','person'],['log','觀察','log']];
const together=[['index','地圖','map'],['rail','電車','rail'],['jobs','接力','work'],['crew','同行','person'],['wave','招呼','turn']];
export function layout(shared=false,tide=false){
  const dock=shared?(tide?[...islands.slice(0,3),...together.slice(3)]:together):tide?islands:commands;
  return h`<div id="city-view" tabindex="0" role="application" aria-label="${t(tide?'潮汐列島。方向鍵移動，M 開地圖，Esc 返回。':'海岸線街景。方向鍵移動，M 開地圖，Esc 返回。')}">
      <div id="city-tags"></div>${shared?h`<div id="city-shouts" role="status"></div>`:''}</div>
    <div class="ct-top">
      ${tool('exit',shared?'離開同行':'回到旅途手帳','back')}
      <button class="ct-glass" type="button" data-city="time" id="city-time"></button>
      ${tool('help','操作說明','help')}
    </div>
    <div class="ct-side">
      <button class="ct-tool" type="button" data-city="mode" id="city-mode" disabled>…</button>
      ${tool('north','重設視角','compass')}
      ${tool('vista','遠眺','view')}
      ${shared?'':tool('photo','旅行明信片','photo')}
      <div class="ct-scale">${tool('plus','拉近','plus')}${tool('minus','拉遠','minus')}</div>
      ${tool('pad','方向鍵','pad')}
    </div>
    <div id="city-pad" hidden>${['N','W','E','S'].map((d,i)=>h`<button class="ct-tool" type="button" aria-label="${t(['往前','往左','往右','往後'][i])}"
      data-city="step" data-key="${d}">${mark('next')}</button>`)}</div>
    <section class="ct-status" id="city-status" aria-live="polite"></section>
    <div id="city-motion" hidden>${chip('skip','略過動畫','','strong','skip')}</div>
    <nav class="ct-dock ct-glass" aria-label="${t(tide?'潮汐列島':'新霓市海岸線')}">
      ${dock.map(([act,label,icon])=>h`<button type="button" data-city="${act}">${mark(icon)}<span>${t(label)}</span></button>`)}
    </nav>
    <dialog id="city-sheet" aria-labelledby="city-title"></dialog>`;
}
export function timeplate(city){
  const a=areas[location(city.at)],l=light(city);
  return h`<span>${t(a.name)}</span><b>${mark('time')}${l.shown} · ${t(l.sky)}</b>`;
}
export function status(city){
  const at=near(city.at),dest=nextPlace(city),p=point(city.at);
  return h`${dest?h`<button type="button" class="ct-route" data-city="active">
      ${mark(delivery[jobs[city.task.id].k])}<span>${t(city.task.picked?'送往':'領取')} · ${t(dest.name)}</span>${mark('next')}</button>`:''}
    <button type="button" class="ct-here" data-city="${at?'spot':'index'}" data-key="${at?.id??''}">
      ${at?stop(at):mark('pin')}<b>${at?t(at.name):'X '+p.x+' · Z '+p.z}</b>${mark('next')}</button>`;
}
export function tag({pin,goal}){
  return h`<button type="button" data-city="spot" data-key="${pin.id}" aria-label="${t(pin.name)}"
    class="ct-pin ${goal?'goal':''}" style="--code:${pin.hue||areas[pin.area].hue}">${goal?mark('pin'):pin.code}</button>`;
}
