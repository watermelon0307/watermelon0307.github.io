import { html, useRef, useEffect, useState } from '../../core/lib.mjs';
import { action,studyInfo } from './study-room.mjs';

// 場景清單只顯示靜態預覽，選用後才開啟圖形環境。
export function Reading({kind,act,paused=false,height,full,label,poster=false}){
  const canvas=useRef(null),handle=useRef(null);
  const work=action(kind,act);
  const latest=useRef();latest.current=[work,paused];
  const [mode,show]=useState(poster?'preview':'loading');
  useEffect(()=>{
    if(poster)return;
    let alive=true;
    const flat=()=>{
      if(!alive)return;
      handle.current?.dispose();handle.current=null;show('flat');
    };
    import('./atelier.mjs').then(({atelier})=>{
      if(!alive)return;
      handle.current=atelier(canvas.current,flat,()=>{if(alive)show('ready');});
      handle.current.change(...latest.current);
    }).catch(flat);
    return ()=>{alive=false;handle.current?.dispose();handle.current=null;};
  },[poster]);
  useEffect(()=>{handle.current?.change(work,paused);},[work,paused,mode]);
  return html`<div class=${full?'fo-sc fo-reading is-full':'fo-sc fo-reading'}
    role="img" aria-label=${(label||studyInfo.name)+(mode==='flat'?'，靜態畫面':'')}
    data-state=${mode} data-act=${work} data-paused=${paused?'true':'false'}
    style=${full?null:{height:(height||260)+'px'}}>
    ${!poster&&mode!=='flat'&&html`<canvas ref=${canvas} aria-hidden="true"/>`}
  </div>`;
}
