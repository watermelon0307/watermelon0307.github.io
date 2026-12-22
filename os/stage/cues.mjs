import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';

export const names={
  frame:['人物位置','中央','靠左','靠右','近景','遠景'],
  light:['色調','原色','暖陽','青瓷','薄暮','黑白'],
  air:['景物','晴朗','細雨','飄雪','落葉','流螢'],
  tone:['對話框','霧面','信紙','夜墨'],
  sound:['環境聲','無聲','海潮','雨聲','風鈴','林風']
};
export const labels={station:'站務員',bell:'小銅鈴',cat:'月台貓',post:'郵差鳥'};
export const skin=v=>`shot-${v.frame} light-${v.light} air-${v.air} skin-${v.tone}`;
export function weather(v){
  if(v.air==='clear')return '';
  const count=v.air==='rain'?27:v.air==='glow'?12:18;
  return h`<div class="weather" aria-hidden="true">${Array.from({length:count},(_,i)=>
    h`<i style="left:${(i*37)%105-2}%;top:${(i*53)%100}%;--n:${i%5};animation-delay:-${i*.37+.1}s"></i>`)}</div>`;
}

export function groups(){
  return Object.entries(names).map(([field,words])=>({
    field,label:t(words[0]),
    options:globalThis.YWStage.visualKeys[field].map((value,i)=>({value,name:t(words[i+1])}))
  }));
}
export const models=()=>['none',...globalThis.YWStage.figures].map(value=>({
  value,name:t(labels[value]||'未指定插畫')
}));
export function summary(cue,roles){
  const where=groups().map(({field,options})=>options.find(o=>o.value===cue[field])?.name);
  const people=roles.map(r=>r.name+' · '+t(labels[cue.figures[r.id]]||'未指定插畫'));
  return h`<p class="cue-list"><b>${where.join(' · ')}</b>
    ${people.map(label=>h`<span dir="auto">${label}</span>`)}</p>`;
}
export const hint=()=>t('只加入內建的取景、色調、景物、對話框、環境聲與插畫。私人背景圖、實際選角和角色筆記不會分享。');
export const optIn=chosen=>h`<div class="cue-choice">
  <button type="button" data-act="directions" aria-pressed="${String(chosen)}">${t(chosen?'移除分鏡設定':'加入分鏡設定')}</button>
  <small>${hint()}</small>
</div>`;
export function listen(kind,playing,key=''){
  if(!globalThis.YWStage.visualKeys.sound.includes(kind)||kind==='mute')return '';
  const name=t(names.sound[globalThis.YWStage.visualKeys.sound.indexOf(kind)+1]);
  return h`<button type="button" class="cue-listen" data-act="ambience" data-id="${key}"
    aria-pressed="${String(playing)}">${t(playing?'關閉環境聲':'播放環境聲')} · ${name}</button>`;
}
export const muted=()=>t('這台裝置目前無法播放環境聲。');
