import { html,useEffect,useRef,useState } from '../../core/lib.mjs';
import { Btn,IconBtn } from '../../core/ui.mjs';
import { PlantArt } from './art.mjs';
import { buildGarden } from './scene.mjs';

export default function GardenRoom({all,open}){
  const [start,position]=useState(0),[failed,fail]=useState(false);
  const canvas=useRef(),scene=useRef();
  const list=all.slice(start,start+9),key=list.map(p=>[p.id,p.type].join('-')).join('_');
  useEffect(()=>{
    if(!list.length){position(0);return;}
    if(failed)return;
    function lost(){fail(true);}
    const el=canvas.current;
    try{
      scene.current=buildGarden(el,list,open);
      el.addEventListener('webglcontextlost',lost);
      el.dataset.ready='1';
      return()=>{el.removeEventListener('webglcontextlost',lost);scene.current.dispose();scene.current=null;};
    }catch{fail(true);}
  },[key,failed]);
  return html`<div class="lv-stack"><section class="lv-card gd-room">
    <header><h2>窗邊的植物架</h2><small>${start+1} – ${start+list.length} / ${all.length} 盆</small></header>
    ${!failed?html`<canvas ref=${canvas} aria-label="花園立體預覽"></canvas>
      <div class="lv-row">
        <${IconBtn} label="向左轉" n="caret-left" onClick=${()=>scene.current?.rotate(-.4)}/>
        <${IconBtn} label="向右轉" n="caret-right" onClick=${()=>scene.current?.rotate(.4)}/>
        <${Btn} size="s" kind="plain" onClick=${()=>scene.current?.reset()}>重設視角</${Btn}>
        <${IconBtn} n="minus" label="縮小" onClick=${()=>scene.current?.zoom(-.15)}/>
        <${IconBtn} n="plus" label="放大" onClick=${()=>scene.current?.zoom(.15)}/>
      </div><small>拖曳旋轉植物架，輕點盆栽查看檔案。模型依植物類型繪製。</small>`:
      html`<p>這台裝置未提供 WebGL 2，可以從下方插圖打開植物檔案。</p>`}
    <div class="gd-plants">${list.map(p=>html`<button type="button" key=${p.id} onClick=${()=>open(p.id)}>
      <${PlantArt} p=${p}/><span>${p.title}</span></button>`)}</div>
    ${all.length>9&&html`<div class="lv-row">
      <${Btn} size="s" disabled=${!start} onClick=${()=>position(start-9)}>上一架</${Btn}>
      <${Btn} size="s" disabled=${start+9>=all.length} onClick=${()=>position(start+9)}>下一架</${Btn}></div>`}
  </section></div>`;
}
