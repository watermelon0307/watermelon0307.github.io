// An original optional writing prompt. Opened only as a new, unsaved draft.
// No profile data, device access, automatic model call or assumed cast.
import {t} from './strings.mjs';
const line=(role,text,feeling='neutral')=>({role,text:t(text),feeling});
const choice=(caption,to)=>({caption:t(caption),to});
function scene(id,title,set,lines,choices=[]){
  return {id,title:t(title),set,lines,choices,exit:choices.length?'choose':'end'};
}
export function sample(){
  const D=globalThis.YWStage;
  const roles=[
    {id:'light',name:t('小滿'),part:t('實習站員，擅長修理路線圖。')},
    {id:'bell',name:t('鈴先生'),part:t('住在發車鈴裡，記得每一班車的聲音。')}
  ];
  const scenes=[
    scene('zero','雨天限定','station',[
      line('','零號月台只在下雨時出現。今天，多了一班沒有目的地的列車。'),
      line('bell','最後一站被雨沖走了。你聽，鐵軌底下還有回音。','think'),
      line('light','我有一支藍鉛筆。也許能把車站畫回來。','happy')
    ],[choice('沿著回音去找','shore'),choice('畫一座從沒去過的車站','sky')]),
    scene('shore','海藏在口袋裡','coast',[
      line('','回音來自長椅底下一枚貝殼。殼裡，小小的燈塔一明一滅。'),
      line('bell','一長，兩短。這是回家的信號。','relaxed')
    ],[choice('把燈塔畫進路線圖','home'),choice('讓列車帶著貝殼出發','tide')]),
    scene('sky','手繪的星站','sky',[
      line('light','這一站，就叫做「明天」吧。','happy'),
      line('','車門打開時，乘客們把雨傘收好，踩進了星光。')
    ]),
    scene('home','燈火相接','twilight',[
      line('','燈塔亮了。山坡上的窗戶一盞接一盞亮起，路線圖終於有了終點。'),
      line('bell','下次雨停以前，我們還來得及送大家回家。','happy')
    ]),
    scene('tide','一張聽得見的車票','coast',[
      line('','列車沿著潮聲前進。第二天，售票機開始吐出帶著海風的車票。'),
      line('light','要是有一天迷路，就把車票放在耳邊。','relaxed')
    ])
  ];
  const views=[['left','dusk','rain','ink','shower'],['right','cyan','clear','paper','surf'],
    ['close','natural','glow','ink','chimes'],['wide','warm','leaves','glass','breeze'],['center','natural','snow','paper','surf']];
  return {title:t('零號月台'),script:D.script({format:D.format,roles,scenes},true),
    visual:views.map(([frame,light,air,tone,sound],i)=>({frame,light,air,tone,sound,id:scenes[i].id,art:null,
      figures:[{role:'bell',figure:'bell'},{role:'light',figure:'station'}]}))};
}
